import { Injectable, effect, inject, signal } from '@angular/core';
import { io, type Socket } from 'socket.io-client';
import type { TripLiveMessage } from '@travlog/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

export type LiveStatus = 'offline' | 'connecting' | 'live';

export interface TripWatcher {
  onEvent(message: TripLiveMessage): void;
  /** You were removed, the trip was deleted, or you're not allowed in. */
  onAccessLost(): void;
}

type JoinResult = { ok: true } | { ok: false; error: string };

/** One live connection for the whole app, open only while a trip is on screen. */
@Injectable({ providedIn: 'root' })
export class LiveService {
  private readonly auth = inject(AuthService);

  /** offline = no trip open; connecting = waiting for the server; live = receiving updates. */
  readonly status = signal<LiveStatus>('offline');

  private socket: Socket | null = null;
  private readonly watchers = new Map<string, Set<TripWatcher>>();

  constructor() {
    // Signing out closes the connection
    effect(() => {
      if (this.auth.user() === null) this.disconnect();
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

  private ensureSocket(): Socket {
    if (this.socket) return this.socket;
    this.status.set('connecting');

    const socket = io(environment.apiUrl, {
      // Called on EVERY (re)connect, so an expired pass is always replaced by a fresh one
      auth: (send) => {
        void this.auth.idToken().then((token) => send({ token }));
      },
      reconnectionDelayMax: 10_000,
    });

    socket.on('connect', () => {
      this.status.set('live');
      // The server forgets rooms when a connection drops: rejoin everything we're watching
      for (const tripId of this.watchers.keys()) this.join(tripId);
    });

    socket.on('disconnect', () => this.status.set('connecting'));

    socket.on('connect_error', () => {
      this.status.set('connecting');
      // When the server refused us (e.g. an expired pass), Socket.IO won't retry by itself
      if (!socket.active) setTimeout(() => socket.connect(), 3000);
    });

    socket.on('trip:event', (message: TripLiveMessage) => {
      this.watchers.get(message.tripId)?.forEach((w) => w.onEvent(message));
    });

    socket.on('trip:access-lost', ({ tripId }: { tripId: string }) => {
      this.watchers.get(tripId)?.forEach((w) => w.onAccessLost());
    });

    this.socket = socket;
    return socket;
  }

  private join(tripId: string): void {
    this.socket?.emit('trip:join', tripId, (result: JoinResult) => {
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
