import { InjectionToken } from '@angular/core';

export interface OfflineEntry {
  /** When this copy was saved (ms since 1970) */
  savedAt: number;
  body: unknown;
}

/** Where saved copies of API replies live. */
export interface OfflineStore {
  get(key: string): Promise<OfflineEntry | undefined>;
  put(key: string, entry: OfflineEntry): Promise<void>;
  clear(): Promise<void>;
}

/** In memory: for tests, and browsers without IndexedDB. */
export class MemoryOfflineStore implements OfflineStore {
  private readonly entries = new Map<string, OfflineEntry>();

  async get(key: string): Promise<OfflineEntry | undefined> {
    return this.entries.get(key);
  }

  async put(key: string, entry: OfflineEntry): Promise<void> {
    this.entries.set(key, entry);
  }

  async clear(): Promise<void> {
    this.entries.clear();
  }
}

const DB = 'travlog-offline';
const STORE = 'responses';

/** On the device, survives closing the app. */
export class IdbOfflineStore implements OfflineStore {
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    this.db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.db;
  }

  private async run<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  get(key: string): Promise<OfflineEntry | undefined> {
    return this.run('readonly', (s) => s.get(key) as IDBRequest<OfflineEntry | undefined>);
  }

  async put(key: string, entry: OfflineEntry): Promise<void> {
    await this.run('readwrite', (s) => s.put(entry, key));
  }

  async clear(): Promise<void> {
    await this.run('readwrite', (s) => s.clear());
  }
}

export const OFFLINE_STORE = new InjectionToken<OfflineStore>('OFFLINE_STORE', {
  providedIn: 'root',
  factory: () =>
    typeof indexedDB !== 'undefined' ? new IdbOfflineStore() : new MemoryOfflineStore(),
});
