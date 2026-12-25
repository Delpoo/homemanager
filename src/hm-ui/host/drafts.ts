/**
 * Where the panel keeps what was not saved (docs/hm-ui-model.md «Saving»): this browser's IndexedDB, one draft per
 * Home Assistant user and home. A home with its pictures' references can be larger than localStorage allows.
 * Every failure (private window, blocked, full) rejects, and the session goes on without a draft.
 */
import type { Draft, DraftStore } from '../model/session.js';
import { prefixedStorage } from './host.js';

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
  /** The draft of a page that was closed: the browser undoes an IndexedDB write that is not done by then. */
  const last = prefixedStorage(`hm-app:${userId}:draft:`);
  const lastOf = (homeId: string): Draft | undefined => {
    try {
      return (JSON.parse(last?.getItem(homeId) ?? 'null') as Draft | null) ?? undefined;
    } catch {
      return undefined;
    }
  };
  return {
    read: async homeId => {
      const left = lastOf(homeId);
      const request = open().then(db => done(db.transaction(STORE).objectStore(STORE).get(key(homeId))));
      const kept = (await (left ? request.catch(() => undefined) : request)) as Draft | undefined;
      return left && !(kept && kept.at > left.at) ? left : kept;
    },
    write: async draft => {
      await write(store => store.put(draft, key(draft.homeId)));
      if ((lastOf(draft.homeId)?.at ?? Infinity) <= draft.at) last?.removeItem(draft.homeId);
    },
    last: draft => last?.setItem(draft.homeId, JSON.stringify(draft)),
    remove: async homeId => {
      last?.removeItem(homeId);
      await write(store => store.delete(key(homeId)));
    },
  };
}
