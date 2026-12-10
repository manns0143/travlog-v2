import type { Note, UpdateNoteItemRequest } from '@travlog/shared';

/** Lines added offline get this id until the server gives them a real one. */
export const TEMP_PREFIX = 'offline-';
export const isTemp = (id: string) => id.startsWith(TEMP_PREFIX);

interface Base {
  /** This change's own id */
  id: string;
  tripId: string;
  noteId: string;
  /** When it was made (ISO) */
  at: string;
}

export type AddOp = Base & { kind: 'add'; tempId: string; text: string };
export type UpdateOp = Base & { kind: 'update'; itemId: string; body: UpdateNoteItemRequest };
export type RemoveOp = Base & { kind: 'remove'; itemId: string };
export type OutboxOp = AddOp | UpdateOp | RemoveOp;

export interface NoteItemMatch {
  kind: OutboxOp['kind'];
  tripId: string;
  noteId: string;
  itemId?: string;
}

const ITEMS = /^\/trips\/([^/]+)\/notes\/([^/]+)\/items(?:\/([^/]+))?$/;

/** Is this request a change to a note line? (path = without the API address) */
export function matchNoteItemRequest(method: string, path: string): NoteItemMatch | null {
  const m = ITEMS.exec(path);
  if (!m) return null;
  const tripId = decodeURIComponent(m[1]!);
  const noteId = decodeURIComponent(m[2]!);
  const itemId = m[3] ? decodeURIComponent(m[3]) : undefined;
  if (method === 'POST' && !itemId) return { kind: 'add', tripId, noteId };
  if (method === 'PATCH' && itemId) return { kind: 'update', tripId, noteId, itemId };
  if (method === 'DELETE' && itemId) return { kind: 'remove', tripId, noteId, itemId };
  return null;
}

/**
 * Adds a change to the queue. Changes to a line that was never sent are folded in:
 * deleting it cancels everything about it; a new text goes straight into the add.
 */
export function enqueue(queue: OutboxOp[], op: OutboxOp): OutboxOp[] {
  if (op.kind === 'add' || !isTemp(op.itemId)) return [...queue, op];
  const target = op.itemId;

  if (op.kind === 'remove') {
    return queue.filter(
      (o) =>
        !(o.kind === 'add' && o.tempId === target) && !(o.kind !== 'add' && o.itemId === target),
    );
  }

  const add = queue.find((o): o is AddOp => o.kind === 'add' && o.tempId === target);
  if (!add) return [...queue, op];
  const { text, ...rest } = op.body;
  const next = text === undefined ? queue : queue.map((o) => (o === add ? { ...add, text } : o));
  return Object.keys(rest).length > 0 ? [...next, { ...op, body: rest }] : next;
}

/** The notes as they will be once the queue is sent. Doesn't change the input. */
export function applyOps(notes: Note[], ops: OutboxOp[], me = ''): Note[] {
  if (ops.length === 0) return notes;
  return notes.map((note) => {
    const mine = ops.filter((o) => o.noteId === note.id && o.tripId === note.tripId);
    if (mine.length === 0) return note;
    let items = note.items;
    for (const op of mine) {
      if (op.kind === 'add') {
        items = [
          ...items,
          { id: op.tempId, text: op.text, done: false, createdBy: me, createdAt: op.at },
        ];
      } else if (op.kind === 'update') {
        items = items.map((i) => (i.id === op.itemId ? { ...i, ...op.body } : i));
      } else {
        items = items.filter((i) => i.id !== op.itemId);
      }
    }
    return { ...note, items };
  });
}
