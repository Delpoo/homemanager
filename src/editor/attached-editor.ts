import { t, tc } from '../i18n/index.js';
import { escapeHTML as esc } from '../card/types.js';
import type { RfWidget } from '../integration/rf.js';
import {
  ATTACHED_PLACES,
  CONTROL_STYLES,
  MAX_ATTACHED,
  formsFor,
  type AttachedPiece,
  type AttachedPlace,
  type PieceForm,
} from '../model/control-layout.js';
import { STYLE_NAMES } from '../ui/control-style.js';
import { iconFromName } from '../ui/remote-keys.js';
import { personName } from '../model/names.js';

/** 0.13 "On the plan": which pieces of the device's control are drawn next to its
 * symbol, and how each one looks there. The numbers are the same ones a drag on the
 * plan changes; both always agree. */

const SWATCHES = ['#4F7A5A', '#3F7FBF', '#6F6BB8', '#D98B1F', '#D0453A', '#1F2421', '#FFFFFF'];
const glyph = (icon: string) => `<hm-icon icon="${esc(icon)}" aria-hidden="true"></hm-icon>`;
const iconBtn = (label: string, icon: string, attributes: string, variant = '') =>
  `<button type="button" class="att-ib${variant ? ` ${variant}` : ''}" aria-label="${esc(label)}" title="${esc(label)}" ${attributes}>${glyph(icon)}</button>`;

export const pieceName = (piece: RfWidget, buttons: { id: string; name: string }[]): string =>
  personName(piece.label ?? buttons.find(button => button.id === piece.buttons[0])?.name, t('Elemento'));

export interface AttachedContext {
  attached: AttachedPiece[];
  pieces: RfWidget[];
  buttons: { id: string; name: string; icon?: string | null }[];
  chosen?: string;
  adding: boolean;
  /** 0.14 · N: the pencil opens the piece in its control's editor. */
  editable?: boolean;
}

/** 0.14 · a piece's symbol in the lists: its own, its button's, one from its name, or its kind's — not
 * the same hand on every row. */
const KIND_ICONS: Record<string, string> = {
  toggle: 'mdi:power',
  updown: 'mdi:tune-vertical-variant',
  slider: 'mdi:tune-vertical-variant',
  steps: 'mdi:stairs',
  knob: 'mdi:knob',
  modes: 'mdi:format-list-bulleted',
  cycle: 'mdi:repeat',
  indicator: 'mdi:gauge',
  graph: 'mdi:chart-line',
  preset: 'mdi:playlist-play',
  dpad: 'mdi:gamepad',
  numpad: 'mdi:dialpad',
  transport: 'mdi:play-pause',
  colors: 'mdi:palette-outline',
  title: 'mdi:format-title',
};
export const pieceIcon = (piece: RfWidget, buttons: { id: string; name: string; icon?: string | null }[]): string =>
  piece.icon ??
  buttons.find(button => button.id === piece.buttons[0])?.icon ??
  iconFromName(pieceName(piece, buttons)) ??
  KIND_ICONS[piece.type] ??
  'mdi:gesture-tap-button';

export function attachedBody(ctx: AttachedContext): string {
  const byId = new Map(ctx.pieces.map(piece => [piece.id, piece]));
  if (!ctx.pieces.length) return '';
  const full = ctx.attached.length >= MAX_ATTACHED;
  // 0.14 · N, as in the mockup: every piece of the control with a switch «On the plan»; the one on the
  // plan has its pencil, and the chosen one its look below. «+» still pins a piece once more.
  const kinds: Record<string, string> = {
    button: 'Botón',
    toggle: 'Prender / apagar',
    updown: 'Nivel',
    slider: 'Nivel',
    steps: 'Nivel',
    knob: 'Nivel',
    modes: 'Opciones',
    cycle: 'Opciones',
    indicator: 'Valor',
    graph: 'Gráfica',
    preset: 'Secuencia',
  };
  const rows = ctx.pieces
    .map(piece => {
      const mine = ctx.attached.filter(item => item.piece === piece.id);
      const on = mine.length > 0;
      const chosen = mine.find(item => item.id === ctx.chosen);
      const shown = chosen ?? mine[0];
      const name = pieceName(piece, ctx.buttons);
      const kind = kinds[piece.type] ? `<small class="kchip">${esc(t(kinds[piece.type]))}</small>` : '';
      const where = shown ? ` ${esc(t('plano'))}: ${esc(t(formName(piece, shown.form)))}` : '';
      const head = on
        ? `<button type="button" class="att-name" data-command="attached-pick" data-att="${esc(shown!.id)}" aria-expanded="${!!chosen}" title="${esc(t('Cómo se ve en el plano: {name}', { name }))}"><span class="att-tile">${glyph(pieceIcon(piece, ctx.buttons))}</span><span><b>${esc(name)}</b><span class="att-sub">${kind}${where}</span></span>${glyph(chosen ? 'mdi:chevron-up' : 'mdi:chevron-down')}</button>`
        : `<span class="att-name"><span class="att-tile">${glyph(pieceIcon(piece, ctx.buttons))}</span><span><b>${esc(name)}</b><span class="att-sub">${kind}</span></span><span class="att-gap"></span></span>`;
      const edit = ctx.editable
        ? iconBtn(
            t('Editar en el editor del control: {name}', { name }),
            'mdi:pencil',
            `data-command="attached-edit" data-piece="${esc(piece.id)}"`,
          )
        : '';
      const body = chosen ? attachedProps(chosen, piece) : '';
      return `<div class="att-item${chosen ? ' open' : ''}${on ? '' : ' dim'}"><div class="att-row">${head}<input type="checkbox" role="switch" class="att-sw-on" data-attached-toggle="${esc(piece.id)}" aria-label="${esc(t('En el plano: {name}', { name }))}" title="${esc(!on && full ? t('Ya hay {count} en el plano', { count: MAX_ATTACHED }) : tc('control', 'En el plano'))}"${on ? ' checked' : ''}${!on && full ? ' disabled' : ''}>${edit}</div>${body}</div>`;
    })
    .join('');
  const gone = ctx.attached
    .filter(item => !byId.has(item.piece))
    .map(
      item =>
        `<div class="att-row gone"><span class="att-name">${glyph('mdi:help-circle-outline')}<span><b>${esc(t('Ya no está en el control'))}</b></span></span>${iconBtn(t('Quitar del plano'), 'mdi:close', `data-command="attached-remove" data-att="${esc(item.id)}"`, 'danger')}</div>`,
    )
    .join('');
  const picker = ctx.adding
    ? `<div class="att-pick" role="group" aria-label="${esc(t('Elementos del control'))}">${ctx.pieces
        .map(
          piece =>
            `<button type="button" data-command="attached-add" data-piece="${esc(piece.id)}">${glyph(pieceIcon(piece, ctx.buttons))}<span>${esc(pieceName(piece, ctx.buttons))}</span></button>`,
        )
        .join('')}</div>`
    : '';
  const map = ctx.attached.length ? '<div class="att-map" data-att-map aria-hidden="true"></div>' : '';
  return `<div class="att-block"><div class="att-head"><h4>${esc(tc('control', 'En el plano'))} · ${ctx.attached.length} / ${MAX_ATTACHED}</h4>${iconBtn(t('Pegar un elemento del control'), 'mdi:plus', `data-command="attached-add-open" aria-expanded="${ctx.adding}"${full ? ' disabled' : ''}`)}</div>${picker}${map}<div class="att-list">${rows}${gone}</div></div>`;
}

const row = (icon: string, label: string, control: string, wide = true) =>
  `<div class="att-prop${wide ? ' wide' : ''}"><span class="att-pl">${glyph(icon)}<span>${esc(label)}</span></span><div class="att-ctl">${control}</div></div>`;
const tiles = (key: string, options: [string, string, string][], value: string, label: string) =>
  `<div class="att-tiles" role="radiogroup" aria-label="${esc(label)}">${options
    .map(
      ([v, name, icon]) =>
        `<button type="button" role="radio" data-command="attached-set" data-key="${key}" data-value="${esc(v)}" aria-checked="${v === value}" aria-label="${esc(name)}" title="${esc(name)}">${glyph(icon)}</button>`,
    )
    .join('')}</div>`;
const said = (options: [string, string, string][], value: string) =>
  `<span class="att-said">${esc(options.find(([v]) => v === value)?.[1] ?? '')}</span>`;
const toggle = (key: string, on: boolean, label: string) =>
  `<button type="button" role="switch" class="att-sw-on as-btn" data-command="attached-set" data-key="${key}" data-value="${on ? 'false' : 'true'}" aria-checked="${on}" aria-label="${esc(label)}"></button>`;
const swatches = (key: 'bg' | 'fg', value: string | undefined, label: string) =>
  `<div class="att-sw">${['', ...SWATCHES]
    .map(
      color =>
        `<button type="button" class="${color ? '' : 'auto'}" data-command="attached-set" data-key="${key}" data-value="${color}" style="--c:${color || 'transparent'}" aria-pressed="${(value ?? '').toUpperCase() === color}" aria-label="${esc(`${label} ${color || t('Del estilo')}`)}" title="${esc(color || t('Del estilo'))}"></button>`,
    )
    .join(
      '',
    )}<label class="att-swc" title="${esc(t('Otro color'))}"><input type="color" data-att-color="${key}" value="${value ?? '#4F7A5A'}" aria-label="${esc(`${label} · ${t('Otro color')}`)}">${glyph('mdi:eyedropper-variant')}</label></div>`;
const colorBtn = (key: 'bg' | 'fg', value: string | undefined, label: string, icon: string) =>
  `<span class="att-cico" title="${esc(label)}">${glyph(icon)}</span><details class="att-cbtn"><summary aria-label="${esc(label)}" title="${esc(label)}"><i class="${value ? '' : 'auto'}" style="${value ? `background:${esc(value)}` : ''}"></i>${glyph('mdi:chevron-down')}</summary><div class="att-cpop">${swatches(key, value, label)}</div></details>`;

/** The forms a piece can take on the plan, with their names (mockup v18). */
const FORM_INFO: Record<PieceForm, [string, string]> = {
  round: ['Botón redondo', 'mdi:circle'],
  square: ['Botón cuadrado', 'mdi:rounded'],
  pill: ['Píldora con nombre', 'mdi:pill'],
  icon: ['Sólo el ícono', 'mdi:circleOff'],
  switch: ['Interruptor', 'mdi:toggleIc'],
  lamp: ['Botón que se ilumina', 'mdi:bulb'],
  thermo: ['Termostato', 'mdi:thermoDial'],
  bars: ['Barras', 'mdi:levelIc'],
  fader: ['Barra gruesa', 'mdi:fader'],
  window: ['Ventana', 'mdi:windowIc'],
  pair: ['Tecla doble + / −', 'mdi:rocker'],
  segment: ['Botones', 'mdi:segIc'],
  display: ['Pantalla', 'mdi:dispIc'],
  big: ['Número grande', 'mdi:number'],
  gauge: ['Medidor', 'mdi:gauge'],
  pop: ['Detrás de un botón', 'mdi:plusC'],
};
/** The plain drawing of each type, when it is one of the choices. */
const PLAIN: Partial<Record<string, [string, string]>> = {
  updown: ['−  valor  +', 'mdi:pm'],
  slider: ['Barra fina', 'mdi:slider'],
  steps: ['Escalones', 'mdi:stepsIc'],
  knob: ['Perilla', 'mdi:knob'],
  modes: ['Lista de botones', 'mdi:bars'],
  cycle: ['Un botón que pasa al siguiente', 'mdi:sync'],
  indicator: ['Tarjeta', 'mdi:rounded'],
  graph: ['Línea y área', 'mdi:chart'],
  button: ['Botón', 'mdi:push'],
  toggle: ['Botón', 'mdi:push'],
  preset: ['Botón', 'mdi:push'],
};
const formName = (piece: RfWidget, form?: PieceForm): string =>
  form && formsFor(piece).includes(form) ? FORM_INFO[form][0] : (PLAIN[piece.type]?.[0] ?? 'Como siempre');
function formOptions(piece: RfWidget): [string, string, string][] {
  const forms = formsFor(piece).map(form => [form, t(FORM_INFO[form][0]), FORM_INFO[form][1]] as [string, string, string]);
  const plain = PLAIN[piece.type];
  // A toggle or a button already has its own forms; the others start with their plain drawing.
  return ['toggle', 'button', 'preset'].includes(piece.type) || !plain ? forms : [['', t(plain[0]), plain[1]], ...forms];
}
const ORIENTED = ['updown', 'slider', 'steps', 'modes'];
const PLACE_NAMES: Record<AttachedPlace, string> = {
  nw: 'Arriba a la izquierda',
  n: 'Arriba',
  ne: 'Arriba a la derecha',
  w: 'Izquierda',
  e: 'Derecha',
  sw: 'Abajo a la izquierda',
  s: 'Abajo',
  se: 'Abajo a la derecha',
};

function attachedProps(item: AttachedPiece, piece: RfWidget): string {
  const look = item.look ?? {};
  const forms = formOptions(piece);
  const form = item.form && formsFor(piece).includes(item.form) ? item.form : forms[0]?.[0] ?? '';
  const level = ['updown', 'slider', 'steps', 'knob', 'indicator'].includes(piece.type);
  const corners = look.radius === undefined ? '' : look.radius >= 999 ? 'pill' : look.radius <= 6 ? 'square' : 'round';
  const visible: [string, string, string][] = [
    ['', t('Siempre'), 'mdi:eye'],
    ['zoom', t('Al acercar el plano'), 'mdi:zoomIn'],
    ['select', t('Al tocar el símbolo'), 'mdi:tap'],
  ];
  const shows: [string, string, string][] = [
    ['iconValue', t('Ícono y valor'), 'mdi:showIv'],
    ['value', t('Sólo el valor'), 'mdi:number'],
    ['icon', t('Sólo el ícono'), 'mdi:circle'],
    ['name', t('El nombre'), 'mdi:text'],
  ];
  const cornerTiles: [string, string, string][] = [
    ['', t('Del estilo'), 'mdi:auto'],
    ['square', t('Rectas'), 'mdi:square'],
    ['round', t('Redondeadas'), 'mdi:rounded'],
    ['pill', t('Píldora'), 'mdi:pill'],
  ];
  const reliefs: [string, string, string][] = [
    ['raised', t('Con relieve'), 'mdi:relRaised'],
    ['flat', t('Liso'), 'mdi:relFlat'],
    ['outline', t('Contorno'), 'mdi:relOutline'],
  ];
  const styleChoice = (style: string) => {
    const name = style ? t(STYLE_NAMES[style as keyof typeof STYLE_NAMES]) : t('Como el símbolo');
    return `<button type="button" class="stp2${style ? '' : ' inh'}" data-command="attached-set" data-key="style" data-value="${style}" role="radio" aria-checked="${(look.style ?? '') === style}" aria-label="${esc(name)}" title="${esc(name)}"><span class="stp-sw st-${style || 'normal'}"><i></i><i></i></span>${style ? '' : '<i class="inh-mark"><hm-icon icon="mdi:link-variant" aria-hidden="true"></hm-icon></i>'}</button>`;
  };
  const place = `<div class="att-pos9" role="radiogroup" aria-label="${esc(t('Lugar'))}">${(['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se'] as const)
    .map(at =>
      at === 'c'
        ? '<span class="c"></span>'
        : `<button type="button" role="radio" data-command="attached-set" data-key="at" data-value="${at}" aria-checked="${item.at === at}" aria-label="${esc(t(PLACE_NAMES[at]))}" title="${esc(t(PLACE_NAMES[at]))}"><i></i></button>`,
    )
    .join('')}</div><span class="att-said">${esc(item.at ? t(PLACE_NAMES[item.at]) : t('Donde lo dejaste'))}</span>`;
  const sizes = `<div class="att-seg" role="radiogroup" aria-label="${esc(t('Tamaño'))}">${(['s', 'm', 'l', 'xl'] as const)
    .map(
      size =>
        `<button type="button" role="radio" data-command="attached-set" data-key="size" data-value="${size}" aria-checked="${item.size === size}">${size.toUpperCase()}</button>`,
    )
    .join('')}</div>`;
  return `<div class="att-body"><div class="att-prev" data-att-prev="${esc(item.id)}" aria-hidden="true"></div><div class="att-props">${
    forms.length > 1 ? row('mdi:shape', tc('control', 'Forma'), tiles('form', forms, form, t('Forma en el plano'))) : ''
  }${
    ORIENTED.includes(piece.type)
      ? row(
          'mdi:sync',
          t('Orientación'),
          tiles('vertical', [['', t('Horizontal'), 'mdi:horiz'], ['true', t('Vertical'), 'mdi:vert']], item.vertical ? 'true' : '', t('Orientación')) +
            said([['', t('Horizontal'), ''], ['true', t('Vertical'), '']], item.vertical ? 'true' : ''),
        )
      : ''
  }${row('mdi:resize', t('Tamaño'), sizes)}${row('mdi:move', t('Lugar'), place, false)}${
    level ? row('mdi:eye', t('Muestra'), tiles('show', shows, item.show ?? 'iconValue', t('Muestra'))) : ''
  }${row('mdi:zoomIn', t('Se ve'), tiles('vis', visible, item.vis ?? '', t('Se ve')) + said(visible, item.vis ?? ''))}${row(
    'mdi:palette',
    t('Estilo'),
    `<div class="stpick2" role="radiogroup" aria-label="${esc(t('Estilo'))}">${['', ...CONTROL_STYLES].map(styleChoice).join('')}</div>`,
  )}${row('mdi:corners', t('Esquinas'), tiles('corners', cornerTiles, corners, t('Esquinas')))}${row(
    'mdi:layers',
    t('Relieve'),
    tiles('relief', reliefs, look.relief ?? 'raised', t('Relieve')) + said(reliefs, look.relief ?? 'raised'),
  )}${row(
    'mdi:palette',
    t('Colores'),
    colorBtn('bg', look.bg, t('Fondo'), 'mdi:fill') + colorBtn('fg', look.fg, t('Letra e ícono'), 'mdi:textColour'),
    false,
  )}${row(
    'mdi:opacity',
    t('Opacidad'),
    `<input type="range" min="30" max="100" value="${look.opacity ?? 100}" data-att-num="opacity" aria-label="${esc(t('Opacidad'))}"><output data-att-out="opacity">${look.opacity ?? 100} %</output>`,
    false,
  )}${row('mdi:resize', t('Crece con el símbolo'), toggle('grow', !item.fixedSize, t('Crece con el símbolo')), false)}${row(
    'mdi:lock',
    t('Fijo en su lugar'),
    toggle('locked', !!item.locked, t('Fijo en su lugar')),
    false,
  )}</div></div>`;
}

/** Steps of size on the plan, against the piece's own size (mockup v18: S, M, L and XL). */
const SIZE_STEP = { s: 0.83, m: 1, l: 1.2, xl: 1.4 } as const;
const ROUND_FORMS: PieceForm[] = ['round', 'lamp', 'icon', 'gauge', 'pop', 'thermo'];
/** The size a piece takes on the plan at «M», for its form and orientation. */
export function baseSize(piece: RfWidget, form?: PieceForm, vertical?: boolean): [number, number] {
  if (form && ROUND_FORMS.includes(form)) return form === 'thermo' ? [110, 110] : [48, 48];
  if (form === 'switch') return [98, 46];
  if (form === 'pill' || form === 'square') return form === 'pill' ? [128, 46] : [52, 52];
  const cell = 52;
  const upright = vertical ?? (piece.orientation === 'vertical' || piece.h > piece.w);
  const wide = ['updown', 'slider', 'steps', 'knob', 'modes', 'transport', 'colors', 'graph'].includes(piece.type);
  const w = upright ? cell * Math.min(2, piece.w) + 4 : wide ? Math.max(128, cell * Math.min(4, piece.w)) : cell * Math.max(1, Math.min(3, piece.w));
  const h = upright
    ? Math.max(110, cell * Math.min(4, piece.h))
    : piece.type === 'dpad' || piece.type === 'numpad'
      ? 120
      : piece.type === 'graph'
        ? 70
        : 46;
  return [Math.max(24, Math.min(480, Math.round(w))), Math.max(20, Math.min(320, Math.round(h)))];
}
/** Where a piece goes for one of the 8 points around its symbol (top-left corner, from its centre). */
export function placeAt(at: AttachedPlace, w: number, h: number, half = 24): { dx: number; dy: number } {
  const unit: Record<AttachedPlace, [number, number]> = {
    n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1],
  };
  const [ux, uy] = unit[at];
  const cx = ux * (half + w / 2 + 8);
  const cy = uy * (half + h / 2 + 8);
  const clamp = (value: number) => Math.round(Math.max(-600, Math.min(600, value)));
  return { dx: clamp(cx - w / 2), dy: clamp(cy - h / 2) };
}

/** Applies one change of the inspector to a piece. Empty values go back to the control's. */
export function changeAttached(item: AttachedPiece, key: string, value: string | number | boolean, piece?: RfWidget): AttachedPiece {
  const next: AttachedPiece = structuredClone(item);
  const yes = value === true || value === 'true';
  const resize = () => {
    if (!piece) return;
    const [w, h] = baseSize(piece, next.form, next.vertical);
    const step = SIZE_STEP[next.size ?? 'm'];
    next.w = Math.max(24, Math.min(480, Math.round(w * step)));
    next.h = Math.max(20, Math.min(320, Math.round(h * step)));
    if (next.at) Object.assign(next, placeAt(next.at, next.w, next.h));
  };
  if (key === 'w' || key === 'h') {
    next[key] = Number(value);
    delete next.size;
  } else if (key === 'grow') {
    if (yes) delete next.fixedSize;
    else next.fixedSize = true;
  } else if (key === 'locked') {
    if (yes) next.locked = true;
    else delete next.locked;
  } else if (key === 'form') {
    if (value && piece && formsFor(piece).includes(value as PieceForm)) next.form = value as PieceForm;
    else delete next.form;
    resize();
  } else if (key === 'vertical') {
    if (yes) next.vertical = true;
    else delete next.vertical;
    resize();
  } else if (key === 'size') {
    next.size = (['s', 'm', 'l', 'xl'].includes(String(value)) ? value : 'm') as NonNullable<AttachedPiece['size']>;
    resize();
  } else if (key === 'at') {
    if (ATTACHED_PLACES.includes(value as AttachedPlace)) {
      next.at = value as AttachedPlace;
      Object.assign(next, placeAt(next.at, next.w, next.h));
    }
  } else if (key === 'show') {
    if (['iconValue', 'value', 'icon', 'name'].includes(String(value))) next.show = value as NonNullable<AttachedPiece['show']>;
    else delete next.show;
  } else if (key === 'vis') {
    if (value === 'zoom' || value === 'select') next.vis = value;
    else delete next.vis;
  } else {
    const look: NonNullable<AttachedPiece['look']> = { ...next.look };
    const record = look as Record<string, unknown>;
    if (key === 'corners') {
      if (value === 'square') look.radius = 4;
      else if (value === 'round') look.radius = 14;
      else if (value === 'pill') look.radius = 999;
      else delete look.radius;
    } else if (value === '' || value === undefined) delete record[key];
    else if (['fontSize', 'valueSize', 'radius', 'opacity'].includes(key)) record[key] = Number(value);
    else if (key === 'bg' || key === 'fg') record[key] = String(value).toUpperCase();
    else if (key === 'style') {
      if ((CONTROL_STYLES as string[]).includes(String(value))) look.style = value as NonNullable<typeof look.style>;
    } else record[key] = value;
    if (key === 'relief' && look.relief === 'raised') delete look.relief;
    if (key === 'opacity' && look.opacity === 100) delete look.opacity;
    if (Object.keys(look).length) next.look = look;
    else delete next.look;
  }
  return next;
}

/** A new piece beside the symbol: to its right, below the ones already there. */
export function newAttached(list: AttachedPiece[], piece: RfWidget): AttachedPiece {
  const taken = new Set(list.map(item => item.id));
  let index = list.length + 1;
  while (taken.has(`w${index}`)) index++;
  const forms = formsFor(piece);
  const form: PieceForm | undefined = ['toggle', 'button', 'preset'].includes(piece.type) && forms.includes('round') ? 'round' : undefined;
  const [w, h] = baseSize(piece, form);
  const used = new Set(list.map(item => item.at));
  const at = (['e', 'w', 's', 'n', 'se', 'ne', 'sw', 'nw'] as AttachedPlace[]).find(place => !used.has(place)) ?? 'e';
  const item: AttachedPiece = { id: `w${index}`, piece: piece.id, ...placeAt(at, w, h), w, h, at, size: 'm' };
  if (form) item.form = form;
  if (['toggle', 'button', 'preset'].includes(piece.type)) item.show = 'icon';
  return item;
}

export const attachedEditorStyles = `
.att-block{display:grid;gap:8px;margin-top:12px}
.att-head{display:flex;align-items:center;justify-content:space-between}.att-head h4,.att-block>h4{margin:0;font-size:11.5px;font-weight:500;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}
.att-ib{display:grid;place-items:center;width:34px;height:34px;min-height:34px;padding:0;border:0;border-radius:10px;background:transparent;color:var(--hm-ink)}
.att-ib:hover:not(:disabled){background:var(--hm-surface-2)}.att-ib.danger{color:var(--hm-alert)}.att-ib[aria-pressed=true]{color:var(--hm-brand)}
.att-ib hm-icon{--mdc-icon-size:19px}
.att-list{display:grid;gap:2px}
.att-row{display:flex;align-items:center;gap:4px;border-radius:10px}.att-row.on{background:color-mix(in srgb,var(--hm-brand) 10%,transparent)}
.att-row.gone .att-name{color:var(--hm-alert)}
.att-name{flex:1;display:flex;align-items:center;gap:8px;min-width:0;min-height:38px;padding:0 8px;border:0;background:transparent;color:inherit;text-align:left}
.att-name>span{display:grid;min-width:0}.att-name b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.att-name small{justify-self:start;padding:0 6px;border-radius:6px;background:var(--hm-surface-2);font-size:11px;color:var(--hm-muted)}.att-name hm-icon{--mdc-icon-size:18px;color:var(--hm-brand)}
.att-row{min-height:52px;padding-right:2px;border:0;background:transparent}.att-gap{width:16px;flex:none}
.att-item{border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);overflow:hidden}
.att-item.open{border-color:color-mix(in srgb,var(--hm-brand) 45%,var(--hm-line))}
.att-list{gap:6px}
.att-name{cursor:default}button.att-name{cursor:pointer}
.att-name>hm-icon{--mdc-icon-size:16px;color:var(--hm-muted);flex:none}
.att-tile{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:10px;background:var(--hm-surface-2)}
.att-tile hm-icon{--mdc-icon-size:17px;color:var(--hm-ink)!important}
.att-sub{display:flex;align-items:center;gap:4px;min-width:0;font-size:11.5px;color:var(--hm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.att-name .kchip{padding:0 6px;border-radius:6px;background:color-mix(in srgb,var(--hm-brand) 12%,var(--hm-surface-2));font-size:11px;font-weight:600;color:var(--hm-ink)}
.att-item.dim .att-name b{color:var(--hm-ink)}
.att-body{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:10px 10px 12px;border-top:1px solid var(--hm-line)}
.att-body .att-props{min-width:0;gap:6px}
.att-body .stpick2{display:flex;flex-wrap:wrap;gap:6px}
.att-prop{min-width:0}
.att-prev,.att-map{position:relative;border-radius:12px;background-color:color-mix(in srgb,var(--hm-brand) 4%,var(--hm-surface));background-image:radial-gradient(color-mix(in srgb,var(--hm-ink) 14%,transparent) 1px,transparent 1.4px);background-size:14px 14px;border:1px solid var(--hm-line);overflow:hidden}
.att-prev{display:grid;place-items:center;min-height:120px;padding:16px}
.att-map{height:230px}
.att-map .amk{position:absolute;transform:translate(-50%,-50%)}
.att-map .apc{position:absolute}
.att-prop.wide .att-ctl{justify-content:flex-start}
.att-pl{display:flex;align-items:center;gap:8px;flex:none;width:104px;line-height:1.2;color:var(--hm-ink);font-size:13px}.att-pl hm-icon{--mdc-icon-size:17px;color:var(--hm-muted)}
.att-said{font-size:12px;color:var(--hm-muted)}
.att-tiles{display:flex;flex-wrap:wrap;gap:6px}
.att-tiles button{display:grid;place-items:center;width:36px;height:36px;min-height:36px;padding:0;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);color:var(--hm-ink)}
.att-tiles button hm-icon{--mdc-icon-size:18px}
.att-tiles button[aria-checked=true]{border:2px solid var(--hm-brand);background:color-mix(in srgb,var(--hm-brand) 12%,var(--hm-surface))}
.att-pos9{display:grid;grid-template-columns:repeat(3,24px);gap:4px;padding:6px;border-radius:12px;background:var(--hm-surface-2)}
.att-pos9 button,.att-pos9 .c{display:grid;place-items:center;width:24px;height:24px;min-height:24px;padding:0;border:0;border-radius:7px;background:var(--hm-surface)}
.att-pos9 .c{background:repeating-linear-gradient(45deg,var(--hm-line) 0 2px,transparent 2px 5px)}
.att-pos9 button i{width:7px;height:7px;border-radius:50%;background:color-mix(in srgb,var(--hm-ink) 28%,transparent)}
.att-pos9 button[aria-checked=true]{background:var(--hm-brand)}.att-pos9 button[aria-checked=true] i{background:#fff}
.att-sw-on.as-btn{display:inline-block}
.att-sw-on.as-btn[aria-checked=true]{background:var(--hm-brand)}.att-sw-on.as-btn[aria-checked=true]::after{left:21px}
.att-prop:has(.att-sw-on.as-btn) .att-ctl{justify-content:flex-end}
.att-cico{display:grid;place-items:center;color:var(--hm-muted)}.att-cico hm-icon{--mdc-icon-size:16px}
.att-cbtn{position:relative}
.att-cbtn summary{display:flex;align-items:center;gap:4px;min-height:32px;padding:0 6px;border:1px solid var(--hm-line);border-radius:10px;list-style:none;cursor:pointer}
.att-cbtn summary::-webkit-details-marker{display:none}
.att-cbtn summary i{width:22px;height:22px;border-radius:50%;border:1px solid color-mix(in srgb,var(--hm-ink) 18%,transparent)}
.att-cbtn summary i.auto{background:repeating-linear-gradient(45deg,var(--hm-line) 0 3px,var(--hm-surface) 3px 6px)}
.att-cbtn summary hm-icon{--mdc-icon-size:14px;color:var(--hm-muted)}
.att-cpop{position:absolute;z-index:5;top:calc(100% + 4px);left:0;width:190px;padding:8px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);box-shadow:var(--hm-shadow)}
.att-ctl output{min-width:44px}
.att-sw-on{appearance:none;-webkit-appearance:none;flex:none;width:42px;min-width:42px;height:24px;min-height:24px;margin:0 4px;padding:0;border:0;border-radius:12px;background:var(--hm-line);position:relative;cursor:pointer;transition:background .15s}.att-sw-on::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--hm-surface);box-shadow:var(--hm-shadow);transition:left .15s}.att-sw-on:checked{background:var(--hm-brand)}.att-sw-on:checked::after{left:21px}.att-sw-on:disabled{opacity:.4;cursor:default}
.att-chosen{display:grid;gap:4px;padding:8px 10px;border:1px solid var(--hm-brand);border-radius:12px}.att-ch-head{display:flex;align-items:center;gap:8px}.att-ch-head>hm-icon{--mdc-icon-size:16px;color:var(--hm-brand)}.att-ch-head .grow{flex:1}
.att-pick{display:grid;gap:2px;padding:6px;border:1px solid var(--hm-line);border-radius:12px;max-height:240px;overflow:auto}
.att-pick button{display:flex;align-items:center;gap:8px;min-height:36px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left}
.att-pick button:hover{background:var(--hm-surface-2)}.att-pick hm-icon{--mdc-icon-size:18px;color:var(--hm-brand)}
.att-props{display:grid;gap:4px}
.att-prop{display:flex;align-items:center;gap:8px;min-height:36px;color:var(--hm-muted)}.att-prop>hm-icon{--mdc-icon-size:18px;flex:none}
.att-ctl{flex:1;min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.att-ctl input[type=range]{flex:1;min-width:0;accent-color:var(--hm-brand)}.att-ctl output{min-width:40px;text-align:right;font-size:12px;color:var(--hm-ink);font-variant-numeric:tabular-nums}
.att-sw{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.att-sw button{width:19px;height:19px;min-height:19px;padding:0;border-radius:50%;border:1px solid color-mix(in srgb,var(--hm-ink) 18%,transparent);background:var(--c)}
.att-sw button.auto{background:conic-gradient(var(--hm-surface-2) 0 25%,var(--hm-surface) 0 50%,var(--hm-surface-2) 0 75%,var(--hm-surface) 0)}
.att-sw button[aria-pressed=true]{box-shadow:0 0 0 2px var(--hm-surface),0 0 0 4px var(--hm-brand)}
.att-swc{position:relative;display:grid;place-items:center;width:21px;height:21px;border-radius:50%;background:var(--hm-surface-2);cursor:pointer}.att-swc hm-icon{--mdc-icon-size:13px}
.att-swc input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%;min-height:0;padding:0}
.att-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;border-radius:10px;background:var(--hm-surface-2)}
.att-seg button{min-height:28px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:var(--hm-muted);font-size:12px}
.att-seg button:is([aria-pressed=true],[aria-checked=true]){background:var(--hm-surface);color:var(--hm-ink);box-shadow:var(--hm-shadow)}
`;
