import type { ZodType } from 'zod';
import { HttpError } from '../errors.ts';

/** Validates a request body; throws a 400 listing every problem if it's invalid. */
export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(
      400,
      'invalid_body',
      'Some fields are invalid',
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
