import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Note, TripRole, UpdateNoteItemRequest } from '@travlog/shared';
import { LiveService } from '../../core/live/live.service';
import { MeService } from '../../core/me.service';
import { NotesService } from '../../core/notes.service';
import { TripsService } from '../../core/trips.service';
import { baseMe, baseTrip } from '../../../testing/fixtures';
import { TripNotePage } from './trip-note';

const packing: Note = {
  id: 'note-1',
  tripId: 'trip-1',
  title: 'Packing',
  items: [{ id: 'item-1', text: 'Passport', done: false, createdBy: 'user-1', createdAt: '' }],
  createdBy: 'user-1',
  createdAt: '',
  updatedAt: '',
};

async function open(myRole: TripRole) {
  const notes = {
    list: async () => [packing],
    updateItem: vi.fn(async (_t: string, _n: string, _i: string, body: UpdateNoteItemRequest) => ({
      ...packing,
      items: packing.items.map((i) => ({ ...i, done: body.done ?? i.done })),
    })),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'trips/:id/notes/:noteId', component: TripNotePage }],
        withComponentInputBinding(),
      ),
      { provide: TripsService, useValue: { get: async () => ({ ...baseTrip, myRole }) } },
      { provide: NotesService, useValue: notes },
      { provide: MeService, useValue: { me: signal(baseMe) } },
      { provide: LiveService, useValue: { status: signal('live'), watchTrip: () => () => {} } },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/trips/trip-1/notes/note-1', TripNotePage);
  const el = () => harness.routeNativeElement!;
  const until = (check: (page: HTMLElement) => void) =>
    vi.waitFor(() => {
      harness.detectChanges();
      check(el());
    });
  await until((page) => expect(page.textContent).toContain('Passport'));
  return { notes, el, until };
}

describe('TripNotePage', () => {
  it('ticks an item and saves it', async () => {
    const { notes, el, until } = await open('editor');
    el().querySelector<HTMLButtonElement>('.check')!.click();

    await until((page) => expect(page.querySelector('.item.done')).not.toBeNull());
    expect(notes.updateItem).toHaveBeenCalledWith('trip-1', 'note-1', 'item-1', { done: true });
  });

  it('lets viewers read but not change anything', async () => {
    const { el } = await open('viewer');
    expect(el().querySelector('.add-input')).toBeNull();
    expect(el().querySelector<HTMLButtonElement>('.check')!.disabled).toBe(true);
    expect(el().textContent).not.toContain('Delete note');
  });
});
