/**
 * Saving a home (stage 3, docs/hm-ui-model.md «Saving»): `createSession` keeps, beside the model, the home as the
 * server has it with its revision, says what is not saved, saves it, and never writes over what another device saved
 * unless the owner chooses to. The rules are `saving.ts`'s; here is what is the home's own.
 *
 * Pure TypeScript, no DOM and no Home Assistant: it gets a `send` for the server's commands (docs/app-home.md), a place
 * for drafts and a timer, so the tests run it in Node.
 */
import type { HmModel } from './model.js';
import type { HomeDocument } from './schema.js';
import { normalizeHome, validateHome, withDefaults } from './schema.js';
import { clone, itemChanges, sameJson, type Json, type Named } from './json.js';
import {
  createSaving,
  type Kept,
  type Saving,
  type SavingOptions,
  type SavingProblem,
  type SavingState,
} from './saving.js';

export { sameJson } from './json.js';

// —— Comparing two homes ————————————————————————————————————————————————————————————————

/** One place of the home that differs. `id` is '' for the part as a whole (the order of a list, the general alerts). */
export interface Change {
  part: 'home' | 'plan' | 'space' | 'symbol' | 'panel' | 'alert' | 'automation' | 'settings';
  id: string;
  /** The name to show: the new one, or the old one of what was removed. */
  name: string;
  how: 'added' | 'removed' | 'changed';
}

/** What differs between two homes, place by place. Empty exactly when both are the same. */
export function homeChanges(from: HomeDocument, to: HomeDocument): Change[] {
  const out: Change[] = [];
  const whole = (part: Change['part'], a: unknown, b: unknown, id = '', name = '') => {
    if (!sameJson(a, b)) out.push({ part, id, name, how: 'changed' });
  };
  const list = (part: Change['part'], a: readonly Named[], b: readonly Named[]) =>
    itemChanges(a, b).forEach(c => out.push({ part, ...c }));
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
export interface Draft extends Kept<HomeDocument, number> {
  homeId: string;
}
export interface DraftStore {
  read(homeId: string): Promise<Draft | undefined>;
  write(draft: Draft): Promise<void>;
  /** Keeps it before it returns, for a page that is being closed; `read` gives the newest of both. */
  last?(draft: Draft): void;
  remove(homeId: string): Promise<void>;
}

// —— The session ———————————————————————————————————————————————————————————————————————

/** Sends one of the server's commands and gives its answer; it fails as Home Assistant's connection does. */
export type Send = (message: { type: string } & Json) => Promise<unknown>;

/** Why the last save did not finish (`saving.ts`). */
export type SaveProblem = SavingProblem<HomeDocument, number, Change>;
export type SessionState = SavingState<HomeDocument, number, Change>;

export interface SessionOptions extends SavingOptions {
  model: HmModel;
  homeId: string;
  /** The home as `app/home/get` gave it. */
  stored: { document: HomeDocument; revision: number };
  send: Send;
  /** The release the panel was built with (`VERSION`). */
  appVersion: string;
  drafts?: DraftStore;
}

export interface HomeSession extends Omit<Saving<HomeDocument, number, Change>, 'told'> {
  readonly homeId: string;
  /** An event of `app/home/subscribe`. */
  told(event: { revision: number | null; deleted: boolean }): Promise<void>;
}

export function createSession(options: SessionOptions): HomeSession {
  const { model, homeId, stored, send, appVersion, drafts, now, later } = options;
  const saving = createSaving<HomeDocument, number, Change>(
    {
      current: () => normalizeHome(model.home()),
      show: document => model.replaceHome(document),
      watch: fn => model.subscribe('home', fn),
      normal: document => normalizeHome(withDefaults(clone(document))),
      check: validateHome,
      changes: homeChanges,
      read: async () => {
        const got = (await send({ type: 'homemanager/app/home/get', home_id: homeId })) as Json;
        return { document: got.document as HomeDocument, revision: got.revision as number };
      },
      store: async (document, over) => {
        const answer = (await send({
          type: 'homemanager/app/home/save',
          home_id: homeId,
          expected_revision: over && over.revision,
          document,
          app_version: appVersion,
        })) as Json;
        return answer?.revision as number;
      },
      isRevision: (value): value is number => Number.isInteger(value),
      goneCodes: ['home_not_found'],
      drafts: drafts && {
        read: async () => {
          const draft = await drafts.read(homeId);
          return draft?.homeId === homeId ? draft : undefined;
        },
        write: kept => drafts.write({ homeId, ...kept }),
        last: kept => drafts.last?.({ homeId, ...kept }),
        remove: () => drafts.remove(homeId),
      },
    },
    stored,
    { now, later },
  );
  return {
    ...saving,
    homeId,
    told: ({ revision, deleted }) => saving.told(deleted ? null : { revision: revision as number }),
  };
}
