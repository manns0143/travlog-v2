import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Note, NoteItem } from '@travlog/shared';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { MeService } from '../me.service';
import { ToastService } from '../toast.service';
import { offlineInterceptor } from './offline.interceptor';
import { MemoryOfflineStore, OFFLINE_STORE } from './offline-store';
import { outboxInterceptor } from './outbox.interceptor';
import { applyOps, enqueue, type OutboxOp } from './outbox-ops';
import { OutboxService } from './outbox.service';

const NOTES_URL = `${environment.apiUrl}/trips/t1/notes`;
const ITEMS_URL = `${NOTES_URL}/n1/items`;
const networkDown = new ProgressEvent('error');

const item = (id: string, text: string, done = false): NoteItem => ({
  id,
  text,
  done,
  createdBy: 'u1',
  createdAt: '',
});
const note = (items: NoteItem[]): Note => ({
  id: 'n1',
  tripId: 't1',
  title: 'Packing',
  items,
  createdBy: 'u1',
  createdAt: '',
  updatedAt: '',
});

async function setup() {
  localStorage.clear();
  const store = new MemoryOfflineStore();
  await store.put(NOTES_URL, { savedAt: 1, body: [note([item('i1', 'Passport')])] });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([outboxInterceptor, offlineInterceptor])),
      provideHttpClientTesting(),
      { provide: OFFLINE_STORE, useValue: store },
      { provide: AuthService, useValue: { user: signal({ uid: 'u1' }) } },
      { provide: MeService, useValue: { me: signal({ id: 'u1' }) } },
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    ctrl: TestBed.inject(HttpTestingController),
    outbox: TestBed.inject(OutboxService),
    toast: TestBed.inject(ToastService),
  };
}

/** Adds "Sunscreen" with no network; returns its temporary id. */
async function addOffline(http: HttpClient, ctrl: HttpTestingController): Promise<string> {
  const res = firstValueFrom(http.post<Note>(ITEMS_URL, { text: 'Sunscreen' }));
  ctrl.expectOne(ITEMS_URL).error(networkDown);
  return (await res).items.find((i) => i.text === 'Sunscreen')!.id;
}

describe('outbox', () => {
  it('folds changes to a line that was never sent', () => {
    const base = { tripId: 't1', noteId: 'n1', at: '' };
    const add: OutboxOp = { ...base, id: '1', kind: 'add', tempId: 'offline-a', text: 'Sunscren' };
    let queue = enqueue([], add);
    queue = enqueue(queue, {
      ...base,
      id: '2',
      kind: 'update',
      itemId: 'offline-a',
      body: { text: 'Sunscreen', done: true },
    });
    expect(queue).toEqual([
      { ...add, text: 'Sunscreen' },
      expect.objectContaining({ kind: 'update', itemId: 'offline-a', body: { done: true } }),
    ]);

    queue = enqueue(queue, { ...base, id: '3', kind: 'remove', itemId: 'offline-a' });
    expect(queue).toEqual([]); // never existed: nothing to send
  });

  it('shows the notes as they will be, without changing the saved copy', () => {
    const base = { tripId: 't1', noteId: 'n1', at: '' };
    const notes = [note([item('i1', 'Passport'), item('i2', 'Charger')])];
    const result = applyOps(
      notes,
      [
        { ...base, id: '1', kind: 'add', tempId: 'offline-a', text: 'Sunscreen' },
        { ...base, id: '2', kind: 'update', itemId: 'i1', body: { done: true } },
        { ...base, id: '3', kind: 'remove', itemId: 'i2' },
      ],
      'u1',
    );
    expect(result[0]!.items.map((i) => [i.id, i.text, i.done])).toEqual([
      ['i1', 'Passport', true],
      ['offline-a', 'Sunscreen', false],
    ]);
    expect(notes[0]!.items).toHaveLength(2);
  });

  it('queues changes made with no network and shows them straight away', async () => {
    const { http, ctrl, outbox } = await setup();
    const tempId = await addOffline(http, ctrl);
    expect(tempId).toMatch(/^offline-/);
    expect(outbox.count()).toBe(1);

    // Ticking the new line goes straight to the queue: no request at all
    const ticked = await firstValueFrom(http.patch<Note>(`${ITEMS_URL}/${tempId}`, { done: true }));
    ctrl.expectNone(`${ITEMS_URL}/${tempId}`);
    expect(ticked.items.find((i) => i.id === tempId)?.done).toBe(true);
    expect(outbox.count()).toBe(2);

    // Reading the notes offline: the saved copy plus the waiting changes
    const list = firstValueFrom(http.get<Note[]>(NOTES_URL));
    ctrl.expectOne(NOTES_URL).error(networkDown);
    expect((await list)[0]!.items.map((i) => `${i.text}:${i.done}`)).toEqual([
      'Passport:false',
      'Sunscreen:true',
    ]);
  });

  it('sends the queue in order, using the real id the server gives a new line', async () => {
    const { http, ctrl, outbox, toast } = await setup();
    const tempId = await addOffline(http, ctrl);
    await firstValueFrom(http.patch<Note>(`${ITEMS_URL}/${tempId}`, { done: true }));

    const flushing = outbox.flush();
    const post = await vi.waitFor(() => ctrl.expectOne({ method: 'POST', url: ITEMS_URL }));
    expect(post.request.body).toEqual({ text: 'Sunscreen' });
    post.flush(note([item('i1', 'Passport'), item('i2', 'Sunscreen')]));

    const patch = await vi.waitFor(() =>
      ctrl.expectOne({ method: 'PATCH', url: `${ITEMS_URL}/i2` }),
    );
    expect(patch.request.body).toEqual({ done: true });
    patch.flush(note([item('i1', 'Passport'), item('i2', 'Sunscreen', true)]));

    await flushing;
    expect(outbox.count()).toBe(0);
    expect(toast.message()).toBe('Saved 2 changes made offline');
  });

  it('keeps changes while the network is down, and reports ones the server refuses', async () => {
    const { http, ctrl, outbox, toast } = await setup();
    const res = firstValueFrom(http.patch<Note>(`${ITEMS_URL}/i1`, { done: true }));
    ctrl.expectOne(`${ITEMS_URL}/i1`).error(networkDown);
    await res;
    expect(outbox.count()).toBe(1);

    // Still no network: kept for later
    let flushing = outbox.flush();
    (await vi.waitFor(() => ctrl.expectOne(`${ITEMS_URL}/i1`))).error(networkDown);
    await flushing;
    expect(outbox.count()).toBe(1);

    // Someone deleted that line meanwhile: dropped, and you're told
    flushing = outbox.flush();
    (await vi.waitFor(() => ctrl.expectOne(`${ITEMS_URL}/i1`))).flush(
      { error: 'not_found' },
      { status: 404, statusText: 'Not Found' },
    );
    await flushing;
    expect(outbox.count()).toBe(0);
    expect(toast.message()).toContain('couldn’t be saved');
  });
});
