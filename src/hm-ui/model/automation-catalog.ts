/**
 * What an automation can name in this home (docs/hm-ui-model.md, «Creating and editing them»): Home Assistant's entities
 * as they are now and the buttons of the remotes. Nothing is offered that Home Assistant does not have, and what it does
 * not say (a state, a unit, a limit) is null or blank. Pure TypeScript, no DOM.
 */
import type { HaState, HmModel } from './model.js';

type Names = [string, string];
/** A state it can be at: its value, its name and its icon. */
export type StateOption = [string, Names, string];
/** The value an action takes: its least, its most and the one it starts at. */
export type Takes = [number, number, number];
export interface Thing {
  id: string;
  n: Names;
  /** The name of its place; '' when it has none. */
  area: string;
  ic: string;
  k: 'state' | 'num';
  /** Null: not known now. */
  st: string | number | null;
  unit: string;
  opts: StateOption[];
  /** By the field an action puts it in; one that the device does not support is not here. */
  takes: Record<string, Takes>;
}
export interface RemoteButtons {
  id: string;
  /** Each button's entity and its name. */
  keys: [string, string][];
}

const pair = (on: Names, onIcon: string, off: Names, offIcon: string): StateOption[] => [
  ['on', on, onIcon],
  ['off', off, offIcon],
];
const OPENS = pair(['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'door');
const DETECTS = (on: Names, icon: string): StateOption[] => pair(on, icon, ['Normal', 'Clear'], 'check');
const THERE = pair(['Hay alguien', 'Detected'], 'person23', ['Nadie', 'Clear'], 'nothing');
/** Binary sensors say what they sense, by their device class. */
const SENSES: Record<string, StateOption[]> = {
  door: OPENS,
  garage_door: OPENS,
  opening: OPENS,
  window: pair(['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'windowIc'),
  motion: pair(['Hay movimiento', 'Motion'], 'motion23', ['Sin movimiento', 'Clear'], 'nothing'),
  moving: pair(['Se mueve', 'Moving'], 'motion23', ['Quieto', 'Still'], 'nothing'),
  occupancy: THERE,
  presence: THERE,
  moisture: pair(['Hay agua', 'Wet'], 'water', ['Seco', 'Dry'], 'check'),
  smoke: DETECTS(['Hay humo', 'Smoke'], 'warn'),
  gas: DETECTS(['Hay gas', 'Gas'], 'warn'),
  carbon_monoxide: DETECTS(['Hay monóxido', 'Carbon monoxide'], 'warn'),
  problem: DETECTS(['Problema', 'Problem'], 'warn'),
  safety: DETECTS(['Peligro', 'Unsafe'], 'warn'),
  tamper: DETECTS(['Manipulado', 'Tampered'], 'warn'),
  vibration: pair(['Vibra', 'Vibration'], 'burst', ['Quieto', 'Still'], 'nothing'),
  sound: pair(['Hay sonido', 'Sound'], 'bell', ['Silencio', 'Clear'], 'nothing'),
  connectivity: pair(['Conectado', 'Connected'], 'link', ['Desconectado', 'Disconnected'], 'linkOff'),
  battery: pair(['Batería baja', 'Low battery'], 'battery', ['Batería bien', 'Battery fine'], 'check'),
  battery_charging: pair(['Cargando', 'Charging'], 'battery', ['Sin cargar', 'Not charging'], 'battery'),
  lock: pair(['Sin llave', 'Unlocked'], 'lockOpen', ['Con llave', 'Locked'], 'lock'),
  plug: pair(['Enchufado', 'Plugged in'], 'power', ['Desenchufado', 'Unplugged'], 'powerOff'),
  power: pair(['Con corriente', 'Power'], 'flash', ['Sin corriente', 'No power'], 'powerOff'),
  running: pair(['Funcionando', 'Running'], 'play', ['Parado', 'Not running'], 'stop'),
  light: pair(['Hay luz', 'Light'], 'sun', ['Oscuro', 'Dark'], 'moon'),
  heat: DETECTS(['Caliente', 'Hot'], 'fire'),
  cold: DETECTS(['Frío', 'Cold'], 'snow'),
};
const ON_OFF = pair(['Prendido', 'On'], 'power', ['Apagado', 'Off'], 'powerOff');
/** The states of each kind of entity, as Home Assistant has them. */
const STATES: Record<string, StateOption[]> = {
  binary_sensor: ON_OFF,
  switch: ON_OFF,
  input_boolean: ON_OFF,
  fan: ON_OFF,
  light: pair(['Prendida', 'On'], 'bulb', ['Apagada', 'Off'], 'powerOff'),
  person: [
    ['home', ['En casa', 'Home'], 'home'],
    ['not_home', ['Fuera de casa', 'Away'], 'away'],
  ],
  sun: [
    ['above_horizon', ['De día', 'Day'], 'sun'],
    ['below_horizon', ['De noche', 'Night'], 'moon'],
  ],
  cover: [
    ['open', ['Abierta', 'Open'], 'winCurtains'],
    ['closed', ['Cerrada', 'Closed'], 'curtain'],
    ['opening', ['Abriendo', 'Opening'], 'chevUp'],
    ['closing', ['Cerrando', 'Closing'], 'chevDown'],
  ],
  media_player: [
    ['on', ['Prendida', 'On'], 'tv'],
    ['off', ['Apagada', 'Off'], 'powerOff'],
    ['playing', ['Reproduciendo', 'Playing'], 'play'],
    ['paused', ['En pausa', 'Paused'], 'pause'],
    ['idle', ['Sin uso', 'Idle'], 'tv'],
  ],
  vacuum: [
    ['cleaning', ['Limpiando', 'Cleaning'], 'play'],
    ['docked', ['En la base', 'Docked'], 'home'],
    ['returning', ['Volviendo', 'Returning'], 'back'],
    ['paused', ['En pausa', 'Paused'], 'pause'],
    ['idle', ['Quieto', 'Idle'], 'stop'],
    ['error', ['Trabado', 'Stuck'], 'warn'],
  ],
  lock: [
    ['locked', ['Con llave', 'Locked'], 'lock'],
    ['unlocked', ['Sin llave', 'Unlocked'], 'lockOpen'],
    ['jammed', ['Trabada', 'Jammed'], 'warn'],
  ],
  climate: [
    ['off', ['Apagado', 'Off'], 'powerOff'],
    ['cool', ['Frío', 'Cool'], 'snow'],
    ['heat', ['Calor', 'Heat'], 'fire'],
    ['dry', ['Seco', 'Dry'], 'water'],
    ['fan_only', ['Ventilador', 'Fan only'], 'fan'],
    ['auto', ['Automático', 'Auto'], 'autoMode'],
    ['heat_cool', ['Frío o calor', 'Heat/cool'], 'autoMode'],
  ],
  scene: [],
  script: ON_OFF,
  select: [],
  input_select: [],
};
STATES.device_tracker = STATES.person;
const MEASURES = ['sensor', 'number', 'input_number', 'counter', 'zone'];
const ICONS: Record<string, string> = {
  binary_sensor: 'state',
  switch: 'power',
  input_boolean: 'toggleIc',
  fan: 'fan',
  light: 'bulb',
  person: 'person23',
  device_tracker: 'phone23',
  sun: 'sun',
  cover: 'curtain',
  media_player: 'tv',
  vacuum: 'robot',
  lock: 'lock',
  climate: 'ac',
  scene: 'sparkle',
  script: 'play',
  select: 'listSel',
  input_select: 'listSel',
  zone: 'home',
};
const SENSORS: Record<string, string> = {
  temperature: 'thermo',
  humidity: 'water',
  moisture: 'water',
  power: 'flash',
  energy: 'meter',
  current: 'flash',
  voltage: 'flash',
  illuminance: 'sun',
  battery: 'battery',
  signal_strength: 'rf',
};

const words = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const same = (name: string): Names => [name, name];
const reading = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
/** What Home Assistant says of it now, or null. */
const known = (s: HaState | undefined): string | null =>
  !s || ['unavailable', 'unknown', ''].includes(s.state) ? null : s.state;

const optionsOf = (domain: string, state: HaState | undefined): StateOption[] => {
  const { device_class: sense, hvac_modes: modes, options } = state?.attributes ?? {};
  const all =
    domain === 'binary_sensor' && Object.hasOwn(SENSES, String(sense)) ? SENSES[String(sense)] : (STATES[domain] ?? []);
  const named = (v: string): StateOption => all.find(o => o[0] === v) ?? [v, same(v), 'dot'];
  const own = words(domain === 'climate' ? modes : options);
  const list = own.length ? own.map(named) : all;
  const now = known(state);
  return now === null || list.some(o => o[0] === now) ? list : [...list, named(now)];
};
/** The features Home Assistant marks: the same bit is a cover's position and a speaker's volume. */
const SETS = 4;
const takesOf = (domain: string, state: HaState | undefined): Record<string, Takes> => {
  const a = state?.attributes ?? {};
  const sets = (Number(a.supported_features) & SETS) !== 0;
  if (domain === 'light')
    return words(a.supported_color_modes).some(m => m !== 'onoff') || reading(a.brightness) !== null
      ? { brightness_pct: [1, 100, 80] }
      : {};
  if (domain === 'fan') return reading(a.percentage) !== null ? { percentage: [0, 100, 50] } : {};
  if (domain === 'cover') return sets || reading(a.current_position) !== null ? { position: [0, 100, 50] } : {};
  if (domain === 'media_player') return sets || reading(a.volume_level) !== null ? { volume_level: [0, 100, 20] } : {};
  const at = reading(a.temperature);
  if (domain !== 'climate' || (at === null && reading(a.min_temp) === null)) return {};
  const [least, most] = [reading(a.min_temp) ?? 16, reading(a.max_temp) ?? 30];
  return { temperature: [least, most, at ?? Math.min(Math.max(24, least), most)] };
};

/** An entity as the editor shows it; null when Home Assistant does not have it. */
export function thingOf(model: HmModel, id: string): Thing | null {
  const state = model.ha().states[id];
  if (!state) return null;
  const [domain] = id.split('.');
  const { unit_of_measurement: unit, state_class: measured, device_class: sense } = state.attributes ?? {};
  const now = known(state);
  const number = MEASURES.includes(domain) && (reading(now) !== null || unit !== undefined || measured !== undefined);
  return {
    id,
    n: id === 'sun.sun' ? ['Sol', 'Sun'] : same(model.nameOf(id)),
    area: model.entityPlace(id),
    ic: ICONS[domain] ?? (number ? SENSORS[String(sense)] : undefined) ?? (number ? 'gauge' : 'state'),
    k: number ? 'num' : 'state',
    st: number ? reading(now) : now,
    unit: typeof unit === 'string' ? unit : '',
    opts: number ? [] : optionsOf(domain, state),
    takes: takesOf(domain, state),
  };
}

/** The entities an automation is made with: not the settings and diagnostics of a device, nor what the person hid. */
export function thingsOf(model: HmModel): Thing[] {
  const { states, registry } = model.ha();
  return Object.keys(states)
    .filter(id => {
      const [domain] = id.split('.');
      const { hidden, entity_category: inner } = registry[id] ?? {};
      return !hidden && !inner && (Object.hasOwn(STATES, domain) || MEASURES.includes(domain));
    })
    .map(id => thingOf(model, id)!)
    .sort((a, b) => a.n[0].localeCompare(b.n[0]));
}

/** The remote a button entity of HomeManager is of (button.py); '' for any other entity. */
export function remoteOf(model: HmModel, entity: string): string {
  const a = model.ha().states[entity]?.attributes ?? {};
  if (typeof a.homemanager_remote_button === 'string') return `rf:${a.homemanager_remote_button}`;
  if (typeof a.homemanager_ir_remote === 'string') return `ir:${a.homemanager_ir_remote}`;
  return typeof a.homemanager_control === 'string' ? a.homemanager_control : '';
}

/** A button's own name: Home Assistant says its remote's before it. */
export function buttonName(model: HmModel, entity: string): string {
  const [name, remote] = [model.nameOf(entity), `${model.nameOf(remoteOf(model, entity))} `];
  return name.startsWith(remote) ? name.slice(remote.length) : name;
}

/** The remotes that have a button entity in Home Assistant: an automation presses nothing else. */
export function remotesOf(model: HmModel): RemoteButtons[] {
  const all = new Map<string, RemoteButtons>();
  for (const entity of Object.keys(model.ha().states)) {
    const id = remoteOf(model, entity);
    if (!id) continue;
    if (!all.has(id)) all.set(id, { id, keys: [] });
    all.get(id)!.keys.push([entity, buttonName(model, entity)]);
  }
  return [...all.values()];
}
