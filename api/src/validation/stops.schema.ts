import { z } from 'zod';
import { LEG_MODES, STOP_KINDS, isIsoDate } from '@travlog/shared';
import { PLACE_ID, latLng } from './places.schema.ts';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID = /^[a-f\d]{24}$/i;

const time = z.string().regex(HH_MM, 'Use HH:MM (24-hour)');
const isoDate = z.string().refine(isIsoDate, { message: 'Use a real date in YYYY-MM-DD form' });

const flight = z.strictObject({
  number: z.string().trim().max(12).nullable().optional(),
  departs: time.nullable().optional(),
  arrives: time.nullable().optional(),
});

const fields = {
  name: z.string().trim().min(1).max(100),
  location: latLng,
  date: isoDate.nullable().optional(),
  placeId: z.string().regex(PLACE_ID).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
  kind: z.enum(STOP_KINDS).optional(),
  arriveBy: z.enum(LEG_MODES).nullable().optional(),
  time: time.nullable().optional(),
  flight: flight.nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
};

export const createStopSchema = z.strictObject(fields);

export const updateStopSchema = z
  .strictObject({ ...fields, name: fields.name.optional(), location: latLng.optional() })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });

export const reorderStopsSchema = z.strictObject({
  date: isoDate.nullable(),
  stopIds: z.array(z.string().regex(OBJECT_ID)).max(300),
});
