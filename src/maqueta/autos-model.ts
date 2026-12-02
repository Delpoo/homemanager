/* eslint-disable @typescript-eslint/no-explicit-any */
import { T, fmt19 } from './lang.js';
import type { Hass } from '../card/types.js';

/** Automations v23, the mockup's model as it is (W23 / C23 / A23, condNow23, toHa23…), with
 * what the mockup invented (E23, REMOTES, NOTIFY23) read from Home Assistant instead:
 * - every entity with its real state, its unit (none when HA gives none) and its area;
 * - the actions its domain accepts, and only the values the device supports;
 * - each learned remote's buttons (the `button` entities HomeManager creates);
 * - the phones and notifiers HA has.
 * It is saved as an ordinary Home Assistant automation (toHa23); the editor's own model goes
 * along in `variables.homemanager`, so HomeManager reads it back as it was. */

export const MODEL_VERSION = 23;

// —— What Home Assistant has ————————————————————————————————————————————————

type Names = [string, string];
/** One option: [value, name, icon]. */
export type StOpt = [string, string, string];
export interface Ent {
  id: string;
  n: string;
  area: string;
  ic: string;
  k: 'num' | 'state' | 'run';
  st: any;
  unit: string;
  opts?: StOpt[];
  svc?: string;
  /** For actions: what this device accepts (climate temperatures, brightness…). */
  caps?: Record<string, any>;
}
export interface RemoteKeys {
  id: string;
  n: string;
  via: 'ir' | 'rf';
  keys: [string, string, string][];
}
export interface Notifier {
  id: string;
  ic: string;
  n: string;
  phone: boolean;
}
export interface Catalog {
  ents: Ent[];
  areas: [string, string][];
  remotes: RemoteKeys[];
  notify: Notifier[];
}
let CAT: Catalog = { ents: [], areas: [], remotes: [], notify: [] };
let BY_ID = new Map<string, Ent>();
export const catalog = (): Catalog => CAT;
export function setCatalog(next: Catalog): void {
  CAT = next;
  BY_ID = new Map(next.ents.map(e => [e.id, e]));
}

const ONOFF = (on: Names, off: Names, ic: string): StOpt[] => [
  ['on', T(...on), ic],
  ['off', T(...off), 'powerOff'],
];
/** Binary sensors say what they sense, by their device class. */
const BINARY: Record<string, [Names, string, Names, string]> = {
  door: [['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'door'],
  garage_door: [['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'door'],
  opening: [['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'door'],
  window: [['Abierta', 'Open'], 'open', ['Cerrada', 'Closed'], 'windowIc'],
  motion: [['Hay movimiento', 'Motion'], 'motion23', ['Sin movimiento', 'Clear'], 'nothing'],
  moving: [['Se mueve', 'Moving'], 'motion23', ['Quieto', 'Still'], 'nothing'],
  occupancy: [['Hay alguien', 'Occupied'], 'person23', ['Nadie', 'Clear'], 'nothing'],
  presence: [['Hay alguien', 'Detected'], 'person23', ['Nadie', 'Clear'], 'nothing'],
  moisture: [['Hay agua', 'Wet'], 'water', ['Seco', 'Dry'], 'check'],
  smoke: [['Hay humo', 'Smoke'], 'warn', ['Normal', 'Clear'], 'check'],
  gas: [['Hay gas', 'Gas'], 'warn', ['Normal', 'Clear'], 'check'],
  carbon_monoxide: [['Hay monóxido', 'Carbon monoxide'], 'warn', ['Normal', 'Clear'], 'check'],
  safety: [['Peligro', 'Unsafe'], 'warn', ['Seguro', 'Safe'], 'check'],
  problem: [['Problema', 'Problem'], 'warn', ['Bien', 'OK'], 'check'],
  tamper: [['Manipulado', 'Tampered'], 'warn', ['Bien', 'OK'], 'check'],
  vibration: [['Vibra', 'Vibration'], 'burst', ['Quieto', 'Still'], 'nothing'],
  sound: [['Hay sonido', 'Sound'], 'bell', ['Silencio', 'Clear'], 'nothing'],
  connectivity: [['Conectado', 'Connected'], 'link', ['Desconectado', 'Disconnected'], 'linkOff'],
  battery: [['Batería baja', 'Low'], 'battery', ['Batería bien', 'Normal'], 'check'],
  battery_charging: [['Cargando', 'Charging'], 'battery', ['Sin cargar', 'Not charging'], 'battery'],
  lock: [['Sin llave', 'Unlocked'], 'lockOpen', ['Con llave', 'Locked'], 'lock'],
  plug: [['Enchufado', 'Plugged in'], 'power', ['Desenchufado', 'Unplugged'], 'powerOff'],
  power: [['Con corriente', 'Power'], 'flash', ['Sin corriente', 'No power'], 'powerOff'],
  running: [['Funcionando', 'Running'], 'play', ['Parado', 'Not running'], 'stop'],
  light: [['Hay luz', 'Light'], 'sun', ['Oscuro', 'Dark'], 'moon'],
  heat: [['Caliente', 'Hot'], 'fire', ['Normal', 'Normal'], 'check'],
  cold: [['Frío', 'Cold'], 'snow', ['Normal', 'Normal'], 'check'],
  update: [['Hay una actualización', 'Update available'], 'sync', ['Al día', 'Up to date'], 'check'],
};
const SENSOR_IC: Record<string, string> = {
  temperature: 'thermo',
  humidity: 'water',
  moisture: 'water',
  power: 'flash',
  energy: 'meter',
  current: 'flash',
  voltage: 'flash',
  illuminance: 'sun',
  battery: 'battery',
  carbon_dioxide: 'gauge',
  pm25: 'gauge',
  pressure: 'gauge',
  signal_strength: 'rf',
};
const HVAC: Record<string, [Names, string]> = {
  off: [['Apagado', 'Off'], 'powerOff'],
  cool: [['Frío', 'Cool'], 'snow'],
  heat: [['Calor', 'Heat'], 'fire'],
  dry: [['Seco', 'Dry'], 'water'],
  fan_only: [['Ventilar', 'Fan'], 'fan'],
  auto: [['Automático', 'Auto'], 'autoMode'],
  heat_cool: [['Frío o calor', 'Heat/cool'], 'autoMode'],
};
const coverOpts = (): StOpt[] => [
  ['open', T('Abierta', 'Open'), 'winCurtains'],
  ['closed', T('Cerrada', 'Closed'), 'curtain'],
  ['opening', T('Abriéndose', 'Opening'), 'chevUp'],
  ['closing', T('Cerrándose', 'Closing'), 'chevDown'],
];
const MEDIA = (): StOpt[] => [
  ['on', T('Prendida', 'On'), 'tv'],
  ['off', T('Apagada', 'Off'), 'powerOff'],
  ['playing', T('Reproduciendo', 'Playing'), 'play'],
  ['paused', T('En pausa', 'Paused'), 'pause'],
  ['idle', T('Sin uso', 'Idle'), 'tv'],
];
const VACUUM = (): StOpt[] => [
  ['cleaning', T('Limpiando', 'Cleaning'), 'play'],
  ['docked', T('En la base', 'Docked'), 'home'],
  ['returning', T('Volviendo a la base', 'Returning'), 'back'],
  ['paused', T('En pausa', 'Paused'), 'pause'],
  ['idle', T('Quieto', 'Idle'), 'stop'],
  ['error', T('Con error', 'Error'), 'warn'],
];
const LOCK = (): StOpt[] => [
  ['locked', T('Con llave', 'Locked'), 'lock'],
  ['unlocked', T('Sin llave', 'Unlocked'), 'lockOpen'],
  ['jammed', T('Trabada', 'Jammed'), 'warn'],
];
const slugName = (id: string) => id.replace(/^[^.]+\./, '').replace(/_/g, ' ');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Everything the automation editor offers, read from Home Assistant now. */
export function buildCatalog(hass: Hass | undefined): Catalog {
  if (!hass) return { ents: [], areas: [], remotes: [], notify: [] };
  const states = hass.states ?? {};
  const reg = hass.entities ?? {};
  const devs = hass.devices ?? {};
  const areaOf = (id: string): string => {
    const r = reg[id];
    return (r?.area_id ?? (r?.device_id ? devs[r.device_id]?.area_id : null) ?? '') || '';
  };
  const nameOf = (id: string): string => String(states[id]?.attributes?.friendly_name ?? '') || cap(slugName(id));
  const fmtState = (id: string, v: string): string => {
    const entity = states[id];
    try {
      const text = entity && hass.formatEntityState ? hass.formatEntityState({ ...entity, state: v }) : '';
      if (text) return text;
    } catch {
      /* the plain value then */
    }
    return cap(v.replace(/_/g, ' '));
  };
  const tempUnit = String((hass as any).config?.unit_system?.temperature ?? '');
  const zones = Object.keys(states).filter(id => id.startsWith('zone.') && id !== 'zone.home');
  const ents: Ent[] = [];
  for (const [id, entity] of Object.entries(states)) {
    const r = reg[id];
    if (r && (r.hidden || r.hidden_by || r.disabled || r.disabled_by || r.entity_category)) continue;
    const a = (entity.attributes ?? {}) as Record<string, any>;
    const d = id.split('.')[0]!;
    const dc = String(a.device_class ?? '');
    const base = { id, n: nameOf(id), area: areaOf(id), unit: '' };
    const num = Number(entity.state);
    if (d === 'sensor' || d === 'number' || d === 'input_number' || d === 'counter') {
      const enumOpts = Array.isArray(a.options) ? (a.options as unknown[]).map(String) : null;
      if (dc === 'enum' && enumOpts)
        ents.push({ ...base, ic: 'listSel', k: 'state', st: entity.state, opts: enumOpts.map(v => [v, fmtState(id, v), 'dot']) });
      // A number now, or one that has a unit or is measured (a sensor that is offline now still counts).
      else if (!Number.isNaN(num) || a.unit_of_measurement != null || a.state_class != null)
        ents.push({ ...base, ic: SENSOR_IC[dc] || 'gauge', k: 'num', st: num, unit: String(a.unit_of_measurement ?? '') });
      continue;
    }
    if (d === 'zone') {
      ents.push({ ...base, ic: 'home', k: 'num', st: num, n: id === 'zone.home' ? T('Personas en casa', 'People at home') : base.n });
      continue;
    }
    if (d === 'binary_sensor') {
      const b = BINARY[dc];
      ents.push({
        ...base,
        // a door or a window looks like itself at rest; a sensor, like what it senses
        ic: b ? (/^(door|garage_door|opening|window|lock)$/.test(dc) ? b[3] : b[1]) : 'state',
        k: 'state',
        st: entity.state,
        opts: b
          ? [
              ['on', T(...b[0]), b[1]],
              ['off', T(...b[2]), b[3]],
            ]
          : ONOFF(['Encendido', 'On'], ['Apagado', 'Off'], 'power'),
      });
      continue;
    }
    if (d === 'person' || d === 'device_tracker') {
      ents.push({
        ...base,
        ic: d === 'person' ? 'person23' : 'phone23',
        k: 'state',
        st: entity.state,
        opts: [
          ['home', T('En casa', 'Home'), 'home'],
          ['not_home', T('Fuera de casa', 'Away'), 'away'],
          ...zones.map(z => {
            const zn = nameOf(z);
            return [zn, T(`En «${zn}»`, `At «${zn}»`), 'marker'] as StOpt;
          }),
        ],
      });
      continue;
    }
    if (d === 'sun') {
      ents.push({
        ...base,
        n: T('Sol', 'Sun'),
        ic: 'sun',
        k: 'state',
        st: entity.state,
        opts: [
          ['above_horizon', T('De día', 'Day'), 'sun'],
          ['below_horizon', T('De noche', 'Night'), 'moon'],
        ],
      });
      continue;
    }
    if (d === 'light') {
      const modes = Array.isArray(a.supported_color_modes) ? (a.supported_color_modes as string[]) : [];
      ents.push({
        ...base,
        ic: 'bulb',
        k: 'state',
        st: entity.state,
        svc: 'light',
        opts: ONOFF(['Prendida', 'On'], ['Apagada', 'Off'], 'bulb'),
        caps: { brightness: modes.some(m => m !== 'onoff') || a.brightness != null },
      });
      continue;
    }
    if (d === 'switch' || d === 'input_boolean') {
      ents.push({ ...base, ic: d === 'switch' ? 'power' : 'toggleIc', k: 'state', st: entity.state, svc: d === 'switch' ? 'switch' : 'boolean', opts: ONOFF(['Prendido', 'On'], ['Apagado', 'Off'], 'power') });
      continue;
    }
    if (d === 'fan') {
      ents.push({ ...base, ic: 'fan', k: 'state', st: entity.state, svc: 'fan', opts: ONOFF(['Prendido', 'On'], ['Apagado', 'Off'], 'fan'), caps: { percentage: a.percentage != null || a.percentage_step != null } });
      continue;
    }
    if (d === 'climate') {
      const modes = (Array.isArray(a.hvac_modes) ? (a.hvac_modes as string[]) : ['off', 'cool', 'heat']).map(String);
      ents.push({
        ...base,
        ic: 'ac',
        k: 'state',
        st: entity.state,
        svc: 'climate',
        opts: modes.map(m => [m, HVAC[m] ? T(...HVAC[m]![0]) : fmtState(id, m), HVAC[m]?.[1] ?? 'ac']),
        caps: {
          temperature: a.temperature != null || a.min_temp != null,
          unit: tempUnit,
          min: Number(a.min_temp ?? 16),
          max: Number(a.max_temp ?? 30),
          now: Number(a.temperature ?? 24),
        },
      });
      continue;
    }
    if (d === 'cover') {
      ents.push({ ...base, ic: 'curtain', k: 'state', st: entity.state, svc: 'cover', opts: coverOpts(), caps: { position: a.current_position != null } });
      continue;
    }
    if (d === 'media_player') {
      ents.push({ ...base, ic: 'tv', k: 'state', st: entity.state, svc: 'media', opts: MEDIA(), caps: { volume: a.volume_level != null } });
      continue;
    }
    if (d === 'vacuum') {
      ents.push({ ...base, ic: 'robot', k: 'state', st: entity.state, svc: 'vacuum', opts: VACUUM() });
      continue;
    }
    if (d === 'lock') {
      ents.push({ ...base, ic: 'lock', k: 'state', st: entity.state, svc: 'lock', opts: LOCK() });
      continue;
    }
    if (d === 'scene' || d === 'script') {
      ents.push({ ...base, ic: d === 'scene' ? 'sparkle' : 'play', k: 'run', st: entity.state, svc: d });
      continue;
    }
  }
  // Areas: the ones in use, by name; things with no area go under «Whole home», last.
  const used = [...new Set(ents.map(e => e.area).filter(Boolean))];
  const areas: [string, string][] = used
    .map(a => [a, String(hass.areas?.[a]?.name ?? cap(a.replace(/_/g, ' ')))] as [string, string])
    .sort((x, y) => x[1].localeCompare(y[1]));
  areas.push(['', T('Toda la casa', 'Whole home')]);
  // Learned remotes: HomeManager makes one `button` entity per learned button.
  const rem = new Map<string, RemoteKeys>();
  for (const [id, entity] of Object.entries(states)) {
    if (!id.startsWith('button.')) continue;
    const a = (entity.attributes ?? {}) as Record<string, any>;
    const rid = a.homemanager_ir_remote ?? a.homemanager_remote_button;
    if (!rid) continue;
    const via = a.homemanager_ir_remote ? 'ir' : 'rf';
    const r = reg[id];
    const dev = r?.device_id ? devs[r.device_id] : undefined;
    const devName = String(dev?.name_by_user ?? dev?.name ?? '');
    const full = nameOf(id);
    const key = devName && full.startsWith(devName + ' ') ? full.slice(devName.length + 1) : full;
    const entry = rem.get(String(rid)) ?? { id: String(rid), n: devName || cap(String(rid).replace(/[_-]/g, ' ')), via, keys: [] };
    entry.keys.push([id, key, keyIc23(key)]);
    rem.set(String(rid), entry);
  }
  const remotes = [...rem.values()].sort((x, y) => x.n.localeCompare(y.n));
  // Notifications: each phone, the other notifiers, and an alert that shows in Now.
  const deviceBySlug = new Map<string, string>();
  for (const dev of Object.values(devs)) {
    const n = String(dev.name_by_user ?? dev.name ?? '');
    if (n) deviceBySlug.set(slug23(n), n);
  }
  const notify: Notifier[] = Object.keys(hass.services?.notify ?? {})
    .filter(s => s !== 'persistent_notification' && s !== 'send_message')
    .map(s => {
      const phone = s.startsWith('mobile_app_');
      const slug = s.replace(/^mobile_app_/, '');
      const n = phone ? (deviceBySlug.get(slug) ?? cap(slug.replace(/_/g, ' '))) : s === 'notify' ? T('Aviso predeterminado', 'Default notifier') : cap(slug.replace(/_/g, ' '));
      return { id: 'notify.' + s, ic: phone ? 'phone23' : 'bell', n, phone };
    })
    .sort((x, y) => Number(y.phone) - Number(x.phone) || x.n.localeCompare(y.n));
  notify.push({ id: 'hm', ic: 'bellAlert', n: T('Alerta en Ahora', 'Alert in Now'), phone: false });
  return { ents, areas, remotes, notify };
}

export const ent23 = (id: string): Ent | null => BY_ID.get(id) ?? null;
export const entName23 = (id: string): string => ent23(id)?.n ?? id;
export const stName23 = (id: string, s: string): string => {
  const o = ent23(id)?.opts?.find(x => x[0] === s);
  return o ? o[1] : String(s);
};
/* the unit, only when Home Assistant gives one */
export const unit23 = (id: string): string => {
  const e = ent23(id);
  return e && e.unit ? ' ' + e.unit : '';
};
export const entOpt23 = (e: Ent): any[] => [e.id, e.ic, e.n, e.id, false, e.k === 'num' ? fmt19(e.st) + (e.unit ? ' ' + e.unit : '') : e.opts ? stName23(e.id, e.st) : ''];
export const entGroups23 = (f: (e: Ent) => boolean): any[] => CAT.areas.map(([a, n]) => [n, CAT.ents.filter(e => e.area === a && f(e)).map(entOpt23).sort((x, y) => String(x[2]).localeCompare(String(y[2])))]);
export const stGroups23 = (id: string): any[] => [[null, (ent23(id)?.opts ?? []).map(([v, n, ic]) => [v, ic, n])]];

/* the actions of each domain, as Home Assistant names them; the last field is the value it takes, with its unit */
type Svc = [string, Names, string, [string, string, number, number, number]?];
const SVC23: Record<string, Svc[]> = {
  light: [['turn_on', ['Prender', 'Turn on'], 'power', ['brightness_pct', '%', 1, 100, 80]], ['turn_off', ['Apagar', 'Turn off'], 'powerOff'], ['toggle', ['Cambiar', 'Toggle'], 'sync']],
  switch: [['turn_on', ['Prender', 'Turn on'], 'power'], ['turn_off', ['Apagar', 'Turn off'], 'powerOff'], ['toggle', ['Cambiar', 'Toggle'], 'sync']],
  boolean: [['turn_on', ['Prender', 'Turn on'], 'power'], ['turn_off', ['Apagar', 'Turn off'], 'powerOff'], ['toggle', ['Cambiar', 'Toggle'], 'sync']],
  fan: [['turn_on', ['Prender', 'Turn on'], 'power'], ['turn_off', ['Apagar', 'Turn off'], 'powerOff'], ['set_percentage', ['Velocidad', 'Speed'], 'fan', ['percentage', '%', 0, 100, 50]]],
  climate: [['set_hvac_mode', ['Modo', 'Mode'], 'ac', ['hvac_mode', 'mode', 0, 0, 0]], ['set_temperature', ['Temperatura', 'Temperature'], 'thermo', ['temperature', '', 16, 30, 24]], ['turn_off', ['Apagar', 'Turn off'], 'powerOff']],
  cover: [['open_cover', ['Abrir', 'Open'], 'chevUp'], ['close_cover', ['Cerrar', 'Close'], 'chevDown'], ['set_cover_position', ['Posición', 'Position'], 'slider', ['position', '%', 0, 100, 50]]],
  media: [['turn_on', ['Prender', 'Turn on'], 'power'], ['turn_off', ['Apagar', 'Turn off'], 'powerOff'], ['volume_set', ['Volumen', 'Volume'], 'volume', ['volume_level', '%', 0, 100, 20]]],
  vacuum: [['start', ['Limpiar', 'Clean'], 'play'], ['pause', ['Pausa', 'Pause'], 'pause'], ['return_to_base', ['A la base', 'To the dock'], 'home']],
  lock: [['lock', ['Cerrar con llave', 'Lock'], 'lock'], ['unlock', ['Abrir la llave', 'Unlock'], 'lockOpen']],
  scene: [['turn_on', ['Activar', 'Activate'], 'sparkle']],
  script: [['turn_on', ['Correr', 'Run'], 'play']],
};
/** What this device accepts: values only where it supports them, with its own limits and unit. */
export const svcList23 = (id: string): Svc[] => {
  const e = ent23(id);
  if (!e?.svc) return [];
  const c = e.caps ?? {};
  return (SVC23[e.svc] ?? []).flatMap((s): Svc[] => {
    if (s[0] === 'set_temperature') return c.temperature ? [[s[0], s[1], s[2], ['temperature', c.unit || '', c.min, c.max, c.now]]] : [];
    if (s[0] === 'turn_on' && e.svc === 'light' && !c.brightness) return [[s[0], s[1], s[2]]];
    if (s[0] === 'set_percentage' && !c.percentage) return [];
    if (s[0] === 'set_cover_position' && !c.position) return [];
    if (s[0] === 'volume_set' && !c.volume) return [];
    return [s];
  });
};
export const svcOf23 = (id: string, svc: string): Svc | null => svcList23(id).find(s => s[0] === svc) ?? null;
/* the domain to call: input_boolean's actions are its own */
const svcDomain = (id: string) => id.split('.')[0]!;

export const notifyName23 = (id: string): string => CAT.notify.find(x => x.id === id)?.n ?? id;

// —— Remotes' buttons ——————————————————————————————————————————————————————
const KEYIC23: [RegExp, string][] = [[/^power/i, 'power'], [/\+|up$/i, 'plus'], [/−|-$|down$/i, 'minus'], [/cool|fr[ií]o/i, 'snow'], [/heat|calor/i, 'fire'], [/dry|seco/i, 'water'], [/swing|oscil/i, 'swing'], [/eco/i, 'leaf'], [/turbo/i, 'flash'], [/sleep|dormir/i, 'moon'], [/timer/i, 'clock'], [/mute/i, 'volumeOff'], [/light|luz/i, 'bulb'], [/direction/i, 'sync'], [/fan|speed|velocidad/i, 'fan'], [/^home/i, 'home'], [/^back/i, 'back'], [/^ok$/i, 'check'], [/play|pause/i, 'play'], [/hdmi|^tv$/i, 'input'], [/apps/i, 'apps'], [/menu/i, 'menu'], [/mode|modo|auto/i, 'listSel'], [/apag|off/i, 'powerOff'], [/prend|on$/i, 'power']];
export const keyIc23 = (k: string): string => (KEYIC23.find(([r]) => r.test(k)) || [0, 'push'])[1] as string;
export const slug23 = (s: string): string =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
const remote = (rid: string) => CAT.remotes.find(r => r.id === rid);
export const remName23 = (rid: string): string => remote(rid)?.n ?? rid;
export const keyName23 = (rid: string, key: string): string => remote(rid)?.keys.find(k => k[0] === key)?.[1] ?? key;
export const ctlGroups23 = (): any[] => [[T('Aprendidos', 'Learned'), CAT.remotes.map(r => [r.id, 'remote', r.n, r.via.toUpperCase() + ' · ' + r.keys.length + ' ' + T('botones', 'buttons')])]];
export const keyGroups23 = (rid: string): any[] => [[null, (remote(rid)?.keys ?? []).map(([id, n, ic]) => [id, ic, n])]];

// —— The automation itself ———————————————————————————————————————————————
/* When (any of them starts it) → Only if (all / any / none, in groups) → Do (in order, with «if… / else…») */
export const W23: Record<string, [string, Names]> = { time: ['clock', ['A una hora', 'At a time']], sun: ['sunset23', ['Con el sol', 'With the sun']], state: ['state', ['Cambia un estado', 'A state changes']], num: ['gauge', ['Un valor pasa un límite', 'A value crosses a limit']] };
export const C23: Record<string, [string, Names]> = { state: ['state', ['Un estado', 'A state']], num: ['gauge', ['Un valor', 'A value']], time: ['clock', ['Un horario', 'A time range']], sun: ['sun', ['De día o de noche', 'Day or night']], group: ['group23', ['Un grupo', 'A group']] };
export const A23: Record<string, [string, Names]> = { key: ['remote', ['Botón de un control', 'A remote’s button']], svc: ['toggleIc', ['Un aparato', 'A device']], notify: ['bell', ['Avisar', 'Notify']], wait: ['clock', ['Esperar', 'Wait']], if: ['branch23', ['Si… / si no…', 'If… / else…']] };
export const OPS23 = (): [string, string][] => [['and', T('Todas', 'All')], ['or', T('Alguna', 'Any')], ['not', T('Ninguna', 'None')]];
export const JOIN23 = (op: string): string => (op === 'and' ? T('y', 'and') : op === 'or' ? T('o', 'or') : T('ni', 'nor'));
/* a new one starts with something that exists in this home */
const first = (f: (e: Ent) => boolean, prefer?: RegExp): Ent | undefined => (prefer && CAT.ents.find(e => f(e) && prefer.test(e.id))) || CAT.ents.find(f);
const firstState = () => first(e => e.k === 'state' && !!e.opts?.length, /^binary_sensor\./);
const firstNum = () => first(e => e.k === 'num', /^sensor\./);
export const newWhen23 = (k: string): any => {
  if (k === 'time') return { k, at: '07:00', days: [1, 2, 3, 4, 5] };
  if (k === 'sun') return { k, ev: 'sunset', min: 0, dir: 'before' };
  if (k === 'state') {
    const e = firstState();
    return { k, e: e?.id ?? '', to: e?.opts?.[0]?.[0] ?? 'on', for: 0 };
  }
  const e = firstNum();
  return { k, e: e?.id ?? '', op: 'above', v: Number.isFinite(e?.st) ? Math.round(e!.st) : 0, for: 0 };
};
export const newCond23 = (k: string): any => {
  if (k === 'state') {
    const e = first(e => e.k === 'state' && !!e.opts?.length, /^person\./) ?? firstState();
    return { k, e: e?.id ?? '', is: e?.opts?.[0]?.[0] ?? 'on', for: 0 };
  }
  if (k === 'num') {
    const e = firstNum();
    return { k, e: e?.id ?? '', op: 'above', v: Number.isFinite(e?.st) ? Math.round(e!.st) : 0 };
  }
  if (k === 'time') return { k, after: '08:00', before: '23:00', days: [0, 1, 2, 3, 4, 5, 6] };
  if (k === 'sun') return { k, is: 'night' };
  return { k, op: 'or', items: [] };
};
export const newAct23 = (k: string): any => {
  if (k === 'key') {
    const r = CAT.remotes[0];
    return { k, rid: r?.id ?? '', key: r?.keys[0]?.[0] ?? '' };
  }
  if (k === 'svc') {
    const e = first(e => !!e.svc);
    return { k, e: e?.id ?? '', svc: e ? svcList23(e.id)[0]?.[0] : '' };
  }
  if (k === 'notify') return { k, to: CAT.notify[0]?.id ?? 'hm', msg: '' };
  if (k === 'wait') return { k, min: 5 };
  return { k, cond: { op: 'and', items: [] }, then: [], else: [] };
};
export const at23 = (arr: any[], i: number, p: any): any[] => arr.map((x, j) => (j === i ? (typeof p === 'function' ? p(x) : { ...x, ...p }) : x));
export const hm23 = (s: string): number => {
  const [h, m] = String(s || '0:0')
    .split(':')
    .map(Number);
  return h! * 60 + (m || 0);
};
/* whether a condition is true right now, from the states Home Assistant has */
export function condNow23(c: any): boolean {
  if (c.k === 'group' || c.items) {
    const r = (c.items || []).map(condNow23);
    if (!r.length) return true;
    return c.op === 'or' ? r.some(Boolean) : c.op === 'not' ? !r.some(Boolean) : r.every(Boolean);
  }
  if (c.k === 'state') {
    const e = ent23(c.e);
    return !!e && String(e.st) === String(c.is);
  }
  if (c.k === 'num') {
    const e = ent23(c.e);
    return !!e && Number.isFinite(e.st) && (c.op === 'above' ? e.st > c.v : e.st < c.v);
  }
  if (c.k === 'time') {
    const d = new Date(),
      n = d.getHours() * 60 + d.getMinutes(),
      a = hm23(c.after),
      b = hm23(c.before);
    return (a <= b ? n >= a && n < b : n >= a || n < b) && c.days.includes(d.getDay());
  }
  if (c.k === 'sun') return ent23('sun.sun')?.st === (c.is === 'day' ? 'above_horizon' : 'below_horizon');
  return false;
}
export const DAYS23 = (): string[] => [T('D', 'S'), T('L', 'M'), T('M', 'T'), T('M', 'W'), T('J', 'T'), T('V', 'F'), T('S', 'S')];
export const daysText23 = (days: number[]): string =>
  days.length === 7 ? T('todos los días', 'every day') : days.join() === '1,2,3,4,5' ? T('de lunes a viernes', 'Monday to Friday') : days.join() === '0,6' ? T('sábados y domingos', 'weekends') : days.map(d => DAYS23()[d]).join(' ');
export function trigText20(w: any): string {
  if (w.k === 'time') return w.at + ' · ' + daysText23(w.days);
  if (w.k === 'sun') return (w.min ? w.min + ' min ' + (w.dir === 'before' ? T('antes de que', 'before the sun') : T('después de que', 'after the sun')) + ' ' : '') + (w.ev === 'sunrise' ? T('sale el sol', 'rises') : T('se pone el sol', 'sets'));
  if (w.k === 'state') return entName23(w.e) + ' › ' + stName23(w.e, w.to) + (w.for ? ' · ' + w.for + ' min' : '');
  if (w.k === 'num') return entName23(w.e) + ' ' + (w.op === 'above' ? T('más de', 'above') : T('menos de', 'below')) + ' ' + fmt19(w.v) + unit23(w.e) + (w.for ? ' · ' + w.for + ' min' : '');
  return T('Botón en Ahora', 'Button in Now');
}
export function condText23(c: any): string {
  if (c.items) return c.items.length ? c.items.map(condText23).join(' ' + JOIN23(c.op) + ' ') : T('siempre', 'always');
  if (c.k === 'state') return entName23(c.e) + ' ' + T('está', 'is') + ' ' + stName23(c.e, c.is);
  if (c.k === 'num') return entName23(c.e) + ' ' + (c.op === 'above' ? T('más de', 'above') : T('menos de', 'below')) + ' ' + fmt19(c.v) + unit23(c.e);
  if (c.k === 'time') return T('entre', 'between') + ' ' + c.after + ' ' + T('y', 'and') + ' ' + c.before;
  if (c.k === 'sun') return c.is === 'day' ? T('de día', 'daytime') : T('de noche', 'night-time');
  return '';
}
export function actText20(a: any): string {
  if (!a) return '';
  if (a.k === 'key') return remName23(a.rid) + ' › ' + keyName23(a.rid, a.key);
  if (a.k === 'svc') {
    const s = svcOf23(a.e, a.svc);
    const v = s?.[3];
    return entName23(a.e) + ' › ' + (s ? T(...s[1]) : a.svc) + (v ? ' ' + (v[1] === 'mode' ? stName23(a.e, a.val ?? '') : fmt19(a.val ?? v[4]) + (v[1] === '%' ? ' %' : v[1] ? ' ' + v[1] : '')) : '');
  }
  if (a.k === 'notify') return T('Avisar', 'Notify') + ' · ' + notifyName23(a.to) + (a.msg ? ' · «' + a.msg + '»' : '');
  if (a.k === 'wait') return T('Esperar', 'Wait') + ' ' + a.min + ' min';
  if (a.k === 'if') return T('Si', 'If') + ' ' + condText23(a.cond);
  return '';
}
/* the steps a run goes through now: an «if» takes the branch its conditions give right now */
export function flat23(acts: any[]): string[] {
  const out: string[] = [];
  (acts || []).forEach(a => {
    if (a.k === 'if') {
      const ok = condNow23(a.cond);
      out.push(T('Si', 'If') + ' ' + condText23(a.cond) + ' → ' + (ok ? T('sí', 'yes') : T('no', 'no')));
      out.push(...flat23(ok ? a.then : a.else));
    } else out.push(actText20(a));
  });
  return out;
}

// —— What is saved in Home Assistant (shown with «</>») ————————————————————
/** An automation as the editor keeps it. */
export interface Auto {
  id: string;
  name: string;
  when: any[];
  only: { op: string; items: any[] };
  acts: any[];
}
/** HomeManager leaves «Alert in Now» as a Home Assistant notification the card shows in Now. */
export const ALERT_PREFIX = 'homemanager:fail:';
const DOW23 = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const hhmmss23 = (m: number) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ':00';
const forHa23 = (m: number) => (m ? { for: { minutes: m } } : {});
function trigHa23(w: any, i: number): any {
  if (w.k === 'time') return { trigger: 'time', at: w.at + ':00', ...(w.days.length < 7 ? { id: 'hora_' + (i + 1) } : {}) };
  if (w.k === 'sun') return { trigger: 'sun', event: w.ev, ...(w.min ? { offset: (w.dir === 'before' ? '-' : '') + hhmmss23(w.min) } : {}) };
  if (w.k === 'state') return { trigger: 'state', entity_id: w.e, to: w.to, ...forHa23(w.for) };
  return { trigger: 'numeric_state', entity_id: w.e, [w.op]: w.v, ...forHa23(w.for) };
}
function condHa23(c: any): any {
  if (c.items) return { condition: c.op, conditions: c.items.map(condHa23) };
  if (c.k === 'state') return { condition: 'state', entity_id: c.e, state: c.is, ...forHa23(c.for) };
  if (c.k === 'num') return { condition: 'numeric_state', entity_id: c.e, [c.op]: c.v };
  if (c.k === 'time') return { condition: 'time', after: c.after + ':00', before: c.before + ':00', ...(c.days.length < 7 ? { weekday: c.days.map((d: number) => DOW23[d]) } : {}) };
  return { condition: 'state', entity_id: 'sun.sun', state: c.is === 'day' ? 'above_horizon' : 'below_horizon' };
}
function actHa23(a: any, u: Auto, n: { i: number }): any {
  if (a.k === 'key') return { action: 'button.press', target: { entity_id: a.key } };
  if (a.k === 'svc') {
    const s = svcOf23(a.e, a.svc);
    const v = s?.[3];
    return { action: svcDomain(a.e) + '.' + a.svc, target: { entity_id: a.e }, ...(v ? { data: { [v[0]]: v[0] === 'volume_level' ? (a.val ?? v[4]) / 100 : (a.val ?? v[4]) } } : {}) };
  }
  if (a.k === 'notify')
    return a.to === 'hm'
      ? { action: 'persistent_notification.create', data: { notification_id: ALERT_PREFIX + u.id + ':step' + ++n.i, title: u.name, message: a.msg || u.name } }
      : { action: a.to, data: { message: a.msg || u.name, title: u.name } };
  if (a.k === 'wait') return { delay: { minutes: a.min } };
  return { if: [condHa23(a.cond)], then: a.then.map((x: any) => actHa23(x, u, n)), ...(a.else.length ? { else: a.else.map((x: any) => actHa23(x, u, n)) } : {}) };
}
export function toHa23(u: Auto): any {
  const conds: any[] = [];
  const timed = u.when.map((w, i) => [w, i] as [any, number]).filter(([w]) => w.k === 'time' && w.days.length < 7);
  timed.forEach(([w, i]) => {
    const wd = { condition: 'time', weekday: w.days.map((d: number) => DOW23[d]) };
    conds.push(u.when.length === 1 ? wd : { condition: 'or', conditions: [{ condition: 'not', conditions: [{ condition: 'trigger', id: 'hora_' + (i + 1) }] }, wd] });
  });
  if (u.only.items.length) {
    if (u.only.op === 'and') conds.push(...u.only.items.map(condHa23));
    else conds.push(condHa23(u.only));
  }
  const n = { i: 0 };
  return { id: u.id, alias: u.name, mode: 'single', triggers: u.when.map(trigHa23), conditions: conds, actions: u.acts.map(a => actHa23(a, u, n)) };
}
/** What goes to Home Assistant: toHa23, plus the editor's own model to read it back. */
export function haConfig(u: Auto): any {
  const { id, name, when, only, acts } = u;
  return { ...toHa23(u), variables: { homemanager: { v: MODEL_VERSION, id, name, when, only, acts } } };
}
/** The editor's model back from what Home Assistant keeps; null for anything else. */
export function fromHa23(config: any): Auto | null {
  const m = config?.variables?.homemanager;
  if (!m || m.v !== MODEL_VERSION || typeof config.id !== 'string') return null;
  return {
    id: config.id,
    name: String(config.alias ?? m.name ?? ''),
    when: Array.isArray(m.when) ? m.when : [],
    only: m.only && Array.isArray(m.only.items) ? m.only : { op: 'and', items: [] },
    acts: Array.isArray(m.acts) ? m.acts : [],
  };
}
const ys23 = (s: any) => (typeof s !== 'string' ? String(s) : /^[A-Za-z_][\w.\- /]*$/.test(s) && !/^(on|off|yes|no|true|false)$/i.test(s) ? s : JSON.stringify(s));
export function yaml23(v: any, ind = 0): string {
  const p = ' '.repeat(ind);
  if (Array.isArray(v)) return v.length ? v.map(x => (x && typeof x === 'object' && !Array.isArray(x) ? p + '- ' + yaml23(x, ind + 2).trimStart() : p + '- ' + ys23(x))).join('\n') : p + '[]';
  if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => (x && typeof x === 'object' ? (Array.isArray(x) && !x.length ? p + k + ': []' : p + k + ':\n' + yaml23(x, ind + 2)) : p + k + ': ' + ys23(x))).join('\n');
  return p + ys23(v);
}
/** The icon its button in Now gets: how it starts. */
export const pinIcon23 = (u: Auto): string => ({ time: 'mdi:clock-outline', sun: 'mdi:weather-sunset', state: 'mdi:pulse', num: 'mdi:gauge' } as Record<string, string>)[u.when[0]?.k] ?? 'mdi:gesture-tap';
export const whenIc23 = (u: Auto): string => (u.when[0] ? W23[u.when[0].k]![0] : 'tap');

// —— Timers: «in 30 min, turn the air off». They run in Home Assistant (homemanager/timers/*), so
// they keep going with the app closed. A timer does one thing without a value: an action of a
// device («turn off», «close»), a scene or script, or a learned remote's button. ————————————————
export interface Timer {
  id: string;
  entity_id: string;
  service: string;
  data: Record<string, unknown>;
  minutes: number;
  end: string;
}
/** What the timer form holds: `dev` is an entity or `remote:<id>`; `key` its action or the button entity. */
export interface TimerPick {
  dev: string;
  key: string;
  min: number;
}
const REMOTE = 'remote:';
const timerSvcs = (id: string): Svc[] => svcList23(id).filter(s => !s[3] || s[0] === 'turn_on').map(s => [s[0], s[1], s[2]] as Svc);
export const timerDevGroups = (): any[] =>
  [
    ...entGroups23(e => !!e.svc && timerSvcs(e.id).length > 0),
    [T('Controles', 'Remotes'), CAT.remotes.filter(r => r.keys.length).map(r => [REMOTE + r.id, 'remote', r.n, r.via.toUpperCase()])],
  ].filter(g => g[1].length);
export const timerKeyGroups = (dev: string): any[] =>
  dev.startsWith(REMOTE) ? keyGroups23(dev.slice(REMOTE.length)) : [[null, timerSvcs(dev).map(s => [s[0], s[2], T(...s[1])])]];
/* a new timer starts on «turn off» (or a remote's power), as in the mockup */
export function timerPick(dev?: string, min = 30): TimerPick | null {
  const d = dev ?? timerDevGroups().flatMap(g => g[1])[0]?.[0];
  if (!d) return null;
  const keys: any[] = timerKeyGroups(d).flatMap(g => g[1]);
  const key = (keys.find(k => /turn_off|close_cover|return_to_base/.test(k[0]) || /^power|apag|off\b/i.test(k[2])) ?? keys[0])?.[0] ?? '';
  return { dev: d, key, min };
}
export const timerCall = (p: TimerPick): { entity_id: string; service: string; minutes: number } =>
  p.dev.startsWith(REMOTE) ? { entity_id: p.key, service: 'press', minutes: p.min } : { entity_id: p.dev, service: p.key, minutes: p.min };
/** [icon, device, what it does] of a running timer. */
export function timerLook(t: { entity_id: string; service: string }): [string, string, string] {
  for (const r of CAT.remotes) {
    const k = r.keys.find(x => x[0] === t.entity_id);
    if (k) return [k[2] || 'remote', r.n, k[1]];
  }
  const e = ent23(t.entity_id);
  const s = (SVC23[e?.svc ?? ''] ?? []).find(x => x[0] === t.service);
  return [e?.ic ?? 'clock', e?.n ?? t.entity_id, s ? T(...s[1]) : t.service];
}
export const minTx22 = (m: number): string => (m >= 60 ? (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) : Math.floor(m / 60) + ' h') : m + ' min');
/** Time left: minutes in Settings, minutes and seconds in Now. */
export function leftTx(end: string, seconds = false, now = Date.now()): string {
  const sec = Math.max(0, Math.round((Date.parse(end) - now) / 1000));
  const m = seconds ? Math.floor(sec / 60) : Math.round(sec / 60);
  if (m >= 60) return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  return seconds ? m + ':' + String(sec % 60).padStart(2, '0') : m + ' min';
}
