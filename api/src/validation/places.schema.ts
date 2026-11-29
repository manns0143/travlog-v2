import { z } from 'zod';
import { isCountryCode } from '@travlog/shared';

export const SESSION_TOKEN = /^[A-Za-z0-9-]{8,64}$/;
export const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;

const latLng = z.strictObject({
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
