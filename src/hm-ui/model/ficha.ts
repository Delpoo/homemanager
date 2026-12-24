/**
 * The Ficha's state of one symbol, built from the home document and the product tables, and back to the
 * document with no loss. It replaces the mockup's `makeInit(kind)`, which built the state of the one
 * example device of a type from `KINDS` (docs/hm-ui-model.md, «The Ficha state» and «The split of KINDS»).
 *
 * The state keeps the mockup's field names (`kind`, `room`, `posX`, `device`, `remote`, `links`, `tapX`…), so
 * the parts read it as they read `makeInit`; its values are the document's (control ids `ir:…`, reading ids,
 * SourceRefs written as text). `FICHA_FIELDS` says where every field lives. Pure functions: the product tables
 * come in as arguments (`Product`), so tests can stub them.
 */
import type {
  AlertRule,
  Block,
  DataItem,
  Gesture,
  HomeSymbol,
  SidePiece,
  SourceRef,
  SymbolAnim,
  SymbolReading,
  SymbolTypeId,
} from './schema.js';
import { bareControlId, pieceIdFor, symbolIdFor } from './ids.js';

// —— Product tables (stay in the code; passed in) ——————————————————————————————————————————

/** A reading a type can offer (`KINDS[k].read[key]` without its world part `src`, `v`). */
export interface ProductReading {
  n: [string, string];
  u?: string;
  kind: 'num' | 'enum';
  min?: number;
  max?: number;
  opts?: string[];
  icon?: string;
}
/** The product part of one entry of `KINDS`: what every symbol of the type starts from. */
export interface ProductKind {
  icon: string;
  read: Record<string, ProductReading>;
  /** The data items a new symbol of the type starts with (`K.data`), `src` naming a key of `read`. */
  data: Record<string, unknown>[];
}
/** A piece of a control's design as the mockup's Editor keeps it (`newCtl`, m:4728). */
export interface MockPiece {
  id: string;
  fn: string;
  plan: MockPlan;
  [field: string]: unknown;
}
/** Where a piece is drawn beside its symbol (the mockup's `c.plan`); `id` is the document's SidePiece id. */
export interface MockPlan {
  on: boolean;
  id?: string;
  [field: string]: unknown;
}
/** A control's design as the Ficha and the Editor edit it: the pieces, the canvas and the template. */
export interface MockDesign {
  controls: MockPiece[];
  canvas: Record<string, unknown>;
  tmpl: string;
}

export interface Product {
  /** `KINDS` without its example device, by symbol type (the six «full» types of the mockup). */
  kinds: Partial<Record<string, ProductKind>>;
  /** `SHOW_DEFAULT`: the colour of a new data item by how it is shown. */
  showDefault: Record<string, string>;
  /** `STATE_COLORS`: colours for the states of an enum reading. */
  stateColors: readonly string[];
  /** `ANIM_DEF`: the animations a type starts with. */
  animDefault: Partial<Record<string, Partial<SymbolAnim>>>;
  /** `KIND_COLOR`: a design canvas's accent by type. */
  kindColor: Partial<Record<string, string>>;
  /**
   * `fromTemplate(kind, half, entities)`: the pieces of the type's full template design (`buildDesign(kind, 'full')`).
   * `entities`: the symbol's; a light key of another type (the fan's light) drives the symbol's own `light.*`
   * entity when it has one. Without them, those of the symbol the interface is on.
   */
  fromTemplate(kind: string, half: [number, number], entities?: string[]): MockPiece[];
  /** `valsFor(pieces)`: the starting values of the pieces (the Ficha's `ctlVal`). */
  valsFor(pieces: MockPiece[]): Record<string, unknown>;
  /** The type's template panel as document blocks (`t-` ids), `now` for Now; `[]` until stage 3 writes them. */
  panelTemplate(type: string): Block[];
}

/** A product with nothing in it: the model works without the parts (tests, an empty home). */
export const EMPTY_PRODUCT: Product = {
  kinds: {},
  showDefault: {},
  stateColors: ['#3F8F5F', '#4F8FBF', '#D98B1F', '#6F6BB8', '#9AA59F', '#D0453A'],
  animDefault: {},
  kindColor: {},
  fromTemplate: () => [],
  valsFor: () => ({}),
  panelTemplate: () => [],
};

export const withProduct = (p: Partial<Product> = {}): Product => ({ ...EMPTY_PRODUCT, ...p });

/**
 * The mockup's reading keys (`KINDS[k].read`) → the document's reading ids (docs/app-schema.md, «Readings»): a
 * type's readings are named for what they measure, so the same id finds the same reading on every symbol.
 */
export const READING_IDS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ac: { hvac: 'state', temp: 'temperature', hum: 'humidity', power: 'power' },
  tv: {
    tvState: 'state',
    vol: 'volume_level',
    input: 'source',
    netDown: 'download',
    netPing: 'ping',
    tvPower: 'power',
  },
  light: { lState: 'state', bri: 'brightness', kelvin: 'color_temp_kelvin', lPower: 'power' },
  fan: { fState: 'state', speed: 'percentage', fPower: 'power' },
  robot: { rState: 'state', battery: 'battery', area: 'cleaned_area', rTime: 'cleaning_time' },
  cover: { cState: 'state', cpos: 'current_position' },
};

/** The product's reading of a type by the document's reading id, or null. */
export function productReading(product: Product, type: string, readingId: string): ProductReading | null {
  const ids = READING_IDS[type] || {};
  const key = Object.keys(ids).find(k => ids[k] === readingId);
  return (key && product.kinds[type]?.read[key]) || null;
}

/** A symbol's reading ids ↔ the keys its Ficha uses for them. */
export interface ReadingKeys {
  /** The Ficha's key of a reading id: the product's key (`temperature` → `temp`), else the id itself. */
  key(id: string): string;
  /** The reading id of a Ficha key (the way back). */
  id(key: string): string;
}

/**
 * The Ficha speaks the product's reading keys, as `makeInit` did (`temp`, `hvac`, `tvState`, `bri`…):
 * `READING_IDS` the other way round. A reading the product has no key for keeps its id, and so does one whose
 * product key is already another reading's id of the same symbol, so no two readings share a key.
 */
export function readingKeys(type: string, ids: readonly string[]): ReadingKeys {
  const forward = READING_IDS[type] || {};
  const back: Record<string, string> = {};
  for (const [k, id] of Object.entries(forward)) back[id] = k;
  const toKey = new Map<string, string>();
  const toId = new Map<string, string>();
  for (const id of ids) {
    const want = back[id];
    const key = want && want !== id && !ids.includes(want) && !toId.has(want) ? want : id;
    if (toId.has(key)) continue;
    toKey.set(id, key);
    toId.set(key, id);
  }
  return {
    key: id => toKey.get(id) ?? (back[id] && !toId.has(back[id]) ? back[id] : id),
    id: key => toId.get(key) ?? forward[key] ?? key,
  };
}

/** A `src` text with its reading id turned into a Ficha key (an entity's `src` stays as it is). */
const srcToKey = (src: unknown, keys: ReadingKeys): string => {
  const t = String(src ?? '');
  return t && !t.includes('.') ? keys.key(t) : t;
};
/** A Ficha `src` back to the document's text (a key turned into its reading id). */
const srcToId = (src: unknown, keys: ReadingKeys): string => {
  const t = String(src ?? '');
  return t && !t.includes('.') ? keys.id(t) : t;
};

/** The reading keys of a Ficha state, from its `readingRefs` (the document's ids). */
export const fichaReadingKeys = (st: FichaState): ReadingKeys =>
  readingKeys(
    String(st.kind ?? ''),
    (Array.isArray(st.readingRefs) ? st.readingRefs : []).map((r: SymbolReading) => r.id),
  );

/** The Ficha's alerts with each `src` back to the document's reading id (what `mergeRules` gets). */
export const fichaAlerts = (st: FichaState): Record<string, any>[] => {
  const keys = fichaReadingKeys(st);
  return (Array.isArray(st.alerts) ? st.alerts : []).map((a: Record<string, any>) => ({
    ...a,
    src: srcToId(a.src, keys),
  }));
};

// —— Controls as the Ficha shows them ————————————————————————————————————————————————————

/** HomeManager's own control of a symbol (`hm:…`): it holds the side pieces; the Ficha shows no remote for it. */
const isOwnControl = (id: string): boolean => id.startsWith('hm:');

/**
 * A control id as the Ficha gives it (`living-ac`) back to the document's: the one of the symbol's controls with
 * that bare id, an id that already has its kind, else a new one of the kind `via` says (`hm:` when it says `ha`).
 */
function controlIdOf(bare: string, via: unknown, ids: readonly string[]): string {
  if (!bare) return '';
  if (/^(rf|ir|hm):/.test(bare)) return bare;
  const have = ids.find(i => !isOwnControl(i) && bareControlId(i) === bare);
  if (have) return have;
  return via === 'ir' || via === 'rf' ? `${via}:${bare}` : `hm:${bare}`;
}

// —— Text forms of document values ——————————————————————————————————————————————————————

/**
 * A SourceRef as the mockup's `src` text: a reading's id (no dot: `temperature`), else an entity (`sensor.x`)
 * or an entity's attribute (`sensor.x#battery_level`). Reading ids never hold a dot and entity ids always do.
 */
export function srcOf(ref: SourceRef): string {
  if ('reading' in ref) return ref.reading;
  return ref.attribute ? `${ref.entity}#${ref.attribute}` : ref.entity;
}
export function refOf(src: string): SourceRef {
  if (!src.includes('.')) return { reading: src };
  const i = src.indexOf('#');
  return i < 0 ? { entity: src, attribute: '' } : { entity: src.slice(0, i), attribute: src.slice(i + 1) };
}

/** How the main control works, as the mockup's `via`: `ir`, `rf`, else `ha` (no control, or HomeManager's own). */
export const viaOf = (controlId: string): 'ir' | 'rf' | 'ha' =>
  controlId.startsWith('ir:') ? 'ir' : controlId.startsWith('rf:') ? 'rf' : 'ha';

const FEEDBACK = { reported: 'optimistic', measured: 'measured', sendOnly: 'transmitter' } as const;
const READING_TYPE = { optimistic: 'reported', measured: 'measured', transmitter: 'sendOnly' } as const;

/** The kind of symbol an entity's domain speaks of (for a link's icon), else the symbol's own type. */
const DOMAIN_KIND: Record<string, string> = {
  climate: 'ac',
  media_player: 'tv',
  remote: 'tv',
  light: 'light',
  fan: 'fan',
  vacuum: 'robot',
  cover: 'cover',
};

// —— Where each field of the state lives —————————————————————————————————————————————————

export type FieldHome = 'symbol' | 'home' | 'design' | 'derived' | 'interface';

/**
 * Every field of the Ficha state and where it lives: `symbol` (the symbol in the home document, `path` in it),
 * `home` (elsewhere in the home), `design` (the control's design: saved with the control, not the home),
 * `derived` (computed from the others, never written), `interface` (never saved). docs/hm-ui-model.md prints it.
 */
export const FICHA_FIELDS: Readonly<Record<string, { home: FieldHome; path: string }>> = {
  id: { home: 'symbol', path: 'id' },
  kind: { home: 'symbol', path: 'type' },
  name: { home: 'symbol', path: 'name' },
  icon: { home: 'symbol', path: 'icon' },
  room: { home: 'symbol', path: 'space' },
  posX: { home: 'symbol', path: 'position.x' },
  posY: { home: 'symbol', path: 'position.y' },
  mobility: { home: 'symbol', path: 'mobility' },
  infra: { home: 'symbol', path: 'infra' },
  panel: { home: 'symbol', path: 'panel' },
  device: { home: 'symbol', path: 'entities[0]' },
  remote: {
    home: 'symbol',
    path: "controls: the first that is not `hm:`, without its kind (`ir:study-ac` → `study-ac`); `''` if none",
  },
  links: {
    home: 'symbol',
    path: 'null, or when there is more than the remote: every control that is not `hm:` (bare id, the remote first) and the entities[1…] that no reading names (`ha:<entity>`)',
  },
  haDevices: { home: 'symbol', path: 'haDevices' },
  standalone: { home: 'symbol', path: 'standalone' },
  readings: {
    home: 'symbol',
    path: 'readings: the ticked ones, by the product’s key (`temp` ↔ `temperature`, `readingKeys`); entity and attribute from readingRefs; their entities stay in entities',
  },
  stateEntity: { home: 'symbol', path: 'stateSource.entity' },
  stateAttr: { home: 'symbol', path: 'stateSource.attribute' },
  feedback: { home: 'symbol', path: 'stateSource.readingType (optimistic ↔ reported, transmitter ↔ sendOnly)' },
  stateSensor: { home: 'symbol', path: 'stateSource.sensor' },
  stateThreshold: { home: 'symbol', path: 'stateSource.threshold' },
  mods: { home: 'symbol', path: 'modules' },
  scale: { home: 'symbol', path: 'look.scale' },
  roomScale: { home: 'symbol', path: 'look.roomScale' },
  opacity: { home: 'symbol', path: 'look.opacity' },
  shape: { home: 'symbol', path: 'look.shape' },
  color: { home: 'symbol', path: 'look.color' },
  symStyle: { home: 'symbol', path: 'look.style' },
  data: {
    home: 'symbol',
    path: 'data (`src` ↔ source, a reading by its key; `decimals` text ↔ number; `open` interface, the first open at first)',
  },
  anim: { home: 'symbol', path: 'anim' },
  alertLook: { home: 'symbol', path: 'alertLook.anim, .border, .mark, .pos (`halo` derived from anim)' },
  sevColors: { home: 'symbol', path: 'alertLook.colors' },
  tap: { home: 'symbol', path: 'gestures.tap.do (a piece id ↔ `@piece` + piece)' },
  tapX: {
    home: 'symbol',
    path: 'gestures.tap.path, url, mobile, fallback, control, piece, options (`fbPath` dropped)',
  },
  hold: { home: 'symbol', path: 'gestures.hold.do' },
  holdX: { home: 'symbol', path: 'gestures.hold.*, as tapX' },
  pieces: { home: 'symbol', path: 'pieces (the side pieces of every control of the symbol)' },
  alerts: {
    home: 'home',
    path: 'alerts.rules where symbol = id (`src` ↔ source.reading by its key, `dur` ↔ minutes, `sev` ↔ severity, `≠` ↔ `!=`)',
  },
  mine: { home: 'home', path: 'settings.palette («Mi paleta», shared by every symbol)' },
  controls: {
    home: 'design',
    path: 'the pieces of the design of `ctl`; each `plan` ↔ the symbol’s pieces of that control',
  },
  canvas: { home: 'design', path: 'the design’s canvas' },
  tmpl: { home: 'design', path: 'the design’s template' },
  via: { home: 'derived', path: 'from the remote’s control: `ir`, `rf`, else `ha`' },
  controlIds: { home: 'derived', path: 'controls, the document’s ids (the way back of remote and links)' },
  entityOrder: { home: 'derived', path: 'entities, in the document’s order (the way back keeps it)' },
  ctl: { home: 'interface', path: 'the control whose design the Ficha shows (controls[0] by default)' },
  readingRefs: { home: 'interface', path: 'every reading the Ficha knows, ticked or not' },
  ctlVal: { home: 'interface', path: 'the live value of each piece (product `valsFor`)' },
  use: { home: 'interface', path: '' },
  symSel: { home: 'interface', path: '' },
  toast: { home: 'interface', path: '' },
  help: { home: 'interface', path: '' },
  flash: { home: 'interface', path: '' },
  open: { home: 'interface', path: '' },
  palette: { home: 'interface', path: 'the palette tab' },
  colOpen: { home: 'interface', path: '' },
  undo: { home: 'interface', path: '' },
  picking: { home: 'interface', path: '' },
  addingData: { home: 'interface', path: '' },
  test: { home: 'interface', path: '' },
  simulate: { home: 'interface', path: '' },
  gPick: { home: 'interface', path: '' },
  ctlUndo: { home: 'interface', path: '' },
  adding: { home: 'interface', path: '' },
  ask: { home: 'interface', path: '' },
  devOn: { home: 'interface', path: 'the device’s live state (stage 4: HA)' },
  useView: { home: 'interface', path: '' },
  dsel: { home: 'interface', path: '' },
  dtab: { home: 'interface', path: '' },
  dmode: { home: 'interface', path: '' },
  dundo: { home: 'interface', path: '' },
  dredo: { home: 'interface', path: '' },
  cpview: { home: 'interface', path: '' },
  cpRemote: { home: 'interface', path: '' },
  fixedOk: { home: 'interface', path: '' },
};

/** The interface fields a Ficha starts with (the values `makeInit` gave them). */
export function fichaUiDefaults(): Record<string, unknown> {
  return {
    use: false,
    symSel: false,
    toast: '',
    help: {},
    flash: '',
    open: { perif: true },
    palette: 'home',
    colOpen: false,
    undo: null,
    picking: false,
    addingData: false,
    test: {},
    simulate: false,
    gPick: '',
    ctlUndo: null,
    adding: false,
    ask: null,
    devOn: true,
    useView: '',
    dsel: '',
    dtab: '',
    dmode: 'edit',
    dundo: [],
    dredo: [],
    cpview: '',
    cpRemote: '',
    fixedOk: false,
  };
}

/** The state the Ficha edits. Typed loosely, as the mockup's: see FICHA_FIELDS. */
export type FichaState = Record<string, any>;

/** What a symbol's Ficha needs besides the symbol. */
export interface FichaContext {
  /** Every alert rule of the home (the Ficha shows those of its symbol). */
  rules: readonly AlertRule[];
  /** The home's palette (`settings.palette`). */
  palette: readonly string[];
  /** The design of the control the Ficha shows (`ctl`), with no side piece on: the symbol's pieces add theirs. */
  design: MockDesign;
  /** The interface part kept for this symbol (empty for a new one). */
  ui?: Record<string, unknown>;
  /** Display names of links: a control's or an entity's (the id when unknown). */
  nameOf?: (id: string) => string;
  /** The product's `valsFor`, for `ctlVal`. */
  valsFor?: (pieces: MockPiece[]) => Record<string, unknown>;
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

// —— Pieces beside the symbol ↔ the design's `plan` ————————————————————————————————————————

const SIDE_FIELDS = [
  'at',
  'dx',
  'dy',
  'form',
  'o',
  'size',
  'fine',
  'w',
  'h',
  'show',
  'vis',
  'zoomAt',
  'corners',
  'relief',
  'bg',
  'fg',
  'opacity',
  'grow',
  'locked',
  'style',
] as const;
const PLAN_DEFAULT: Record<string, unknown> = {
  at: '',
  dx: 0,
  dy: 62,
  form: 'round',
  o: 'h',
  size: 'm',
  fine: false,
  w: 100,
  h: 40,
  show: 'icon',
  vis: 'always',
  zoomAt: 150,
  corners: '',
  relief: 'raised',
  bg: '',
  fg: '',
  op: 100,
  grow: true,
  locked: false,
  style: '',
};

/** A side piece of the document as the mockup's `plan` of its piece (on). */
export function planOfSide(side: SidePiece, base: Record<string, unknown> = {}): MockPlan {
  const plan: MockPlan = { ...PLAN_DEFAULT, ...base, on: true, id: side.id };
  for (const k of SIDE_FIELDS) plan[k === 'opacity' ? 'op' : k] = side[k];
  return plan;
}

/** The mockup's `plan` of a piece (on) as a side piece of the document. */
export function sideOfPlan(id: string, control: string, piece: string, plan: Record<string, unknown>): SidePiece {
  const p = { ...PLAN_DEFAULT, ...plan };
  const whole = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : d);
  return {
    id,
    control,
    piece,
    at: p.at as SidePiece['at'],
    dx: whole(p.dx, 0),
    dy: whole(p.dy, 62),
    form: String(p.form),
    o: p.o as SidePiece['o'],
    size: p.size as SidePiece['size'],
    fine: Boolean(p.fine),
    w: whole(p.w, 100),
    h: whole(p.h, 40),
    show: p.show as SidePiece['show'],
    vis: p.vis as SidePiece['vis'],
    zoomAt: whole(p.zoomAt, 150),
    corners: p.corners as SidePiece['corners'],
    relief: p.relief as SidePiece['relief'],
    bg: String(p.bg),
    fg: String(p.fg),
    opacity: whole(p.op, 100),
    grow: Boolean(p.grow),
    locked: Boolean(p.locked),
    style: p.style as SidePiece['style'],
  };
}

/**
 * The design's pieces with the symbol's side pieces of control `ctl` turned on in their `plan`. Without a control
 * (`ctl` '') the design is the symbol's own, kept by the interface, and its plans are as it has them.
 */
export function mergePlans(pieces: readonly MockPiece[], sides: readonly SidePiece[], ctl: string): MockPiece[] {
  if (!ctl) return pieces.map(c => clone(c));
  return pieces.map(c => {
    const side = sides.find(s => s.control === ctl && s.piece === c.id);
    const base = { ...(c.plan || {}) };
    delete base.id;
    return { ...clone(c), plan: side ? planOfSide(side, base) : { ...PLAN_DEFAULT, ...base, on: false } };
  });
}

/**
 * The symbol's side pieces after the Ficha changed the `plan` of the pieces of `ctl`: the others stay as they
 * were and in their place; a piece turned off leaves; one turned on is added at the end with a new id.
 */
export function sidesOf(
  before: readonly SidePiece[],
  pieces: readonly MockPiece[],
  ctl: string,
  newId: (taken: string[]) => string,
): SidePiece[] {
  const byId = new Map(pieces.map(c => [c.id, c]));
  const out: SidePiece[] = [];
  const seen = new Set<string>();
  for (const s of before) {
    const c = s.control === ctl ? byId.get(s.piece) : undefined;
    if (!c) {
      out.push(clone(s));
      continue;
    }
    seen.add(c.id);
    if (c.plan && c.plan.on) out.push(sideOfPlan(s.id, ctl, c.id, c.plan));
  }
  for (const c of pieces)
    if (c.plan && c.plan.on && !seen.has(c.id)) {
      const taken = out.map(s => s.id);
      const id = typeof c.plan.id === 'string' && c.plan.id && !taken.includes(c.plan.id) ? c.plan.id : newId(taken);
      out.push(sideOfPlan(id, ctl, c.id, c.plan));
    }
  return out;
}

// —— Gestures, data items and alert rules ————————————————————————————————————————————————

const gestureState = (g: Gesture): [string, Record<string, unknown>] => [
  g.do === '@piece' ? g.piece : g.do,
  {
    path: g.path,
    url: g.url,
    mobile: g.mobile,
    fallback: g.fallback,
    fbPath: '',
    control: g.control,
    piece: g.piece,
    options: g.options.map(o => ({ label: o.label, do: o.do, path: o.path, url: o.url })),
  },
];

function gestureOf(tap: unknown, x: Record<string, any>, mainControl: string): Gesture {
  const t = typeof tap === 'string' ? tap : '';
  const piece = t !== '' && !t.startsWith('@');
  return {
    do: (piece ? '@piece' : t) as Gesture['do'],
    path: String(x.path ?? ''),
    url: String(x.url ?? ''),
    mobile: String(x.mobile ?? ''),
    fallback: (x.fallback ?? '') as Gesture['fallback'],
    control: piece ? String(x.control || mainControl) : String(x.control ?? ''),
    piece: piece ? t : String(x.piece ?? ''),
    options: (Array.isArray(x.options) ? x.options : []).map((o: Record<string, unknown>) => ({
      label: String(o.label ?? ''),
      do: (o.do ?? '') as Gesture['options'][number]['do'],
      path: String(o.path ?? ''),
      url: String(o.url ?? ''),
    })),
  };
}

const DATA_FIELDS = [
  'id',
  'show',
  'source',
  'visible',
  'pos',
  'icon',
  'label',
  'decimals',
  'unit',
  'size',
  'colorMode',
  'color',
  'empty',
  'min',
  'max',
  'width',
  'ranges',
  'states',
  'from',
  'invert',
] as const;

/** A data item of the document as the mockup's item (`src` text, `decimals` text, `open`). */
export function dataState(d: DataItem, open = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of DATA_FIELDS)
    if (k === 'source') out.src = srcOf(d.source);
    else if (k === 'decimals') out.decimals = d.decimals === null ? '' : String(d.decimals);
    else out[k] = clone(d[k]);
  out.open = open;
  return out;
}

/** The mockup's data item as the document's. */
export function dataItem(m: Record<string, any>): DataItem {
  const out: Record<string, unknown> = {};
  for (const k of DATA_FIELDS)
    if (k === 'source') out.source = refOf(String(m.src ?? ''));
    else if (k === 'decimals') out.decimals = m.decimals === '' || m.decimals == null ? null : Number(m.decimals);
    else out[k] = clone(m[k]);
  return out as unknown as DataItem;
}

/** An alert rule of the document as the mockup's alert of a symbol (`KINDS[k].alerts`). */
export const alertState = (r: AlertRule, open = false): Record<string, unknown> => ({
  id: r.id,
  name: r.name,
  src: r.source.reading,
  op: r.op === '!=' ? '≠' : r.op,
  value: r.value,
  dur: r.minutes,
  sev: r.severity,
  notify: r.notify,
  on: r.on,
  open,
});

export const alertRule = (a: Record<string, any>, symbol: string): AlertRule => ({
  id: String(a.id),
  symbol,
  name: String(a.name ?? ''),
  source: { reading: String(a.src ?? '') },
  op: a.op === '≠' ? '!=' : a.op,
  value: a.value,
  minutes: a.dur,
  severity: a.sev,
  notify: Boolean(a.notify),
  on: Boolean(a.on),
});

/**
 * The home's rules with `symbol`'s replaced by the Ficha's `alerts`: the others stay where they are, a kept
 * rule keeps its place, a removed one leaves, a new one goes after the symbol's last rule (else at the end).
 */
export function mergeRules(
  all: readonly AlertRule[],
  symbol: string,
  alerts: readonly Record<string, any>[],
): AlertRule[] {
  const mine = new Map(alerts.map(a => [String(a.id), alertRule(a, symbol)]));
  const out: AlertRule[] = [];
  let after = -1;
  for (const r of all) {
    if (r.symbol !== symbol) {
      out.push(r);
      continue;
    }
    const n = mine.get(r.id);
    if (n) {
      out.push(n);
      mine.delete(r.id);
    }
    after = out.length - 1;
  }
  out.splice(after < 0 ? out.length : after + 1, 0, ...mine.values());
  return out;
}

// —— The state ↔ the symbol ——————————————————————————————————————————————————————————————

/** The control whose design a symbol's Ficha shows: `ui.ctl` if it is one of the symbol's, else the main one. */
export const fichaControl = (sym: HomeSymbol, ui: Record<string, unknown> = {}): string =>
  typeof ui.ctl === 'string' && sym.controls.includes(ui.ctl) ? ui.ctl : sym.controls[0] || '';

/** The key of the design the Ficha shows: the control's id, or `@<symbol id>` for a symbol without a control. */
export const designKeyOf = (sym: HomeSymbol, ui: Record<string, unknown> = {}): string =>
  fichaControl(sym, ui) || `@${sym.id}`;

/** The Ficha's state of one symbol (what `makeInit(kind)` gave for the example device of the type). */
export function symbolToFicha(sym: HomeSymbol, ctx: FichaContext): FichaState {
  const ui = ctx.ui || {};
  const nameOf = ctx.nameOf || ((id: string) => id);
  const ctl = fichaControl(sym, ui);
  // With nothing kept yet, the first data item is open, as makeInit had it (`open: true` on the product's first).
  const rows = (ui.rowOpen || (sym.data[0] ? { [`data:${sym.data[0].id}`]: true } : {})) as Record<string, boolean>;
  const known = Array.isArray(ui.readingRefs) ? (ui.readingRefs as SymbolReading[]) : [];
  const refs = [...sym.readings.map(r => ({ ...r })), ...known.filter(k => !sym.readings.some(r => r.id === k.id))];
  /** The entities a reading names: the Ficha shows them as readings, not as links (they stay in `entities`). */
  const read = new Set(sym.readings.map(r => r.entity));
  const keys = readingKeys(
    sym.type,
    refs.map(r => r.id),
  );
  /** The controls the Ficha shows: HomeManager's own (`hm:`) only hold the side pieces. */
  const shown = sym.controls.filter(c => !isOwnControl(c));
  const haLinks = sym.entities
    .slice(1)
    .filter(e => !read.has(e))
    .map(e => ({
      id: `ha:${e}`,
      kind: DOMAIN_KIND[e.split('.')[0]] || sym.type,
      via: 'ha',
      name: [nameOf(e), nameOf(e)],
    }));
  const [tap, tapX] = gestureState(sym.gestures.tap);
  const [hold, holdX] = gestureState(sym.gestures.hold);
  const controls = mergePlans(ctx.design.controls, sym.pieces, ctl);
  const state: FichaState = {
    ...fichaUiDefaults(),
    ...ui,
    id: sym.id,
    kind: sym.type,
    name: sym.name,
    icon: sym.icon,
    room: sym.space,
    posX: sym.position.x,
    posY: sym.position.y,
    mobility: sym.mobility,
    infra: sym.infra,
    panel: sym.panel,
    device: sym.entities[0] || '',
    remote: bareControlId(shown[0] || ''),
    via: viaOf(shown[0] || ''),
    links:
      shown.length > 1 || haLinks.length
        ? [
            ...shown.map(id => ({
              id: bareControlId(id),
              kind: sym.type,
              via: viaOf(id),
              name: [nameOf(id), nameOf(id)],
            })),
            ...haLinks,
          ]
        : null,
    controlIds: [...sym.controls],
    haDevices: [...sym.haDevices],
    standalone: sym.standalone,
    entityOrder: [...sym.entities],
    readings: Object.fromEntries(refs.map(r => [keys.key(r.id), sym.readings.some(x => x.id === r.id)])),
    readingRefs: refs,
    stateEntity: sym.stateSource.entity,
    stateAttr: sym.stateSource.attribute,
    feedback: FEEDBACK[sym.stateSource.readingType],
    stateSensor: sym.stateSource.sensor,
    stateThreshold: sym.stateSource.threshold,
    mods: [...sym.modules],
    scale: sym.look.scale,
    roomScale: sym.look.roomScale,
    opacity: sym.look.opacity,
    shape: sym.look.shape,
    color: sym.look.color,
    symStyle: sym.look.style,
    data: sym.data.map(d => {
      const item = dataState(d, !!rows[`data:${d.id}`]);
      return { ...item, src: srcToKey(item.src, keys) };
    }),
    anim: { ...sym.anim },
    alertLook: {
      halo: sym.alertLook.anim === 'halo',
      anim: sym.alertLook.anim,
      border: sym.alertLook.border,
      mark: sym.alertLook.mark,
      pos: sym.alertLook.pos,
    },
    sevColors: { ...sym.alertLook.colors },
    tap,
    tapX,
    hold,
    holdX,
    pieces: clone(sym.pieces),
    alerts: ctx.rules
      .filter(r => r.symbol === sym.id)
      .map(r => {
        const a = alertState(r, !!rows[`alert:${r.id}`]);
        return { ...a, src: srcToKey(a.src, keys) };
      }),
    mine: [...ctx.palette],
    ctl,
    controls,
    canvas: clone(ctx.design.canvas),
    tmpl: ctx.design.tmpl,
  };
  if (!('ctlVal' in ui)) state.ctlVal = (ctx.valsFor || (() => ({})))(controls);
  return state;
}

/**
 * The symbol of the document a Ficha state stands for. `newPieceId` names a side piece turned on in the Ficha
 * (unique among the symbol's). Inverse of symbolToFicha: `fichaToSymbol(symbolToFicha(s, ctx))` equals `s`.
 */
export function fichaToSymbol(
  st: FichaState,
  newPieceId: (taken: string[]) => string = taken => uniqueSide(taken),
): HomeSymbol {
  const links: { id: string; via?: string }[] = Array.isArray(st.links) ? st.links : [];
  const ids: string[] = Array.isArray(st.controlIds) ? st.controlIds.map(String) : [];
  // The remote and the control links, back to the document's ids; HomeManager's own controls stay where they were.
  const remote = controlIdOf(String(st.remote ?? ''), st.via, ids);
  const wantedControls = [
    ...new Set(
      [
        remote,
        ...links.filter(l => !String(l.id).startsWith('ha:')).map(l => controlIdOf(String(l.id), l.via, ids)),
      ].filter(Boolean),
    ),
  ];
  let controls = [
    ...ids.filter(i => isOwnControl(i) || wantedControls.includes(i)),
    ...wantedControls.filter(i => !ids.includes(i)),
  ];
  // A new remote takes the place of the one before it (before the next control shown, else where the old one
  // was); with none before, it goes first, the main control, ahead of HomeManager's own.
  const oldRemote = ids.find(c => !isOwnControl(c)) || '';
  if (remote && remote !== oldRemote) {
    const rest = controls.filter(c => c !== remote);
    const next = rest.findIndex(c => !isOwnControl(c));
    const at = !oldRemote ? 0 : next >= 0 ? next : Math.min(ids.indexOf(oldRemote), rest.length);
    rest.splice(at, 0, remote);
    controls = rest;
  }
  const refs: SymbolReading[] = Array.isArray(st.readingRefs) ? st.readingRefs : [];
  const keys = fichaReadingKeys(st);
  const tickedKeys = (st.readings || {}) as Record<string, boolean>;
  const isTicked = (r: SymbolReading) => Boolean(tickedKeys[keys.key(r.id)]);
  // The main device, the HA links and the entity of every ticked reading, in the order the document had them;
  // what is new goes after it (links first, then readings).
  const wanted = [
    ...links.filter(l => String(l.id).startsWith('ha:')).map(l => String(l.id).slice(3)),
    ...refs.filter(isTicked).map(r => r.entity),
  ];
  const order: string[] = Array.isArray(st.entityOrder) ? st.entityOrder : [];
  const entities = [
    ...new Set(
      [st.device, ...order.filter(e => wanted.includes(e)), ...wanted].filter(
        (id): id is string => typeof id === 'string' && id !== '',
      ),
    ),
  ];
  const ctl = typeof st.ctl === 'string' && controls.includes(st.ctl) ? st.ctl : '';
  return {
    id: st.id,
    type: st.kind as SymbolTypeId,
    name: st.name,
    icon: st.icon,
    space: st.room,
    position: { x: st.posX, y: st.posY },
    mobility: st.mobility,
    infra: Boolean(st.infra),
    panel: st.panel || '',
    entities,
    haDevices: [...(st.haDevices || [])],
    controls,
    standalone: Boolean(st.standalone),
    readings: refs.filter(isTicked).map(r => ({ id: r.id, entity: r.entity, attribute: r.attribute })),
    stateSource: {
      entity: st.stateEntity,
      attribute: st.stateAttr,
      readingType: READING_TYPE[st.feedback as keyof typeof READING_TYPE] || 'reported',
      sensor: st.stateSensor ?? '',
      threshold: st.stateThreshold ?? 10,
    },
    modules: [...st.mods],
    look: {
      scale: st.scale,
      roomScale: st.roomScale,
      opacity: st.opacity,
      shape: st.shape,
      color: st.color,
      style: st.symStyle,
    },
    data: (st.data || []).map((d: Record<string, any>) => dataItem({ ...d, src: srcToId(d.src, keys) })),
    anim: {
      on: st.anim.on,
      while: st.anim.while,
      change: st.anim.change,
      speed: st.anim.speed,
      color: st.anim.color ?? '',
    },
    alertLook: {
      anim: st.alertLook.anim,
      border: Boolean(st.alertLook.border),
      mark: st.alertLook.mark,
      pos: st.alertLook.pos,
      colors: { info: st.sevColors.info, warn: st.sevColors.warn, crit: st.sevColors.crit },
    },
    gestures: {
      tap: gestureOf(st.tap, st.tapX || {}, controls[0] || ''),
      hold: gestureOf(st.hold, st.holdX || {}, controls[0] || ''),
    },
    pieces: ctl ? sidesOf(st.pieces || [], st.controls || [], ctl, newPieceId) : clone(st.pieces || []),
  };
}

const uniqueSide = (taken: string[]): string => {
  for (let n = 1; ; n++) if (!taken.includes(`side-${n}`)) return `side-${n}`;
};

/** The design part of a Ficha state: its pieces with each `plan` as the design had it (the symbol's go to `pieces`). */
export function fichaToDesign(st: FichaState, before: MockDesign, real: boolean): MockDesign {
  const pieces: MockPiece[] = (st.controls || []).map((c: MockPiece) => {
    if (!real) return clone(c);
    const prev = before.controls.find(p => p.id === c.id);
    const plan = prev ? clone(prev.plan) : { ...clone(c.plan), on: false };
    delete plan.id;
    return { ...clone(c), plan };
  });
  return { controls: pieces, canvas: clone(st.canvas || before.canvas), tmpl: st.tmpl ?? before.tmpl };
}

/** The interface part of a Ficha state: every field FICHA_FIELDS marks `interface`, and which rows are open. */
export function fichaToUi(st: FichaState): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(FICHA_FIELDS)) if (f.home === 'interface' && k in st) out[k] = st[k];
  for (const k of Object.keys(st)) if (!(k in FICHA_FIELDS)) out[k] = st[k];
  const rows: Record<string, boolean> = {};
  for (const d of st.data || []) if (d.open) rows[`data:${d.id}`] = true;
  for (const a of st.alerts || []) if (a.open) rows[`alert:${a.id}`] = true;
  out.rowOpen = rows;
  return out;
}

// —— A new symbol of a type, from the product (what makeInit gave the example device) ——————

export interface NewSymbol {
  name: string;
  space?: string;
  position?: { x: number; y: number };
  entities?: string[];
  controls?: string[];
  readings?: SymbolReading[];
  haDevices?: string[];
}

/** The defaults of a new gesture (a tap with nothing chosen opens the symbol's panel). */
export const newGesture = (): Gesture => ({
  do: '',
  path: '',
  url: '',
  mobile: '',
  fallback: 'more-info',
  control: '',
  piece: '',
  options: [],
});

/**
 * A new symbol of `type`: the product part of `KINDS[type]` (icon, data items, animations) with the world part
 * given in `init` (name, space, place, entities, controls, readings). The data items of a reading the symbol does
 * not offer are left out. This is `makeInit` without its example device.
 */
export function newSymbol(
  type: SymbolTypeId,
  init: NewSymbol,
  product: Product,
  taken: Iterable<string> = [],
): HomeSymbol {
  const K = product.kinds[type];
  const entities = [...(init.entities || [])];
  const readings = (init.readings || []).map(r => ({ ...r }));
  const ids = READING_IDS[type] || {};
  const data: DataItem[] = [];
  for (const d of (K?.data || []) as Record<string, any>[]) {
    const reading = ids[d.src] || d.src;
    if (!readings.some(r => r.id === reading)) continue;
    const r = K?.read[d.src];
    const item: Record<string, any> = {
      visible: true,
      pos: 'ne',
      icon: '',
      label: '',
      decimals: '0',
      unit: true,
      size: 'm',
      colorMode: r && r.kind === 'enum' ? 'state' : 'fixed',
      color: product.showDefault[d.show] || '#1F2A24',
      empty: '#E3E7E1',
      min: r?.min ?? 0,
      max: r?.max ?? 100,
      width: 'm',
      ranges: [],
      states: Object.fromEntries(
        (r?.opts || []).map((o, i) => [o, product.stateColors[i % product.stateColors.length]]),
      ),
      from: 'b',
      invert: false,
      ...d,
      src: reading,
    };
    data.push(dataItem(item));
  }
  const anim = product.animDefault[type] || {};
  return {
    id: symbolIdFor(entities[0] || '', init.name, taken),
    type,
    name: init.name,
    icon: K?.icon || 'grid4',
    space: init.space || '',
    position: init.position ? { ...init.position } : { x: 0.5, y: 0.5 },
    mobility: 'fixed',
    infra: false,
    panel: '',
    entities,
    haDevices: [...(init.haDevices || [])],
    controls: [...(init.controls || [])],
    standalone: false,
    readings,
    stateSource: { entity: entities[0] || '', attribute: '', readingType: 'reported', sensor: '', threshold: 10 },
    modules: ['device', 'indicators', 'rules', 'gestures', 'anim', 'controls'],
    look: { scale: 100, roomScale: 160, opacity: 100, shape: '', color: '', style: '' },
    data,
    anim: {
      on: (anim.on as SymbolAnim['on']) || 'none',
      while: (anim.while as SymbolAnim['while']) || 'none',
      change: 'pulse',
      speed: 'n',
      color: '',
    },
    alertLook: {
      anim: 'halo',
      border: false,
      mark: 'number',
      pos: 'nw',
      colors: { info: '#4F8FBF', warn: '#D98B1F', crit: '#D0453A' },
    },
    gestures: { tap: newGesture(), hold: newGesture() },
    pieces: [],
  };
}

/**
 * The design a control starts with when the world brings none: the type's full template (`fromTemplate`), with
 * stable piece ids (`pieceIdFor`); no pieces for a type without a template.
 */
export function templateDesign(type: string, product: Product, sym?: HomeSymbol): MockDesign {
  const ring = sym?.data.find(d => d.show === 'ring');
  const half = 23 + (ring ? ({ s: 3, m: 5, l: 8 } as Record<string, number>)[ring.width || 'm'] + 2 : 0);
  const taken: string[] = [];
  let raw: MockPiece[] = [];
  try {
    raw = type ? product.fromTemplate(type, [half, half], sym?.entities || []) : [];
  } catch {
    raw = [];
  }
  const controls = raw.map(c => {
    const id = pieceIdFor(c.fn, taken);
    taken.push(id);
    return { ...c, id };
  });
  return {
    controls,
    canvas: { cols: 4, rows: 0, gap: 8, radius: 26, style: '', body: '', accent: product.kindColor[type] || '' },
    tmpl: type,
  };
}
