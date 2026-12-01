import type { Note, TripRole } from '@travlog/shared';
import { can } from '../auth/permissions.ts';
import { HttpError } from '../errors.ts';
import type { NoteRecord } from '../models/note.model.ts';
import type { TripRecord } from '../models/trip.model.ts';
import type { UserRecord } from '../models/user.model.ts';
import {
  MAX_ITEMS,
  countNotes,
  deleteNoteById,
  findNote,
  insertNote,
  isObjectId,
  listNotes,
  pullItem,
  pushItem,
  setItem,
  setTitle,
} from '../repositories/note.repository.ts';

export const MAX_NOTES = 50;

export function toNote(n: NoteRecord): Note {
  return {
    id: n._id.toString(),
    tripId: n.tripId.toString(),
    title: n.title,
    items: n.items.map((item) => ({
      id: item._id.toString(),
      text: item.text,
      done: item.done,
      createdBy: item.createdBy.toString(),
      createdAt: item.createdAt.toISOString(),
    })),
    createdBy: n.createdBy.toString(),
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

async function findOrThrow(trip: TripRecord, noteId: string): Promise<NoteRecord> {
  const note = await findNote(trip._id, noteId);
  if (!note) throw new HttpError(404, 'note_not_found');
  return note;
}

export async function listTripNotes(trip: TripRecord): Promise<Note[]> {
  return (await listNotes(trip._id)).map(toNote);
}

export async function createNote(trip: TripRecord, me: UserRecord, title?: string): Promise<Note> {
  if ((await countNotes(trip._id)) >= MAX_NOTES) {
    throw new HttpError(409, 'too_many_notes', `A trip can have at most ${MAX_NOTES} notes`);
  }
  return toNote(
    await insertNote({ tripId: trip._id, title: title ?? 'New note', createdBy: me._id }),
  );
}

export async function renameNote(trip: TripRecord, noteId: string, title: string): Promise<Note> {
  const note = await findOrThrow(trip, noteId);
  const updated = await setTitle(trip._id, note._id, title);
  if (!updated) throw new HttpError(404, 'note_not_found');
  return toNote(updated);
}

/** v1's rule: only the note's creator deletes the whole note (the owner may too, to tidy up). */
export async function deleteNote(
  trip: TripRecord,
  myRole: TripRole,
  me: UserRecord,
  noteId: string,
): Promise<void> {
  const note = await findOrThrow(trip, noteId);
  const isCreator = note.createdBy.equals(me._id) && can(myRole, 'content:edit');
  if (!isCreator && myRole !== 'owner') {
    throw new HttpError(403, 'not_your_note', 'Only the person who made this note can delete it');
  }
  await deleteNoteById(trip._id, note._id);
}

export async function addItem(
  trip: TripRecord,
  me: UserRecord,
  noteId: string,
  text: string,
): Promise<Note> {
  const note = await findOrThrow(trip, noteId);
  const updated = await pushItem(trip._id, note._id, { text, createdBy: me._id });
  if (!updated) {
    throw new HttpError(409, 'too_many_items', `A note can have at most ${MAX_ITEMS} items`);
  }
  return toNote(updated);
}

export async function updateItem(
  trip: TripRecord,
  noteId: string,
  itemId: string,
  changes: { text?: string; done?: boolean },
): Promise<Note> {
  const note = await findOrThrow(trip, noteId);
  const updated = isObjectId(itemId) ? await setItem(trip._id, note._id, itemId, changes) : null;
  if (!updated) throw new HttpError(404, 'item_not_found');
  return toNote(updated);
}

export async function removeItem(trip: TripRecord, noteId: string, itemId: string): Promise<Note> {
  const note = await findOrThrow(trip, noteId);
  if (!isObjectId(itemId) || !note.items.some((i) => i._id.toString() === itemId)) {
    throw new HttpError(404, 'item_not_found');
  }
  const updated = await pullItem(trip._id, note._id, itemId);
  if (!updated) throw new HttpError(404, 'note_not_found');
  return toNote(updated);
}
