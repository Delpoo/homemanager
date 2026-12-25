/**
 * The runtime model of the interface (stage 2, docs/hm-ui-model.md): `createModel(world)` builds, from one
 * home document and its Home Assistant, the symbols by id, the selected symbol, each symbol's Ficha state, the
 * design of each control, the panels by type and own, each symbol's live state, the one list of equipment and
 * subscriptions by key. It replaces the mockup's one example device per type: `STORE`, `makeInit(kind)`,
 * `USO_S`, `CTL_KIND`, Uso's `useState` per type, `RDES23`, `PANS23`, Paneles' single `st` and `BID`.
 *
 * Pure TypeScript, no DOM: the host bundles it with the interface; tests run it in Node.
 */
import type { AlertRule, Block, ControlButton, HomeDocument, HomeSymbol, SymbolTypeId } from './schema.js';
import { FULL_KEYS, SCHEMA_VERSION, TYPE_KEYS, resolveKey, withDefaults, type ResolvedKey } from './schema.js';
import { blockIdFor, randomId, symbolIdFor, type Random } from './ids.js';
import {
  backgroundInUse,
  placeShare,
  toView,
  type BackgroundInUse,
  type GRID,
  type Share,
  type View,
} from './coords.js';
import {
  designKeyOf,
  fichaAlerts,
  fichaReadingKeys,
  fichaToDesign,
  fichaToSymbol,
  fichaToUi,
  mergeRules,
  newSymbol,
  productReading,
  symbolToFicha,
  templateDesign,
  withProduct,
  type FichaState,
  type MockDesign,
  type NewSymbol,
  type Product,
  type ProductReading,
} from './ficha.js';
import {
  panelTemplate,
  blockIds,
  giveOwnPanel,
  panelRefOf,
  panelView,
  resetPanel,
  setPanelBlocks,
  symbolsFreeFor,
  symbolsWithPanel,
  useOn,
  type PanelRef,
  type PanelView,
} from './panels.js';
import { emitters, equipmentById, equipmentSpace, microphones, type Equipment } from './equipment.js';
import { sameDesign } from './design.js';
import { clone } from './json.js';
import {
  entityDevice,
  isPower,
  liveValues,
  recorded,
  recordedValue,
  type LiveValues,
  type RecordedField,
  type RecordedSource,
} from './live.js';

export * from './ids.js';
export * from './coords.js';
export * from './equipment.js';
export * from './ficha.js';
export { liveValues, reportedOn, type LiveValues } from './live.js';
export * from './panels.js';

// —— The world (contract C1: `start(env)` gets `env.world = { home, ha }`) ————————————————————

export interface HaState {
  state: string;
  attributes: Record<string, unknown>;
}
/** An alert HomeManager's server has active for the home (custom_components/homemanager/alerts.py). */
export interface HomeAlert {
  id: string;
  /** A rule of the home, a piece offline, a low battery, or one an automation raised. */
  kind: 'rule' | 'offline' | 'battery' | 'raised';
  /** The rule's or the automation's own name; for the other two, the name of the symbol or of the equipment. */
  name: string;
  severity: 'crit' | 'warn' | 'info';
  /** The symbol it is about, or ''. */
  symbol: string;
  /** When it began (ISO). */
  since: string;
  /** Until when it notifies no one (ISO), or null. It is active all the same. */
  silencedUntil: string | null;
}
/** What the last thing sent leaves a symbol at. Nobody confirms it: the symbol only sends. */
export interface Assumed {
  on: boolean;
  /** When it was sent or corrected (ISO), null when it is not known. */
  at: string | null;
}
/** A control of the program's one list (`rf:…`, `ir:…`, `hm:…`), as the controls list gives it. */
export interface WorldControl {
  buttons: ControlButton[];
  /** The ids of its design's pieces. */
  pieces: string[];
  /** Its name, as the owner gave it; the id's second half when missing. */
  name?: string;
  /**
   * Its design as the Editor keeps it (`MockDesign`); null: it has none of its own; missing: the list did not say. The
   * type's template is shown for both.
   */
  design?: MockDesign | null;
  /** The server's `updated_at`, which a save of the control sends back; null: never changed since it has one. */
  updatedAt?: string | null;
}
/**
 * The name a control's button shows: its `label` when it has one (a learned button's «Temp +»), else its
 * function's name from the catalogue (`fnName`, the parts' `cmdLabel`), else ''.
 */
export const buttonLabel = (button: Pick<ControlButton, 'label' | 'fn'>, fnName: (fn: string) => string): string =>
  typeof button.label === 'string' && button.label !== '' ? button.label : button.fn ? fnName(button.fn) : '';

export interface WorldHa {
  states: Record<string, HaState>;
  controls: Record<string, WorldControl>;
  /** The entity registry's fields the interface uses (`translation_key`), by entity. */
  registry: Record<string, Record<string, unknown>>;
  /** The one list of equipment (docs/hm-ui-model.md, «Equipment»). */
  equipment: Equipment[];
  /** Home Assistant's areas by id (its area registry): the place shown where a device or equipment has no space. */
  areas: Record<string, { name: string }>;
}
/** A timer that runs in the server: what it does once at its moment, a button of a symbol or an entity's action. */
export type HomeTimer = {
  id: string;
  /** Its moment, by the server's clock. */
  end: number;
  minutes: number;
} & (
  | {
      control: string;
      button: string;
      /** Pressed only if the symbol is `off` or `on` then; '' whatever it is at. */
      when: string;
      home: string;
      symbol: string;
    }
  | { entity: string; service: string }
);
/**
 * What the server says of a timer that is over: its moment came (`running`), then that its order went out (`sent`, not
 * that the device did it), that there was nothing to send (`skipped`) or what went wrong (`failed`); somebody cancelled
 * it, or it was too late after a restart.
 */
export interface TimerEnd {
  id: string;
  result: 'running' | 'sent' | 'skipped' | 'failed' | 'cancelled' | 'late';
  /** For `skipped`: `gone`, `other_state` or `unknown_state`. For `failed`: the error's. */
  code: string;
}
export interface Timers {
  running: readonly HomeTimer[];
  /** Those that ended while somebody listened, the last one last. */
  over: readonly TimerEnd[];
}

export interface World {
  home?: HomeDocument;
  ha?: Partial<WorldHa>;
  /** The address of each image the home's backgrounds name, by sha256 (D2: `data:` in CI, `image/get` later). */
  images?: Record<string, string>;
  /** The home's active alerts, in the server's order; null: the server has not said. */
  alerts?: HomeAlert[] | null;
  /** The state assumed of each symbol that only sends, by symbol; one with nothing sent yet is not in it. */
  assumed?: Record<string, Assumed> | null;
  /** The server's timers, the next one first; null: the server has not said. */
  timers?: Timers | null;
}
export interface ModelOptions {
  /** The product tables (KINDS without its example device, the templates…); empty when missing. */
  product?: Partial<Product>;
  /** The source of random ids (`b-<random>`); Math.random when missing. */
  random?: Random;
}

/**
 * The home with nothing in it: what the interface shows with no world (`docs/app-schema.md` minimal home). Its Now
 * panel starts with the product's Now template: the document cannot tell a Now never set from one emptied, so Now
 * is always the home's, and an emptied Now stays empty (`docs/hm-ui-model.md`).
 */
export function emptyHome(product?: Pick<Product, 'panelTemplate'>): HomeDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: 'home',
    name: 'Home',
    plan: { size: { w: 1200, h: 800 }, backgrounds: [], active: '' },
    spaces: [],
    symbols: [],
    panels: {
      now: { followSpace: false, blocks: product ? JSON.parse(JSON.stringify(product.panelTemplate('now'))) : [] },
      types: {},
      own: [],
    },
    alerts: {
      general: { offline: { on: true, minutes: 10 }, battery: { on: true, below: 15 } },
      phones: [],
      rules: [],
    },
    automationsInNow: [],
    settings: { initialView: null, size: { grow: true, whole: 100, space: 160, min: 60, max: 200 }, palette: [] },
  };
}

// —— Subscription keys ——————————————————————————————————————————————————————————————————

/**
 * What a subscriber listens to. A symbol's key changes with its document, its Ficha, its design, or what Home
 * Assistant has of its entities, its controls and its place. The keys of the world are the adapter's (`WORLD_KEYS`).
 */
export const KEYS = {
  /** Any change of the home document. */
  home: 'home',
  /** The selected symbol. */
  select: 'select',
  /** Any panel (blocks, own panels, a symbol's panel). */
  panels: 'panels',
  symbol: (id: string) => `symbol:${id}`,
  control: (id: string) => `control:${id}`,
  /** Any control's design. */
  designs: 'designs',
  /** Home Assistant: any entity's state, any entity's registry row, or one entity's state or row. */
  states: 'states',
  registry: 'registry',
  entity: (id: string) => `entity:${id}`,
  /** The list of controls: one that comes, goes or changes (its name, buttons, pieces, design or revision). */
  controls: 'controls',
  areas: 'areas',
  equipment: 'equipment',
  images: 'images',
  /** The home's active alerts. */
  alerts: 'alerts',
  /** The state assumed of any symbol that only sends (told beside each symbol's own key). */
  assumed: 'assumed',
  /** The server's timers. */
  timers: 'timers',
  /** Told beside the others when it was no edit: another version of the home (`home`) or of a design was put in place. */
  replaced: (what: string) => `replaced:${what}`,
} as const;

export interface ReadInfo extends ProductReading {
  /** The entity it reads from, and its attribute ('' = the entity's state): the interface writes «where» from them. */
  entity: string;
  attribute: string;
  /** «Entity › attribute» as a fallback for that text (one text, given twice for `T(...src)`). */
  src: [string, string];
  /** The value HA gives now (a number when it reads as one), or null. */
  v: unknown;
}

export interface HmModel {
  readonly product: Product;
  /** The home as it is now (immutable: every change makes a new one, sharing what did not change). */
  home(): HomeDocument;
  /**
   * Puts another version of the home in place (what the server has, the saved one, a draft). What the interface kept of
   * each Ficha goes with the old one; the symbol on show stays if the new home has it. `edit`: it is this same home,
   * changed here (a setting, a step undone), so the Fichas stay as they are and the edits before it can still be undone.
   */
  replaceHome(next: HomeDocument, edit?: boolean): void;
  /**
   * Puts what Home Assistant has now in place (the adapter's `world()`); a part that is missing stays as it was. Only
   * the subscribers of what changed are told. The world's `home` is left alone: whoever saves decides when another
   * version of it is shown (`replaceHome`). A design edited here stays; the others follow their control.
   */
  replaceWorld(next: World): void;
  /** Home Assistant's part of the world. A new object after each `replaceWorld` that changes it. */
  ha(): WorldHa;
  /** The home's active alerts, in the server's order; null when the server has not said: not the same as none. */
  alerts(): readonly HomeAlert[] | null;
  /** The server's timers, those that run and those that are over; null when it has not said. */
  timers(): Timers | null;

  // Symbols by id
  symbols(): HomeSymbol[];
  symbol(id: string): HomeSymbol | null;
  symbolsOfType(type: string): HomeSymbol[];
  /** The first symbol of a type, in the home's order (the test hook `kind(k)`), or null. */
  firstOfType(type: string): HomeSymbol | null;
  updateSymbol(id: string, patch: Partial<HomeSymbol> | ((s: HomeSymbol) => HomeSymbol)): void;
  /** Moves a symbol to a place in shares, rounded (and snapped to the grid of Ajustes, if any). */
  moveSymbol(id: string, at: Share, grid?: keyof typeof GRID): void;
  /** Adds a symbol of a type with the product's defaults (makeInit without its example device); returns its id. */
  addSymbol(type: SymbolTypeId, init: NewSymbol): string;
  newSymbolId(entity: string, name: string): string;
  /** «Aparatos» or «Infraestructura»: the layer a symbol is drawn in (v19-9). */
  layerOf(id: string): 'devices' | 'infra';

  // Several devices and controls per symbol (v16-4, v11-7)
  controlsOf(id: string): string[];
  entitiesOf(id: string): string[];
  symbolsUsingControl(controlId: string): HomeSymbol[];
  linkControl(id: string, controlId: string): void;
  unlinkControl(id: string, controlId: string): void;
  linkEntity(id: string, entity: string): void;
  unlinkEntity(id: string, entity: string): void;
  nameOf(id: string): string;
  /** The name of a Home Assistant area, '' when the world does not have it. */
  areaName(area: string): string;
  /** Where a symbol is: its space's name, else the area of the first of its entities that has one, else ''. */
  placeOf(id: string): string;
  /**
   * Where an entity is: the place of the first symbol that has it, else the space that holds its Home Assistant
   * area, else that area's name, else ''.
   */
  entityPlace(entity: string): string;
  /** Where a control is: the place of the first symbol that uses it and has one, else ''. */
  controlPlace(controlId: string): string;
  /**
   * What an entity can be read for: '' (its state) and each attribute that holds a number or a text, leaving out
   * the ones Home Assistant uses to describe the entity (its name, unit, limits, steps, lists of options).
   */
  entityReadings(entity: string): string[];

  // Selection (STORE.kind → STORE.sel)
  selected(): string;
  select(id: string): void;
  /** Selects the first symbol of a type (the mockup's `kindbar`, the test hook `kind(k)`); returns its id or ''. */
  selectType(type: string): string;

  // The Ficha of each symbol (STORE.s and makeInit → per symbol)
  ficha(id: string): FichaState | null;
  setFicha(id: string, patch: Partial<FichaState> | ((s: FichaState) => Partial<FichaState>)): void;
  /** Forgets a symbol's interface state (what `storeKind` did when a type was chosen again). */
  resetFicha(id: string): void;
  /** The readings a symbol's Ficha lists (the mockup's `READ = KINDS[kind].read`), by the Ficha's reading key. */
  readTable(id: string): Record<string, ReadInfo>;

  // Designs by control id (RDES23); the Ficha and the Editor edit the same one (v6-14)
  /** The key of the design a symbol's Ficha shows: its control's id, or `@<symbol id>` without a control. */
  designKey(symbolId: string): string;
  design(key: string): MockDesign;
  setDesign(key: string, patch: Partial<MockDesign> | ((d: MockDesign) => Partial<MockDesign>)): void;
  /** The design as Home Assistant has it, before any edit made here: the control's own, else its type's template. */
  savedDesign(key: string): MockDesign;
  /** The template a control with no design of its own starts from. */
  startingDesign(key: string): MockDesign;
  /** The keys of the designs edited here and not the same as `savedDesign`. */
  editedDesigns(): string[];
  /** Puts another version of a design in place (what the server has, the saved one); `edit` as in `replaceHome`. */
  replaceDesign(key: string, next: MockDesign, edit?: boolean): void;
  /** «Duplicar control»: the new control gets a copy of the design (same piece ids). */
  copyDesign(from: string, to: string): void;

  /**
   * What Home Assistant says about the symbol now, null where it says nothing (live.ts), or about an entity by its id
   * (`switch.x`); null for no symbol, and for an entity Home Assistant does not have.
   */
  liveValues(id: string): LiveValues | null;
  /** Where the past of one of those values is recorded; null when nothing records it. */
  recorded(id: string, field: RecordedField): RecordedSource | null;
  /** The same of an entity, or of one of its attributes; `power`: what is read is W. Null when nobody has it. */
  recordedValue(entity: string, attribute: string): (RecordedSource & { power: boolean }) | null;

  // Panels (PANS23 and Paneles' list by kind)
  panelOf(symbolId: string): PanelView | null;
  panel(ref: PanelRef): PanelView | null;
  setPanelBlocks(ref: PanelRef, blocks: Block[] | ((b: Block[]) => Block[])): void;
  symbolsWithPanel(ref: PanelRef): HomeSymbol[];
  symbolsFreeFor(ref: PanelRef): HomeSymbol[];
  giveOwnPanel(symbolId: string): string;
  useOn(symbolId: string, ref: PanelRef): boolean;
  resetPanel(ref: PanelRef): void;
  /**
   * A new block id (BID): `b-<random>` for a block added from the catalogue, unique in the whole home; `t-<type>`
   * for a template's block (`t-chart-2` for a second one), unique in the panel `ref` (templates repeat their ids
   * in every panel made from them).
   */
  newBlockId(type: string, from?: 'template' | 'catalogue', ref?: PanelRef): string;
  /** `<prefix>-<random>` that none of `taken` uses (a new data item, alert rule or side piece). */
  newId(prefix: string, taken?: Iterable<string>): string;

  // Keys of a symbol (a Control block's buttons, a timer's action)
  /** What `key` does on the symbol (resolveKey with its controls' buttons from `ha.controls`); null: nothing. */
  resolveKey(symbolId: string, key: string, use?: 'block' | 'timer'): ResolvedKey;
  /** The keys of the symbol's type (TYPE_KEYS, in order) that do something on it: a Control block offers only these. */
  symbolKeys(symbolId: string): string[];
  /** The keys a full Control block draws for a symbol of the type with no control (FULL_KEYS). */
  fullKeys(type: string): string[];

  // The one list of equipment (EMIT19, MICS20, MICS)
  equipment(): Equipment[];
  emitters(): Equipment[];
  microphones(): Equipment[];
  equipmentById(id: string, kind?: Equipment['kind']): Equipment;
  equipmentSpace(e: Equipment): string;

  // One coordinate system
  planSize(): { w: number; h: number };
  symbolAt(id: string, view: View): { x: number; y: number } | null;
  /** The world's images by sha256 (`env.world.images`). */
  images(): Readonly<Record<string, string>>;
  /** The background in use with the theme's image and its address, or null when the home has none. */
  background(dark?: boolean): BackgroundInUse | null;

  /** Calls `fn` after every change of `key` (KEYS) with all that changed; returns the function that stops it. */
  subscribe(key: string, fn: (changed: ReadonlySet<string>) => void): () => void;
}

/** The attributes Home Assistant uses to describe an entity, not to report on it (entityReadings). */
const DESCRIBES =
  /^(friendly_name|unit_of_measurement|device_class|state_class|icon|entity_picture|attribution|supported_features|supported_color_modes|color_mode|assumed_state|restored|editable|id|options|.*_list|.*_modes|min_.*|max_.*|.*_step|target_temp_.*)$/;
/** A Ficha nothing was kept of yet: one object, so that the same Ficha is given while nothing changes. */
const NO_UI: Record<string, unknown> = Object.freeze({});
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Home Assistant gives a state a new time each time it is written: that alone is no change. */
const sameState = (a: HaState | undefined, b: HaState | undefined) =>
  a === b || (!!a && !!b && a.state === b.state && same(a.attributes, b.attributes));
/** The ids whose value differs between two tables, those only one of them has included. */
const differing = <T>(
  a: Record<string, T>,
  b: Record<string, T>,
  eq: (x: T | undefined, y: T | undefined) => boolean,
): string[] => (a === b ? [] : [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(id => !eq(a[id], b[id])));
/** The entities a symbol shows something of. */
const entitiesUsed = (s: HomeSymbol): string[] => [
  ...s.entities,
  ...s.readings.map(r => r.entity),
  s.stateSource.entity,
  s.stateSource.sensor,
  ...s.data.map(d => (d.source as { entity?: string }).entity || ''),
];

/** Builds the model of one home. `world` undefined (or without a home) is the empty home. */
export function createModel(world?: World, options: ModelOptions = {}): HmModel {
  const product = withProduct({ panelTemplate, ...options.product });
  const random = options.random || Math.random;
  let ha: WorldHa = {
    states: world?.ha?.states || {},
    controls: world?.ha?.controls || {},
    registry: world?.ha?.registry || {},
    equipment: world?.ha?.equipment || [],
    areas: world?.ha?.areas || {},
  };
  let images: Readonly<Record<string, string>> = Object.freeze({ ...(world?.images || {}) });
  let alerts: readonly HomeAlert[] | null = world?.alerts ?? null;
  let timers: Timers | null = world?.timers ?? null;
  let assumed: Readonly<Record<string, Assumed>> = world?.assumed ?? {};
  let home: HomeDocument = world?.home ? withDefaults(world.home) : emptyHome(product);
  let sel = '';
  const uis = new Map<string, Record<string, unknown>>();
  const designs = new Map<string, MockDesign>();
  /** Each design before any edit made here: its control's own, else its type's template. */
  const starts = new Map<string, MockDesign>();
  const fichas = new Map<
    string,
    {
      sym: HomeSymbol;
      rules: AlertRule[];
      palette: string[];
      design: MockDesign;
      ui: Record<string, unknown>;
      names: string;
      state: FichaState;
    }
  >();
  const subs = new Map<string, Set<(changed: ReadonlySet<string>) => void>>();

  const notify = (keys: Iterable<string>) => {
    const changed = new Set(keys);
    const fns = new Set<(changed: ReadonlySet<string>) => void>();
    for (const k of changed) for (const f of subs.get(k) || []) fns.add(f);
    fns.forEach(f => f(changed));
  };

  /** Puts a new home in place and tells whoever listens to what changed. */
  const commit = (next: HomeDocument, extra: string[] = []) => {
    if (next === home) return void (extra.length && notify(extra));
    const keys = [KEYS.home, ...extra];
    const before = new Map(home.symbols.map(s => [s.id, s]));
    for (const s of next.symbols) if (before.get(s.id) !== s) keys.push(KEYS.symbol(s.id));
    const now = new Set(next.symbols.map(s => s.id));
    for (const id of before.keys()) if (!now.has(id)) keys.push(KEYS.symbol(id));
    if (next.alerts.rules !== home.alerts.rules)
      for (const r of [...home.alerts.rules, ...next.alerts.rules]) keys.push(KEYS.symbol(r.symbol));
    if (next.settings.palette !== home.settings.palette) for (const s of next.symbols) keys.push(KEYS.symbol(s.id));
    if (next.panels !== home.panels || next.symbols.some(s => before.get(s.id)?.panel !== s.panel))
      keys.push(KEYS.panels);
    home = next;
    notify(keys);
  };

  const symbol = (id: string) => home.symbols.find(s => s.id === id) || null;
  const replaceSymbol = (sym: HomeSymbol) => ({ ...home, symbols: home.symbols.map(s => (s.id === sym.id ? sym : s)) });
  const using = (controlId: string) => home.symbols.filter(s => s.controls.includes(controlId));
  const keyOn = (id: string, key: string, use: 'block' | 'timer'): ResolvedKey => {
    const s = home.symbols.find(x => x.id === id);
    return s ? resolveKey(s, key, control => ha.controls[control]?.buttons, use) : null;
  };
  const template = (type: string) => product.panelTemplate(type);

  const areaName = (area: string): string => (area && Object.hasOwn(ha.areas, area) && ha.areas[area].name) || '';
  const placeOf = (id: string): string => {
    const s = home.symbols.find(x => x.id === id);
    if (!s) return '';
    const space = s.space ? home.spaces.find(x => x.id === s.space) : undefined;
    if (space) return space.name;
    for (const entity of s.entities) {
      const area = ha.registry[entity]?.area_id;
      if (typeof area === 'string' && areaName(area)) return areaName(area);
    }
    return '';
  };
  const areaPlace = (area: string): string => (area && home.spaces.find(s => s.area === area)?.name) || areaName(area);
  const entityPlace = (entity: string): string => {
    const s = home.symbols.find(x => x.entities.includes(entity));
    const at = s ? placeOf(s.id) : '';
    if (at) return at;
    const area = ha.registry[entity]?.area_id;
    return typeof area === 'string' ? areaPlace(area) : '';
  };
  const controlPlace = (controlId: string): string => {
    for (const s of using(controlId)) {
      const at = placeOf(s.id);
      if (at) return at;
    }
    return '';
  };
  const entityReadings = (entity: string): string[] => {
    const s = ha.states[entity];
    if (!s) return [];
    const own = Object.entries(s.attributes || {})
      .filter(([a, v]) => (typeof v === 'number' || typeof v === 'string') && !DESCRIBES.test(a))
      .map(([a]) => a);
    return ['', ...own];
  };
  const nameOf = (id: string): string => {
    if (/^(rf|ir|hm):/.test(id)) return ha.controls[id]?.name || id.slice(3);
    const fn = ha.states[id]?.attributes?.friendly_name;
    return typeof fn === 'string' && fn ? fn : id;
  };

  const templateFor = (key: string): MockDesign => {
    const own = key.startsWith('@') ? symbol(key.slice(1)) : null;
    const first = own || using(key)[0] || null;
    return templateDesign(first ? first.type : '', product, first || undefined);
  };
  const startOf = (key: string): MockDesign => {
    const have = starts.get(key);
    if (have) return have;
    const given = key.startsWith('@') ? undefined : ha.controls[key]?.design;
    const d = given ? clone(given) : templateFor(key);
    starts.set(key, d);
    return d;
  };
  const design = (key: string): MockDesign => {
    const have = designs.get(key);
    if (have) return have;
    const d = clone(startOf(key));
    designs.set(key, d);
    return d;
  };

  /** Who is told of a new version of a design. */
  const designKeys = (key: string): string[] => [
    KEYS.control(key),
    KEYS.designs,
    ...(key.startsWith('@') ? [KEYS.symbol(key.slice(1))] : using(key).map(s => KEYS.symbol(s.id))),
  ];

  const ficha = (id: string): FichaState | null => {
    const sym = symbol(id);
    if (!sym) return null;
    const ui = uis.get(id) || NO_UI;
    const d = design(designKeyOf(sym, ui));
    const names = [...sym.entities, ...sym.controls].map(nameOf).join('\n');
    const e = fichas.get(id);
    if (
      e &&
      e.sym === sym &&
      e.rules === home.alerts.rules &&
      e.palette === home.settings.palette &&
      e.design === d &&
      e.ui === ui &&
      e.names === names
    )
      return e.state;
    const state = symbolToFicha(sym, {
      rules: home.alerts.rules,
      palette: home.settings.palette,
      design: d,
      ui,
      nameOf,
      valsFor: product.valsFor,
    });
    fichas.set(id, { sym, rules: home.alerts.rules, palette: home.settings.palette, design: d, ui, names, state });
    return state;
  };

  const sideId = (taken: string[]) => randomId('side', taken, random);

  const setFicha: HmModel['setFicha'] = (id, patch) => {
    const cur = ficha(id);
    const before = symbol(id);
    if (!cur || !before) return;
    const next: FichaState = { ...cur, ...(typeof patch === 'function' ? patch(cur) : patch), id };
    const ui = fichaToUi(next);
    const switched = next.ctl !== cur.ctl;
    let sym = fichaToSymbol(switched ? { ...next, ctl: cur.ctl } : next, sideId);
    if (same(sym, before)) sym = before;
    let rules = mergeRules(home.alerts.rules, id, fichaAlerts(next));
    if (same(rules, home.alerts.rules)) rules = home.alerts.rules;
    let palette: string[] = Array.isArray(next.mine) ? [...next.mine] : home.settings.palette;
    if (same(palette, home.settings.palette)) palette = home.settings.palette;
    const keys = [KEYS.symbol(id)];
    if (!switched) {
      const key = designKeyOf(before, { ctl: cur.ctl });
      const was = design(key);
      const d = fichaToDesign(next, was, !key.startsWith('@'));
      if (!same(d, was)) {
        designs.set(key, d);
        keys.push(...designKeys(key));
      }
    }
    uis.set(id, ui);
    let nextHome = home;
    if (sym !== before) nextHome = { ...nextHome, symbols: nextHome.symbols.map(s => (s.id === id ? sym : s)) };
    if (rules !== home.alerts.rules) nextHome = { ...nextHome, alerts: { ...nextHome.alerts, rules } };
    if (palette !== home.settings.palette) nextHome = { ...nextHome, settings: { ...nextHome.settings, palette } };
    commit(nextHome, keys);
  };

  const readTable = (id: string): Record<string, ReadInfo> => {
    const st = ficha(id);
    const sym = symbol(id);
    if (!st || !sym) return {};
    const out: Record<string, ReadInfo> = {};
    const keys = fichaReadingKeys(st);
    for (const r of st.readingRefs as { id: string; entity: string; attribute: string }[]) {
      const p = productReading(product, sym.type, r.id);
      const s = ha.states[r.entity];
      const raw = s ? (r.attribute ? s.attributes[r.attribute] : s.state) : null;
      const num =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))
            ? Number(raw)
            : null;
      const unit =
        s && typeof s.attributes.unit_of_measurement === 'string' ? s.attributes.unit_of_measurement : undefined;
      const where = nameOf(r.entity) + (r.attribute ? ` › ${r.attribute}` : '');
      out[keys.key(r.id)] = {
        ...(p || {
          n: [r.id, r.id],
          kind: num === null && raw !== null ? 'enum' : 'num',
          min: 0,
          max: 100,
          icon: 'gauge',
        }),
        // the unit is the one the value comes in, whatever the product calls that reading's
        ...(unit && !(p && r.attribute) ? { u: unit } : {}),
        entity: r.entity,
        attribute: r.attribute,
        src: [where, where],
        v: num ?? raw ?? null,
      };
    }
    return out;
  };

  const editSymbol = (id: string, fn: (s: HomeSymbol) => HomeSymbol) => {
    const s = symbol(id);
    if (!s) return;
    const n = fn(s);
    if (n !== s && !same(n, s)) commit(replaceSymbol({ ...n, id }));
  };

  /** The images the world has, and those the home on show still names: it can be older than the server's. */
  const withShown = (next: Readonly<Record<string, string>>): Record<string, string> => {
    const out = { ...next };
    for (const bg of home.plan.backgrounds)
      for (const ref of [bg.light, bg.dark])
        if (ref && !(ref.sha256 in out) && ref.sha256 in images) out[ref.sha256] = images[ref.sha256];
    return out;
  };

  const replaceWorld = (next: World) => {
    const was = ha;
    const now: WorldHa = { ...was };
    for (const [part, value] of Object.entries(next.ha || {})) if (value) Object.assign(now, { [part]: value });
    const states = differing(was.states, now.states, sameState);
    const registry = differing(was.registry, now.registry, same);
    const controls = differing(was.controls, now.controls, same);
    const areas = !same(was.areas, now.areas);
    const places = areas || registry.length ? home.symbols.map(s => placeOf(s.id)) : null;
    const entities = new Set([...states, ...registry]);
    const keys = [...[...entities].map(KEYS.entity), ...controls.map(KEYS.control)];
    if (states.length) keys.push(KEYS.states);
    if (registry.length) keys.push(KEYS.registry);
    if (controls.length) keys.push(KEYS.controls);
    if (areas) keys.push(KEYS.areas);
    if (!same(was.equipment, now.equipment)) keys.push(KEYS.equipment);
    // a design nobody edited here is its control's: it follows; an edited one stays until it is saved or discarded
    for (const id of controls) {
      if (same(was.controls[id]?.design, now.controls[id]?.design)) continue;
      const mine = designs.get(id);
      if (mine && sameDesign(mine, startOf(id))) {
        designs.delete(id);
        keys.push(KEYS.designs, KEYS.replaced(id));
      }
      starts.delete(id);
    }
    ha = now;
    home.symbols.forEach((s, i) => {
      if (
        entitiesUsed(s).some(e => entities.has(e)) ||
        s.controls.some(c => controls.includes(c)) ||
        (places && places[i] !== placeOf(s.id))
      )
        keys.push(KEYS.symbol(s.id));
    });
    if (next.images) {
      const shown = withShown(next.images);
      if (differing(images, shown, Object.is).length) {
        images = Object.freeze(shown);
        keys.push(KEYS.images);
      }
    }
    if (next.alerts !== undefined && !same(alerts, next.alerts)) {
      alerts = next.alerts;
      keys.push(KEYS.alerts);
    }
    if (next.timers !== undefined && !same(timers, next.timers)) {
      timers = next.timers;
      keys.push(KEYS.timers);
    }
    if (next.assumed !== undefined) {
      const now = next.assumed ?? {};
      const ids = differing(assumed, now, same);
      if (ids.length) keys.push(KEYS.assumed, ...ids.filter(symbol).map(KEYS.symbol));
      assumed = now;
    }
    notify(keys);
  };

  const model: HmModel = {
    product,
    home: () => home,
    replaceHome: (next, edit = false) => {
      if (!edit) {
        uis.clear();
        fichas.clear();
      }
      const gone = sel !== '' && !next.symbols.some(s => s.id === sel);
      if (gone) sel = '';
      const keys = gone ? [KEYS.select] : [];
      if (edit) commit(next, keys);
      else commit(withDefaults(next), [...keys, KEYS.panels, KEYS.replaced('home')]);
    },
    replaceWorld,
    ha: () => ha,
    alerts: () => alerts,
    timers: () => timers,

    symbols: () => home.symbols,
    symbol,
    symbolsOfType: type => home.symbols.filter(s => s.type === type),
    firstOfType: type => home.symbols.find(s => s.type === type) || null,
    updateSymbol: (id, patch) => editSymbol(id, s => (typeof patch === 'function' ? patch(s) : { ...s, ...patch })),
    moveSymbol: (id, at, grid = 'none') => editSymbol(id, s => ({ ...s, position: placeShare(at, grid) })),
    addSymbol: (type, init) => {
      const sym = newSymbol(
        type,
        init,
        product,
        home.symbols.map(s => s.id),
      );
      commit({ ...home, symbols: [...home.symbols, sym] });
      return sym.id;
    },
    newSymbolId: (entity, name) =>
      symbolIdFor(
        entity,
        name,
        home.symbols.map(s => s.id),
      ),
    layerOf: id => (symbol(id)?.infra ? 'infra' : 'devices'),

    controlsOf: id => [...(symbol(id)?.controls || [])],
    entitiesOf: id => [...(symbol(id)?.entities || [])],
    symbolsUsingControl: using,
    linkControl: (id, controlId) =>
      editSymbol(id, s =>
        s.controls.includes(controlId) ? s : { ...s, standalone: false, controls: [...s.controls, controlId] },
      ),
    unlinkControl: (id, controlId) =>
      editSymbol(id, s => {
        if (!s.controls.includes(controlId)) return s;
        const off = (g: HomeSymbol['gestures']['tap']) =>
          g.do === '@piece' && g.control === controlId ? { ...g, do: '' as const, control: '', piece: '' } : g;
        return {
          ...s,
          controls: s.controls.filter(c => c !== controlId),
          pieces: s.pieces.filter(p => p.control !== controlId),
          gestures: { tap: off(s.gestures.tap), hold: off(s.gestures.hold) },
        };
      }),
    linkEntity: (id, entity) =>
      editSymbol(id, s =>
        s.entities.includes(entity) ? s : { ...s, standalone: false, entities: [...s.entities, entity] },
      ),
    unlinkEntity: (id, entity) => {
      const s = symbol(id);
      if (!s || !s.entities.includes(entity)) return;
      const gone = new Set(s.readings.filter(r => r.entity === entity).map(r => r.id));
      const uses = (src: { reading?: string; entity?: string }) =>
        (src.reading !== undefined && gone.has(src.reading)) || src.entity === entity;
      const entities = s.entities.filter(e => e !== entity);
      const next: HomeSymbol = {
        ...s,
        entities,
        readings: s.readings.filter(r => !gone.has(r.id)),
        data: s.data.filter(d => !uses(d.source as { reading?: string; entity?: string })),
        stateSource:
          s.stateSource.entity === entity
            ? { ...s.stateSource, entity: entities[0] || '', attribute: '' }
            : s.stateSource,
      };
      const rules = home.alerts.rules.filter(r => !(r.symbol === id && gone.has(r.source.reading)));
      commit({ ...replaceSymbol(next), alerts: { ...home.alerts, rules } });
    },
    nameOf,
    areaName,
    placeOf,
    entityPlace,
    controlPlace,
    entityReadings,

    selected: () => sel,
    select: id => {
      if (id === sel || (id && !symbol(id))) return;
      sel = id;
      notify([KEYS.select]);
    },
    selectType: type => {
      const s = home.symbols.find(x => x.type === type);
      model.select(s ? s.id : '');
      return s ? s.id : '';
    },

    ficha,
    setFicha,
    resetFicha: id => {
      uis.delete(id);
      fichas.delete(id);
      notify([KEYS.symbol(id)]);
    },
    readTable,

    designKey: id => {
      const s = symbol(id);
      return s ? designKeyOf(s, uis.get(id) || {}) : '';
    },
    design,
    setDesign: (key, patch) => {
      const was = design(key);
      const d = { ...was, ...(typeof patch === 'function' ? patch(was) : patch) };
      if (same(d, was)) return;
      designs.set(key, d);
      notify(designKeys(key));
    },
    savedDesign: startOf,
    startingDesign: templateFor,
    editedDesigns: () => [...designs.keys()].filter(key => !sameDesign(designs.get(key)!, startOf(key))),
    replaceDesign: (key, next, edit = false) => {
      startOf(key);
      designs.set(key, next);
      notify([...designKeys(key), ...(edit ? [] : [KEYS.replaced(key)])]);
    },
    copyDesign: (from, to) => {
      startOf(to);
      designs.set(to, clone(design(from)));
      notify(designKeys(to));
    },

    recorded: (id, field) => {
      const s = symbol(id);
      return s ? recorded(s, ha.states, field) : null;
    },
    recordedValue: (entity, attribute) =>
      Object.hasOwn(ha.states, entity)
        ? { ...recordedValue(entity, attribute, ha.states), power: !attribute && isPower(ha.states[entity]) }
        : null,
    liveValues: id => {
      const s = symbol(id) ?? (Object.hasOwn(ha.states, id) ? entityDevice(id) : null);
      return s ? liveValues(s, ha.states, assumed[id]) : null;
    },

    panelOf: id => {
      const s = symbol(id);
      return s ? panelView(home, panelRefOf(s), template) : null;
    },
    panel: ref => panelView(home, ref, template),
    setPanelBlocks: (ref, blocks) => {
      const view = panelView(home, ref, template);
      if (!view) return;
      commit(setPanelBlocks(home, ref, typeof blocks === 'function' ? blocks(view.blocks) : blocks));
    },
    symbolsWithPanel: ref => symbolsWithPanel(home, ref),
    symbolsFreeFor: ref => symbolsFreeFor(home, ref),
    giveOwnPanel: id => {
      const r = giveOwnPanel(home, id, template, random);
      commit(r.home);
      return r.id;
    },
    useOn: (id, ref) => {
      const next = useOn(home, id, ref);
      if (!next) return false;
      commit(next);
      return true;
    },
    resetPanel: ref => commit(resetPanel(home, ref, template)),
    newBlockId: (type, from = 'catalogue', ref) =>
      blockIdFor(
        type,
        from === 'template' ? (ref ? panelView(home, ref, template)?.blocks.map(b => b.id) || [] : []) : blockIds(home),
        from,
        random,
      ),
    newId: (prefix, taken = []) => randomId(prefix, taken, random),

    resolveKey: (id, key, use = 'block') => keyOn(id, key, use),
    symbolKeys: id => {
      const s = home.symbols.find(x => x.id === id);
      return s ? Object.keys(TYPE_KEYS[s.type] || {}).filter(k => keyOn(id, k, 'block')) : [];
    },
    fullKeys: type => [...(FULL_KEYS[type] || [])],

    equipment: () => ha.equipment,
    emitters: () => emitters(ha.equipment),
    microphones: () => microphones(ha.equipment),
    equipmentById: (id, kind = 'emitter') => equipmentById(ha.equipment, id, kind),
    equipmentSpace: e => equipmentSpace(home, e)?.name || areaName(e.area),

    planSize: () => home.plan.size,
    images: () => images,
    background: (dark = false) => backgroundInUse(home, images, dark),
    symbolAt: (id, view) => {
      const s = symbol(id);
      return s ? toView(s.position, view) : null;
    },

    subscribe: (key, fn) => {
      if (!subs.has(key)) subs.set(key, new Set());
      subs.get(key)!.add(fn);
      return () => void subs.get(key)?.delete(fn);
    },
  };
  return model;
}
