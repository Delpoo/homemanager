/**
 * What Home Assistant recorded of a value, for the charts (docs/hm-ui-model.md, «Records»). It only reads
 * (`history/history_during_period`, `recorder/statistics_during_period`), and adds what its states say from then on.
 * Nothing here is filled in: a stretch nobody recorded is unknown, and a chart draws nothing there. Pure TypeScript,
 * no DOM.
 */
import { errorOf } from '../adapter/index.js';
import type { HmModel } from './model.js';
import { ANSWER_MS } from './orders.js';
import type { Send } from './session.js';

const HOUR = 3_600_000;
/** What went wrong is asked again after this, and an hourly mean after an hour. */
export const RETRY_MS = 60_000;
const FIVE = 5 * 60_000;

/** What a value was from `at` until the next mark; null: nobody knows. */
export interface Mark {
  at: number;
  value: unknown;
}

export interface RecordView {
  /** `waiting`: asked and not answered yet. `none`: Home Assistant recorded nothing. `failed`: it could not be read. */
  phase: 'waiting' | 'known' | 'none' | 'failed';
  /** Why, when it failed. */
  code: string;
  marks: readonly Mark[];
}

export type Span = '24h' | '7d' | '30d';
export const SPAN_HOURS: Record<Span, number> = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };

export interface Stretch {
  from: number;
  to: number;
}

/**
 * The stretches a chart draws, by this device's calendar: the 24 hours of today, the last 24 hours up to the one now
 * running, or the last days up to today; `1h`, the last hour by its five minutes. `per`: each in so many equal parts.
 */
export function stretches(span: Span | 'today' | '1h', now: number, per = 1): Stretch[] {
  const day = new Date(now);
  const start = (i: number) =>
    span === 'today'
      ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), i).getTime()
      : span === '1h'
        ? Math.floor(now / FIVE + i - 11) * FIVE
        : span === '24h'
          ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()).getTime() + (i - 23) * HOUR
          : new Date(day.getFullYear(), day.getMonth(), day.getDate() - SPAN_HOURS[span] / 24 + 1 + i).getTime();
  const n = { today: 24, '1h': 12, '24h': 24, '7d': 7, '30d': 30 }[span];
  return Array.from({ length: n }, (_, i) => [start(i), start(i + 1)]).flatMap(([from, to]) =>
    Array.from({ length: per }, (_, k) => ({
      from: from + ((to - from) * k) / per,
      to: from + ((to - from) * (k + 1)) / per,
    })),
  );
}

export interface Measure {
  /** The mean over the time it was known; null when it never was. */
  mean: number | null;
  min: number | null;
  max: number | null;
  /** How long it was known, ms. */
  known: number;
}

/** What was recorded in a stretch, each value for as long as it lasted. */
export function measure(
  marks: readonly Mark[],
  { from, to }: Stretch,
  now: number,
  read: (value: unknown) => number | null,
): Measure {
  const end = Math.min(to, now);
  let [sum, known] = [0, 0];
  let [min, max]: (number | null)[] = [null, null];
  marks.forEach((m, i) => {
    const lasted = Math.min(marks[i + 1]?.at ?? end, end) - Math.max(m.at, from);
    // what is so now was seen, even if it has lasted nothing yet or this device's clock was set back since
    const seen = lasted > 0 || (i === marks.length - 1 && from <= now && end === now);
    const value = seen ? read(m.value) : null;
    if (value === null) return;
    sum += value * Math.max(0, lasted);
    known += Math.max(0, lasted);
    min = Math.min(min ?? value, value);
    max = Math.max(max ?? value, value);
  });
  return { mean: known ? sum / known : null, min, max, known };
}

export interface Records {
  /** What was recorded of an entity, or of one of its attributes. The first time, it asks for it. */
  of(entity: string, attribute: string, span: Span): RecordView;
  /** Told when any of them changes. */
  subscribe(listener: () => void): () => void;
  /** Home Assistant's states changed. */
  check(): void;
  /** The connection is lost: from now on nobody knows. */
  lost(): void;
  /** It is back: what was missed is read again. */
  back(): void;
  close(): void;
  stretches: typeof stretches;
  measure: typeof measure;
}

export interface RecordsOptions {
  model: HmModel;
  send: Send;
  now?: () => number;
  later?: (fn: () => void, ms: number) => () => void;
}

interface Held extends RecordView {
  entity: string;
  attribute: string;
  span: Span;
  marks: Mark[];
  /** Means of an hour: its last ones are read again. */
  hourly: boolean;
  /** When it was asked, and which of the times it was. */
  asked: number;
  turn: number;
  stop: () => void;
}

const timer = (fn: () => void, ms: number) => {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
};
const AWAY = new Set<unknown>(['unavailable', 'unknown', undefined, null, '']);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The rows of `history/history_during_period`: `s` the state, `a` its attributes, `lu` when, in seconds. */
function historyMarks(rows: unknown[], attribute: string, from: number): Mark[] | null {
  const marks: Mark[] = [];
  for (const row of rows) {
    const at = isObject(row) ? time(row.lu ?? row.lc) : null;
    if (at === null || !isObject(row)) return null;
    const value = attribute && !AWAY.has(row.s) ? (isObject(row.a) ? row.a[attribute] : undefined) : row.s;
    marks.push({ at: Math.max(from, at * 1000), value: AWAY.has(value) ? null : value });
  }
  return marks.sort((a, b) => a.at - b.at);
}

/** The rows of `recorder/statistics_during_period`: a mean from `start` to `end`, in ms. */
function meanMarks(rows: unknown[]): Mark[] | null {
  const marks: Mark[] = [];
  for (const row of rows) {
    const [start, end] = isObject(row) ? [time(row.start), time(row.end)] : [null, null];
    if (start === null || end === null || !isObject(row)) return null;
    // an hour with no row was not recorded
    if (marks.length && marks[marks.length - 1].at === start) marks.pop();
    marks.push({ at: start, value: time(row.mean) }, { at: end, value: null });
  }
  return marks;
}

export function createRecords({ model, send, now = Date.now, later = timer }: RecordsOptions): Records {
  const held = new Map<string, Held>();
  const listeners = new Set<() => void>();
  let online = true;
  const tell = () => listeners.forEach(fn => fn());

  const add = (h: Held, value: unknown): boolean => {
    const last = h.marks[h.marks.length - 1];
    if ((last?.value ?? null) === value) return false;
    h.marks.push({ at: Math.max(now(), last?.at ?? 0), value });
    // what the chart has left behind; the one that was still so when it begins stays
    while (h.marks.length > 1 && h.marks[1].at < now() - (SPAN_HOURS[h.span] + 1) * HOUR) h.marks.shift();
    return true;
  };
  /** Adds what Home Assistant's states say now. */
  const follow = (h: Held): boolean => {
    if (h.phase === 'failed' || (h.phase === 'waiting' && !h.marks.length)) return false;
    const states = model.ha().states;
    const s = Object.hasOwn(states, h.entity) ? states[h.entity] : undefined;
    const value = !s || AWAY.has(s.state) ? null : h.attribute ? s.attributes?.[h.attribute] : s.state;
    if (!add(h, AWAY.has(value) ? null : value)) return false;
    h.phase = 'known';
    return true;
  };

  const ask = (h: Held) => {
    h.stop();
    const turn = ++h.turn;
    h.asked = now();
    const from = h.asked - (SPAN_HOURS[h.span] + 1) * HOUR;
    const states = model.ha().states;
    // the recorder forgets the states of more than a few days, but keeps the hourly means of what is measured
    h.hourly = h.span === '30d' && !h.attribute && states[h.entity]?.attributes?.state_class === 'measurement';
    // the means of the last hour come late: from here on it is the states
    const cut = h.hourly ? Math.floor(h.asked / HOUR - 2) * HOUR : from;
    const states_of = {
      type: 'history/history_during_period',
      start_time: new Date(cut).toISOString(),
      entity_ids: [h.entity],
      include_start_time_state: true,
      significant_changes_only: false,
      minimal_response: !h.attribute,
      no_attributes: !h.attribute,
    };
    const means_of = {
      type: 'recorder/statistics_during_period',
      start_time: new Date(from).toISOString(),
      end_time: new Date(cut).toISOString(),
      statistic_ids: [h.entity],
      period: 'hour',
      types: ['mean'],
    };
    const end = (marks: Mark[] | null, code = '') => {
      if (turn !== h.turn) return;
      h.stop();
      h.turn++;
      h.code = marks ? '' : code;
      h.phase = !marks ? 'failed' : marks.some(m => m.value !== null) ? 'known' : 'none';
      h.marks = marks ?? [];
      if (marks && online) follow(h);
      tell();
    };
    h.stop = later(() => end(null, 'no_answer'), ANSWER_MS);
    const rowsOf = (answer: unknown) => {
      const rows = !isObject(answer) ? null : Object.hasOwn(answer, h.entity) ? answer[h.entity] : [];
      return Array.isArray(rows) ? rows : null;
    };
    Promise.all([h.hourly ? send(means_of) : {}, send(states_of)]).then(
      answers => {
        const [means, states] = answers.map(rowsOf);
        const before = means && meanMarks(means);
        const after = states && historyMarks(states, h.attribute, cut);
        end(before && after && [...before.filter(m => m.at < cut || m.value === null), ...after], 'invalid_answer');
      },
      error => end(null, errorOf(error).code),
    );
  };

  return {
    stretches,
    measure,
    of: (entity, attribute, span) => {
      const key = JSON.stringify([entity, attribute, span]);
      let h = held.get(key);
      if (!h) {
        const start = {
          phase: 'waiting',
          code: '',
          marks: [],
          hourly: false,
          asked: 0,
          turn: 0,
          stop: () => {},
        } as const;
        h = { ...start, marks: [], entity, attribute, span };
        held.set(key, h);
        if (online) ask(h);
      } else if (online && h.phase !== 'waiting') {
        const old = now() - h.asked;
        if (old > (h.phase === 'failed' ? RETRY_MS : h.hourly ? HOUR : Infinity)) ask(h);
      }
      return { phase: h.phase, code: h.code, marks: h.marks };
    },
    subscribe: listener => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    check: () => {
      if (online && [...held.values()].filter(follow).length) tell();
    },
    lost: () => {
      online = false;
      for (const h of held.values()) {
        // its answer will not come
        h.stop();
        h.turn++;
        if (h.marks.length) add(h, null);
      }
      tell();
    },
    back: () => {
      online = true;
      held.forEach(ask);
    },
    close: () => {
      held.forEach(h => (h.stop(), h.turn++));
      held.clear();
      listeners.clear();
    },
  };
}
