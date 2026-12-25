/**
 * The rules of saving something several devices edit (docs/hm-ui-model.md «Saving»). `createSaving` keeps what the
 * server has beside what is here, says what is not saved, saves it, and never writes over what another device saved
 * unless the owner chooses to. `session.ts` uses it for the home and `design-session.ts` for each control's design.
 *
 * Pure TypeScript, no DOM and no Home Assistant.
 */
import { clone, isObj, sameJson } from './json.js';
import type { Problem } from './schema.js';

/** What the server has: `D` is the document and `R` its revision (a number for a home, `updated_at` for a control). */
export interface Stored<D, R> {
  document: D;
  revision: R;
}

/** What was not saved, kept so that leaving or a crash does not lose it. `revision` null: it was deleted. */
export interface Kept<D, R> {
  /** When it was kept (ms since epoch). */
  at: number;
  /** What the edits started from, as the server had it, and its revision. */
  revision: R | null;
  base: D;
  document: D;
}

/** The thing that is saved: where it is here, and the server's two commands for it. */
export interface Place<D, R, C> {
  /** What is here now, as the server would store it. */
  current(): D;
  /** Puts a version of the server's in place of what is here; the document is given to it. */
  show(document: D): void;
  /** Calls `fn` after each change of what is here; returns what stops it. */
  watch(fn: () => void): () => void;
  /** The document as the server stores it (defaults, rounding), in a copy of its own. */
  normal(document: D): D;
  /** What the server would refuse, or what this release cannot read whole. */
  check(document: D): Problem[];
  /** What differs, place by place; empty exactly when both are the same. */
  changes(from: D, to: D): C[];
  /** The one on the server now. Both commands fail as Home Assistant's connection does. */
  read(): Promise<Stored<D, R>>;
  /** Saves over the revision given, or creates it (null); gives the new revision. */
  store(document: D, over: { revision: R } | null): Promise<R>;
  isRevision(value: unknown): value is R;
  /** The server's codes for «there is none». */
  goneCodes: readonly string[];
  /** Whether revision `a` came before `b`, where that can be known: an answer that was late changes nothing. */
  isOlder?(a: R, b: R): boolean;
  drafts?: {
    read(): Promise<Kept<D, R> | undefined>;
    write(kept: Kept<D, R>): Promise<void>;
    /** Keeps it before it returns, for a page that is being closed. It may fail: `write` is asked too. */
    last?(kept: Kept<D, R>): void;
    remove(): Promise<void>;
  };
}

/** Why the last save did not finish. What was not saved stays here and in the draft in every case. */
export type SavingProblem<D, R, C> =
  /** Another device saved first. The owner chooses: `takeTheirs()` or `keepMine()`. */
  | { kind: 'conflict'; revision: R; theirs: D; mine: C[]; others: C[] }
  /** Another device deleted it. `keepMine()` creates it again. */
  | { kind: 'deleted'; mine: C[] }
  /** This tab runs another release than the server: the page has to be loaded again. */
  | { kind: 'reload'; server: string }
  /** The document has a problem the server would refuse: nothing was sent. */
  | { kind: 'invalid'; problems: Problem[] }
  /** The server said no (`storage_quota`, `configuration_too_large`, `unauthorized`…) and stored nothing. */
  | { kind: 'refused'; code: string; message: string }
  /** No answer: it may or may not have been stored. The next save finds out and never stores it twice. */
  | { kind: 'offline' };

export interface SavingState<D, R, C> {
  saving: boolean;
  problem: SavingProblem<D, R, C> | null;
  /** Another device saved while there are changes here: saving now opens the conflict. */
  behind: boolean;
}

/** What the server has now: its revision, the document when it came along, or null when it was deleted. */
export type Told<D, R> = { revision: R; document?: D } | null;

export interface Saving<D, R, C> {
  state(): SavingState<D, R, C>;
  /** What the server has, as far as is known here; `revision` null when it was deleted. */
  saved(): { document: D; revision: R | null };
  /** Whether something here is not saved. */
  dirty(): boolean;
  /** What is not saved, place by place. */
  changes(): C[];
  /** Saves; true when the server has what was here when the save started. Several at once run one by one. */
  save(): Promise<boolean>;
  /** «Ver lo nuevo»: leaves what was changed here and shows what the server has. */
  takeTheirs(): void;
  /** «Guardar igual»: saves this one over the one the conflict showed; a newer one is a new conflict. */
  keepMine(): Promise<boolean>;
  /** «Descartar»: back to what was saved. */
  discard(): void;
  /** Another version may be on the server. Without its document, it is read. */
  told(event: Told<D, R>): Promise<void>;
  /** Looks at what the server has now: after the connection came back, events may have been missed. */
  check(): Promise<void>;
  /** The draft an earlier visit left, when it differs from what is saved; it waits for `recover` or `forget`. */
  recoverable(): Promise<{ at: number; changes: C[] } | null>;
  recover(): void;
  forget(): void;
  /** Writes the draft now (the page may be put away). */
  flush(): Promise<void>;
  /** The page is being closed and will not wait for a promise: keeps the draft before this returns. */
  leave(): void;
  subscribe(fn: () => void): () => void;
  close(): void;
}

export interface SavingOptions {
  now?: () => number;
  /** Runs `fn` after `ms`; returns what cancels it. The host waits for an idle moment. */
  later?: (fn: () => void, ms: number) => () => void;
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

export function createSaving<D, R, C>(
  place: Place<D, R, C>,
  stored: Stored<D, R>,
  { now = Date.now, later = timer }: SavingOptions = {},
): Saving<D, R, C> {
  type State = { document: D; revision: R; gone: boolean };
  const { current, drafts } = place;
  // A copy of its own: a document changed in place would otherwise change what it is compared with.
  let base: State = { document: place.normal(stored.document), revision: stored.revision, gone: false };
  let problem: SavingProblem<D, R, C> | null = null;
  let behind = false;
  let running: Promise<boolean> | null = null;
  /** The document of a save whose answer was lost: if the server turns out to have it, it was stored. */
  let unsure: D | null = null;
  /**
   * What the edits started from, when it is not what the server has now (`base`): a recovered draft of an older
   * revision, or another device's save seen after the connection came back. Saving then always asks.
   */
  let older: State | null = null;
  /** The last event that came during a save. */
  let missed: { event: Told<D, R> } | null = null;
  let closed = false;
  const subs = new Set<() => void>();
  const tell = () => subs.forEach(f => f());

  const dirty = () => base.gone || !sameJson(current(), base.document);
  const from = () => older ?? base;
  const changes = () => place.changes(from().document, current());
  const waiting = () => problem?.kind === 'conflict' || problem?.kind === 'deleted';
  const revisionOf = (s: State) => (s.gone ? null : s.revision);

  // —— The draft: one write at a time, in order, so that an older one never lands after a newer one or a removal ——
  let found: Kept<D, R> | undefined;
  /** An earlier visit's draft waits for the owner's answer: nothing is written over it. */
  let held = false;
  let chain: Promise<void> = Promise.resolve();
  if (drafts)
    chain = drafts.read().then(
      d => {
        if (!d || place.check(d.document).length || sameJson(d.document, base.document)) return;
        found = d;
        held = true;
      },
      () => undefined,
    );
  let cancel: (() => void) | null = null;
  const kept = (): Kept<D, R> => ({
    at: now(),
    revision: revisionOf(from()),
    base: from().document,
    document: clone(current()),
  });
  const keepDraft = (): Promise<void> => {
    cancel?.();
    cancel = null;
    if (!drafts) return chain;
    chain = chain.then(async () => {
      if (held) return;
      try {
        if (!dirty()) return await drafts.remove();
        await drafts.write(kept());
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
  const stop = place.watch(() => {
    soon();
    tell();
  });
  // a design's saving opens with its first edit, which nobody was watching yet
  if (drafts && dirty()) soon();

  const settle = (document: D, revision: R) => {
    base = { document, revision, gone: false };
    older = null;
    problem = null;
    behind = false;
  };
  /** Shows a version of the server's in place of the one here. */
  const show = (document: D, revision: R) => {
    settle(place.normal(document), revision);
    place.show(clone(base.document));
    void keepDraft();
    tell();
  };
  const read = async (): Promise<Stored<D, R> | 'gone' | 'offline' | SavingProblem<D, R, C>> => {
    try {
      const got = await place.read();
      const document = place.normal(got.document);
      // One this release cannot read whole would lose what it does not know: it is never shown nor saved over.
      const problems = place.check(document);
      if (problems.length) return { kind: 'invalid', problems };
      return { document, revision: got.revision };
    } catch (error) {
      const e = answered(error);
      if (!e) return 'offline';
      return place.goneCodes.includes(e.code) ? 'gone' : { kind: 'refused', ...e };
    }
  };

  const fail = (p: SavingProblem<D, R, C>): false => {
    problem = p;
    return false;
  };
  const conflict = (theirs: D, revision: R): false => {
    behind = true;
    return fail({
      kind: 'conflict',
      revision,
      theirs,
      mine: changes(),
      others: place.changes(from().document, theirs),
    });
  };

  const store = async (over: { revision: R } | null): Promise<boolean> => {
    for (let n = 0; n < TRIES; n++) {
      const document = clone(current());
      const problems = place.check(document);
      if (problems.length) return fail({ kind: 'invalid', problems });
      const earlier = unsure;
      unsure = document;
      try {
        const revision = await place.store(document, over);
        if (!place.isRevision(revision)) return fail({ kind: 'offline' });
        unsure = null;
        settle(document, revision);
        return true;
      } catch (error) {
        const e = answered(error);
        if (!e) return fail({ kind: 'offline' });
        // this one was not stored; an earlier one may still have been
        unsure = earlier;
        if (e.code === 'version_mismatch') return fail({ kind: 'reload', server: e.message.replace(/^server:/, '') });
        if (e.code !== 'revision_conflict' && !place.goneCodes.includes(e.code)) return fail({ kind: 'refused', ...e });
      }
      const got = await read();
      if (got === 'offline') return fail({ kind: 'offline' });
      unsure = null;
      if (got === 'gone') {
        const mine = changes();
        base = { ...base, gone: true };
        return fail({ kind: 'deleted', mine });
      }
      if ('kind' in got) return fail(got);
      if (sameJson(got.document, document)) {
        // an earlier save of this same document was stored and only its answer was lost
        settle(got.document, got.revision);
        return true;
      }
      const ours = (earlier && sameJson(got.document, earlier)) || (!older && sameJson(got.document, base.document));
      if (!ours) return conflict(got.document, got.revision);
      // nobody else's work is there: what was changed here goes on top of it
      settle(got.document, got.revision);
      over = { revision: got.revision };
    }
    return fail({ kind: 'offline' });
  };

  const run = (over: { revision: R } | null): Promise<boolean> => {
    const work = store(over)
      .catch(() => fail({ kind: 'offline' }))
      .then(async ok => {
        running = null;
        void keepDraft();
        tell();
        const last = missed;
        missed = null;
        if (last) await saving.told(last.event);
        return ok;
      });
    running = work;
    tell();
    return work;
  };

  /** Shows what the server has now, or, with changes here, remembers that saving has to ask. */
  const arrived = (got: Stored<D, R>) => {
    if (sameJson(got.document, base.document)) {
      base = { ...base, revision: got.revision, gone: false };
      if (!older) behind = false;
    } else if ((unsure && sameJson(got.document, unsure)) || sameJson(got.document, current())) {
      // the save whose answer was lost was stored, or what the server has is what is here: nothing is pending of it
      settle(got.document, got.revision);
    } else if (dirty()) {
      older ??= base;
      base = { ...got, gone: false };
      behind = true;
      void keepDraft();
    } else show(got.document, got.revision);
    unsure = null;
    tell();
  };
  const catchUp = async (): Promise<void> => {
    const got = await read();
    if (closed || running || waiting()) return;
    if (got === 'gone') return saving.told(null);
    if (typeof got === 'string' || 'kind' in got) return;
    arrived(got);
  };

  const saving: Saving<D, R, C> = {
    state: () => ({ saving: running !== null, problem, behind }),
    saved: () => ({ document: clone(base.document), revision: revisionOf(base) }),
    dirty,
    changes,
    async save() {
      if (running) {
        // what was changed after that save started goes in the next one
        const ok = await running;
        return ok && dirty() ? saving.save() : ok;
      }
      if (closed || waiting()) return false;
      if (older) {
        // what others saved since the edits started is known already, and the owner has to choose
        conflict(clone(base.document), base.revision);
        tell();
        return false;
      }
      if (!dirty() && !unsure) {
        problem = null;
        if (behind) await catchUp();
        tell();
        return true;
      }
      return run(base.gone ? null : { revision: base.revision });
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
      // from here on the one it is compared with is the one the owner saw and chose to replace
      settle(problem.theirs, problem.revision);
      return run({ revision: base.revision });
    },
    discard() {
      if (running) return;
      if (problem?.kind === 'conflict') return saving.takeTheirs();
      if (base.gone) {
        // it is gone and so are the changes: its draft leaves with it
        chain = chain.then(() => drafts?.remove()).catch(() => undefined);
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
        missed = { event };
        return;
      }
      if (!event) {
        if (base.gone) return;
        const mine = dirty() ? changes() : [];
        base = { ...base, gone: true };
        problem = { kind: 'deleted', mine };
        return tell();
      }
      // its own save, or one already read; with the owner choosing, a newer save shows when it is chosen
      if ((!base.gone && event.revision === base.revision) || waiting()) return;
      if (place.isOlder?.(event.revision, base.revision)) return;
      if (event.document !== undefined) return arrived({ ...event, document: place.normal(event.document) });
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
      return found ? { at: found.at, changes: place.changes(found.base, found.document) } : null;
    },
    recover() {
      if (!found) return;
      const draft = found;
      found = undefined;
      held = false;
      if (draft.revision !== revisionOf(base)) {
        older = { document: place.normal(draft.base), revision: draft.revision as R, gone: draft.revision === null };
        behind = true;
      }
      place.show(clone(draft.document));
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
    leave() {
      if (held || closed) return;
      try {
        if (dirty()) drafts?.last?.(kept());
      } catch {
        // no room for it there: the write below may still arrive
      }
      void saving.flush();
    },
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
  return saving;
}
