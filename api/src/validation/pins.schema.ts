import { z } from 'zod';
import { PIN_CATEGORIES } from '@travlog/shared';
import { PLACE_ID, latLng } from './places.schema.ts';

const name = z.string().trim().min(1).max(80);
const note = z.string().trim().max(500).nullable().optional();
const category = z.enum(PIN_CATEGORIES);

export const createPinSchema = z.strictObject({
  name,
  location: latLng,
  category: category.optional(),
  note,
  placeId: z.string().regex(PLACE_ID).nullable().optional(),
  address: z.string().trim().max(300).nullable().optional(),
});

export const updatePinSchema = z
  .strictObject({ name: name.optional(), category: category.optional(), note })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });
