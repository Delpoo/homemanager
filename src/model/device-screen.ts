import { alertsOf, type AlertContext, type DeviceAlert } from './alerts.js';
import { bindingIssues, deviceCatalog, usefulEntity, type CatalogReading } from './device-catalog.js';
import { entityControls, type Control } from './control-capabilities.js';
import { deviceName, nameWord, personName, readingName, stateName } from './names.js';
import { formattedValue } from './symbol-spec.js';
import { readingChannel, isDailyReading } from './reading-channel.js';
import type { ActivityEntry } from './activity.js';
import type { ModelDevice, ModelEntity, ModelHass } from './types.js';

export interface ChannelReading {
  name: string;
  now: string;
  today: string;
  watts: number | null;
  entityIds: string[];
}
export interface SummaryReading extends CatalogReading {
  summaryLabel?: 'Ahora' | 'Hoy';
}
export interface DeviceScreen {
  id: string;
  registryId: string | null;
  name: string;
  icon: string;
  room: string;
  age: number | null;
  /** `estimated`: HA assumes the state (IR/RF); what was sent is not shown as confirmed. */
  health: 'online' | 'estimated' | 'unavailable' | 'unknown';
  values: SummaryReading[];
  readings: CatalogReading[];
  readingGroups: { name: string; readings: CatalogReading[] }[];
  channels: ChannelReading[];
  controls: Control[];
  /** `tap`: the symbol's own action, shown as «Run action». */
  actions: { id: string; label: string; tap?: boolean }[];
  alerts: DeviceAlert[];
  diagnosis: { name: string; value: string }[];
  issues: string[];
  activity: { message: string; detail: string; reason?: string; at: number; tone: string }[];
}
export function friendlyState(entity: ModelEntity | undefined, hass?: ModelHass): string {
  if (!entity) return nameWord('unknown', hass);
  if (['unknown', 'unavailable'].includes(entity.state)) return stateName(entity.state, hass);
  return personName(formattedValue(entity, hass), nameWord('unknown', hass));
}

/** Registry membership is evidence. An old plan can consult its primary entity's device without rewriting it. */
export function deviceScreen(
  device: ModelDevice,
  hass: ModelHass | undefined,
  rooms: readonly { id: string; label: string }[],
  now: number,
  activity: readonly ActivityEntry[] = [],
  panels: Record<string, { controls: readonly { actionId: string; label: string }[] }> = {},
  context: AlertContext = {},
  baseRules?: import('./base-rules.js').BaseRules,
): DeviceScreen {
  const primary = device.bindings.entityId;
  const rawEntity = primary ? hass?.states[primary] : undefined;
  const inferred = primary ? hass?.entities?.[primary]?.device_id : null;
  const registryId = device.bindings.deviceId ?? inferred ?? null;
  const entity =
    primary && usefulEntity(primary, hass) && (!device.bindings.deviceId || inferred === device.bindings.deviceId)
      ? rawEntity
      : undefined;
  const catalog = registryId ? deviceCatalog(hass, [], undefined, registryId)[0] : undefined;
  const reading = (id: string): CatalogReading => ({
    entityId: id,
    name: readingName(id, hass),
    value: friendlyState(hass?.states[id], hass),
    deviceClass: String(hass?.states[id]?.attributes?.device_class ?? ''),
    areaId: null,
    icon: device.display.icon,
  });
  const all =
    // A device's current options (a mode, say) stay readable; they are also its actions (#91, #96).
    catalog?.readings
      .concat(catalog.actions.filter(item => /^(?:select|number|input_select|input_number)\./.test(item.entityId)))
      .map(item => ({ ...item, value: friendlyState(hass?.states[item.entityId], hass) })) ??
    (primary && usefulEntity(primary, hass) && (!registryId || inferred === registryId) ? [reading(primary)] : []);
  const channels = new Map<number, ChannelReading>();
  const channelIds = new Set<string>();
  for (const item of all) {
    const match = readingChannel(item.name, item.deviceClass);
    if (!match || (item.deviceClass === 'energy' && !isDailyReading(item.name))) continue;
    const index = match.index;
    const row = channels.get(index) ?? {
      name: `${nameWord('channel', hass)} ${index}`,
      now: '—',
      today: '—',
      watts: null,
      entityIds: [],
    };
    if (item.deviceClass === 'power') {
      if (row.entityIds.some(id => all.find(reading => reading.entityId === id)?.deviceClass === 'power')) continue;
      row.now = item.value;
      const state = hass?.states[item.entityId];
      const number = Number(state?.state);
      const factor = { W: 1, kW: 1000, mW: 0.001, MW: 1000000 }[String(state?.attributes?.unit_of_measurement)] as
        | number
        | undefined;
      row.watts =
        state && state.state.trim() && Number.isFinite(number) && factor !== undefined ? number * factor : null;
    } else {
      if (row.entityIds.some(id => all.find(reading => reading.entityId === id)?.deviceClass === 'energy')) continue;
      row.today = item.value;
    }
    row.entityIds.push(item.entityId);
    channels.set(index, row);
    channelIds.add(item.entityId);
  }
  const capabilities = entityControls(
    primary ?? '',
    entity,
    primary?.startsWith('script.') ? hass?.services?.script?.[primary.slice(7)]?.fields : undefined,
  );
  const summary = all.filter(
    item =>
      !channelIds.has(item.entityId) &&
      !(item.entityId === primary && capabilities.some(control => control.kind !== 'reading')),
  );
  const bigValues = summary.filter(
    item => item.entityId === primary || ['sensor', 'binary_sensor'].includes(item.entityId.split('.')[0]),
  );
  const selected = [primary, ...(device.bindings.readings ?? [])].filter((id): id is string => !!id);
  const preferred = selected
    .map(id => all.find(item => item.entityId === id && (summary.includes(item) || channelIds.has(item.entityId))))
    .filter((item): item is CatalogReading => !!item);
  const meter = ['power', 'energy'].includes(String(entity?.attributes?.device_class));
  const headline = meter
    ? [
        summary.find(item => item.deviceClass === 'power' && !readingChannel(item.name, item.deviceClass)),
        summary.find(
          item =>
            item.deviceClass === 'energy' && isDailyReading(item.name) && !readingChannel(item.name, item.deviceClass),
        ),
        summary.find(item => item.deviceClass === 'voltage'),
      ].filter((item): item is CatalogReading => !!item && !readingChannel(item.name, item.deviceClass))
    : [];
  const ordered = [...headline, ...preferred.filter(item => !channelIds.has(item.entityId)), ...bigValues];
  const values: SummaryReading[] = [...new Set(ordered)].slice(0, 3).map(item => ({
    ...item,
    ...(meter && item.deviceClass === 'power' && !readingChannel(item.name, item.deviceClass)
      ? { summaryLabel: 'Ahora' as const }
      : meter && item.deviceClass === 'energy' && isDailyReading(item.name)
        ? { summaryLabel: 'Hoy' as const }
        : {}),
  }));
  const remaining = summary.filter(item => !values.some(value => value.entityId === item.entityId));
  const readingGroups = new Map<string, CatalogReading[]>();
  for (const item of remaining)
    readingGroups.set(item.deviceClass, [...(readingGroups.get(item.deviceClass) ?? []), item]);
  const stamps = [entity?.last_updated, entity?.last_changed]
    .map(value => Date.parse(value ?? ''))
    .filter(Number.isFinite);
  const stamp = stamps[0];
  const estimated = entity?.attributes?.assumed_state === true;
  const controls = capabilities
    .filter(control => control.kind !== 'reading')
    .map(control => ({
      ...control,
      // An assumed on/off, mode or speed is only the last command: nothing is marked as current.
      ...(estimated && ['toggle', 'select', 'steps'].includes(control.kind) ? { value: null } : {}),
      label: personName(control.label),
      // A button entity says which one it is ("Deep", "Standard"), not "Press".
      ...(control.kind === 'buttons' && control.id === 'press' && primary?.startsWith('button.')
        ? { buttons: control.buttons.map(button => ({ ...button, label: readingName(primary, hass) || button.label })) }
        : {}),
      ...(control.kind === 'select'
        ? {
            options: control.options.map(option => ({
              ...option,
              label: stateName(option.value, hass),
            })),
          }
        : {}),
    }));
  controls.sort(
    (a, b) =>
      (a.kind === 'stepper' ? -2 : a.id === 'hvac' ? -1 : 0) - (b.kind === 'stepper' ? -2 : b.id === 'hvac' ? -1 : 0),
  );
  const diagnosis = Object.entries(hass?.entities ?? {})
    .filter(
      ([id, entry]) =>
        !!registryId &&
        entry.device_id === registryId &&
        entry.entity_category === 'diagnostic' &&
        !entry.hidden &&
        !entry.hidden_by &&
        !entry.disabled &&
        !entry.disabled_by &&
        !!hass?.states[id],
    )
    .map(([id]) => ({ name: readingName(id, hass), value: friendlyState(hass?.states[id], hass) }));
  return {
    id: device.id,
    registryId,
    name: personName(
      device.display.label,
      registryId ? deviceName(hass?.devices?.[registryId], hass) : nameWord('device', hass),
    ),
    icon: device.display.icon,
    room: personName(rooms.find(room => room.id === device.roomId)?.label),
    age: Number.isFinite(stamp) && Number.isFinite(now) ? Math.max(0, now - stamp) : null,
    health:
      !entity || entity.state === 'unknown'
        ? 'unknown'
        : entity.state === 'unavailable'
          ? 'unavailable'
          : estimated
            ? 'estimated'
            : 'online',
    values,
    readings: remaining,
    readingGroups: [...readingGroups].map(([deviceClass, readings]) => ({
      name: nameWord(deviceClass || 'reading', hass),
      readings,
    })),
    channels: [...channels.entries()].sort(([a], [b]) => a - b).map(([, row]) => row),
    controls,
    actions: [
      ...(panels[device.bindings.advancedPopupId ?? '']?.controls ?? []).map(control => ({
        id: control.actionId,
        label: personName(control.label, 'Acción'),
      })),
      // 0.15 (P9): a tap opens the screen, so a symbol whose only action is its tap keeps it here.
      ...(device.bindings.primaryAction &&
      !(panels[device.bindings.advancedPopupId ?? '']?.controls ?? []).some(
        control => control.actionId === device.bindings.primaryAction,
      )
        ? [{ id: device.bindings.primaryAction, label: device.display.label, tap: true }]
        : []),
    ],
    alerts: alertsOf(device, hass, now, context, baseRules),
    diagnosis,
    issues: bindingIssues(device.bindings, hass).map(issue => issue.code),
    activity: activity
      .filter(entry => entry.deviceId === device.id)
      .slice(-50)
      .reverse()
      .map(entry => ({
        message: entry.message,
        ...(entry.status === 'error' && entry.detail ? { reason: entry.detail } : {}),
        detail: [entry.actionLabel, entry.value, entry.status === 'error' ? undefined : entry.detail]
          .filter(Boolean)
          .map(value => personName(value))
          .join(' · '),
        at: entry.updatedAt,
        tone: entry.tone,
      })),
  };
}
