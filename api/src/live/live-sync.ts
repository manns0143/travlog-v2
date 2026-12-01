import type { Server as HttpServer } from 'node:http';
import { Server, type RemoteSocket } from 'socket.io';
import type { TripLiveMessage } from '@travlog/shared';
import type { TokenVerifier } from '../auth/identity.ts';
import { tripEvents } from '../events/trip-events.ts';
import { logger } from '../logger.ts';
import type { UserRecord } from '../models/user.model.ts';
import { findTripById } from '../repositories/trip.repository.ts';
import { getUserForIdentity } from '../repositories/user.repository.ts';

const OBJECT_ID = /^[a-f\d]{24}$/i;
const room = (tripId: string) => `trip:${tripId}`;

export type JoinResult = { ok: true } | { ok: false; error: 'invalid_trip' | 'trip_not_found' };

/** Messages a phone may send. Anything else is ignored. */
interface ClientToServer {
  'trip:join': (tripId: string, reply: (result: JoinResult) => void) => void;
  'trip:leave': (tripId: string) => void;
}

/** Messages the server sends. */
interface ServerToClient {
  'trip:event': (message: TripLiveMessage) => void;
  'trip:access-lost': (info: { tripId: string }) => void;
}

interface SocketData {
  user: UserRecord;
}

type Remote = RemoteSocket<ServerToClient, SocketData>;

export interface LiveSyncOptions {
  verifyToken: TokenVerifier;
  allowedOrigins: string[];
}

export interface LiveSync {
  io: Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;
  /** Stops live sync (and closes the HTTP server it's attached to). */
  close(): Promise<void>;
}

/** Adds live updates to the API's HTTP server. Phones only LISTEN here; every change goes through HTTP. */
export function attachLiveSync(httpServer: HttpServer, options: LiveSyncOptions): LiveSync {
  const io = new Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>(
    httpServer,
    { cors: { origin: options.allowedOrigins }, serveClient: false },
  );

  // Same sign-in check as the HTTP API, once per connection
  io.use(async (socket, next) => {
    const token: unknown = socket.handshake.auth['token'];
    if (typeof token !== 'string' || token.length === 0) {
      next(new Error('unauthenticated'));
      return;
    }
    try {
      const identity = await options.verifyToken(token);
      socket.data.user = await getUserForIdentity(identity);
      next();
    } catch {
      next(new Error('invalid_token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('trip:join', async (tripId, reply) => {
      const answer = typeof reply === 'function' ? reply : () => {};
      if (typeof tripId !== 'string' || !OBJECT_ID.test(tripId)) {
        answer({ ok: false, error: 'invalid_trip' });
        return;
      }
      try {
        // Only members may listen to a trip; outsiders get the same answer as "doesn't exist"
        const trip = await findTripById(tripId);
        const isMember = trip?.members.some((m) => m.userId.equals(socket.data.user._id)) ?? false;
        if (!isMember) {
          answer({ ok: false, error: 'trip_not_found' });
          return;
        }
        await socket.join(room(tripId));
        answer({ ok: true });
      } catch (err) {
        logger.error({ err }, 'trip:join failed');
        answer({ ok: false, error: 'trip_not_found' });
      }
    });

    socket.on('trip:leave', (tripId) => {
      if (typeof tripId === 'string') void socket.leave(room(tripId));
    });
  });

  /** Takes matching connections out of a trip's room and tells them why. */
  async function cutOff(tripId: string, shouldCut: (socket: Remote) => boolean): Promise<void> {
    const sockets = await io.in(room(tripId)).fetchSockets();
    for (const socket of sockets) {
      if (!shouldCut(socket)) continue;
      socket.leave(room(tripId));
      socket.emit('trip:access-lost', { tripId });
    }
  }

  const unsubscribe = tripEvents.subscribe((message) => {
    io.to(room(message.tripId)).emit('trip:event', message);

    if (message.type === 'member.removed') {
      void cutOff(message.tripId, (s) => s.data.user._id.toString() === message.userId);
    }
    if (message.type === 'trip.deleted') {
      void cutOff(message.tripId, () => true);
    }
  });

  return {
    io,
    async close() {
      unsubscribe();
      await io.close();
    },
  };
}
