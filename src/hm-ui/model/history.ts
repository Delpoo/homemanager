/**
 * Undo and redo by context (docs/hm-ui-model.md «Undo and redo»): the plan with its Fichas, the panels, the settings and
 * each control's design have a history of their own, and undoing in one leaves what was done in the others.
 *
 * A step keeps the home before and after an edit; both share all that did not change. Undoing it carries that same
 * change, backwards, over to the home as it is now (`carry`). Pure TypeScript, no DOM.
 */
import { designDocument, withOpen } from './design.js';
import { isObj, sameJson, type Named } from './json.js';
import { KEYS, type HmModel, type MockDesign } from './model.js';
import { validateHome, type HomeDocument, type Problem } from './schema.js';

/** Where an edit of the home was made. The Fichas are the plan's. */
export type HomeContext = 'plan' | 'panels' | 'settings';
/** A design's edits are its control's wherever they were made: the Ficha and the Editor edit the same one. */
export type Context = HomeContext | `control:${string}`;

export interface Undone {
  /** Whether something changed. */
  done: boolean;
  /** Why it was not done: another screen uses what would leave, and the server would refuse the home. */
  problems: Problem[];
}

export interface History {
  /** The screen the owner is on: the home's edits from now on are undone there. «plan» at first. */
  enter(context: HomeContext): void;
  /** Whether there is something to undo and to redo in a context. */
  can(context: Context): { undo: boolean; redo: boolean };
  undo(context: Context): Undone;
  redo(context: Context): Undone;
  /** Told when what can be undone may have changed. */
  subscribe(fn: () => void): () => void;
  close(): void;
}

// —— Carrying a change over ——————————————————————————————————————————————————————————————

const byId = (l: unknown): l is Named[] =>
  Array.isArray(l) &&
  l.every(x => isObj(x) && typeof x.id === 'string') &&
  new Set(l.map((x: Named) => x.id)).size === l.length;

/** `main` with each of `extra` after the item that goes before it in `near`; the first when none does. */
function weave(main: readonly Named[], extra: readonly Named[], near: readonly Named[]): Named[] {
  const out = [...main];
  for (const x of extra) {
    const before = near.slice(
      0,
      near.findIndex(y => y.id === x.id),
    );
    const at = before.map(y => out.findIndex(o => o.id === y.id)).filter(i => i >= 0);
    out.splice(at.length ? at[at.length - 1] + 1 : 0, 0, x);
  }
  return out;
}

function carryItems(now: readonly Named[], a: readonly Named[], b: readonly Named[]): Named[] {
  const [inNow, inA, inB] = [now, a, b].map(l => new Map(l.map(x => [x.id, x])));
  const kept = now.flatMap(x => {
    const [was, will] = [inA.get(x.id), inB.get(x.id)];
    if (!was) return [x];
    if (will) return [carry(x, was, will) as Named];
    // it leaves, unless somebody else changed it since
    return sameJson(x, was) ? [] : [x];
  });
  const coming = b.filter(x => !inA.has(x.id) && !inNow.has(x.id));
  const ids = (l: readonly Named[], other: Map<string, Named>) => l.filter(x => other.has(x.id)).map(x => x.id);
  // the order somebody else gave the list since stays
  if (!sameJson(ids(now, inA), ids(a, inNow))) return weave(kept, coming, b);
  const all = new Map([...kept, ...coming].map(x => [x.id, x]));
  return weave(
    b.flatMap(x => all.get(x.id) ?? []),
    kept.filter(x => !inB.has(x.id)),
    now,
  );
}

/**
 * `now` with the change from `a` to `b` made on it, field by field and, in a list of things with an id, thing by thing.
 * A place that is no longer as `a` has it was written by somebody else, and stays. What does not change is shared.
 */
export function carry(now: unknown, a: unknown, b: unknown): unknown {
  if (sameJson(a, b)) return now;
  if (sameJson(now, a)) return b;
  if (byId(now) && byId(a) && byId(b)) return carryItems(now, a, b);
  if (!isObj(now) || !isObj(a) || !isObj(b)) return now;
  const out = { ...now };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const value = carry(now[k], a[k], b[k]);
    if (value === undefined) delete out[k];
    else out[k] = value;
  }
  return out;
}

// —— The history ————————————————————————————————————————————————————————————————————————

/** Edits closer than this are one step (a drag, a slider), as in the mockup. */
const QUICK_MS = 280;
const MAX_STEPS = 60;

interface Step {
  from: unknown;
  to: unknown;
}
interface Stack {
  undo: Step[];
  redo: Step[];
  /** When its last edit was made. */
  at: number;
}

/** Create it with the model: what was edited before is no step. */
export function createHistory({ model, now = Date.now }: { model: HmModel; now?: () => number }): History {
  const stacks = new Map<string, Stack>();
  const stackOf = (context: string): Stack => {
    if (!stacks.has(context)) stacks.set(context, { undo: [], redo: [], at: -Infinity });
    return stacks.get(context)!;
  };
  const subs = new Set<() => void>();
  let context: HomeContext = 'plan';
  let home = model.home();
  /** Each design as it was last seen here, as it is saved. */
  const designs = new Map<string, MockDesign>();
  /** An undo changes the model too: that is no new step. */
  let applying = false;

  const record = (where: Context, from: unknown, to: unknown) => {
    if (sameJson(from, to)) return;
    const stack = stackOf(where);
    const last = stack.undo.at(-1);
    // `last.to` is this very `from` only when nothing was done elsewhere in between
    if (last && last.to === from && now() - stack.at < QUICK_MS) last.to = to;
    else {
      stack.undo.push({ from, to });
      if (stack.undo.length > MAX_STEPS) stack.undo.shift();
    }
    stack.redo = [];
    stack.at = now();
  };

  const hear = (changed: ReadonlySet<string>) => {
    const next = model.home();
    if (changed.has(KEYS.replaced('home'))) for (const c of ['plan', 'panels', 'settings']) stacks.delete(c);
    else if (!applying && next !== home) record(context, home, next);
    home = next;
    if (changed.has(KEYS.designs))
      for (const key of new Set([...designs.keys(), ...model.editedDesigns()])) {
        const was = designs.get(key) ?? designDocument(model.savedDesign(key));
        const design = designDocument(model.design(key));
        if (changed.has(KEYS.replaced(key))) stacks.delete(`control:${key}`);
        else if (sameJson(was, design)) continue;
        else if (!applying) record(`control:${key}`, was, design);
        designs.set(key, design);
      }
    subs.forEach(f => f());
  };
  const offs = [model.subscribe(KEYS.home, hear), model.subscribe(KEYS.designs, hear)];

  const keyOf = (where: Context) => (where.startsWith('control:') ? where.slice('control:'.length) : null);
  const current = (where: Context): unknown => {
    const key = keyOf(where);
    return key === null ? model.home() : designDocument(model.design(key));
  };
  /** The last step that still changes something: one that others wrote over whole stays where it is. */
  const find = (where: Context, way: 'undo' | 'redo') => {
    const steps = stacks.get(where)?.[way] ?? [];
    const here = current(where);
    for (let at = steps.length - 1; at >= 0; at--) {
      const { from, to } = steps[at];
      const next = way === 'undo' ? carry(here, to, from) : carry(here, from, to);
      if (!sameJson(next, here)) return { at, here, next, was: way === 'undo' ? from : to };
    }
    return null;
  };
  const go = (where: Context, way: 'undo' | 'redo'): Undone => {
    const found = find(where, way);
    if (!found) return { done: false, problems: [] };
    const key = keyOf(where);
    if (key === null) {
      // never from a home the server takes to one it refuses, but for what was already half made in the step itself
      const problems = validateHome(found.next);
      if (problems.length && ![found.here, found.was].some(h => validateHome(h).length))
        return { done: false, problems };
    }
    const stack = stackOf(where);
    const [step] = stack[way].splice(found.at, 1);
    stack[way === 'undo' ? 'redo' : 'undo'].push(step);
    // the next edit is a step of its own
    stack.at = -Infinity;
    applying = true;
    try {
      if (key === null) model.replaceHome(found.next as HomeDocument, true);
      else model.replaceDesign(key, withOpen(found.next as MockDesign, model.design(key)), true);
    } finally {
      applying = false;
    }
    return { done: true, problems: [] };
  };

  return {
    enter: next => {
      context = next;
    },
    can: where => ({ undo: find(where, 'undo') !== null, redo: find(where, 'redo') !== null }),
    undo: where => go(where, 'undo'),
    redo: where => go(where, 'redo'),
    subscribe: fn => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    close: () => {
      offs.forEach(off => off());
      subs.clear();
      stacks.clear();
    },
  };
}
