import { z } from 'zod';

const title = z.string().trim().min(1).max(60);
const text = z.string().trim().min(1).max(200);

export const createNoteSchema = z.strictObject({ title: title.optional() });

export const updateNoteSchema = z.strictObject({ title });

export const addItemSchema = z.strictObject({ text });

export const updateItemSchema = z
  .strictObject({ text: text.optional(), done: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });
