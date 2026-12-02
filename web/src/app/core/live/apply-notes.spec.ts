import type { Note, TripLiveEvent, TripLiveMessage } from '@travlog/shared';
import { applyLiveNotes } from './apply-notes';

const note = (id: string, title: string): Note => ({
  id,
  tripId: 'trip-1',
  title,
  items: [],
  createdBy: 'user-1',
  createdAt: '',
  updatedAt: '',
});

const message = (event: TripLiveEvent) =>
  ({
    ...event,
    tripId: 'trip-1',
    by: { userId: 'user-2', name: 'Bob' },
    at: '',
  }) as TripLiveMessage;

describe('applyLiveNotes', () => {
  it('adds new notes and replaces updated ones', () => {
    const packing = note('a', 'Packing');
    expect(
      applyLiveNotes([packing], message({ type: 'note.upserted', note: note('b', 'Food') })),
    ).toEqual([packing, note('b', 'Food')]);
    expect(
      applyLiveNotes(
        [packing],
        message({ type: 'note.upserted', note: note('a', 'Packing list') }),
      ),
    ).toEqual([note('a', 'Packing list')]);
  });

  it('removes deleted notes and ignores other events', () => {
    expect(
      applyLiveNotes([note('a', 'x')], message({ type: 'note.deleted', noteId: 'a' })),
    ).toEqual([]);
    expect(applyLiveNotes([note('a', 'x')], message({ type: 'members.changed' }))).toBeNull();
  });
});
