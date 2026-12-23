// Builders for app-schema fixtures: each returns a complete, valid part of a home document with the
// defaults the mockup gives a new one (docs/app-schema.md). `sizeHome()` builds valid/size.json:
//   node tests/fixtures/app-schema/make.mjs   rewrites valid/size.json
// tests/model/app-schema.test.mjs checks that the file still equals what this script builds.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ANIM = {
  ac: ['ripple', 'waves'],
  tv: ['soft', 'glow'],
  light: ['flash', 'glow'],
  fan: ['pop', 'spin'],
  robot: ['pop', 'breathe'],
  cover: ['soft', 'none'],
};

/** An invented image reference: the hash of a made-up name. */
export const image = (name, w, h, format = 'png') => ({
  scope: 'plan',
  sha256: createHash('sha256').update(name).digest('hex'),
  format,
  w,
  h,
});

export const background = (id, name, light, dark, extra = {}) => ({
  id,
  name,
  light,
  dark,
  fit: { scale: 100, x: 0, y: 0, rotate: 0 },
  color: '#F4F1EA',
  ...extra,
});

/** A share of the plan as the interface writes it: rounded to 5 decimals. */
export const share = x => Math.round(x * 1e5) / 1e5;

/** A rectangle zone in shares of the plan. */
export const rect = (x, y, w, h) => [
  [
    [share(x), share(y)],
    [share(x + w), share(y)],
    [share(x + w), share(y + h)],
    [share(x), share(y + h)],
  ],
];

export const space = (id, name, icon, zone, area = '') => ({ id, name, icon, zone, area });

export const gesture = (extra = {}) => ({
  do: '',
  path: '',
  url: '',
  mobile: '',
  fallback: 'more-info',
  control: '',
  piece: '',
  options: [],
  ...extra,
});

export const data = (id, show, entity, extra = {}) => ({
  id,
  show,
  source: { entity, attribute: '' },
  visible: true,
  pos: 'ne',
  icon: '',
  label: '',
  decimals: 0,
  unit: true,
  size: 'm',
  colorMode: 'fixed',
  color: '#1F2A24',
  empty: '#E3E7E1',
  min: 0,
  max: 100,
  width: 'm',
  ranges: [],
  states: {},
  from: 'b',
  invert: false,
  ...extra,
});

export const sidePiece = (id, control, piece, extra = {}) => ({
  id,
  control,
  piece,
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
  opacity: 100,
  grow: true,
  locked: false,
  style: '',
  ...extra,
});

/** Letters that are not a letter and an accent, as the letters they are written with (`Straße` → `Strasse`). */
const LETTERS = {
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
  ø: 'o',
  Ø: 'O',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ð: 'd',
  Ð: 'D',
  þ: 'th',
  Þ: 'TH',
  ı: 'i',
  ħ: 'h',
  Ħ: 'H',
};
/** A text without its accents, `Ø`, `ł`, `ß`… written with plain letters. */
const plain = text =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[ßæÆœŒøØłŁđĐðÐþÞıħĦ]/g, c => LETTERS[c]);

/**
 * A reading id from a word (docs/app-schema.md, «Readings»): accents dropped (`Température` →
 * `temperature`) and `ß`, `ø`, `ł`… written with plain letters (`Straße` → `strasse`); a new word starts at a capital after a lowercase letter or a digit (`batteryLevel` →
 * `battery_level`) and at the last capital of a run before a lowercase letter (`HTTPServer` → `http_server`);
 * lowercase; every run of other characters → `_`, none first or last; `value` if nothing is left, `r_` before
 * a leading digit, 40 characters at most.
 */
export const readingId = word => {
  const snake = plain(word)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const id = !snake ? 'value' : /^[a-z]/.test(snake) ? snake : `r_${snake}`;
  return id.slice(0, 40).replace(/_+$/, '');
};

/**
 * The readings a new symbol offers, one per entity: the main entity is `state` (its class stays in its HA
 * information), except a main `sensor.*` with a device class, which is its class (a climate's temperature and
 * humidity read `temperature` and `humidity` whichever comes first); another entity is its HA device class,
 * else its translation key, else its object id without the device's prefix (here the main entity's object id:
 * `sensor.unit_1_temperature` → `temperature`); only the main entity is ever `state`: another that would be
 * takes `<domain>_state` (`sensor.washer_state` → `sensor_state`); `_2`, `_3`… for a second one of a kind.
 * `info` gives `device_class` and `translation_key` by entity.
 */
export const readingsOf = (entities, info = {}) => {
  const seen = new Set();
  const prefix = entities.length ? `${entities[0].split('.')[1]}_` : '';
  return entities.map((entity, k) => {
    const object = entity.split('.')[1];
    const { device_class: deviceClass, translation_key: translationKey } = info[entity] || {};
    const rest = object.startsWith(prefix) && object.length > prefix.length ? object.slice(prefix.length) : object;
    const main = k === 0 && !(entity.startsWith('sensor.') && deviceClass);
    let base = readingId(main ? 'state' : deviceClass || translationKey || rest);
    if (k > 0 && base === 'state') base = readingId(`${entity.split('.')[0]}_state`);
    let id = base;
    for (let n = 2; seen.has(id); n++) id = `${base.slice(0, 40 - `_${n}`.length).replace(/_+$/, '')}_${n}`;
    seen.add(id);
    return { id, entity, attribute: '' };
  });
};

/** An attribute reading's id: the attribute's name as a reading id; `state` is the main entity's only. */
export const attributeReadingId = (entity, attribute) => {
  const id = readingId(attribute);
  return id === 'state' ? readingId(`${entity.split('.')[0]}_state`) : id;
};

/**
 * A new symbol's id (docs/app-schema.md, «The symbol's id»): the main entity's object id, else the name in
 * lowercase without accents (`ß`, `ø`, `ł`… in plain letters), spaces as `-`, every other character outside
 * `a-z`, `0-9`, `_`, `-` dropped; no `-` or `_` first or last; cut to 64; `symbol` if nothing is left; then
 * `-2`, `-3`… if taken, the id cut to leave room for it (64 in all).
 */
export const symbolId = (entity, name, taken = new Set()) => {
  const raw = entity ? entity.split('.')[1] : plain(name).toLowerCase().replace(/\s/g, '-');
  const base =
    raw
      .replace(/[^a-z0-9_-]/g, '')
      .replace(/^[-_]+/, '')
      .slice(0, 64)
      .replace(/[-_]+$/, '') || 'symbol';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base.slice(0, 64 - `-${n}`.length).replace(/[-_]+$/, '')}-${n}`;
  return id;
};

/**
 * A symbol with the defaults of a new one. `entities[0]` is the main entity and the state source;
 * every entity is offered as a reading.
 */
export function symbol(id, type, name, icon, spaceId, x, y, extra = {}) {
  const entities = extra.entities || [];
  const [on, whileOn] = ANIM[type] || ['none', 'none'];
  return {
    id,
    type,
    name,
    icon,
    space: spaceId,
    position: { x, y },
    mobility: 'fixed',
    infra: false,
    panel: '',
    entities,
    haDevices: [],
    controls: [],
    standalone: false,
    readings: readingsOf(entities),
    stateSource: { entity: entities[0] || '', attribute: '', readingType: 'reported', sensor: '', threshold: 10 },
    modules: ['device', 'indicators', 'rules', 'gestures', 'anim', 'controls'],
    look: { scale: 100, roomScale: 160, opacity: 100, shape: '', color: '', style: '' },
    data: [],
    anim: { on, while: whileOn, change: 'pulse', speed: 'n', color: '' },
    alertLook: {
      anim: 'halo',
      border: false,
      mark: 'number',
      pos: 'nw',
      colors: { info: '#4F8FBF', warn: '#D98B1F', crit: '#D0453A' },
    },
    gestures: { tap: gesture(), hold: gesture() },
    pieces: [],
    ...extra,
  };
}

const BLOCK = {
  hero: {
    scene: 'window',
    source: null,
    read: null,
    win: 'roller',
    winSide: 'l',
    land: 'garden',
    time: 'auto',
    fabric: '',
  },
  tiles: { items: [] },
  chart: { source: { reading: 'state' }, period: '24h', style: 'line', color: '#4F7A5A' },
  energy: { source: { reading: 'state' } },
  controls: { symbol: '', control: '', mode: 'full', keys: null, names: {}, icons: {}, icon: '' },
  switches: { items: [] },
  alerts: { scope: 'all', space: '', max: 5 },
  on: { space: '', allOff: true },
  shortcuts: { items: [] },
  autos: { switches: true },
  timers: { shortcuts: [], other: true },
  readings: { symbol: '', open: false },
  log: { symbol: '' },
};
export const block = (id, type, extra = {}) => ({
  id,
  type,
  title: '',
  size: 'full',
  show: true,
  ...BLOCK[type],
  ...extra,
});

export const emptyHome = (id, name) => ({
  schemaVersion: 1,
  id,
  name,
  plan: { size: { w: 1200, h: 800 }, backgrounds: [], active: '' },
  spaces: [],
  symbols: [],
  panels: { now: { followSpace: false, blocks: [] }, types: {}, own: [] },
  alerts: {
    general: { offline: { on: true, minutes: 10 }, battery: { on: true, below: 15 } },
    phones: [],
    rules: [],
  },
  automationsInNow: [],
  settings: {
    initialView: null,
    size: { grow: true, whole: 100, space: 160, min: 60, max: 200 },
    palette: [],
  },
});

const SCENES = ['fan', 'light', 'ac', 'purifier', 'plant', 'tv', 'robot'];
const KEYED = ['ac', 'tv', 'light', 'fan', 'robot', 'cover', 'purifier'];
const TYPES = [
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
];
const ICONS = {
  ac: 'ac',
  tv: 'tv',
  light: 'bulb',
  fan: 'fan',
  robot: 'robot',
  cover: 'curtain',
  purifier: 'wind',
  plant: 'leaf',
  energy: 'meter',
  fridge: 'fridge',
  door: 'door',
  climate: 'thermo',
};
const DOMAIN = {
  ac: 'climate',
  tv: 'media_player',
  light: 'light',
  fan: 'fan',
  robot: 'vacuum',
  cover: 'cover',
  purifier: 'fan',
  plant: 'plant',
  energy: 'sensor',
  fridge: 'sensor',
  door: 'binary_sensor',
  climate: 'sensor',
};

/**
 * The size test: 25 spaces, 40 symbols and 10 own panels, every symbol as full as the limits of one
 * Ficha allow in practice (6 data items, 2 side pieces, alerts and gestures). Must stay well under 3 MB.
 */
export function sizeHome() {
  const home = emptyHome('size-test', 'Size test');
  home.plan.size = { w: 4000, h: 2500 };
  home.plan.backgrounds = [
    background('floor-1', 'Floor 1', image('size floor 1 light', 4000, 2500), image('size floor 1 dark', 4000, 2500)),
    background('floor-2', 'Floor 2', image('size floor 2 light', 4000, 2500, 'svg'), null),
  ];
  home.plan.active = 'floor-1';
  for (let i = 0; i < 25; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const zone = [
      [
        [col * 0.2, row * 0.2],
        [col * 0.2 + 0.19, row * 0.2],
        [col * 0.2 + 0.19, row * 0.2 + 0.12],
        [col * 0.2 + 0.1, row * 0.2 + 0.12],
        [col * 0.2 + 0.1, row * 0.2 + 0.19],
        [col * 0.2, row * 0.2 + 0.19],
      ].map(point => point.map(share)),
    ];
    home.spaces.push(space(`space-${i + 1}`, `Space ${i + 1}`, 'room', zone, `area_${i + 1}`));
  }
  for (let i = 0; i < 40; i++) {
    const type = TYPES[i % TYPES.length];
    const n = i + 1;
    const main = `${DOMAIN[type]}.unit_${n}`;
    const entities = [main, `sensor.unit_${n}_temperature`, `sensor.unit_${n}_humidity`, `sensor.unit_${n}_power`];
    const hasControl = ['ac', 'tv', 'fan', 'cover', 'light', 'purifier'].includes(type);
    const control = `${['ac', 'tv'].includes(type) ? 'ir' : 'rf'}:remote-${n}`;
    const s = symbol(
      `unit-${n}`,
      type,
      `Unit ${n}`,
      ICONS[type],
      `space-${(i % 25) + 1}`,
      ((i % 8) + 0.5) / 8,
      (Math.floor(i / 8) + 0.5) / 5,
      {
        entities,
        haDevices: [`device${n}`],
        controls: hasControl ? [control] : [],
      },
    );
    s.data = [
      data('temp', 'text', entities[1], { pos: 'c', decimals: 1, label: 'Temp' }),
      data('humidity', 'badge', entities[2], { pos: 'se' }),
      data('power-ring', 'ring', entities[3], {
        colorMode: 'ranges',
        max: 2000,
        ranges: [
          { from: 0, to: 500, color: '#3F8F5F' },
          { from: 500, to: 2000, color: '#D0453A' },
        ],
      }),
      data('state-led', 'led', main, {
        pos: 'sw',
        colorMode: 'state',
        states: { on: '#3F8F5F', off: '#9AA59F', unavailable: '#D0453A' },
      }),
      data('level', 'fill', entities[2], { from: 't' }),
      data('edge', 'border', entities[1], { source: { reading: 'temperature' }, min: 15, max: 35 }),
    ];
    s.gestures.hold = gesture({
      do: '@choose',
      options: [
        { label: 'Full control', do: '', path: '', url: '' },
        { label: 'HA info', do: '@more-info', path: '', url: '' },
        { label: 'History', do: '@navigate', path: '/history', url: '' },
      ],
    });
    if (hasControl) {
      s.pieces = [
        sidePiece('side-power', control, 'power', { at: 'e', dx: 48, dy: 0 }),
        sidePiece('side-level', control, 'level', { at: 's', form: 'fader', show: 'iconValue', vis: 'zoom', w: 160 }),
      ];
      s.gestures.tap = gesture({ do: '@piece', control, piece: 'power' });
    }
    if (i % 10 === 0) s.panel = `own-${i / 10 + 1}`;
    home.symbols.push(s);
    home.alerts.rules.push({
      id: `hot-${n}`,
      symbol: `unit-${n}`,
      name: `Unit ${n} too warm`,
      source: { reading: 'temperature' },
      op: '>',
      value: 30,
      minutes: 15,
      severity: 'warn',
      notify: i % 2 === 0,
      on: true,
    });
  }
  // template blocks have fixed ids `t-<type>` (docs/app-schema.md, «Panels»)
  const typed = type => [
    block('t-hero', 'hero', { scene: SCENES.includes(type) ? type : 'window' }),
    block('t-controls', 'controls'),
    block('t-chart', 'chart', { source: { reading: 'temperature' }, period: '7d' }),
    block('t-tiles', 'tiles', {
      size: 'half',
      items: [{ name: 'Humidity', source: { reading: 'humidity' }, sub: { reading: 'power' } }],
    }),
    block('t-timers', 'timers', {
      size: 'half',
      // only the types with keys (TYPE_KEYS in schema.ts) have an «off»
      shortcuts: KEYED.includes(type) ? [{ minutes: 30, action: { do: 'key', symbol: '', key: 'off' } }] : [],
    }),
    block('t-readings', 'readings', { size: 'half' }),
    block('t-log', 'log', { size: 'half' }),
  ];
  for (const type of TYPES) home.panels.types[type] = { blocks: typed(type) };
  for (let k = 0; k < 10; k++) {
    const type = TYPES[(k * 10) % TYPES.length];
    home.panels.own.push({ id: `own-${k + 1}`, name: `Own panel ${k + 1}`, type, blocks: typed(type) });
  }
  home.panels.now = {
    followSpace: true,
    blocks: [
      block('t-alerts', 'alerts'),
      block('t-on', 'on'),
      block('t-autos', 'autos'),
      block('t-timers', 'timers', {
        shortcuts: [{ minutes: 30, action: { do: 'key', symbol: 'unit-1', key: 'off' } }],
      }),
      block('t-shortcuts', 'shortcuts', {
        items: Array.from({ length: 12 }, (_, k) => ({
          name: `Shortcut ${k + 1}`,
          icon: 'star',
          action: { do: 'open', symbol: `unit-${k + 1}` },
        })),
      }),
    ],
  };
  home.automationsInNow = Array.from({ length: 20 }, (_, k) => `automation.routine_${k + 1}`);
  home.settings.palette = ['#2F6F8F', '#7A4F9A', '#C46A3C'];
  return home;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = new URL('./valid/size.json', import.meta.url);
  writeFileSync(out, JSON.stringify(sizeHome()) + '\n');
  console.log('wrote', fileURLToPath(out));
}
