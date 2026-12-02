import type { Note, TripLiveMessage } from '@travlog/shared';

/** Applies a live note event to a list of notes. null = the event isn't about notes. */
export function applyLiveNotes(notes: Note[], message: TripLiveMessage): Note[] | null {
  if (message.type === 'note.upserted') {
    const index = notes.findIndex((n) => n.id === message.note.id);
    if (index === -1) return [...notes, message.note];
    const copy = notes.slice();
    copy[index] = message.note;
    return copy;
  }
  if (message.type === 'note.deleted') {
    return notes.filter((n) => n.id !== message.noteId);
  }
  return null;
}
