/**
 * An automation as the editor of Ajustes has it (v23 of the mockup: when, only if, do) and as Home Assistant writes it.
 * One that Home Assistant already has is only given to the editor when what the editor would write back says the very
 * same: whatever it does not know (a template, a device trigger, a blueprint) is never dropped nor guessed, so that
 * automation is not edited here (docs/hm-ui-model.md, «Creating and editing them»). Pure TypeScript, no DOM.
 */
import { isObj, sameJson, type Json } from './json.js';

export type When =
  | { k: 'time'; at: string; days: number[] }
  | { k: 'sun'; ev: string; min: number; dir: 'before' | 'after' }
  | { k: 'state'; e: string; to: string; for: number }
  | { k: 'num'; e: string; op: 'above' | 'below'; v: number; for: number };
export interface Group {
  op: 'and' | 'or' | 'not';
  items: Cond[];
}
export type Cond =
  | { k: 'state'; e: string; is: string; for: number }
  | { k: 'num'; e: string; op: 'above' | 'below'; v: number }
  | { k: 'time'; after: string; before: string; days: number[] }
  | { k: 'sun'; is: 'day' | 'night' }
  | ({ k: 'group' } & Group);
export type Act =
  /** A remote's button, by the entity HomeManager makes for it. */
  | { k: 'key'; rid: string; key: string }
  /** `val`: what the action takes, in the interface's units; missing: Home Assistant is told nothing of it. */
  | { k: 'svc'; e: string; svc: string; val?: unknown }
  /** `to`: an action that notifies (a notifier entity with `sends`), or `hm`, an alert of HomeManager; `more`: the rest. */
  | { k: 'notify'; to: string; msg: string; sends?: true; more?: Json }
  | { k: 'wait'; min: number }
  | { k: 'if'; cond: Group; then: Act[]; else: Act[] };
export interface Draft {
  name: string;
  when: When[];
  only: Group;
  acts: Act[];
}
/** What this home has, to read an automation that was not written here. */
export interface Known {
  /** The remote of a button entity; '' when it is no remote's. */
  remoteOf(entity: string): string;
  /** Whether the editor has that action for that entity. */
  acts(entity: string, service: string): boolean;
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** The field each action's value goes in; the volume is a share of one. */
const FIELD: Record<string, string> = {
  'light.turn_on': 'brightness_pct',
  'fan.set_percentage': 'percentage',
  'climate.set_hvac_mode': 'hvac_mode',
  'climate.set_temperature': 'temperature',
  'cover.set_cover_position': 'position',
  'media_player.volume_set': 'volume_level',
};
const ALERT = 'homemanager.raise_alert';
const SEND = 'notify.send_message';
/** A notification of Home Assistant's own list. */
const NOTE = 'persistent_notification.create';

// —— From the editor to Home Assistant ————————————————————————————————————————————————————

const two = (n: number) => String(n).padStart(2, '0');
const lasting = (minutes: number) => (minutes ? { for: { minutes } } : {});
const clock = (at: string) => at && at + ':00';
const weekday = (days: number[]) => days.map(d => DAYS[d]);
const timed = (w: When) => w.k === 'time' && w.days.length < 7;
const timerId = (i: number) => `hora_${i + 1}`;

const triggerOf = (w: When, i: number, all: When[]): Json => {
  if (w.k === 'time')
    return { trigger: 'time', at: clock(w.at), ...(timed(w) && all.length > 1 && { id: timerId(i) }) };
  if (w.k === 'sun') {
    const offset = `${w.dir === 'before' ? '-' : ''}${two(Math.floor(w.min / 60))}:${two(w.min % 60)}:00`;
    return { trigger: 'sun', event: w.ev, ...(w.min && { offset }) };
  }
  if (w.k === 'state') return { trigger: 'state', entity_id: w.e, to: w.to, ...lasting(w.for) };
  return { trigger: 'numeric_state', entity_id: w.e, [w.op]: w.v, ...lasting(w.for) };
};
const groupOf = (g: Group): Json => ({ condition: g.op, conditions: g.items.map(conditionOf) });
const conditionOf = (c: Cond): Json => {
  if (c.k === 'group') return groupOf(c);
  if (c.k === 'state') return { condition: 'state', entity_id: c.e, state: c.is, ...lasting(c.for) };
  if (c.k === 'num') return { condition: 'numeric_state', entity_id: c.e, [c.op]: c.v };
  if (c.k === 'time') {
    const days = c.days.length < 7 && { weekday: weekday(c.days) };
    return { condition: 'time', after: clock(c.after), before: clock(c.before), ...days };
  }
  return { condition: 'state', entity_id: 'sun.sun', state: c.is === 'day' ? 'above_horizon' : 'below_horizon' };
};
const actionOf = (a: Act): Json => {
  if (a.k === 'key') return { action: 'button.press', target: { entity_id: a.key } };
  if (a.k === 'svc') {
    const action = `${a.e.split('.')[0]}.${a.svc}`;
    const field = FIELD[action];
    const value = field === 'volume_level' ? Number(a.val) / 100 : a.val;
    return {
      action,
      target: { entity_id: a.e },
      ...(field && a.val !== undefined && { data: { [field]: value } }),
    };
  }
  if (a.k === 'notify') {
    if (a.to === 'hm') return { action: ALERT, data: { name: a.msg, ...a.more } };
    const data = { message: a.msg, ...a.more };
    return a.sends ? { action: SEND, target: { entity_id: a.to }, data } : { action: a.to, data };
  }
  if (a.k === 'wait') return { delay: { minutes: a.min } };
  const otherwise = a.else.length > 0 && { else: a.else.map(actionOf) };
  return { if: [groupOf(a.cond)], then: a.then.map(actionOf), ...otherwise };
};

/** What the automation does, as Home Assistant writes it. The days of an hour hold back that hour alone. */
export function toHa(draft: Draft): { triggers: Json[]; conditions: Json[]; actions: Json[] } {
  const { when, only, acts } = draft;
  const days = when.flatMap((w, i): Json[] => {
    if (w.k !== 'time' || !timed(w)) return [];
    const on = { condition: 'time', weekday: weekday(w.days) };
    if (when.length === 1) return [on];
    const other = { condition: 'not', conditions: [{ condition: 'trigger', id: timerId(i) }] };
    return [{ condition: 'or', conditions: [other, on] }];
  });
  const rest = !only.items.length ? [] : only.op === 'and' ? only.items.map(conditionOf) : [groupOf(only)];
  return { triggers: when.map(triggerOf), conditions: [...days, ...rest], actions: acts.map(actionOf) };
}

// —— The same thing written in its other ways ————————————————————————————————————————————————

const list = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const one = (v: unknown): unknown => (Array.isArray(v) && v.length === 1 ? v[0] : v);
const number = (v: unknown): unknown => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v);
const UNITS: Record<string, number> = { days: 86400, hours: 3600, minutes: 60, seconds: 1, milliseconds: 0.001 };

/** The seconds of a time as Home Assistant takes it; null for anything else. */
const secondsOf = (v: unknown): number | null => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    const [, sign, h, m, s = '0'] = /^([+-]?)(\d+):(\d\d)(?::(\d\d))?$/.exec(v) ?? [];
    return h === undefined ? null : (sign === '-' ? -1 : 1) * (Number(h) * 3600 + Number(m) * 60 + Number(s));
  }
  if (!isObj(v) || !Object.keys(v).every(k => Object.hasOwn(UNITS, k) && typeof v[k] === 'number')) return null;
  return Object.keys(v).reduce((sum, k) => sum + (v[k] as number) * UNITS[k], 0);
};
/** In minutes when it is a whole number of them, else as it was. */
const minutes = (v: unknown): unknown => {
  const s = secondsOf(v);
  return s !== null && s >= 0 && s % 60 === 0 ? { minutes: s / 60 } : v;
};
const hour = (v: unknown): unknown => (typeof v === 'string' && /^\d\d:\d\d$/.test(v) ? `${v}:00` : v);

/** `v` with some of its fields written another way; one that comes out undefined leaves. */
const rewrite = (v: Json, fields: Record<string, (x: unknown) => unknown>): Json => {
  const out: Json = {};
  for (const [k, x] of Object.entries(v)) {
    const y = Object.hasOwn(fields, k) ? fields[k](x) : x;
    if (y !== undefined) out[k] = y;
  }
  return out;
};
const lapse = (v: unknown) => (secondsOf(v) === 0 ? undefined : minutes(v));
const shared = {
  entity_id: one,
  for: lapse,
  above: number,
  below: number,
  /** It is what a missing one means. */
  enabled: (v: unknown) => (v === true ? undefined : v),
};
const plainTrigger = (t: unknown): unknown => {
  if (!isObj(t)) return t;
  const { platform, ...rest } = t;
  return rewrite(platform === undefined ? rest : { trigger: platform, ...rest }, {
    ...shared,
    to: one,
    at: v => hour(one(v)),
    offset: v => {
      const s = secondsOf(v);
      if (s === null || s % 60 !== 0) return v;
      const m = Math.abs(s) / 60;
      return s ? `${s < 0 ? '-' : ''}${two(Math.floor(m / 60))}:${two(m % 60)}:00` : undefined;
    },
  });
};
const plainCondition = (c: unknown): unknown => {
  if (!isObj(c)) return c;
  const short = ['and', 'or', 'not'].find(op => c.condition === undefined && Object.hasOwn(c, op));
  if (short) {
    const { [short]: conditions, ...rest } = c;
    return plainCondition({ condition: short, conditions, ...rest });
  }
  return rewrite(c, {
    ...shared,
    state: one,
    id: one,
    after: hour,
    before: hour,
    weekday: v => list(v).sort((a, b) => DAYS.indexOf(a as string) - DAYS.indexOf(b as string)),
    conditions: v => list(v).map(plainCondition),
  });
};
const isGroup = (c: unknown): boolean => isObj(c) && ['and', 'or', 'not'].includes(c.condition as string);
const plainAction = (a: unknown): unknown => {
  if (!isObj(a)) return a;
  const { service, ...rest } = a;
  const empty = (v: unknown) => (isObj(v) && !Object.keys(v).length ? undefined : v);
  return rewrite(service === undefined ? rest : { action: service, ...rest }, {
    enabled: shared.enabled,
    target: v => (isObj(v) ? rewrite(v, { entity_id: one }) : v),
    data: empty,
    metadata: empty,
    delay: minutes,
    if: v => {
      const all = list(v).map(plainCondition);
      return all.length === 1 && isGroup(all[0]) ? all : [{ condition: 'and', conditions: all }];
    },
    then: v => list(v).map(plainAction),
    else: v => (list(v).length ? list(v).map(plainAction) : undefined),
  });
};
interface Plain {
  triggers: unknown[];
  conditions: unknown[];
  actions: unknown[];
}
const plain = (config: Json): Plain => {
  const triggers = list(config.triggers ?? config.trigger).map(plainTrigger);
  // the first editor of HomeManager names the hour also when it is the only one, and nothing asks for that name
  if (triggers.length === 1 && isObj(triggers[0]) && triggers[0].id === timerId(0)) delete triggers[0].id;
  return {
    triggers,
    conditions: list(config.conditions ?? config.condition).map(plainCondition),
    actions: list(config.actions ?? config.action).map(plainAction),
  };
};

// —— From Home Assistant to the editor ————————————————————————————————————————————————————
// Each of these may read too much into what it is given: `draftOf` compares what comes out with what went in.

/** What the editor has nothing for. */
class Unknown extends Error {}
const no = (): never => {
  throw new Unknown();
};
const text = (v: unknown): string => (typeof v === 'string' ? v : no());
const amount = (v: unknown): number => (typeof v === 'number' ? v : no());
const lasts = (v: unknown): number => (v === undefined ? 0 : isObj(v) ? amount(v.minutes) : no());
const shortHour = (v: unknown): string => /^(\d\d:\d\d):00$/.exec(text(v))?.[1] ?? no();
const daysOf = (v: unknown): number[] =>
  list(v).map(d => (DAYS.includes(d as string) ? DAYS.indexOf(d as string) : no()));
const limit = (v: Json): { op: 'above' | 'below'; v: number } =>
  v.above !== undefined ? { op: 'above', v: amount(v.above) } : { op: 'below', v: amount(v.below) };
/** The condition that only says some days. */
const onDays = (c: unknown): number[] | null =>
  isObj(c) && c.condition === 'time' && c.weekday !== undefined && Object.keys(c).length === 2
    ? daysOf(c.weekday)
    : null;

const whenOf = (t: unknown): When => {
  if (!isObj(t)) return no();
  if (t.trigger === 'time') return { k: 'time', at: shortHour(t.at), days: [0, 1, 2, 3, 4, 5, 6] };
  if (t.trigger === 'sun') {
    const s = t.offset === undefined ? 0 : (secondsOf(t.offset) ?? no());
    return { k: 'sun', ev: text(t.event), min: Math.abs(s) / 60, dir: s > 0 ? 'after' : 'before' };
  }
  if (t.trigger === 'state') return { k: 'state', e: text(t.entity_id), to: text(t.to), for: lasts(t.for) };
  if (t.trigger === 'numeric_state') return { k: 'num', e: text(t.entity_id), ...limit(t), for: lasts(t.for) };
  return no();
};
const groupFrom = (c: Json): Group => ({ op: c.condition as Group['op'], items: list(c.conditions).map(condFrom) });
const condFrom = (c: unknown): Cond => {
  if (!isObj(c)) return no();
  if (isGroup(c)) return { k: 'group', ...groupFrom(c) };
  if (c.condition === 'time') {
    const days = c.weekday === undefined ? [0, 1, 2, 3, 4, 5, 6] : daysOf(c.weekday);
    return { k: 'time', after: shortHour(c.after), before: shortHour(c.before), days };
  }
  if (c.condition === 'numeric_state') return { k: 'num', e: text(c.entity_id), ...limit(c) };
  if (c.condition !== 'state') return no();
  if (c.entity_id === 'sun.sun' && c.for === undefined)
    return { k: 'sun', is: c.state === 'above_horizon' ? 'day' : 'night' };
  return { k: 'state', e: text(c.entity_id), is: text(c.state), for: lasts(c.for) };
};
const actFrom = (a: unknown, known: Known): Act => {
  if (!isObj(a)) return no();
  if (a.delay !== undefined) return { k: 'wait', min: lasts(a.delay) };
  if (a.if !== undefined) {
    const [then, otherwise] = [a.then, a.else].map(l => list(l).map(x => actFrom(x, known)));
    return { k: 'if', cond: groupFrom(list(a.if)[0] as Json), then, else: otherwise };
  }
  const action = text(a.action);
  const data = isObj(a.data) ? a.data : {};
  const [domain, service] = action.split('.');
  if (domain === 'notify' || action === NOTE || action === ALERT) {
    const { [action === ALERT ? 'name' : 'message']: said, ...rest } = data;
    const more = Object.keys(rest).length > 0 && { more: rest };
    if (action === SEND)
      return {
        k: 'notify',
        to: isObj(a.target) ? text(a.target.entity_id) : no(),
        msg: text(said),
        sends: true,
        ...more,
      };
    return { k: 'notify', to: action === ALERT ? 'hm' : action, msg: text(said), ...more };
  }
  const entity = isObj(a.target) ? text(a.target.entity_id) : no();
  if (action === 'button.press') return { k: 'key', rid: known.remoteOf(entity) || no(), key: entity };
  if (entity.split('.')[0] !== domain || !known.acts(entity, service)) return no();
  const field = FIELD[action];
  const value = field && data[field];
  if (value === undefined || !field) return { k: 'svc', e: entity, svc: service };
  const val = field === 'volume_level' ? Math.round(amount(value) * 100) : value;
  return { k: 'svc', e: entity, svc: service, val };
};

const nameOf = (config: Json): string => (typeof config.alias === 'string' ? config.alias : '');

/** An automation for the editor, or null when it does something the editor cannot write. */
export function draftOf(config: Json, known: Known): Draft | null {
  if (config.use_blueprint !== undefined) return null;
  const whole = plain(config);
  try {
    const conditions = [...whole.conditions];
    const when = whole.triggers.map((t, i): When => {
      const w = whenOf(t);
      if (w.k !== 'time') return w;
      const alone = whole.triggers.length === 1;
      if (!alone && !(isObj(t) && t.id === timerId(i))) return w;
      const next = conditions[0];
      const days = onDays(alone ? next : isObj(next) ? list(next.conditions)[1] : null);
      if (!days) return w;
      conditions.shift();
      return { ...w, days };
    });
    const [only] = conditions;
    const draft: Draft = {
      name: nameOf(config),
      when,
      only:
        conditions.length === 1 && isGroup(only)
          ? groupFrom(only as Json)
          : { op: 'and', items: conditions.map(condFrom) },
      acts: whole.actions.map(a => actFrom(a, known)),
    };
    return sameJson(plain(toHa(draft)), whole) ? draft : null;
  } catch (error) {
    if (error instanceof Unknown) return null;
    throw error;
  }
}

const PIECES = ['id', 'alias', 'trigger', 'triggers', 'condition', 'conditions', 'action', 'actions', 'variables'];

/**
 * The configuration of a draft, over the one it comes from: what the editor does not show of it (its description, its
 * mode, its variables) stays. The model that HomeManager's first editor kept in the variables leaves, since it would no
 * longer be what the automation does. When it says what is stored, it is what is stored: that is no change to save.
 */
export function configOf(draft: Draft, from: Json, saved: Json | null): Json {
  const rest = Object.fromEntries(Object.entries(from).filter(([k]) => !PIECES.includes(k)));
  const { homemanager: _model, ...variables } = isObj(from.variables) ? from.variables : ({} as Json);
  const next: Json = {
    id: from.id,
    alias: draft.name,
    ...rest,
    ...(Object.keys(variables).length > 0 && { variables }),
    ...toHa(draft),
  };
  if (!saved || nameOf(saved) !== draft.name || !sameJson(plain(saved), plain(next))) return next;
  return saved;
}
