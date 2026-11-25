import mongoose from 'mongoose';

const PING_TIMEOUT_MS = 2_000;

export async function connectDb(uri: string): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

/** True only if we are connected AND the database answers a ping quickly. */
export async function pingDb(): Promise<boolean> {
  const db = mongoose.connection.db;
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected || !db) {
    return false;
  }
  try {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('ping timeout')), PING_TIMEOUT_MS).unref();
    });
    await Promise.race([db.command({ ping: 1 }), timeout]);
    return true;
  } catch {
    return false;
  }
}
