import { t } from '../i18n/index.js';
import { escapeHTML as e, type Hass } from '../card/types.js';
import {
  MAX_INDICATOR_RANGES,
  NO_DATA,
  defaultColors,
  indicatorColor,
  readingInfo,
  type Indicator,
  type IndicatorType,
  type ReadingInfo,
} from '../model/indicator.js';
import { lookFromIndicators, lookKind, symbolLook } from '../model/symbol-look.js';
import { renderSymbol } from '../card/markers.js';
import { lineIcon } from './line-icons.js';
import type { Device } from '../card/types.js';
import type { SymbolSpec } from '../model/symbol-spec.js';

/** 0.15 (mockup v18, F2): the Indicators module is the «Data on the symbol» list. Each item is one
 * reading shown one way (text, number bubble, ring, fill, border, LED or icon colour); the big
 * preview on top is the symbol as the plan will draw it. With no list, the symbol keeps the look
 * its kind starts with, shown here as the list to change. «Try a value» changes only the preview. */
export interface IndicatorDraft {
  list: Indicator[];
  /** The open item, or -1. */
  selected: number;
  /** A value tried in the preview only, for the open item's reading. */
  test?: string | number;
  /** The kind's own look as a list, while the owner has not changed anything. */
  auto?: Indicator[];
}
/** The mockup's «Shown as», in its order: [type, Spanish name, line icon]. */
const SHOWN: [Exclude<IndicatorType, 'number'>, string, string][] = [
  ['text', 'Texto', 'text'],
  ['badge', 'Globo con número', 'badge'],
  ['ring', 'Anillo', 'ring'],
  ['fill', 'Relleno', 'fill'],
  ['border', 'Borde', 'borderIc'],
  ['led', 'LED', 'led'],
  ['icon', 'Color del ícono', 'iconColour'],
];
const shownOf = (type: IndicatorType) => SHOWN.find(item => item[0] === (type === 'number' ? 'text' : type))!;
/** Attributes worth a ring or a colour; the state of every linked entity is offered too. */
const NUMERIC_ATTRIBUTES = [
  'current_position',
  'current_tilt_position',
  'current_temperature',
  'temperature',
  'current_humidity',
  'humidity',
  'brightness',
  'percentage',
  'battery_level',
  'volume_level',
];
const icon = (name: string, size = 17) => lineIcon(name, size);
const ib = (label: string, name: string, attributes: string) =>
  `<button type="button" class="ib" aria-label="${e(label)}" title="${e(label)}" ${attributes}>${icon(name)}</button>`;
const sourceOf = (indicator: Pick<Indicator, 'entity' | 'attribute'>) =>
  indicator.attribute ? `${indicator.entity}#${indicator.attribute}` : indicator.entity;
const nameOf = (hass: Hass | undefined, source: string) => {
  const [entity, attribute] = source.split('#');
  const name = String(
    hass?.states[entity]?.attributes?.friendly_name ?? entity.replace(/^[^.]+\./, '').replace(/_/g, ' '),
  );
  return attribute ? `${name} › ${attribute.replace(/_/g, ' ')}` : name;
};
const valueText = (info: ReadingInfo) =>
  info.value === null ? t('Sin dato') : `${info.value}${info.unit ? ` ${info.unit}` : ''}`;
const colorInput = (value: string, attributes: string, label: string) =>
  `<label class="sw" style="--c:${/^#[0-9a-fA-F]{6}$/.test(value) ? value : NO_DATA}" title="${e(label)}"><input type="color" value="${e(/^#[0-9a-fA-F]{6}$/.test(value) ? value : NO_DATA)}" aria-label="${e(label)}" ${attributes}></label>`;
const row = (name: string, label: string, control: string) =>
  `<div class="dos-r"><span class="ic">${icon(name, 16)}</span><span class="lb">${e(label)}</span><div class="rc">${control}</div></div>`;
const seg = (items: string) => `<div class="seg">${items}</div>`;

/** Readings this symbol can use: each linked entity, and its useful numeric attributes. */
export function indicatorSources(entities: readonly string[], hass: Hass | undefined): string[] {
  const out: string[] = [];
  for (const entity of entities) {
    out.push(entity);
    const attributes = hass?.states[entity]?.attributes ?? {};
    for (const key of NUMERIC_ATTRIBUTES) if (typeof attributes[key] === 'number') out.push(`${entity}#${key}`);
  }
  return [...new Set(out)];
}
const itemsOf = (draft: IndicatorDraft) => (draft.list.length ? draft.list : (draft.auto ?? []));

/** The reading as the preview should see it: the tried value replaces the real one. */
function previewHass(draft: IndicatorDraft, hass: Hass | undefined): Hass | undefined {
  const selected = itemsOf(draft)[draft.selected];
  if (!selected || draft.test === undefined || !hass) return hass;
  const state = hass.states[selected.entity] ?? { state: 'unknown', attributes: {} };
  const next = selected.attribute
    ? { ...state, attributes: { ...state.attributes, [selected.attribute]: draft.test } }
    : { ...state, state: String(draft.test) };
  return { ...hass, states: { ...hass.states, [selected.entity]: next } } as Hass;
}

/** The symbol as the plan draws it, bigger. */
function preview(draft: IndicatorDraft, device: Device | undefined, hass: Hass | undefined): string {
  if (!device) return '';
  const shown = previewHass(draft, hass);
  const items = itemsOf(draft);
  const kindLook = symbolLook(device, shown);
  const look = items.length
    ? {
        ...lookFromIndicators(items, shown, lookKind(device, shown)),
        glow: kindLook.glow,
        off: kindLook.off,
        dock: kindLook.dock,
        active: kindLook.active,
      }
    : kindLook;
  const spec = { look, body: { icon: device.display.icon }, badge: null, link: null } as unknown as SymbolSpec;
  return `<div class="marker dos-sym"${look.off ? ' data-off' : ''}${look.glow ? ' data-glow' : ''}${look.iconColor ? ` data-icon-color style="--fx-icon:${look.iconColor}"` : ''}><span class="primary">${renderSymbol(spec)}</span></div>`;
}

function tryValue(draft: IndicatorDraft, info: ReadingInfo): string {
  if (info.kind === 'number') {
    const low = info.min ?? 0,
      high = info.max ?? 100;
    const now = typeof draft.test === 'number' ? draft.test : typeof info.value === 'number' ? info.value : low;
    return row(
      'tube',
      t('Probar un valor'),
      `<input type="range" min="${low}" max="${high}" step="any" value="${now}" data-fx-test aria-label="${e(t('Probar valor'))}"><span class="out">${e(`${Math.round(now * 10) / 10}${info.unit ? ` ${info.unit}` : ''}`)}</span>`,
    );
  }
  if (info.options?.length)
    return row(
      'tube',
      t('Probar un valor'),
      `<div class="chips">${info.options
        .map(
          option =>
            `<button type="button" class="chip" data-fx-test-state="${e(option)}" aria-pressed="${String(draft.test ?? info.value) === option}">${e(option)}</button>`,
        )
        .join('')}</div>`,
    );
  return '';
}

/** Colours: one colour, or by value (ranges for a number, one per state otherwise). */
function colours(indicator: Indicator, info: ReadingInfo, hit: string | undefined): string {
  const fixed = !!indicator.fill && indicator.type !== 'fill';
  const mode = seg(
    `${ib(t('Un color'), 'circle', `data-fx-mode="fixed" aria-pressed="${fixed}"`)}${ib(t('Color según el valor'), 'gradient', `data-fx-mode="rules" aria-pressed="${!fixed}"`)}`,
  );
  let box = '';
  if (fixed) {
    box = `<div class="dos-box">${colorInput(indicator.fill!, 'data-fx-field="fill"', t('Color'))}</div>`;
  } else if (info.kind === 'number') {
    const ranges = (indicator.ranges ?? [])
      .map(
        (range, index) =>
          `<div class="srow${hit !== undefined && range.name === hit ? ' hit' : ''}">${colorInput(range.color, `data-fx-range-color="${index}"`, t('Color'))}<span class="muted">${e(t('desde'))}</span><input type="number" value="${range.from}" data-fx-range-from="${index}" aria-label="${e(t('Desde'))}"><span class="muted">${e(t('a'))}</span><input type="number" value="${range.to}" data-fx-range-to="${index}" aria-label="${e(t('Hasta'))}"><span class="muted">${e(info.unit ?? '')}</span>${ib(t('Quitar'), 'close', `data-fx-range-remove="${index}"`)}</div>`,
      )
      .join('');
    const low = indicator.min ?? info.min ?? 0,
      high = indicator.max ?? info.max ?? 100;
    const span = high - low || 1;
    const bar = (indicator.ranges ?? [])
      .map(
        range =>
          `<i style="left:${Math.max(0, ((range.from - low) / span) * 100)}%;width:${Math.max(0, Math.min(100, ((range.to - range.from) / span) * 100))}%;background:${/^#[0-9a-fA-F]{6}$/.test(range.color) ? range.color : NO_DATA}"></i>`,
      )
      .join('');
    const now = typeof info.value === 'number' ? Math.max(0, Math.min(100, ((info.value - low) / span) * 100)) : null;
    box = `<div class="dos-box"><span class="mini">${e(t('Rangos'))}</span>${ranges}${
      (indicator.ranges?.length ?? 0) < MAX_INDICATOR_RANGES
        ? `<button type="button" class="lnk" data-fx-range-add>${icon('plus', 14)} ${e(t('Agregar rango'))}</button>`
        : ''
    }<div class="colline"><span>${e(t('Fuera de los rangos'))}</span>${colorInput(indicator.none ?? NO_DATA, 'data-fx-field="none"', t('Fuera de los rangos'))}</div>${
      indicator.type === 'ring'
        ? `<div class="colline"><span>${e(t('Parte vacía del anillo'))}</span>${colorInput(indicator.empty ?? '#E3E7E1', 'data-fx-field="empty"', t('Parte vacía del anillo'))}</div>`
        : ''
    }<div class="dos-scale">${now !== null ? `<span class="scale-now" style="left:${now}%">${e(t('ahora'))} ${e(valueText(info))}</span>` : ''}<div class="scale">${bar}${now !== null ? `<b style="left:${now}%"></b>` : ''}</div><div class="scale-ends"><span>${low}${e(info.unit ? ` ${info.unit}` : '')}</span><span>${high}${e(info.unit ? ` ${info.unit}` : '')}</span></div></div></div>`;
  } else {
    const options = info.options ?? Object.keys(indicator.states ?? {});
    box = `<div class="dos-box">${options
      .map(
        option =>
          `<div class="srow${String(info.value) === option ? ' hit' : ''}">${colorInput(indicator.states?.[option] ?? NO_DATA, `data-fx-state="${e(option)}"`, t('Color para {state}', { state: option }))}<span class="opt">${e(option)}</span></div>`,
      )
      .join(
        '',
      )}<div class="colline"><span>${e(t('Sin dato'))}</span>${colorInput(indicator.none ?? NO_DATA, 'data-fx-field="none"', t('Sin dato'))}</div></div>`;
  }
  return row('palette', t('Colores'), mode) + box;
}

function itemBody(draft: IndicatorDraft, indicator: Indicator, sources: string[], hass: Hass | undefined): string {
  const source = sourceOf(indicator);
  const info = readingInfo(hass, indicator.entity, indicator.attribute);
  const { name } = indicatorColor(indicator, info);
  const type = indicator.type === 'number' ? 'text' : indicator.type;
  const options = [...new Set([source, ...sources])]
    .map(item => `<option value="${e(item)}"${item === source ? ' selected' : ''}>${e(nameOf(hass, item))}</option>`)
    .join('');
  let rows = row('db', t('Lectura'), `<select data-fx-source aria-label="${e(t('Lectura'))}">${options}</select>`);
  // One ring, fill, border, light, bubble and icon colour per symbol; texts may repeat.
  const taken = new Set(
    itemsOf(draft)
      .filter(item => item !== indicator && item.type !== 'text' && item.type !== 'number')
      .map(item => item.type),
  );
  rows += row(
    'eye',
    t('Se muestra como'),
    seg(
      SHOWN.map(([value, label, glyph]) =>
        ib(
          t(label),
          glyph,
          `data-fx-type="${value}" aria-pressed="${type === value}"${taken.has(value) ? ' disabled' : ''}`,
        ),
      ).join(''),
    ),
  );
  if (type === 'text')
    rows += row(
      'marker',
      t('Lugar'),
      seg(
        (
          [
            ['c', 'dot', t('Dentro')],
            ['s', 'arrowDown', t('Debajo')],
            ['e', 'chevRight', t('Al costado')],
          ] as const
        )
          .map(([value, glyph, label]) => {
            const place =
              indicator.position === 'b'
                ? 's'
                : indicator.position === 'tr' || indicator.position === 'br'
                  ? 'e'
                  : (indicator.position ?? 's');
            return ib(label, glyph, `data-fx-position="${value}" aria-pressed="${place === value}"`);
          })
          .join(''),
      ),
    );
  if ((type === 'ring' || type === 'fill') && info.kind === 'number')
    rows += row(
      'horiz',
      t('Vacío · lleno'),
      `<input type="number" value="${indicator.min ?? info.min ?? 0}" data-fx-field="min" aria-label="${e(t('Mínimo'))}"><span class="muted">${e(t('a'))}</span><input type="number" value="${indicator.max ?? info.max ?? 100}" data-fx-field="max" aria-label="${e(t('Máximo'))}"><span class="muted">${e(info.unit ?? '')}</span>`,
    );
  if (type === 'ring')
    rows += row(
      'bar',
      t('Grosor'),
      seg(
        (
          [
            [3, 'S'],
            [4, 'M'],
            [6, 'L'],
          ] as const
        )
          .map(
            ([width, label]) =>
              `<button type="button" class="sg" data-fx-width="${width}" aria-pressed="${(indicator.width ?? 4) === width}">${label}</button>`,
          )
          .join(''),
      ),
    );
  if (type !== 'text') rows += colours(indicator, info, name);
  rows += tryValue(draft, info);
  return `<div class="dos-b">${rows}<div class="dos-f">${ib(t('Quitar'), 'trash', `data-fx-remove="${draft.selected}" class="danger"`)}</div></div>`;
}

export function indicatorsEditor(
  draft: IndicatorDraft,
  device: Device | undefined,
  entities: readonly string[],
  hass: Hass | undefined,
): string {
  const sources = indicatorSources(entities, hass);
  const items = itemsOf(draft);
  const auto = !draft.list.length && items.length > 0;
  const rows = items
    .map((indicator, index) => {
      const info = readingInfo(hass, indicator.entity, indicator.attribute);
      const [, label, glyph] = shownOf(indicator.type);
      const open = index === draft.selected;
      return `<div class="dos-item${open ? ' open' : ''}${indicator.hidden ? ' off' : ''}"><div class="dos-h"><button type="button" class="dos-hb" data-fx-select="${index}" aria-expanded="${open}"><span class="tile">${icon(glyph)}</span><span class="t"><b>${e(t(label))}</b><span>${e(nameOf(hass, sourceOf(indicator)))} · ${e(valueText(info))}</span></span>${icon(open ? 'chevUp' : 'chevDown', 16)}</button>${ib(indicator.hidden ? t('Mostrar') : t('Ocultar'), indicator.hidden ? 'eyeOff' : 'eye', `data-fx-toggle="${index}"`)}</div>${open ? itemBody(draft, indicator, sources, hass) : ''}</div>`;
    })
    .join('');
  return `<div class="dos-prev">${preview(draft, device, hass)}</div><div class="dos-sec"><span>${e(t('Datos en el símbolo'))} · ${auto ? e(t('Automático')) : items.length}</span>${sources.length ? ib(t('Agregar un dato'), 'plus', 'data-fx-add="text"') : ''}</div><div class="dos-list">${rows}</div>`;
}

/** Applies one change from the editor; null when the target is not one of its fields. */
export function indicatorsChange(
  draft: IndicatorDraft,
  target: HTMLElement,
  entities: readonly string[],
  hass: Hass | undefined,
): IndicatorDraft | null {
  const next: IndicatorDraft = structuredClone(draft);
  const data = target.dataset;
  const value = (target as HTMLInputElement).value;
  // Opening an item or trying a value changes nothing; any other change starts the owner's own list.
  const looking = data.fxSelect !== undefined || target.hasAttribute('data-fx-test') || data.fxTestState !== undefined;
  if (!looking && !next.list.length && next.auto?.length) next.list = structuredClone(next.auto);
  const current = next.list[next.selected] ?? itemsOf(next)[next.selected];
  const info = () => readingInfo(hass, current!.entity, current!.attribute);
  if (data.fxAdd) {
    const source = indicatorSources(entities, hass)[0];
    if (!source) return null;
    const [entity, attribute] = source.split('#');
    next.list.push({ type: 'text', entity, ...(attribute ? { attribute } : {}), position: 's' });
    next.selected = next.list.length - 1;
    delete next.test;
    return next;
  }
  if (data.fxSelect !== undefined) {
    const index = Number(data.fxSelect);
    next.selected = next.selected === index ? -1 : index;
    delete next.test;
    return next;
  }
  if (data.fxToggle !== undefined) {
    const item = next.list[Number(data.fxToggle)];
    if (!item) return null;
    if (item.hidden) delete item.hidden;
    else item.hidden = true;
    return next;
  }
  if (data.fxRemove !== undefined) {
    next.list.splice(Number(data.fxRemove), 1);
    next.selected = -1;
    delete next.test;
    // Removing the last one leaves an empty list on purpose: the symbol shows only its icon.
    if (!next.list.length) next.auto = [];
    return next;
  }
  if (!current) return null;
  if (target.hasAttribute('data-fx-source')) {
    const [entity, attribute] = value.split('#');
    current.entity = entity;
    if (attribute) current.attribute = attribute;
    else delete current.attribute;
    const reading = info();
    delete current.ranges;
    delete current.states;
    if (current.type !== 'text' && current.type !== 'number') Object.assign(current, defaultColors(reading));
    if (current.type === 'ring' || current.type === 'fill')
      Object.assign(current, { min: reading.min ?? 0, max: reading.max ?? 100 });
    delete next.test;
    return next;
  }
  if (data.fxType) {
    const type = data.fxType as IndicatorType;
    if (type !== 'text' && next.list.some(item => item !== current && item.type === type)) return null;
    const reading = info();
    current.type = type;
    if (type === 'text') {
      current.position = current.position && ['c', 's', 'e'].includes(current.position) ? current.position : 's';
    } else {
      if (!current.ranges?.length && !current.states && !current.fill) Object.assign(current, defaultColors(reading));
      if ((type === 'ring' || type === 'fill') && current.min === undefined)
        Object.assign(current, { min: reading.min ?? 0, max: reading.max ?? 100 });
    }
    return next;
  }
  if (data.fxField) {
    const field = data.fxField as 'min' | 'max' | 'fill' | 'empty' | 'none';
    if (field === 'fill' || field === 'empty' || field === 'none') current[field] = value.toUpperCase();
    else {
      const number = Number(value);
      if (!Number.isFinite(number)) return null;
      current[field] = number;
      if (current.min !== undefined && current.max !== undefined && current.min >= current.max) return null;
    }
    return next;
  }
  if (data.fxWidth) {
    current.width = Number(data.fxWidth);
    return next;
  }
  if (data.fxMode) {
    if (data.fxMode === 'fixed') current.fill = current.fill ?? '#4F7A5A';
    else {
      delete current.fill;
      if (!current.ranges?.length && !current.states) Object.assign(current, defaultColors(info()));
    }
    return next;
  }
  if (data.fxPosition) {
    current.position = data.fxPosition as Indicator['position'];
    return next;
  }
  if (data.fxState !== undefined) {
    current.states = { ...current.states, [data.fxState]: value.toUpperCase() };
    return next;
  }
  const at = (key: string) => Number(data[key]);
  if (data.fxRangeColor !== undefined) current.ranges![at('fxRangeColor')].color = value.toUpperCase();
  else if (data.fxRangeFrom !== undefined || data.fxRangeTo !== undefined) {
    const number = Number(value);
    if (!Number.isFinite(number)) return null;
    const range = current.ranges![at(data.fxRangeFrom !== undefined ? 'fxRangeFrom' : 'fxRangeTo')];
    if (data.fxRangeFrom !== undefined) range.from = number;
    else range.to = number;
    if (range.from > range.to) return null;
  } else if (data.fxRangeRemove !== undefined) current.ranges!.splice(at('fxRangeRemove'), 1);
  else if (target.hasAttribute('data-fx-range-add')) {
    const last = current.ranges?.at(-1);
    const from = last ? last.to + 1 : (info().min ?? 0);
    current.ranges = [...(current.ranges ?? []), { from, to: from + 10, color: '#4F7A5A' }];
  } else if (target.hasAttribute('data-fx-test')) {
    const number = Number(value);
    if (Number.isFinite(number)) next.test = number;
  } else if (data.fxTestState !== undefined) next.test = data.fxTestState;
  else return null;
  return next;
}

export const indicatorsEditorStyles = `
.dos-prev{display:grid;place-items:center;height:150px;border-radius:12px;background:var(--hm-surface-2)}
.dos-prev .dos-sym{position:relative;transform:none;--hm-symbol-scale:2}
.dos-sec{display:flex;align-items:center;gap:6px;min-height:30px;margin-top:4px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}.dos-sec span{flex:1}
.dos-list{display:grid;gap:6px}
.dos-item{border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface)}.dos-item.open{border-color:color-mix(in srgb,var(--hm-brand) 35%,var(--hm-line))}.dos-item.off .dos-hb{opacity:.55}
.dos-h{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px;padding-right:6px}
.dos-hb{display:grid;grid-template-columns:30px minmax(0,1fr) 18px;align-items:center;gap:10px;min-height:48px;padding:6px 4px 6px 8px;border:0;background:transparent;text-align:left;color:var(--hm-ink);font:inherit}
.dos-hb .t{display:flex;flex-direction:column;min-width:0}.dos-hb .t b{font-size:13.5px;font-weight:500}.dos-hb .t span{font-size:12px;color:var(--hm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dos-hb .tile{width:30px;height:30px;border-radius:8px;background:var(--hm-surface-2);display:grid;place-items:center;color:var(--hm-ink)}
.dos-b{border-top:1px solid var(--hm-line);padding:6px 10px 4px;display:flex;flex-direction:column;gap:2px}
.dos-r{display:grid;grid-template-columns:20px 96px minmax(0,1fr);align-items:center;column-gap:8px;min-height:40px}
.dos-r .ic{display:grid;place-items:center;color:var(--hm-muted)}.dos-r .lb{font-size:13px;line-height:1.25}
.dos-r .rc{display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:0;flex-wrap:nowrap;white-space:nowrap}
.dos-r .rc select{flex:1;min-width:0}
.dos-r .rc input[type=number]{width:54px;min-width:0;padding:0 4px;text-align:center}
.dos-r .rc input[type=range]{flex:1;min-width:0;padding:0;border:0;background:transparent;accent-color:var(--hm-brand)}
.dos-r .out{font-size:12.5px;min-width:54px;text-align:right;font-variant-numeric:tabular-nums}
.dos-b .seg{display:flex;flex-wrap:nowrap;gap:1px;padding:3px;border-radius:10px;background:var(--hm-surface-2)}
.dos-b .seg .ib,.dos-b .seg .sg{width:auto;min-width:24px;height:28px;min-height:28px;padding:0 4px;border:0;border-radius:7px;background:transparent;color:var(--hm-muted);font-size:12px}
.dos-b .seg [aria-pressed=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.dos-b .seg .ib:disabled{opacity:.3;cursor:default}
.dos-box{display:flex;flex-direction:column;gap:8px;padding:10px 12px;margin:2px 0 4px 30px;border-radius:8px;background:var(--hm-surface-2)}
.dos-box .mini{font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}
.dos-box .srow{display:flex;align-items:center;gap:6px}.dos-box .srow.hit{background:color-mix(in srgb,var(--hm-brand) 12%,transparent);border-radius:8px}
.dos-box .srow input[type=number]{width:58px;text-align:center}.dos-box .srow .opt{flex:1}
.dos-box .srow .ib{width:28px;height:28px;min-height:28px;margin-left:auto}
.dos-box .colline{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px;font-size:12.5px}
.dos-box .lnk{align-self:flex-start;border:0;background:transparent;color:var(--hm-brand);font-size:12.5px;font-weight:500;padding:4px 0;display:inline-flex;align-items:center;gap:4px}
.dos-scale{position:relative;display:flex;flex-direction:column;gap:5px;padding-top:20px;border-top:1px dashed var(--hm-line)}
.dos-scale .scale{position:relative;height:14px;border-radius:7px;background:#E3E7DF}
.dos-scale .scale i{position:absolute;top:0;height:14px;border-radius:7px}
.dos-scale .scale b{position:absolute;top:-5px;width:2px;height:24px;margin-left:-1px;background:var(--hm-ink);border-radius:1px}
.dos-scale .scale-now{position:absolute;top:2px;transform:translateX(-50%);font-size:11px;font-weight:500;white-space:nowrap}
.dos-scale .scale-ends{display:flex;justify-content:space-between;font-size:11px;color:var(--hm-muted)}
.dos-f{display:flex;justify-content:flex-end;min-height:34px;border-top:1px solid var(--hm-line);margin-top:2px;padding-top:2px}
.dos-f .danger{color:#B23B32}
.fx-host .sw{position:relative;flex:none;overflow:hidden;width:24px;height:24px;border-radius:50%;border:1px solid color-mix(in srgb,var(--hm-ink) 18%,transparent);background:var(--c)}
.fx-host .sw input{position:absolute;inset:0;width:100%;height:100%;min-height:0;padding:0;border:0;opacity:0;cursor:pointer}
.chip{display:inline-flex;align-items:center;min-height:30px;padding:4px 10px;border:1px solid var(--hm-line);border-radius:999px;background:var(--hm-surface);font-size:12.5px}
.chip[aria-pressed=true]{border-color:var(--hm-brand);color:var(--hm-brand)}
.chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}
.muted{color:var(--hm-muted)}
`;
