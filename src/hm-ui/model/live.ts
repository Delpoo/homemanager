/**
 * What Home Assistant's states say about a symbol now, for Uso (docs/hm-ui-model.md, «Live values»). Nothing here
 * is a default: a value nobody reports is null, and the interface shows «—» for it.
 */
import type { Assumed, HaState } from './model.js';
import type { HomeSymbol } from './schema.js';

export interface LiveValues {
  /** On or off (a door or a cover: open), as the symbol's state source says; null when it is not known. */
  on: boolean | null;
  /**
   * What the last thing sent leaves it at when nobody confirms it, and then `on` is null: the symbol only sends, or
   * its entity says itself that it assumes its state. Null when nothing was sent, and when `on` is known.
   */
  assumed: Assumed | null;
  /** The main entity's own word (`cool`, `docked`, `open`…), null when there is none. */
  state: string | null;
  /** An air's mode: `cool`, `heat`, `dry`, `fan` or `auto`; null when off or unknown. */
  mode: string | null;
  /** The temperature asked for. */
  set: number | null;
  temp: number | null;
  /** The unit of `temp`, `°C` when Home Assistant gives none. */
  tempUnit: string;
  humidity: number | null;
  /** The fan's speed word as Home Assistant says it (`auto`, `low`…). */
  fan: string | null;
  swing: boolean | null;
  preset: string | null;
  /** Brightness and warmth: % and K. */
  bri: number | null;
  ct: number | null;
  /** How open a cover is and how its slats are, %. */
  pos: number | null;
  tilt: number | null;
  /** Volume, %. */
  vol: number | null;
  mute: boolean | null;
  source: string | null;
  sources: string[];
  cleaning: boolean | null;
  battery: number | null;
  suction: string | null;
  /** A fan's speed, %, whether it turns its head, and the light of its own. */
  speed: number | null;
  oscillate: boolean | null;
  light: boolean | null;
  /** Fine particles, µg/m³. */
  pm: number | null;
  /** W. */
  power: number | null;
  moisture: number | null;
}

const NOTHING = new Set(['', 'unavailable', 'unknown', 'none']);
// Reading a state as on or off: the same words as custom_components/homemanager/state_source.py (`reported_state`).
const DOMAIN_OFF = new Map([
  ['climate', ['off']],
  ['water_heater', ['off']],
  ['media_player', ['off', 'standby']],
  ['cover', ['closed']],
]);
const DOMAIN_ON = new Map([
  ['vacuum', ['cleaning', 'returning']],
  ['lawn_mower', ['mowing', 'returning']],
]);
const OFF_WORDS =
  'off false no closed standby idle docked paused stopped locked disarmed not_home inactive clear'.split(' ');
const ON_WORDS =
  'on true yes open opening closing playing buffering cleaning returning mowing cooling heating drying fan running active unlocked detected home heat cool heat_cool auto dry fan_only'.split(
    ' ',
  );
const WATTS = new Map<unknown, number>([
  ['W', 1],
  ['kW', 1000],
  ['MW', 1_000_000],
  ['mW', 0.001],
]);
const AC_MODES = new Map([
  ['cool', 'cool'],
  ['heat', 'heat'],
  ['dry', 'dry'],
  ['fan_only', 'fan'],
  ['auto', 'auto'],
  ['heat_cool', 'auto'],
]);

const domain = (entity: string) => entity.split('.', 1)[0];
/** A word Home Assistant reports, trimmed; null for none, unavailable or unknown. */
const word = (v: unknown): string | null => {
  const t = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
  return NOTHING.has(t.toLowerCase()) ? null : t;
};
const number = (v: unknown): number | null => {
  const t = word(v);
  return t !== null && Number.isFinite(Number(t)) ? Number(t) : null;
};
const flag = (v: unknown): boolean | null => {
  if (typeof v === 'boolean') return v;
  const t = word(v)?.toLowerCase();
  return t === undefined ? null : ON_WORDS.includes(t) ? true : OFF_WORDS.includes(t) ? false : null;
};
const percent = (v: number | null, whole = 100) => (v === null ? null : Math.round((v / whole) * 100));

/** `true`, `false` or null for an entity's state (`main`) or one of its attributes, as the server reads it. */
export function reportedOn(entity: string, value: unknown, main: boolean): boolean | null {
  if (typeof value === 'boolean') return value;
  const text = word(value)?.toLowerCase();
  if (text === undefined) return null;
  const off = main && DOMAIN_OFF.get(domain(entity));
  if (off) return !off.includes(text);
  const on = main && DOMAIN_ON.get(domain(entity));
  if (on) return on.includes(text);
  const n = Number(text);
  if (Number.isFinite(n)) return n > 0;
  return flag(text);
}

/** A power sensor's reading in W, null when it gives no number. */
function watts(s: HaState | undefined): number | null {
  const v = number(s?.state);
  return v === null ? null : v * (WATTS.get(s!.attributes?.unit_of_measurement) ?? 1);
}

/** What is read of a symbol, and what is asked of it. */
export type Device = Pick<HomeSymbol, 'type' | 'entities' | 'controls' | 'readings' | 'stateSource'>;

/** An entity by itself, as a panel's switch or scene names it: a device of that entity alone. */
export const entityDevice = (entity: string): Device => ({
  type: 'custom',
  entities: [entity],
  controls: [],
  readings: [],
  stateSource: { entity, attribute: '', readingType: 'reported', sensor: '', threshold: 0 },
});

/** `sent`: what HomeManager's server assumes of the symbol, when it only sends. */
export function liveValues(
  symbol: Device,
  states: Readonly<Record<string, HaState>>,
  sent?: Assumed | null,
): LiveValues {
  const has = (entity: string) => (Object.hasOwn(states, entity) ? states[entity] : undefined);
  /** An entity that is away reports nothing, whatever attributes it kept. */
  const at = (entity: string, attribute = ''): unknown => {
    const s = has(entity);
    return !s || s.state === 'unavailable' ? undefined : attribute ? s.attributes?.[attribute] : s.state;
  };
  /** The symbol's first entity of one of these domains. */
  const of = (...domains: string[]) => symbol.entities.find(e => domains.includes(domain(e))) ?? '';
  /** A reading of the symbol by its id; a second one of a kind (`battery_2`) only when the first says nothing. */
  const readings = (...ids: string[]) =>
    ids.flatMap(id => symbol.readings.filter(r => r.id === id || new RegExp(`^${id}_\\d+$`).test(r.id)));
  const read = (...ids: string[]): number | null => {
    for (const r of readings(...ids)) {
      const v = number(at(r.entity, r.attribute));
      if (v !== null) return v;
    }
    return null;
  };

  const { entity, attribute, readingType, sensor, threshold } = symbol.stateSource;
  const measured = readingType === 'measured' ? watts(has(sensor)) : null;
  const reported = readingType === 'reported' && entity ? reportedOn(entity, at(entity, attribute), !attribute) : null;
  // Home Assistant marks so an entity that shows what it sent, as every fan and light of a learned remote
  const unsure = readingType === 'reported' && !!entity && has(entity)?.attributes?.assumed_state === true;
  const on = unsure ? null : (reported ?? (measured === null ? null : measured > threshold));
  const assumed =
    readingType === 'sendOnly' ? (sent ?? null) : unsure && reported !== null ? { on: reported, at: null } : null;

  const climate = of('climate', 'humidifier');
  const lamp = of('light');
  const cover = of('cover');
  const player = of('media_player');
  const vacuum = of('vacuum');
  const fan = of('fan');
  const main = symbol.entities[0] ?? '';

  const tempReading = readings('temperature')[0];
  const temp = read('temperature') ?? number(at(climate, 'current_temperature'));
  const unit = tempReading && has(tempReading.entity)?.attributes?.unit_of_measurement;
  const powerReading = readings('power')[0];
  const position = read('current_position') ?? number(at(cover, 'current_position'));
  const cv = word(at(cover));
  const mired = number(at(lamp, 'color_temp'));
  const swing = word(at(climate, 'swing_mode'))?.toLowerCase();
  const sources = at(player, 'source_list');
  const vacuumState = word(at(vacuum));

  return {
    on,
    assumed,
    state: word(at(climate || cover || player || vacuum || lamp || fan || main)),
    mode: AC_MODES.get(word(at(climate)) ?? '') ?? null,
    set: number(at(climate, 'temperature')),
    temp,
    tempUnit: typeof unit === 'string' && unit ? unit : '°C',
    humidity: read('humidity') ?? number(at(climate, 'current_humidity')),
    fan: word(at(climate, 'fan_mode')),
    swing: swing === undefined ? null : swing !== 'off',
    preset: word(at(climate, 'preset_mode')) ?? word(at(fan, 'preset_mode')),
    bri: percent(number(at(lamp, 'brightness')), 255),
    ct: number(at(lamp, 'color_temp_kelvin')) ?? (mired ? Math.round(1_000_000 / mired) : null),
    // closed is 0 % open by itself; open does not say how much
    pos: position ?? (cv === 'closed' ? 0 : null),
    tilt: number(at(cover, 'current_tilt_position')),
    vol: percent(number(at(player, 'volume_level')), 1),
    mute: flag(at(player, 'is_volume_muted')),
    source: word(at(player, 'source')),
    sources: Array.isArray(sources) ? sources.filter((s): s is string => typeof s === 'string') : [],
    cleaning: vacuumState === null ? null : vacuumState === 'cleaning',
    battery: read('battery', 'battery_level') ?? number(at(vacuum, 'battery_level')) ?? number(at(main, 'battery')),
    suction: word(at(vacuum, 'fan_speed')),
    speed: number(at(fan, 'percentage')),
    oscillate: flag(at(fan, 'oscillating')),
    light: flag(at(lamp)),
    pm: read('pm25', 'pm2_5'),
    power: powerReading
      ? powerReading.attribute
        ? number(at(powerReading.entity, powerReading.attribute))
        : watts(has(powerReading.entity))
      : measured,
    moisture: read('moisture'),
  };
}

/** What a chart of Uso draws of a symbol. */
export type RecordedField = 'on' | 'temp' | 'set' | 'humidity' | 'power';
/** Where a value is recorded, and how what was recorded is read: as a number, W for a power, and 1 or 0 for on. */
export interface RecordedSource {
  entity: string;
  attribute: string;
  read(value: unknown): number | null;
}

/** An entity, or one of its attributes, as a panel's chart names it; a power in W (`unit` says which are). */
export function recordedValue(
  entity: string,
  attribute: string,
  states: Readonly<Record<string, HaState>>,
): RecordedSource {
  const unit = attribute || !Object.hasOwn(states, entity) ? undefined : states[entity].attributes?.unit_of_measurement;
  const to = WATTS.get(unit) ?? 1;
  return {
    entity,
    attribute,
    read: v => {
      const n = number(v);
      return n === null ? null : n * to;
    },
  };
}
/** Whether an entity's state is a power, which `recordedValue` reads in W. */
export const isPower = (s: HaState | undefined): boolean => WATTS.has(s?.attributes?.unit_of_measurement);

/** Where the value `liveValues` gives comes from, for its past; null: nothing records it. */
export function recorded(
  symbol: Device,
  states: Readonly<Record<string, HaState>>,
  field: RecordedField,
): RecordedSource | null {
  const has = (entity: string) => (Object.hasOwn(states, entity) ? states[entity] : undefined);
  const { entity, attribute, readingType, sensor, threshold } = symbol.stateSource;
  if (field === 'on') {
    if (readingType === 'measured' && sensor) {
      const power = recordedValue(sensor, '', states);
      const read = (v: unknown) => {
        const w = power.read(v);
        return w === null ? null : Number(w > threshold);
      };
      return { ...power, read };
    }
    // what it only assumes it is at was never known
    if (readingType !== 'reported' || !entity || has(entity)?.attributes?.assumed_state === true) return null;
    const read = (v: unknown) => {
      const on = reportedOn(entity, v, !attribute);
      return on === null ? null : Number(on);
    };
    return { entity, attribute, read };
  }
  const id = { temp: 'temperature', humidity: 'humidity', power: 'power', set: '' }[field];
  const own = symbol.readings.filter(r => id && (r.id === id || new RegExp(`^${id}_\\d+$`).test(r.id)));
  const now = (r: { entity: string; attribute: string }) => {
    const s = has(r.entity);
    return !s ? null : number(r.attribute ? s.attributes?.[r.attribute] : s.state);
  };
  const r = own.find(x => now(x) !== null) ?? own[0];
  if (r) return recordedValue(r.entity, r.attribute, states);
  // what its state is measured by is its power, as `liveValues` takes it
  if (field === 'power') return readingType === 'measured' && sensor ? recordedValue(sensor, '', states) : null;
  const climate = symbol.entities.find(e => ['climate', 'humidifier'].includes(domain(e)));
  const part = { temp: 'current_temperature', humidity: 'current_humidity', set: 'temperature', power: '' }[field];
  return climate && part ? recordedValue(climate, part, states) : null;
}
