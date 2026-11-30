import { t } from '../i18n/index.js';
import type { DrawableRemote } from '../rf/layout.js';
import type { ControlPiece } from '../model/control-layout.js';
import { commandFor, entityControls, type Command, type Control } from '../model/control-capabilities.js';
import type { ModelEntity } from '../model/types.js';

/** 0.15 (mockup v18): a Home Assistant device's full control as pieces of a control, so they
 * go on the plan next to its symbol like a learned remote's. Each key names the control and the
 * value it sends («ha|mode|cool»); what is sent is worked out again from the live entity when it
 * is pressed, and the adapter checks it like any other command. */

const REF = 'ha|';
/** Readings of the pieces: one made-up entity per control, never sent anywhere. */
const READ = 'homemanager_ha.';
const MAX_LEVELS = 31;

type Reading = { state: string; attributes?: Record<string, unknown> };

const ref = (control: string, value: string | number) => `${REF}${control}|${value}`;
const round = (value: number) => Number(value.toFixed(2));

/** The levels of a range: its own step, or a coarser one when there would be too many keys. */
function levels(control: { min: number; max: number; step: number }): { min: number; max: number; step: number } {
  let step = control.step > 0 ? control.step : 1;
  if ((control.max - control.min) / step + 1 > MAX_LEVELS) step = Math.ceil((control.max - control.min) / (MAX_LEVELS - 1));
  return { min: control.min, max: round(control.min + Math.floor((control.max - control.min) / step) * step), step };
}

const ICONS: Record<string, string> = {
  power: 'mdi:power',
  temperature: 'mdi:thermometer',
  hvac_mode: 'mdi:snowflake',
  fan_mode: 'mdi:fan',
  swing_mode: 'mdi:arrow-oscillating',
  preset_mode: 'mdi:star-outline',
  brightness: 'mdi:brightness-6',
  'color-temp': 'mdi:thermometer',
  colors: 'mdi:palette-outline',
  scenes: 'mdi:palette-swatch-outline',
  position: 'mdi:window-shutter',
  volume: 'mdi:volume-high',
  source: 'mdi:import',
  percentage: 'mdi:fan',
};
const iconOf = (control: Control) => ICONS[control.id] ?? (control.kind === 'toggle' ? 'mdi:power' : 'mdi:tune-variant');

export function haPieces(entityId: string, entity: ModelEntity | undefined): { remote: DrawableRemote; controls: Control[] } | null {
  if (!entity) return null;
  const controls = entityControls(entityId, entity).filter(control => control.kind !== 'script');
  const layout: ControlPiece[] = [];
  const buttons: DrawableRemote['buttons'] = [];
  const add = (id: string, name: string, icon: string | null = null) => {
    buttons.push({ id, name, icon, fingerprint: '' } as DrawableRemote['buttons'][number]);
    return id;
  };
  let y = 0;
  const piece = (fields: Partial<ControlPiece> & Pick<ControlPiece, 'id' | 'type' | 'buttons'>) => {
    const h = fields.h ?? 1;
    layout.push({ x: 0, y, w: 4, h, label: null, icon: null, ...fields });
    y += h;
  };
  for (const control of controls) {
    const reading = `${READ}${control.id}`;
    const label = control.kind === 'toggle' && control.id === 'power' ? t('Prender y apagar') : t(control.label);
    switch (control.kind) {
      case 'toggle':
        piece({
          id: `ha-${control.id}`,
          type: 'toggle',
          buttons: [add(ref(control.id, 'on'), t('Encender'), 'mdi:power'), add(ref(control.id, 'off'), t('Apagar'), 'mdi:power')],
          label,
          icon: iconOf(control),
          reading,
        });
        break;
      case 'range':
      case 'stepper': {
        const values = levels(control);
        const unit = control.unit === '°C' || control.unit === '°F' ? '°' : control.unit;
        const keys = Array.from({ length: Math.round((values.max - values.min) / values.step) + 1 }, (_, i) => {
          const value = round(values.min + i * values.step);
          return add(ref(control.id, value), `${label} ${value}${unit}`);
        });
        piece({
          id: `ha-${control.id}`,
          type: control.kind === 'range' && control.unit === '%' ? 'slider' : 'updown',
          buttons: keys,
          label,
          icon: iconOf(control),
          values: { ...values, unit },
          sendBy: 'level',
          display: 'value',
          reading,
        });
        break;
      }
      case 'steps': {
        const first = control.off ? 0 : 1;
        piece({
          id: `ha-${control.id}`,
          type: 'steps',
          buttons: Array.from({ length: control.count - first + 1 }, (_, i) =>
            add(ref(control.id, first + i), `${label} ${first + i}`),
          ),
          label,
          icon: iconOf(control),
          values: { min: first, max: control.count, step: 1 },
          sendBy: 'level',
          reading,
        });
        break;
      }
      case 'select':
        piece({
          id: `ha-${control.id}`,
          type: 'modes',
          buttons: control.options.map(option => add(ref(control.id, option.value), t(option.label))),
          options: control.options.map(option => ({ label: t(option.label) })),
          label,
          icon: iconOf(control),
          display: control.options.length > 5 ? 'list' : undefined,
          reading,
        });
        break;
      case 'buttons':
        piece({
          id: `ha-${control.id}`,
          type: 'modes',
          buttons: control.buttons.map(button =>
            add(ref(control.id, button.id), t(button.label), button.icon.startsWith('mdi:') ? button.icon : null),
          ),
          options: control.buttons.map(button => ({ label: t(button.label) })),
          label,
          icon: iconOf(control),
        });
        break;
      case 'reading':
        piece({ id: `ha-${control.id}`, type: 'indicator', buttons: [], label, icon: null, reading });
        break;
    }
  }
  // A climate device also shows the room's temperature, as a value and as a chart.
  if (typeof entity.attributes?.current_temperature === 'number') {
    piece({
      id: 'ha-current',
      type: 'indicator',
      buttons: [],
      label: t('Temperatura del ambiente'),
      icon: 'mdi:thermometer',
      reading: entityId,
      attribute: 'current_temperature',
      chart: { unit: '°' },
    });
    piece({
      id: 'ha-chart',
      type: 'graph',
      buttons: [],
      label: t('Gráfica'),
      icon: 'mdi:chart-line',
      reading: entityId,
      attribute: 'current_temperature',
      period: '24h',
      h: 2,
    });
  }
  if (!layout.length) return null;
  return { remote: { id: entityId, buttons, parts: [], layout }, controls };
}

/** What the pieces read: the value of each control, as its piece expects it. */
export function haReadings(controls: Control[]): Record<string, Reading> {
  const out: Record<string, Reading> = {};
  for (const control of controls) {
    const key = `${READ}${control.id}`;
    if (control.kind === 'toggle') out[key] = { state: control.value === null ? 'unknown' : control.value ? 'on' : 'off' };
    else if (control.kind === 'range' || control.kind === 'stepper' || control.kind === 'steps')
      out[key] = { state: control.value === null ? '' : String(control.value) };
    else if (control.kind === 'select') {
      const chosen = control.options.find(option => option.value === control.value);
      out[key] = { state: chosen ? t(chosen.label) : '' };
    } else if (control.kind === 'reading') out[key] = { state: control.value, attributes: { unit_of_measurement: control.unit } };
  }
  return out;
}

/** The command a key of these pieces sends now, from the entity as it is now. */
export function haCommand(key: string, entityId: string, entity: ModelEntity | undefined): Command {
  if (!key.startsWith(REF) || !entity) throw new Error(t('Este control ya no está disponible.'));
  const [, id, value = ''] = key.split('|');
  const control = entityControls(entityId, entity).find(item => item.id === id);
  if (!control) throw new Error(t('Este control ya no está disponible.'));
  if (control.kind === 'buttons') {
    const command = control.buttons.find(button => button.id === value)?.command;
    if (!command) throw new Error(t('Este control ya no está disponible.'));
    return command;
  }
  if (control.kind === 'toggle') return commandFor(control, value === 'on');
  if (control.kind === 'select') return commandFor(control, value);
  return commandFor(control, Number(value));
}
