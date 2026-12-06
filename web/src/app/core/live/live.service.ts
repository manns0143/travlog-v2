import { DestroyRef, Injectable, InjectionToken, effect, inject, signal } from '@angular/core';
import { io, type Socket } from 'socket.io-client';
import type { TripLiveMessage } from '@travlog/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

export type LiveStatus = 'offline' | 'connecting' | 'live';

export interface TripWatcher {
  onEvent(message: TripLiveMessage): void;
  /** You were removed, the trip was deleted, or you're not allowed in. */
  onAccessLost(): void;
  /** The connection came back: changes may have been missed, so load the screen again. */
  onResync?(): void;
}

type JoinResult = { ok: true } | { ok: false; error: string };

/** Creates the Socket.IO connection. A token, so tests can use a fake. */
export const SOCKET_FACTORY = new InjectionToken<typeof io>('SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => io,
});

/** After this long in the background, assume the phone killed the connection. */
const STALE_AFTER_MS = 5_000;

/** Turn on with: localStorage.setItem('travlog.debugLive', '1'), then reload. */
function debugEnabled(): boolean {
  try {
    return localStorage.getItem('travlog.debugLive') === '1';
  } catch {
    return false;
  }
}

/** One live connection for the whole app, open only while a trip is on screen. */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly auth = inject(AuthService);
  private readonly createSocket = inject(SOCKET_FACTORY);

  /** offline = no trip open; connecting = waiting for the server; live = receiving updates. */
  readonly status = signal<LiveStatus>('offline');

  private socket: Socket | null = null;
  private readonly watchers = new Map<string, Set<TripWatcher>>();
  /** The first connect loads nothing extra (the page just loaded); every later one catches up. */
  private connectedBefore = false;
  private hiddenSince: number | null = null;
  private readonly debug = debugEnabled();

  constructor() {
    // Signing out closes the connection
    effect(() => {
      if (this.auth.user() === null) this.disconnect();
    });

    // Phones silently kill connections in the background: start fresh on return
    const onVisibility = () => {
      if (document.hidden) {
        this.hiddenSince = Date.now();
        return;
      }
      const away = this.hiddenSince === null ? 0 : Date.now() - this.hiddenSince;
      this.hiddenSince = null;
      if (away >= STALE_AFTER_MS) this.reconnect(`back after ${Math.round(away / 1000)} s`);
    };
    const onOnline = () => this.reconnect('network back');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    });
  }

  /** Start receiving one trip's live changes. Returns a function that stops. */
  watchTrip(tripId: string, watcher: TripWatcher): () => void {
    const socket = this.ensureSocket();
    let set = this.watchers.get(tripId);
    if (!set) {
      set = new Set();
      this.watchers.set(tripId, set);
      if (socket.connected) this.join(tripId);
    }
    set.add(watcher);

    return () => {
      const current = this.watchers.get(tripId);
      current?.delete(watcher);
      if (current && current.size === 0) {
        this.watchers.delete(tripId);
        this.socket?.emit('trip:leave', tripId);
      }
      if (this.watchers.size === 0) this.disconnect(); // nothing open: save battery
    };
  }

  private log(...args: unknown[]): void {
    if (this.debug) console.info('[live]', ...args);
  }

  /** Drop the connection and open a new one (only while something is being watched). */
  private reconnect(why: string): void {
    const socket = this.socket;
    if (!socket || this.watchers.size === 0) return;
    this.log('reconnecting:', why);
    this.status.set('connecting');
    socket.disconnect();
    socket.connect();
  }

  private ensureSocket(): Socket {
    if (this.socket) return this.socket;
    this.status.set('connecting');
    this.connectedBefore = false;

    const socket = this.createSocket(environment.apiUrl, {
      // Called on EVERY (re)connect, so an expired pass is always replaced by a fresh one
      auth: (send) => {
        void this.auth.idToken().then((token) => send({ token }));
      },
      reconnectionDelayMax: 10_000,
    });

    socket.on('connect', () => {
      this.log('connected');
      this.status.set('live');
      // The server forgets rooms when a connection drops: rejoin everything we're watching
      for (const tripId of this.watchers.keys()) this.join(tripId);
      // Anything sent while we were disconnected is gone: reload what's on screen
      if (this.connectedBefore) this.forEachWatcher((w) => w.onResync?.());
      this.connectedBefore = true;
    });

    socket.on('disconnect', (reason) => {
      this.log('disconnected:', reason);
      this.status.set('connecting');
      // The server closed it on purpose (e.g. a restart): Socket.IO won't retry by itself
      if (reason === 'io server disconnect') socket.connect();
    });

    socket.on('connect_error', (err) => {
      this.log('connect error:', err.message);
      this.status.set('connecting');
      // When the server refused us (e.g. an expired pass), Socket.IO won't retry by itself
      if (!socket.active) {
        setTimeout(() => {
          if (this.socket === socket && !socket.connected) socket.connect();
        }, 3000);
      }
    });

    socket.on('trip:event', (message: TripLiveMessage) => {
      this.log('event:', message.type);
      this.watchers.get(message.tripId)?.forEach((w) => w.onEvent(message));
    });

    socket.on('trip:access-lost', ({ tripId }: { tripId: string }) => {
      this.log('access lost:', tripId);
      this.watchers.get(tripId)?.forEach((w) => w.onAccessLost());
    });

    this.socket = socket;
    return socket;
  }

  private forEachWatcher(run: (watcher: TripWatcher) => void): void {
    for (const set of this.watchers.values()) set.forEach(run);
  }

  private join(tripId: string): void {
    this.socket?.emit('trip:join', tripId, (result: JoinResult) => {
      this.log('joined', tripId, result);
      if (!result.ok) this.watchers.get(tripId)?.forEach((w) => w.onAccessLost());
    });
  }

  private disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.watchers.clear();
    this.status.set('offline');
  }
}
