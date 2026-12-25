/**
 * Creating, changing and deleting Home Assistant's automations (docs/hm-ui-model.md, «Creating and editing them»). They
 * are kept where Home Assistant's own editor keeps them (`automations.yaml`), through its own API: nothing here is a
 * second list. That API has no revision, so the configuration itself is the revision: it is read before a save, which is
 * refused if it is another one, and read again after it, which is how it is known to be stored. The rest are the rules
 * the home has (`saving.ts`); a deleted automation, or one not created yet, is a document that is null.
 *
 * Pure TypeScript, no DOM. What a configuration means is the editor's: here it is opaque.
 */
import { clone, isObj, sameJson, type Json } from './json.js';
import type { HmModel } from './model.js';
import { CONFIRM_MS } from './orders.js';
import { createSaving, type Saving, type SavingOptions } from './saving.js';
import type { Problem } from './schema.js';

/** An automation as Home Assistant's file has it, with its `id`. */
export type AutomationConfig = Json;

/** `hass.callApi`: Home Assistant's REST API as its own pages use it. It fails with `{ status_code, body }`. */
export type CallApi = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown) => Promise<unknown>;

export interface AutomationChange {
  part: 'automation';
  id: string;
  name: string;
}

/** Where they are kept. `''` is the revision of one that is not there. */
export interface AutomationStore {
  read(id: string): Promise<AutomationConfig | null>;
  /** Puts it, or takes it away (null), over the one of that revision; gives the new revision, once it is stored. */
  save(id: string, config: AutomationConfig | null, over: string): Promise<string>;
}

export interface AutomationSession
  extends Omit<Saving<AutomationConfig | null, string, AutomationChange>, 'flush' | 'leave' | 'close'> {
  readonly automationId: string;
}

/** One that is open here. */
export interface AutomationEdit {
  id: string;
  /** How it is here; null: deleted, or its creation was undone. */
  config: AutomationConfig | null;
  /** What the editor kept with it; null when this version did not come from the editor. */
  draft: unknown;
  /** How it is stored; null: it is not. */
  saved: AutomationConfig | null;
}

export interface AutomationEdits {
  /**
   * Reads one to edit it, or looks at whether the one that is open changed. Gives '', `elsewhere` (Home Assistant has it
   * but not in the file of its own editor: another file, or no id), or the code of what went wrong.
   */
  open(id: string): Promise<string>;
  /** Starts one that Home Assistant does not have; its `id` is the configuration's. */
  create(config: AutomationConfig, draft: unknown): void;
  /** An edit of one that is open; null deletes it. */
  change(id: string, config: AutomationConfig | null, draft?: unknown): void;
  of(id: string): AutomationEdit | null;
  /** The open ones, in the order they were opened. */
  list(): AutomationEdit[];
  session(id: string): AutomationSession | null;
  /** The ones that are not saved. */
  unsaved(): string[];
  /** One history for all of them, by edits made here: what was saved can be undone, and is then something to save. */
  can(): { undo: boolean; redo: boolean };
  /** Gives the automation it changed, or ''. */
  undo(): string;
  redo(): string;
  /** The world changed: one whose state did is read again. */
  check(): void;
  /** The connection came back: every open one is read again. */
  back(): void;
  subscribe(fn: () => void): () => void;
  close(): void;
}

export interface AutomationEditsOptions extends SavingOptions {
  model: HmModel;
  store: AutomationStore;
}

const PATH = 'config/automation/config/';
/** The configuration as a revision: the order of its keys, which Home Assistant changes, does not count. */
const sorted = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sorted)
    : isObj(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map(k => [k, sorted(v[k])]),
        )
      : v;
const revisionOf = (config: AutomationConfig | null): string => (config ? JSON.stringify(sorted(config)) : '');

/** What the API failed with, in the codes the saving words; with no status there was no answer. */
const refusalOf = (error: unknown): unknown => {
  const { status_code: status, body } = isObj(error) ? error : ({} as Json);
  if (typeof status !== 'number') return error instanceof Error ? error : new Error('no answer');
  const message = isObj(body) && typeof body.message === 'string' ? body.message : '';
  const codes: Record<number, string> = { 400: 'invalid_automation', 401: 'unauthorized', 403: 'unauthorized' };
  return { code: codes[status] ?? 'home_assistant_error', message };
};

/** Home Assistant's own list, over the API that its own editor uses. */
export function homeAssistantAutomations(api: CallApi, online: () => boolean = () => true): AutomationStore {
  const ask = async (method: 'GET' | 'POST' | 'DELETE', id: string, body?: unknown): Promise<unknown> => {
    if (!online()) throw new Error('no connection');
    try {
      return await api(method, PATH + encodeURIComponent(id), body);
    } catch (error) {
      if (method === 'GET' && isObj(error) && error.status_code === 404) return null;
      throw refusalOf(error);
    }
  };
  const read = async (id: string): Promise<AutomationConfig | null> => {
    const config = await ask('GET', id);
    if (config !== null && !isObj(config)) throw { code: 'invalid_answer', message: '' };
    return config;
  };
  const must = async (id: string, revision: string) => {
    if (revisionOf(await read(id)) !== revision) throw { code: 'revision_conflict', message: '' };
  };
  return {
    read,
    save: async (id, config, over) => {
      await must(id, over);
      const next = revisionOf(config);
      if (config) await ask('POST', id, config);
      else if (over) await ask('DELETE', id);
      // the file as it was left: it is stored, and nobody wrote over it in between
      await must(id, next);
      return next;
    },
  };
}

/** What Home Assistant would refuse because it was left blank, or would take and never do (`to`, `state`, `name`). */
const BLANK = ['alias', 'entity_id', 'action', 'at', 'after', 'before', 'to', 'state', 'name'];
const blanks = (v: unknown, path: string): Problem[] =>
  Array.isArray(v)
    ? v.flatMap((x, i) => blanks(x, `${path}[${i}]`))
    : isObj(v)
      ? Object.entries(v).flatMap(([k, x]) => {
          const at = path ? `${path}.${k}` : k;
          return x === '' && BLANK.includes(k) ? [{ path: at, code: 'required', message: '' }] : blanks(x, at);
        })
      : [];

const nameOf = (config: AutomationConfig | null): string =>
  config && typeof config.alias === 'string' ? config.alias : '';

/** Edits closer than this are one step (typing a name), as in `history.ts`. */
const QUICK_MS = 280;
const MAX_STEPS = 60;

interface Version {
  config: AutomationConfig | null;
  draft: unknown;
}
interface Step {
  id: string;
  from: Version;
  to: Version;
}

export function createAutomationEdits({
  model,
  store,
  now = Date.now,
  later = (fn, ms) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
}: AutomationEditsOptions): AutomationEdits {
  interface Open {
    here: Version;
    watchers: Set<() => void>;
    session: AutomationSession;
    close: () => void;
  }
  const open = new Map<string, Open>();
  const opening = new Map<string, Promise<string>>();
  const subs = new Set<() => void>();
  const tell = () => subs.forEach(f => f());
  let closed = false;
  let steps: Step[] = [];
  let undone: Step[] = [];
  let at = -Infinity;
  /** The state each automation had when it was last looked at, by its id. */
  let seen = new Map<string, unknown>();

  const states = () =>
    new Map(
      Object.entries(model.ha().states ?? {})
        .filter(([entity, s]) => entity.startsWith('automation.') && typeof s.attributes?.id === 'string')
        .map(([, s]) => [s.attributes.id as string, s]),
    );
  const put = (o: Open, version: Version) => {
    o.here = version;
    o.watchers.forEach(f => f());
  };

  const start = (id: string, stored: AutomationConfig | null): Open => {
    const watchers = new Set<() => void>();
    const o = { here: { config: stored, draft: null }, watchers } as unknown as Open;
    const saving = createSaving<AutomationConfig | null, string, AutomationChange>(
      {
        current: () => o.here.config,
        show: config => {
          // another version of it: what was done to the one before is over
          const other = (s: Step) => s.id !== id;
          [steps, undone] = [steps.filter(other), undone.filter(other)];
          put(o, { config, draft: null });
        },
        watch: fn => {
          watchers.add(fn);
          return () => void watchers.delete(fn);
        },
        normal: config => clone(config),
        check: config => blanks(config, ''),
        changes: (from, to) =>
          sameJson(from, to) ? [] : [{ part: 'automation', id, name: nameOf(to) || nameOf(from) }],
        read: async () => {
          const document = await store.read(id);
          return { document, revision: revisionOf(document) };
        },
        store: (config, over) => store.save(id, config, over ? over.revision : ''),
        isRevision: (value): value is string => typeof value === 'string',
        goneCodes: [],
      },
      { document: stored, revision: revisionOf(stored) },
      { now, later },
    );
    let stopDrop = () => {};
    const stop = saving.subscribe(() => {
      tell();
      stopDrop();
      // Home Assistant takes a moment to let go of one that was deleted; if it does not, it is there to be seen
      if (idle(id)) stopDrop = later(() => idle(id) && drop(id), CONFIRM_MS);
    });
    o.session = { ...saving, automationId: id };
    o.close = () => {
      stopDrop();
      stop();
      saving.close();
    };
    open.set(id, o);
    return o;
  };
  /** Neither here nor stored, with nothing on its way. */
  const idle = (id: string) => {
    const o = open.get(id);
    return !!o && !o.here.config && !o.session.dirty() && !o.session.state().saving && !o.session.state().problem;
  };
  const drop = (id: string) => {
    open.get(id)?.close();
    open.delete(id);
    if (!closed) tell();
  };

  const edit = (id: string, to: Version) => {
    const o = open.get(id);
    if (!o || closed) return;
    const from = o.here;
    if (sameJson(from, to)) return;
    const last = steps.at(-1);
    if (last && last.id === id && last.to === from && from.config && to.config && now() - at < QUICK_MS) last.to = to;
    else steps = [...steps, { id, from, to }].slice(-MAX_STEPS);
    undone = [];
    at = now();
    put(o, to);
  };
  const go = (from: Step[], back: boolean): string => {
    const step = from.at(-1);
    if (!step || closed) return '';
    const o = open.get(step.id) ?? start(step.id, null);
    if (back) [steps, undone] = [steps.slice(0, -1), [...undone, step]];
    else [steps, undone] = [[...steps, step], undone.slice(0, -1)];
    at = -Infinity;
    put(o, back ? step.from : step.to);
    return step.id;
  };

  const look = async (id: string): Promise<string> => {
    const o = open.get(id);
    if (o) {
      await o.session.check();
      return o.here.config || o.session.dirty() ? '' : 'elsewhere';
    }
    try {
      const config = await store.read(id);
      if (closed) return 'closed';
      if (!config) return 'elsewhere';
      seen.set(id, states().get(id));
      if (!open.has(id)) start(id, config);
      tell();
      return '';
    } catch (error) {
      return isObj(error) && typeof error.code === 'string' ? error.code : 'connection_lost';
    }
  };

  return {
    open: id => {
      if (!id) return Promise.resolve('elsewhere');
      if (!opening.has(id))
        opening.set(
          id,
          look(id).finally(() => opening.delete(id)),
        );
      return opening.get(id)!;
    },
    create: (config, draft) => {
      const id = String(config.id);
      if (closed || open.has(id)) return;
      start(id, null);
      edit(id, { config, draft });
    },
    change: (id, config, draft = null) => edit(id, { config, draft }),
    of: id => {
      const o = open.get(id);
      return o ? { id, ...o.here, saved: o.session.saved().document } : null;
    },
    list: () => [...open].map(([id, o]) => ({ id, ...o.here, saved: o.session.saved().document })),
    session: id => open.get(id)?.session ?? null,
    unsaved: () => [...open].filter(([, o]) => o.session.dirty()).map(([id]) => id),
    can: () => ({ undo: !!steps.length, redo: !!undone.length }),
    undo: () => go(steps, true),
    redo: () => go(undone, false),
    check: () => {
      const next = states();
      for (const [id, o] of open) if (!sameJson(seen.get(id), next.get(id))) void o.session.check();
      seen = next;
    },
    back: () => open.forEach(o => void o.session.check()),
    subscribe: fn => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    close: () => {
      closed = true;
      [...open.keys()].forEach(drop);
      subs.clear();
    },
  };
}
