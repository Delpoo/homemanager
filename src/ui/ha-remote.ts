import { t } from '../i18n/index.js';
import type { DrawableRemote } from '../rf/layout.js';
import type { ControlPiece } from '../model/control-layout.js';
import { commandFor, entityControls, type Command, type Control } from '../model/control-capabilities.js';
import type { ModelEntity } from '../model/types.js';

/** 0.15 (mockup v18): a Home Assistant device's full control as pieces of a control, so it can be
 * designed like a learned remote and its pieces go on the plan next to the symbol. Each key names
 * the control and the choice it sends, as a plain identifier («ha-hvac-o2», «ha-temperature-l8»);
 * what is sent is worked out again from the live entity when it is pressed, and the adapter checks
 * it like any other command. Nothing here is stored but the identifiers. */

const PREFIX = 'ha-';
/** Readings of the pieces: one made-up entity per control, never sent anywhere. */
const READ = 'homemanager_ha.';
/** The same limit as a designed level piece (validation.mjs). */
const MAX_LEVELS = 24;

type Reading = { state: string; attributes?: Record<string, unknown> };

/** A control's id as a plain identifier («fan_mode» → «fan-mode»). */
const safe = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const key = (control: string, suffix: string) => `${PREFIX}${safe(control)}-${suffix}`;
const readingOf = (control: string) => `${READ}${control.replace(/-/g, '_')}`;
const round = (value: number) => Number(value.toFixed(2));

/** The levels of a range: its own step, or a coarser one when there would be too many keys. */
function levels(control: { min: number; max: number; step: number }): { min: number; max: number; step: number; count: number } {
  let step = control.step > 0 ? control.step : 1;
  const span = control.max - control.min;
  if (span / step + 1 > MAX_LEVELS) step = Math.ceil(span / (MAX_LEVELS - 1));
  const count = Math.floor(span / step + 1e-9) + 1;
  return { min: control.min, max: round(control.min + (count - 1) * step), step, count };
}
/** The fan levels a steps piece offers: every level, or evenly spread ones when there are too many. */
function stepLevels(control: { count: number; off: boolean }): number[] {
  const first = control.off ? 0 : 1;
  const all = control.count - first + 1;
  if (all <= MAX_LEVELS) return Array.from({ length: all }, (_, i) => first + i);
  return Array.from({ length: MAX_LEVELS }, (_, i) => first + Math.round((i * (control.count - first)) / (MAX_LEVELS - 1)));
}

const ICONS: Record<string, string> = {
  power: 'mdi:power',
  temperature: 'mdi:thermometer',
  hvac: 'mdi:snowflake',
  speed: 'mdi:fan',
  preset: 'mdi:star-outline',
  oscillate: 'mdi:arrow-oscillating',
  direction: 'mdi:swap-horizontal',
  brightness: 'mdi:brightness-6',
  'color-temp': 'mdi:thermometer',
  colors: 'mdi:palette-outline',
  scenes: 'mdi:palette-swatch-outline',
  position: 'mdi:window-shutter',
  movement: 'mdi:swap-vertical',
  volume: 'mdi:volume-high',
  source: 'mdi:import',
  media: 'mdi:play-pause',
  robot: 'mdi:robot-vacuum',
  suction: 'mdi:fan',
  'fan-mode': 'mdi:fan',
  'swing-mode': 'mdi:arrow-oscillating',
  'preset-mode': 'mdi:star-outline',
};
const iconOf = (control: Control) => ICONS[safe(control.id)] ?? (control.kind === 'toggle' ? 'mdi:power' : 'mdi:tune-variant');

/** The pieces of an entity's full control, laid out on a grid of four columns like the mockup's. */
export function haPieces(entityId: string, entity: ModelEntity | undefined): { remote: DrawableRemote; controls: Control[] } | null {
  if (!entity) return null;
  const controls = entityControls(entityId, entity).filter(control => control.kind !== 'script');
  const climate = entityId.startsWith('climate.');
  const layout: ControlPiece[] = [];
  const buttons: DrawableRemote['buttons'] = [];
  const add = (id: string, name: string, icon: string | null = null) => {
    buttons.push({ id, name, icon, fingerprint: '' } as DrawableRemote['buttons'][number]);
    return id;
  };
  let x = 0,
    y = 0,
    rowH = 1;
  const place = (fields: Partial<ControlPiece> & Pick<ControlPiece, 'id' | 'type' | 'buttons'>) => {
    const w = fields.w ?? 4,
      h = fields.h ?? 1;
    if (x + w > 4) {
      x = 0;
      y += rowH;
      rowH = 1;
    }
    layout.push({ label: null, icon: null, ...fields, x, y, w, h });
    x += w;
    rowH = Math.max(rowH, h);
    if (x >= 4) {
      x = 0;
      y += rowH;
      rowH = 1;
    }
  };
  const current = typeof entity.attributes?.current_temperature === 'number';
  for (const control of controls) {
    const reading = readingOf(control.id);
    const label = control.kind === 'toggle' && control.id === 'power' ? t('Prender y apagar') : t(control.label);
    const id = `${PREFIX}${safe(control.id)}`;
    switch (control.kind) {
      case 'toggle':
        place({
          id,
          type: 'toggle',
          buttons: [add(key(control.id, 'on'), t('Encender'), 'mdi:power'), add(key(control.id, 'off'), t('Apagar'), 'mdi:power')],
          label,
          icon: iconOf(control),
          reading,
          form: control.id === 'power' ? (climate ? 'round' : 'switch') : 'lamp',
          w: control.id === 'power' && !climate ? 2 : 1,
        });
        // The room's temperature sits next to the climate's power key.
        if (control.id === 'power' && climate && current)
          place({
            id: 'ha-current',
            type: 'indicator',
            buttons: [],
            label: t('Temperatura del ambiente'),
            icon: 'mdi:thermometer',
            reading: entityId,
            attribute: 'current_temperature',
            chart: { unit: '°' },
            w: 3,
          });
        break;
      case 'range':
      case 'stepper': {
        const values = levels(control);
        const unit = control.unit === '°C' || control.unit === '°F' ? '°' : control.unit;
        const keys = Array.from({ length: values.count }, (_, i) =>
          add(key(control.id, `l${i}`), `${label} ${round(values.min + i * values.step)}${unit}`),
        );
        const thermostat = control.id === 'temperature';
        place({
          id,
          type: control.kind === 'range' && control.unit === '%' ? 'slider' : 'updown',
          buttons: keys,
          label,
          icon: iconOf(control),
          values: { min: values.min, max: values.max, step: values.step, unit },
          sendBy: 'level',
          display: 'value',
          reading,
          ...(thermostat ? { form: 'thermo' as const, h: 3 } : control.unit === '%' ? { form: 'fader' as const } : {}),
        });
        break;
      }
      case 'steps': {
        const stops = stepLevels(control);
        place({
          id,
          type: 'steps',
          buttons: stops.map((level, i) => add(key(control.id, `l${i}`), `${label} ${level}`)),
          label,
          icon: iconOf(control),
          names: stops.map(String),
          sendBy: 'level',
          reading,
          form: 'bars',
        });
        break;
      }
      case 'select':
        place({
          id,
          type: 'modes',
          buttons: control.options.map((option, i) => add(key(control.id, `o${i}`), t(option.label))),
          options: control.options.map(option => ({ label: t(option.label) })),
          label,
          icon: iconOf(control),
          ...(control.options.length > 5 ? { display: 'list' as const } : { form: 'segment' as const }),
          reading,
        });
        break;
      case 'buttons':
        place({
          id,
          type: 'modes',
          buttons: control.buttons.map((button, i) =>
            add(key(control.id, `b${i}`), t(button.label), button.icon.startsWith('mdi:') ? button.icon : null),
          ),
          options: control.buttons.map(button => ({ label: t(button.label) })),
          label,
          icon: iconOf(control),
          form: 'segment',
        });
        break;
      case 'reading':
        place({ id, type: 'indicator', buttons: [], label, icon: null, reading, w: 2 });
        break;
    }
  }
  // A climate device also shows how the room's temperature went, as a chart.
  if (current) {
    if (!layout.some(piece => piece.id === 'ha-current'))
      place({
        id: 'ha-current',
        type: 'indicator',
        buttons: [],
        label: t('Temperatura del ambiente'),
        icon: 'mdi:thermometer',
        reading: entityId,
        attribute: 'current_temperature',
        chart: { unit: '°' },
      });
    place({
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
    const id = readingOf(control.id);
    if (control.kind === 'toggle') out[id] = { state: control.value === null ? 'unknown' : control.value ? 'on' : 'off' };
    else if (control.kind === 'range' || control.kind === 'stepper') out[id] = { state: control.value === null ? '' : String(control.value) };
    else if (control.kind === 'steps') {
      // The stop shown is the nearest one offered.
      const stops = stepLevels(control);
      const value = control.value;
      const near =
        value === null ? -1 : stops.reduce((best, level, i) => (Math.abs(level - value) < Math.abs(stops[best] - value) ? i : best), 0);
      out[id] = { state: near < 0 ? '' : String(stops[near]) };
    } else if (control.kind === 'select') {
      const chosen = control.options.find(option => option.value === control.value);
      out[id] = { state: chosen ? t(chosen.label) : '' };
    } else if (control.kind === 'reading') out[id] = { state: control.value, attributes: { unit_of_measurement: control.unit } };
  }
  return out;
}

/** Whether a key belongs to a Home Assistant full control. */
export const isHaKey = (ref: string): boolean => ref.startsWith(PREFIX) && /-(?:on|off|[lob]\d+)$/.test(ref);

/** The command a key of these pieces sends now, from the entity as it is now. */
export function haCommand(ref: string, entityId: string, entity: ModelEntity | undefined): Command {
  const gone = () => new Error(t('Este control ya no está disponible.'));
  if (!isHaKey(ref) || !entity) throw gone();
  const body = ref.slice(PREFIX.length);
  const cut = body.lastIndexOf('-');
  const id = body.slice(0, cut),
    suffix = body.slice(cut + 1);
  const control = entityControls(entityId, entity).find(item => safe(item.id) === id);
  if (!control) throw gone();
  const index = Number(suffix.slice(1));
  switch (control.kind) {
    case 'toggle':
      if (suffix !== 'on' && suffix !== 'off') throw gone();
      return commandFor(control, suffix === 'on');
    case 'buttons': {
      const command = suffix.startsWith('b') ? control.buttons[index]?.command : undefined;
      if (!command) throw gone();
      return command;
    }
    case 'select': {
      const option = suffix.startsWith('o') ? control.options[index] : undefined;
      if (!option) throw gone();
      return commandFor(control, option.value);
    }
    case 'range':
    case 'stepper': {
      const values = levels(control);
      if (!suffix.startsWith('l') || index >= values.count) throw gone();
      return commandFor(control, round(values.min + index * values.step));
    }
    case 'steps': {
      const level = suffix.startsWith('l') ? stepLevels(control)[index] : undefined;
      if (level === undefined) throw gone();
      return commandFor(control, level);
    }
    default:
      throw gone();
  }
}

/** 0.15 (mockup v18): the three starting designs of a full control. Modern is its own drawing;
 * Classic is the same keys as plain buttons, like a physical remote; Advanced shows options as
 * level bars and gives the chart more room. The keys are the same in all three. */
export function haDesigns(layout: readonly ControlPiece[]): Record<'classic' | 'modern' | 'advanced', ControlPiece[]> {
  const copy = () => layout.map(piece => ({ ...piece }));
  const classic = copy().map(piece => {
    const plain = { ...piece };
    delete plain.form;
    if (plain.type === 'updown' && plain.h > 1) plain.h = 1;
    return plain;
  });
  // Rows that became shorter close up.
  let shift = 0;
  const tall = new Map(layout.map(piece => [piece.id, piece.h]));
  const rows = [...new Set(classic.map(piece => piece.y))].sort((a, b) => a - b);
  const moved = new Map<number, number>();
  for (const row of rows) {
    moved.set(row, row - shift);
    const lost = Math.max(0, ...classic.filter(piece => piece.y === row).map(piece => (tall.get(piece.id) ?? 1) - piece.h));
    shift += lost;
  }
  for (const piece of classic) piece.y = moved.get(piece.y) ?? piece.y;
  const advanced = copy().map(piece => {
    if (piece.type === 'modes' && piece.display !== 'list') return { ...piece, form: 'bars' as const };
    return piece;
  });
  const chart = advanced.find(piece => piece.type === 'graph');
  if (chart) chart.h = 3;
  return { classic, modern: copy(), advanced };
}
