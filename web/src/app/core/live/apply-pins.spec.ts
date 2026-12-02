import type { Pin, TripLiveEvent, TripLiveMessage } from '@travlog/shared';
import { applyLivePins, describePinEvent } from './apply-pins';

const pin = (id: string, name: string): Pin => ({
  id,
  tripId: 'trip-1',
  name,
  note: null,
  category: 'food',
  placeId: null,
  address: null,
  location: { lat: 21.03, lng: 105.85 },
  createdBy: 'user-2',
  createdAt: '',
  updatedAt: '',
});

const message = (event: TripLiveEvent) =>
  ({
    ...event,
    tripId: 'trip-1',
    by: { userId: 'user-2', name: 'Bob Smith' },
    at: '',
  }) as TripLiveMessage;

describe('live pins', () => {
  it('adds, replaces and removes pins; ignores other events', () => {
    const pho = pin('a', 'Pho');
    expect(applyLivePins([], message({ type: 'pin.upserted', pin: pho }))).toEqual([pho]);
    expect(
      applyLivePins([pho], message({ type: 'pin.upserted', pin: pin('a', 'Pho 10') })),
    ).toEqual([pin('a', 'Pho 10')]);
    expect(applyLivePins([pho], message({ type: 'pin.deleted', pinId: 'a' }))).toEqual([]);
    expect(applyLivePins([pho], message({ type: 'members.changed' }))).toBeNull();
  });

  it('describes pin changes by first name', () => {
    const pho = pin('a', 'Pho Gia Truyen');
    expect(describePinEvent(message({ type: 'pin.upserted', pin: pho }), [])).toBe(
      'Bob pinned Pho Gia Truyen',
    );
    expect(describePinEvent(message({ type: 'pin.upserted', pin: pho }), [pho])).toBe(
      'Bob updated the pin Pho Gia Truyen',
    );
    expect(describePinEvent(message({ type: 'pin.deleted', pinId: 'a' }), [pho])).toBe(
      'Bob removed the pin Pho Gia Truyen',
    );
  });
});
