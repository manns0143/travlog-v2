import { z } from 'zod';
import { ROUTE_MODES, isCountryCode } from '@travlog/shared';

export const SESSION_TOKEN = /^[A-Za-z0-9-]{8,64}$/;
export const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
export const PHOTO_NAME = /^places\/[A-Za-z0-9_-]{10,300}\/photos\/[A-Za-z0-9_-]{10,1000}$/;

export const latLng = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const autocompleteSchema = z.strictObject({
  input: z.string().trim().min(1).max(100),
  sessionToken: z.string().regex(SESSION_TOKEN, 'Invalid session token'),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isCountryCode, { message: 'Unknown country code' })
    .optional(),
  near: latLng.optional(),
});

export const routeSchema = z.strictObject({
  from: latLng,
  to: latLng,
  mode: z.enum(ROUTE_MODES),
});

export const textSearchSchema = z.strictObject({
  query: z.string().trim().min(2).max(100),
  country: autocompleteSchema.shape.country,
  near: latLng.optional(),
});
