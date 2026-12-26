import { CloudError, type SaveSlot, type SlotId } from './cloud';

/** Owner of the games saved without an account. */
export const GUEST = 'guest';

/** A saved game on this device. */
export interface LocalSave extends SaveSlot {
  /** Account id, or `GUEST`. */
  owner: string;
  /** `savedAt` of the online game this one continues, or null when it was never online. */
  base: number | null;
  /** True until the account holds this game too. Always false for a guest. */
  pending: boolean;
  /** State of the last upload whose answer never came: it may have reached the account all the same. */
  sent: string | null;
}

/** Saved games kept on this device. */
export interface LocalSaves {
  /** False when the browser gives no lasting storage, so the games last as long as the page. */
  durable(): Promise<boolean>;
  all(owner: string): Promise<LocalSave[]>;
  get(owner: string, slot: SlotId): Promise<LocalSave | undefined>;
  put(save: LocalSave): Promise<void>;
  remove(owner: string, slot: SlotId): Promise<void>;
}

/** Keeps the games in memory: used when the browser refuses to store data, and by the unit tests. */
export class MemorySaves implements LocalSaves {
  private games = new Map<string, LocalSave>();
  private lasting: boolean;

  constructor(lasting = false) {
    this.lasting = lasting;
  }

  async durable(): Promise<boolean> { return this.lasting; }
  async all(owner: string): Promise<LocalSave[]> { return [...this.games.values()].filter((g) => g.owner === owner).map((g) => ({ ...g })); }
  async get(owner: string, slot: SlotId): Promise<LocalSave | undefined> {
    const game = this.games.get(`${owner}/${slot}`);
    return game && { ...game };
  }
  async put(save: LocalSave): Promise<void> { this.games.set(`${save.owner}/${save.slot}`, { ...save }); }
  async remove(owner: string, slot: SlotId): Promise<void> { this.games.delete(`${owner}/${slot}`); }
}

const DATABASE = 'game-dnd';
const TABLE = 'saves';

const answer = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** Keeps the games in IndexedDB, or in memory when the browser refuses. */
export class DeviceSaves implements LocalSaves {
  private memory = new MemorySaves();
  private opening: Promise<IDBDatabase | null> | null = null;
  private asked = false;

  async durable(): Promise<boolean> {
    return (await this.open()) !== null;
  }

  async all(owner: string): Promise<LocalSave[]> {
    const db = await this.open();
    if (!db) return this.memory.all(owner);
    const games = await answer(db.transaction(TABLE).objectStore(TABLE).getAll() as IDBRequest<LocalSave[]>);
    return games.filter((g) => g.owner === owner);
  }

  async get(owner: string, slot: SlotId): Promise<LocalSave | undefined> {
    const db = await this.open();
    if (!db) return this.memory.get(owner, slot);
    return answer(db.transaction(TABLE).objectStore(TABLE).get([owner, slot]) as IDBRequest<LocalSave | undefined>);
  }

  async put(save: LocalSave): Promise<void> {
    const db = await this.open();
    if (!db) return this.memory.put(save);
    await this.write(db, (table) => table.put(save));
    if (this.asked) return;
    this.asked = true;
    // Without this, a browser short of space may delete the games.
    void navigator.storage?.persist?.().catch(() => false);
  }

  async remove(owner: string, slot: SlotId): Promise<void> {
    const db = await this.open();
    if (!db) return this.memory.remove(owner, slot);
    await this.write(db, (table) => table.delete([owner, slot]));
  }

  /** Resolves once the change is on disk, not when the request is accepted. */
  private write(db: IDBDatabase, change: (table: IDBObjectStore) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const work = db.transaction(TABLE, 'readwrite');
      work.oncomplete = () => resolve();
      work.onerror = () => reject(new CloudError('storage', work.error));
      work.onabort = () => reject(new CloudError('storage', work.error));
      change(work.objectStore(TABLE));
    });
  }

  private open(): Promise<IDBDatabase | null> {
    this.opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: ['owner', 'slot'] });
      request.onsuccess = () => {
        const db = request.result;
        // A browser may close the database at any time: the next request opens it again.
        db.onclose = () => { this.opening = null; };
        db.onversionchange = () => { db.close(); this.opening = null; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    }).catch((e: unknown) => {
      console.warn('No lasting storage on this device', e);
      return null;
    });
    return this.opening;
  }
}
