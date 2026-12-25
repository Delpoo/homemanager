/**
 * The home document of the new program (stage 2): its types, its limits and `validateHome`.
 *
 * docs/app-schema.md explains every field and where it comes from in the mockup.
 * custom_components/homemanager/app_validation.py repeats the same checks for `app/home/save`; both
 * run over tests/fixtures/app-schema/ and must return the same problems (path and code).
 *
 * This file is plain data and pure functions: it imports nothing, so neither the fork
 * (src/hm-ui/parts/) nor the browser is needed to use it.
 */

export const SCHEMA_VERSION = 1;

/** Every limit the validator checks. tests/fixtures/app-schema/limits.json holds the same numbers. */
export const LIMITS = {
  homeBytes: 3 * 1024 * 1024,
  images: 48,
  imagePixels: 16384,
  /** Width × height of one image at most, as images.py checks a PNG or a JPEG. */
  imageArea: 40000000,
  planSizeMin: 100,
  planSizeMax: 20000,
  backgrounds: 24,
  fitScaleMin: 50,
  fitScaleMax: 200,
  spaces: 100,
  zoneRings: 8,
  zoneRingPointsMin: 3,
  zoneRingPoints: 64,
  symbols: 200,
  symbolEntities: 32,
  symbolHaDevices: 8,
  symbolControls: 8,
  symbolReadings: 32,
  symbolScaleMin: 50,
  symbolScaleMax: 250,
  dataItems: 12,
  dataRanges: 8,
  dataStates: 32,
  dataLabel: 16,
  sidePieces: 4,
  pieceOffset: 2000,
  pieceWidthMin: 24,
  pieceWidthMax: 260,
  pieceHeightMin: 24,
  pieceHeightMax: 240,
  pieceOpacityMin: 30,
  zoomAtMin: 110,
  zoomAtMax: 300,
  chooseOptionsMin: 2,
  chooseOptionsMax: 4,
  thresholdMax: 100000,
  ownPanels: 60,
  blocks: 30,
  blockItems: 12,
  /** A tiles block holds more: Now's climate shows one tile per space. */
  tileItems: 48,
  blockKeys: 24,
  alertsMax: 10,
  rules: 300,
  phones: 10,
  minutesMax: 1440,
  automationsInNow: 100,
  timerShortcuts: 12,
  actionData: 2,
  actionText: 40,
  service: 64,
  palette: 24,
  zoomMin: 0.6,
  zoomMax: 3,
  name: 80,
  shortName: 60,
  itemName: 40,
  path: 512,
  url: 2048,
  entity: 255,
  stateKey: 64,
  ruleText: 64,
  /** No number of the home is larger than this either way (the same in JavaScript and Python). */
  numberMax: 1000000000,
} as const;

// —— Vocabularies ————————————————————————————————————————————————————————————————

/** The symbol types of PLAN §4.5 (see SYMBOL_TYPES below). */
export const SYMBOL_TYPE_IDS = [
  'ac',
  'tv',
  'light',
  'fan',
  'robot',
  'cover',
  'purifier',
  'plant',
  'energy',
  'fridge',
  'door',
  'climate',
  'custom',
] as const;
export type SymbolTypeId = (typeof SYMBOL_TYPE_IDS)[number];

export const STYLE_IDS = ['normal', 'digital', 'retro', 'color', 'glass'] as const; // maqueta.html:3720
export const POS9 = ['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se'] as const; // maqueta.html:3671
export const POS8 = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'] as const;
export const MOBILITY = ['fixed', 'editable', 'portable'] as const;
export const READING_TYPES = ['reported', 'measured', 'sendOnly'] as const;
export const MODULES = ['device', 'indicators', 'rules', 'gestures', 'anim', 'controls'] as const;
export const SHAPES = ['', 'circle', 'pill', 'dot', 'icon'] as const;
export const SHOW_TYPES = ['text', 'badge', 'ring', 'fill', 'border', 'led', 'iconColor'] as const;
/** Each of these may appear once per symbol (SINGLE20, maqueta.html:9625). */
export const SINGLE_SHOW = ['ring', 'border', 'fill', 'iconColor'] as const;
export const COLOR_MODES = ['fixed', 'state', 'ranges'] as const;
export const SIZES3 = ['s', 'm', 'l'] as const;
export const FILL_FROM = ['b', 't', 'l'] as const;
export const ANIM_ON = ['none', 'flash', 'ripple', 'soft', 'pop'] as const;
export const ANIM_WHILE = ['none', 'glow', 'breathe', 'spin', 'waves', 'blink'] as const;
export const ANIM_CHANGE = ['pulse', 'none'] as const;
export const ANIM_SPEED = ['s', 'n', 'f'] as const;
export const ALERT_ANIM = ['halo', 'shake', 'blink', 'none'] as const;
export const ALERT_MARK = ['none', 'number', 'icon'] as const;
export const SEVERITIES = ['info', 'warn', 'crit'] as const;
export const GESTURE_DO = ['', '@screen', '@more-info', '@navigate', '@url', '@choose', '@none', '@piece'] as const;
export const CHOICE_DO = ['', '@screen', '@more-info', '@navigate', '@url'] as const;
export const FALLBACKS = ['', 'more-info', 'screen', 'panel'] as const;
export const PIECE_SIZES = ['s', 'm', 'l', 'xl'] as const;
export const PIECE_SHOW = ['iconValue', 'value', 'icon', 'name'] as const;
export const PIECE_VIS = ['always', 'zoom', 'select'] as const;
export const CORNERS = ['', 'square', 'round', 'pill'] as const;
export const RELIEF = ['raised', 'flat', 'outline'] as const;
export const ORIENT = ['h', 'v'] as const;
export const ROTATIONS = [0, 90, 180, 270] as const;
export const IMAGE_FORMATS = ['svg', 'png', 'jpg'] as const;
export const BLOCK_TYPES = [
  'hero',
  'tiles',
  'chart',
  'energy',
  'controls',
  'switches',
  'alerts',
  'on',
  'shortcuts',
  'autos',
  'timers',
  'readings',
  'log',
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];
export const BLOCK_SIZES = ['full', 'half'] as const;
export const SCENES = ['window', 'fan', 'light', 'ac', 'purifier', 'plant', 'tv', 'robot'] as const;
export const WINDOWS = ['roller', 'venetian', 'vertical', 'curtains', 'curtain'] as const; // maqueta.html:10530
export const WINDOW_SIDES = ['l', 'r'] as const;
export const LANDS = ['garden', 'sky', 'city'] as const;
export const SKIES = ['auto', 'day', 'sunset', 'night'] as const; // SKY23, maqueta.html:10503
export const PERIODS = ['24h', '7d', '30d'] as const;
export const CHART_STYLES = ['line', 'bars'] as const;
export const CONTROL_MODES = ['full', 'keys', 'one'] as const;
export const ALERT_SCOPES = ['all', 'warn', 'crit'] as const;
/** What a shortcut does: a scene, an automation, open a symbol, or a device action (DEVICE_DO). */
export const SHORTCUT_DO = ['scene', 'automation', 'open', 'key', 'service'] as const;
/** A device action: a key of a symbol (resolveKey), or a HA service on an entity, as timers.py takes it. */
export const DEVICE_DO = ['key', 'service'] as const;
/** The values a service action may carry, the same ones timers.py accepts (`_DATA_KEYS`). */
export const ACTION_DATA_KEYS = [
  'brightness_pct',
  'percentage',
  'position',
  'volume_level',
  'temperature',
  'hvac_mode',
] as const;
export const RULE_OPS = ['>', '<', '=', '!='] as const;
/**
 * Link schemes that never open from a gesture: the help of Gestos says only https and app links open
 * (maqueta.html:6096). These are the browser's own schemes and its extensions', plain http, the ones that run
 * code or read files, and Windows' launchers that attacks have used (`ms-msdt`, `search-ms`…); any other
 * scheme is an app's (`intent:`, `tel:`, `spotify:`…).
 */
export const WEB_SCHEMES = [
  'http',
  'javascript',
  'data',
  'vbscript',
  'file',
  'blob',
  'about',
  'filesystem',
  'ftp',
  'ws',
  'wss',
  'view-source',
  'chrome',
  'chrome-extension',
  'edge',
  'opera',
  'brave',
  'vivaldi',
  'moz-extension',
  'devtools',
  'chrome-untrusted',
  'chrome-search',
  'edge-extension',
  'resource',
  'jar',
  'safari-extension',
  'safari-web-extension',
  'ms-msdt',
  'search-ms',
  'search',
  'ms-officecmd',
  'ms-appinstaller',
  'ms-its',
] as const;

/**
 * Every list of allowed values, by the name app_validation.py gives it too.
 * tests/fixtures/app-schema/limits.json holds a copy that both test suites compare against.
 */
export const VOCABULARIES = {
  SYMBOL_TYPE_IDS,
  STYLE_IDS,
  POS9,
  POS8,
  MOBILITY,
  READING_TYPES,
  MODULES,
  SHAPES,
  SHOW_TYPES,
  SINGLE_SHOW,
  COLOR_MODES,
  SIZES3,
  FILL_FROM,
  ANIM_ON,
  ANIM_WHILE,
  ANIM_CHANGE,
  ANIM_SPEED,
  ALERT_ANIM,
  ALERT_MARK,
  SEVERITIES,
  GESTURE_DO,
  CHOICE_DO,
  FALLBACKS,
  PIECE_SIZES,
  PIECE_SHOW,
  PIECE_VIS,
  CORNERS,
  RELIEF,
  ORIENT,
  ROTATIONS,
  IMAGE_FORMATS,
  BLOCK_TYPES,
  BLOCK_SIZES,
  SCENES,
  WINDOWS,
  WINDOW_SIDES,
  LANDS,
  SKIES,
  PERIODS,
  CHART_STYLES,
  CONTROL_MODES,
  ALERT_SCOPES,
  SHORTCUT_DO,
  DEVICE_DO,
  ACTION_DATA_KEYS,
  RULE_OPS,
  WEB_SCHEMES,
} as const;

// —— The symbol type table (PLAN §4.5) ——————————————————————————————————————————————

export interface SymbolTypeInfo {
  /** Which Ficha it opens: the mockup's full sheet, the fan's one, or the new «A medida» sheet. */
  sheet: 'full' | 'fan' | 'custom';
  /** Panel template; `stage4` ones use the generic template until stage 4. */
  panel: string;
  stage4: boolean;
  /** Whether a control can be linked from the start (custom: only when the user links one). */
  controls: 'yes' | 'no' | 'linked';
  /** Icon of the type, from the mockup's ICONS. */
  icon: string;
}

export const SYMBOL_TYPES: Record<SymbolTypeId, SymbolTypeInfo> = {
  ac: { sheet: 'full', panel: 'ac', stage4: false, controls: 'yes', icon: 'ac' },
  tv: { sheet: 'full', panel: 'tv', stage4: true, controls: 'yes', icon: 'tv' },
  light: { sheet: 'full', panel: 'light', stage4: false, controls: 'yes', icon: 'bulb' },
  fan: { sheet: 'full', panel: 'fan', stage4: false, controls: 'yes', icon: 'fan' },
  robot: { sheet: 'full', panel: 'robot', stage4: true, controls: 'yes', icon: 'robot' },
  cover: { sheet: 'full', panel: 'cover', stage4: false, controls: 'yes', icon: 'curtain' },
  purifier: { sheet: 'fan', panel: 'purifier', stage4: false, controls: 'yes', icon: 'wind' },
  plant: { sheet: 'custom', panel: 'plant', stage4: false, controls: 'no', icon: 'leaf' },
  energy: { sheet: 'custom', panel: 'energy', stage4: true, controls: 'no', icon: 'meter' },
  fridge: { sheet: 'custom', panel: 'fridge', stage4: true, controls: 'no', icon: 'fridge' },
  door: { sheet: 'custom', panel: 'door', stage4: true, controls: 'no', icon: 'door' },
  climate: { sheet: 'custom', panel: 'climate', stage4: true, controls: 'no', icon: 'thermo' },
  custom: { sheet: 'custom', panel: 'generic', stage4: true, controls: 'linked', icon: 'tune' },
};

/**
 * What «Agregar aparato» knows of one entity of the HA device being added: its id, its device class and, for a
 * `fan`, its `preset_modes` attribute (a purifier is a `fan` whose modes are a purifier's).
 */
export interface EntityHint {
  entity_id: string;
  device_class?: string | null;
  preset_modes?: readonly string[] | null;
}

/**
 * Preset modes only an air purifier has (case ignored): Xiaomi's «Favorite», Philips' «Allergen», «Bacteria»,
 * «Pollution», «Pollen», Levoit's «Pet». A fan's own modes (`normal`, `nature`, `sleep`, `auto`…) say nothing.
 */
export const PURIFIER_PRESETS = ['favorite', 'allergen', 'bacteria', 'pollution', 'pollen', 'pet'] as const;

/** Domains that turn on and off but have no type of their own: they give «A medida». */
export const ON_OFF_DOMAINS = ['switch', 'input_boolean', 'humidifier', 'water_heater', 'siren', 'valve'] as const;

/**
 * The type «Agregar aparato» proposes for a HA device (PLAN §4.5). The first entity that matches,
 * in this order, decides: what is controlled first, then what is only read. The user can change it.
 */
export function proposeSymbolType(entities: readonly EntityHint[]): SymbolTypeId {
  const dom = (e: EntityHint) => e.entity_id.split('.')[0];
  const cls = (e: EntityHint) => e.device_class || '';
  const any = (f: (e: EntityHint) => boolean) => entities.some(f);
  const purifierModes = (e: EntityHint) =>
    Array.isArray(e.preset_modes) &&
    e.preset_modes.some(
      mode => typeof mode === 'string' && (PURIFIER_PRESETS as readonly string[]).includes(mode.trim().toLowerCase()),
    );
  const purifierSign = any(
    e =>
      dom(e) === 'air_quality' || (dom(e) === 'sensor' && cls(e) === 'pm25') || (dom(e) === 'fan' && purifierModes(e)),
  );
  const controlled: [(e: EntityHint) => boolean, SymbolTypeId][] = [
    [e => dom(e) === 'climate', 'ac'],
    [e => dom(e) === 'vacuum', 'robot'],
    [e => (dom(e) === 'media_player' && cls(e) === 'tv') || dom(e) === 'remote', 'tv'],
    [e => dom(e) === 'cover', 'cover'],
    [e => dom(e) === 'fan', purifierSign ? 'purifier' : 'fan'],
    [e => dom(e) === 'light', 'light'],
    [e => dom(e) === 'media_player' || (ON_OFF_DOMAINS as readonly string[]).includes(dom(e)), 'custom'],
  ];
  for (const [match, type] of controlled) if (any(match)) return type;
  const readOnly: [(e: EntityHint) => boolean, SymbolTypeId][] = [
    [e => dom(e) === 'plant' || (dom(e) === 'sensor' && cls(e) === 'moisture'), 'plant'],
    [e => dom(e) === 'binary_sensor' && ['door', 'window', 'opening'].includes(cls(e)), 'door'],
    [e => dom(e) === 'sensor' && ['temperature', 'humidity'].includes(cls(e)), 'climate'],
    [e => dom(e) === 'sensor' && ['power', 'energy'].includes(cls(e)), 'energy'],
  ];
  for (const [match, type] of readOnly) if (any(match)) return type;
  return 'custom';
}

// —— Types of the document ———————————————————————————————————————————————————————

export type Pt = [number, number];
export type Ring = Pt[];
export type Geom = Ring[];

/**
 * The size an SVG is stored with (the `w`, `h` of its ImageRef): its `viewBox`, scaled down (never up) to fit
 * LIMITS.imagePixels on each side and LIMITS.imageArea in all, keeping its proportions, rounded down, at least
 * 1. `null` for a `viewBox` that is not two positive numbers: the interface refuses that SVG.
 */
export function svgSize(width: number, height: number): { w: number; h: number } | null {
  if (!(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)) return null;
  const k = Math.min(1, LIMITS.imagePixels / Math.max(width, height), Math.sqrt(LIMITS.imageArea / (width * height)));
  return { w: Math.max(1, Math.floor(width * k)), h: Math.max(1, Math.floor(height * k)) };
}

export interface ImageRef {
  scope: string;
  sha256: string;
  format: (typeof IMAGE_FORMATS)[number];
  w: number;
  h: number;
}

export interface Background {
  id: string;
  name: string;
  light: ImageRef | null;
  dark: ImageRef | null;
  fit: { scale: number; x: number; y: number; rotate: (typeof ROTATIONS)[number] };
  color: string;
}

export interface Plan {
  size: { w: number; h: number };
  backgrounds: Background[];
  active: string;
}

export interface Space {
  id: string;
  name: string;
  icon: string;
  zone: Geom | null;
  area: string;
}

/** An entity of the home and one of its attributes ('' = its main state). */
export interface ReadingRef {
  entity: string;
  attribute: string;
}

/** One of the readings of the symbol in question, by its id (SymbolReading.id). */
export interface SymbolReadingRef {
  reading: string;
}

/**
 * Where a value comes from: a reading of the symbol, or any entity of the home. A type's panel serves every
 * symbol of its type, so it only names readings; Now has no symbol of its own, so it only names entities.
 */
export type SourceRef = ReadingRef | SymbolReadingRef;

/**
 * A reading the symbol offers. Its id says what it measures, so a panel of the type finds the same kind of
 * reading on every symbol: the entity's HA device class (`temperature`, `pm25`…); else, for an entity that is
 * not the main one, its translation key (`child_lock`) or else its object id without the device's prefix
 * (`switch.den_purifier_uv` → `uv`); `state` for the main entity with no class; an attribute's name in lowercase
 * snake (`batteryLevel` → `battery_level`); a second one of a kind ends in `_2` (docs/app-schema.md).
 */
export interface SymbolReading {
  id: string;
  entity: string;
  attribute: string;
}

export interface StateSource {
  entity: string;
  attribute: string;
  readingType: (typeof READING_TYPES)[number];
  sensor: string;
  threshold: number;
}

export interface SymbolLook {
  scale: number;
  roomScale: number;
  opacity: number;
  shape: (typeof SHAPES)[number];
  color: string;
  style: '' | (typeof STYLE_IDS)[number];
}

export interface DataItem {
  id: string;
  show: (typeof SHOW_TYPES)[number];
  source: SourceRef;
  visible: boolean;
  pos: (typeof POS9)[number];
  icon: string;
  label: string;
  decimals: null | 0 | 1 | 2;
  unit: boolean;
  size: (typeof SIZES3)[number];
  colorMode: (typeof COLOR_MODES)[number];
  color: string;
  empty: string;
  min: number;
  max: number;
  width: (typeof SIZES3)[number];
  ranges: { from: number; to: number; color: string }[];
  states: Record<string, string>;
  from: (typeof FILL_FROM)[number];
  invert: boolean;
}

export interface SymbolAnim {
  on: (typeof ANIM_ON)[number];
  while: (typeof ANIM_WHILE)[number];
  change: (typeof ANIM_CHANGE)[number];
  speed: (typeof ANIM_SPEED)[number];
  color: string;
}

export interface AlertLook {
  anim: (typeof ALERT_ANIM)[number];
  border: boolean;
  mark: (typeof ALERT_MARK)[number];
  pos: (typeof POS9)[number];
  colors: { info: string; warn: string; crit: string };
}

export interface ChooseOption {
  label: string;
  do: (typeof CHOICE_DO)[number];
  path: string;
  url: string;
}

export interface Gesture {
  do: (typeof GESTURE_DO)[number];
  path: string;
  url: string;
  mobile: string;
  fallback: (typeof FALLBACKS)[number];
  /** A control of the symbol (`rf:…`, `ir:…`, `hm:…`) and one of its pieces, for `@piece`. */
  control: string;
  piece: string;
  options: ChooseOption[];
}

export interface SidePiece {
  id: string;
  /** A control of the symbol: `rf:…`, `ir:…` or `hm:…`, as controls.py names them. */
  control: string;
  piece: string;
  at: '' | (typeof POS8)[number];
  dx: number;
  dy: number;
  form: string;
  o: (typeof ORIENT)[number];
  size: (typeof PIECE_SIZES)[number];
  fine: boolean;
  w: number;
  h: number;
  show: (typeof PIECE_SHOW)[number];
  vis: (typeof PIECE_VIS)[number];
  zoomAt: number;
  corners: (typeof CORNERS)[number];
  relief: (typeof RELIEF)[number];
  bg: string;
  fg: string;
  opacity: number;
  grow: boolean;
  locked: boolean;
  style: '' | (typeof STYLE_IDS)[number];
}

export interface HomeSymbol {
  id: string;
  type: SymbolTypeId;
  name: string;
  icon: string;
  space: string;
  position: { x: number; y: number };
  mobility: (typeof MOBILITY)[number];
  infra: boolean;
  panel: string;
  entities: string[];
  haDevices: string[];
  /** The symbol's controls, by the program's one list of controls: `rf:…`, `ir:…` or `hm:…` (controls.py). */
  controls: string[];
  standalone: boolean;
  readings: SymbolReading[];
  stateSource: StateSource;
  modules: (typeof MODULES)[number][];
  look: SymbolLook;
  data: DataItem[];
  anim: SymbolAnim;
  alertLook: AlertLook;
  gestures: { tap: Gesture; hold: Gesture };
  pieces: SidePiece[];
}

/**
 * A device action. `key`: a key of a symbol, `symbol: ''` being the panel's own (resolveKey finds the button
 * or the service). `service`: a HA service of the entity's own domain with up to two values, as timers.py
 * takes it; a learned button is its `button.*` entity with `press`.
 */
export type DeviceAction =
  | { do: 'key'; symbol: string; key: string }
  | {
      do: 'service';
      entity: string;
      service: string;
      data: Partial<Record<(typeof ACTION_DATA_KEYS)[number], number | string>>;
    };

/** What a shortcut does (ACTS20, maqueta.html:8763). */
export type ShortcutAction =
  | DeviceAction
  | { do: 'scene'; entity: string }
  | { do: 'automation'; entity: string }
  | { do: 'open'; symbol: string };

/** «In `minutes`, do `action`» (QUICK22, maqueta.html:9060). */
export interface TimerShortcut {
  minutes: number;
  action: DeviceAction;
}

interface BlockBase {
  id: string;
  title: string;
  size: (typeof BLOCK_SIZES)[number];
  show: boolean;
}
export type Block = BlockBase &
  (
    | {
        type: 'hero';
        scene: (typeof SCENES)[number];
        /** What the scene shows; null = the panel's symbol (never in Now). */
        source: SourceRef | null;
        /** One more value under the scene, or null. */
        read: SourceRef | null;
        /** The window scene's look (winOf24, maqueta.html:10534); FIELD_DEFAULTS fills them when missing. */
        win: (typeof WINDOWS)[number];
        winSide: (typeof WINDOW_SIDES)[number];
        land: (typeof LANDS)[number];
        time: (typeof SKIES)[number];
        fabric: string;
      }
    | { type: 'tiles'; items: { name: string; source: SourceRef; sub: SourceRef | null }[] }
    | {
        type: 'chart';
        source: SourceRef;
        period: (typeof PERIODS)[number];
        style: (typeof CHART_STYLES)[number];
        color: string;
      }
    | { type: 'energy'; source: SourceRef }
    /**
     * A symbol's keys (TYPE_KEYS of its type) or a named control's buttons (their ids). `full`: the whole
     * control (FULL_KEYS on a symbol with none) plus `keys` as extra buttons; `keys`: those, `null` = the first
     * three; `one`: one big button. `names` and `icons` by key, `''` = the default name.
     */
    | {
        type: 'controls';
        symbol: string;
        control: string;
        mode: (typeof CONTROL_MODES)[number];
        keys: string[] | null;
        names: Record<string, string>;
        icons: Record<string, string>;
        icon: string;
      }
    | { type: 'switches'; items: { name: string; source: SourceRef; icon: string }[] }
    | { type: 'alerts'; scope: (typeof ALERT_SCOPES)[number]; space: string; max: number }
    | { type: 'on'; space: string; allOff: boolean }
    | { type: 'shortcuts'; items: { name: string; icon: string; action: ShortcutAction }[] }
    | { type: 'autos'; switches: boolean }
    | { type: 'timers'; shortcuts: TimerShortcut[]; other: boolean }
    /** Every reading of a symbol in a folding list; `symbol: ''` = the panel's own (never in Now). */
    | { type: 'readings'; symbol: string; open: boolean }
    /** What happened to a symbol lately; `symbol: ''` = the panel's own (never in Now). */
    | { type: 'log'; symbol: string }
  );

export interface Panels {
  now: { followSpace: boolean; blocks: Block[] };
  types: Partial<Record<SymbolTypeId, { blocks: Block[] }>>;
  /** `name: ''` = the symbol's name (the header shows it, «Que tenga su propio panel», maqueta.html:8959). */
  own: { id: string; name: string; type: SymbolTypeId; blocks: Block[] }[];
}

export interface AlertRule {
  id: string;
  symbol: string;
  name: string;
  /** One of the readings of its symbol (the Ficha's Alerts offer only those, maqueta.html:6083). */
  source: SymbolReadingRef;
  op: (typeof RULE_OPS)[number];
  value: number | string;
  minutes: number;
  severity: (typeof SEVERITIES)[number];
  notify: boolean;
  on: boolean;
}

export interface Alerts {
  general: { offline: { on: boolean; minutes: number }; battery: { on: boolean; below: number } };
  phones: string[];
  rules: AlertRule[];
}

export interface HomeSettings {
  initialView: { space: string; zoom: number } | null;
  size: { grow: boolean; whole: number; space: number; min: number; max: number };
  palette: string[];
}

export interface HomeDocument {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  plan: Plan;
  spaces: Space[];
  symbols: HomeSymbol[];
  panels: Panels;
  alerts: Alerts;
  automationsInNow: string[];
  settings: HomeSettings;
}

// —— Kept in this browser only (localStorage), never in the home ——————————————————————

/** Settings › Appearance: «Sólo en este navegador» (ajustes template, lines 38 and 73-74 of the fork). */
export interface BrowserLook {
  theme: 'auto' | 'light' | 'dark';
  style: (typeof STYLE_IDS)[number];
  anim: 'all' | 'alerts' | 'none';
  layers: boolean;
  layersOff: Record<string, boolean>;
  link: 'unlinked' | 'always' | 'never';
  grid: 'none' | 'fine' | 'normal' | 'coarse';
}
export const BROWSER_LOOK_DEFAULT: BrowserLook = {
  theme: 'auto',
  style: 'normal',
  anim: 'all',
  layers: true,
  layersOff: {},
  link: 'unlinked',
  grid: 'normal',
};
/** localStorage keys: the look is one per browser; «Sólo en este equipo» is one view per home. */
export const BROWSER_KEYS = { look: 'hm.app.look', view: (homeId: string) => `hm.app.view.${homeId}` } as const;

// —— Control design (stored with the control on the server, not in the home) —————————————

/**
 * The piece ↔ button relation of a control's design (PLAN §4.5 «Controles»). Only the fields that
 * name a button are typed here; the rest of a piece's look is validated with the control (stage 5).
 */
export interface DesignPiece {
  id: string;
  fn: string;
  /** One button id per slot of the piece (the mockup's `cmds`), '' for an empty slot. */
  buttons: string[];
  /** Button sent while the piece is held (`g.holdCmd`), '' for none. */
  holdButton: string;
  /** A sequence's steps (`seq`): a button, or a pause in milliseconds. */
  sequence: ({ button: string } | { wait: number })[];
  [look: string]: unknown;
}
export interface ControlDesign {
  pieces: DesignPiece[];
  [canvas: string]: unknown;
}
/** Every button id a design names, once each, in order of first use. */
export function designButtonIds(design: ControlDesign): string[] {
  const out: string[] = [];
  const add = (id: string) => {
    if (id && !out.includes(id)) out.push(id);
  };
  for (const p of design.pieces) {
    p.buttons.forEach(add);
    add(p.holdButton);
    for (const step of p.sequence) if ('button' in step) add(step.button);
  }
  return out;
}

// —— Button functions: what each button of a control does ———————————————————————————————

/** How a function's buttons work: the kind decides which of its names a button may have (isButtonFunction). */
export type FunctionKind = 'toggle' | 'action' | 'value' | 'rel' | 'options' | 'pad' | 'brand';

const ACT: readonly [FunctionKind, readonly string[]] = ['action', []];
const ONOFF: readonly [FunctionKind, readonly string[]] = ['toggle', ['on', 'off']];
const UPDOWN: readonly [FunctionKind, readonly string[]] = ['value', ['up', 'down']];
const levels = (n: number) => Array.from({ length: n }, (_, k) => String(k + 1));

/**
 * The mockup's `FN` catalogue for the seven types with keys (`FN_CAT` m:3934, m:5142–5145, m:5273–5274; the
 * real pieces of m:7820–7824; the app brands m:3967, m:5150): each function's kind and the parts a button of
 * it may be (docs/app-schema.md, «A function and its parts»). The information pieces and the custom ones are
 * left out: no key uses them; a colour's options are colours, no key's either. The server checks the `fn` it
 * stores against the same catalogue (`app_validation.py` `BUTTON_FUNCTIONS`, shared in limits.json).
 */
export const BUTTON_FUNCTIONS: Readonly<Record<string, readonly [FunctionKind, readonly string[]]>> = {
  power: ONOFF,
  temp: UPDOWN,
  acTemp: UPDOWN,
  acStep: ['rel', ['up', 'down']],
  acMode: ['options', ['cool', 'heat', 'dry', 'fan', 'auto']],
  acFan: ['options', ['auto', 'low', 'mid', 'high']],
  vane: ['options', ['auto', ...levels(5), 'swing']],
  swing: ONOFF,
  eco: ONOFF,
  turbo: ACT,
  sleep: ONOFF,
  timer: ['options', ['0', '1', '2', '4', '8']],
  acPresets: ['pad', []],
  sendState: ACT,
  smartSet: ACT,
  tmStop: ACT,
  tmStart: ACT,
  tmTime: ['rel', ['up', 'down']],
  oneMode: ACT,
  ambilight: ACT,
  sources: ACT,
  guide: ACT,
  tvInfo: ACT,
  volume: ['rel', ['up', 'down']],
  channel: ['rel', ['up', 'down']],
  mute: ONOFF,
  exit: ACT,
  dpad: ['pad', ['up', 'down', 'left', 'right', 'ok']],
  media: ['pad', ['prev', 'rew', 'play_pause', 'ff', 'next']],
  numpad: ['pad', ['0_9']],
  back: ACT,
  home: ACT,
  menu: ACT,
  colors: ['pad', ['red', 'green', 'yellow', 'blue']],
  source: ['options', ['tv', 'hdmi1', 'hdmi2', 'apps']],
  cBrand: ['brand', ['films', 'music', 'videos', 'news', 'netflix', 'youtube', 'prime', 'apps']],
  bright: UPDOWN,
  ct: UPDOWN,
  color: ['options', []],
  scene: ['options', ['read', 'relax', 'night', 'party']],
  speed: ['value', ['up', 'down', ...levels(5)]],
  fanSpeed6: ['value', ['up', 'down', ...levels(6)]],
  fanSpeed5: ['value', ['up', 'down', ...levels(5)]],
  fanMode: ['options', ['normal', 'natural', 'night']],
  oscillate: ONOFF,
  direction: ONOFF,
  lightOn: ONOFF,
  purMode: ['options', ['auto', 'sleep', 'manual', 'level']],
  clean: ['toggle', ['start', 'pause']],
  dock: ACT,
  programs: ['pad', []],
  rooms: ['options', ['kitchen', 'living', 'bed', 'bath']],
  cleanRooms: ACT,
  suction: ['options', ['quiet', 'std', 'turbo', 'max']],
  mopLevel: ['options', ['0', 'low', 'mid', 'high']],
  spot: ACT,
  locate: ACT,
  coverPad: ['pad', ['open', 'stop', 'close']],
  position: UPDOWN,
  tilt: UPDOWN,
  favorite: ACT,
};

/**
 * What the roles of an RF part become (`rf_model.py` `ROLES`, 12 speeds at most). The server lists a light
 * part's buttons with these names; resolveKey reads them as `lightOn…` on a symbol that is not a light.
 */
export const RF_ROLE_FUNCTIONS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  fan: {
    on: 'power.on',
    off: 'power.off',
    toggle: 'power',
    speed_up: 'speed.up',
    speed_down: 'speed.down',
    direction: 'direction',
    ...Object.fromEntries(levels(12).map(n => [`speed_${n}`, `speed.${n}`])),
  },
  light: { on: 'power.on', off: 'power.off', toggle: 'power' },
};

/** A level of a value sent by level (`sendBy: 'level'`): a number, a decimal one keeping its dot (`temp.24.5`). */
const FUNCTION_LEVEL = /^[0-9]{1,5}(?:\.[0-9]{1,2})?$/;

/** The function whose part may be a room of the home besides the catalogue's four: `rooms.<a space's id>`. */
const ROOMS_FUNCTION = 'rooms';

/** The longest name of a function: a room with the longest id (`rooms.` and 64). */
const MAX_FUNCTION = ROOMS_FUNCTION.length + 1 + 64;

/**
 * Whether a button may have this function: a function's id is before the first dot and its part after it. A
 * bare id is a toggle, an action, or a value or options sent by one button that advances; a part is one of
 * the function's, a level of a value (`speed.2`, `temp.24.5`), or a room (a space's id, as
 * `rooms.dining-room`); an RF role's name always is (RF_ROLE_FUNCTIONS). `''` is no function.
 */
export function isButtonFunction(name: unknown): boolean {
  if (typeof name !== 'string' || name.length > MAX_FUNCTION) return false;
  if (Object.values(RF_ROLE_FUNCTIONS).some(roles => Object.values(roles).includes(name))) return true;
  const dot = name.indexOf('.');
  const id = dot < 0 ? name : name.slice(0, dot);
  if (!Object.prototype.hasOwnProperty.call(BUTTON_FUNCTIONS, id)) return false;
  const [kind, parts] = BUTTON_FUNCTIONS[id];
  if (dot < 0) return ['toggle', 'action', 'value', 'options'].includes(kind);
  const part = name.slice(dot + 1);
  if (id === ROOMS_FUNCTION && part.length <= 64 && ID.test(part)) return true;
  return parts.includes(part) || (kind === 'value' && FUNCTION_LEVEL.test(part));
}

// —— Keys: an action of a symbol, resolved per symbol ——————————————————————————————————

/**
 * The keys of each product type, in the order the interface offers them (`DEVKEYS20` m:8754, with «Apagar»
 * first as `AKEYS20` m:9863), and the button functions that serve each one, best first. A button's function
 * is what the Editor's «Qué botón es» chose for it from the mockup's `FN` catalogue (m:3880, m:3953, m:5128,
 * m:5257, m:7820): `<fn>` for a button of one command, `<fn>.<part>` for one of several (`temp.up`,
 * `acMode.cool`, `coverPad.open`, `fanSpeed6.3`; the parts are in docs/app-schema.md). The roles of an RF
 * part say the same (`on` → `power.on`, `off` → `power.off`, `toggle` → `power`, `speed_<n>` → `speed.<n>`);
 * a light part's are named for the symbol: `power…` on a light, `lightOn…` on a fan (resolveKey). A single
 * toggle never serves `off` or `pause`, so «Apagar en 20 min» never turns a device on. A cover's `off` closes
 * it and a robot's sends it to its base. The other types have no keys.
 */
export const TYPE_KEYS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  ac: {
    off: ['power.off'],
    power: ['power', 'power.on'],
    cool: ['acMode.cool', 'oneMode'],
    heat: ['acMode.heat'],
    dry: ['acMode.dry'],
    fan_only: ['acMode.fan'],
    temp_up: ['temp.up', 'acTemp.up', 'acStep.up'],
    temp_down: ['temp.down', 'acTemp.down', 'acStep.down'],
    turbo: ['turbo'],
    eco: ['eco'],
    swing: ['swing', 'vane.swing'],
    resend: ['sendState'],
  },
  light: {
    off: ['power.off'],
    power: ['power', 'power.on'],
    read: ['scene.read'],
    relax: ['scene.relax'],
    night: ['scene.night'],
  },
  fan: {
    off: ['power.off'],
    power: ['power', 'power.on'],
    speed_1: ['speed.1', 'fanSpeed6.1', 'fanSpeed5.1'],
    speed_3: ['speed.3', 'fanSpeed6.3', 'fanSpeed5.3'],
    speed_6: ['speed.6', 'fanSpeed6.6'],
    light: ['lightOn', 'lightOn.on'],
    direction: ['direction'],
  },
  cover: {
    off: ['coverPad.close', 'position.down'],
    open: ['coverPad.open', 'position.up'],
    stop: ['coverPad.stop'],
    close: ['coverPad.close', 'position.down'],
    favorite: ['favorite'],
  },
  purifier: {
    off: ['power.off'],
    power: ['power', 'power.on'],
    auto: ['purMode.auto'],
    night: ['purMode.sleep', 'fanMode.night'],
    favorite: ['purMode.manual'],
  },
  tv: {
    off: ['power.off'],
    power: ['power', 'power.on'],
    volume_up: ['volume.up'],
    mute: ['mute'],
    youtube: ['cBrand.youtube'],
    home: ['home'],
  },
  robot: {
    off: ['dock'],
    clean: ['clean', 'clean.start'],
    pause: ['clean.pause'],
    dock: ['dock'],
    locate: ['locate'],
  },
};

/**
 * What `full` draws for a symbol with no control: these keys of its type that resolve on its main entity (the
 * mockup's `FULLHAS22` m:8984, the buttons a full remote of the type has). A symbol with a control draws the
 * whole control; `keys` adds extra buttons under it in both cases.
 */
export const FULL_KEYS: Readonly<Record<string, readonly string[]>> = {
  ac: ['power', 'cool', 'heat', 'dry', 'fan_only', 'temp_up', 'temp_down'],
  light: ['power'],
  fan: ['power', 'speed_1', 'speed_3', 'speed_6', 'light'],
  cover: ['open', 'stop', 'close'],
  purifier: ['power', 'auto', 'night', 'favorite'],
  tv: ['power', 'volume_up'],
  robot: ['clean', 'pause', 'dock', 'locate'],
};

/**
 * What a key does on a symbol's main entity when no button of its controls serves it: a service of the
 * entity's own domain. The first list, for the demo and the tests; stage 3's adapter completes it.
 */
export const KEY_SERVICES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  off: {
    light: 'turn_off',
    switch: 'turn_off',
    fan: 'turn_off',
    media_player: 'turn_off',
    climate: 'turn_off',
    remote: 'turn_off',
    input_boolean: 'turn_off',
    cover: 'close_cover',
    vacuum: 'return_to_base',
  },
  power: {
    light: 'toggle',
    switch: 'toggle',
    fan: 'toggle',
    media_player: 'toggle',
    climate: 'toggle',
    remote: 'toggle',
    input_boolean: 'toggle',
  },
  open: { cover: 'open_cover' },
  stop: { cover: 'stop_cover' },
  close: { cover: 'close_cover' },
  volume_up: { media_player: 'volume_up' },
  clean: { vacuum: 'start' },
  pause: { vacuum: 'pause' },
  dock: { vacuum: 'return_to_base' },
  locate: { vacuum: 'locate' },
};

/**
 * Services with values, for stage 4 (when panels and timers come alive): what a key does on a main entity
 * whose service needs a value, so a symbol only of HA gets the keys the mockup draws. Data only: resolveKey
 * does not use it yet. `hvacMode`: `climate.set_hvac_mode` with that mode; `steps`: `climate.set_temperature`
 * at the target temperature ± one `target_temp_step` (0.5 °C or 1 °F when the entity gives none); `level`:
 * `fan.set_percentage` at that level of 6 (`round(100 × level / 6)`; the integration takes it to its steps);
 * `presets`: `fan.set_preset_mode` with the first of the entity's `preset_modes` that is one of these (case
 * ignored), only when it has one.
 */
export type KeyValueService =
  | { service: 'set_hvac_mode'; hvacMode: string }
  | { service: 'set_temperature'; steps: 1 | -1 }
  | { service: 'set_percentage'; level: number }
  | { service: 'set_preset_mode'; presets: readonly string[] };

export const KEY_VALUE_SERVICES: Readonly<Record<string, Readonly<Record<string, KeyValueService>>>> = {
  cool: { climate: { service: 'set_hvac_mode', hvacMode: 'cool' } },
  heat: { climate: { service: 'set_hvac_mode', hvacMode: 'heat' } },
  dry: { climate: { service: 'set_hvac_mode', hvacMode: 'dry' } },
  fan_only: { climate: { service: 'set_hvac_mode', hvacMode: 'fan_only' } },
  temp_up: { climate: { service: 'set_temperature', steps: 1 } },
  temp_down: { climate: { service: 'set_temperature', steps: -1 } },
  speed_1: { fan: { service: 'set_percentage', level: 1 } },
  speed_3: { fan: { service: 'set_percentage', level: 3 } },
  speed_6: { fan: { service: 'set_percentage', level: 6 } },
  auto: { fan: { service: 'set_preset_mode', presets: ['auto'] } },
  night: { fan: { service: 'set_preset_mode', presets: ['sleep', 'night', 'silent'] } },
  favorite: { fan: { service: 'set_preset_mode', presets: ['favorite', 'manual'] } },
};

/**
 * A button of a control as the server lists it (`controls.py`): its id (a slug of its name), its function
 * (`''` while it has none), the part it belongs to (`''` for a loose button), that part's kind (`fan` or
 * `light`, `rf_model.py` `ROLES`; `''` for a loose button) and HA entity (`''` if it has none), and whether it
 * has its signal: a button the design wants and the buttons of a new `hm:` control wait for theirs, and
 * pressing one sends nothing. Only `hasSignal: true` counts as a signal (a missing field is none). An RF
 * button with two roles is listed once per role, with the same id. The server sends `has_signal`,
 * `part_kind`, `part_entity` and the button's `name`: stage 3's adapter gives them these names (`name` →
 * `label`).
 */
export interface ControlButton {
  id: string;
  /**
   * The name the button shows, one text, as it was given (a learned button's «Temp +»). Missing: the interface
   * shows its function's name from the catalogue (`cmdLabel`). A button with no function (`fn: ''`) keeps its
   * label and still sends its own signal until it is given one (stage 5, «Qué botón es»).
   */
  label?: string;
  fn: string;
  part: string;
  partKind: string;
  partEntity: string;
  hasSignal: boolean;
}

/** A light part's on, off and toggle, named for the symbol: `power…` on a light, `lightOn…` on any other. */
const lightPartFunction = (fn: string, type: string) => {
  const dot = fn.indexOf('.');
  const name = dot < 0 ? fn : fn.slice(0, dot);
  if (name !== 'power' && name !== 'lightOn') return fn;
  return (type === 'light' ? 'power' : 'lightOn') + (dot < 0 ? '' : fn.slice(dot));
};

/** A function's id: what comes before its first dot. */
const functionId = (fn: string) => (fn.includes('.') ? fn.slice(0, fn.indexOf('.')) : fn);

/**
 * The buttons of one control a symbol may press, each with its function for that symbol. Never one without
 * its signal. A loose button always, except on a light symbol when the control has a loose `lightOn…`
 * button: then the control is a fan with a light, its loose `power…` buttons are the fan's and never serve
 * the light, and its `lightOn…` ones are the light's `power…`. A button of a part only if the part's entity
 * is one of the symbol's, or, when the symbol names none of the control's part entities, if the control has
 * a single part of that kind; a fan part never for a light symbol. So two lamps on one remote each press
 * their own part, and a light symbol for a ceiling fan's light never presses the fan.
 */
export function usableButtons(
  symbol: Pick<HomeSymbol, 'type' | 'entities'>,
  buttons: readonly ControlButton[],
): { id: string; fn: string }[] {
  const inPart = buttons.filter(b => b.part);
  const named = new Set(inPart.filter(b => b.partEntity && symbol.entities.includes(b.partEntity)).map(b => b.part));
  const partsOfKind = (kind: string) => new Set(inPart.filter(b => b.partKind === kind).map(b => b.part)).size;
  const fanWithLight = symbol.type === 'light' && buttons.some(b => !b.part && functionId(b.fn) === 'lightOn');
  const out: { id: string; fn: string }[] = [];
  for (const b of buttons) {
    if (b.hasSignal !== true) continue;
    if (b.part) {
      if (symbol.type === 'light' && b.partKind === 'fan') continue;
      if (named.size ? !named.has(b.part) : partsOfKind(b.partKind) !== 1) continue;
    } else if (fanWithLight && functionId(b.fn) === 'power') continue;
    const light = b.part ? b.partKind === 'light' : fanWithLight;
    out.push({ id: b.id, fn: light ? lightPartFunction(b.fn, symbol.type) : b.fn });
  }
  return out;
}

/**
 * Functions that toggle (a button of one command that turns something on and off): the bare names of the
 * `FN` toggles the keys use (`power`, `swing`, `eco`, `mute`, `direction`, `clean` m:3880, `lightOn` m:5135)
 * and an RF part's `toggle` role. A timer never presses one blindly.
 */
export const TOGGLE_FUNCTIONS: readonly string[] = ['power', 'lightOn', 'clean', 'mute', 'swing', 'eco', 'direction'];

/**
 * What a key does in a timer (and later in an automation's action), where nobody watches the device: it never
 * toggles blindly. A key presses only its direct functions (TYPE_KEYS without TOGGLE_FUNCTIONS: `power.on`,
 * `lightOn.on`, `clean.start`…), else calls a service of the main entity: these for `power` (turn on) and
 * `off`, KEY_SERVICES for the others (never a `toggle`). Then only `power` and `off`, on a type with `power`
 * and a symbol whose state is known (its state source is not «sendOnly»), press the toggle `power` with
 * `when`: stage 4 presses it only if the device is off (`power`) or on (`off`) when the timer fires.
 * Otherwise the key is left out of that symbol's timers.
 */
export const TIMER_KEYS: Readonly<Record<string, { services: Readonly<Record<string, string>>; when: 'off' | 'on' }>> =
  {
    power: {
      services: {
        light: 'turn_on',
        switch: 'turn_on',
        fan: 'turn_on',
        media_player: 'turn_on',
        climate: 'turn_on',
        remote: 'turn_on',
        input_boolean: 'turn_on',
      },
      when: 'off',
    },
    off: { services: KEY_SERVICES.off, when: 'on' },
  };

/**
 * A button to press (`when`: only if the device is `off` / `on` when the timer fires), a service to call, or
 * nothing.
 */
export type ResolvedKey =
  | { control: string; button: string; when?: 'off' | 'on' }
  | { entity: string; service: string }
  | null;

/**
 * A key of a block or a timer on one symbol: the first function of the key (TYPE_KEYS of the symbol's type)
 * that a button of the symbol's controls has (controls in the symbol's order, buttons in the control's; only
 * the buttons it may press, usableButtons), else the service of its main entity (KEY_SERVICES), else nothing
 * (the key is left out for this symbol, as is a key its type does not have). `use: 'timer'` follows
 * TIMER_KEYS: never a toggle blindly. `buttonsOf` gives a control's buttons as the server lists them.
 */
export function resolveKey(
  symbol: Pick<HomeSymbol, 'type' | 'controls' | 'entities' | 'stateSource'>,
  key: string,
  buttonsOf: (control: string) => readonly ControlButton[] | undefined,
  use: 'block' | 'timer' = 'block',
): ResolvedKey {
  const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  if (!own(TYPE_KEYS, symbol.type) || !own(TYPE_KEYS[symbol.type], key)) return null;
  const lists = symbol.controls.map(control => ({ control, buttons: usableButtons(symbol, buttonsOf(control) ?? []) }));
  const press = (fns: readonly string[]) => {
    for (const fn of fns)
      for (const { control, buttons } of lists) {
        const button = buttons.find(b => b.fn === fn);
        if (button) return { control, button: button.id };
      }
    return null;
  };
  const call = (services: Readonly<Record<string, string>>) => {
    const main = symbol.entities.length ? symbol.entities[0] : '';
    const domain = main.split('.')[0];
    return main !== '' && own(services, domain) ? { entity: main, service: services[domain] } : null;
  };
  const fns = TYPE_KEYS[symbol.type][key];
  if (use === 'block') return press(fns) ?? (own(KEY_SERVICES, key) ? call(KEY_SERVICES[key]) : null);
  const direct = press(fns.filter(fn => !TOGGLE_FUNCTIONS.includes(fn)));
  if (direct) return direct;
  const timer = own(TIMER_KEYS, key) ? TIMER_KEYS[key] : undefined;
  const services = timer ? timer.services : own(KEY_SERVICES, key) ? KEY_SERVICES[key] : undefined;
  const called = services ? call(services) : null;
  if (called || !timer || !own(TYPE_KEYS[symbol.type], 'power') || symbol.stateSource.readingType === 'sendOnly')
    return called;
  const toggle = press(['power']);
  return toggle && { ...toggle, when: timer.when };
}

// —— Validation —————————————————————————————————————————————————————————————————

export type ProblemCode =
  | 'type'
  | 'required'
  | 'unknown'
  | 'range'
  | 'length'
  | 'pattern'
  | 'enum'
  | 'duplicate'
  | 'reference'
  | 'rule'
  | 'version'
  | 'size';

export interface Problem {
  path: string;
  code: ProblemCode;
  message: string;
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** A symbol's id: internal, never shown; made from the main entity's object id (`lounge_ac`) or the name. */
const SYMBOL_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** What a reading of a symbol measures (SymbolReading.id). */
const READING_ID = /^[a-z][a-z0-9_]{0,39}$/;
/** An action of a symbol: a block's key or a timer's (`power`, `off`, `open`…). */
const KEY = /^[a-z][a-z0-9_]{0,31}$/;
const SERVICE = /^[a-z0-9_]+$/;
const SERVER_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** A control of the program's one list: `rf:`, `ir:` (today's remotes) or `hm:` (HomeManager's own), as controls.py. */
const CONTROL_ID = /^(rf|ir|hm):[a-z0-9][a-z0-9_-]{0,63}$/;
const ENTITY = /^[a-z][a-z0-9_]*\.[a-z0-9_]+$/;
const AREA = /^[a-z0-9_]{1,64}$/;
const HA_DEVICE = /^[A-Za-z0-9_-]{1,64}$/;
const ICON = /^[a-zA-Z][a-zA-Z0-9]{0,39}$/;
const COLOUR = /^#[0-9A-Fa-f]{6}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const FORM = /^[a-z][a-zA-Z0-9]{0,23}$/;
const NOTIFY = /^notify\.[a-z0-9_]+$/;
const AUTOMATION = /^automation\.[a-z0-9_]+$/;
const SCENE = /^scene\.[a-z0-9_]+$/;
/**
 * Links and page paths hold no space of any width, no character a text may not hold (FORBIDDEN_CHARS) and no
 * soft hyphen, zero-width space, word joiner, invisible operator, direction mark, byte-order mark or tag
 * character: nothing that hides or reorders what the link says (the joiner inside an emoji is fine).
 */
const PATH =
  /^\/[^\u0000-\u0020\u007f-\u00a0\u00ad\u061c\u1680\u180e\u2000-\u200b\u200e\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff\ufff9-\ufffb\ud800-\udfff\u{e0000}-\u{e007f}]*$/u;
const URL_RE =
  /^([A-Za-z][A-Za-z0-9+.-]*):[^\u0000-\u0020\u007f-\u00a0\u00ad\u061c\u1680\u180e\u2000-\u200b\u200e\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff\ufff9-\ufffb\ud800-\udfff\u{e0000}-\u{e007f}]+$/u;
const HTTPS = /^[^:]+:\/\/(?:[A-Za-z0-9]|\[[0-9A-Fa-f:])/;
/**
 * Characters no text may hold: controls (C0, DEL, C1 with U+0085), the line and paragraph separators, the
 * bidirectional and other format controls that change how text around them reads (U+202E…), and half of a
 * UTF-16 pair on its own (HA's JSON refuses it; the `u` flag leaves whole pairs, an emoji, alone).
 */
const FORBIDDEN_CHARS = /[\u0000-\u001f\u007f-\u009f\u061c\u2028-\u202e\u2066-\u206f\ufff9-\ufffb\ud800-\udfff]/u;
/**
 * A text made only of these shows nothing: spaces of every width, zero-width, filler, shorthand format, tag
 * and language-tag characters (all of U+E0000–U+E0FFF), variation selectors (U+FE0F after ❤ is fine, alone
 * it shows nothing) and the left-to-right and right-to-left marks (allowed inside a text, never alone).
 */
const INVISIBLE =
  /^[\t\n\u000b\u000c\r \u00a0\u00ad\u034f\u115f\u1160\u1680\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u202f\u205f-\u2065\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\u{1bca0}-\u{1bca3}\u{1d173}-\u{1d17a}\u{e0000}-\u{e0fff}]*$/u;
const UNSAFE_KEYS = ['__proto__', 'prototype', 'constructor'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: Obj, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const codePoints = (s: string) => Array.from(s).length;
const at = (path: string, key: string | number) =>
  typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key;

// —— How the document grows ——————————————————————————————————————————————————————————————

/**
 * Fields that may be missing from a stored home, with the value they take then. A field added after
 * schemaVersion 1 arrives here, so homes saved before it still load; only a change that cannot be filled
 * this way bumps SCHEMA_VERSION, with an upgrade step in both languages. tests/fixtures/app-schema/limits.json
 * holds the same object for the Python copy (`FIELD_DEFAULTS` in app_validation.py).
 */
export const FIELD_DEFAULTS = {
  /** An own panel shows its symbol's name when it has none. */
  ownPanel: { name: '' },
  /** Fields a block may lack, by block type. */
  blocks: {
    hero: { win: 'roller', winSide: 'l', land: 'garden', time: 'auto', fabric: '' },
  },
} as const;

/**
 * The home with every missing FIELD_DEFAULTS field filled; the server runs it on each home it reads or
 * receives and the browser on each home it gets, both before validateHome. Leaves `doc` as it was, copies
 * only what it fills (treat both as unchanging: never edit either) and never throws: whatever is not the
 * shape it expects is left for validateHome.
 */
export function withDefaults<T>(doc: T): T {
  if (!isObj(doc) || !isObj(doc.panels)) return doc;
  const fill = (o: Obj, defaults: Readonly<Record<string, unknown>>): Obj => {
    const out = { ...o };
    for (const [k, v] of Object.entries(defaults)) if (!has(out, k)) out[k] = v;
    return out;
  };
  const blocks = (list: unknown) =>
    Array.isArray(list)
      ? list.map(b =>
          isObj(b) && typeof b.type === 'string' && has(FIELD_DEFAULTS.blocks, b.type)
            ? fill(b, FIELD_DEFAULTS.blocks[b.type as keyof typeof FIELD_DEFAULTS.blocks])
            : b,
        )
      : list;
  const withBlocks = (o: Obj): Obj => (has(o, 'blocks') ? { ...o, blocks: blocks(o.blocks) } : o);
  const panels: Obj = { ...doc.panels };
  if (isObj(panels.now)) panels.now = withBlocks(panels.now);
  if (isObj(panels.types))
    panels.types = Object.fromEntries(Object.entries(panels.types).map(([k, t]) => [k, isObj(t) ? withBlocks(t) : t]));
  if (Array.isArray(panels.own))
    panels.own = panels.own.map(o => (isObj(o) ? withBlocks(fill(o, FIELD_DEFAULTS.ownPanel)) : o));
  return { ...doc, panels } as T;
}

/** A share (0–1) rounded to 5 decimals, half up; anything else is left for validateHome. */
const round5 = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 1 ? Math.round(v * 1e5) / 1e5 : v);

/**
 * The home with its shares rounded to 5 decimals (symbol positions and zone points: one pixel of a 20000 px
 * plan is 0.00005), as the server stores it (normalize_home in app_validation.py). The interface runs it
 * before sending. Copies only what it rounds (treat both as unchanging: never edit either), leaves `doc`
 * as it was and never throws: whatever is not the shape it expects is left for validateHome.
 */
export function normalizeHome<T>(doc: T): T {
  if (!isObj(doc)) return doc;
  const out: Obj = { ...doc };
  if (Array.isArray(doc.symbols))
    out.symbols = doc.symbols.map(s => {
      if (!isObj(s) || !isObj(s.position)) return s;
      const position: Obj = { ...s.position };
      for (const k of ['x', 'y']) if (has(position, k)) position[k] = round5(position[k]);
      return { ...s, position };
    });
  if (Array.isArray(doc.spaces))
    out.spaces = doc.spaces.map(sp =>
      isObj(sp) && Array.isArray(sp.zone)
        ? {
            ...sp,
            zone: sp.zone.map(ring =>
              Array.isArray(ring) ? ring.map(pt => (Array.isArray(pt) ? pt.map(round5) : pt)) : ring,
            ),
          }
        : sp,
    );
  return out as T;
}

/** The size the server measures: compact JSON in UTF-8, as validation.py does for the old homes. */
export function homeBytes(doc: unknown): number {
  return new TextEncoder().encode(JSON.stringify(doc)).length;
}

/** Checks a home document. Returns every problem found (empty when valid); never throws. */
export function validateHome(doc: unknown): Problem[] {
  const out: Problem[] = [];
  try {
    check(doc, out);
  } catch {
    out.push({ path: '', code: 'type', message: 'the document cannot be read' });
  }
  return out;
}

function check(doc: unknown, out: Problem[]): void {
  const add = (path: string, code: ProblemCode, message: string) => {
    out.push({ path, code, message });
  };

  // —— primitive checks: each reports at most one problem and says whether the value is good ——
  const fields = (
    v: unknown,
    path: string,
    required: readonly string[],
    optional: readonly string[] = [],
  ): v is Obj => {
    if (!isObj(v)) {
      add(path, 'type', 'must be an object');
      return false;
    }
    for (const k of required) if (!has(v, k)) add(at(path, k), 'required', 'is required');
    for (const k of Object.keys(v))
      if (!required.includes(k) && !optional.includes(k)) add(at(path, k), 'unknown', 'is not a field of this object');
    return true;
  };
  const bool = (v: unknown, path: string) => {
    if (typeof v !== 'boolean') add(path, 'type', 'must be true or false');
  };
  const num = (v: unknown, path: string, min: number, max: number, integer = false): boolean => {
    if (!isNum(v) || (integer && !Number.isInteger(v))) {
      add(path, 'type', integer ? 'must be a whole number' : 'must be a number');
      return false;
    }
    if (v < min || v > max) {
      add(path, 'range', `must be between ${min} and ${max}`);
      return false;
    }
    return true;
  };
  /** A number with no range of its own: finite and at most LIMITS.numberMax either way. */
  const anyNum = (v: unknown, path: string): boolean => {
    if (!isNum(v)) {
      add(path, 'type', 'must be a number');
      return false;
    }
    if (Math.abs(v) > LIMITS.numberMax) {
      add(path, 'range', `must be between -${LIMITS.numberMax} and ${LIMITS.numberMax}`);
      return false;
    }
    return true;
  };
  /** Text: `min` to `max` characters, never only invisible ones, never a control or format character. */
  const text = (v: unknown, path: string, min: number, max: number): boolean => {
    if (typeof v !== 'string') {
      add(path, 'type', 'must be text');
      return false;
    }
    const n = codePoints(v);
    if (n < min || n > max || (n > 0 && INVISIBLE.test(v))) {
      add(path, 'length', `must have ${min} to ${max} characters, at least one visible`);
      return false;
    }
    if (FORBIDDEN_CHARS.test(v)) {
      add(path, 'pattern', 'must not contain control or format characters');
      return false;
    }
    return true;
  };
  /** A formatted string: `empty` allows ''. */
  const pattern = (v: unknown, path: string, re: RegExp, max: number, empty = false): boolean => {
    if (typeof v !== 'string') {
      add(path, 'type', 'must be text');
      return false;
    }
    if (v === '' && empty) return true;
    if (codePoints(v) > max) {
      add(path, 'length', `must have at most ${max} characters`);
      return false;
    }
    if (!re.test(v)) {
      add(path, 'pattern', 'has the wrong format');
      return false;
    }
    return true;
  };
  const id = (v: unknown, path: string) => pattern(v, path, ID, 64);
  const symbolId = (v: unknown, path: string, empty = false) => pattern(v, path, SYMBOL_ID, 64, empty);
  const serverId = (v: unknown, path: string, empty = false) => pattern(v, path, SERVER_ID, 64, empty);
  const controlId = (v: unknown, path: string, empty = false) => pattern(v, path, CONTROL_ID, 67, empty);
  /** An attribute as HA stores it: any text of 1–80 characters, `''` = the main state. */
  const attribute = (v: unknown, path: string) => text(v, path, 0, 80);
  const entity = (v: unknown, path: string, empty = false) => pattern(v, path, ENTITY, LIMITS.entity, empty);
  const icon = (v: unknown, path: string, empty = false) => pattern(v, path, ICON, 40, empty);
  const colour = (v: unknown, path: string, empty = false) => pattern(v, path, COLOUR, 7, empty);
  const oneOf = (v: unknown, path: string, list: readonly unknown[]): boolean => {
    if (typeof v === 'boolean' || !list.includes(v as never)) {
      add(path, 'enum', `must be one of: ${list.map(x => JSON.stringify(x)).join(', ')}`);
      return false;
    }
    return true;
  };
  const list = (v: unknown, path: string, max: number, min = 0): v is unknown[] => {
    if (!Array.isArray(v)) {
      add(path, 'type', 'must be a list');
      return false;
    }
    if (v.length > max) {
      add(path, 'length', `must have at most ${max} entries`);
      return false;
    }
    if (v.length < min) add(path, 'length', `must have at least ${min} entries`);
    return true;
  };
  /** Reports the entries whose `key` repeats an earlier one. */
  const unique = (items: unknown[], path: string, key = 'id') => {
    const seen = new Set<unknown>();
    items.forEach((item, i) => {
      if (!isObj(item) || typeof item[key] !== 'string') return;
      if (seen.has(item[key])) add(at(at(path, i), key), 'duplicate', 'repeats an earlier one');
      seen.add(item[key]);
    });
  };
  const uniqueStrings = (items: unknown[], path: string) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      if (typeof item !== 'string') return;
      if (seen.has(item)) add(at(path, i), 'duplicate', 'repeats an earlier one');
      seen.add(item);
    });
  };
  const ref = (v: unknown, path: string, known: ReadonlySet<string>, what: string) => {
    if (typeof v === 'string' && v !== '' && !known.has(v)) add(path, 'reference', `names no ${what} of this home`);
  };
  const map = (
    v: unknown,
    path: string,
    max: number,
    key: (k: string, p: string) => boolean,
    value: (x: unknown, p: string) => void,
  ) => {
    if (!isObj(v)) {
      add(path, 'type', 'must be an object');
      return;
    }
    const keys = Object.keys(v);
    if (keys.length > max) {
      add(path, 'length', `must have at most ${max} entries`);
      return;
    }
    for (const k of keys) {
      const p = at(path, k);
      if (UNSAFE_KEYS.includes(k)) {
        add(p, 'pattern', 'is not an allowed name');
        continue;
      }
      if (key(k, p)) value(v[k], p);
    }
  };
  const keyText = (k: string, p: string, max: number) => {
    if (codePoints(k) < 1 || codePoints(k) > max || INVISIBLE.test(k) || FORBIDDEN_CHARS.test(k)) {
      add(p, 'pattern', 'is not an allowed name');
      return false;
    }
    return true;
  };
  const keyPattern = (k: string, p: string, re: RegExp) => {
    if (!re.test(k)) {
      add(p, 'pattern', 'is not an allowed name');
      return false;
    }
    return true;
  };
  const path = (v: unknown, p: string) => pattern(v, p, PATH, LIMITS.path, true);
  /** A link that opens: `https://…` or an app's link; never the browser's own schemes (WEB_SCHEMES). */
  const url = (v: unknown, p: string) => {
    if (!pattern(v, p, URL_RE, LIMITS.url, true) || v === '') return;
    const scheme = (v as string).split(':')[0].toLowerCase();
    if ((WEB_SCHEMES as readonly string[]).includes(scheme) || (scheme === 'https' && !HTTPS.test(v as string)))
      add(p, 'pattern', 'only https and app links open');
  };
  const reading = (v: unknown, p: string): v is Obj => {
    if (!fields(v, p, ['entity', 'attribute'])) return false;
    if (has(v, 'entity')) entity(v.entity, at(p, 'entity'));
    if (has(v, 'attribute')) attribute(v.attribute, at(p, 'attribute'));
    return true;
  };
  /** A SourceRef: says which form it has, '' when it is not an object. */
  const sourceRef = (v: unknown, p: string): '' | 'reading' | 'entity' => {
    if (isObj(v) && has(v, 'reading')) {
      fields(v, p, ['reading']);
      pattern(v.reading, at(p, 'reading'), READING_ID, 40);
      return 'reading';
    }
    return reading(v, p) ? 'entity' : '';
  };
  /** `{ reading }` must name a reading of the symbol; `ids` undefined = the symbol is not known. */
  const readingRef = (v: unknown, p: string, ids: ReadonlySet<string> | undefined) => {
    if (ids && typeof v === 'string' && READING_ID.test(v) && !ids.has(v))
      add(p, 'reference', 'names no reading of this symbol');
  };

  // —— the document ——
  if (!isObj(doc)) {
    add('', 'type', 'must be an object');
    return;
  }
  let bytes: number;
  try {
    bytes = homeBytes(doc);
  } catch {
    add('', 'type', 'the document cannot be read');
    return;
  }
  if (bytes > LIMITS.homeBytes) {
    add('', 'size', `the home must fit ${LIMITS.homeBytes} bytes`);
    return;
  }
  const ROOT = [
    'schemaVersion',
    'id',
    'name',
    'plan',
    'spaces',
    'symbols',
    'panels',
    'alerts',
    'automationsInNow',
    'settings',
  ];
  fields(doc, '', ROOT);
  if (has(doc, 'schemaVersion') && doc.schemaVersion !== SCHEMA_VERSION) {
    add('schemaVersion', 'version', `must be ${SCHEMA_VERSION}`);
    return;
  }
  if (!has(doc, 'schemaVersion')) return;
  if (has(doc, 'id')) id(doc.id, 'id');
  if (has(doc, 'name')) text(doc.name, 'name', 1, LIMITS.name);

  // what other parts point at, read before the detailed checks
  const entries = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);
  const panelsRaw = isObj(doc.panels) ? doc.panels : {};
  const spaceIds = new Set(
    entries(doc.spaces)
      .map(s => s.id)
      .filter((x): x is string => typeof x === 'string'),
  );
  // the first of two panels with one id counts; the second is reported as a duplicate
  const ownPanels = new Map<string, unknown>();
  for (const p of entries(panelsRaw.own))
    if (typeof p.id === 'string' && !ownPanels.has(p.id)) ownPanels.set(p.id, p.type);
  const symbolIds = new Set(
    entries(doc.symbols)
      .map(s => s.id)
      .filter((x): x is string => typeof x === 'string'),
  );
  // the reading ids of each symbol, for the alert rules (the first of two symbols with one id counts)
  const readingIdsOf = new Map<string, Set<string>>();
  for (const s of entries(doc.symbols))
    if (typeof s.id === 'string' && !readingIdsOf.has(s.id))
      readingIdsOf.set(
        s.id,
        new Set(
          entries(s.readings)
            .map(r => r.id)
            .filter((x): x is string => typeof x === 'string'),
        ),
      );
  // the type of each symbol, for its keys (the first of two symbols with one id counts)
  const symbolTypes = new Map<string, string>();
  for (const s of entries(doc.symbols))
    if (typeof s.id === 'string' && !symbolTypes.has(s.id))
      symbolTypes.set(s.id, typeof s.type === 'string' && has(SYMBOL_TYPES, s.type) ? s.type : '');

  // —— plan ——
  if (has(doc, 'plan') && fields(doc.plan, 'plan', ['size', 'backgrounds', 'active'])) {
    const plan = doc.plan;
    if (has(plan, 'size') && fields(plan.size, 'plan.size', ['w', 'h'])) {
      for (const k of ['w', 'h'])
        if (has(plan.size, k)) num(plan.size[k], `plan.size.${k}`, LIMITS.planSizeMin, LIMITS.planSizeMax, true);
    }
    const bgIds = new Set<string>();
    const images = new Set<string>();
    if (has(plan, 'backgrounds') && list(plan.backgrounds, 'plan.backgrounds', LIMITS.backgrounds)) {
      unique(plan.backgrounds, 'plan.backgrounds');
      plan.backgrounds.forEach((b, i) => {
        const p = at('plan.backgrounds', i);
        if (!fields(b, p, ['id', 'name', 'light', 'dark', 'fit', 'color'])) return;
        if (has(b, 'id') && id(b.id, at(p, 'id'))) bgIds.add(b.id as string);
        if (has(b, 'name')) text(b.name, at(p, 'name'), 1, LIMITS.shortName);
        for (const mode of ['light', 'dark']) {
          if (!has(b, mode) || b[mode] === null) continue;
          const ip = at(p, mode);
          const img = b[mode];
          if (!fields(img, ip, ['scope', 'sha256', 'format', 'w', 'h'])) continue;
          const okScope = has(img, 'scope') && pattern(img.scope, at(ip, 'scope'), ID, 64);
          const okSha = has(img, 'sha256') && pattern(img.sha256, at(ip, 'sha256'), SHA256, 64);
          if (has(img, 'format')) oneOf(img.format, at(ip, 'format'), IMAGE_FORMATS);
          let sides = 0;
          for (const k of ['w', 'h']) if (has(img, k) && num(img[k], at(ip, k), 1, LIMITS.imagePixels, true)) sides++;
          if (sides === 2 && (img.w as number) * (img.h as number) > LIMITS.imageArea)
            add(ip, 'rule', `an image may have ${LIMITS.imageArea} pixels at most`);
          if (okScope && okSha) images.add(`${img.scope}/${img.sha256}`);
        }
        if (has(b, 'light') && has(b, 'dark') && b.light === null && b.dark === null)
          add(p, 'rule', 'a background needs a light or a dark image');
        if (has(b, 'fit') && fields(b.fit, at(p, 'fit'), ['scale', 'x', 'y', 'rotate'])) {
          const fp = at(p, 'fit');
          const fit = b.fit as Obj;
          if (has(fit, 'scale')) num(fit.scale, at(fp, 'scale'), LIMITS.fitScaleMin, LIMITS.fitScaleMax);
          if (has(fit, 'x')) num(fit.x, at(fp, 'x'), -1, 1);
          if (has(fit, 'y')) num(fit.y, at(fp, 'y'), -1, 1);
          if (has(fit, 'rotate')) oneOf(fit.rotate, at(fp, 'rotate'), ROTATIONS);
        }
        if (has(b, 'color')) colour(b.color, at(p, 'color'));
      });
      if (images.size > LIMITS.images) add('plan.backgrounds', 'rule', `a home holds at most ${LIMITS.images} images`);
    }
    if (has(plan, 'active') && typeof plan.active === 'string') {
      if (plan.active === '') {
        if (bgIds.size > 0) add('plan.active', 'rule', 'one background must be in use');
      } else if (pattern(plan.active, 'plan.active', ID, 64)) ref(plan.active, 'plan.active', bgIds, 'background');
    } else if (has(plan, 'active')) add('plan.active', 'type', 'must be text');
  }

  // —— spaces ——
  if (has(doc, 'spaces') && list(doc.spaces, 'spaces', LIMITS.spaces)) {
    unique(doc.spaces, 'spaces');
    doc.spaces.forEach((s, i) => {
      const p = at('spaces', i);
      if (!fields(s, p, ['id', 'name', 'icon', 'zone', 'area'])) return;
      if (has(s, 'id')) id(s.id, at(p, 'id'));
      if (has(s, 'name')) text(s.name, at(p, 'name'), 1, LIMITS.shortName);
      if (has(s, 'icon')) icon(s.icon, at(p, 'icon'));
      if (has(s, 'zone') && s.zone !== null) {
        const zp = at(p, 'zone');
        if (list(s.zone, zp, LIMITS.zoneRings, 1))
          s.zone.forEach((ring, r) => {
            const rp = at(zp, r);
            if (!list(ring, rp, LIMITS.zoneRingPoints, LIMITS.zoneRingPointsMin)) return;
            ring.forEach((pt, k) => {
              const pp = at(rp, k);
              if (!Array.isArray(pt) || pt.length !== 2) {
                add(pp, 'type', 'must be a point [x, y]');
                return;
              }
              num(pt[0], at(pp, 0), 0, 1);
              num(pt[1], at(pp, 1), 0, 1);
            });
          });
      }
      if (has(s, 'area')) pattern(s.area, at(p, 'area'), AREA, 64, true);
    });
  }

  // —— symbols ——
  const gesture = (g: unknown, p: string, controls: ReadonlySet<string>) => {
    if (!fields(g, p, ['do', 'path', 'url', 'mobile', 'fallback', 'control', 'piece', 'options'])) return;
    const okDo = has(g, 'do') && oneOf(g.do, at(p, 'do'), GESTURE_DO);
    if (has(g, 'path')) path(g.path, at(p, 'path'));
    if (has(g, 'url')) url(g.url, at(p, 'url'));
    if (has(g, 'mobile')) url(g.mobile, at(p, 'mobile'));
    if (has(g, 'fallback')) oneOf(g.fallback, at(p, 'fallback'), FALLBACKS);
    if (has(g, 'control')) controlId(g.control, at(p, 'control'), true);
    if (has(g, 'piece')) serverId(g.piece, at(p, 'piece'), true);
    let nOptions = -1;
    if (has(g, 'options') && list(g.options, at(p, 'options'), LIMITS.chooseOptionsMax)) {
      nOptions = g.options.length;
      g.options.forEach((o, i) => {
        const op = at(at(p, 'options'), i);
        if (!fields(o, op, ['label', 'do', 'path', 'url'])) return;
        if (has(o, 'label')) text(o.label, at(op, 'label'), 0, LIMITS.itemName);
        const okO = has(o, 'do') && oneOf(o.do, at(op, 'do'), CHOICE_DO);
        if (has(o, 'path')) path(o.path, at(op, 'path'));
        if (has(o, 'url')) url(o.url, at(op, 'url'));
        if (okO && o.do === '@navigate' && o.path === '') add(at(op, 'path'), 'rule', 'a page needs its path');
        if (okO && o.do === '@url' && o.url === '') add(at(op, 'url'), 'rule', 'a link needs its address');
      });
    }
    if (!okDo) return;
    if (g.do === '@navigate' && g.path === '') add(at(p, 'path'), 'rule', 'a page needs its path');
    if (g.do === '@url' && g.url === '') add(at(p, 'url'), 'rule', 'a link needs its address');
    if (g.do === '@choose' && nOptions >= 0 && nOptions < LIMITS.chooseOptionsMin)
      add(at(p, 'options'), 'rule', `a menu needs at least ${LIMITS.chooseOptionsMin} options`);
    if (g.do === '@piece') {
      if (g.control === '' || g.piece === '') add(p, 'rule', 'using a control needs the control and its piece');
      else ref(g.control, at(p, 'control'), controls, 'control of this symbol');
    }
  };

  if (has(doc, 'symbols') && list(doc.symbols, 'symbols', LIMITS.symbols)) {
    unique(doc.symbols, 'symbols');
    doc.symbols.forEach((s, i) => {
      const p = at('symbols', i);
      const SYM = [
        'id',
        'type',
        'name',
        'icon',
        'space',
        'position',
        'mobility',
        'infra',
        'panel',
        'entities',
        'haDevices',
        'controls',
        'standalone',
        'readings',
        'stateSource',
        'modules',
        'look',
        'data',
        'anim',
        'alertLook',
        'gestures',
        'pieces',
      ];
      if (!fields(s, p, SYM)) return;
      if (has(s, 'id')) symbolId(s.id, at(p, 'id'));
      const okType = has(s, 'type') && oneOf(s.type, at(p, 'type'), SYMBOL_TYPE_IDS);
      if (has(s, 'name')) text(s.name, at(p, 'name'), 1, LIMITS.name);
      if (has(s, 'icon')) icon(s.icon, at(p, 'icon'));
      if (has(s, 'space') && pattern(s.space, at(p, 'space'), ID, 64, true))
        ref(s.space, at(p, 'space'), spaceIds, 'space');
      if (has(s, 'position') && fields(s.position, at(p, 'position'), ['x', 'y'])) {
        const pos = s.position as Obj;
        if (has(pos, 'x')) num(pos.x, at(p, 'position.x'), 0, 1);
        if (has(pos, 'y')) num(pos.y, at(p, 'position.y'), 0, 1);
      }
      if (has(s, 'mobility')) oneOf(s.mobility, at(p, 'mobility'), MOBILITY);
      if (has(s, 'infra')) bool(s.infra, at(p, 'infra'));
      if (has(s, 'panel') && pattern(s.panel, at(p, 'panel'), ID, 64, true) && s.panel !== '') {
        const pp = at(p, 'panel');
        if (!ownPanels.has(s.panel as string)) add(pp, 'reference', 'names no own panel of this home');
        else if (okType && ownPanels.get(s.panel as string) !== s.type)
          add(pp, 'rule', 'an own panel serves symbols of its own type');
      }
      const ents = new Set<string>();
      if (has(s, 'entities') && list(s.entities, at(p, 'entities'), LIMITS.symbolEntities)) {
        s.entities.forEach((e, k) => {
          if (entity(e, at(at(p, 'entities'), k))) ents.add(e as string);
        });
        uniqueStrings(s.entities, at(p, 'entities'));
      }
      if (has(s, 'haDevices') && list(s.haDevices, at(p, 'haDevices'), LIMITS.symbolHaDevices)) {
        s.haDevices.forEach((d, k) => pattern(d, at(at(p, 'haDevices'), k), HA_DEVICE, 64));
        uniqueStrings(s.haDevices, at(p, 'haDevices'));
      }
      const ctls = new Set<string>();
      if (has(s, 'controls') && list(s.controls, at(p, 'controls'), LIMITS.symbolControls)) {
        s.controls.forEach((c, k) => {
          if (controlId(c, at(at(p, 'controls'), k))) ctls.add(c as string);
        });
        uniqueStrings(s.controls, at(p, 'controls'));
      }
      if (has(s, 'standalone') && typeof s.standalone === 'boolean') {
        if (s.standalone)
          for (const k of ['entities', 'haDevices', 'controls'])
            if (Array.isArray(s[k]) && (s[k] as unknown[]).length > 0)
              add(at(p, k), 'rule', 'a symbol that needs no link has none');
      } else if (has(s, 'standalone')) bool(s.standalone, at(p, 'standalone'));
      const readingIds = new Set<string>();
      if (has(s, 'readings') && list(s.readings, at(p, 'readings'), LIMITS.symbolReadings)) {
        unique(s.readings, at(p, 'readings'));
        const seen = new Set<string>();
        s.readings.forEach((r, k) => {
          const rp = at(at(p, 'readings'), k);
          if (!fields(r, rp, ['id', 'entity', 'attribute'])) return;
          if (has(r, 'id')) pattern(r.id, at(rp, 'id'), READING_ID, 40);
          if (typeof r.id === 'string') readingIds.add(r.id);
          if (has(r, 'entity')) entity(r.entity, at(rp, 'entity'));
          if (has(r, 'attribute')) attribute(r.attribute, at(rp, 'attribute'));
          if (typeof r.entity === 'string' && typeof r.attribute === 'string') {
            const key = `${r.entity}|${r.attribute}`;
            if (seen.has(key)) add(rp, 'duplicate', 'repeats an earlier one');
            seen.add(key);
            if (ENTITY.test(r.entity) && !ents.has(r.entity))
              add(at(rp, 'entity'), 'reference', 'names no entity of this symbol');
          }
        });
      }
      if (has(s, 'stateSource')) {
        const sp = at(p, 'stateSource');
        const ss = s.stateSource;
        if (fields(ss, sp, ['entity', 'attribute', 'readingType', 'sensor', 'threshold'])) {
          if (has(ss, 'entity')) entity(ss.entity, at(sp, 'entity'), true);
          if (has(ss, 'attribute')) attribute(ss.attribute, at(sp, 'attribute'));
          const okRt = has(ss, 'readingType') && oneOf(ss.readingType, at(sp, 'readingType'), READING_TYPES);
          if (has(ss, 'sensor')) entity(ss.sensor, at(sp, 'sensor'), true);
          if (has(ss, 'threshold')) num(ss.threshold, at(sp, 'threshold'), 0, LIMITS.thresholdMax);
          if (okRt && ss.readingType === 'reported' && ss.entity === '')
            add(at(sp, 'entity'), 'rule', 'what Home Assistant reports needs an entity');
          if (okRt && ss.readingType === 'measured' && ss.sensor === '')
            add(at(sp, 'sensor'), 'rule', 'a measured state needs its sensor');
        }
      }
      if (has(s, 'modules') && list(s.modules, at(p, 'modules'), MODULES.length)) {
        s.modules.forEach((m, k) => oneOf(m, at(at(p, 'modules'), k), MODULES));
        uniqueStrings(s.modules, at(p, 'modules'));
      }
      if (
        has(s, 'look') &&
        fields(s.look, at(p, 'look'), ['scale', 'roomScale', 'opacity', 'shape', 'color', 'style'])
      ) {
        const lp = at(p, 'look');
        const look = s.look as Obj;
        if (has(look, 'scale')) num(look.scale, at(lp, 'scale'), LIMITS.symbolScaleMin, LIMITS.symbolScaleMax);
        if (has(look, 'roomScale'))
          num(look.roomScale, at(lp, 'roomScale'), LIMITS.symbolScaleMin, LIMITS.symbolScaleMax);
        if (has(look, 'opacity')) num(look.opacity, at(lp, 'opacity'), 0, 100);
        if (has(look, 'shape')) oneOf(look.shape, at(lp, 'shape'), SHAPES);
        if (has(look, 'color')) colour(look.color, at(lp, 'color'), true);
        if (has(look, 'style')) oneOf(look.style, at(lp, 'style'), ['', ...STYLE_IDS]);
      }
      if (has(s, 'data') && list(s.data, at(p, 'data'), LIMITS.dataItems)) {
        const dp0 = at(p, 'data');
        unique(s.data, dp0);
        const single = new Set<string>();
        s.data.forEach((d, k) => {
          const dp = at(dp0, k);
          const DATA = [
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
          ];
          if (!fields(d, dp, DATA)) return;
          if (has(d, 'id')) id(d.id, at(dp, 'id'));
          const okShow = has(d, 'show') && oneOf(d.show, at(dp, 'show'), SHOW_TYPES);
          if (okShow && (SINGLE_SHOW as readonly unknown[]).includes(d.show)) {
            if (single.has(d.show as string)) add(at(dp, 'show'), 'rule', 'this kind of data goes once per symbol');
            single.add(d.show as string);
          }
          if (has(d, 'source') && sourceRef(d.source, at(dp, 'source')) === 'reading')
            readingRef((d.source as Obj).reading, at(dp, 'source.reading'), readingIds);
          if (has(d, 'visible')) bool(d.visible, at(dp, 'visible'));
          const okPos = has(d, 'pos') && oneOf(d.pos, at(dp, 'pos'), POS9);
          if (okPos && okShow && d.pos === 'c' && d.show !== 'text')
            add(at(dp, 'pos'), 'rule', 'only a text goes inside the symbol');
          if (has(d, 'icon')) icon(d.icon, at(dp, 'icon'), true);
          if (has(d, 'label')) text(d.label, at(dp, 'label'), 0, LIMITS.dataLabel);
          if (has(d, 'decimals')) oneOf(d.decimals, at(dp, 'decimals'), [null, 0, 1, 2]);
          if (has(d, 'unit')) bool(d.unit, at(dp, 'unit'));
          if (has(d, 'size')) oneOf(d.size, at(dp, 'size'), SIZES3);
          if (has(d, 'colorMode')) oneOf(d.colorMode, at(dp, 'colorMode'), COLOR_MODES);
          if (has(d, 'color')) colour(d.color, at(dp, 'color'));
          if (has(d, 'empty')) colour(d.empty, at(dp, 'empty'));
          const okMin = has(d, 'min') && anyNum(d.min, at(dp, 'min'));
          const okMax = has(d, 'max') && anyNum(d.max, at(dp, 'max'));
          if (okMin && okMax && (d.min as number) >= (d.max as number))
            add(at(dp, 'max'), 'rule', 'must be above the minimum');
          if (has(d, 'width')) oneOf(d.width, at(dp, 'width'), SIZES3);
          if (has(d, 'ranges') && list(d.ranges, at(dp, 'ranges'), LIMITS.dataRanges))
            d.ranges.forEach((g, r) => {
              const gp = at(at(dp, 'ranges'), r);
              if (!fields(g, gp, ['from', 'to', 'color'])) return;
              const okF = has(g, 'from') && anyNum(g.from, at(gp, 'from'));
              const okT = has(g, 'to') && anyNum(g.to, at(gp, 'to'));
              if (okF && okT && (g.from as number) > (g.to as number))
                add(at(gp, 'to'), 'rule', 'must not be below «from»');
              if (has(g, 'color')) colour(g.color, at(gp, 'color'));
            });
          if (has(d, 'states'))
            map(
              d.states,
              at(dp, 'states'),
              LIMITS.dataStates,
              (k, kp) => keyText(k, kp, LIMITS.stateKey),
              (x, xp) => colour(x, xp),
            );
          if (has(d, 'from')) oneOf(d.from, at(dp, 'from'), FILL_FROM);
          if (has(d, 'invert')) bool(d.invert, at(dp, 'invert'));
        });
      }
      if (has(s, 'anim') && fields(s.anim, at(p, 'anim'), ['on', 'while', 'change', 'speed', 'color'])) {
        const ap = at(p, 'anim');
        const a = s.anim as Obj;
        if (has(a, 'on')) oneOf(a.on, at(ap, 'on'), ANIM_ON);
        if (has(a, 'while')) oneOf(a.while, at(ap, 'while'), ANIM_WHILE);
        if (has(a, 'change')) oneOf(a.change, at(ap, 'change'), ANIM_CHANGE);
        if (has(a, 'speed')) oneOf(a.speed, at(ap, 'speed'), ANIM_SPEED);
        if (has(a, 'color')) colour(a.color, at(ap, 'color'), true);
      }
      if (has(s, 'alertLook') && fields(s.alertLook, at(p, 'alertLook'), ['anim', 'border', 'mark', 'pos', 'colors'])) {
        const lp = at(p, 'alertLook');
        const l = s.alertLook as Obj;
        if (has(l, 'anim')) oneOf(l.anim, at(lp, 'anim'), ALERT_ANIM);
        if (has(l, 'border')) bool(l.border, at(lp, 'border'));
        if (has(l, 'mark')) oneOf(l.mark, at(lp, 'mark'), ALERT_MARK);
        if (has(l, 'pos')) oneOf(l.pos, at(lp, 'pos'), POS9);
        if (has(l, 'colors') && fields(l.colors, at(lp, 'colors'), SEVERITIES))
          for (const k of SEVERITIES)
            if (has(l.colors as Obj, k)) colour((l.colors as Obj)[k], at(at(lp, 'colors'), k));
      }
      if (has(s, 'gestures') && fields(s.gestures, at(p, 'gestures'), ['tap', 'hold'])) {
        const g = s.gestures as Obj;
        if (has(g, 'tap')) gesture(g.tap, at(p, 'gestures.tap'), ctls);
        if (has(g, 'hold')) gesture(g.hold, at(p, 'gestures.hold'), ctls);
      }
      if (has(s, 'pieces') && list(s.pieces, at(p, 'pieces'), LIMITS.sidePieces)) {
        const pp0 = at(p, 'pieces');
        unique(s.pieces, pp0);
        s.pieces.forEach((c, k) => {
          const cp = at(pp0, k);
          const PIECE = [
            'id',
            'control',
            'piece',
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
          ];
          if (!fields(c, cp, PIECE)) return;
          if (has(c, 'id')) id(c.id, at(cp, 'id'));
          if (has(c, 'control') && controlId(c.control, at(cp, 'control')))
            ref(c.control, at(cp, 'control'), ctls, 'control of this symbol');
          if (has(c, 'piece')) serverId(c.piece, at(cp, 'piece'));
          if (has(c, 'at')) oneOf(c.at, at(cp, 'at'), ['', ...POS8]);
          for (const k2 of ['dx', 'dy'])
            if (has(c, k2)) num(c[k2], at(cp, k2), -LIMITS.pieceOffset, LIMITS.pieceOffset, true);
          if (has(c, 'form')) pattern(c.form, at(cp, 'form'), FORM, 24);
          if (has(c, 'o')) oneOf(c.o, at(cp, 'o'), ORIENT);
          if (has(c, 'size')) oneOf(c.size, at(cp, 'size'), PIECE_SIZES);
          if (has(c, 'fine')) bool(c.fine, at(cp, 'fine'));
          if (has(c, 'w')) num(c.w, at(cp, 'w'), LIMITS.pieceWidthMin, LIMITS.pieceWidthMax, true);
          if (has(c, 'h')) num(c.h, at(cp, 'h'), LIMITS.pieceHeightMin, LIMITS.pieceHeightMax, true);
          if (has(c, 'show')) oneOf(c.show, at(cp, 'show'), PIECE_SHOW);
          if (has(c, 'vis')) oneOf(c.vis, at(cp, 'vis'), PIECE_VIS);
          if (has(c, 'zoomAt')) num(c.zoomAt, at(cp, 'zoomAt'), LIMITS.zoomAtMin, LIMITS.zoomAtMax, true);
          if (has(c, 'corners')) oneOf(c.corners, at(cp, 'corners'), CORNERS);
          if (has(c, 'relief')) oneOf(c.relief, at(cp, 'relief'), RELIEF);
          if (has(c, 'bg')) colour(c.bg, at(cp, 'bg'), true);
          if (has(c, 'fg')) colour(c.fg, at(cp, 'fg'), true);
          if (has(c, 'opacity')) num(c.opacity, at(cp, 'opacity'), LIMITS.pieceOpacityMin, 100, true);
          if (has(c, 'grow')) bool(c.grow, at(cp, 'grow'));
          if (has(c, 'locked')) bool(c.locked, at(cp, 'locked'));
          if (has(c, 'style')) oneOf(c.style, at(cp, 'style'), ['', ...STYLE_IDS]);
        });
        const seen = new Set<string>();
        s.pieces.forEach((c, k) => {
          if (!isObj(c) || typeof c.control !== 'string' || typeof c.piece !== 'string') return;
          const key = `${c.control}|${c.piece}`;
          if (seen.has(key)) add(at(at(pp0, k), 'piece'), 'duplicate', 'this piece is already beside the symbol');
          seen.add(key);
        });
      }
    });
  }

  // —— panels ——
  // Where a block is: Now has no symbol of its own; a type's panel serves every symbol of its type, so it
  // names no symbol, control or entity of a symbol, only the symbol's readings and keys; an own panel may do both.
  type Where = 'now' | 'type' | 'own';
  const TYPE_NAMES_NONE = "a type's panel serves every symbol of its type and names none";
  // the type of the panel whose blocks are being checked (null in Now, or when the own panel's type is wrong)
  let panelType: string | null = null;
  /** The keys a key may be: those of the type of the symbol it names, or of the panel's type when it names none. */
  const keysFor = (symbol: unknown): Readonly<Record<string, readonly string[]>> | null => {
    const type = typeof symbol === 'string' && symbol !== '' ? symbolTypes.get(symbol) || null : panelType;
    return type === null ? null : has(TYPE_KEYS, type) ? TYPE_KEYS[type] : {};
  };
  /** A key of a symbol (resolveKey): a word, and one of its type's keys when the type is known. */
  const typeKey = (k: string, p: string, keys: Readonly<Record<string, readonly string[]>> | null) => {
    if (keys === null || has(keys, k)) return true;
    add(p, 'enum', 'is not a key of this type');
    return false;
  };
  const panelSource = (v: unknown, p: string, where: Where) => {
    const form = sourceRef(v, p);
    if (where === 'type' && form === 'entity') add(p, 'rule', "a type's panel reads the readings of its symbol");
    if (where === 'now' && form === 'reading') add(p, 'rule', 'Now has no symbol of its own: name an entity');
  };
  const actionValue = (x: unknown, xp: string) => {
    if (typeof x === 'string') text(x, xp, 0, LIMITS.actionText);
    else if (typeof x === 'number') anyNum(x, xp);
    else add(xp, 'type', 'must be a number or text');
  };
  const ACTION_FIELDS: Record<string, string[]> = {
    scene: ['entity'],
    automation: ['entity'],
    open: ['symbol'],
    key: ['symbol', 'key'],
    service: ['entity', 'service', 'data'],
  };
  /** A shortcut's or a timer's action; `allowed` is SHORTCUT_DO or DEVICE_DO. */
  const action = (v: unknown, p: string, where: Where, allowed: readonly string[]) => {
    if (!isObj(v)) {
      add(p, 'type', 'must be an object');
      return;
    }
    if (!has(v, 'do')) {
      add(at(p, 'do'), 'required', 'is required');
      return;
    }
    if (!oneOf(v.do, at(p, 'do'), allowed)) return;
    fields(v, p, ['do', ...ACTION_FIELDS[v.do as string]]);
    if (v.do === 'scene' || v.do === 'automation') {
      const scene = v.do === 'scene';
      if (
        has(v, 'entity') &&
        entity(v.entity, at(p, 'entity')) &&
        !(scene ? SCENE : AUTOMATION).test(v.entity as string)
      )
        add(
          at(p, 'entity'),
          'rule',
          scene ? 'a scene shortcut needs a scene' : 'an automation shortcut needs an automation',
        );
    } else if (v.do === 'open') {
      const ok = has(v, 'symbol') && symbolId(v.symbol, at(p, 'symbol'), true);
      if (ok) ref(v.symbol, at(p, 'symbol'), symbolIds, 'symbol');
      if (where === 'type') add(at(p, 'do'), 'rule', TYPE_NAMES_NONE);
      else if (ok && v.symbol === '') add(at(p, 'symbol'), 'rule', 'opening needs a symbol');
    } else if (v.do === 'key') {
      const ok = has(v, 'symbol') && symbolId(v.symbol, at(p, 'symbol'), true);
      if (ok) ref(v.symbol, at(p, 'symbol'), symbolIds, 'symbol');
      if (has(v, 'key') && pattern(v.key, at(p, 'key'), KEY, 32))
        typeKey(v.key as string, at(p, 'key'), keysFor(v.symbol));
      if (ok && where === 'type' && v.symbol !== '') add(at(p, 'symbol'), 'rule', TYPE_NAMES_NONE);
      if (ok && where === 'now' && v.symbol === '') add(at(p, 'symbol'), 'rule', 'in Now a key names its symbol');
    } else {
      const okE = has(v, 'entity') && entity(v.entity, at(p, 'entity'));
      const okS = has(v, 'service') && pattern(v.service, at(p, 'service'), SERVICE, LIMITS.service);
      if (has(v, 'data'))
        map(
          v.data,
          at(p, 'data'),
          LIMITS.actionData,
          (k, kp) => {
            if ((ACTION_DATA_KEYS as readonly string[]).includes(k)) return true;
            add(kp, 'enum', `must be one of: ${ACTION_DATA_KEYS.join(', ')}`);
            return false;
          },
          actionValue,
        );
      if (okE && okS && (v.entity as string).startsWith('button.') && v.service !== 'press')
        add(at(p, 'service'), 'rule', 'a button can only be pressed');
      if (where === 'type') add(at(p, 'do'), 'rule', TYPE_NAMES_NONE);
    }
  };
  const timerShortcut = (v: unknown, p: string, where: Where) => {
    if (!fields(v, p, ['minutes', 'action'])) return;
    if (has(v, 'minutes')) num(v.minutes, at(p, 'minutes'), 1, LIMITS.minutesMax, true);
    if (has(v, 'action')) action(v.action, at(p, 'action'), where, DEVICE_DO);
  };
  const BLOCK_FIELDS: Record<BlockType, { required: string[]; optional?: string[] }> = {
    hero: { required: ['scene', 'source', 'read', 'win', 'winSide', 'land', 'time', 'fabric'] },
    tiles: { required: ['items'] },
    chart: { required: ['source', 'period', 'style', 'color'] },
    energy: { required: ['source'] },
    controls: { required: ['symbol', 'control', 'mode', 'keys', 'names', 'icons', 'icon'] },
    switches: { required: ['items'] },
    alerts: { required: ['scope', 'space', 'max'] },
    on: { required: ['space', 'allOff'] },
    shortcuts: { required: ['items'] },
    autos: { required: ['switches'] },
    timers: { required: ['shortcuts', 'other'] },
    readings: { required: ['symbol', 'open'] },
    log: { required: ['symbol'] },
  };
  const COMMON = ['id', 'type', 'title', 'size', 'show'];
  const blocks = (v: unknown, p: string, where: Where) => {
    if (!list(v, p, LIMITS.blocks)) return;
    unique(v, p);
    v.forEach((b, i) => {
      const bp = at(p, i);
      if (!isObj(b)) {
        add(bp, 'type', 'must be an object');
        return;
      }
      const typeOk = has(b, 'type') && oneOf(b.type, at(bp, 'type'), BLOCK_TYPES);
      if (!typeOk) {
        if (!has(b, 'type')) add(at(bp, 'type'), 'required', 'is required');
        return;
      }
      const t = b.type as BlockType;
      const spec = BLOCK_FIELDS[t];
      fields(b, bp, [...COMMON, ...spec.required], spec.optional || []);
      if (has(b, 'id')) id(b.id, at(bp, 'id'));
      if (has(b, 'title')) text(b.title, at(bp, 'title'), 0, LIMITS.shortName);
      if (has(b, 'size')) oneOf(b.size, at(bp, 'size'), BLOCK_SIZES);
      if (has(b, 'show')) bool(b.show, at(bp, 'show'));
      const items = (max: number, each: (x: Obj, xp: string) => void, keys: string[]) => {
        if (!has(b, 'items') || !list(b.items, at(bp, 'items'), max)) return;
        b.items.forEach((x, k) => {
          const xp = at(at(bp, 'items'), k);
          if (fields(x, xp, keys)) each(x, xp);
        });
      };
      if (t === 'hero') {
        if (has(b, 'scene')) oneOf(b.scene, at(bp, 'scene'), SCENES);
        if (has(b, 'source')) {
          if (b.source !== null) panelSource(b.source, at(bp, 'source'), where);
          else if (where === 'now') add(at(bp, 'source'), 'rule', 'in Now a scene names what it shows');
        }
        if (has(b, 'read') && b.read !== null) panelSource(b.read, at(bp, 'read'), where);
        if (has(b, 'win')) oneOf(b.win, at(bp, 'win'), WINDOWS);
        if (has(b, 'winSide')) oneOf(b.winSide, at(bp, 'winSide'), WINDOW_SIDES);
        if (has(b, 'land')) oneOf(b.land, at(bp, 'land'), LANDS);
        if (has(b, 'time')) oneOf(b.time, at(bp, 'time'), SKIES);
        if (has(b, 'fabric')) colour(b.fabric, at(bp, 'fabric'), true);
      } else if (t === 'tiles') {
        items(
          LIMITS.tileItems,
          (x, xp) => {
            if (has(x, 'name')) text(x.name, at(xp, 'name'), 0, LIMITS.itemName);
            if (has(x, 'source')) panelSource(x.source, at(xp, 'source'), where);
            if (has(x, 'sub') && x.sub !== null) panelSource(x.sub, at(xp, 'sub'), where);
          },
          ['name', 'source', 'sub'],
        );
      } else if (t === 'chart') {
        if (has(b, 'source')) panelSource(b.source, at(bp, 'source'), where);
        if (has(b, 'period')) oneOf(b.period, at(bp, 'period'), PERIODS);
        if (has(b, 'style')) oneOf(b.style, at(bp, 'style'), CHART_STYLES);
        if (has(b, 'color')) colour(b.color, at(bp, 'color'));
      } else if (t === 'energy') {
        if (has(b, 'source')) panelSource(b.source, at(bp, 'source'), where);
      } else if (t === 'controls') {
        const okS = has(b, 'symbol') && symbolId(b.symbol, at(bp, 'symbol'), true);
        if (okS) ref(b.symbol, at(bp, 'symbol'), symbolIds, 'symbol');
        const okC = has(b, 'control') && controlId(b.control, at(bp, 'control'), true);
        if (where === 'type') {
          if (okS && b.symbol !== '') add(at(bp, 'symbol'), 'rule', TYPE_NAMES_NONE);
          if (okC && b.control !== '') add(at(bp, 'control'), 'rule', TYPE_NAMES_NONE);
        } else if (okS && okC) {
          if (b.symbol !== '' && b.control !== '')
            add(bp, 'rule', 'a control block shows a symbol or a control, not both');
          else if (where === 'now' && b.symbol === '' && b.control === '')
            add(bp, 'rule', 'in Now a control block names its symbol or control');
        }
        // the keys are buttons of the control the block names, or else keys of the symbol (resolveKey)
        const named = okC && b.control !== '';
        const keyRe = named ? SERVER_ID : KEY;
        const keys = named ? null : keysFor(b.symbol);
        const keyOk = (k: string, kp: string) => keyPattern(k, kp, keyRe) && typeKey(k, kp, keys);
        if (has(b, 'mode')) oneOf(b.mode, at(bp, 'mode'), CONTROL_MODES);
        if (has(b, 'keys') && b.keys !== null && list(b.keys, at(bp, 'keys'), LIMITS.blockKeys)) {
          b.keys.forEach((k, j) => {
            const kp = at(at(bp, 'keys'), j);
            if (pattern(k, kp, keyRe, named ? 64 : 32)) typeKey(k as string, kp, keys);
          });
          uniqueStrings(b.keys, at(bp, 'keys'));
        }
        if (has(b, 'names'))
          map(b.names, at(bp, 'names'), LIMITS.blockKeys, keyOk, (x, xp) => text(x, xp, 0, LIMITS.itemName));
        if (has(b, 'icons')) map(b.icons, at(bp, 'icons'), LIMITS.blockKeys, keyOk, (x, xp) => icon(x, xp));
        if (has(b, 'icon')) icon(b.icon, at(bp, 'icon'), true);
      } else if (t === 'switches') {
        items(
          LIMITS.blockItems,
          (x, xp) => {
            if (has(x, 'name')) text(x.name, at(xp, 'name'), 0, LIMITS.itemName);
            if (has(x, 'source')) panelSource(x.source, at(xp, 'source'), where);
            if (has(x, 'icon')) icon(x.icon, at(xp, 'icon'), true);
          },
          ['name', 'source', 'icon'],
        );
      } else if (t === 'alerts') {
        if (has(b, 'scope')) oneOf(b.scope, at(bp, 'scope'), ALERT_SCOPES);
        if (has(b, 'space') && pattern(b.space, at(bp, 'space'), ID, 64, true))
          ref(b.space, at(bp, 'space'), spaceIds, 'space');
        if (has(b, 'max')) num(b.max, at(bp, 'max'), 1, LIMITS.alertsMax, true);
      } else if (t === 'on') {
        if (has(b, 'space') && pattern(b.space, at(bp, 'space'), ID, 64, true))
          ref(b.space, at(bp, 'space'), spaceIds, 'space');
        if (has(b, 'allOff')) bool(b.allOff, at(bp, 'allOff'));
      } else if (t === 'shortcuts') {
        items(
          LIMITS.blockItems,
          (x, xp) => {
            if (has(x, 'name')) text(x.name, at(xp, 'name'), 0, LIMITS.itemName);
            if (has(x, 'icon')) icon(x.icon, at(xp, 'icon'), true);
            if (has(x, 'action')) action(x.action, at(xp, 'action'), where, SHORTCUT_DO);
          },
          ['name', 'icon', 'action'],
        );
      } else if (t === 'autos') {
        if (has(b, 'switches')) bool(b.switches, at(bp, 'switches'));
      } else if (t === 'timers') {
        if (has(b, 'shortcuts') && list(b.shortcuts, at(bp, 'shortcuts'), LIMITS.timerShortcuts))
          b.shortcuts.forEach((x, k) => timerShortcut(x, at(at(bp, 'shortcuts'), k), where));
        if (has(b, 'other')) bool(b.other, at(bp, 'other'));
      } else if (t === 'readings' || t === 'log') {
        const ok = has(b, 'symbol') && symbolId(b.symbol, at(bp, 'symbol'), true);
        if (ok) ref(b.symbol, at(bp, 'symbol'), symbolIds, 'symbol');
        if (ok && where === 'type' && b.symbol !== '') add(at(bp, 'symbol'), 'rule', TYPE_NAMES_NONE);
        if (ok && where === 'now' && b.symbol === '')
          add(at(bp, 'symbol'), 'rule', 'in Now this block names its symbol');
        if (t === 'readings' && has(b, 'open')) bool(b.open, at(bp, 'open'));
      }
    });
  };
  if (has(doc, 'panels') && fields(doc.panels, 'panels', ['now', 'types', 'own'])) {
    const panels = doc.panels;
    if (has(panels, 'now') && fields(panels.now, 'panels.now', ['followSpace', 'blocks'])) {
      const now = panels.now as Obj;
      if (has(now, 'followSpace')) bool(now.followSpace, 'panels.now.followSpace');
      panelType = null;
      if (has(now, 'blocks')) blocks(now.blocks, 'panels.now.blocks', 'now');
    }
    if (has(panels, 'types'))
      map(
        panels.types,
        'panels.types',
        SYMBOL_TYPE_IDS.length,
        (k, kp) => {
          if (!(SYMBOL_TYPE_IDS as readonly string[]).includes(k)) {
            add(kp, 'enum', 'is not a symbol type');
            return false;
          }
          panelType = k; // the panel checked next
          return true;
        },
        (x, xp) => {
          if (fields(x, xp, ['blocks']) && has(x, 'blocks')) blocks(x.blocks, at(xp, 'blocks'), 'type');
        },
      );
    if (has(panels, 'own') && list(panels.own, 'panels.own', LIMITS.ownPanels)) {
      unique(panels.own, 'panels.own');
      panels.own.forEach((o, i) => {
        const op = at('panels.own', i);
        if (!fields(o, op, ['id', 'name', 'type', 'blocks'])) return;
        if (has(o, 'id')) id(o.id, at(op, 'id'));
        if (has(o, 'name')) text(o.name, at(op, 'name'), 0, LIMITS.shortName);
        const okType = has(o, 'type') && oneOf(o.type, at(op, 'type'), SYMBOL_TYPE_IDS);
        panelType = okType ? (o.type as string) : null;
        if (has(o, 'blocks')) blocks(o.blocks, at(op, 'blocks'), 'own');
      });
    }
  }

  // —— alerts ——
  if (has(doc, 'alerts') && fields(doc.alerts, 'alerts', ['general', 'phones', 'rules'])) {
    const al = doc.alerts;
    if (has(al, 'general') && fields(al.general, 'alerts.general', ['offline', 'battery'])) {
      const g = al.general as Obj;
      if (has(g, 'offline') && fields(g.offline, 'alerts.general.offline', ['on', 'minutes'])) {
        const o = g.offline as Obj;
        if (has(o, 'on')) bool(o.on, 'alerts.general.offline.on');
        if (has(o, 'minutes')) num(o.minutes, 'alerts.general.offline.minutes', 1, LIMITS.minutesMax, true);
      }
      if (has(g, 'battery') && fields(g.battery, 'alerts.general.battery', ['on', 'below'])) {
        const o = g.battery as Obj;
        if (has(o, 'on')) bool(o.on, 'alerts.general.battery.on');
        if (has(o, 'below')) num(o.below, 'alerts.general.battery.below', 1, 100, true);
      }
    }
    if (has(al, 'phones') && list(al.phones, 'alerts.phones', LIMITS.phones)) {
      al.phones.forEach((x, i) => pattern(x, at('alerts.phones', i), NOTIFY, LIMITS.entity));
      uniqueStrings(al.phones, 'alerts.phones');
    }
    if (has(al, 'rules') && list(al.rules, 'alerts.rules', LIMITS.rules)) {
      unique(al.rules, 'alerts.rules');
      al.rules.forEach((r, i) => {
        const rp = at('alerts.rules', i);
        const RULE = ['id', 'symbol', 'name', 'source', 'op', 'value', 'minutes', 'severity', 'notify', 'on'];
        if (!fields(r, rp, RULE)) return;
        if (has(r, 'id')) id(r.id, at(rp, 'id'));
        if (has(r, 'symbol') && symbolId(r.symbol, at(rp, 'symbol')))
          ref(r.symbol, at(rp, 'symbol'), symbolIds, 'symbol');
        if (has(r, 'name')) text(r.name, at(rp, 'name'), 1, LIMITS.name);
        if (has(r, 'source')) {
          const sp = at(rp, 'source');
          const form = sourceRef(r.source, sp);
          if (form === 'entity') add(sp, 'rule', 'a rule watches one of the readings of its symbol');
          else if (form === 'reading' && typeof r.symbol === 'string')
            readingRef((r.source as Obj).reading, at(sp, 'reading'), readingIdsOf.get(r.symbol));
        }
        const okOp = has(r, 'op') && oneOf(r.op, at(rp, 'op'), RULE_OPS);
        if (has(r, 'value')) {
          const vp = at(rp, 'value');
          if (typeof r.value === 'string') {
            if (text(r.value, vp, 1, LIMITS.ruleText) && okOp && (r.op === '>' || r.op === '<'))
              add(vp, 'rule', 'above and below compare numbers');
          } else anyNum(r.value, vp);
        }
        if (has(r, 'minutes')) num(r.minutes, at(rp, 'minutes'), 0, LIMITS.minutesMax, true);
        if (has(r, 'severity')) oneOf(r.severity, at(rp, 'severity'), SEVERITIES);
        if (has(r, 'notify')) bool(r.notify, at(rp, 'notify'));
        if (has(r, 'on')) bool(r.on, at(rp, 'on'));
      });
    }
  }

  // —— Now: the starred automations ——
  if (has(doc, 'automationsInNow') && list(doc.automationsInNow, 'automationsInNow', LIMITS.automationsInNow)) {
    doc.automationsInNow.forEach((x, i) => pattern(x, at('automationsInNow', i), AUTOMATION, LIMITS.entity));
    uniqueStrings(doc.automationsInNow, 'automationsInNow');
  }

  // —— settings ——
  if (has(doc, 'settings') && fields(doc.settings, 'settings', ['initialView', 'size', 'palette'])) {
    const st = doc.settings;
    if (
      has(st, 'initialView') &&
      st.initialView !== null &&
      fields(st.initialView, 'settings.initialView', ['space', 'zoom'])
    ) {
      const v = st.initialView as Obj;
      if (has(v, 'space') && pattern(v.space, 'settings.initialView.space', ID, 64, true))
        ref(v.space, 'settings.initialView.space', spaceIds, 'space');
      if (has(v, 'zoom')) num(v.zoom, 'settings.initialView.zoom', LIMITS.zoomMin, LIMITS.zoomMax);
    }
    if (has(st, 'size') && fields(st.size, 'settings.size', ['grow', 'whole', 'space', 'min', 'max'])) {
      const z = st.size as Obj;
      if (has(z, 'grow')) bool(z.grow, 'settings.size.grow');
      const ok: Record<string, boolean> = {};
      for (const k of ['whole', 'space', 'min', 'max'])
        ok[k] = has(z, k) && num(z[k], `settings.size.${k}`, LIMITS.symbolScaleMin, LIMITS.symbolScaleMax);
      if (ok.min && ok.max && (z.min as number) > (z.max as number))
        add('settings.size.max', 'rule', 'must not be below the minimum');
    }
    if (has(st, 'palette') && list(st.palette, 'settings.palette', LIMITS.palette)) {
      st.palette.forEach((c, i) => colour(c, at('settings.palette', i)));
      uniqueStrings(
        st.palette.map(c => (typeof c === 'string' ? c.toUpperCase() : c)),
        'settings.palette',
      );
    }
  }
}
