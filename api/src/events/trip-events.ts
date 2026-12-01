import { EventEmitter } from 'node:events';
import type { TripLiveEvent, TripLiveMessage } from '@travlog/shared';
import { logger } from '../logger.ts';
import type { UserRecord } from '../models/user.model.ts';

type Listener = (message: TripLiveMessage) => void;

/**
 * In-process event bus: routes publish after a successful change; the live connection forwards to phones.
 * With more than one API server, this would become Redis pub/sub so every server hears every event.
 */
class TripEventBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  publish(tripId: string, by: UserRecord, event: TripLiveEvent): void {
    const message = {
      ...event,
      tripId,
      by: { userId: by._id.toString(), name: by.name },
      at: new Date().toISOString(),
    } as TripLiveMessage;

    for (const listener of this.emitter.listeners('message') as Listener[]) {
      try {
        listener(message);
      } catch (err) {
        // A broken listener must never fail the request that caused the event
        logger.error({ err, type: event.type }, 'trip event listener failed');
      }
    }
  }

  /** Returns a function that stops listening. */
  subscribe(listener: Listener): () => void {
    this.emitter.on('message', listener);
    return () => this.emitter.off('message', listener);
  }
}

export const tripEvents = new TripEventBus();
