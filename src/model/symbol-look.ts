/** 0.15 (mockup v18, «Your home · Proposal»): how a symbol looks on the plan. One white circle
 * with a thin-line icon; around it, only what the device says now: a ring that fills, a number
 * inside, a small light (LED), a fill for a curtain, a glow for a light that is on, and a short
 * text under it. Each kind of device gets the mockup's look on its own; the «Data on the symbol»
 * list (F2) replaces it with the owner's choice. Words come out as Spanish keys: the card
 * translates them. Nothing here sends a command. */
import { finiteNumber, type ModelDevice, type ModelEntity, type ModelHass, type ModelRuntime } from './types.js';
import { readingInfo, indicatorColor, type Indicator } from './indicator.js';

export type LookKind =
  | 'clima'
  | 'cover'
  | 'door'
  | 'leak'
  | 'plant'
  | 'energy'
  | 'fan'
  | 'ac'
  | 'robot'
  | 'tv'
  | 'purifier'
  | 'light'
  | 'switch'
  | 'infra'
  | 'reading'
  | 'plain';

export interface SymbolLook {
  kind: LookKind;
  /** CSS background of the ring around the body: a conic fill, dashes when offline, or none. */
  ring: string | null;
  /** A number drawn inside the body instead of the icon (a temperature, a plant's moisture). */
  inner: { text: string; warm?: boolean } | null;
  /** The small light at the top right, with an optional digit (a fan's speed). */
  led: { color: string; text?: string } | null;
  /** How much of the body is covered from the top (a curtain that is closed), 0 to 100. */
  fill: number | null;
  /** The short text under the symbol, or beside it. `key` means a word the card translates. */
  tag: { text: string; key?: boolean; side?: boolean } | null;
  glow: boolean;
  /** The device is off or offline: a grey icon. */
  off: boolean;
  offline: boolean;
  /** A robot with its base inside the symbol. */
  dock: boolean;
  /** Home Assistant says it is on (or open, cleaning…): its «while on» animation plays. */
  active: boolean;
  /** Infrastructure: a small dot with its light. */
  small: boolean;
  /** The ring's colour when the owner chose a border. */
  border?: string;
  /** The icon's colour when the owner chose one. */
  iconColor?: string;
  /** A number bubble the owner chose (F2), apart from the alert count. */
  badge?: { text: string; color: string };
}

const GREEN = '#3F8F5F',
  ORANGE = '#D98B1F',
  RED = '#C0392B',
  BLUE = '#3F7FBF',
  HUMIDITY = '#3F8FBF',
  TEAL = '#3E9C9C',
  GREY = '#9AA59F',
  EMPTY = '#E3E7E1';
const DASHED = 'repeating-conic-gradient(#C7CEC9 0 6deg, transparent 6deg 12deg)';
const conic = (color: string, percent: number) =>
  `conic-gradient(${color} ${Math.round(Math.max(0, Math.min(100, percent)))}%, ${EMPTY} 0)`;

const missing = (state: string | undefined) => !state || state === 'unavailable' || state === 'unknown';

/** Readings of the same Home Assistant device, found once per registry. */
const siblingsCache = new WeakMap<object, Map<string, string[]>>();
function siblings(hass: ModelHass | undefined, entityId: string | null | undefined): string[] {
  if (!hass?.entities || !entityId) return [];
  const deviceId = hass.entities[entityId]?.device_id;
  if (!deviceId) return [];
  let byDevice = siblingsCache.get(hass.entities);
  if (!byDevice) {
    byDevice = new Map();
    for (const [id, entry] of Object.entries(hass.entities))
      if (entry?.device_id) byDevice.set(entry.device_id, [...(byDevice.get(entry.device_id) ?? []), id]);
    siblingsCache.set(hass.entities, byDevice);
  }
  return byDevice.get(deviceId) ?? [];
}
function readingsOf(device: ModelDevice, hass: ModelHass | undefined): ModelEntity[] {
  const ids = new Set<string>();
  if (device.bindings.entityId) ids.add(device.bindings.entityId);
  for (const id of device.bindings.readings ?? []) ids.add(id);
  for (const id of siblings(hass, device.bindings.entityId)) if (id.startsWith('sensor.')) ids.add(id);
  return [...ids].map(id => hass?.states[id]).filter((entity): entity is ModelEntity => !!entity);
}
const classOf = (entity: ModelEntity | undefined) => String(entity?.attributes?.device_class ?? '');

function language(hass: ModelHass | undefined): string {
  return hass?.locale?.language ?? hass?.language ?? 'en';
}
function format(hass: ModelHass | undefined, value: number, digits: number): string {
  try {
    return new Intl.NumberFormat(language(hass), { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(
      value,
    );
  } catch {
    return String(Math.round(value * 10 ** digits) / 10 ** digits);
  }
}
/** Watts as the mockup writes them: «926 W», «3.73 kW». */
export function wattsText(hass: ModelHass | undefined, watts: number): string {
  return Math.abs(watts) >= 1000 ? `${format(hass, watts / 1000, 2)} kW` : `${format(hass, Math.round(watts), 0)} W`;
}
function powerOf(entity: ModelEntity): number | null {
  const value = finiteNumber(entity.state);
  if (value === null) return null;
  const unit = String(entity.attributes?.unit_of_measurement ?? 'W');
  return unit === 'kW' ? value * 1000 : unit === 'W' ? value : null;
}

const ICON_KINDS: [RegExp, LookKind][] = [
  [/air-conditioner|hvac|snowflake/, 'ac'],
  [/air-purifier|air-filter|purifier/, 'purifier'],
  [/fan/, 'fan'],
  [/television|monitor|cast|speaker/, 'tv'],
  [/robot-vacuum|robot-mower|robot/, 'robot'],
  [/curtain|blinds|roller-shade|window-shutter/, 'cover'],
  [/door|window|gate|garage/, 'door'],
  [/water-alert|water-off|leak|pipe-leak/, 'leak'],
  [/flower|leaf|sprout|plant|cactus|tree/, 'plant'],
  [/meter-electric|lightning|flash|power-plug|transmission-tower|solar/, 'energy'],
  [/thermometer|water-percent|thermostat/, 'clima'],
  [/lightbulb|lamp|ceiling-light|floor-lamp|led-strip|light/, 'light'],
];

/** The kind of look: from Home Assistant first, then from the symbol's icon. */
export function lookKind(device: ModelDevice, hass?: ModelHass): LookKind {
  if (device.display.category === 'infrastructure' || device.display.archetype === 'infrastructure') return 'infra';
  const entityId = device.bindings.entityId ?? '';
  const entity = entityId ? hass?.states[entityId] : undefined;
  const domain = entityId.split('.')[0];
  const deviceClass = classOf(entity);
  const icon = device.display.icon ?? '';
  const byIcon = ICON_KINDS.find(([pattern]) => pattern.test(icon))?.[1];
  switch (domain) {
    case 'cover':
      return 'cover';
    case 'climate':
    case 'water_heater':
      return 'ac';
    case 'vacuum':
    case 'lawn_mower':
      return 'robot';
    case 'media_player':
      return 'tv';
    case 'light':
      return 'light';
    case 'fan':
      return byIcon === 'purifier' ? 'purifier' : 'fan';
    case 'switch':
    case 'input_boolean':
      return byIcon && ['fan', 'light', 'tv', 'ac', 'purifier'].includes(byIcon) ? byIcon : 'switch';
    case 'binary_sensor':
      if (deviceClass === 'moisture') return 'leak';
      if (['door', 'window', 'opening', 'garage_door'].includes(deviceClass)) return 'door';
      return byIcon === 'leak' || byIcon === 'door' ? byIcon : 'switch';
    case 'sensor':
      if (['temperature', 'humidity'].includes(deviceClass)) return 'clima';
      if (['power', 'energy', 'apparent_power', 'current'].includes(deviceClass)) return 'energy';
      if (byIcon === 'plant' || deviceClass === 'moisture') return 'plant';
      if (byIcon === 'energy') return 'energy';
      return byIcon === 'purifier' ? 'purifier' : 'reading';
  }
  if (domain) return byIcon ?? 'reading';
  return byIcon ?? 'plain';
}

function base(kind: LookKind): SymbolLook {
  return {
    kind,
    ring: null,
    inner: null,
    led: null,
    fill: null,
    tag: null,
    glow: false,
    off: false,
    offline: false,
    dock: false,
    small: false,
    active: false,
  };
}

/** The mockup's look for each kind, from what Home Assistant says now. */
export function symbolLook(device: ModelDevice, hass: ModelHass | undefined, runtime?: ModelRuntime): SymbolLook {
  const kind = lookKind(device, hass);
  const look = base(kind);
  const entity = device.bindings.entityId ? hass?.states[device.bindings.entityId] : undefined;
  const linked = !!entity || !!device.bindings.remoteId || !!device.bindings.irRemoteId;
  const state = runtime?.value && !missing(runtime.value) ? runtime.value : entity?.state;

  if (kind === 'infra') {
    look.small = true;
    look.led = { color: !entity ? GREY : entity.state === 'unavailable' ? RED : GREEN };
    look.offline = entity?.state === 'unavailable';
    return withIndicators(look, device, hass);
  }
  // A linked device that Home Assistant cannot reach, or whose entity is gone: dashes and «Offline».
  const gone = !!device.bindings.entityId && !entity && !device.bindings.remoteId && !device.bindings.irRemoteId;
  if ((entity && entity.state === 'unavailable') || gone) {
    look.ring = DASHED;
    look.tag = { text: 'Sin conexión', key: true };
    look.off = true;
    look.offline = true;
    return withIndicators(look, device, hass);
  }
  if (!linked) return withIndicators(look, device, hass);

  switch (kind) {
    case 'clima': {
      const readings = readingsOf(device, hass);
      const temperature = readings.find(item => classOf(item) === 'temperature' && !missing(item.state));
      const humidity = readings.find(item => classOf(item) === 'humidity' && !missing(item.state));
      const t = temperature ? finiteNumber(temperature.state) : null;
      const h = humidity ? finiteNumber(humidity.state) : null;
      if (h !== null) look.ring = conic(HUMIDITY, h);
      if (t !== null) look.inner = { text: `${format(hass, t, 1)}°`, warm: true };
      if (h !== null)
        look.tag = t !== null ? { text: `${format(hass, h, 0)} %`, side: true } : { text: `${format(hass, h, 0)} %` };
      break;
    }
    case 'cover': {
      const position = finiteNumber(entity?.attributes?.current_position);
      const open = position ?? (state === 'open' ? 100 : state === 'closed' ? 0 : null);
      if (open !== null) look.fill = 100 - Math.max(0, Math.min(100, open));
      look.tag =
        open === null
          ? null
          : open >= 100
            ? { text: 'Abierta', key: true }
            : open <= 0
              ? { text: 'Cerrada', key: true }
              : { text: `${format(hass, open, 0)} %` };
      break;
    }
    case 'door': {
      const isOpen = state === 'on' || state === 'open';
      look.led = { color: isOpen ? ORANGE : GREEN };
      look.tag = { text: isOpen ? 'Abierta' : 'Cerrada', key: true };
      break;
    }
    case 'leak': {
      const wet = state === 'on';
      look.led = { color: wet ? RED : GREEN };
      look.tag = { text: wet ? '¡Agua!' : 'Seco', key: true };
      break;
    }
    case 'plant': {
      const value = finiteNumber(state);
      if (value !== null) {
        look.ring = conic(ORANGE, value);
        look.inner = { text: format(hass, value, 0) };
      }
      break;
    }
    case 'energy': {
      const watts = entity ? powerOf(entity) : null;
      if (watts !== null) {
        look.ring = conic(ORANGE, (watts / 5000) * 100);
        look.tag = { text: wattsText(hass, watts) };
      }
      break;
    }
    case 'fan': {
      const on = state === 'on';
      const speed = finiteNumber(entity?.attributes?.percentage);
      const steps = finiteNumber(entity?.attributes?.percentage_step);
      look.off = !on;
      if (on)
        look.led = {
          color: TEAL,
          ...(speed !== null && steps ? { text: String(Math.max(1, Math.round(speed / steps))) } : {}),
        };
      break;
    }
    case 'ac': {
      const target = finiteNumber(entity?.attributes?.temperature);
      const on = !!state && state !== 'off';
      look.off = !on;
      if (on) look.led = { color: entity ? BLUE : GREEN };
      if (on && target !== null) look.tag = { text: `${format(hass, target, 1)}°` };
      break;
    }
    case 'robot': {
      const docked = state === 'docked';
      look.ring = conic(GREEN, finiteNumber(entity?.attributes?.battery_level) ?? 100);
      look.dock = true;
      look.tag = {
        text:
          state === 'cleaning'
            ? 'Limpiando'
            : state === 'returning'
              ? 'Volviendo'
              : state === 'paused'
                ? 'En pausa'
                : state === 'error'
                  ? 'Con error'
                  : docked
                    ? 'En la base'
                    : 'Quieto',
        key: true,
      };
      break;
    }
    case 'tv': {
      const on = !!state && !['off', 'standby'].includes(state);
      look.off = !on;
      const source = entity?.attributes?.source;
      if (on)
        look.tag =
          typeof source === 'string' && source ? { text: source.slice(0, 14) } : { text: 'Prendida', key: true };
      break;
    }
    case 'purifier': {
      const on = state === 'on';
      look.off = !on && device.bindings.entityId?.startsWith('fan.') === true;
      const value = finiteNumber(state);
      if (value !== null) {
        const unit = String(entity?.attributes?.unit_of_measurement ?? '');
        look.tag = { text: `${format(hass, value, 0)}${unit ? ` ${unit}` : ''}` };
      } else if (on) look.led = { color: GREEN };
      break;
    }
    case 'light': {
      const on = state === 'on';
      look.off = !on;
      look.glow = on;
      const brightness = finiteNumber(entity?.attributes?.brightness);
      if (on && brightness !== null) look.tag = { text: `${Math.round((brightness / 255) * 100)} %` };
      break;
    }
    case 'switch': {
      const on = state === 'on';
      look.led = on ? { color: GREEN } : null;
      look.off = !on;
      break;
    }
    case 'reading': {
      const value = finiteNumber(state);
      if (entity && !missing(state)) {
        const unit = String(entity.attributes?.unit_of_measurement ?? '');
        look.tag = {
          text: value !== null ? `${format(hass, value, 1)}${unit ? ` ${unit}` : ''}` : String(state).slice(0, 14),
        };
      }
      break;
    }
  }
  look.active = isActive(kind, state, entity);
  return withIndicators(look, device, hass);
}
function isActive(kind: LookKind, state: string | undefined, entity: ModelEntity | undefined): boolean {
  if (!state || missing(state)) return false;
  switch (kind) {
    case 'ac':
      return state !== 'off';
    case 'tv':
      return !['off', 'standby'].includes(state);
    case 'robot':
      return ['cleaning', 'returning'].includes(state);
    case 'cover':
      return state === 'opening' || state === 'closing';
    case 'purifier':
      return state === 'on' || (!!entity && entity.attributes?.percentage !== undefined && state !== 'off');
    default:
      return state === 'on';
  }
}

/** F2 «Data on the symbol»: when the owner chose what the symbol shows, that wins. */
function withIndicators(look: SymbolLook, device: ModelDevice, hass: ModelHass | undefined): SymbolLook {
  const list = ((device.display as { indicators?: Indicator[] }).indicators ?? []).filter(item => !item.hidden);
  if (!list.length || look.offline) return look;
  return {
    ...lookFromIndicators(list, hass, look.kind),
    glow: look.glow,
    off: look.off,
    dock: look.dock,
    active: look.active,
  };
}

/** What a list of «Data on the symbol» draws (also the sheet's live preview). */
export function lookFromIndicators(
  list: readonly Indicator[],
  hass: ModelHass | undefined,
  kind: LookKind = 'plain',
): SymbolLook {
  const next = base(kind);
  for (const indicator of list) {
    if (indicator.hidden) continue;
    const info = readingInfo(hass, indicator.entity, indicator.attribute);
    const { color } = indicatorColor(indicator, info);
    const entity = hass?.states[indicator.entity];
    const unit = info.unit === '°C' || info.unit === '°F' ? '°' : info.unit ? ` ${info.unit}` : '';
    const words =
      info.value === null
        ? '—'
        : typeof info.value === 'number'
          ? `${format(hass, info.value, Math.abs(info.value) >= 100 ? 0 : 1)}${unit}`
          : !indicator.attribute && entity && hass?.formatEntityState
            ? safeFormat(hass, entity)
            : String(info.value).replace(/_/g, ' ').slice(0, 14);
    const low = indicator.min ?? info.min ?? 0,
      high = indicator.max ?? info.max ?? 100;
    const percent =
      typeof info.value === 'number' && high > low
        ? ((info.value - low) / (high - low)) * 100
        : info.value === null
          ? 0
          : 100;
    switch (indicator.type) {
      case 'ring':
        next.ring = conic(color, percent);
        break;
      case 'fill':
        next.fill = Math.max(0, Math.min(100, 100 - percent));
        break;
      case 'border':
        next.border = color;
        break;
      case 'icon':
        next.iconColor = color;
        break;
      case 'led':
        next.led = { color };
        break;
      case 'badge':
        next.badge = { text: words.replace(/\s.*$/, '').slice(0, 4), color };
        break;
      case 'text':
      case 'number': {
        const place = indicator.position ?? 's';
        if (place === 'c') next.inner = { text: words.replace(/\s%$/, '%').slice(0, 6) };
        else if (place === 'e' || place === 'tr' || place === 'br') next.tag = { text: words, side: true };
        else next.tag = { text: words };
        break;
      }
    }
  }
  return next;
}
function safeFormat(hass: ModelHass, entity: ModelEntity): string {
  try {
    return String(hass.formatEntityState!(entity)).slice(0, 14);
  } catch {
    return entity.state.slice(0, 14);
  }
}

/** The look each kind starts with, as a list the owner can change (the sheet's starting point). */
export function autoIndicators(device: ModelDevice, hass: ModelHass | undefined): Indicator[] {
  const kind = lookKind(device, hass);
  const id = device.bindings.entityId;
  if (!id || !hass?.states[id]) return [];
  const attributes = hass.states[id].attributes ?? {};
  const idOf = (cls: string) => {
    const ids = [id, ...(device.bindings.readings ?? []), ...siblings(hass, id)];
    return ids.find(item => classOf(hass.states[item]) === cls);
  };
  switch (kind) {
    case 'clima': {
      const t = idOf('temperature');
      const h = idOf('humidity');
      const list: Indicator[] = [];
      if (h) list.push({ type: 'ring', entity: h, min: 0, max: 100, fill: HUMIDITY, empty: EMPTY });
      if (t) list.push({ type: 'text', entity: t, position: 'c' });
      if (h) list.push({ type: 'text', entity: h, position: t ? 'e' : 's' });
      return list;
    }
    case 'plant':
      return [
        { type: 'ring', entity: id, min: 0, max: 100, fill: ORANGE, empty: EMPTY },
        { type: 'text', entity: id, position: 'c' },
      ];
    case 'energy':
      return [
        { type: 'ring', entity: id, min: 0, max: 5000, fill: ORANGE, empty: EMPTY },
        { type: 'text', entity: id, position: 's' },
      ];
    case 'door':
      return [
        { type: 'led', entity: id, states: { on: ORANGE, off: GREEN } },
        { type: 'text', entity: id, position: 's' },
      ];
    case 'leak':
      return [
        { type: 'led', entity: id, states: { on: RED, off: GREEN } },
        { type: 'text', entity: id, position: 's' },
      ];
    case 'cover':
      return attributes.current_position !== undefined
        ? [
            { type: 'fill', entity: id, attribute: 'current_position', min: 0, max: 100 },
            { type: 'text', entity: id, position: 's' },
          ]
        : [{ type: 'text', entity: id, position: 's' }];
    case 'ac': {
      const list: Indicator[] = [
        {
          type: 'led',
          entity: id,
          states: { off: GREY, cool: BLUE, heat: ORANGE, auto: GREEN, heat_cool: GREEN, dry: TEAL, fan_only: TEAL },
        },
      ];
      if (attributes.temperature !== undefined)
        list.push({ type: 'text', entity: id, attribute: 'temperature', position: 's' });
      return list;
    }
    case 'fan':
      return [{ type: 'led', entity: id, states: { on: TEAL, off: GREY } }];
    case 'switch':
      return [{ type: 'led', entity: id, states: { on: GREEN, off: GREY } }];
    case 'robot': {
      const list: Indicator[] = [];
      if (attributes.battery_level !== undefined)
        list.push({
          type: 'ring',
          entity: id,
          attribute: 'battery_level',
          min: 0,
          max: 100,
          fill: GREEN,
          empty: EMPTY,
        });
      list.push({ type: 'text', entity: id, position: 's' });
      return list;
    }
    case 'light':
      return attributes.brightness !== undefined
        ? [{ type: 'text', entity: id, attribute: 'brightness', position: 's' }]
        : [];
    case 'tv':
    case 'purifier':
    case 'reading':
      return [{ type: 'text', entity: id, position: 's' }];
  }
  return [];
}
