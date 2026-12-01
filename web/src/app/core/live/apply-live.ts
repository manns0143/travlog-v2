import type { Stop, TripLiveMessage } from '@travlog/shared';

export interface StopsUpdate {
  stops: Stop[];
  /** Days whose map lines must be redrawn ('all' = every day). */
  touched: (string | null)[] | 'all';
}

function upsert(stops: Stop[], stop: Stop): Stop[] {
  const index = stops.findIndex((s) => s.id === stop.id);
  if (index === -1) return [...stops, stop];
  const copy = stops.slice();
  copy[index] = stop;
  return copy;
}

/** Applies a live event to the itinerary. null = the event isn't about stops. */
export function applyLiveStops(stops: Stop[], message: TripLiveMessage): StopsUpdate | null {
  switch (message.type) {
    case 'stop.upserted': {
      const before = stops.find((s) => s.id === message.stop.id);
      const touched = before ? [before.date, message.stop.date] : [message.stop.date];
      return { stops: upsert(stops, message.stop), touched };
    }
    case 'stop.deleted': {
      const before = stops.find((s) => s.id === message.stopId);
      return {
        stops: stops.filter((s) => s.id !== message.stopId),
        touched: before ? [before.date] : [],
      };
    }
    case 'stops.replaced':
      return { stops: message.stops, touched: 'all' };
    default:
      return null;
  }
}

/** The toast text for a friend's change ("Bob added Pho Gia Truyen"). */
export function describeLiveEvent(message: TripLiveMessage, stopsBefore: Stop[]): string | null {
  const who = message.by.name.split(' ')[0] || 'Someone';
  switch (message.type) {
    case 'stop.upserted':
      return stopsBefore.some((s) => s.id === message.stop.id)
        ? `${who} updated ${message.stop.name}`
        : `${who} added ${message.stop.name}`;
    case 'stop.deleted': {
      const stop = stopsBefore.find((s) => s.id === message.stopId);
      return `${who} removed ${stop?.name ?? 'a stop'}`;
    }
    case 'stops.replaced':
      return `${who} rearranged the plan`;
    case 'trip.updated':
      return `${who} edited the trip`;
    case 'members.changed':
      return 'The people on this trip changed';
    default:
      return null;
  }
}
