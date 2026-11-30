import { getLanguage, t, tc } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import {
  BLOCK_SLOTS,
  LEVEL_TYPES,
  isBlock,
  levelCount,
  levelText,
  type ControlPiece,
  type RemoteTheme,
} from '../model/control-layout.js';
import { brandInitials, brandOf } from './brands.js';
import { formContent, formStyles, moving, pieceLabel } from './control-forms.js';
import { globalControlStyle } from './control-style.js';
import type { HistorySeries } from '../integration/history.js';

/** One element of a designed control, drawn the same way everywhere (0.13): in the
 * designer, in the control in use and pinned to a symbol of the plan. It is only
 * markup: whoever draws it keeps the state and sends (data-op says what a tap does). */

export interface KeyContext {
  /** Name and icon of a learned button (or an action of the plan). */
  name(ref: string): string;
  icon(ref: string): string | null;
  /** The level reached (-1 when nothing is known yet). */
  level(piece: ControlPiece): number;
  on(piece: ControlPiece): boolean;
  /** The option chosen (-1 when nothing is known yet). */
  option(piece: ControlPiece): number;
  reading(piece: ControlPiece): { value: string; unit: string };
  samples(piece: ControlPiece): number[];
  chart?(piece: ControlPiece): HistorySeries & { status: 'loading' | 'offline' | 'ready' };
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const color = (value: string | undefined) => (value && HEX.test(value) ? value : '');
const text = pieceLabel;
export const glyph = (name: string | null | undefined): string =>
  name && /^mdi:[a-z0-9-]+$/.test(name) ? `<hm-icon icon="${name}" aria-hidden="true"></hm-icon>` : '';

/** 0.14 · a key without a symbol of its own takes one from its name («Speed 1» → fan speed,
 * «Timer 4H» → timer); with nothing to go on it has none: the same hand on every key said nothing. */
const NAME_ICONS: [RegExp, string][] = [
  [/(^|[\s/])(power|on\/off|on|off|encender|apagar|encendido)(?=[\s/]|$)/, 'mdi:power'],
  [/(^|\s)(\+|up|subir|más)$/, 'mdi:plus'],
  [/(^|\s)(−|-|down|bajar|menos)$/, 'mdi:minus'],
  [/(speed|velocidad|fan|ventila)/, 'mdi:fan'],
  [/(timer|temporizador|sleep)/, 'mdi:timer-outline'],
  [/(temp|°)/, 'mdi:thermometer'],
  [/(^|\s)(mode|modo)(\s|$)/, 'mdi:format-list-bulleted'],
  [/(swing|oscil|vane|lama)/, 'mdi:arrow-oscillating'],
  [/(rotat|girar)/, 'mdi:rotate-3d-variant'],
  [/(^|\s)(cool|fr[ií]o)(\s|$)/, 'mdi:snowflake'],
  [/(^|\s)(heat|calor)(\s|$)/, 'mdi:fire'],
  [/(^|\s)(dry|seco)(\s|$)/, 'mdi:water-percent'],
  [/(^|\s)eco(\s|$)/, 'mdi:leaf'],
  [/(turbo|boost|powerful)/, 'mdi:flash'],
  [/(night|noche)/, 'mdi:weather-night'],
  [/(bright|brillo|dimm)/, 'mdi:brightness-6'],
  [/(light|luz|lamp)/, 'mdi:lightbulb-outline'],
  [/(mute|silencio)/, 'mdi:volume-off'],
  [/(^|\s)(vol|volume|volumen)(\s|$)/, 'mdi:volume-high'],
  [/(^|\s)(open|abrir)(\s|$)/, 'mdi:arrow-up'],
  [/(^|\s)(close|cerrar)(\s|$)/, 'mdi:arrow-down'],
  [/(^|\s)(stop|parar)(\s|$)/, 'mdi:stop'],
  [/(^|\s)(play)(\s|$)/, 'mdi:play'],
  [/(^|\s)(pause|pausa)(\s|$)/, 'mdi:pause'],
  [/(^|\s)(home|inicio)(\s|$)/, 'mdi:home-outline'],
  [/(^|\s)(menu|menú)(\s|$)/, 'mdi:menu'],
  [/(^|\s)(back|volver)(\s|$)/, 'mdi:arrow-u-left-top'],
];
export function iconFromName(name: string): string | null {
  const words = name.trim().toLocaleLowerCase();
  return NAME_ICONS.find(([pattern]) => pattern.test(words))?.[1] ?? null;
}

/** The mark of a brand key: its icon, or its initials on its colour. */
export function brandMark(name: string, inKey = false): string {
  const brand = brandOf(name);
  const mark = brand?.[1] ? glyph(brand[1]) : `<b>${e(brandInitials(name))}</b>`;
  return `<span class="brandmark${inKey ? ' inkey' : ''}" style="--bc:${brand?.[2] ?? '#5f6e66'}" aria-hidden="true">${mark}</span>`;
}

/** Corner radius in pixels; old pieces said round or square. */
export function radiusOf(piece: ControlPiece): number {
  // 0.14 · a keypad is square with soft corners: round, it cut off the keys in its corners.
  if (piece.type === 'numpad') return Math.min(22, typeof piece.radius === 'number' ? piece.radius : 22);
  if (typeof piece.radius === 'number') return piece.radius;
  // 0.14: a round, pill or lamp form is round unless its corners were set by hand.
  if (piece.form === 'round' || piece.form === 'pill' || piece.form === 'lamp') return 999;
  if (piece.form === 'square') return 4;
  return piece.shape === 'round' ? 999 : piece.shape === 'square' ? 4 : LEVEL_TYPES.includes(piece.type) ? 14 : 14;
}

/** The look of a piece as CSS variables, read by the stylesheet below. */
/** 0.15 (mockup v18): each kind of key has its colour. It lights the key when it is on and, in
 * «Colourful», it is the key's colour. */
const FUNCTION_COLOR: Partial<Record<ControlPiece['type'], string>> = {
  toggle: '#E5534B',
  button: '#5B8DEF',
  preset: '#5B8DEF',
  control: '#5B8DEF',
  cycle: '#5B8DEF',
  slider: '#4F8FBF',
  knob: '#4F8FBF',
  updown: '#6F6BB8',
  steps: '#6F6BB8',
  modes: '#9B6DFF',
  dpad: '#2FB5A5',
  numpad: '#2FB5A5',
  transport: '#2FB5A5',
  colors: '#2FB5A5',
  indicator: '#E89A2C',
  graph: '#E89A2C',
};
export function keyVars(piece: ControlPiece): string {
  const vars: string[] = [];
  const power = piece.type === 'toggle' || /power|encend|apag|on.?off/i.test(`${piece.icon ?? ''} ${piece.label ?? ''}`);
  vars.push(`--fa:${power ? '#E5534B' : (FUNCTION_COLOR[piece.type] ?? '#4F7A5A')}`);
  const brand = piece.brand ? brandOf(piece.brand) : undefined;
  const bg = color(piece.bg) || (piece.brand ? (brand?.[2] ?? '#5f6e66') : '');
  const fg = color(piece.fg) || (piece.brand ? '#FFFFFF' : '');
  if (bg) vars.push(`--kbg:${bg}`);
  if (fg) vars.push(`--kfg:${fg}`);
  if (color(piece.border)) vars.push(`--kbd:${piece.border}`);
  if (color(piece.active)) vars.push(`--kon:${piece.active}`);
  if (piece.fontSize) vars.push(`--fs:${piece.fontSize}px`);
  if (piece.fontWeight) vars.push(`--fw:${piece.fontWeight}`);
  if (piece.iconSize) vars.push(`--isz:${piece.iconSize}px`);
  if (piece.valueSize) vars.push(`--vsz:${piece.valueSize}px`);
  const radius = radiusOf(piece);
  vars.push(`--rad:${radius >= 999 ? '999px' : `${radius}px`}`);
  return vars.join(';');
}

export function keyClasses(piece: ControlPiece, on: boolean): string {
  const info = ['indicator', 'graph', 'title', 'separator'].includes(piece.type);
  return [
    'k',
    `t-${piece.type}`,
    info ? 'kinfo' : (piece.relief ?? 'raised'),
    on ? 'on' : '',
    color(piece.border) ? 'bd' : '',
    piece.orientation === 'vertical' ? 'vertical' : '',
    piece.form ? `f-${piece.form}` : '',
    piece.style ? `st-${piece.style}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** What the face of a key shows: icon, text or both (what the designer hides is gone). */
function face(piece: ControlPiece, iconHtml: string, label: string): string {
  const icon = piece.hideIcon ? '' : iconHtml;
  const words = piece.hideLabel || !label ? '' : `<span class="kt">${e(text(label))}</span>`;
  return icon + words || `<span class="kt">${e(text(label || '·'))}</span>`;
}

const part = (op: string, icon: string, label: string, disabled = false) =>
  `<button type="button" class="kpart" data-op="${op}" aria-label="${e(label)}" title="${e(label)}"${disabled ? ' disabled' : ''}>${glyph(icon)}</button>`;

/** The middle of a level piece: its value, its name, dots or its own text. */
function middle(piece: ControlPiece, index: number, count: number): string {
  const named = !!(piece.names || piece.values);
  const display = piece.display ?? (named ? 'value' : 'text');
  if (display === 'text' || display === 'list' || !named)
    return `<span class="kt">${e(text(piece.label ?? ''))}</span>`;
  if (display === 'dots')
    return `<span class="kdots">${Array.from({ length: Math.min(8, count) }, (_, j) => `<i class="${j <= Math.round((index / Math.max(1, count - 1)) * (Math.min(8, count) - 1)) && index >= 0 ? 'on' : ''}"></i>`).join('')}</span>`;
  const value = index >= 0 ? levelText(piece, index) : '–';
  const caption = piece.label && !piece.hideLabel ? `<small class="ksub">${e(text(piece.label))}</small>` : '';
  return `<b class="kval">${e(value)}</b>${caption}`;
}

/** The inside of a piece (the box around it is the caller's). */
export function keyContent(piece: ControlPiece, ctx: KeyContext): string {
  const refs = piece.buttons;
  const label = piece.label ?? (refs[0] ? ctx.name(refs[0]) : '');
  const iconOf = (ref?: string) => piece.icon ?? (ref ? ctx.icon(ref) : null);
  // 0.14: a piece with a form of its own (thermostat, segments, bars, window…) is drawn there.
  const formed = formContent(piece, ctx, p => keyContent(p, ctx));
  if (formed !== null) return formed;
  switch (piece.type) {
    case 'button':
    case 'control': {
      const mark = piece.brand
        ? brandMark(piece.brand, true)
        : moving(piece, glyph(iconOf(refs[0]) ?? iconFromName(text(label))), false);
      return `<button type="button" class="kface" data-op="press" aria-label="${e(text(label))}">${face(piece, mark, label)}</button>`;
    }
    case 'toggle': {
      const on = ctx.on(piece);
      return `<button type="button" class="kface" data-op="toggle" aria-pressed="${on}" aria-label="${e(text(label))}">${face(piece, moving(piece, glyph(iconOf(refs[0]) ?? 'mdi:power'), on), label)}</button>`;
    }
    case 'preset':
      return `<button type="button" class="kface" data-op="preset" aria-label="${e(text(piece.label ?? t('Secuencia')))}">${face(piece, glyph(piece.icon ?? 'mdi:playlist-play'), piece.label ?? t('Secuencia'))}</button>`;
    case 'updown':
    case 'slider':
    case 'steps':
    case 'knob': {
      const count = levelCount(piece);
      const index = ctx.level(piece);
      const vertical = piece.orientation === 'vertical';
      const name = text(piece.label ?? t('Nivel'));
      const atTop = !piece.wrap && count > 0 && index >= count - 1;
      const atBottom = !piece.wrap && count > 0 && index === 0;
      const up = part(
        'inc',
        vertical || piece.type === 'updown' ? 'mdi:chevron-up' : 'mdi:plus',
        t('Subir {name}', { name }),
        atTop,
      );
      const down = part(
        'dec',
        vertical || piece.type === 'updown' ? 'mdi:chevron-down' : 'mdi:minus',
        t('Bajar {name}', { name }),
        atBottom,
      );
      if (piece.type === 'steps' && count > 0 && count <= 12)
        return `<div class="ksteps${vertical ? ' v' : ''}" role="group" aria-label="${e(name)}">${Array.from({ length: count }, (_, j) => `<button type="button" data-op="set" data-v="${j}" aria-pressed="${j === index}">${e(levelText(piece, j))}</button>`).join('')}</div>`;
      if (piece.type === 'slider') {
        const p = count > 1 && index >= 0 ? (index / (count - 1)) * 100 : 0;
        const value = index >= 0 ? levelText(piece, index) : '–';
        return `<div class="kbar${vertical ? ' v' : ''}">${down}<div class="ktrack" data-op="track" role="slider" tabindex="0" aria-orientation="${vertical ? 'vertical' : 'horizontal'}" aria-label="${e(name)}" aria-valuemin="0" aria-valuemax="${Math.max(0, count - 1)}" aria-valuenow="${Math.max(0, index)}" aria-valuetext="${e(value)}"><i style="${vertical ? 'height' : 'width'}:${p}%"></i></div>${up}${piece.display !== 'text' && (piece.names || piece.values) ? `<span class="kbarv" aria-hidden="true">${e(value)}</span>` : ''}</div>`;
      }
      if (piece.type === 'knob') {
        const p = count > 1 && index >= 0 ? (index / (count - 1)) * 100 : 0;
        return `<div class="kknob">${down}<span class="dial" style="--p:${p}"><b>${e(index >= 0 ? levelText(piece, index) : '–')}</b></span>${up}</div>`;
      }
      return `<div class="krock${vertical ? ' v' : ' h'}">${vertical ? up : down}<div class="kmid">${middle(piece, index, count)}</div>${vertical ? down : up}</div>`;
    }
    case 'modes': {
      const chosen = ctx.option(piece);
      const option = (j: number) => ({
        label: piece.options?.[j]?.label ?? ctx.name(refs[j]),
        icon: piece.options?.[j]?.icon ?? ctx.icon(refs[j]),
      });
      if (piece.display === 'list')
        return `<label class="klist">${glyph(option(Math.max(0, chosen)).icon)}<select data-op="pick" aria-label="${e(text(piece.label ?? t('Modo')))}">${chosen < 0 ? '<option value="" selected>–</option>' : ''}${refs.map((_, j) => `<option value="${j}"${j === chosen ? ' selected' : ''}>${e(text(option(j).label))}</option>`).join('')}</select>${glyph('mdi:chevron-down')}</label>`;
      return `<div class="kmodes" role="group" aria-label="${e(text(piece.label ?? t('Modo')))}">${refs
        .map((_, j) => {
          const item = option(j);
          return `<button type="button" data-op="mode" data-v="${j}" aria-pressed="${j === chosen}" aria-label="${e(text(item.label))}" title="${e(text(item.label))}">${piece.hideIcon ? '' : glyph(item.icon)}${piece.hideLabel ? '' : `<span>${e(text(item.label))}</span>`}</button>`;
        })
        .join('')}</div>`;
    }
    case 'cycle': {
      const chosen = ctx.option(piece);
      const j = chosen < 0 ? 0 : chosen;
      const item = {
        label: piece.options?.[j]?.label ?? ctx.name(refs[j]),
        icon: piece.options?.[j]?.icon ?? piece.icon ?? ctx.icon(refs[j]),
      };
      return `<button type="button" class="kface col" data-op="cycle" aria-label="${e(text(`${piece.label ?? ''} ${item.label}`.trim()))}">${face(piece, glyph(item.icon ?? 'mdi:repeat'), item.label)}</button>`;
    }
    case 'indicator': {
      const { value, unit } = ctx.reading(piece);
      return `<div class="kread">${piece.label && !piece.hideLabel ? `<small>${e(text(piece.label))}</small>` : ''}<b data-reading="${e(piece.id)}">${piece.hideIcon ? '' : glyph(piece.icon)}${e(value)}${unit ? ` <em>${e(unit)}</em>` : ''}</b></div>`;
    }
    case 'graph':
      return chartFace(piece, ctx);
    case 'title':
      return `<div class="ktitle">${glyph(piece.icon)}${e(text(piece.label ?? ''))}</div>`;
    case 'separator':
      return '<div class="ksep"></div>';
    case 'canvas':
      return '';
    default: {
      if (!isBlock(piece.type)) return '';
      const slots = piece.slots ?? {};
      const key = (slot: string, name: string, icon: string, cls = '') => {
        const ref = slots[slot];
        const said = ref ? `${tc('control', name)} · ${ctx.name(ref)}` : tc('control', name);
        return `<button type="button" class="${cls}" data-op="slot" data-v="${slot}" aria-label="${e(said)}" title="${e(said)}"${ref ? '' : ' disabled'}${piece.type === 'colors' ? ` style="--cc:${KEY_COLORS[slot]}"` : ''}>${icon ? glyph(icon) : piece.type === 'colors' ? '' : e(slot === 'ok' ? 'OK' : tc('control', name))}</button>`;
      };
      const all = BLOCK_SLOTS[piece.type];
      if (piece.type === 'dpad')
        return `<div class="kdpad">${key('up', 'Arriba', 'mdi:chevron-up', 'du')}${key('left', 'Izquierda', 'mdi:chevron-left', 'dl')}${key('ok', 'OK', '', 'dok')}${key('right', 'Derecha', 'mdi:chevron-right', 'dr')}${key('down', 'Abajo', 'mdi:chevron-down', 'dd')}</div>`;
      if (piece.type === 'numpad')
        return `<div class="knum">${all.map(([slot, name, icon]) => key(slot, name, icon)).join('')}</div>`;
      if (piece.type === 'transport')
        return `<div class="ktrans">${all
          .filter(([slot]) => piece.w > 2 || ['rew', 'play', 'ff'].includes(slot))
          .map(([slot, name, icon]) => key(slot, name, icon))
          .join('')}</div>`;
      return `<div class="kcolors">${all.map(([slot, name]) => key(slot, name, '')).join('')}</div>`;
    }
  }
}

export const KEY_COLORS: Record<string, string> = {
  red: '#d0453a',
  green: '#3f8f5f',
  yellow: '#d9b21f',
  blue: '#3f7fbf',
};

/** A small line of the last readings; flat while there is only one. */
export function sparkline(values: number[], width = 100, height = 30): string {
  if (values.length < 2)
    return `<svg class="spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><path class="line" d="M0 ${height / 2}H${width}"/></svg>`;
  const low = Math.min(...values),
    high = Math.max(...values),
    span = high - low || 1;
  const points = values.map(
    (value, index) =>
      `${((index / (values.length - 1)) * width).toFixed(1)} ${(height - 3 - ((value - low) / span) * (height - 6)).toFixed(1)}`,
  );
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M${points.join('L')}L${width} ${height}L0 ${height}Z"/><path class="line" d="M${points.join('L')}"/></svg>`;
}

export function chartSource(piece: ControlPiece): ControlPiece {
  return piece.type === 'graph'
    ? piece
    : { ...piece, reading: piece.chart?.reading, attribute: piece.chart?.attribute };
}

export function chartFace(piece: ControlPiece, ctx: KeyContext, compact = false): string {
  const { value, unit } = ctx.reading(chartSource(piece));
  const series = ctx.chart?.(piece);
  return `<div class="kread kgraph${compact ? ' inset-chart' : ''}">${!compact && piece.label && !piece.hideLabel ? `<small>${e(text(piece.label))}</small>` : ''}<b data-reading="${e(piece.id)}">${e(value)}${unit ? ` <em>${e(unit)}</em>` : ''}</b><span data-spark="${e(piece.id)}">${series ? historyChart(piece, series) : sparkline(ctx.samples(piece))}</span></div>`;
}

export function historyChart(
  piece: ControlPiece,
  series: HistorySeries & { status: 'loading' | 'offline' | 'ready' },
): string {
  const { from, to, samples, status } = series;
  const { scale, min, max, style } = piece.chart ?? {};
  const transform = scale === 'log' ? Math.log10 : (value: number) => value;
  const values = samples
    .flatMap(point => (point.value === null ? [] : [transform(point.value)]))
    .filter(Number.isFinite);
  const statusText = status === 'offline' ? t('Sin conexión') : status === 'loading' ? t('Cargando…') : t('Sin datos');
  if (!values.length || status === 'offline') return `<small class="chart-status">${e(statusText)}</small>`;
  const fixed = scale === 'fixed' && min !== undefined && max !== undefined && max > min;
  const low = fixed ? min : Math.min(...values);
  const high = fixed ? max : Math.max(...values);
  const runs: string[][] = [];
  let run: string[] | undefined;
  const x = (at: number) => Math.max(0, Math.min(100, (100 * (at - from)) / Math.max(1, to - from)));
  for (const point of samples) {
    const value = point.value === null ? NaN : transform(point.value);
    if (!Number.isFinite(value)) {
      run = undefined;
      continue;
    }
    const y = high === low ? 15 : Math.max(2, Math.min(28, 28 - (26 * (value - low)) / (high - low)));
    if (!run) {
      run = [];
      runs.push(run);
    }
    run.push(`${x(point.at).toFixed(2)} ${y.toFixed(2)}`);
  }
  const paths = runs
    .map(points => {
      const first = points[0].split(' ')[0];
      const last = points.at(-1)!.split(' ')[0];
      if (points.length === 1)
        return `<circle class="chart-point" cx="${first}" cy="${points[0].split(' ')[1]}" r="1"/>`;
      const line = `M${points.join('L')}`;
      return (
        (style === 'line' ? '' : `<path class="fill" d="${line}L${last} 30H${first}Z"/>`) +
        `<path class="line" d="${line}"/>`
      );
    })
    .join('');
  // In the app's language (the one of Home Assistant), not the browser's: «Sat 9:28 AM», not «sáb, 9:28 a. m.».
  const time = new Intl.DateTimeFormat(
    getLanguage(),
    piece.period === '7d' || piece.period === '30d'
      ? { month: 'short', day: 'numeric' }
      : piece.period === '1h'
        ? { hour: 'numeric', minute: '2-digit' }
        : { weekday: 'short', hour: 'numeric', minute: '2-digit' },
  );
  const start = e(time.format(from)),
    end = e(time.format(to));
  const limits = new Intl.NumberFormat(getLanguage(), { maximumSignificantDigits: 4 });
  const unscale = scale === 'log' ? (value: number) => 10 ** value : (value: number) => value;
  const range =
    piece.h >= 2 && low !== high
      ? `<span class="chart-scale"><span>${e(limits.format(unscale(low)))}</span><span>${e(limits.format(unscale(high)))}</span></span>`
      : '';
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label="${e(t('Historial'))} · ${start} – ${end}">${paths}</svg>${range}<span class="chart-axis"><time>${end}</time><time>${start}</time></span>`;
}

/** The body of the control: theme, colour, corners and the space between keys. */
export function bodyVars(canvas: ControlPiece | undefined): { theme: RemoteTheme | 'hm'; style: string; cls: string } {
  const style: string[] = [];
  if (canvas && color(canvas.bg)) style.push(`--rbody:${canvas.bg}`);
  if (canvas && typeof canvas.radius === 'number') style.push(`--rrad:${canvas.radius}px`);
  if (canvas?.gap) style.push(`--gap:${canvas.gap}px`);
  // 0.14: the control's style (or the one of its old theme) and one accent colour for all its keys.
  if (canvas && color(canvas.accent)) style.push(`--racc:${canvas.accent}`);
  // 0.14 · M: a control with no style or theme of its own follows the general style (Settings › Appearance).
  const general = globalControlStyle();
  const cls = canvas?.style ? `st-${canvas.style}` : general !== 'normal' ? `st-${general}` : '';
  return { theme: 'hm', style: style.join(';'), cls };
}

/** Keys and bodies. "hm" is the theme of a control that never chose one: Home Manager's own colours. */
export const keyStyles =
  `
.body{--rbody:linear-gradient(160deg,#2F3833,#1C211E);--rkey:#3B433E;--rfg:#EEF2EC;--racc:#8FD19E;--rsub:#B9C6BD;--rtrack:#262C28;--rrad:28px;
  position:relative;border-radius:var(--rrad);background:var(--rbody);color:var(--rfg);border:1px solid transparent;box-shadow:0 12px 30px rgba(0,0,0,.25)}
.body.theme-grafito,.body.theme-claro,.body.theme-arena,.body.theme-vidrio{border-color:transparent;box-shadow:0 28px 50px -22px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.14),inset 0 1px 0 rgba(255,255,255,.14),inset 0 -2px 0 rgba(0,0,0,.18)}
.body.theme-grafito{--rbody:linear-gradient(160deg,#323a35,#1b1f1c);--rkey:#3b433e;--rfg:#eef2ec;--racc:#8fd19e;--rsub:#9aa59f}
.body.theme-claro{--rbody:linear-gradient(160deg,#ffffff,#eceee9);--rkey:#f5f7f3;--rfg:#1f2a24;--racc:#4f7a5a;--rsub:#6b7a72}
.body.theme-arena{--rbody:linear-gradient(160deg,#f4ede1,#e2d5bf);--rkey:#fcf8f1;--rfg:#3a2f22;--racc:#b0743a;--rsub:#8a7a66}
.body.theme-vidrio{--rbody:linear-gradient(160deg,rgba(255,255,255,.3),rgba(255,255,255,.1));--rkey:rgba(255,255,255,.2);--rfg:#fff;--racc:rgba(255,255,255,.92);--rsub:rgba(255,255,255,.75);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border-color:rgba(255,255,255,.4)}
.body.theme-vidrio .k.on,.body.theme-vidrio [aria-pressed=true]{color:#1f2a24!important}
.k{--kbg:var(--rkey);--kfg:var(--rfg);--kon:var(--fa,var(--racc));--fs:13px;--fw:500;--isz:22px;
  position:relative;display:flex;border-radius:var(--rad,14px);background:var(--kbg);color:var(--kfg);font-size:var(--fs);font-weight:var(--fw);min-width:0;min-height:0;overflow:hidden;transition:transform .08s,filter .15s,box-shadow .15s;user-select:none;-webkit-user-select:none}
.k.raised{background:linear-gradient(180deg,color-mix(in srgb,var(--kbg) 84%,#fff) 0%,var(--kbg) 42%,color-mix(in srgb,var(--kbg) 90%,#000) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 2px 3px rgba(0,0,0,.22),0 1px 1px rgba(0,0,0,.14)}
.k.flat{box-shadow:none}
.k.outline{background:transparent;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--kfg) 42%,transparent)}
.k.bd{outline:2px solid var(--kbd);outline-offset:-2px}
.k.on{--kbg:var(--kon);--kfg:#fff}
.k hm-icon{--mdc-icon-size:var(--isz);color:inherit;flex:none}
.k button,.k select{border:0;background:transparent;color:inherit;font:inherit;padding:0;min-width:0;min-height:0;border-radius:0;box-shadow:none}
.k button:disabled{opacity:.35;cursor:default}
.kface{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:4px 8px}
.kface.col{flex-direction:column;gap:2px}
.kt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;letter-spacing:.01em}
.kface>hm-icon,.kface>.sa{min-width:var(--isz);min-height:var(--isz)}.kface>.kt{max-width:100%}.kface.stack{flex-direction:column;gap:2px}.kface.bare>.kt{display:none}
.kt.wrap{white-space:normal;text-align:center;line-height:1.1;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:break-word}
.live-keys .k button:not(:disabled):active,.live-keys .k:has(>.kface:active){transform:scale(.94)}
.k.press{animation:hm-kpress .2s ease}.k.flash{animation:hm-kflash .55s ease}.k.failed{box-shadow:inset 0 0 0 2px var(--hm-alert)}
@keyframes hm-kpress{50%{transform:scale(.93);filter:brightness(.9)}}
@keyframes hm-kflash{from{box-shadow:0 0 0 4px color-mix(in srgb,var(--kon) 70%,transparent)}}
.krock{flex:1;display:flex;min-width:0}.krock.v{flex-direction:column}
.kpart{display:grid;place-items:center;flex:none}
.krock.v .kpart{height:32%}.krock.h .kpart{width:30%}
.kpart:hover:not(:disabled){background:color-mix(in srgb,var(--kfg) 8%,transparent)}
.kmid{flex:1;display:grid;place-items:center;align-content:center;text-align:center;min-width:0;min-height:0;gap:1px}
.kval{font-size:var(--vsz,22px);font-weight:500;line-height:1;font-variant-numeric:tabular-nums}
.ksub{font-size:10px;color:color-mix(in srgb,var(--kfg) 62%,transparent)}
.kdots{display:flex;gap:4px}.kdots i{width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--kfg) 25%,transparent)}.kdots i.on{background:var(--kon)}
.ksteps{flex:1;display:flex;gap:4px;padding:5px;min-width:0}.ksteps.v{flex-direction:column-reverse}
.ksteps button{flex:1;border-radius:max(4px,calc(min(var(--rad,14px),20px) - 4px));background:color-mix(in srgb,var(--kfg) 9%,transparent);font-size:var(--fs);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ksteps button[aria-pressed=true]{background:var(--kon);color:#fff;font-weight:600}
.kbar{flex:1;display:flex;align-items:center;gap:4px;padding:0 4px;position:relative;min-width:0}.kbar.v{flex-direction:column-reverse;padding:4px 0}
.kbar .kpart,.kknob .kpart{width:28px;height:28px;border-radius:50%}
.ktrack{flex:1;height:8px;border-radius:99px;background:color-mix(in srgb,var(--kfg) 18%,transparent);position:relative;overflow:hidden;cursor:pointer}
.kbar.v .ktrack{width:clamp(24px,60%,44px);min-height:16px;height:auto;align-self:auto;background:none}
.kbar.v .ktrack:before,.kbar.v .ktrack i{content:'';position:absolute;width:min(8px,30%);left:50%;right:auto;transform:translateX(-50%);border-radius:99px}
.kbar.v .ktrack:before{inset-block:0;background:color-mix(in srgb,var(--kfg) 18%,transparent)}
.ktrack i{position:absolute;left:0;bottom:0;top:0;background:var(--kon);border-radius:inherit}.kbar.v .ktrack i{top:auto}
.kbarv{position:absolute;top:3px;left:50%;transform:translateX(-50%);font-size:10px;color:color-mix(in srgb,var(--kfg) 70%,transparent);pointer-events:none}
.kbar.v .kbarv{top:50%;left:12%;transform:translateY(-50%);font-size:clamp(10px,var(--vsz,16px),22px);font-weight:700;color:var(--kfg);background:var(--kbg);border-radius:5px;padding:1px 2px}
.ktrack:focus-visible{outline:2px solid var(--racc);outline-offset:-2px}
.kgraph{min-width:0;gap:2px}
.kread.kgraph{display:flex;flex-direction:column;justify-content:center;min-height:0;overflow:hidden}.kgraph>small,.kgraph>b{flex:none}
.kgraph [data-spark]{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}.kgraph .spark{flex:0 1 28px;min-height:6px}
.kgraph .chart-axis,.kgraph .chart-scale{flex:none}.kgraph.tight .chart-axis,.kgraph.tight .chart-scale{display:none}.kgraph.tighter>small{display:none}
.chart-axis{display:flex;flex-flow:row-reverse wrap;justify-content:space-between;column-gap:6px;font-size:9px;line-height:1.15;height:1.15em;overflow:hidden}.chart-axis time{white-space:nowrap}
.chart-status{display:block}
.key-with-chart{flex-direction:column}.inset-chart{flex:0 1 auto;width:100%;padding:2px 5px;pointer-events:none}
.inset-chart b{font-size:12px}.inset-chart .spark{height:12px;flex-basis:12px}.inset-chart .chart-axis{display:none}
.chart-scale{display:flex;justify-content:space-between;font-size:9px}
.kgraph [data-spark]{min-width:0;width:100%}
.chart-point{fill:var(--kon,var(--racc))}
.kembed .absolute-widget{width:100%;padding:5px;display:grid;gap:4px}
.kembed .absolute-widget label{display:grid;gap:3px;font:inherit;min-width:0}
.kembed .absolute-widget label span{font-size:11px;line-height:1.1}
.kembed .absolute-widget input[type=checkbox]{justify-self:start;inline-size:24px;block-size:24px;min-height:0;accent-color:var(--kon);margin:0}
.kembed .absolute-widget :is(input:not([type=checkbox]),select,button){width:100%;min-width:0;height:28px;min-height:28px;padding-block:0;box-sizing:border-box;font:inherit}
.kembed .absolute-widget select{color:var(--kfg);background:var(--kbg)}
.kembed .absolute-widget :is(input,select,button):focus-visible{outline:2px solid var(--kon);outline-offset:1px}
.kknob{flex:1;display:flex;align-items:center;justify-content:space-between;padding:0 6px;min-width:0}
.dial{width:min(64%,76px);aspect-ratio:1;border-radius:50%;background:conic-gradient(from -135deg,var(--kon) calc(var(--p) * .75%),color-mix(in srgb,var(--kfg) 15%,transparent) 0 75%,transparent 0);display:grid;place-items:center}
.dial b{width:76%;aspect-ratio:1;border-radius:50%;background:var(--kbg);display:grid;place-items:center;font-size:13px;font-weight:500;box-shadow:0 2px 5px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.15)}
.kmodes{flex:1;display:flex;gap:4px;padding:5px;min-width:0}
.kmodes button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border-radius:max(4px,calc(min(var(--rad,14px),20px) - 4px));font-size:var(--fs);min-width:0}
.kmodes button span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.kmodes.tight button>span{display:none}
.kmodes.wrap button>span,.fseg.wrap button>.kt{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.1;text-align:center;overflow-wrap:normal}.kmodes.small button>span,.fseg.small button>.kt{font-size:.85em}
.kmodes button:hover{background:color-mix(in srgb,var(--kfg) 8%,transparent)}.kmodes button[aria-pressed=true]{background:var(--kon);color:#fff}
.klist{flex:1;display:flex;align-items:center;gap:6px;padding:0 10px;min-width:0;cursor:pointer}.klist select{flex:1;appearance:none;-webkit-appearance:none;cursor:pointer;min-height:100%}
.klist select option{color:#1f2a24}
.kinfo{background:transparent!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--rfg) 16%,transparent)!important}
.k.t-title,.k.t-separator{box-shadow:none!important}
.kread{flex:1;display:grid;align-content:center;padding:4px 12px;gap:1px;min-width:0}
.kread small{font-size:var(--fs);color:var(--rsub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kread b{font-size:var(--vsz,20px);font-weight:500;font-variant-numeric:tabular-nums;display:flex;align-items:center;gap:6px}.kread em{font-style:normal;font-size:12px;color:var(--rsub)}
.spark{width:100%;height:28px}.spark .line{fill:none;stroke:var(--kon,var(--racc));stroke-width:2;vector-effect:non-scaling-stroke}.spark .fill{fill:color-mix(in srgb,var(--kon,var(--racc)) 20%,transparent)}
.ktitle{flex:1;display:flex;align-items:center;gap:6px;font-size:var(--fs);font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--rsub);padding:0 6px;min-width:0}
.ksep{flex:1;align-self:center;height:1px;background:color-mix(in srgb,var(--rfg) 18%,transparent);margin:0 6px}
.kdpad{position:relative;flex:1}
.kdpad button{position:absolute;display:grid;place-items:center}
.kdpad button:hover:not(:disabled){background:color-mix(in srgb,var(--kfg) 8%,transparent)}
.kdpad .du{top:0;left:30%;width:40%;height:30%}.kdpad .dd{bottom:0;left:30%;width:40%;height:30%}
.kdpad .dl{left:0;top:30%;width:30%;height:40%}.kdpad .dr{right:0;top:30%;width:30%;height:40%}
.kdpad .dok{left:30%;top:30%;width:40%;height:40%;border-radius:50%;background:color-mix(in srgb,var(--kfg) 8%,var(--kbg));box-shadow:0 0 0 4px color-mix(in srgb,#000 12%,transparent),0 3px 6px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.18);font-weight:600;font-size:14px;letter-spacing:.04em}
.knum{flex:1;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px}
.knum button{border-radius:12px;background:color-mix(in srgb,var(--kfg) 8%,transparent);font-size:17px;font-weight:500;display:grid;place-items:center}
.knum button:hover:not(:disabled){background:color-mix(in srgb,var(--kfg) 14%,transparent)}
.ktrans{flex:1;display:flex;justify-content:space-around;align-items:center;padding:0 6px}
.ktrans button{width:40px;height:40px;border-radius:50%;display:grid;place-items:center}
.ktrans button:hover:not(:disabled){background:color-mix(in srgb,var(--kfg) 10%,transparent)}
.kcolors{flex:1;display:flex;gap:8px;padding:12px}
.kcolors button{flex:1;border-radius:99px!important;background:var(--cc)!important;box-shadow:inset 0 -3px 0 rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.3)!important}
.brandmark{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#fff;font-weight:700;font-size:12px;background:var(--bc);flex:none;letter-spacing:-.02em}
.brandmark hm-icon{--mdc-icon-size:18px}
.brandmark.inkey{width:auto;height:auto;background:transparent;font-size:calc(var(--isz) * .7)}.brandmark.inkey hm-icon{--mdc-icon-size:var(--isz)}
@media(prefers-reduced-motion:reduce){.k.press,.k.flash{animation:none}}
.widget.waiting>.content{opacity:.42;filter:grayscale(.7)}
:host{position:relative}
.khelp{position:absolute;top:-12px;right:-12px;margin:0;z-index:4;width:28px;height:28px;box-shadow:0 1px 4px rgba(0,0,0,.18);min-height:0;padding:0;border-radius:50%;border:1.5px solid var(--hm-brand);background:var(--hm-surface);color:var(--hm-brand);font-weight:700;font-size:15px;display:grid;place-items:center;cursor:pointer}@media(hover:hover){.khelp:hover:not(:disabled){background:color-mix(in srgb,var(--hm-brand) 12%,var(--hm-surface))}}.khelp[aria-pressed=true],.khelp[aria-pressed=true]:hover:not(:disabled){background:var(--hm-brand);color:var(--hm-on-accent,#fff);border-color:var(--hm-brand)}@media(hover:hover){.khelp[aria-pressed=true]:hover:not(:disabled){background:color-mix(in srgb,var(--hm-brand) 85%,#000)}}
.knum-help{position:relative;align-self:start;justify-self:start;margin:-8px 0 0 -8px;z-index:3;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:var(--hm-brand);color:var(--hm-on-accent,#fff);font-size:11px;font-weight:700;display:grid;place-items:center;pointer-events:none;box-shadow:0 0 0 2px var(--hm-surface)}
.khelp-list{margin:10px 0 0;padding:0;list-style:none;display:grid;gap:4px;font-size:13px;color:var(--hm-ink)}.khelp-list li{display:flex;gap:8px;align-items:baseline}.khelp-list b{min-width:18px;height:18px;padding:0 4px;border-radius:9px;background:var(--hm-brand);color:var(--hm-on-accent,#fff);font-size:11px;display:inline-grid;place-items:center;flex:none}
.kwant{position:absolute;top:5px;right:5px;z-index:3;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;background:var(--hm-warn,#d98b1f);color:#fff;font-size:12px;font-weight:700;line-height:1;pointer-events:none;box-shadow:0 1px 3px rgba(0,0,0,.25)}
` + formStyles;

/** The body of a drawn control: its theme and its grid. */
export function remoteShell(
  look: { theme: string; style: string; cls?: string },
  editing: boolean,
  columns: number,
  gap: number,
  inner: string,
): string {
  return `<div class="body theme-${look.theme}${look.cls ? ` ${look.cls}` : ''}${editing ? ' editing' : ' live-keys'}" style="--cols:${columns};--gap:${gap}px;${look.style}"><div class="grid">${inner}</div><p class="live" role="status" aria-live="polite"></p></div>`;
}

/** 0.14 · «?»: a piece's number, on the outer corner of its first cell (inside, it covered the name). */
export const helpNumber = (piece: { x: number; y: number }, n: number): string =>
  `<span class="knum-help" aria-hidden="true" style="grid-column:${piece.x + 1};grid-row:${piece.y + 1}">${n}</span>`;

/** One piece in its cell of the grid, with its look. */
export function keyWidget(
  widget: ControlPiece,
  classes: string,
  attributes: string,
  content: string,
  tools: string,
  editing: boolean,
): string {
  return `<div class="widget ${classes}" data-widget="${e(widget.id)}" style="grid-column:${widget.x + 1}/span ${widget.w};grid-row:${widget.y + 1}/span ${widget.h};${keyVars(widget)}"${attributes}><div class="content"${editing ? ' inert' : ''}>${content}</div>${tools}</div>`;
}

export const remoteViewStyles = (row: number, gap: number) => `
:host([bare]){height:100%}
:host([bare]) .body{--rkey:#FFFFFF;--rfg:#1F2A24;--rsub:#5F6E66;--rtrack:#E3E7E1;--rbody:transparent;max-width:none;height:100%;padding:0;border:0;box-shadow:none;background:transparent;border-radius:0}
:host([bare]) .grid{height:100%;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(0,1fr)}
:host([bare]) .live{display:none}
:host([bare]) .k.raised{box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 2px 6px rgba(0,0,0,.2),0 1px 1px rgba(0,0,0,.12)}
:host{display:block}
.body{position:relative;container-type:inline-size;max-width:max(240px,calc(var(--cols,4) * (64px + var(--gap,10px)) - var(--gap,10px) + 36px));width:100%;margin:0 auto;padding:22px 18px 18px;box-sizing:border-box}
.grid{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));grid-auto-rows:min(${row}px,calc((100cqi - (var(--cols,4) - 1) * var(--gap,${gap}px)) / var(--cols,4)));gap:var(--gap,${gap}px);position:relative}
.widget{position:relative}
.widget>.content{flex:1;display:flex;min-width:0;min-height:0}
.kembed{flex:1;display:flex;flex-direction:column;min-width:0;padding:4px;background:var(--hm-surface);color:var(--hm-ink)}
.live{min-height:18px;margin:12px 0 0;font-size:13px;text-align:center;color:var(--rsub)}.live.error{color:var(--hm-alert)}
.empty{grid-column:1/-1;text-align:center;color:var(--rsub);font-size:14px;align-self:center}
.cell{border:1px dashed color-mix(in srgb,var(--rfg) 16%,transparent);border-radius:12px;pointer-events:none}
.editing .widget{cursor:grab;touch-action:none;z-index:1;overflow:visible}
.editing .widget:focus-visible{box-shadow:var(--hm-focus)}
.editing .content{pointer-events:none}
.widget.dragging{opacity:.85;z-index:4;cursor:grabbing}
.widget.selected{outline:2px solid #5aa9ff;outline-offset:3px}
.widget.running{animation:hm-preset 1s ease-in-out infinite alternate}
.tools{position:absolute;top:-12px;right:-8px;display:flex;gap:4px;z-index:3}
.tools button{min-height:32px;height:32px;width:32px;padding:0;border-radius:50%;box-shadow:var(--hm-shadow);font-size:15px;line-height:1;background:var(--hm-surface);color:var(--hm-ink)}
.tools .remove{color:var(--hm-alert)}
.resize{position:absolute;width:12px;height:12px;border-radius:4px;background:#fff;border:2px solid #5aa9ff;z-index:3;touch-action:none;box-sizing:border-box}
.resize.se{right:-8px;bottom:-8px;cursor:nwse-resize}.resize.e{right:-8px;top:50%;margin-top:-6px;cursor:ew-resize}.resize.s{bottom:-8px;left:50%;margin-left:-6px;cursor:ns-resize}
:host(:not([data-designer])) .resize.se{width:22px;height:22px;right:-6px;bottom:-6px;border-radius:7px;background:var(--hm-brand);border:0}
:host([data-designer]) .widget:not(.alone) .resize{display:none}
.mini{position:absolute;top:-36px;right:-6px;display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--hm-surface);box-shadow:var(--hm-shadow);z-index:5}
.mini button{display:grid;place-items:center;width:26px;height:26px;min-height:26px;padding:0;border:0;border-radius:9px;background:transparent;color:var(--hm-ink)}@media(pointer:coarse){.mini{top:-44px}.mini button{width:36px;height:36px;min-height:36px}}
.mini button:hover{background:var(--hm-surface-2)}.mini .danger{color:var(--hm-alert)}.mini hm-icon{--mdc-icon-size:18px}
@keyframes hm-preset{to{box-shadow:0 0 0 4px color-mix(in srgb,var(--kon) 45%,transparent)}}
.widget.lit{z-index:2;box-shadow:0 0 0 3px var(--hm-brand),0 0 22px color-mix(in srgb,var(--hm-brand) 60%,transparent);animation:hm-lit 1.1s ease-in-out infinite alternate}
.widget.lit.k{--kbg:color-mix(in srgb,var(--hm-brand) 22%,var(--rkey))}.widget.lit.waiting>.content{opacity:1;filter:none}.widget.lit button.lit{background:var(--hm-brand)!important;color:var(--hm-on-accent,#fff)!important;border-radius:999px}
@keyframes hm-lit{to{box-shadow:0 0 0 3px var(--hm-brand),0 0 6px color-mix(in srgb,var(--hm-brand) 30%,transparent)}}
@media(prefers-reduced-motion:reduce){.widget.lit{animation:none}}
@media(max-width:650px){.body{padding:18px 12px 12px}}
`;
