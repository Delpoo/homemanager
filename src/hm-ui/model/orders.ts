/**
 * Orders: what a person asks of a symbol, sent once, and what became of it (docs/hm-ui-model.md, «Orders»). Four things
 * are never taken for one another: the order on its way, the server's answer (it was received), Home Assistant reporting
 * what was asked (it is confirmed) and the time to report it running out. Nothing is ever sent again by itself. Pure
 * TypeScript, no DOM.
 */
import { errorOf, pressMessage } from '../adapter/index.js';
import { entityDevice, type Device, type LiveValues } from './live.js';
import type { HaState, HmModel } from './model.js';
import { KEY_SERVICES, TOGGLE_FUNCTIONS, TYPE_KEYS, resolveKey, usableButtons, type ControlButton } from './schema.js';
import type { Send } from './session.js';

/** What is asked. */
export interface Wish {
  /** A button's function (`BUTTON_FUNCTIONS`). */
  fn: string;
  /**
   * Where to take it: on or off, an option (`cool`, `open`), a level. Missing: an action, a toggle whose state nobody
   * knows, or only steps.
   */
  to?: boolean | number | string;
  /** Steps up (above 0) or down, when the level is reached by steps, and how long the piece's own step is. */
  by?: number;
  step?: number;
  /** The step comes from a finger held down: while one waits its turn, no other does. */
  held?: boolean;
  /** Other names of the option `to`, as an entity may list it. */
  also?: readonly string[];
  /** A light's scene: its brightness (%) and warmth (K). */
  bri?: number;
  ct?: number;
  /** The levels a speed has, when `to` is one of them. */
  of?: number;
  /** The buttons of a control that the piece touched sends with, best first, and how many times. */
  press?: { control: string; buttons: readonly string[]; times?: number };
  /** The piece is Home Assistant's: this entity, never a button. */
  entity?: string;
  /** For `service`: an action of the entity's own domain, and its values, as a panel's shortcut has them. */
  service?: string;
  data?: Readonly<Record<string, unknown>>;
}

/** A key of the symbol's type (TYPE_KEYS), as a panel's buttons and shortcuts name it. */
export interface KeyWish {
  key: string;
}

export type OrderPhase =
  /** On its way: the server has not answered. */
  | 'sending'
  /** The server or Home Assistant took it. That it was done is not known (`waiting`: it may still be). */
  | 'received'
  /** Home Assistant reports what was asked. */
  | 'confirmed'
  /** It was received, and nothing reported it in time. */
  | 'expired'
  /** It was refused, or its answer never came (`code`). */
  | 'failed';

export interface Order {
  /** The symbol, or the entity that a panel names by itself. */
  symbol: string;
  phase: OrderPhase;
  /** Received, and something that reports this may still confirm it. Never for what only sends. */
  waiting: boolean;
  /** Received, and Home Assistant reported what was asked before it was sent: nothing new will say it. */
  already: boolean;
  /** What confirms it: an entity's state or a power reading; null, nothing can. */
  by: 'state' | 'power' | null;
  /** What went wrong, for `failed`: the server's code, or one of UNSURE_CODES. */
  code: string;
  /** The function asked for, and the level an entity was asked for; a remote's step is as long as its device says. */
  fn: string;
  goal: number | null;
  /** What was asked, in the interface's words, and the piece that asked it; both as they were given. */
  what: string;
  from: string;
}

/** The order may have been done all the same: its answer was lost. */
export const UNSURE_CODES: readonly string[] = ['connection_lost', 'no_answer', 'invalid_answer', 'timeout'];

/**
 * Why nothing was sent, now nor later: there is no button nor action for it, what it is at is not known, another order
 * is on its way, or there is no connection.
 */
export type Refusal = 'no_way' | 'unknown_value' | 'busy' | 'offline';

/** How long an answer, and then a report of what was asked, may take. */
export const ANSWER_MS = 30_000;
export const CONFIRM_MS = 30_000;
/** A cover takes its time to arrive. */
const TRAVEL_MS = 90_000;
/** How long an order that ended is still told. */
export const KEEP_MS = 10_000;
/** The most presses one gesture makes. */
const MAX_PRESSES = 40;

type Message = Parameters<Send>[0];
type Live = LiveValues;
type Met = (live: Live) => boolean;

interface Plan {
  messages: Message[];
  /** Whether what Home Assistant says is what was asked; null: nothing reports it. */
  met: Met | null;
  by: Order['by'];
  /** The level asked for: the next step starts from it. */
  goal: number | null;
  /** Each message is a step more, so that one after another adds up; else the last one says it all. */
  steps: boolean;
  wait: number;
}

const domain = (entity: string) => entity.split('.', 1)[0];

/** The same function by its several names, and what its value is called among the live ones. */
const SAME_FN = new Map([
  ['acTemp', 'temp'],
  ['acStep', 'temp'],
  ['fanSpeed6', 'speed'],
  ['fanSpeed5', 'speed'],
  ['purMode', 'fanMode'],
]);
const LEVELS = new Map<string, keyof Live>([
  ['temp', 'set'],
  ['bright', 'bri'],
  ['ct', 'ct'],
  ['volume', 'vol'],
  ['speed', 'speed'],
  ['position', 'pos'],
  ['tilt', 'tilt'],
]);
/** How far from the level asked is still that level: entities round it, and covers stop near it. */
const NEAR = new Map([
  ['temp', 0.05],
  ['ct', 60],
  ['position', 2],
  ['tilt', 2],
]);
/** Other functions whose button does the same (TYPE_KEYS). */
const ALSO = new Map([
  ['temp.up', ['acTemp.up', 'acStep.up']],
  ['temp.down', ['acTemp.down', 'acStep.down']],
  ['acMode.cool', ['oneMode']],
  ['coverPad.open', ['position.up']],
  ['coverPad.close', ['position.down']],
  ['swing', ['vane.swing']],
  ['fanMode.auto', ['purMode.auto']],
  ['fanMode.night', ['purMode.sleep']],
  ['fanMode.sleep', ['purMode.sleep', 'fanMode.night']],
  ['fanMode.manual', ['purMode.manual']],
  ['fanMode.favorite', ['purMode.manual']],
]);
/** The words an entity may use for an option. */
const WORDS = new Map([
  ['mid', ['medium', 'middle']],
  ['quiet', ['silent']],
  ['std', ['standard', 'normal', 'balanced']],
  ['night', ['sleep', 'silent']],
  ['sleep', ['night', 'silent']],
  ['manual', ['favorite']],
  ['favorite', ['manual']],
]);
const PADS = new Map([
  ['open', 'open_cover'],
  ['stop', 'stop_cover'],
  ['close', 'close_cover'],
]);
const MEDIA = new Map([
  ['prev', 'media_previous_track'],
  ['play_pause', 'media_play_pause'],
  ['next', 'media_next_track'],
]);

/** The functions whose button serves a wish, best first: with its state known, the one that says it outright. */
function names({ fn, to, by }: Wish): string[] {
  const own = SAME_FN.get(fn) ?? fn;
  const andAlso = (name: string) => [name, ...(ALSO.get(name) ?? [])];
  if (typeof to === 'boolean') {
    const [yes, no] = own === 'clean' ? ['start', 'pause'] : ['on', 'off'];
    return [`${own}.${to ? yes : no}`, ...andAlso(own)];
  }
  if (typeof to === 'string') return andAlso(`${own}.${to}`);
  if (to !== undefined) return [own, ...(own === 'speed' ? ['fanSpeed6', 'fanSpeed5'] : [])].map(n => `${n}.${to}`);
  if (by) return andAlso(`${own}.${by > 0 ? 'up' : 'down'}`);
  return own === 'clean' ? [own] : [...andAlso(own), `${own}.on`];
}

export interface Around {
  live: Live;
  states: Readonly<Record<string, HaState>>;
  buttonsOf(control: string): readonly ControlButton[] | undefined;
  /** The level another step starts from while the last one asked for is not reported yet. */
  from?: number | null;
}

/** What a function that turns something on and off finds it at. */
const FLIPS = new Map<string, (live: Live) => boolean | null>([
  ['power', L => L.on ?? L.assumed?.on ?? null],
  ['lightOn', L => L.light],
  ['clean', L => L.cleaning],
  ['mute', L => L.mute],
  ['swing', L => L.swing],
]);
/** The parts of a function that say on or off outright. */
const SAID = new Map([
  ['on', true],
  ['off', false],
  ['start', true],
  ['pause', false],
]);

/**
 * What a key asks for, sent with the button or the action that the interface offers it for (resolveKey): what its
 * first function means. Null: the symbol has no such key.
 */
export function keyWish(symbol: Device, key: string, { live, buttonsOf }: Around): Wish | null {
  const way = resolveKey(symbol, key, buttonsOf);
  if (!way) return null;
  const serves = TYPE_KEYS[symbol.type][key];
  const own = 'control' in way ? usableButtons(symbol, buttonsOf(way.control) ?? []) : [];
  const has = (fn: string) => own.some(b => b.fn === fn);
  const button = 'control' in way ? serves.find(f => own.some(b => b.id === way.button && b.fn === f))! : '';
  const route = 'control' in way ? { press: { control: way.control, buttons: [way.button] } } : { entity: way.entity };
  const [fn, part = ''] = serves[0].split('.', 2);
  if (part === 'up' || part === 'down') return { fn, by: part === 'up' ? 1 : -1, ...route };
  if (SAID.has(part)) return { fn, to: SAID.get(part), ...route };
  if (fn === 'speed') {
    // a remote has as many levels as its last one
    const levels = own.flatMap(b => (b.fn.startsWith('speed.') ? [Number(b.fn.slice(6))] : []));
    const of = { fanSpeed6: 6, fanSpeed5: 5 }[button.split('.')[0]] ?? Math.max(...levels.filter(Number.isFinite), 1);
    return { fn, to: Number(part), of, ...route };
  }
  if (part) return { fn, to: part, ...route };
  const at = FLIPS.get(fn)?.(live);
  if (at === undefined) return { fn, ...route };
  // Home Assistant's own action starts a robot whatever it is doing
  if (!button && fn === 'clean') return { fn, to: true, ...route };
  const both = !button || TOGGLE_FUNCTIONS.includes(button) || has(`${fn}.off`);
  if (at !== null && both) return { fn, to: !at, ...(button ? {} : route) };
  return { fn, ...(!button || TOGGLE_FUNCTIONS.includes(button) ? {} : { to: true }), ...route };
}

/**
 * How a wish is sent: a button of the symbol's controls, else an action of its entities (docs/app-schema.md, «Keys»),
 * and what would confirm it. Or why it cannot be.
 */
export function planOrder(symbol: Device, asked: Wish, around: Around): Plan | Refusal {
  const { live, states, buttonsOf } = around;
  const wish = wholeWish(symbol, asked, live);
  if (typeof wish === 'string') return wish;
  const fn = SAME_FN.get(wish.fn) ?? wish.fn;
  const { to, by } = wish;

  const has = (entity: string) => (Object.hasOwn(states, entity) ? states[entity] : undefined);
  const of = (...domains: string[]) =>
    wish.entity
      ? domains.includes(domain(wish.entity))
        ? wish.entity
        : ''
      : (symbol.entities.find(e => domains.includes(domain(e))) ?? '');
  const list = (entity: string, attribute: string): string[] => {
    const v = has(entity)?.attributes?.[attribute];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  };
  const number = (entity: string, attribute: string): number | null => {
    const v = has(entity)?.attributes?.[attribute];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  /** What an entity calls one of these options; '' when it lists none. */
  const pick = (entity: string, attribute: string, ...options: string[]): string => {
    const known = list(entity, attribute);
    for (const o of options.flatMap(w => [w, ...(WORDS.get(w) ?? [])])) {
      const hit = known.find(k => k.toLowerCase() === o.toLowerCase());
      if (hit !== undefined) return hit;
    }
    return '';
  };

  const field = LEVELS.get(fn);
  const now = field ? (live[field] as number | null) : null;
  const from = around.from ?? now;
  const climate = of('climate');
  const step =
    fn === 'temp'
      ? (number(climate, 'target_temp_step') ?? wish.step ?? (live.tempUnit === '°F' ? 1 : 0.5))
      : fn === 'bright'
        ? (wish.step ?? 5)
        : fn === 'ct'
          ? (wish.step ?? 250)
          : fn === 'position' || fn === 'tilt'
            ? (wish.step ?? 10)
            : 1;
  const within = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, Math.round(v * 100) / 100));
  const range: [number, number] =
    fn === 'temp'
      ? [number(climate, 'min_temp') ?? 7, number(climate, 'max_temp') ?? 35]
      : fn === 'ct'
        ? [number(of('light'), 'min_color_temp_kelvin') ?? 1500, number(of('light'), 'max_color_temp_kelvin') ?? 9000]
        : [0, 100];
  /** The level to ask an entity for, when it takes one. */
  const level = typeof to === 'number' ? to : by && from !== null ? from + by * step : null;

  /** Who reports it, and whether it says so because it knows it. */
  const source = symbol.stateSource;
  const reporter = new Map<string, string>([
    [
      'power',
      source.readingType === 'reported' ? source.entity : source.readingType === 'measured' ? source.sensor : '',
    ],
    ['service', source.entity],
    ...['temp', 'acMode', 'acFan', 'swing', 'eco', 'sleep', 'turbo'].map((f): [string, string] => [f, of('climate')]),
    ...['bright', 'ct', 'scene', 'lightOn'].map((f): [string, string] => [f, of('light')]),
    ...['coverPad', 'position', 'tilt'].map((f): [string, string] => [f, of('cover')]),
    ...['volume', 'mute', 'source'].map((f): [string, string] => [f, of('media_player')]),
    ...['clean', 'dock', 'suction'].map((f): [string, string] => [f, of('vacuum')]),
    ...['speed', 'oscillate', 'fanMode'].map((f): [string, string] => [f, of('fan')]),
  ]).get(fn);
  const told = reporter ? has(reporter) : undefined;
  // the live values are of the symbol's first entity of each kind: another one's order is not theirs to confirm
  const theirs = !wish.entity || symbol.entities.find(e => domain(e) === domain(wish.entity!)) === wish.entity;
  const knows = !!told && theirs && told.attributes?.assumed_state !== true;

  const plan = (messages: Message[], met: Met | null, goal: number | null = null, steps = false): Plan => ({
    messages,
    met: knows ? met : null,
    by: !knows || !met ? null : fn === 'power' && source.readingType === 'measured' ? 'power' : 'state',
    goal,
    steps,
    wait: ['coverPad', 'position', 'tilt'].includes(fn) ? TRAVEL_MS : CONFIRM_MS,
  });
  const near = (key: keyof Live, v: number, slack: number): Met => {
    return L => L[key] !== null && Math.abs((L[key] as number) - v) <= slack;
  };
  const is = (key: keyof Live, v: unknown): Met => {
    const want = typeof v === 'string' ? v.toLowerCase() : v;
    return L => (typeof L[key] === 'string' ? (L[key] as string).toLowerCase() : L[key]) === want;
  };
  const words = [String(to), ...(wish.also ?? [])].flatMap(w => [w, ...(WORDS.get(w) ?? [])]).map(w => w.toLowerCase());
  const oneOf = (key: keyof Live): Met => {
    return L => typeof L[key] === 'string' && words.includes((L[key] as string).toLowerCase());
  };
  const state =
    (...words: string[]): Met =>
    L =>
      L.state !== null && words.includes(L.state);

  /** What says that it was done, whichever way it was sent. `exact`: an entity was given the level itself. */
  const met = (exact: number | null): Met | null => {
    if (fn === 'speed' && typeof to === 'number') {
      // one of so many levels, which the entity takes up to its own next one
      const share = (100 * to) / (wish.of || 100);
      const own = number(of('fan'), 'percentage_step') || share;
      const [asked, taken] = [share, Math.min(100, Math.ceil(share / own - 0.02) * own)].map(v => near('speed', v, 1));
      return L => asked(L) || taken(L);
    }
    const aim = exact ?? (typeof to === 'number' ? to : null);
    if (field && aim !== null)
      return aim === 0 && fn === 'bright' ? is('on', false) : near(field, aim, NEAR.get(fn) ?? 1);
    // steps of a remote: how long each one is is the device's own business, so it must have gone at least this far
    if (field && by && from !== null) {
      const least = from + by * (fn === 'temp' ? step : 1);
      return L => L[field] !== null && (by > 0 ? (L[field] as number) >= least : (L[field] as number) <= least);
    }
    if (field) return null;
    switch (fn) {
      case 'power':
        return to === undefined ? null : is('on', to);
      case 'service': {
        // a scene or a button is neither on nor off, and on says nothing of the values it was turned on with
        const plain = live.on !== null && !Object.keys(wish.data ?? {}).length;
        const turned = { turn_on: true, turn_off: false }[wish.service ?? ''];
        return plain && turned !== undefined ? is('on', turned) : null;
      }
      case 'lightOn':
        return to === undefined ? null : is('light', to);
      case 'clean':
        return to === undefined ? null : is('cleaning', to);
      case 'swing':
      case 'mute':
      case 'oscillate':
        return to === undefined ? null : is(fn, to);
      case 'acMode':
        return is('mode', to);
      case 'acFan':
        return oneOf('fan');
      case 'suction':
      case 'source':
        return oneOf(fn);
      case 'fanMode':
        return oneOf('preset');
      case 'dock':
        return state('returning', 'docked');
      case 'coverPad':
        return to === 'stop'
          ? L => L.state !== null && !['opening', 'closing'].includes(L.state)
          : to === 'open'
            ? L => L.state === 'opening' || (L.pos === null ? L.state === 'open' : L.pos >= 98)
            : state('closing', 'closed');
      default:
        return null;
    }
  };
  const goalOf = () => (level === null || fn === 'speed' ? null : within(level, range));

  // —— a button ——
  const press = (control: string, button: string, times = 1): Message[] => {
    const { type, ...rest } = pressMessage(control, button);
    return Array.from({ length: Math.min(MAX_PRESSES, Math.max(1, times)) }, () => ({ type, ...rest }));
  };
  const usable = wish.entity
    ? []
    : symbol.controls.map(control => ({ control, buttons: usableButtons(symbol, buttonsOf(control) ?? []) }));
  const mine = usable.find(u => u.control === wish.press?.control);
  const touched = wish.press?.buttons.find(id => mine?.buttons.some(b => b.id === id));
  if (wish.press && touched) {
    const steps = Math.abs(Math.round(by ?? 0));
    // from an unknown level, how many steps lead to another is not known either
    if (typeof to === 'number' && steps && from === null) return 'unknown_value';
    const messages = press(wish.press.control, touched, wish.press.times ?? (steps || 1));
    return plan(messages, met(null), goalOf(), steps > 0);
  }
  for (const name of names(wish))
    for (const { control, buttons } of usable) {
      const button = buttons.find(b => b.fn === name);
      if (button) {
        const steps = to === undefined ? Math.abs(Math.round(by ?? 0)) : 0;
        return plan(press(control, button.id, steps), met(null), goalOf(), steps > 0);
      }
    }

  // —— an action of an entity ——
  const call = (entity: string, service: string, data: Record<string, unknown> = {}): Message[] => [
    { type: 'call_service', domain: domain(entity), service, service_data: data, target: { entity_id: entity } },
  ];
  /** One of an entity's own options, or no way. */
  const option = (
    entity: string,
    attr: string,
    service: string,
    key: string,
    field: keyof Live,
    ...words: string[]
  ) => {
    const value = entity ? pick(entity, attr, ...words) : '';
    return value ? plan(call(entity, service, { [key]: value }), is(field, value)) : 'no_way';
  };
  const word = String(to);
  switch (fn) {
    case 'power':
    case 'lightOn': {
      const entity = fn === 'lightOn' ? of('light') : wish.entity || symbol.entities[0] || '';
      const own = (key: 'power' | 'off') =>
        Object.hasOwn(KEY_SERVICES[key], domain(entity)) ? KEY_SERVICES[key][domain(entity)] : '';
      const service = !own('power') ? '' : to === undefined ? own('power') : to ? 'turn_on' : own('off');
      return service ? plan(call(entity, service), met(null)) : 'no_way';
    }
    case 'service': {
      const entity = symbol.entities[0] ?? '';
      return entity && wish.service ? plan(call(entity, wish.service, { ...wish.data }), met(null)) : 'no_way';
    }
    case 'temp':
      if (!climate) return 'no_way';
      if (level === null) return 'unknown_value';
      return plan(call(climate, 'set_temperature', { temperature: goalOf() }), met(goalOf()), goalOf());
    case 'acMode': {
      const modes = list(climate, 'hvac_modes');
      const mode = word === 'fan' ? 'fan_only' : word === 'auto' && !modes.includes('auto') ? 'heat_cool' : word;
      return modes.includes(mode) ? plan(call(climate, 'set_hvac_mode', { hvac_mode: mode }), met(null)) : 'no_way';
    }
    case 'acFan':
      return option(climate, 'fan_modes', 'set_fan_mode', 'fan_mode', 'fan', word, ...(wish.also ?? []));
    case 'swing': {
      if (!climate) return 'no_way';
      if (to === undefined) return 'unknown_value';
      const modes = list(climate, 'swing_modes');
      const mode = to
        ? pick(climate, 'swing_modes', 'on', 'both', 'vertical') || (modes.find(m => m.toLowerCase() !== 'off') ?? '')
        : pick(climate, 'swing_modes', 'off');
      return mode ? plan(call(climate, 'set_swing_mode', { swing_mode: mode }), met(null)) : 'no_way';
    }
    case 'eco':
    case 'sleep':
    case 'turbo': {
      const mode = pick(climate, 'preset_modes', to === false ? 'none' : fn === 'turbo' ? 'boost' : fn);
      // `none` is a word nobody shows: the live values say null for it, as for no word at all
      const done: Met | null = to === false ? null : is('preset', mode);
      return mode ? plan(call(climate, 'set_preset_mode', { preset_mode: mode }), done) : 'no_way';
    }
    case 'fanMode':
      return option(of('fan'), 'preset_modes', 'set_preset_mode', 'preset_mode', 'preset', word, ...(wish.also ?? []));
    case 'suction':
      return option(
        of('vacuum'),
        'fan_speed_list',
        'set_fan_speed',
        'fan_speed',
        'suction',
        word,
        ...(wish.also ?? []),
      );
    case 'source':
      return option(of('media_player'), 'source_list', 'select_source', 'source', 'source', word, ...(wish.also ?? []));
    case 'bright':
    case 'ct': {
      const lamp = of('light');
      if (!lamp) return 'no_way';
      if (level === null) return 'unknown_value';
      const data = fn === 'bright' ? { brightness_pct: goalOf() } : { color_temp_kelvin: goalOf() };
      return plan(call(lamp, 'turn_on', data), met(goalOf()), goalOf());
    }
    case 'scene': {
      const lamp = of('light');
      const { bri, ct } = wish;
      if (!lamp || bri === undefined || ct === undefined) return 'no_way';
      const both: Met = L => near('bri', bri, 1)(L) && near('ct', ct, 60)(L);
      return plan(call(lamp, 'turn_on', { brightness_pct: bri, color_temp_kelvin: ct }), both);
    }
    case 'speed': {
      const fan = of('fan');
      if (!fan) return 'no_way';
      if (typeof to === 'number') {
        const share = Math.round((100 * to) / (wish.of || 100));
        return plan(call(fan, 'set_percentage', { percentage: within(share, [0, 100]) }), met(null));
      }
      return by ? plan(call(fan, by > 0 ? 'increase_speed' : 'decrease_speed'), met(null), null, true) : 'no_way';
    }
    case 'oscillate': {
      const fan = of('fan');
      if (!fan) return 'no_way';
      return to === undefined ? 'unknown_value' : plan(call(fan, 'oscillate', { oscillating: to }), met(null));
    }
    case 'volume': {
      const player = of('media_player');
      if (!player) return 'no_way';
      if (typeof to === 'number') return plan(call(player, 'volume_set', { volume_level: to / 100 }), met(to), to);
      return by ? plan(call(player, by > 0 ? 'volume_up' : 'volume_down'), met(null), goalOf(), true) : 'no_way';
    }
    case 'mute': {
      const player = of('media_player');
      if (!player) return 'no_way';
      return to === undefined ? 'unknown_value' : plan(call(player, 'volume_mute', { is_volume_muted: to }), met(null));
    }
    case 'media': {
      const player = of('media_player');
      return player && MEDIA.has(word) ? plan(call(player, MEDIA.get(word)!), null) : 'no_way';
    }
    case 'clean': {
      const robot = of('vacuum');
      if (!robot) return 'no_way';
      return to === undefined ? 'unknown_value' : plan(call(robot, to ? 'start' : 'pause'), met(null));
    }
    case 'dock':
    case 'spot':
    case 'locate': {
      const robot = of('vacuum');
      const service = { dock: 'return_to_base', spot: 'clean_spot', locate: 'locate' }[fn];
      return robot ? plan(call(robot, service), met(null)) : 'no_way';
    }
    case 'coverPad': {
      const cover = of('cover');
      return cover && PADS.has(word) ? plan(call(cover, PADS.get(word)!), met(null)) : 'no_way';
    }
    case 'position':
    case 'tilt': {
      const cover = of('cover');
      if (cover && level === null) return 'unknown_value';
      if (cover && level !== null) {
        const [service, key] =
          fn === 'tilt' ? ['set_cover_tilt_position', 'tilt_position'] : ['set_cover_position', 'position'];
        return plan(call(cover, service, { [key]: goalOf() }), met(goalOf()), goalOf());
      }
      // a remote's blind has no middle, but its two ends are its two buttons
      return fn === 'position' && (to === 0 || to === 100)
        ? planOrder(symbol, { fn: 'coverPad', to: to ? 'open' : 'close' }, around)
        : 'no_way';
    }
    default:
      return 'no_way';
  }
}

/** The on/off of a type that has none of its own: a robot cleans or goes to its base, a cover opens or closes. */
function wholeWish(symbol: Device, wish: Wish, live: Live): Wish | Refusal {
  if (wish.fn !== 'power' || !['robot', 'cover'].includes(symbol.type)) return wish;
  const on = typeof wish.to === 'boolean' ? !wish.to : symbol.type === 'robot' ? live.cleaning : live.on;
  if (on === null) return 'unknown_value';
  if (symbol.type === 'robot') return on ? { fn: 'dock' } : { fn: 'clean', to: true };
  return { fn: 'coverPad', to: on ? 'close' : 'open' };
}

export interface Orders {
  /**
   * Sends a wish once, to a symbol or to an entity by its id (`switch.x`). Null: it is on its way (`of` and `subscribe`
   * say what becomes of it). Else why nothing was sent. While an order of the symbol is on its way, the same one is not
   * sent again, and one for another function is `busy`.
   */
  send(symbol: string, wish: Wish | KeyWish, by?: { what?: string; from?: string }): Refusal | null;
  /** The symbol's last order, while it is told; null, none. */
  of(symbol: string): Order | null;
  /** Hears each change of an order. Null: one is no longer told. */
  subscribe(fn: (order: Order | null) => void): () => void;
  /** The world changed: whether something confirms an order. */
  check(): void;
  /** Stops waiting. What was sent was sent; nothing else will be. */
  close(): void;
}

export interface OrdersOptions {
  model: HmModel;
  send: Send;
  /** Whether there is a connection. Without one an order is refused: it is not kept for when it comes back. */
  online?: () => boolean;
  later?: (fn: () => void, ms: number) => () => void;
}

interface Running {
  order: Order;
  fn: string;
  plan: Plan;
  /** Home Assistant already reported what was asked when it was sent. */
  before: boolean;
  /** The message without an answer, and the ones that go after it. */
  last: string;
  rest: Message[];
  stop(): void;
}

const timer = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export function createOrders({ model, send, online = () => true, later = timer }: OrdersOptions): Orders {
  const running = new Map<string, Running>();
  const listeners = new Set<(order: Order | null) => void>();
  const say = (order: Order | null) => listeners.forEach(fn => fn(order && { ...order }));
  const isMet = (r: Running) => {
    const live = model.liveValues(r.order.symbol);
    return !!live && !!r.plan.met && r.plan.met(live);
  };

  const turn = (r: Running, phase: OrderPhase, change: Partial<Order> = {}) => {
    r.stop();
    Object.assign(r.order, { phase, waiting: false, ...change });
    r.stop = r.order.waiting
      ? later(() => turn(r, 'expired'), r.plan.wait)
      : later(() => {
          running.delete(r.order.symbol);
          say(null);
        }, KEEP_MS);
    say(r.order);
  };

  /** One message, one answer: its code when it went wrong. */
  const ask = (message: Message): Promise<string> =>
    new Promise(resolve => {
      const stop = later(() => resolve('no_answer'), ANSWER_MS);
      const end = (code: string) => {
        stop();
        resolve(code);
      };
      send(message).then(
        answer => {
          const sent = message.type === 'call_service' || (answer as { result?: unknown } | null)?.result === 'sent';
          end(sent ? '' : 'invalid_answer');
        },
        error => end(errorOf(error).code),
      );
    });

  const run = async (r: Running) => {
    for (let next = r.rest.shift(); next; next = r.rest.shift()) {
      r.last = JSON.stringify(next);
      const code = await ask(next);
      if (running.get(r.order.symbol) !== r) return;
      // what would have gone after it does not go
      if (code) return turn(r, 'failed', { code });
    }
    if (!r.plan.met) turn(r, 'received');
    else if (r.before) turn(r, 'received', { already: true });
    else if (isMet(r)) turn(r, 'confirmed');
    else turn(r, 'received', { waiting: true });
  };

  return {
    send: (id, asked, { what = '', from = '' } = {}) => {
      const live = model.liveValues(id);
      if (!live) return 'no_way';
      const symbol = model.symbol(id) ?? entityDevice(id);
      if (!online()) return 'offline';
      const { states, controls } = model.ha();
      const around = { live, states, buttonsOf: (control: string) => controls?.[control]?.buttons };
      const wish = 'key' in asked ? keyWish(symbol, asked.key, around) : asked;
      if (!wish) return 'no_way';
      const fn = SAME_FN.get(wish.fn) ?? wish.fn;
      const was = running.get(id);
      const sending = was?.order.phase === 'sending';
      if (sending && was.fn !== fn) return 'busy';
      const plan = planOrder(symbol, wish, {
        ...around,
        from: was && was.fn === fn && (sending || was.order.waiting) ? was.plan.goal : null,
      });
      if (typeof plan === 'string') return plan;
      const before = !!plan.met && plan.met(live);

      if (sending) {
        // the same order again is not sent twice; another level takes the place of the one that waits its turn
        const again = JSON.stringify(plan.messages[0]) === was.last;
        if (plan.steps) {
          if (wish.held && was.rest.length) return null;
          was.rest = [...was.rest, ...plan.messages].slice(0, MAX_PRESSES);
        } else was.rest = again ? [] : plan.messages;
        Object.assign(was, { plan, before: again && !plan.steps ? was.before : before });
        Object.assign(was.order, { what, from, by: plan.by, goal: plan.steps ? null : plan.goal });
        say(was.order);
        return null;
      }
      was?.stop();
      const order: Order = {
        symbol: id,
        phase: 'sending',
        waiting: false,
        already: false,
        by: plan.by,
        code: '',
        fn,
        goal: plan.steps ? null : plan.goal,
        what,
        from,
      };
      const r: Running = { order, fn, plan, before, last: '', rest: [...plan.messages], stop: () => {} };
      running.set(id, r);
      say(order);
      void run(r);
      return null;
    },
    of: id => {
      const r = running.get(id);
      return r ? { ...r.order } : null;
    },
    subscribe: fn => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    check: () => {
      for (const r of [...running.values()]) if (r.order.waiting && isMet(r)) turn(r, 'confirmed');
    },
    close: () => {
      for (const r of running.values()) r.stop();
      running.clear();
      listeners.clear();
    },
  };
}
