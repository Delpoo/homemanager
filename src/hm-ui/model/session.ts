/**
 * Saving a home (stage 3, docs/hm-ui-model.md «Saving»): `createSession` keeps, beside the model, the home as the
 * server has it with its revision, says what is not saved, saves it, and never writes over what another device saved
 * unless the owner chooses to.
 *
 * Pure TypeScript, no DOM and no Home Assistant: it gets a `send` for the server's commands (docs/app-home.md), a place
 * for drafts and a timer, so the tests run it in Node.
 */
import type { HmModel } from './model.js';
import type { HomeDocument, Problem } from './schema.js';
import { normalizeHome, validateHome, withDefaults } from './schema.js';

// —— Comparing two homes ————————————————————————————————————————————————————————————————

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Whether two values are the same JSON: the order of an object's keys does not count, the order of a list does. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a).filter(k => a[k] !== undefined);
  return (
    keys.length === Object.keys(b).filter(k => b[k] !== undefined).length &&
    keys.every(k => Object.hasOwn(b, k) && sameJson(a[k], b[k]))
  );
}

/** One place of the home that differs. `id` is '' for the part as a whole (the order of a list, the general alerts). */
export interface Change {
  part: 'home' | 'plan' | 'space' | 'symbol' | 'panel' | 'alert' | 'automation' | 'settings';
  id: string;
  /** The name to show: the new one, or the old one of what was removed. */
  name: string;
  how: 'added' | 'removed' | 'changed';
}

type Named = { id: string; name?: string };

/** What differs between two homes, place by place. Empty exactly when both are the same. */
export function homeChanges(from: HomeDocument, to: HomeDocument): Change[] {
  const out: Change[] = [];
  const whole = (part: Change['part'], a: unknown, b: unknown, id = '', name = '') => {
    if (!sameJson(a, b)) out.push({ part, id, name, how: 'changed' });
  };
  const list = <T extends Named>(part: Change['part'], a: readonly T[], b: readonly T[]) => {
    const before = new Map(a.map(x => [x.id, x]));
    const after = new Map(b.map(x => [x.id, x]));
    const at = out.length;
    for (const x of b) {
      const was = before.get(x.id);
      if (!was) out.push({ part, id: x.id, name: x.name ?? '', how: 'added' });
      else if (!sameJson(was, x)) out.push({ part, id: x.id, name: x.name ?? '', how: 'changed' });
    }
    for (const x of a) if (!after.has(x.id)) out.push({ part, id: x.id, name: x.name ?? '', how: 'removed' });
    // only their order (or an id twice, which the schema refuses)
    if (out.length === at) whole(part, a, b);
  };
  if (from.name !== to.name) out.push({ part: 'home', id: to.id, name: to.name, how: 'changed' });
  whole('plan', from.plan, to.plan);
  list('space', from.spaces, to.spaces);
  list('symbol', from.symbols, to.symbols);
  whole('panel', from.panels.now, to.panels.now, 'now');
  for (const type of new Set([...Object.keys(from.panels.types), ...Object.keys(to.panels.types)])) {
    const [a, b] = [from.panels.types, to.panels.types].map(t => (t as Record<string, unknown>)[type]);
    if (!sameJson(a, b))
      out.push({
        part: 'panel',
        id: `type:${type}`,
        name: '',
        how: a === undefined ? 'added' : b === undefined ? 'removed' : 'changed',
      });
  }
  list('panel', from.panels.own as readonly Named[], to.panels.own as readonly Named[]);
  list('alert', from.alerts.rules as readonly Named[], to.alerts.rules as readonly Named[]);
  whole('alert', { ...from.alerts, rules: 0 }, { ...to.alerts, rules: 0 });
  whole('automation', from.automationsInNow, to.automationsInNow);
  whole('settings', from.settings, to.settings);
  // whatever has no place of its own above is still a change: nothing differs in silence
  if (!out.length && !sameJson(from, to)) out.push({ part: 'home', id: to.id, name: to.name, how: 'changed' });
  return out;
}

// —— Drafts ————————————————————————————————————————————————————————————————————————————

/** What was not saved, kept in this browser so that leaving, reloading or a crash does not lose it. */
export interface Draft {
  homeId: string;
  /** When it was kept (ms since epoch). */
  at: number;
  /** The home the edits started from, as the server had it, and its revision. */
  revision: number | null;
  base: HomeDocument;
  document: HomeDocument;
}
export interface DraftStore {
  read(homeId: string): Promise<Draft | undefined>;
  write(draft: Draft): Promise<void>;
  remove(homeId: string): Promise<void>;
}

// —— The session ———————————————————————————————————————————————————————————————————————

/** Sends one of the server's commands and gives its answer; it fails as Home Assistant's connection does. */
export type Send = (message: { type: string } & Json) => Promise<unknown>;

/** Why the last save did not finish. What was not saved stays in the model and in the draft in every case. */
export type SaveProblem =
  /** Another device saved first. The owner chooses: `takeTheirs()` or `keepMine()`. */
  | { kind: 'conflict'; revision: number; theirs: HomeDocument; mine: Change[]; others: Change[] }
  /** Another device deleted the home. `keepMine()` creates it again. */
  | { kind: 'deleted'; mine: Change[] }
  /** This tab runs another release than the server: the page has to be loaded again. */
  | { kind: 'reload'; server: string }
  /** The document has a problem the server would refuse: nothing was sent. */
  | { kind: 'invalid'; problems: Problem[] }
  /** The server said no (`storage_quota`, `configuration_too_large`, `unauthorized`…) and stored nothing. */
  | { kind: 'refused'; code: string; message: string }
  /** No answer: it may or may not have been stored. The next save finds out and never stores it twice. */
  | { kind: 'offline' };

export interface SessionState {
  saving: boolean;
  problem: SaveProblem | null;
  /** Another device saved while there are changes here: saving now opens the conflict. */
  behind: boolean;
}

export interface SessionOptions {
  model: HmModel;
  homeId: string;
  /** The home as `app/home/get` gave it. */
  stored: { document: HomeDocument; revision: number };
  send: Send;
  /** The release the panel was built with (`VERSION`). */
  appVersion: string;
  drafts?: DraftStore;
  now?: () => number;
  /** Runs `fn` after `ms`; returns what cancels it. The host waits for an idle moment. */
  later?: (fn: () => void, ms: number) => () => void;
}

export interface HomeSession {
  readonly homeId: string;
  state(): SessionState;
  /** The home as the server has it, as far as this session knows; `revision` null when it was deleted. */
  saved(): { document: HomeDocument; revision: number | null };
  /** Whether something here is not saved. */
  dirty(): boolean;
  /** What is not saved, place by place. */
  changes(): Change[];
  /** Saves; true when the server has what the model held when the save started. Several at once run one by one. */
  save(): Promise<boolean>;
  /** «Ver lo nuevo»: leaves what was changed here and shows what the server has. */
  takeTheirs(): void;
  /** «Guardar igual»: saves this home over the one the conflict showed; a newer one is a new conflict. */
  keepMine(): Promise<boolean>;
  /** «Descartar»: back to the home as it was saved. */
  discard(): void;
  /** An event of `app/home/subscribe`. */
  told(event: { revision: number | null; deleted: boolean }): Promise<void>;
  /** Looks at what the server has now: after the connection came back, events may have been missed. */
  check(): Promise<void>;
  /** The draft an earlier visit left, when it differs from the saved home; it waits for `recover` or `forget`. */
  recoverable(): Promise<{ at: number; changes: Change[] } | null>;
  recover(): void;
  forget(): void;
  /** Writes the draft now (the page is being left). */
  flush(): Promise<void>;
  subscribe(fn: () => void): () => void;
  close(): void;
}

/** The server's error (`{ code, message }`), or null when there was no answer (a lost connection has no text code). */
function answered(error: unknown): { code: string; message: string } | null {
  const inner = isObj(error) && isObj(error.error) ? error.error : error;
  return isObj(inner) && typeof inner.code === 'string'
    ? { code: inner.code, message: typeof inner.message === 'string' ? inner.message : '' }
    : null;
}

const DRAFT_MS = 1000;
/** A save that finds only its own work on the server tries again; this many times at most. */
const TRIES = 4;

const timer = (fn: () => void, ms: number): (() => void) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export function createSession(options: SessionOptions): HomeSession {
  const { model, homeId, send, appVersion, drafts, now = Date.now, later = timer } = options;
  // A copy of its own: a home changed in place would otherwise change what it is compared with.
  let base: { document: HomeDocument; revision: number | null } = {
    document: normalizeHome(withDefaults(clone(options.stored.document))),
    revision: options.stored.revision,
  };
  let problem: SaveProblem | null = null;
  let behind = false;
  let running: Promise<boolean> | null = null;
  /** The document of a save whose answer was lost: if the server turns out to have it, it was stored. */
  let unsure: HomeDocument | null = null;
  /**
   * The home the edits started from, when it is not the one the server has now (`base`): a recovered draft of an older
   * revision, or another device's save seen after the connection came back. Saving then always asks.
   */
  let older: { document: HomeDocument; revision: number | null } | null = null;
  let missed: { revision: number | null; deleted: boolean } | null = null;
  let closed = false;
  const subs = new Set<() => void>();
  const tell = () => subs.forEach(f => f());

  const current = (): HomeDocument => normalizeHome(model.home());
  const dirty = () => base.revision === null || !sameJson(current(), base.document);
  const from = () => older ?? base;
  const changes = () => homeChanges(from().document, current());

  // —— The draft: one write at a time, in order, so that an older one never lands after a newer one or a removal ——
  let found: Draft | undefined;
  /** An earlier visit's draft waits for the owner's answer: nothing is written over it. */
  let held = false;
  let chain: Promise<void> = Promise.resolve();
  if (drafts)
    chain = drafts.read(homeId).then(
      d => {
        if (!d || d.homeId !== homeId || validateHome(d.document).length || sameJson(d.document, base.document)) return;
        found = d;
        held = true;
      },
      () => undefined,
    );
  let cancel: (() => void) | null = null;
  const keepDraft = (): Promise<void> => {
    cancel?.();
    cancel = null;
    if (!drafts) return chain;
    chain = chain.then(async () => {
      if (held) return;
      try {
        if (!dirty()) return await drafts.remove(homeId);
        const document = clone(current());
        const { document: started, revision } = from();
        await drafts.write({ homeId, at: now(), revision, base: started, document });
      } catch {
        // the browser keeps no drafts (private window, full): editing goes on exactly as without one
      }
    });
    return chain;
  };
  const soon = () => {
    if (!drafts || cancel || closed) return;
    cancel = later(() => {
      cancel = null;
      void keepDraft();
    }, DRAFT_MS);
  };
  const stop = model.subscribe('home', () => {
    soon();
    tell();
  });

  const settle = (document: HomeDocument, revision: number | null) => {
    base = { document, revision };
    older = null;
    problem = null;
    behind = false;
  };
  /** Shows a home of the server's in place of the one here. */
  const show = (document: HomeDocument, revision: number) => {
    settle(normalizeHome(withDefaults(clone(document))), revision);
    model.replaceHome(clone(base.document));
    void keepDraft();
    tell();
  };
  const read = async (): Promise<{ document: HomeDocument; revision: number } | 'gone' | 'offline' | SaveProblem> => {
    try {
      const got = (await send({ type: 'homemanager/app/home/get', home_id: homeId })) as Json;
      const document = normalizeHome(withDefaults(got.document as HomeDocument));
      // A home this release cannot read whole would lose what it does not know: it is never shown nor saved over.
      const problems = validateHome(document);
      if (problems.length) return { kind: 'invalid', problems };
      return { document, revision: got.revision as number };
    } catch (error) {
      const e = answered(error);
      if (!e) return 'offline';
      return e.code === 'home_not_found' ? 'gone' : { kind: 'refused', ...e };
    }
  };

  const fail = (p: SaveProblem): false => {
    problem = p;
    return false;
  };
  const conflict = (theirs: HomeDocument, revision: number): false => {
    behind = true;
    return fail({
      kind: 'conflict',
      revision,
      theirs,
      mine: changes(),
      others: homeChanges(from().document, theirs),
    });
  };

  const store = async (expected: number | null): Promise<boolean> => {
    for (let n = 0; n < TRIES; n++) {
      const document = clone(current());
      const problems = validateHome(document);
      if (problems.length) return fail({ kind: 'invalid', problems });
      const earlier = unsure;
      unsure = document;
      try {
        const answer = (await send({
          type: 'homemanager/app/home/save',
          home_id: homeId,
          expected_revision: expected,
          document,
          app_version: appVersion,
        })) as Json;
        if (!Number.isInteger(answer?.revision)) return fail({ kind: 'offline' });
        unsure = null;
        settle(document, answer.revision as number);
        return true;
      } catch (error) {
        const e = answered(error);
        if (!e) return fail({ kind: 'offline' });
        // this one was not stored; an earlier one may still have been
        unsure = earlier;
        if (e.code === 'version_mismatch') return fail({ kind: 'reload', server: e.message.replace(/^server:/, '') });
        if (e.code !== 'revision_conflict' && e.code !== 'home_not_found') return fail({ kind: 'refused', ...e });
      }
      const got = await read();
      if (got === 'offline') return fail({ kind: 'offline' });
      unsure = null;
      if (got === 'gone') {
        const mine = changes();
        base = { ...base, revision: null };
        return fail({ kind: 'deleted', mine });
      }
      if ('kind' in got) return fail(got);
      if (sameJson(got.document, document)) {
        // an earlier save of this same home was stored and only its answer was lost
        settle(got.document, got.revision);
        return true;
      }
      const ours = (earlier && sameJson(got.document, earlier)) || (!older && sameJson(got.document, base.document));
      if (!ours) return conflict(got.document, got.revision);
      // nobody else's work is there: what was changed here goes on top of it
      settle(got.document, got.revision);
      expected = got.revision;
    }
    return fail({ kind: 'offline' });
  };

  const run = (expected: number | null): Promise<boolean> => {
    const work = store(expected)
      .catch(() => fail({ kind: 'offline' }))
      .then(async ok => {
        running = null;
        void keepDraft();
        tell();
        const event = missed;
        missed = null;
        if (event) await session.told(event);
        return ok;
      });
    running = work;
    tell();
    return work;
  };

  /** Shows what the server has now, or, with changes here, remembers that saving has to ask. */
  const catchUp = async (): Promise<void> => {
    const got = await read();
    if (closed || running || waiting()) return;
    if (got === 'gone') return session.told({ revision: null, deleted: true });
    if (typeof got === 'string' || 'kind' in got) return;
    if (sameJson(got.document, base.document)) {
      base = { ...base, revision: got.revision };
      if (!older) behind = false;
    } else if (unsure && sameJson(got.document, unsure)) {
      // the save whose answer was lost was stored: it is this session's own
      settle(got.document, got.revision);
    } else if (dirty()) {
      older ??= base;
      base = got;
      behind = true;
      void keepDraft();
    } else show(got.document, got.revision);
    unsure = null;
    tell();
  };

  const waiting = () => problem?.kind === 'conflict' || problem?.kind === 'deleted';

  const session: HomeSession = {
    homeId,
    state: () => ({ saving: running !== null, problem, behind }),
    saved: () => ({ document: clone(base.document), revision: base.revision }),
    dirty,
    changes,
    async save() {
      if (running) {
        // what was changed after that save started goes in the next one
        const ok = await running;
        return ok && dirty() ? session.save() : ok;
      }
      if (closed || waiting()) return false;
      if (older) {
        // a draft of an older revision: what others saved since is known already, and the owner has to choose
        conflict(clone(base.document), base.revision as number);
        tell();
        return false;
      }
      if (!dirty() && !unsure) {
        problem = null;
        if (behind) await catchUp();
        tell();
        return true;
      }
      return run(base.revision);
    },
    takeTheirs() {
      if (problem?.kind !== 'conflict' || running) return;
      show(problem.theirs, problem.revision);
      // it may have been saved again while the owner was choosing
      void catchUp();
    },
    async keepMine() {
      if (running || closed || !problem) return false;
      if (problem.kind === 'deleted') {
        problem = null;
        return run(null);
      }
      if (problem.kind !== 'conflict') return false;
      // from here on the home it is compared with is the one the owner saw and chose to replace
      settle(problem.theirs, problem.revision);
      return run(base.revision);
    },
    discard() {
      if (running) return;
      if (problem?.kind === 'conflict') return session.takeTheirs();
      if (base.revision === null) {
        // the home is gone and so are the changes: its draft leaves with it
        chain = chain.then(() => drafts?.remove(homeId)).catch(() => undefined);
        return;
      }
      const was = behind;
      show(base.document, base.revision);
      if (was) void catchUp();
    },
    async told(event) {
      if (closed) return;
      if (running) {
        // the event of a save comes before its answer: it is looked at once the answer is known
        missed = event;
        return;
      }
      if (event.deleted) {
        if (base.revision === null) return;
        const mine = dirty() ? changes() : [];
        base = { ...base, revision: null };
        problem = { kind: 'deleted', mine };
        return tell();
      }
      // its own save, or one already read; with the owner choosing, a newer save shows when it is chosen
      if (event.revision === base.revision || waiting()) return;
      if (dirty() || older) {
        behind = true;
        return tell();
      }
      await catchUp();
    },
    async check() {
      if (!closed && !running && !waiting()) await catchUp();
    },
    async recoverable() {
      await chain;
      return found ? { at: found.at, changes: homeChanges(found.base, found.document) } : null;
    },
    recover() {
      if (!found) return;
      const draft = found;
      found = undefined;
      held = false;
      if (draft.revision !== base.revision) {
        older = { document: normalizeHome(withDefaults(clone(draft.base))), revision: draft.revision };
        behind = true;
      }
      model.replaceHome(clone(draft.document));
      void keepDraft();
      tell();
    },
    forget() {
      if (!found) return;
      found = undefined;
      held = false;
      void keepDraft();
    },
    flush: () => (cancel ? keepDraft() : chain),
    subscribe(fn) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    close() {
      closed = true;
      if (cancel) void keepDraft();
      stop();
      subs.clear();
    },
  };
  return session;
}
