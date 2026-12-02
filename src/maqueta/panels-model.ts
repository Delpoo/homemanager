/* eslint-disable @typescript-eslint/no-explicit-any */
import { T } from './runtime.js';

/** Panels (mockup v19–v23): Now and each device's screen are made of blocks the owner edits.
 * What HomeManager brings are templates; everything can be renamed, re-pointed, moved, added or removed.
 * A device kind's panel is shared by every symbol of that kind, so its readings point to «this device»:
 * `@self` is the symbol's entity and `@<class>` an entity of the same Home Assistant device with that
 * device class (`@temperature`, `@pm25`…). A block in Now, or a symbol's own panel, can point anywhere. */

export type BlockType = 'hero' | 'tiles' | 'chart' | 'controls' | 'switches' | 'energy' | 'alerts' | 'on' | 'shortcuts' | 'autos' | 'timers';
export type PanelKind = 'now' | 'purifier' | 'fan' | 'light' | 'ac' | 'cover' | 'plant';
export interface Item {
  name: string;
  src?: string;
  sub?: string;
  icon?: string;
  act?: string;
}
export interface Block {
  id: string;
  type: BlockType;
  title: string;
  size?: 'full' | 'half';
  show?: boolean;
  // hero
  scene?: 'window' | 'fan' | 'light' | 'ac' | 'purifier' | 'plant';
  land?: 'garden' | 'sky' | 'city';
  time?: 'auto' | 'day' | 'sunset' | 'night';
  side?: 'both' | 'left' | 'right' | 'top';
  read?: string;
  // tiles, switches, shortcuts
  items?: Item[];
  // chart, energy, hero
  src?: string;
  period?: '24h' | '7d' | '30d';
  style?: 'line' | 'bars';
  color?: string;
  // controls
  ctl?: string;
  mode?: 'full' | 'keys' | 'one';
  keys?: string[] | null;
  names?: Record<string, string>;
  icons?: Record<string, string>;
  icon?: string;
  // alerts, on
  scope?: 'all' | 'warn' | 'crit';
  room?: string;
  max?: number;
  allOff?: boolean;
  // timers
  quick?: { dev: string; key: string; min: number }[];
  other?: boolean;
}
export interface Boards {
  now?: Block[];
  kinds?: Partial<Record<Exclude<PanelKind, 'now'>, Block[]>>;
  /** Symbols that left their kind's panel: their own copy. */
  own?: Record<string, Block[]>;
}

export const PANEL_KINDS = (): [PanelKind, string, string][] => [
  ['now', 'nowIc', T('Panel Ahora', 'Now panel')],
  ['purifier', 'wind', T('Purificador', 'Purifier')],
  ['fan', 'fan', T('Ventilador', 'Fan')],
  ['light', 'bulb', T('Luz', 'Light')],
  ['ac', 'ac', T('Aire', 'AC')],
  ['cover', 'curtain', T('Cortina', 'Curtain')],
  ['plant', 'leaf', T('Planta', 'Plant')],
];
export const CATALOG23 = (): [BlockType, string, string][] => [
  ['hero', 'sparkle', T('Escena animada', 'Animated scene')],
  ['tiles', 'grid4', T('Valores', 'Values')],
  ['chart', 'chart', T('Gráfica', 'Chart')],
  ['controls', 'remote', T('Control', 'Control')],
  ['switches', 'toggleIc', T('Interruptores', 'Switches')],
  ['energy', 'flash', T('Energía', 'Energy')],
  ['alerts', 'bell', T('Alertas', 'Alerts')],
  ['on', 'power', T('Prendido ahora', 'On now')],
  ['shortcuts', 'star', T('Accesos', 'Shortcuts')],
  ['autos', 'routine', T('Automatizaciones', 'Automations')],
  ['timers', 'tmOff', T('Temporizadores', 'Timers')],
];

let BID = 0;
export const nb = (type: BlockType, title: string, extra: Partial<Block> = {}): Block => ({ id: 'b' + Date.now().toString(36) + (BID++).toString(36), type, title, size: 'full', show: true, ...extra });

/** What each panel brings, as in the mockup, pointing to this device instead of invented sensors. */
export function template23(k: PanelKind): Block[] {
  if (k === 'now')
    return [
      nb('alerts', T('Alertas', 'Alerts')),
      nb('energy', T('Energía', 'Energy')),
      nb('on', T('Prendido ahora', 'On now')),
      nb('autos', T('Automatizaciones', 'Automations')),
      nb('timers', T('Temporizadores', 'Timers')),
    ];
  if (k === 'purifier')
    return [
      nb('hero', T('Aire', 'Air'), { scene: 'purifier', src: '@pm25' }),
      nb('controls', T('Control', 'Control'), { ctl: '@self' }),
      nb('tiles', T('Lecturas', 'Readings'), { items: [{ name: T('Temperatura', 'Temperature'), src: '@temperature' }, { name: T('Humedad', 'Humidity'), src: '@humidity' }] }),
      nb('chart', T('PM2,5 · 24 h', 'PM2.5 · 24 h'), { src: '@pm25', period: '24h', color: '#3E9C9C' }),
    ];
  if (k === 'fan') return [nb('hero', T('Ventilador', 'Fan'), { scene: 'fan' }), nb('controls', T('Control', 'Control'), { ctl: '@self' })];
  if (k === 'light') return [nb('hero', T('Luz', 'Light'), { scene: 'light' }), nb('controls', T('Control', 'Control'), { ctl: '@self' })];
  if (k === 'ac')
    return [
      nb('hero', T('Aire', 'AC'), { scene: 'ac' }),
      nb('controls', T('Control', 'Control'), { ctl: '@self' }),
      nb('tiles', T('Adentro', 'Inside'), { items: [{ name: T('Temperatura', 'Temperature'), src: '@temperature' }, { name: T('Humedad', 'Humidity'), src: '@humidity' }] }),
    ];
  if (k === 'cover')
    return [
      nb('hero', T('Ventana', 'Window'), { scene: 'window', land: 'garden', time: 'auto', side: 'both' }),
      nb('controls', T('Control', 'Control'), { ctl: '@self' }),
    ];
  return [
    nb('hero', T('Planta', 'Plant'), { scene: 'plant', src: '@moisture' }),
    nb('chart', T('Humedad · 7 días', 'Moisture · 7 days'), { src: '@moisture', period: '7d', color: '#4F8A4C' }),
  ];
}

// —— Where a block's reading comes from ————————————————————————————————————
interface RefHass {
  states: Record<string, { state: string; attributes: Record<string, any> }>;
  entities?: Record<string, { device_id?: string | null; hidden?: boolean; disabled_by?: string | null }>;
}
/** The symbol a device panel is showing: its entity and its Home Assistant device. */
export interface PanelOf {
  entityId: string | null;
  deviceId?: string;
}
/** `@self`, `@<device class>` or an entity id → the entity it means for this symbol (null when it has none). */
export function resolveSrc(ref: string | undefined, of: PanelOf | null, hass: RefHass | undefined): string | null {
  if (!ref) return null;
  if (!ref.startsWith('@')) return hass?.states[ref] ? ref : null;
  if (!of) return null;
  if (ref === '@self') return of.entityId;
  const cls = ref.slice(1);
  const own = of.entityId ? hass?.states[of.entityId] : undefined;
  if (own?.attributes?.device_class === cls) return of.entityId;
  if (!of.deviceId || !hass?.entities) return null;
  for (const [id, e] of Object.entries(hass.entities))
    if (e.device_id === of.deviceId && !e.hidden && !e.disabled_by && hass.states[id]?.attributes?.device_class === cls) return id;
  return null;
}
/** How «this device» readings are named in the pickers. */
export const SELF_REFS = (): [string, string, string][] => [
  ['@self', 'target', T('Este aparato', 'This device')],
  ['@temperature', 'thermo', T('Su temperatura', 'Its temperature')],
  ['@humidity', 'water', T('Su humedad', 'Its humidity')],
  ['@pm25', 'wind', T('Su PM2,5', 'Its PM2.5')],
  ['@moisture', 'leaf', T('Su humedad de tierra', 'Its soil moisture')],
  ['@illuminance', 'sun', T('Su luz', 'Its light level')],
  ['@battery', 'battery', T('Su batería', 'Its battery')],
  ['@power', 'flash', T('Su consumo', 'Its power')],
];

/** Now's template for this home, as in the mockup: Climate gets one value per space that has a
 * temperature reading (its humidity below when it has one), Energy the main power meter and
 * Shortcuts the home's scenes. */
export function nowTemplate(
  spaces: { name: string; temp: string; humidity?: string }[],
  scenes: { id: string; name: string }[],
  power?: string,
): Block[] {
  const [alerts, energy, on, autos, timers] = template23('now');
  return [
    alerts!,
    ...(spaces.length ? [nb('tiles', T('Clima', 'Climate'), { items: spaces.slice(0, 6).map(s => ({ name: s.name, src: s.temp, ...(s.humidity ? { sub: s.humidity } : {}) })) })] : []),
    power ? { ...energy!, src: power } : energy!,
    on!,
    autos!,
    timers!,
    ...(scenes.length ? [nb('shortcuts', T('Accesos', 'Shortcuts'), { items: scenes.slice(0, 4).map(s => ({ name: s.name, icon: 'sparkle', act: s.id })) })] : []),
  ];
}
