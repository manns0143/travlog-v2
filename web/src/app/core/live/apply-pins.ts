import type { Pin, TripLiveMessage } from '@travlog/shared';

/** Applies a live pin event. null = the event isn't about pins. */
export function applyLivePins(pins: Pin[], message: TripLiveMessage): Pin[] | null {
  if (message.type === 'pin.upserted') {
    const index = pins.findIndex((p) => p.id === message.pin.id);
    if (index === -1) return [...pins, message.pin];
    const copy = pins.slice();
    copy[index] = message.pin;
    return copy;
  }
  if (message.type === 'pin.deleted') {
    return pins.filter((p) => p.id !== message.pinId);
  }
  return null;
}

/** The toast text for a friend's pin change. */
export function describePinEvent(message: TripLiveMessage, pinsBefore: Pin[]): string | null {
  const who = message.by.name.split(' ')[0] || 'Someone';
  if (message.type === 'pin.upserted') {
    return pinsBefore.some((p) => p.id === message.pin.id)
      ? `${who} updated the pin ${message.pin.name}`
      : `${who} pinned ${message.pin.name}`;
  }
  if (message.type === 'pin.deleted') {
    const pin = pinsBefore.find((p) => p.id === message.pinId);
    return `${who} removed the pin ${pin?.name ?? ''}`.trim();
  }
  return null;
}
