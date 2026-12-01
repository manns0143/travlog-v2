import type { TripLiveEvent, TripLiveMessage } from '@travlog/shared';
import { makeStop } from '../../../testing/fixtures';
import { applyLiveStops, describeLiveEvent } from './apply-live';

const by = { userId: 'user-2', name: 'Bob Smith' };
const message = (event: TripLiveEvent) =>
  ({ ...event, tripId: 'trip-1', by, at: '2026-11-30T10:00:00.000Z' }) as TripLiveMessage;

describe('applying live events', () => {
  const lake = makeStop({ id: 'lake', name: 'Hoan Kiem Lake', date: '2026-11-07' });

  it('adds a new stop and redraws its day', () => {
    const pho = makeStop({ id: 'pho', name: 'Pho', date: '2026-11-08' });
    const update = applyLiveStops([lake], message({ type: 'stop.upserted', stop: pho }));
    expect(update?.stops.map((s) => s.id)).toEqual(['lake', 'pho']);
    expect(update?.touched).toEqual(['2026-11-08']);
  });

  it('moving a stop to another day redraws both days', () => {
    const moved = { ...lake, date: '2026-11-09' };
    const update = applyLiveStops([lake], message({ type: 'stop.upserted', stop: moved }));
    expect(update?.stops).toEqual([moved]);
    expect(update?.touched).toEqual(['2026-11-07', '2026-11-09']);
  });

  it('removes deleted stops, redraws everything on replace, ignores other events', () => {
    expect(applyLiveStops([lake], message({ type: 'stop.deleted', stopId: 'lake' }))).toEqual({
      stops: [],
      touched: ['2026-11-07'],
    });
    expect(applyLiveStops([lake], message({ type: 'stops.replaced', stops: [] }))?.touched).toBe(
      'all',
    );
    expect(applyLiveStops([lake], message({ type: 'trip.deleted' }))).toBeNull();
  });

  it('describes a friend’s change in a few words, by first name', () => {
    const pho = makeStop({ id: 'pho', name: 'Pho Gia Truyen' });
    expect(describeLiveEvent(message({ type: 'stop.upserted', stop: pho }), [])).toBe(
      'Bob added Pho Gia Truyen',
    );
    expect(describeLiveEvent(message({ type: 'stop.upserted', stop: lake }), [lake])).toBe(
      'Bob updated Hoan Kiem Lake',
    );
    expect(describeLiveEvent(message({ type: 'stop.deleted', stopId: 'lake' }), [lake])).toBe(
      'Bob removed Hoan Kiem Lake',
    );
    expect(describeLiveEvent(message({ type: 'stops.replaced', stops: [] }), [])).toBe(
      'Bob rearranged the plan',
    );
  });
});
