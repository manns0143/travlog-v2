import type { LegMode, Stop, StopKind, UpdateStopRequest } from '@travlog/shared';

/** What the editor's form holds (empty strings = not set). */
export interface StopForm {
  name: string;
  kind: StopKind;
  /** null = Ideas (no day) */
  date: string | null;
  arriveBy: LegMode;
  time: string;
  note: string;
  flight: { number: string; departs: string; arrives: string };
}

/** Only the fields that differ from the saved stop, so a save never touches anything else. */
export function stopChanges(stop: Stop, form: StopForm): UpdateStopRequest {
  const changes: UpdateStopRequest = {};

  const name = form.name.trim();
  if (name !== stop.name) changes.name = name;
  if (form.kind !== stop.kind) changes.kind = form.kind;
  if (form.date !== stop.date) changes.date = form.date;

  // "Road" is stored as null (it's the default way of getting somewhere)
  const savedLeg = stop.arriveBy === 'road' ? null : stop.arriveBy;
  const formLeg = form.arriveBy === 'road' ? null : form.arriveBy;
  if (formLeg !== savedLeg) changes.arriveBy = formLeg;

  const time = form.time || null;
  if (time !== stop.time) changes.time = time;

  const note = form.note.trim() || null;
  if (note !== stop.note) changes.note = note;

  if (form.arriveBy === 'flight') {
    const flight = {
      number: form.flight.number.trim() || null,
      departs: form.flight.departs || null,
      arrives: form.flight.arrives || null,
    };
    const saved = stop.flight ?? { number: null, departs: null, arrives: null };
    if (
      flight.number !== saved.number ||
      flight.departs !== saved.departs ||
      flight.arrives !== saved.arrives
    ) {
      changes.flight = flight;
    }
  }
  // Switching away from a flight needs no flight field: the API clears it by itself

  return changes;
}
