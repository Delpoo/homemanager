/**
 * Timers: what is asked of the server's (timers.py) and what it says of them (docs/hm-ui-model.md, «Timers»). One runs
 * when the server has it in its list, and is cancelled when the server answers so: nothing is started, ended or done
 * here. What is asked is sent once. Pure TypeScript, no DOM.
 */
import { errorOf } from '../adapter/index.js';
import type { HmModel, HomeTimer, TimerEnd } from './model.js';
import { ANSWER_MS, KEEP_MS, type Refusal } from './orders.js';
import { TYPE_KEYS, type ResolvedKey } from './schema.js';
import type { Send } from './session.js';

/** What was asked of the server, and its answer. */
export interface TimerAsk {
  doing: 'start' | 'cancel';
  /** `done`: the server answered that it runs, or that it will not. */
  phase: 'sending' | 'done' | 'failed';
  /** What went wrong, for `failed`: the server's code, or one of UNSURE_CODES. */
  code: string;
  /** The timer: the one to cancel, or the one that the server answered it started. */
  id: string;
  symbol: string;
  key: string;
  minutes: number;
  /** The piece that asked it, as it was given. */
  from: string;
}

/** One that is over, and what it was for. */
export type OverTimer = HomeTimer & Pick<TimerEnd, 'result' | 'code'>;

/** Why nothing was sent: as an order's, or `off`, this panel sends nothing at all. */
export type TimerRefusal = Refusal | 'off';

export interface TimerRunner {
  /** Those that run, the next one first; null: the server has not said, or can no longer be heard. */
  running(): readonly HomeTimer[] | null;
  /** Those whose moment came while this was open, for a minute, the last one last. */
  over(): readonly OverTimer[];
  /** The symbol and the key of its type that a timer is for; '' what this home does not have. */
  look(timer: HomeTimer): { symbol: string; key: string };
  /** Asks for one. Null: it is on its way; else why nothing was sent. The same one is not sent twice at once. */
  start(symbol: string, key: string, minutes: number, from?: string): TimerRefusal | null;
  cancel(id: string, from?: string): TimerRefusal | null;
  /** What was asked and is still told, in order. */
  asked(): readonly TimerAsk[];
  /** Hears each change; with what was asked when it is about that. */
  subscribe(fn: (ask: TimerAsk | null) => void): () => void;
  /** The world changed. */
  check(): void;
  close(): void;
}

export interface TimersOptions {
  model: HmModel;
  /** Null: the timers are only read. */
  send: Send | null;
  online?: () => boolean;
  later?: (fn: () => void, ms: number) => () => void;
}

/** How long one that is over is told: nobody may be looking when its moment comes. */
export const OVER_MS = 60_000;

const timeout = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export function createTimers({ model, send, online = () => true, later = timeout }: TimersOptions): TimerRunner {
  const listeners = new Set<(ask: TimerAsk | null) => void>();
  const asks = new Map<TimerAsk, () => void>();
  /** Every timer that ran while this was open: once it is over, the server only says its id. */
  const seen = new Map<string, HomeTimer>();
  const over = new Map<string, { timer: OverTimer; stop(): void }>();
  let closed = false;
  const say = (ask: TimerAsk | null) => listeners.forEach(fn => fn(ask && { ...ask }));
  const none = () => {};

  const check = () => {
    const timers = model.timers();
    if (!timers) {
      // what came of the ones on their way can no longer be heard
      for (const [id, o] of over) if (o.timer.result === 'running') over.delete(id);
      seen.clear();
    } else {
      for (const { id, result, code } of timers.over) {
        const timer = seen.get(id);
        if (!timer || over.get(id)?.timer.result === result) continue;
        over.get(id)?.stop();
        // who cancelled it is told by the answer
        if (result === 'cancelled') {
          seen.delete(id);
          continue;
        }
        const gone = () => {
          over.delete(id);
          seen.delete(id);
          say(null);
        };
        over.set(id, { timer: { ...timer, result, code }, stop: result === 'running' ? none : later(gone, OVER_MS) });
      }
      for (const t of timers.running) seen.set(t.id, t);
    }
    say(null);
  };

  const ask = (
    to: Send,
    message: Parameters<Send>[0],
    what: Omit<TimerAsk, 'phase' | 'code'>,
    take: (answer: unknown) => string,
  ) => {
    const mine: TimerAsk = { ...what, phase: 'sending', code: '' };
    let answered = false;
    const end = (id: string, code: string) => {
      if (answered || closed) return;
      answered = true;
      asks.get(mine)?.();
      Object.assign(mine, { id, code, phase: code ? 'failed' : 'done' });
      const forget = () => {
        asks.delete(mine);
        say(null);
      };
      asks.set(mine, later(forget, KEEP_MS));
      say(mine);
    };
    asks.set(
      mine,
      later(() => end(what.id, 'no_answer'), ANSWER_MS),
    );
    say(mine);
    to(message).then(
      answer => {
        const id = take(answer);
        end(id, id ? '' : 'invalid_answer');
      },
      error => end(what.id, errorOf(error).code),
    );
  };
  const onItsWay = (like: Partial<TimerAsk>) =>
    [...asks.keys()].some(
      a => a.phase === 'sending' && Object.entries(like).every(([k, v]) => a[k as keyof TimerAsk] === v),
    );

  check();
  return {
    running: () => model.timers()?.running ?? null,
    over: () => [...over.values()].map(o => o.timer),
    look: timer => {
      const same = (way: ResolvedKey) =>
        !!way &&
        ('control' in timer
          ? 'control' in way &&
            way.control === timer.control &&
            way.button === timer.button &&
            (way.when ?? '') === timer.when
          : 'entity' in way && way.entity === timer.entity && way.service === timer.service);
      const mine = model
        .symbols()
        .filter(s => ('control' in timer ? timer.home === model.home().id && s.id === timer.symbol : true));
      for (const s of mine)
        for (const key of Object.keys(TYPE_KEYS[s.type] ?? {}))
          if (same(model.resolveKey(s.id, key, 'timer'))) return { symbol: s.id, key };
      return { symbol: ('control' in timer && mine[0]?.id) || '', key: '' };
    },
    start: (symbol, key, minutes, from = '') => {
      const way = model.symbol(symbol) ? model.resolveKey(symbol, key, 'timer') : null;
      if (!send) return 'off';
      if (!way) return 'no_way';
      if (!online()) return 'offline';
      if (onItsWay({ doing: 'start', symbol, key, minutes })) return null;
      const does =
        'control' in way ? { ...way, home: model.home().id, symbol } : { entity_id: way.entity, service: way.service };
      ask(
        send,
        { type: 'homemanager/timers/start', ...does, minutes },
        { doing: 'start', id: '', symbol, key, minutes, from },
        answer => {
          const { id, end } = (answer ?? {}) as { id?: unknown; end?: unknown };
          return typeof id === 'string' && typeof end === 'string' && !Number.isNaN(Date.parse(end)) ? id : '';
        },
      );
      return null;
    },
    cancel: (id, from = '') => {
      if (!send) return 'off';
      if (!online()) return 'offline';
      if (onItsWay({ doing: 'cancel', id })) return null;
      const timer = seen.get(id);
      const what = { minutes: timer?.minutes ?? 0, symbol: '', key: '' };
      ask(send, { type: 'homemanager/timers/cancel', timer_id: id }, { doing: 'cancel', id, ...what, from }, () => id);
      return null;
    },
    asked: () => [...asks.keys()].map(a => ({ ...a })),
    subscribe: fn => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    check,
    close: () => {
      closed = true;
      for (const stop of asks.values()) stop();
      for (const o of over.values()) o.stop();
      asks.clear();
      over.clear();
      listeners.clear();
    },
  };
}
