import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { CreatedInvite, Note, Trip, TripLiveMessage } from '@travlog/shared';
import { tripEvents } from '../src/events/trip-events.ts';
import { NoteModel } from '../src/models/note.model.ts';
import { app, as, createTrip, resetDb, signUp, startDb, type Person } from './support/setup.ts';

let trip: Trip;
const ids = {} as Record<Person, string>;
let events: TripLiveMessage[] = [];
let unsubscribe: () => void = () => {};
let stopDb: () => Promise<void>;

beforeAll(async () => {
  stopDb = await startDb();
  await NoteModel.init();
});

afterAll(async () => {
  await stopDb();
});

beforeEach(async () => {
  await Promise.all([resetDb(), NoteModel.deleteMany({})]);
  for (const who of ['alice', 'bob', 'carol', 'dave'] as Person[])
    ids[who] = await signUp(who, 'IN');
  trip = await createTrip('alice', { name: 'Vietnam 2026', destination: 'VN' });
  await join('bob', 'editor');
  await join('dave', 'editor');
  await join('carol', 'viewer');
  events = [];
  unsubscribe = tripEvents.subscribe((m) => events.push(m));
});

afterEach(() => unsubscribe());

async function join(who: Person, role: 'editor' | 'viewer') {
  const invite = await request(app)
    .post(`/trips/${trip.id}/invites`)
    .set(as('alice'))
    .send({ role });
  await request(app)
    .post('/invites/accept')
    .set(as(who))
    .send({ token: (invite.body as CreatedInvite).token });
}

const notesUrl = () => `/trips/${trip.id}/notes`;

async function newNote(who: Person, title?: string): Promise<Note> {
  const res = await request(app)
    .post(notesUrl())
    .set(as(who))
    .send(title ? { title } : {});
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Note;
}

async function addItem(who: Person, note: Note, text: string): Promise<Note> {
  const res = await request(app).post(`${notesUrl()}/${note.id}/items`).set(as(who)).send({ text });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as Note;
}

const tick = (who: Person, note: Note, itemId: string, done = true) =>
  request(app).patch(`${notesUrl()}/${note.id}/items/${itemId}`).set(as(who)).send({ done });

describe('notes', () => {
  it('editors create notes everyone can read; viewers can’t create; outsiders get 404', async () => {
    const note = await newNote('bob');
    expect(note).toMatchObject({ title: 'New note', items: [], createdBy: ids.bob });

    const list = await request(app).get(notesUrl()).set(as('carol'));
    expect(list.body).toHaveLength(1);
    expect((await request(app).post(notesUrl()).set(as('carol')).send({})).status).toBe(403);

    await signUp('alice', 'IN'); // (alice is the owner; outsider check uses a fresh trip)
    const other = await createTrip('carol', { destination: 'JP' });
    expect((await request(app).get(`/trips/${other.id}/notes`).set(as('bob'))).status).toBe(404);
  });

  it('anyone who can edit adds, ticks, rewords and removes items', async () => {
    let note = await newNote('bob', 'Food to try');
    note = await addItem('dave', note, 'Bun cha');
    const item = note.items[0]!;
    expect(item).toMatchObject({ text: 'Bun cha', done: false, createdBy: ids.dave });

    expect((await tick('bob', note, item.id)).body.items[0].done).toBe(true);
    const reworded = await request(app)
      .patch(`${notesUrl()}/${note.id}/items/${item.id}`)
      .set(as('alice'))
      .send({ text: 'Bun cha Huong Lien' });
    expect(reworded.body.items[0]).toMatchObject({ text: 'Bun cha Huong Lien', done: true });

    const removed = await request(app)
      .delete(`${notesUrl()}/${note.id}/items/${item.id}`)
      .set(as('bob'));
    expect(removed.body.items).toEqual([]);
    expect((await tick('carol', note, item.id)).status).toBe(403); // viewers can't tick
  });

  it('two people ticking different items at the same moment both stick', async () => {
    let note = await newNote('bob', 'Packing');
    note = await addItem('bob', note, 'Passport');
    note = await addItem('bob', note, 'Charger');
    const [passport, charger] = note.items;

    await Promise.all([tick('bob', note, passport!.id), tick('dave', note, charger!.id)]);

    const saved = (await request(app).get(notesUrl()).set(as('alice'))).body as Note[];
    expect(saved[0]!.items.map((i) => i.done)).toEqual([true, true]);
  });

  it('only the creator (or the owner) can delete the whole note', async () => {
    const note = await newNote('bob');
    const byOtherEditor = await request(app).delete(`${notesUrl()}/${note.id}`).set(as('dave'));
    expect(byOtherEditor.status).toBe(403);
    expect(byOtherEditor.body.error).toBe('not_your_note');

    expect((await request(app).delete(`${notesUrl()}/${note.id}`).set(as('bob'))).status).toBe(204);
    const owners = await newNote('dave');
    expect((await request(app).delete(`${notesUrl()}/${owners.id}`).set(as('alice'))).status).toBe(
      204,
    );
  });

  it('enforces limits and rejects invalid input', async () => {
    const note = await newNote('bob');
    const items = await request(app)
      .post(`${notesUrl()}/${note.id}/items`)
      .set(as('bob'))
      .send({ text: 'x'.repeat(201) });
    expect(items.status).toBe(400);
    expect(
      (await request(app).post(notesUrl()).set(as('bob')).send({ title: 'ok', colour: 'red' }))
        .status,
    ).toBe(400);

    await NoteModel.updateOne(
      { _id: note.id },
      {
        $push: {
          items: {
            $each: Array.from({ length: 200 }, (_, i) => ({
              _id: new mongoose.Types.ObjectId(),
              text: `Item ${i}`,
              done: false,
              createdBy: new mongoose.Types.ObjectId(ids.bob),
              createdAt: new Date(),
            })),
          },
        },
      },
    );
    const full = await request(app)
      .post(`${notesUrl()}/${note.id}/items`)
      .set(as('bob'))
      .send({ text: 'One more' });
    expect(full.status).toBe(409);
    expect(full.body.error).toBe('too_many_items');
  });

  it('announces every change live', async () => {
    let note = await newNote('bob');
    note = await addItem('bob', note, 'Passport');
    await tick('bob', note, note.items[0]!.id);
    await request(app).patch(`${notesUrl()}/${note.id}`).set(as('bob')).send({ title: 'Packing' });
    await request(app).delete(`${notesUrl()}/${note.id}/items/${note.items[0]!.id}`).set(as('bob'));
    await request(app).delete(`${notesUrl()}/${note.id}`).set(as('bob'));

    expect(events.map((e) => e.type)).toEqual([
      'note.upserted',
      'note.upserted',
      'note.upserted',
      'note.upserted',
      'note.upserted',
      'note.deleted',
    ]);
    expect(events[3]).toMatchObject({ note: { title: 'Packing' } });
  });

  it('deleting the trip deletes its notes', async () => {
    await newNote('bob');
    await request(app).delete(`/trips/${trip.id}`).set(as('alice'));
    expect(await NoteModel.countDocuments({})).toBe(0);
  });
});
