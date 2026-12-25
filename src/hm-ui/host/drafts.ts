/**
 * Where the panel keeps what was not saved (docs/hm-ui-model.md «Saving»): this browser's IndexedDB, one draft per
 * Home Assistant user and home, and one per control whose design is not saved. A home with its pictures' references can be larger than localStorage allows.
 * Every failure (private window, blocked, full) rejects, and the session goes on without a draft.
 */
import type { DesignDrafts, KeptDesign } from '../model/design-session.js';
import type { Draft, DraftStore } from '../model/session.js';
import { prefixedStorage } from './host.js';

const STORE = 'drafts';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Every draft of a user, each by its id. */
function browserStore(userId: string, name: string) {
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
  const key = (id: string) => [userId, id];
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
  const ask = async <T>(work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    done(work((await open()).transaction(STORE).objectStore(STORE)));
  /** The draft of a page that was closed: the browser undoes an IndexedDB write that is not done by then. */
  const last = prefixedStorage(`hm-app:${userId}:draft:`);
  const lastOf = <T>(id: string): T | undefined => {
    try {
      return (JSON.parse(last?.getItem(id) ?? 'null') as T | null) ?? undefined;
    } catch {
      return undefined;
    }
  };
  return {
    ids: async (): Promise<string[]> => {
      const left = Array.from({ length: last?.length ?? 0 }, (_, i) => last!.key(i)!);
      const all = ask(store => store.getAllKeys(IDBKeyRange.bound([userId], [userId, []])));
      const kept = (await (left.length ? all.catch(() => []) : all)) as string[][];
      return [...new Set([...left, ...kept.map(k => k[1])])];
    },
    read: async <T extends { at: number }>(id: string): Promise<T | undefined> => {
      const left = lastOf<T>(id);
      const request = ask(store => store.get(key(id)));
      const kept = (await (left ? request.catch(() => undefined) : request)) as T | undefined;
      return left && !(kept && kept.at > left.at) ? left : kept;
    },
    write: async <T extends { at: number }>(id: string, draft: T): Promise<void> => {
      await write(store => store.put(draft, key(id)));
      if ((lastOf<T>(id)?.at ?? Infinity) <= draft.at) last?.removeItem(id);
    },
    last: (id: string, draft: unknown): void => last?.setItem(id, JSON.stringify(draft)),
    remove: async (id: string): Promise<void> => {
      last?.removeItem(id);
      await write(store => store.delete(key(id)));
    },
  };
}

const DATABASE = 'homemanager-app';

export function browserDrafts(userId: string, name = DATABASE): DraftStore {
  const store = browserStore(userId, name);
  return {
    read: homeId => store.read<Draft>(homeId),
    write: draft => store.write(draft.homeId, draft),
    last: draft => store.last(draft.homeId, draft),
    remove: store.remove,
  };
}

/** Beside the homes' drafts: no home's id has a «/». */
const DESIGN = 'design/';

export function browserDesignDrafts(userId: string, name = DATABASE): DesignDrafts {
  const store = browserStore(userId, name);
  return {
    list: async () => (await store.ids()).filter(id => id.startsWith(DESIGN)).map(id => id.slice(DESIGN.length)),
    read: controlId => store.read<KeptDesign>(DESIGN + controlId),
    write: (controlId, kept) => store.write(DESIGN + controlId, kept),
    last: (controlId, kept) => store.last(DESIGN + controlId, kept),
    remove: controlId => store.remove(DESIGN + controlId),
  };
}
