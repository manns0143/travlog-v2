import { z } from 'zod';
import { isCountryCode } from '@travlog/shared';

/** PATCH /me body. strictObject = any unknown field is rejected. */
export const updateMeSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(60).optional(),
    homeCountry: z
      .string()
      .trim()
      .toUpperCase()
      .refine(isCountryCode, { message: 'Unknown country code' })
      .optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });
