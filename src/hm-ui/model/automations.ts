/**
 * Automations: Home Assistant's own, run, stopped and paused by hand (docs/hm-ui-model.md, «Automations»). Home
 * Assistant answers a run when it is over and says nothing of how it went: that is in its trace, which is found by the
 * run's context. Whether one is running is its own state. What is asked is sent once. Pure TypeScript, no DOM.
 */
import { errorOf } from '../adapter/index.js';
import type { HaState, HmModel } from './model.js';
import { ANSWER_MS, CONFIRM_MS, KEEP_MS, UNSURE_CODES } from './orders.js';
import type { Send } from './session.js';

export interface Automation {
  entity: string;
  /** Its id in Home Assistant's file, by which it is edited; '' when it has none. */
  id: string;
  name: string;
  /** Whether its triggers run it; null: Home Assistant does not have it, or does not say. */
  on: boolean | null;
  /** How many runs of it are going; null: not said. */
  running: number | null;
  /** When it last ran, in ms; 0: never; null: not said. */
  last: number | null;
}

/**
 * How a run ended, by its trace: every step was gone through (not that the devices did it), it was stopped, one of its
 * own conditions or a stop of its own ended it before its last step, a step failed, or it did not start because it was
 * running already. `unknown`: nobody could read it.
 */
export type RunEnd = 'finished' | 'cancelled' | 'aborted' | 'error' | 'busy' | 'unknown';

/** One of the runs that Home Assistant keeps the trace of; `end` null while it goes. */
export interface AutomationRun {
  at: number;
  end: RunEnd | null;
}

export interface AutomationAsk {
  entity: string;
  doing: 'run' | 'cancel' | 'on' | 'off';
  /** `running`: Home Assistant shows that it started since it was asked. `done`: it was answered, with what came of it. */
  phase: 'sending' | 'running' | 'done' | 'failed';
  /** For `done`: how the run ended; `ok`, what was asked is so; `unconfirmed`, answered, and its state never said it. */
  end: RunEnd | 'ok' | 'unconfirmed' | '';
  /** For `failed`: the server's code, or one of UNSURE_CODES. */
  code: string;
  /** What was asked, in the interface's words, and the piece that asked it; both as they were given. */
  what: string;
  from: string;
}

/** Why nothing was sent. `off`: this panel sends nothing at all; `gone`: Home Assistant does not have it now. */
export type AutomationRefusal = 'off' | 'offline' | 'gone' | 'busy' | 'not_running';

export interface Automations {
  /** Every automation that Home Assistant has, by name. */
  list(): Automation[];
  /** One of them, there or not. */
  of(entity: string): Automation;
  /** Asks for it. Null: it is on its way; else why nothing was sent. */
  run(entity: string, from?: string, what?: string): AutomationRefusal | null;
  /** Stops what it is doing, and leaves it as active as it was. */
  cancel(entity: string, from?: string): AutomationRefusal | null;
  /** Lets its triggers run it, or not; what is running goes on. */
  setOn(entity: string, on: boolean, from?: string): AutomationRefusal | null;
  /** The last thing asked of one that is still told, or null. */
  asked(entity: string): AutomationAsk | null;
  /** The last runs, the newest first; null: they cannot be read (Home Assistant keeps none, or shows none to this user). */
  history(entity: string): Promise<AutomationRun[] | null>;
  /** How it is written in Home Assistant; null: it cannot be read. */
  config(entity: string): Promise<unknown>;
  /** Hears each change of what was asked; null: one of them is no longer told. */
  subscribe(fn: (ask: AutomationAsk | null) => void): () => void;
  /** The world changed. */
  check(): void;
  close(): void;
}

export interface AutomationsOptions {
  model: HmModel;
  /** Reads the traces and the configuration. */
  read: Send;
  /** Null: nothing is asked of them. */
  send: Send | null;
  online?: () => boolean;
  later?: (fn: () => void, ms: number) => () => void;
}

const DOMAIN = 'automation';
/** The runs of a list whose context is looked at to find one's own: Home Assistant keeps five. */
const OWN_RUNS = 5;
const ENDS = new Map<unknown, RunEnd>([
  ['finished', 'finished'],
  ['cancelled', 'cancelled'],
  ['aborted', 'aborted'],
  ['failed_conditions', 'aborted'],
  ['failed_single', 'busy'],
  ['failed_max_runs', 'busy'],
  ['error', 'error'],
  ['disallowed_recursion_detected', 'error'],
]);

const timeout = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};
const attributes = (s: HaState | undefined) => (s?.attributes ?? {}) as Record<string, unknown>;
const moment = (v: unknown) => {
  const at = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isNaN(at) ? null : at;
};

interface Trace {
  run: string;
  at: number;
  end: RunEnd | null;
}
/** A list of traces as Home Assistant gives it, the newest first. */
const tracesOf = (answer: unknown): Trace[] => {
  if (!Array.isArray(answer)) throw { code: 'invalid_answer' };
  return answer
    .flatMap(t => {
      const at = moment(t?.timestamp?.start);
      if (typeof t?.run_id !== 'string' || at === null) return [];
      const end = t.state === 'running' ? null : t.error ? 'error' : (ENDS.get(t.script_execution) ?? 'unknown');
      return [{ run: t.run_id as string, at, end } as Trace];
    })
    .sort((a, b) => b.at - a.at);
};

export function createAutomations(options: AutomationsOptions): Automations {
  const { model, read, send, online = () => true, later = timeout } = options;
  const listeners = new Set<(ask: AutomationAsk | null) => void>();
  interface Kept {
    ask: AutomationAsk;
    /** Its `last_triggered` when it was asked, and the wait that is on. */
    was: unknown;
    stop: () => void;
    /** Whether the state is what was asked, once it was answered. */
    met: (() => boolean) | null;
  }
  /** By automation, its run and what else was asked of it: stopping one does not lose how the run ended. */
  const kept = new Map<string, Kept>();
  const slot = ({ entity, doing }: Pick<AutomationAsk, 'entity' | 'doing'>) => entity + (doing === 'run' ? ' run' : '');
  const has = (k: Kept) => kept.get(slot(k.ask)) === k;
  let closed = false;

  const stateOf = (entity: string) => (model.ha().states ?? {})[entity] as HaState | undefined;
  const of = (entity: string): Automation => {
    const s = stateOf(entity);
    const a = attributes(s);
    const known = s?.state === 'on' || s?.state === 'off';
    return {
      entity,
      id: typeof a.id === 'string' ? a.id : '',
      name: typeof a.friendly_name === 'string' && a.friendly_name ? a.friendly_name : entity,
      on: known ? s!.state === 'on' : null,
      running: known && typeof a.current === 'number' ? a.current : null,
      last: a.last_triggered === null ? 0 : moment(a.last_triggered),
    };
  };
  const say = (k: Kept) => {
    if (!closed && has(k)) listeners.forEach(fn => fn({ ...k.ask }));
  };
  const end = (k: Kept, told: Partial<AutomationAsk>) => {
    if (closed || !has(k) || k.ask.phase === 'done' || k.ask.phase === 'failed') return;
    k.stop();
    k.met = null;
    Object.assign(k.ask, { phase: 'done' }, told);
    const other = kept.get(k.ask.entity)?.ask;
    // stopped from here: that is told once
    if (k.ask.doing === 'run' && k.ask.end === 'cancelled' && other?.doing === 'cancel' && other.phase !== 'failed')
      return void kept.delete(slot(k.ask));
    say(k);
    k.stop = later(() => {
      kept.delete(slot(k.ask));
      if (!closed) listeners.forEach(fn => fn(null));
    }, KEEP_MS);
  };
  const ready = (entity: string): AutomationRefusal | null => {
    if (!send) return 'off';
    if (!online()) return 'offline';
    return of(entity).on === null ? 'gone' : null;
  };
  /** One like it is on its way; a run that goes does not keep the automation from being paused or stopped. */
  const waits = (entity: string, doing: AutomationAsk['doing']) =>
    ['sending', 'running'].includes(kept.get(slot({ entity, doing }))?.ask.phase ?? '');

  const begin = (entity: string, doing: AutomationAsk['doing'], from: string, what = ''): Kept => {
    kept.get(slot({ entity, doing }))?.stop();
    const ask: AutomationAsk = { entity, doing, phase: 'sending', end: '', code: '', what, from };
    const k: Kept = { ask, was: attributes(stateOf(entity)).last_triggered, stop: () => {}, met: null };
    // the last one asked goes last
    kept.delete(slot(ask));
    kept.set(slot(ask), k);
    return k;
  };
  const ran = (k: Kept) => attributes(stateOf(k.ask.entity)).last_triggered !== k.was;
  const traces = async (entity: string) => {
    const id = attributes(stateOf(entity)).id;
    if (typeof id !== 'string' || !id) return null;
    return tracesOf(await read({ type: 'trace/list', domain: DOMAIN, item_id: id }));
  };
  /** How the run that a call of ours started ended: the trace whose context came from that call's. */
  const endOf = async (entity: string, context: unknown): Promise<RunEnd> => {
    const item_id = attributes(stateOf(entity)).id;
    if (typeof context !== 'string') return 'unknown';
    for (const t of ((await traces(entity)) ?? []).slice(0, OWN_RUNS)) {
      const whole = (await read({ type: 'trace/get', domain: DOMAIN, item_id, run_id: t.run })) as {
        context?: { parent_id?: unknown };
      } | null;
      if (whole?.context?.parent_id === context) return t.end ?? 'unknown';
    }
    return 'unknown';
  };
  const call = (entity_id: string, service: string, service_data = {}) => ({
    type: 'call_service',
    domain: DOMAIN,
    service,
    service_data,
    target: { entity_id },
  });

  const check = () => {
    for (const k of kept.values()) {
      if (k.ask.doing === 'run' && k.ask.phase === 'sending' && ran(k)) {
        k.ask.phase = 'running';
        say(k);
      } else if (k.met?.()) end(k, { end: 'ok' });
    }
  };

  return {
    list: () =>
      Object.keys(model.ha().states ?? {})
        .filter(id => id.startsWith(DOMAIN + '.'))
        .map(of)
        .sort((a, b) => a.name.localeCompare(b.name) || (a.entity < b.entity ? -1 : 1)),
    of,
    run: (entity, from = '', what = '') => {
      const no = ready(entity);
      if (no) return no;
      if (waits(entity, 'run')) return 'busy';
      const k = begin(entity, 'run', from, what);
      // it is answered when it is over, which may be hours: while it is seen to run, that is waited for
      const wait = () => {
        k.stop = later(() => {
          if (of(entity).running) return wait();
          end(k, ran(k) ? { end: 'unknown' } : { phase: 'failed', code: 'no_answer' });
        }, ANSWER_MS);
      };
      wait();
      say(k);
      send!(call(entity, 'trigger')).then(
        async answer => {
          const context = (answer as { context?: { id?: unknown } } | null)?.context?.id;
          let how: RunEnd = 'unknown';
          try {
            how = await endOf(entity, context);
          } catch {
            // the traces are only for administrators, and Home Assistant may keep none
          }
          end(k, { end: how });
        },
        error => {
          const { code } = errorOf(error);
          end(k, ran(k) && UNSURE_CODES.includes(code) ? { end: 'unknown' } : { phase: 'failed', code });
        },
      );
      return null;
    },
    cancel: (entity, from = '') => {
      const no = ready(entity);
      if (no) return no;
      if (!of(entity).running) return 'not_running';
      if (waits(entity, 'cancel')) return 'busy';
      const k = begin(entity, 'cancel', from);
      k.stop = later(() => end(k, { phase: 'failed', code: 'no_answer' }), ANSWER_MS);
      say(k);
      send!({ type: 'homemanager/automations/cancel', entity_id: entity }).then(
        answer => {
          const stopped = (answer as { stopped?: unknown } | null)?.stopped;
          const well = typeof stopped === 'number' && stopped > 0;
          end(k, well ? { end: 'cancelled' } : { phase: 'failed', code: 'invalid_answer' });
        },
        error => end(k, { phase: 'failed', code: errorOf(error).code }),
      );
      return null;
    },
    setOn: (entity, on, from = '') => {
      const no = ready(entity);
      if (no) return no;
      if (waits(entity, 'on')) return 'busy';
      const k = begin(entity, on ? 'on' : 'off', from);
      k.stop = later(() => end(k, { phase: 'failed', code: 'no_answer' }), ANSWER_MS);
      say(k);
      send!(on ? call(entity, 'turn_on') : call(entity, 'turn_off', { stop_actions: false })).then(
        () => {
          if (k.ask.phase !== 'sending') return;
          k.stop();
          k.met = () => of(entity).on === on;
          k.stop = later(() => end(k, { end: 'unconfirmed' }), CONFIRM_MS);
          check();
        },
        error => end(k, { phase: 'failed', code: errorOf(error).code }),
      );
      return null;
    },
    asked: entity => {
      const k = [...kept.values()].reverse().find(x => x.ask.entity === entity);
      return k ? { ...k.ask } : null;
    },
    history: async entity => {
      try {
        return (await traces(entity))?.map(({ at, end: how }) => ({ at, end: how })) ?? null;
      } catch {
        return null;
      }
    },
    config: async entity => {
      try {
        const answer = (await read({ type: 'automation/config', entity_id: entity })) as { config?: unknown } | null;
        return answer?.config ?? null;
      } catch {
        return null;
      }
    },
    subscribe: fn => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    check,
    close: () => {
      closed = true;
      for (const k of kept.values()) k.stop();
      kept.clear();
      listeners.clear();
    },
  };
}
