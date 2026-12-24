// Builders for app-schema fixtures: each returns a complete, valid part of a home document with the
// defaults the mockup gives a new one (docs/app-schema.md). `sizeHome()` builds valid/size.json and `fullHome()`
// valid/full.json:
//   node tests/fixtures/app-schema/make.mjs   rewrites both
// tests/model/app-schema.test.mjs checks that the files still equal what this script builds.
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

/** The entry of a list for the n-th thing: goes round, so every entry is used once there are enough things. */
const turn = (list, n) => list[n % list.length];
const COLOURS = ['#0B1C2D', '#a1b2c3', '#FFFFFF', '#000000'];
const POS = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'];
const STYLES = ['', 'normal', 'digital', 'retro', 'color', 'glass'];

/**
 * The home that uses everything: every field, every value of every list of allowed values, and the values that
 * look like nothing (`''`, `0`, `false`, `null`, an empty list or map) where the schema takes them. Lists and maps
 * are in no order on purpose, names hold accents, an emoji and spaces at their ends, and what the schema checks by
 * shape only names things that do not exist (an icon, a form, a control, a service). Saving it and reading it back
 * must change none of it (test_app_homes.py). It makes no sense as a home.
 */
export function fullHome() {
  const home = emptyHome('full', ' Casa 🏡 de Ñandú ');
  home.plan = {
    size: { w: 100, h: 20000 },
    backgrounds: [
      background('z-last', 'Zeta', image('full z', 16384, 1, 'svg'), null),
      background('b', 'Bajo cero', null, image('full b', 1, 16384, 'jpg'), {
        fit: { scale: 50, x: -1, y: 1, rotate: 90 },
        color: '#ffffff',
      }),
      background('a', 'Alfa', image('full a light', 640, 480), image('full a dark', 640, 480, 'svg'), {
        fit: { scale: 200, x: 0.123456789, y: -0.000001, rotate: 180 },
      }),
      background('10', '10', image('full 10', 1, 1), null, { fit: { scale: 99.5, x: 0, y: 0, rotate: 270 } }),
    ],
    active: 'b',
  };
  home.spaces = [
    space('sala-2', ' Sala ', 'room', [...rect(0, 0, 1, 0.5), ...rect(0.33333, 0.1, 0.00001, 0.2)], 'living_room'),
    space('0', '0', 'anIconNobodyDrew', null, ''),
    space('cocina', 'Cocina ☕', 'kitchen', rect(0.5, 0.5, 0.49999, 0.5), 'living_room'),
  ];

  const LAMPS = ['rf:lamp', 'ir:lamp', 'hm:lamp'];
  const DO = ['', '@screen', '@more-info', '@navigate', '@url', '@choose', '@none', '@piece'];
  const SHOW = ['iconColor', 'led', 'border', 'fill', 'ring', 'badge', 'text'];
  const MODS = ['controls', 'anim', 'gestures', 'rules', 'indicators', 'device'];
  const options = [
    { label: '', do: '', path: '', url: '' },
    { label: 'Página', do: '@navigate', path: '/lovelace/0?x=1#y', url: '' },
    { label: 'Pantalla', do: '@screen', path: '', url: '' },
    { label: 'Más', do: '@more-info', path: '/kept', url: 'https://kept.example' },
    { label: 'Enlace', do: '@url', path: '', url: 'https://example.org/' },
  ];
  const act = (kind, control, piece) =>
    gesture({
      do: kind,
      path: kind === '@navigate' ? '/' : '',
      url: kind === '@url' ? 'https://example.org/a%20b?c=1' : '',
      mobile: kind === '@url' ? 'exampleapp://open/1' : '',
      fallback: turn(['', 'more-info', 'screen', 'panel'], DO.indexOf(kind)),
      control: kind === '@piece' ? control : '',
      piece: kind === '@piece' ? piece : '',
      // four at most: the first four, or the last two
      options: kind !== '@choose' ? [] : piece === '0' ? options.slice(3) : options.slice(0, 4),
    });
  [...TYPES, 'custom'].forEach((type, n) => {
    const main = `${DOMAIN[type] || 'switch'}.full_${n}`;
    const entities = [main, `sensor.z_${n}`, `sensor.a_${n}`];
    const alone = type === 'custom';
    const s = symbol(
      `${type}_${n}`,
      type,
      `${type} ${n}`,
      ICONS[type] || 'star',
      turn(['', 'cocina', '0', 'sala-2'], n),
      0,
      0,
      {
        entities: alone ? [] : entities,
        position: { x: turn([0, 1, 0.5, 0.00001, 0.99999, 0.33333, 0.07], n), y: turn([1, 0.12345, 0, 0.7], n) },
        mobility: turn(['portable', 'editable', 'fixed'], n),
        infra: n % 2 === 1,
        haDevices: alone ? [] : [`Zz-${n}`, `aA_${n}`],
        controls: alone ? [] : LAMPS.slice(n % 3).concat(LAMPS.slice(0, n % 3)),
        standalone: alone,
        stateSource: {
          entity: turn([main, '', main], alone ? 1 : n),
          attribute: turn(['', 'Modo del aparato', 'current_position'], n),
          readingType: turn(['reported', 'sendOnly', 'measured'], alone ? 1 : n),
          sensor: turn(['', '', 'sensor.watts'], n),
          threshold: turn([0, 0.5, 100000], n),
        },
        modules: MODS.slice(n % 7),
        look: {
          scale: turn([50, 250, 100.5], n),
          roomScale: turn([250, 50, 160], n),
          opacity: turn([0, 100, 33.3], n),
          shape: turn(['', 'circle', 'pill', 'dot', 'icon'], n),
          color: turn(['', ...COLOURS], n),
          style: turn(STYLES, n),
        },
        anim: {
          on: turn(['none', 'flash', 'ripple', 'soft', 'pop'], n),
          while: turn(['none', 'glow', 'breathe', 'spin', 'waves', 'blink'], n),
          change: turn(['none', 'pulse'], n),
          speed: turn(['f', 's', 'n'], n),
          color: turn(['', '#00ff7F'], n),
        },
        alertLook: {
          anim: turn(['none', 'halo', 'shake', 'blink'], n),
          border: n % 2 === 0,
          mark: turn(['icon', 'none', 'number'], n),
          pos: turn(['c', ...POS], n),
          colors: { info: '#4f8fbf', warn: '#000000', crit: '#FFFFFF' },
        },
      },
    );
    if (!alone) {
      s.readings = [
        { id: 'temperature', entity: entities[2], attribute: '' },
        { id: 'state', entity: main, attribute: '' },
        { id: 'a_2', entity: main, attribute: 'Batería (%)' },
      ];
      s.gestures = {
        tap: act(turn(DO, n), turn(LAMPS, n), 'power'),
        hold: act(turn(DO, n + 3), turn(LAMPS, n + 1), '0'),
      };
      s.pieces = Array.from({ length: n % 5 }, (_, k) =>
        sidePiece(`p-${9 - k}`, turn(LAMPS, k), turn(['power', 'speed-6', '0', 'mute'], n + k), {
          at: turn(['', ...POS], n + k),
          dx: turn([-2000, 0, 2000], k),
          dy: turn([0, 62, -1], k),
          form: turn(['round', 'fader', 'aFormNobodyDrew'], k),
          o: turn(['v', 'h'], k),
          size: turn(['xl', 's', 'm', 'l'], k),
          fine: k % 2 === 1,
          w: turn([24, 260], k),
          h: turn([240, 24], k),
          show: turn(['name', 'iconValue', 'value', 'icon'], k),
          vis: turn(['select', 'zoom', 'always'], k),
          zoomAt: turn([300, 110], k),
          corners: turn(['', 'square', 'round', 'pill'], k),
          relief: turn(['outline', 'flat', 'raised'], k),
          bg: turn(['', '#abcdef'], k),
          fg: turn(['#ABCDEF', ''], k),
          opacity: turn([30, 100], k),
          grow: k % 2 === 0,
          locked: k % 2 === 1,
          style: turn(STYLES, n + k),
        }),
      );
    }
    s.data = SHOW.map((show, k) =>
      data(`d-${9 - k}`, show, turn(['light.nobody', main], k), {
        source:
          !alone && k % 2 ? { reading: turn(['a_2', 'state'], n) } : { entity: main, attribute: turn(['', 'A b'], k) },
        visible: k % 2 === 1,
        pos: show === 'text' ? 'c' : turn(POS, n + k),
        icon: turn(['', 'drop'], k),
        label: turn(['', ' °C ', '0'], k),
        decimals: turn([null, 0, 1, 2], n + k),
        unit: k % 2 === 0,
        size: turn(['l', 's', 'm'], k),
        colorMode: turn(['ranges', 'state', 'fixed'], k),
        color: turn(COLOURS, k),
        empty: turn(COLOURS, k + 1),
        min: turn([0, -1e9, -0.1], k),
        max: turn([0.1, 1e9, 0], k),
        width: turn(['s', 'l', 'm'], k),
        ranges:
          k % 3
            ? []
            : [
                { from: 5, to: 5, color: '#112233' },
                { from: -7.25, to: 0, color: '#445566' },
              ],
        states: k % 3 === 1 ? { on: '#00FF00', off: '#ff0000', ' Encendido 🔥 ': '#0000FF', Off: '#111111' } : {},
        from: turn(['t', 'l', 'b'], k),
        invert: k % 2 === 0,
      }),
    );
    home.symbols.push(s);
  });
  const [ac, tv, light] = home.symbols;
  ac.panel = 'own-z';

  const entity = { entity: 'sensor.z_0', attribute: '' };
  const WINDOWS = ['curtain', 'curtains', 'vertical', 'venetian', 'roller'];
  // Now names entities and symbols; an own panel may also read its symbol; a type's panel only reads its symbol.
  const everyBlock = where => {
    const source = where === 'now' ? entity : { reading: 'state' };
    const own = where === 'own';
    const named = where === 'type' ? '' : tv.id;
    return [
      block('b-log', 'log', { symbol: named, title: ' Título ' }),
      ...['robot', 'tv', 'plant', 'purifier', 'ac', 'light', 'fan', 'window'].map((scene, k) =>
        block(`b-hero-${k}`, 'hero', {
          scene,
          show: k % 2 === 0,
          source: where === 'now' || k % 2 ? source : null,
          read: k % 3 ? null : source,
          win: turn(WINDOWS, k),
          winSide: turn(['r', 'l'], k),
          land: turn(['city', 'garden', 'sky'], k),
          time: turn(['night', 'auto', 'sunset', 'day'], k),
          fabric: turn(['', '#C0FFEE'], k),
        }),
      ),
      block('b-readings', 'readings', { symbol: named, open: true, size: 'half' }),
      block('b-timers', 'timers', {
        shortcuts: [
          { minutes: 1440, action: { do: 'key', symbol: named, key: 'off' } },
          { minutes: 1, action: { do: 'key', symbol: named, key: 'power' } },
        ],
        other: false,
      }),
      block('b-autos', 'autos', { switches: false }),
      block('b-shortcuts', 'shortcuts', {
        items: [
          { name: '', icon: '', action: { do: 'key', symbol: named, key: 'power' } },
          ...(where === 'type'
            ? []
            : [
                { name: 'Abrir', icon: 'star', action: { do: 'open', symbol: light.id } },
                {
                  name: 'Cero',
                  icon: '',
                  action: {
                    do: 'service',
                    entity: 'light.nobody',
                    service: 'turn_on',
                    data: { percentage: 0, brightness_pct: 0.5 },
                  },
                },
                {
                  name: 'Vacío',
                  icon: '',
                  action: {
                    do: 'service',
                    entity: 'climate.nobody',
                    service: 'a_service_nobody_has',
                    data: { temperature: -1.5, hvac_mode: '' },
                  },
                },
                {
                  name: 'Texto',
                  icon: '',
                  action: {
                    do: 'service',
                    entity: 'cover.nobody',
                    service: 'set',
                    data: { volume_level: '0', position: 100 },
                  },
                },
                {
                  name: 'Sin datos',
                  icon: '',
                  action: { do: 'service', entity: 'button.nobody', service: 'press', data: {} },
                },
              ]),
          { name: 'Escena', icon: 'star', action: { do: 'scene', entity: 'scene.nobody' } },
          { name: 'Rutina', icon: 'star', action: { do: 'automation', entity: 'automation.nobody' } },
        ],
      }),
      block('b-on', 'on', { space: 'cocina', allOff: false }),
      ...['crit', 'all', 'warn'].map((scope, k) =>
        block(`b-alerts-${k}`, 'alerts', { scope, space: turn(['0', ''], k), max: turn([10, 1], k) }),
      ),
      block('b-switches', 'switches', {
        items: [
          { name: '', source, icon: '' },
          { name: 'Dos', source, icon: 'plug' },
        ],
      }),
      block('b-none', 'switches'),
      ...['one', 'keys', 'full'].map((mode, k) =>
        block(`b-controls-${k}`, 'controls', {
          mode,
          symbol: k ? named : own ? '' : named,
          keys: turn([['power', 'off'], [], null], k),
          names: turn([{ power: 'Encender', off: '' }, {}], k),
          icons: turn([{ off: 'power', power: 'anIconNobodyDrew' }, {}], k),
          icon: turn(['', 'remote'], k),
        }),
      ),
      ...(where === 'type'
        ? []
        : LAMPS.map((control, k) =>
            block(`b-lamp-${k}`, 'controls', {
              control,
              mode: 'keys',
              keys: ['speed-6', '0', 'power'],
              names: { 0: '', 'speed-6': 'Seis' },
            }),
          )),
      block('b-energy', 'energy', { source }),
      ...['30d', '7d', '24h'].map((period, k) =>
        block(`b-chart-${k}`, 'chart', { source, period, style: turn(['bars', 'line'], k), color: turn(COLOURS, k) }),
      ),
      block('b-tiles', 'tiles', {
        items: [
          { name: '', source, sub: null },
          { name: '0', source, sub: source },
        ],
      }),
    ];
  };
  home.panels = {
    now: { followSpace: true, blocks: everyBlock('now') },
    // an entry with no blocks is a panel its owner emptied, not the template
    types: { tv: { blocks: everyBlock('type') }, custom: { blocks: [] }, ac: { blocks: [] } },
    own: [
      { id: 'own-z', name: '', type: 'ac', blocks: everyBlock('own') },
      { id: 'own-a', name: ' Vacío ', type: 'custom', blocks: [] },
    ],
  };
  home.alerts = {
    general: { offline: { on: false, minutes: 1440 }, battery: { on: false, below: 1 } },
    phones: ['notify.zeta', 'notify.alfa'],
    rules: ['!=', '<', '=', '>'].map((op, k) => ({
      id: `r-${9 - k}`,
      symbol: turn([light.id, ac.id], k),
      name: ` Regla ${k} `,
      source: { reading: turn(['temperature', 'a_2'], k) },
      op,
      value: turn([' sin señal ', 0, '0', -273.15], k),
      minutes: turn([0, 1440], k),
      severity: turn(['crit', 'info', 'warn'], k),
      notify: k % 2 === 1,
      on: k % 2 === 0,
    })),
  };
  home.automationsInNow = ['automation.z_last', 'automation.a_first'];
  home.settings = {
    initialView: { space: '', zoom: 0.6 },
    size: { grow: false, whole: 50, space: 250, min: 99.9, max: 99.9 },
    palette: ['#ffffff', '#000000', '#AbCdEf'],
  };
  return home;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [name, build] of Object.entries({ size: sizeHome, full: fullHome })) {
    const out = new URL(`./valid/${name}.json`, import.meta.url);
    writeFileSync(out, JSON.stringify(build()) + '\n');
    console.log('wrote', fileURLToPath(out));
  }
}
