/**
 * Saving each control's design (docs/hm-ui-model.md «Saving a control's design»), with the rules the home has
 * (`saving.ts`) and the control's `updated_at` as its revision. Every control is saved by itself, by its whole id:
 * `ir:lamp` and `rf:lamp` are two.
 *
 * Pure TypeScript, no DOM and no Home Assistant: it gets a `DesignStore`, which `serverDesigns` makes over the server's
 * commands (docs/remotes.md).
 */
import { designChanges, designDocument, type DesignChange } from './design.js';
import type { MockDesign, WorldControl, HmModel } from './model.js';
import { clone, sameJson, type Json } from './json.js';
import { createSaving, type Kept, type Saving, type SavingOptions } from './saving.js';
import type { Send } from './session.js';

/**
 * Where the designs are kept. Both commands fail as Home Assistant's connection does, with the server's codes:
 * `revision_conflict` when the control's `updated_at` is another one, `control_not_found` when there is no control.
 */
export interface DesignStore {
  /** A control's design and `updated_at` now; `design` null while it has none of its own. */
  read(controlId: string): Promise<{ design: MockDesign | null; updatedAt: string | null }>;
  /**
   * Saves a design over the control as it was at `expected` (`expected_updated_at`; null is a control from before
   * revisions). Gives the new `updated_at`. It never creates a control: a design has no signals to bring back.
   */
  save(controlId: string, design: MockDesign, expected: string | null): Promise<string>;
}

/** The designs on HomeManager's server. */
export const serverDesigns = (send: Send, appVersion: string): DesignStore => ({
  read: async controlId => {
    const message = { type: 'homemanager/remotes/control/get', control_id: controlId };
    const { design, updated_at } = (await send(message)) as Json;
    return { design: (design as MockDesign | null | undefined) ?? null, updatedAt: (updated_at as string) || null };
  },
  save: async (controlId, design, expected) => {
    const answer = (await send({
      type: 'homemanager/remotes/control/design/save',
      control_id: controlId,
      design,
      expected_updated_at: expected,
      app_version: appVersion,
    })) as Json;
    return answer?.updated_at as string;
  },
});

/** What was not saved of a design, kept in this browser as the home's is (`DraftStore`), one per control. */
export type KeptDesign = Kept<MockDesign, string | null>;
export interface DesignDrafts {
  /** The controls with a draft. */
  list(): Promise<string[]>;
  read(controlId: string): Promise<KeptDesign | undefined>;
  write(controlId: string, kept: KeptDesign): Promise<void>;
  last?(controlId: string, kept: KeptDesign): void;
  remove(controlId: string): Promise<void>;
}

export interface DesignSession
  extends Omit<Saving<MockDesign, string | null, DesignChange>, 'flush' | 'leave' | 'close'> {
  readonly controlId: string;
}

export interface DesignsOptions extends SavingOptions {
  model: HmModel;
  store: DesignStore;
  /** Missing, a design that is not saved is lost when the page is left. */
  drafts?: DesignDrafts;
}

export interface Designs {
  /** The saving of one control's design, by the control's whole id; null when there is no such control. */
  of(controlId: string): DesignSession | null;
  /** The controls whose design is not saved. */
  unsaved(): string[];
  /** Looks at what the server has of every design edited here: after the connection came back. */
  check(): Promise<void>;
  /** The drafts an earlier visit left, each waiting for its session's `recover` or `forget`. */
  recoverable(): Promise<{ controlId: string; at: number; changes: DesignChange[] }[]>;
  /** Writes the drafts now, or, with the page being closed, before it returns (`saving.ts`). */
  flush(): Promise<void>;
  leave(): void;
  /** Told of every change of any of them. */
  subscribe(fn: () => void): () => void;
  close(): void;
}

/**
 * The revision of a design the list of controls did not bring: no control has it, so the first save is always refused
 * and finds out what the server has, instead of going over a design nobody saw.
 */
const UNREAD = '';

/** What a save of the design sends back, or shows, of a control. */
const seen = (c: WorldControl | undefined) => c && { design: c.design, updatedAt: c.updatedAt ?? null };

/** Create it with the model, before anything is edited: a design's edits start from the control as it was then. */
export function createDesigns({ model, store, drafts, now, later }: DesignsOptions): Designs {
  type Open = {
    session: DesignSession;
    hear: () => void;
    flush: () => Promise<void>;
    leave: () => void;
    close: () => void;
  };
  const open = new Map<string, Open>();
  const subs = new Set<() => void>();
  const tell = () => subs.forEach(f => f());
  const control = (id: string): WorldControl | undefined =>
    Object.hasOwn(model.ha().controls, id) ? model.ha().controls[id] : undefined;

  const start = (id: string, first: WorldControl): Open => {
    const saving = createSaving<MockDesign, string | null, DesignChange>(
      {
        current: () => designDocument(model.design(id)),
        show: design => model.replaceDesign(id, design),
        watch: fn => model.subscribe(`control:${id}`, fn),
        normal: design => designDocument(clone(design)),
        // the full schema of a design is stage 5's: until then the server alone can refuse one
        check: () => [],
        changes: designChanges,
        read: async () => {
          const got = await store.read(id);
          return { document: got.design ?? model.startingDesign(id), revision: got.updatedAt };
        },
        store: async (design, over) => {
          if (!over) throw { code: 'control_not_found' };
          return store.save(id, design, over.revision);
        },
        isRevision: (value): value is string => typeof value === 'string',
        goneCodes: ['control_not_found', 'remote_not_found'],
        // `control_revision.py` gives each one later than the last, always written the same way
        isOlder: (a, b) => b !== null && (a === null || a < b),
        drafts: drafts && {
          read: () => drafts.read(id),
          write: kept => drafts.write(id, kept),
          last: kept => drafts.last?.(id, kept),
          remove: () => drafts.remove(id),
        },
      },
      { document: model.savedDesign(id), revision: first.design === undefined ? UNREAD : (first.updatedAt ?? null) },
      { now, later },
    );
    let last = seen(first);
    const stop = saving.subscribe(tell);
    return {
      session: {
        ...saving,
        controlId: id,
        discard: () => {
          if (saving.state().problem?.kind !== 'deleted') return saving.discard();
          model.replaceDesign(id, clone(model.savedDesign(id)));
          // the control is gone and so are the changes: its draft leaves with them, after any write on its way
          void saving
            .flush()
            .then(() => drafts?.remove(id))
            .catch(() => undefined);
          drop(id);
        },
      },
      /** The world has something new of the control: another device's, or this session's own save. */
      hear: () => {
        const next = seen(control(id));
        if (sameJson(next, last)) return;
        last = next;
        if (next) {
          // a list that does not bring the designs leaves it to be read
          const document = next.design === null ? model.startingDesign(id) : next.design;
          void saving.told({ revision: next.updatedAt, ...(document && { document }) });
        }
        // a control that is gone takes with it a design nobody edited here
        else if (saving.state().saving || model.editedDesigns().includes(id)) void saving.told(null);
        else drop(id);
      },
      flush: saving.flush,
      leave: saving.leave,
      close: () => {
        stop();
        saving.close();
      },
    };
  };
  const drop = (id: string) => {
    open.get(id)?.close();
    open.delete(id);
    tell();
  };
  const get = (id: string): Open | null => {
    const have = open.get(id);
    if (have) return have;
    const c = control(id);
    if (!c) return null;
    const made = start(id, c);
    open.set(id, made);
    return made;
  };

  const offs = [
    // the first edit of a design is when what it started from has to be kept
    model.subscribe('designs', () => {
      const before = open.size;
      model.editedDesigns().forEach(get);
      // one that opens now was not listening yet
      if (open.size !== before) tell();
    }),
    model.subscribe('controls', () => [...open.values()].forEach(o => o.hear())),
  ];
  model.editedDesigns().forEach(get);

  return {
    of: id => get(id)?.session ?? null,
    unsaved: () => [...open].filter(([, o]) => o.session.dirty()).map(([id]) => id),
    check: async () => {
      await Promise.all([...open.values()].map(o => o.session.check()));
    },
    recoverable: async () => {
      const ids = await (drafts?.list() ?? Promise.resolve([])).catch(() => []);
      const found = await Promise.all(
        ids.map(async controlId => {
          const draft = await get(controlId)?.session.recoverable();
          return draft ? [{ controlId, ...draft }] : [];
        }),
      );
      return found.flat();
    },
    flush: async () => {
      await Promise.all([...open.values()].map(o => o.flush()));
    },
    leave: () => open.forEach(o => o.leave()),
    subscribe: fn => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    close: () => {
      offs.forEach(off => off());
      open.forEach(o => o.close());
      open.clear();
      subs.clear();
    },
  };
}
