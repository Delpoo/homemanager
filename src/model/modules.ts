import { categoryOf, sectionsOf } from './category.js';
import { deviceActions } from './device-actions.js';
import type { ModelDevice, ModelHass } from './types.js';

/** 0.15 (mockup v18): Device, Indicators, Alerts, Gestures and Controls. «Beside the symbol» (P12)
 * and «Advanced panel» (F6) are gone; their ids stay only so old saved lists still read. */
export type ModuleId = 'device' | 'indicators' | 'gestures' | 'control' | 'pinned' | 'native' | 'rules';
export const MODULES: readonly ModuleId[] = ['device', 'indicators', 'rules', 'gestures', 'control'];
export const MODULE_LABELS: Record<ModuleId, string> = {
  device: 'Dispositivo',
  indicators: 'Indicadores',
  gestures: 'Gestos',
  control: 'Control',
  pinned: 'Junto al símbolo',
  native: 'Panel avanzado',
  rules: 'Alertas',
};

/** Legacy categories suggest initial blocks only. Reading never mutates the plan. */
export function modulesOf(device: ModelDevice, hass?: ModelHass): ModuleId[] {
  if (device.display.modules) return device.display.modules.filter(id => MODULES.includes(id));
  const sections = sectionsOf(categoryOf(device, hass));
  const found = new Set<ModuleId>(['device', 'gestures', 'rules']);
  if (sections.show || device.display.show === 'value' || device.display.show === 'both') found.add('indicators');
  if (
    sections.controls ||
    device.bindings.controls?.length ||
    device.bindings.remoteId ||
    device.bindings.irRemoteId ||
    device.display.attached?.length
  )
    found.add('control');
  return MODULES.filter(id => found.has(id));
}

/** No category gates a capability. Dependencies are explained, never hidden. */
export function moduleChoices(device: ModelDevice, hass?: ModelHass) {
  const present = modulesOf(device, hass);
  return MODULES.map(id => ({
    id,
    present: present.includes(id),
    // A device with programs or actions needs no designed control first (#96).
    reason:
      id === 'pinned' &&
      !device.bindings.controls?.length &&
      !device.bindings.remoteId &&
      !device.bindings.irRemoteId &&
      !deviceActions(device, hass).length
        ? 'Necesita un control'
        : null,
  }));
}
