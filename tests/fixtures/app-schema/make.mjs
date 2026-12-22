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

/**
 * The readings a new symbol offers: `state` for its main entity, then each other entity by the last word
 * of its object id (`sensor.unit_1_temperature` → `temperature`), `_2` for a second one of a kind.
 */
export const readingsOf = entities => {
  const seen = new Set();
  return entities.map((entity, k) => {
    const word = k === 0 ? 'state' : entity.split('_').pop();
    let id = /^[a-z][a-z0-9]*$/.test(word) ? word : 'value';
    for (let n = 2; seen.has(id); n++) id = `${word}_${n}`;
    seen.add(id);
    return { id, entity, attribute: '' };
  });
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
    const control = `remote-${n}`;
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
  const typed = type => [
    block('hero', 'hero', { scene: SCENES.includes(type) ? type : 'window' }),
    block('controls', 'controls'),
    block('chart', 'chart', { source: { reading: 'temperature' }, period: '7d' }),
    block('tiles', 'tiles', {
      size: 'half',
      items: [{ name: 'Humidity', source: { reading: 'humidity' }, sub: { reading: 'power' } }],
    }),
    block('timers', 'timers', {
      size: 'half',
      shortcuts: [{ minutes: 30, action: { do: 'key', symbol: '', key: 'off' } }],
    }),
    block('readings', 'readings', { size: 'half' }),
    block('log', 'log', { size: 'half' }),
  ];
  for (const type of TYPES) home.panels.types[type] = { blocks: typed(type) };
  for (let k = 0; k < 10; k++) {
    const type = TYPES[(k * 10) % TYPES.length];
    home.panels.own.push({ id: `own-${k + 1}`, name: `Own panel ${k + 1}`, type, blocks: typed(type) });
  }
  home.panels.now = {
    followSpace: true,
    blocks: [
      block('alerts', 'alerts'),
      block('on', 'on'),
      block('autos', 'autos'),
      block('timers', 'timers', {
        shortcuts: [{ minutes: 30, action: { do: 'key', symbol: 'unit-1', key: 'off' } }],
      }),
      block('shortcuts', 'shortcuts', {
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
