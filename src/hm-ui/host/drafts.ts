/**
 * Where the panel keeps what was not saved (docs/hm-ui-model.md «Saving»): this browser's IndexedDB, one draft per
 * Home Assistant user and home. A home with its pictures' references can be larger than localStorage allows.
 * Every failure (private window, blocked, full) rejects, and the session goes on without a draft.
 */
import type { Draft, DraftStore } from '../model/session.js';

const STORE = 'drafts';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export function browserDrafts(userId: string, name = 'homemanager-app'): DraftStore {
  let opened: Promise<IDBDatabase> | null = null;
  const open = () =>
    (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => {
        const db = request.result;
        // another tab with a newer release changes the store, or the browser closes it: the next use opens it again
        db.onversionchange = () => db.close();
        db.onclose = () => (opened = null);
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('blocked'));
    }).catch((error: unknown) => {
      opened = null;
      throw error;
    }));
  const key = (homeId: string) => [userId, homeId];
  /** A write counts once the whole transaction is stored, not when its request is accepted. */
  const write = async (work: (store: IDBObjectStore) => IDBRequest): Promise<void> => {
    const tx = (await open()).transaction(STORE, 'readwrite');
    const stored = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('aborted'));
    });
    work(tx.objectStore(STORE));
    await stored;
  };
  return {
    read: async homeId =>
      (await done((await open()).transaction(STORE).objectStore(STORE).get(key(homeId)))) as Draft | undefined,
    write: draft => write(store => store.put(draft, key(draft.homeId))),
    remove: homeId => write(store => store.delete(key(homeId))),
  };
}
