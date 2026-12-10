import { DestroyRef, Injectable, Injector, computed, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationStart, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import type { TripSummary } from '@travlog/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { todayIso, tripTiming } from '../dates';
import { OFFLINE_STORE, type OfflineEntry } from './offline-store';

/** Our own data only. Never Google content (reviews, photos): their terms don't allow storing it. */
const CACHEABLE = /^\/(me|trips(\/[^/]+(\/(stops|pins|notes)(\/[^/]+)?)?)?|lines\/[^/]+)$/;

/** Trips this close are saved ahead of time. */
const WARM_WITHIN_DAYS = 14;
const WARM_MAX_TRIPS = 3;
const WARM_DELAY_MS = 3_000;

export function apiPath(url: string): string | null {
  if (!url.startsWith(environment.apiUrl)) return null;
  return url.slice(environment.apiUrl.length).split('?')[0] ?? '';
}

function daysUntil(today: string, date: string): number {
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}

/** "just now", "5 min ago", "2 h ago", "3 d ago" */
export function timeAgo(savedAt: number, now = Date.now()): string {
  const minutes = Math.floor((now - savedAt) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

/**
 * Keeps a copy of every trip the app reads, and hands it back when the network fails.
 * Cleared on sign-out.
 */
@Injectable({ providedIn: 'root' })
export class OfflineService {
  private readonly store = inject(OFFLINE_STORE);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);

  /** The browser thinks there's a network. */
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  /** Saved copies on screen right now (request → when it was saved). */
  private readonly savedOnScreen = signal<ReadonlyMap<string, number>>(new Map());

  /** Show the pill: offline, or showing a saved copy. */
  readonly showing = computed(() => !this.online() || this.savedOnScreen().size > 0);
  /** The oldest saved copy on screen. */
  readonly savedAt = computed(() => {
    const times = [...this.savedOnScreen().values()];
    return times.length ? Math.min(...times) : null;
  });

  private warmed = false;

  constructor() {
    const update = () => this.online.set(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });

    // A new page starts with nothing saved on screen
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationStart))
      .subscribe(() => this.savedOnScreen.set(new Map()));

    // Signed out: forget everything (a shared phone must not keep your trips)
    effect(() => {
      if (this.auth.user() === null) void this.forget();
    });
  }

  isCacheable(url: string): boolean {
    const path = apiPath(url);
    return path !== null && CACHEABLE.test(path);
  }

  isTripList(url: string): boolean {
    return apiPath(url) === '/trips';
  }

  async save(key: string, body: unknown): Promise<void> {
    try {
      await this.store.put(key, { savedAt: Date.now(), body });
    } catch {
      // storage full or blocked: the app still works online
    }
  }

  async read(key: string): Promise<OfflineEntry | undefined> {
    try {
      return await this.store.get(key);
    } catch {
      return undefined;
    }
  }

  servedSaved(key: string, savedAt: number): void {
    this.savedOnScreen.update((m) => new Map(m).set(key, savedAt));
  }

  servedLive(key: string): void {
    if (!this.savedOnScreen().has(key)) return;
    this.savedOnScreen.update((m) => {
      const next = new Map(m);
      next.delete(key);
      return next;
    });
  }

  /** Once per visit: save trips that are on now or start soon, so they're there with no signal. */
  warm(trips: unknown): void {
    if (this.warmed || !Array.isArray(trips)) return;
    const today = todayIso();
    const soon = (trips as TripSummary[])
      .filter((t) => {
        const timing = tripTiming(t, today);
        return (
          timing === 'now' ||
          (timing === 'upcoming' && daysUntil(today, t.startDate!) <= WARM_WITHIN_DAYS)
        );
      })
      .slice(0, WARM_MAX_TRIPS);
    if (soon.length === 0) return;
    this.warmed = true;

    setTimeout(() => {
      const http = this.injector.get(HttpClient);
      const api = environment.apiUrl;
      const urls = soon.flatMap((t) => {
        const base = `${api}/trips/${encodeURIComponent(t.id)}`;
        return [base, `${base}/stops`, `${base}/pins`, `${base}/notes`];
      });
      // Each reply passes through the offline interceptor, which saves it
      void Promise.allSettled(urls.map((url) => firstValueFrom(http.get(url))));
    }, WARM_DELAY_MS);
  }

  private async forget(): Promise<void> {
    this.warmed = false;
    this.savedOnScreen.set(new Map());
    try {
      await this.store.clear();
    } catch {
      // nothing saved, or storage blocked
    }
  }
}
