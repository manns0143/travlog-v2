import type { Router } from 'express';
import { tripEvents } from '../events/trip-events.ts';
import { getTrip, getTripRole, loadTrip, requireTripPermission } from '../middleware/load-trip.ts';
import { getUser } from '../middleware/load-user.ts';
import {
  addItem,
  createNote,
  deleteNote,
  listTripNotes,
  removeItem,
  renameNote,
  updateItem,
} from '../services/notes.service.ts';
import { param } from '../utils/param.ts';
import {
  addItemSchema,
  createNoteSchema,
  updateItemSchema,
  updateNoteSchema,
} from '../validation/notes.schema.ts';
import { parseBody } from '../validation/parse.ts';

/** Adds the notes routes to the trips router (which already checked sign-in). */
export function registerNoteRoutes(router: Router): void {
  const edit = [loadTrip, requireTripPermission('content:edit')];

  router.get('/:tripId/notes', loadTrip, requireTripPermission('trip:view'), async (req, res) => {
    res.json(await listTripNotes(getTrip(req)));
  });

  router.post('/:tripId/notes', ...edit, async (req, res) => {
    const { title } = parseBody(createNoteSchema, req.body ?? {});
    const note = await createNote(getTrip(req), getUser(req), title);
    tripEvents.publish(note.tripId, getUser(req), { type: 'note.upserted', note });
    res.status(201).json(note);
  });

  router.patch('/:tripId/notes/:noteId', ...edit, async (req, res) => {
    const { title } = parseBody(updateNoteSchema, req.body);
    const note = await renameNote(getTrip(req), param(req.params.noteId), title);
    tripEvents.publish(note.tripId, getUser(req), { type: 'note.upserted', note });
    res.json(note);
  });

  // Who may delete a particular note is decided in the service (creator / owner)
  router.delete('/:tripId/notes/:noteId', loadTrip, async (req, res) => {
    const noteId = param(req.params.noteId);
    const trip = getTrip(req);
    await deleteNote(trip, getTripRole(req), getUser(req), noteId);
    tripEvents.publish(trip._id.toString(), getUser(req), { type: 'note.deleted', noteId });
    res.status(204).end();
  });

  router.post('/:tripId/notes/:noteId/items', ...edit, async (req, res) => {
    const { text } = parseBody(addItemSchema, req.body);
    const note = await addItem(getTrip(req), getUser(req), param(req.params.noteId), text);
    tripEvents.publish(note.tripId, getUser(req), { type: 'note.upserted', note });
    res.status(201).json(note);
  });

  router.patch('/:tripId/notes/:noteId/items/:itemId', ...edit, async (req, res) => {
    const changes = parseBody(updateItemSchema, req.body);
    const note = await updateItem(
      getTrip(req),
      param(req.params.noteId),
      param(req.params.itemId),
      changes,
    );
    tripEvents.publish(note.tripId, getUser(req), { type: 'note.upserted', note });
    res.json(note);
  });

  router.delete('/:tripId/notes/:noteId/items/:itemId', ...edit, async (req, res) => {
    const note = await removeItem(getTrip(req), param(req.params.noteId), param(req.params.itemId));
    tripEvents.publish(note.tripId, getUser(req), { type: 'note.upserted', note });
    res.json(note);
  });
}
