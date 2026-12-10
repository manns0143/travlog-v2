import {
  DestroyRef,
  Injectable,
  Injector,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Note, UpdateNoteItemRequest } from '@travlog/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { MeService } from '../me.service';
import { ToastService } from '../toast.service';
import { OfflineService, apiPath } from './offline.service';
import {
  TEMP_PREFIX,
  applyOps,
  enqueue,
  isTemp,
  type NoteItemMatch,
  type OutboxOp,
} from './outbox-ops';

/** Marks the outbox's own replays, so they're never queued again. */
export const OUTBOX_REPLAY = new HttpContextToken<boolean>(() => false);

const STORAGE_KEY = 'travlog.outbox';
const RETRY_MS = 30_000;
const NOTES_PATH = /^\/trips\/([^/]+)\/notes$/;

function loadOps(): OutboxOp[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? (raw as OutboxOp[]) : [];
  } catch {
    return [];
  }
}

/** Worth trying again later: no network, server trouble, or a sign-in that couldn't refresh. */
function retryable(err: unknown): boolean {
  if (!(err instanceof HttpErrorResponse)) return true;
  return [0, 401, 408, 429].includes(err.status) || err.status >= 500;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Note-line changes made with no signal: kept on the phone, sent in order when back online. */
@Injectable({ providedIn: 'root' })
export class OutboxService {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly offline = inject(OfflineService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  private readonly ops = signal<OutboxOp[]>(loadOps());
  /** Changes waiting to be sent */
  readonly count = computed(() => this.ops().length);

  /** Temporary id → the real one, for lines the page still shows with their temporary id */
  private readonly resolved = new Map<string, string>();
  private flushing: Promise<void> | null = null;
  private started = false;

  constructor() {
    // Signed out: drop the queue (it belongs to that person)
    effect(() => {
      if (this.auth.user() === null) untracked(() => this.clear());
    });
  }

  /** Called once by the app: send when back online, back on screen, and every 30 s. */
  start(): void {
    if (this.started) return;
    this.started = true;
    const kick = () => void this.flush();
    const onVisible = () => {
      if (!document.hidden) kick();
    };
    window.addEventListener('online', kick);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(() => {
      if (this.ops().length > 0) kick();
    }, RETRY_MS);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('online', kick);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    });
    kick();
  }

  /* ---------- Used by the interceptors ---------- */

  /** Swaps temporary ids the server has since replaced. */
  rewriteUrl(url: string): string {
    if (this.resolved.size === 0 || !url.includes(TEMP_PREFIX)) return url;
    return url.replace(/offline-[A-Za-z0-9-]+/g, (id) => this.resolved.get(id) ?? id);
  }

  toOp(match: NoteItemMatch, body: unknown): OutboxOp | null {
    const base = {
      id: crypto.randomUUID(),
      tripId: match.tripId,
      noteId: match.noteId,
      at: new Date().toISOString(),
    };
    const b = (body ?? {}) as Record<string, unknown>;
    if (match.kind === 'add') {
      const text = b['text'];
      return typeof text === 'string'
        ? { ...base, kind: 'add', tempId: `${TEMP_PREFIX}${crypto.randomUUID()}`, text }
        : null;
    }
    if (!match.itemId) return null;
    if (match.kind === 'remove') return { ...base, kind: 'remove', itemId: match.itemId };
    const update: UpdateNoteItemRequest = {};
    if (typeof b['text'] === 'string') update.text = b['text'];
    if (typeof b['done'] === 'boolean') update.done = b['done'];
    return { ...base, kind: 'update', itemId: match.itemId, body: update };
  }

  /** Queue directly (don't even try the network) so nothing is sent out of order. */
  mustQueue(op: OutboxOp): boolean {
    return this.ops().length > 0 || (op.kind !== 'add' && isTemp(op.itemId));
  }

  /**
   * Queues the change and returns the note as it will be, built from the saved copy.
   * null = nothing saved for that note (the caller then shows the original error).
   */
  async queue(op: OutboxOp): Promise<Note | null> {
    const saved = await this.offline.read(this.notesUrl(op.tripId));
    if (!Array.isArray(saved?.body)) return null;
    const next = enqueue(this.ops(), op);
    const notes = applyOps(
      saved.body as Note[],
      next.filter((o) => o.tripId === op.tripId),
      this.myId(),
    );
    const note = notes.find((n) => n.id === op.noteId);
    if (!note) return null;
    this.set(next);
    return note;
  }

  /** Puts queued changes on top of a notes list (live or saved). */
  overlay(url: string, body: unknown): unknown {
    const m = NOTES_PATH.exec(apiPath(url) ?? '');
    if (!m || !Array.isArray(body)) return body;
    const tripId = decodeURIComponent(m[1]!);
    const ops = this.ops().filter((o) => o.tripId === tripId);
    return ops.length > 0 ? applyOps(body as Note[], ops, this.myId()) : body;
  }

  /* ---------- Sending ---------- */

  flush(): Promise<void> {
    this.flushing ??= this.run().finally(() => (this.flushing = null));
    return this.flushing;
  }

  private async run(): Promise<void> {
    let sent = 0;
    let failed = 0;
    while (this.ops().length > 0) {
      const op = this.ops()[0]!;
      try {
        this.done(op, await this.send(op));
        sent++;
      } catch (err) {
        if (op.kind === 'remove' && err instanceof HttpErrorResponse && err.status === 404) {
          this.done(op, null); // already gone: that's what we wanted
          sent++;
        } else if (retryable(err)) {
          break; // keep it; try again later
        } else {
          this.drop(op);
          failed++;
        }
      }
    }
    if (failed > 0) {
      this.toast.show(
        `${plural(failed, 'change')} made offline couldn’t be saved. Someone may have deleted that note or line.`,
        6000,
      );
    } else if (sent > 0) {
      this.toast.show(`Saved ${plural(sent, 'change')} made offline`);
    }
  }

  private send(op: OutboxOp): Promise<Note> {
    const http = this.injector.get(HttpClient);
    const options = { context: new HttpContext().set(OUTBOX_REPLAY, true) };
    const items = `${this.notesUrl(op.tripId)}/${encodeURIComponent(op.noteId)}/items`;
    switch (op.kind) {
      case 'add':
        return firstValueFrom(http.post<Note>(items, { text: op.text }, options));
      case 'update':
        return firstValueFrom(
          http.patch<Note>(`${items}/${encodeURIComponent(op.itemId)}`, op.body, options),
        );
      case 'remove':
        return firstValueFrom(
          http.delete<Note>(`${items}/${encodeURIComponent(op.itemId)}`, options),
        );
    }
  }

  /** Sent: take it off the queue; a new line's real id replaces its temporary one everywhere. */
  private done(op: OutboxOp, note: Note | null): void {
    let rest = this.ops().filter((o) => o !== op);
    if (op.kind === 'add' && note) {
      const real = [...note.items].reverse().find((i) => i.text === op.text)?.id;
      if (real) {
        this.resolved.set(op.tempId, real);
        rest = rest.map((o) =>
          o.kind !== 'add' && o.itemId === op.tempId ? { ...o, itemId: real } : o,
        );
      }
    }
    this.set(rest);
  }

  /** Refused by the server: drop it (and, for a new line, everything queued about it). */
  private drop(op: OutboxOp): void {
    this.set(
      this.ops().filter(
        (o) => o !== op && !(op.kind === 'add' && o.kind !== 'add' && o.itemId === op.tempId),
      ),
    );
  }

  /* ---------- Helpers ---------- */

  private notesUrl(tripId: string): string {
    return `${environment.apiUrl}/trips/${encodeURIComponent(tripId)}/notes`;
  }

  private myId(): string {
    return this.injector.get(MeService).me()?.id ?? '';
  }

  private set(ops: OutboxOp[]): void {
    this.ops.set(ops);
    try {
      if (ops.length > 0) localStorage.setItem(STORAGE_KEY, JSON.stringify(ops));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // storage blocked: the queue still works until the app closes
    }
  }

  private clear(): void {
    this.resolved.clear();
    this.set([]);
  }
}
