import mongoose, { type Types } from 'mongoose';
import { NoteModel, type NoteRecord } from '../models/note.model.ts';

const OBJECT_ID = /^[a-f\d]{24}$/i;
export const isObjectId = (id: string) => OBJECT_ID.test(id);

export const MAX_ITEMS = 200;

export function listNotes(tripId: Types.ObjectId): Promise<NoteRecord[]> {
  return NoteModel.find({ tripId }).sort({ createdAt: 1 }).lean<NoteRecord[]>();
}

export async function findNote(tripId: Types.ObjectId, noteId: string): Promise<NoteRecord | null> {
  if (!isObjectId(noteId)) return null;
  return NoteModel.findOne({ _id: noteId, tripId }).lean<NoteRecord>();
}

export function countNotes(tripId: Types.ObjectId): Promise<number> {
  return NoteModel.countDocuments({ tripId });
}

export async function insertNote(fields: {
  tripId: Types.ObjectId;
  title: string;
  createdBy: Types.ObjectId;
}): Promise<NoteRecord> {
  const note = await NoteModel.create({ ...fields, items: [] });
  return note.toObject() as NoteRecord;
}

const after = { returnDocument: 'after' as const, runValidators: true };

export function setTitle(tripId: Types.ObjectId, noteId: Types.ObjectId, title: string) {
  return NoteModel.findOneAndUpdate(
    { _id: noteId, tripId },
    { $set: { title } },
    after,
  ).lean<NoteRecord>();
}

/** Adds an item in ONE operation, only while the note has fewer than MAX_ITEMS. null = full. */
export function pushItem(
  tripId: Types.ObjectId,
  noteId: Types.ObjectId,
  item: { text: string; createdBy: Types.ObjectId },
) {
  return NoteModel.findOneAndUpdate(
    { _id: noteId, tripId, [`items.${MAX_ITEMS - 1}`]: { $exists: false } },
    {
      $push: {
        items: {
          _id: new mongoose.Types.ObjectId(),
          text: item.text,
          done: false,
          createdBy: item.createdBy,
          createdAt: new Date(),
        },
      },
    },
    after,
  ).lean<NoteRecord>();
}

/**
 * Changes ONE item in place ("items.$" = the item that matched), without rewriting the list,
 * so two people ticking different items at once can't overwrite each other. null = no such item.
 */
export function setItem(
  tripId: Types.ObjectId,
  noteId: Types.ObjectId,
  itemId: string,
  changes: { text?: string; done?: boolean },
) {
  const set: Record<string, unknown> = {};
  if (changes.text !== undefined) set['items.$.text'] = changes.text;
  if (changes.done !== undefined) set['items.$.done'] = changes.done;
  return NoteModel.findOneAndUpdate(
    { _id: noteId, tripId, 'items._id': itemId },
    { $set: set },
    after,
  ).lean<NoteRecord>();
}

export function pullItem(tripId: Types.ObjectId, noteId: Types.ObjectId, itemId: string) {
  return NoteModel.findOneAndUpdate(
    { _id: noteId, tripId },
    { $pull: { items: { _id: itemId } } },
    after,
  ).lean<NoteRecord>();
}

export async function deleteNoteById(
  tripId: Types.ObjectId,
  noteId: Types.ObjectId,
): Promise<void> {
  await NoteModel.deleteOne({ _id: noteId, tripId });
}

export async function deleteNotesOfTrip(tripId: Types.ObjectId): Promise<void> {
  await NoteModel.deleteMany({ tripId });
}
