import { UsageModel } from '../models/usage.model.ts';

export interface Counter {
  scope: string;
  kind: string;
  period: string;
}

const isDuplicateKey = (err: unknown) => (err as { code?: unknown }).code === 11000;

/**
 * Adds 1 to the counter ONLY if it's below the limit, as one atomic operation.
 * Returns false when the limit is reached. Safe when many requests arrive at once.
 */
export async function incrementIfBelow(
  counter: Counter,
  limit: number,
  expiresAt: Date,
): Promise<boolean> {
  if (limit <= 0) return false;
  const underLimit = { ...counter, n: { $lt: limit } };

  try {
    const doc = await UsageModel.findOneAndUpdate(
      underLimit,
      { $inc: { n: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, returnDocument: 'after' },
    ).lean();
    return doc !== null;
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    // Either the counter is AT its limit (so the upsert tried to create a duplicate),
    // or another request created it a moment ago. Try once more, without creating.
    const doc = await UsageModel.findOneAndUpdate(
      underLimit,
      { $inc: { n: 1 } },
      { returnDocument: 'after' },
    ).lean();
    return doc !== null;
  }
}

export async function decrement(counter: Counter): Promise<void> {
  await UsageModel.updateOne(counter, { $inc: { n: -1 } });
}
