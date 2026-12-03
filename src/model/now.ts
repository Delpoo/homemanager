import { alertsOf, type AlertContext, type DeviceAlert } from './alerts.js';
import { archetypeOf, activeStateOf } from './archetype.js';
import { deviceScreen, friendlyState } from './device-screen.js';
import { personName } from './names.js';
import { entityOf, finiteNumber, type ModelDevice, type ModelHass, type ModelRuntime } from './types.js';
import { lookKind, wattsText } from './symbol-look.js';
import { entityControls, type Command } from './control-capabilities.js';

export interface NowRow {
  id: string;
  name: string;
  detail?: string;
  value?: string;
  icon: string;
  off?: Command;
  tone?: 'alert' | 'warning';
  /** HA assumes the value (IR/RF): it is the last command, not a reading. */
  estimated?: boolean;
  alert?: DeviceAlert;
  /** 0.15 (mockup v18): what the Now cards draw apart from the row's text. */
  deviceName?: string;
  temp?: string;
  humidity?: string;
  /** The readings behind temp and humidity, for whatever shows them live. */
  tempId?: string;
  humidityId?: string;
  watts?: number | null;
  entityId?: string;
  roomless?: boolean;
}
export interface NowSection {
  id: 'alerts' | 'climate' | 'active' | 'energy';
  title: string;
  rows: NowRow[];
}
/** A power reading in watts, whatever unit Home Assistant gives (W or kW); null for energy totals. */
function wattsOf(entity: { state: string; attributes?: Record<string, unknown> } | undefined, deviceClass: string) {
  if (!entity || deviceClass !== 'power') return null;
  const value = Number(entity.state);
  if (!Number.isFinite(value)) return null;
  return String(entity.attributes?.unit_of_measurement ?? 'W').toLowerCase() === 'kw' ? value * 1000 : value;
}
/** Only placed devices contribute. No invented rooms, duplicate totals, or implied physical confirmation. */
export function nowSections(
  devices: readonly ModelDevice[],
  rooms: readonly { id: string; label: string }[],
  hass: ModelHass | undefined,
  now: number,
  roomId: string | null = null,
  runtime: Record<string, ModelRuntime> = {},
  context: AlertContext = {},
  baseRules?: import('./base-rules.js').BaseRules,
): NowSection[] {
  const sections: NowSection[] = [
    { id: 'alerts', title: 'Alertas', rows: [] },
    { id: 'climate', title: 'Clima', rows: [] },
    { id: 'active', title: 'Activos', rows: [] },
    { id: 'energy', title: 'Energía', rows: [] },
  ];
  const climate = new Map<string, NowRow>();
  const climateRank = new Map<string, number>();
  const energy = new Set<string>();
  for (const device of devices.filter(item => !roomId || item.roomId === roomId)) {
    const room = personName(rooms.find(item => item.id === device.roomId)?.label);
    const screen = deviceScreen(device, hass, rooms, now, [], {}, context, baseRules);
    const base = { id: device.id, name: screen.name, icon: screen.icon };
    for (const alert of alertsOf(device, hass, now, context, baseRules))
      sections[0].rows.push({
        ...base,
        name: alert.message,
        alert,
        tone: alert.level === 'critical' ? 'alert' : 'warning',
        detail: [screen.name, room].filter(Boolean).join(' · '),
        deviceName: screen.name,
      });
    // Only what a sensor measures: a setting (a «comfort» limit is a number with a temperature class) or a
    // diagnostic reading never stands for the room.
    const measured = (item: { entityId: string }) =>
      item.entityId.startsWith('sensor.') && !hass?.entities?.[item.entityId]?.entity_category;
    const all = screen.values.concat(screen.readings).filter(measured);
    const temp = all.find(item => item.deviceClass === 'temperature');
    const humidity = all.find(item => item.deviceClass === 'humidity');
    const roomKey = device.roomId ?? device.id;
    // 0.15 (mockup v18): short and rounded, «23.5°» and «48 %»; «—» when it cannot be read.
    const short = (entityId: string, digits: number, unit: string) => {
      const number = finiteNumber(hass?.states[entityId]?.state);
      if (number === null) return '—';
      try {
        return `${new Intl.NumberFormat(hass?.locale?.language ?? hass?.language ?? 'en', { maximumFractionDigits: digits }).format(number)}${unit}`;
      } catch {
        return `${number.toFixed(digits)}${unit}`;
      }
    };
    // A space's climate is what measures its air: a climate sensor first, then an air conditioner,
    // a purifier or a fan, then anything else. A plant's soil, an energy meter's or a bridge's own
    // temperature never stand for the room.
    const look = lookKind(device, hass);
    const rank = ['plant', 'energy', 'infra'].includes(look)
      ? null
      : (({ clima: 0, ac: 1, purifier: 2, fan: 2 } as Record<string, number>)[look] ?? 3);
    if (temp && rank !== null && rank < (climateRank.get(roomKey) ?? Infinity)) {
      climateRank.set(roomKey, rank);
      const t = short(temp.entityId, 1, '°');
      const h = humidity ? short(humidity.entityId, 0, ' %') : '';
      climate.set(roomKey, {
        ...base,
        name: room || screen.name,
        value: [t, h].filter(Boolean).join(' · '),
        icon: 'mdi:thermometer',
        temp: t,
        tempId: temp.entityId,
        ...(humidity ? { humidity: h, humidityId: humidity.entityId } : {}),
      });
    }
    const entity = entityOf(device, hass);
    const archetype = archetypeOf(device, hass);
    // Read the adapter's runtime source when it exists: sender activity is never substituted for measured state.
    const observed = runtime[device.id];
    const value = observed?.confidence === 'confirmed' ? observed.value : (entity?.state ?? 'unknown');
    if (['actuator', 'equipment'].includes(archetype) && activeStateOf(device, value)) {
      const toggle = entityControls(device.bindings.entityId ?? '', entity).find(
        control => control.kind === 'toggle' && control.id === 'power',
      );
      sections[2].rows.push({
        ...base,
        detail: room,
        value: friendlyState({ ...entity, state: value }, hass),
        ...(observed?.confidence !== 'confirmed' && entity?.attributes?.assumed_state === true
          ? { estimated: true }
          : {}),
        ...(toggle?.kind === 'toggle' ? { off: toggle.off } : {}),
      });
    }
    const meterKey = screen.registryId ?? device.bindings.entityId ?? device.id;
    const power =
      screen.values.concat(screen.readings).find(item => item.deviceClass === 'power') ??
      screen.values.concat(screen.readings).find(item => item.deviceClass === 'energy');
    if (power && !energy.has(meterKey)) {
      energy.add(meterKey);
      sections[3].rows.push({
        ...base,
        detail: room,
        value: (() => {
          const watts = wattsOf(hass?.states[power.entityId], power.deviceClass);
          return watts === null ? power.value : wattsText(hass, watts);
        })(),
        watts: wattsOf(hass?.states[power.entityId], power.deviceClass),
        entityId: power.entityId,
        roomless: !device.roomId,
      });
    }
  }
  sections[1].rows = [...climate.values()];
  return sections.filter(section => section.rows.length);
}
