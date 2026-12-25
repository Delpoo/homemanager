// The adapter (docs/hm-ui-adapter.md): the world built from a fake Home Assistant connection. The answers have the
// shape the server gives in tests/integration (test_app_homes, test_controls, test_control_parts, test_rf,
// test_node_availability, test_plan_images, test_alerts, test_state_source, test_timers); every name is invented.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, mock, test } from 'node:test';
import {
  AdapterError,
  BURST_MS,
  PARTS,
  RETRY_MS,
  TELL_MS,
  WORLD_KEYS,
  createAdapter,
  dryRun,
  errorOf,
  fakeConnection,
  pressMessage,
  refusal,
} from '../../.work/hm-ui/adapter/test-entry.js';
import { checkEquipment, createModel } from '../../.work/hm-ui/model/model.js';
import { demoWorld } from './demo-world.mjs';

const { home: DEMO, images: DEMO_IMAGES } = demoWorld();
const copy = v => JSON.parse(JSON.stringify(v));

// —— The server's answers ————————————————————————————————————————————————————————————————

const summary = (doc, revision = 1) => ({
  home_id: doc.id,
  name: doc.name,
  revision,
  updated_at: `2026-01-0${revision}T10:00:00+00:00`,
  spaces: doc.spaces.length,
  symbols: doc.symbols.length,
  bytes: 46367,
});
const opened = (doc, revision) => ({ ...summary(doc, revision), document: doc });

/** A button as the controls list gives it (test_controls.py `_row`). */
const row = (id, name, more = {}) => ({
  id,
  name,
  icon: null,
  fn: '',
  part: '',
  part_kind: '',
  part_entity: '',
  has_signal: true,
  ...more,
});
const control = (id, name, buttons, more = {}) => ({
  id,
  how: 'learn',
  signal: id.slice(0, 2),
  remote_id: id.slice(3),
  name,
  icon: null,
  description: null,
  buttons,
  layout: null,
  emitter: 'Test node',
  updated_at: '2026-01-01T10:00:00+00:00',
  ...more,
});
const PIECE = { x: 0, y: 0, w: 1, h: 1, label: null, icon: null };
const CONTROLS = [
  control('rf:lamp', 'Hall lamp', [row('toggle', 'On / off', { fn: 'power' })]),
  control('ir:lamp', 'Desk lamp', [row('on', 'On', { fn: 'power.on' }), row('off', 'Off', { fn: 'power.off' })]),
  control(
    'rf:fan',
    'Test fan',
    [
      row('all-off', 'All off', { fn: 'power.off', part: 'fan', part_kind: 'fan', part_entity: 'fan.test_fan' }),
      row('all-off', 'All off', { fn: 'power.off', part: 'lamp', part_kind: 'light', part_entity: 'light.test_lamp' }),
      row('timer', 'Timer', { has_signal: false }),
    ],
    {
      layout: [
        { ...PIECE, id: 'canvas', type: 'canvas', buttons: [], wanted: [{ id: 'timer', name: 'Timer' }] },
        { ...PIECE, id: 'p-off', type: 'button', buttons: ['all-off'] },
      ],
    },
  ),
  control('hm:scene', 'Scene', [row('go', 'Go')], { how: 'ha', signal: null, remote_id: null, emitter: null }),
];

const AREAS = [
  { aliases: [], area_id: 'lab', floor_id: null, icon: null, labels: [], name: 'Lab', picture: null },
  { aliases: [], area_id: 'store', floor_id: null, icon: null, labels: [], name: 'Store room', picture: null },
];
const device = (id, name, area_id = null, more = {}) => ({
  id,
  name,
  name_by_user: null,
  area_id,
  manufacturer: 'Example',
  model: 'Test meter',
  via_device_id: null,
  config_entries: ['entry'],
  ...more,
});
const DEVICES = [
  device('d-combo', 'Test combo node', 'lab'),
  device('d-ir', 'Test IR node'),
  device('d-plug', 'Lamp plug', 'store'),
];
const ENTITIES = {
  entity_categories: { 0: 'config', 1: 'diagnostic' },
  entities: [
    { ei: 'sensor.lamp_power', pl: 'example', lb: [], di: 'd-plug', en: 'Lamp power', dp: 0 },
    { ei: 'switch.lamp_lock', pl: 'example', lb: [], di: 'd-plug', ai: 'lab', tk: 'child_lock', ec: 0, hb: true },
    { ei: 'infrared.test_combo_node', pl: 'esphome', lb: [], di: 'd-combo', hn: true, en: 'IR transmitter' },
    { ei: 'sensor.test_combo_node_sound_level', pl: 'esphome', lb: [], di: 'd-combo', hn: true, en: 'Sound level' },
    { ei: 'light.loose', pl: 'demo', lb: [], en: 'Loose' },
  ],
};
const node = (id, name, device_id, more = {}) => ({
  id,
  name,
  device_id,
  manufacturer: 'Espressif',
  model: 'Test node',
  online: true,
  has_package: false,
  can_capture: false,
  ...more,
});
const RF = {
  devices: [
    node('test_combo_node', 'Test combo node', 'd-combo', { has_package: true, can_capture: true }),
    node('test_ir_node', 'Test IR node', 'd-ir', { online: false }),
    node('bedroom_sensor', 'Bedroom sensor', 'd-other'),
  ],
  default_receiver: null,
  package: 'github://example/homemanager-rf.yaml@v0',
  builder_url: null,
};
const target = (digit, name, deviceId, more = {}) => ({
  id: `esphome:${String(digit).repeat(32)}`,
  name: `${name} · IR`,
  device: deviceId,
  device_name: name,
  ...more,
});
const IR = {
  receivers: [target(1, 'Test combo node', 'd-combo'), target(2, 'Test IR node', 'd-ir', { online: false })],
  emitters: [target(3, 'Test combo node', 'd-combo'), target(4, 'Test IR node', 'd-ir', { online: false })],
};

const state = (value, attributes = {}) => ({ state: value, attributes });
const STATES = {
  'light.loose': state('on', { friendly_name: 'Loose light', brightness: 120 }),
  'sensor.lamp_power': state('4', { friendly_name: 'Lamp power', device_class: 'power', unit_of_measurement: 'W' }),
  'sensor.test_combo_node_sound_level': state('-60', {
    friendly_name: 'Test combo node Sound level',
    device_class: 'sound_pressure',
    unit_of_measurement: 'dB',
  }),
  'infrared.test_combo_node': state('unknown', { device_class: 'emitter' }),
};

const imageAnswer = ({ sha256 }) => {
  const [, type, content] = /^data:image\/([a-z+]+);base64,(.*)$/.exec(DEMO_IMAGES[sha256]);
  return { format: { 'svg+xml': 'svg', png: 'png', jpeg: 'jpg' }[type], content, sha256 };
};
const H = 'homemanager/';
const SINCE = '2026-01-01T10:00:00+00:00';
const ALERT = {
  id: 'rule:door-open',
  kind: 'rule',
  name: 'Back door left open',
  severity: 'crit',
  symbol: 'back-door',
  rule: 'door-open',
  node: '',
  since: SINCE,
  silenced_until: null,
};
/** What the server says by itself: the home's alerts, and its symbols' states. */
const alertsNow = (alerts, more) => ({ home_id: 'demo', deleted: false, alerts, ...more });
const statesNow = (symbols, more) => ({ home_id: 'demo', deleted: false, symbols, ...more });
const sends = (state, since = SINCE) => ({ state, reading_type: 'sendOnly', since });
const answers = (more = {}) => ({
  [`${H}app/homes`]: { homes: [summary(DEMO)], app_version: '0.16.0' },
  [`${H}app/home/get`]: ({ home_id }) => {
    if (home_id !== DEMO.id) throw refusal('home_not_found', 'unknown home');
    return opened(DEMO);
  },
  [`${H}app/home/subscribe`]: null,
  [`${H}image/get`]: imageAnswer,
  [`${H}remotes/controls`]: { controls: CONTROLS },
  [`${H}remotes/controls/subscribe`]: null,
  [`${H}alerts/subscribe`]: ({ home_id }) => alertsNow([], { home_id }),
  [`${H}state/subscribe`]: ({ home_id }) => statesNow({}, { home_id }),
  [`${H}timers/subscribe`]: { timers: [] },
  [`${H}rf/devices`]: RF,
  [`${H}remotes/ir/devices`]: IR,
  'config/area_registry/list': AREAS,
  'config/device_registry/list': DEVICES,
  'config/entity_registry/list_for_display': ENTITIES,
  area_registry_updated: null,
  device_registry_updated: null,
  entity_registry_updated: null,
  ...more,
});
/** The command of each part. */
const COMMAND = {
  homes: `${H}app/homes`,
  home: `${H}app/home/get`,
  images: `${H}image/get`,
  controls: `${H}remotes/controls`,
  areas: 'config/area_registry/list',
  devices: 'config/device_registry/list',
  entities: 'config/entity_registry/list_for_display',
  rf: `${H}rf/devices`,
  ir: `${H}remotes/ir/devices`,
};
const FOLLOWED = [
  'area_registry_updated',
  'device_registry_updated',
  'entity_registry_updated',
  `${H}alerts/subscribe`,
  `${H}app/home/subscribe`,
  `${H}remotes/controls/subscribe`,
  `${H}state/subscribe`,
  `${H}timers/subscribe`,
];
const refuse = code => () => {
  throw refusal(code);
};

// —— Time ————————————————————————————————————————————————————————————————————————————

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());
const settle = () => new Promise(r => setImmediate(r));
const pass = async ms => {
  await settle();
  mock.timers.tick(ms);
  await settle();
};
/** Long enough for a burst to be read and told. */
const burst = async () => {
  await pass(BURST_MS);
  await pass(TELL_MS);
};

const opens = async (more, options) => {
  const connection = fakeConnection(answers(more));
  const adapter = createAdapter(connection, { states: STATES, ...options });
  await adapter.ready;
  await pass(TELL_MS);
  return { connection, adapter };
};
/** Records what a key's subscriber is told. */
const listen = (adapter, ...keys) => {
  const told = [];
  for (const key of keys) adapter.subscribe(key, changed => told.push([key, [...changed].sort()]));
  return told;
};

// —— Reading ————————————————————————————————————————————————————————————————————————————

test('the first reading asks each command once, with its exact message, and builds a world the model takes', async () => {
  const { connection, adapter } = await opens();
  assert.deepEqual(adapter.problems(), []);
  const shas = [DEMO.plan.backgrounds[0].light, DEMO.plan.backgrounds[0].dark, DEMO.plan.backgrounds[1].light];
  assert.deepEqual(
    connection.messages.map(m => JSON.stringify(m)).sort(),
    [
      { type: 'homemanager/app/homes' },
      { type: 'homemanager/app/home/get', home_id: 'demo' },
      { type: 'homemanager/app/home/subscribe', home_id: 'demo' },
      ...shas.map(({ scope, sha256 }) => ({ type: 'homemanager/image/get', scope, sha256 })),
      { type: 'homemanager/remotes/controls' },
      { type: 'homemanager/remotes/controls/subscribe' },
      { type: 'homemanager/alerts/subscribe', home_id: 'demo' },
      { type: 'homemanager/state/subscribe', home_id: 'demo' },
      { type: 'homemanager/timers/subscribe' },
      { type: 'homemanager/rf/devices' },
      { type: 'homemanager/remotes/ir/devices' },
      { type: 'config/area_registry/list' },
      { type: 'config/device_registry/list' },
      { type: 'config/entity_registry/list_for_display' },
      { type: 'subscribe_events', event_type: 'area_registry_updated' },
      { type: 'subscribe_events', event_type: 'device_registry_updated' },
      { type: 'subscribe_events', event_type: 'entity_registry_updated' },
    ]
      .map(m => JSON.stringify(m))
      .sort(),
  );
  const world = adapter.world();
  assert.deepEqual(world.home, DEMO);
  assert.equal(world.ha.states, STATES);
  assert.deepEqual(world.images, Object.fromEntries(shas.map(s => [s.sha256, DEMO_IMAGES[s.sha256]])));
  assert.deepEqual(adapter.homes(), [summary(DEMO)]);
  assert.deepEqual(adapter.openHomeSummary(), summary(DEMO));
  assert.equal(adapter.serverVersion(), '0.16.0');
  assert.equal(adapter.world(), world, 'the same world until something changes');

  const model = createModel(world);
  assert.equal(model.home().name, DEMO.name);
  assert.equal(model.nameOf('ir:lamp'), 'Desk lamp');
  assert.equal(model.nameOf('light.loose'), 'Loose light');
  assert.equal(model.entityPlace('sensor.lamp_power'), 'Store room');
  assert.equal(model.background().url, DEMO_IMAGES[shas[0].sha256]);
  assert.equal(model.equipmentSpace(model.equipmentById('test_combo_node')), 'Lab');
});

test('each button gets the schema’s names; a button with two roles stays once per role; the canvas is no piece', async () => {
  const { adapter } = await opens();
  const { controls } = adapter.world().ha;
  assert.deepEqual(Object.keys(controls), ['rf:lamp', 'ir:lamp', 'rf:fan', 'hm:scene']);
  const loose = { part: '', partKind: '', partEntity: '' };
  assert.deepEqual(controls['rf:fan'], {
    name: 'Test fan',
    pieces: ['p-off'],
    buttons: [
      {
        id: 'all-off',
        label: 'All off',
        fn: 'power.off',
        part: 'fan',
        partKind: 'fan',
        partEntity: 'fan.test_fan',
        hasSignal: true,
      },
      {
        id: 'all-off',
        label: 'All off',
        fn: 'power.off',
        part: 'lamp',
        partKind: 'light',
        partEntity: 'light.test_lamp',
        hasSignal: true,
      },
      { id: 'timer', label: 'Timer', fn: '', ...loose, hasSignal: false },
    ],
    updatedAt: '2026-01-01T10:00:00+00:00',
  });
  assert.deepEqual(controls['hm:scene'].buttons, [{ id: 'go', label: 'Go', fn: '', ...loose, hasSignal: true }]);
});

test('ir:lamp and rf:lamp are two controls with their own buttons, and a dry-run press of each records its whole id', async () => {
  const transport = dryRun();
  const { connection, adapter } = await opens({}, { transport });
  const { controls } = adapter.world().ha;
  assert.deepEqual(
    [controls['rf:lamp'], controls['ir:lamp']].map(c => [c.name, c.buttons.map(b => b.id)]),
    [
      ['Hall lamp', ['toggle']],
      ['Desk lamp', ['on', 'off']],
    ],
  );
  const sent = connection.messages.length;
  assert.deepEqual(await adapter.press('ir:lamp', 'on'), { result: 'dry-run' });
  assert.deepEqual(await adapter.press('rf:lamp', 'toggle'), { result: 'dry-run' });
  assert.deepEqual(transport.messages, [
    { type: 'homemanager/remotes/press', control_id: 'ir:lamp', button_id: 'on' },
    { type: 'homemanager/remotes/press', control_id: 'rf:lamp', button_id: 'toggle' },
  ]);
  assert.equal(connection.messages.length, sent, 'nothing went to Home Assistant');
  for (const id of ['lamp', 'xx:lamp', 'ir:', ''])
    await assert.rejects(adapter.press(id, 'on'), e => e instanceof AdapterError && e.code === 'control_not_found');
  await assert.rejects(adapter.press('ir:lamp', ''), { code: 'button_not_found' });
  assert.equal(transport.messages.length, 2);
  assert.deepEqual(pressMessage('hm:scene', 'go').control_id, 'hm:scene');
});

test('without a transport a press is a dry run', async () => {
  const { connection, adapter } = await opens();
  assert.deepEqual(await adapter.press('ir:lamp', 'on'), { result: 'dry-run' });
  assert.equal(connection.count('homemanager/remotes/press'), 0);
});

test('no code path sends a signal: the adapter’s sources name no other command than the ones that read and follow', () => {
  const dir = new URL('../../src/hm-ui/adapter/', import.meta.url);
  const named = {};
  for (const file of readdirSync(dir))
    for (const [, command] of readFileSync(new URL(file, dir), 'utf8').matchAll(/'(homemanager\/[a-z_/]+)'/g))
      (named[command] ??= new Set()).add(file);
  const reads = [
    ...Object.values(COMMAND).filter(c => c.startsWith(H)),
    `${H}app/home/subscribe`,
    `${H}remotes/controls/subscribe`,
    `${H}alerts/subscribe`,
    `${H}state/subscribe`,
    `${H}timers/subscribe`,
  ];
  assert.deepEqual(Object.keys(named).sort(), [...reads, `${H}remotes/press`].sort());
  assert.deepEqual([...named[`${H}remotes/press`]], ['press.ts'], 'only the dry run knows the press');
});

test('the registry has Home Assistant’s full names, and an entity without an area is in its device’s', async () => {
  const { adapter } = await opens();
  const { registry, areas } = adapter.world().ha;
  assert.deepEqual(areas, { lab: { name: 'Lab' }, store: { name: 'Store room' } });
  assert.deepEqual(registry, {
    'sensor.lamp_power': { platform: 'example', device_id: 'd-plug', area_id: 'store' },
    'switch.lamp_lock': {
      platform: 'example',
      area_id: 'lab',
      device_id: 'd-plug',
      translation_key: 'child_lock',
      entity_category: 'config',
      hidden: true,
    },
    'infrared.test_combo_node': { platform: 'esphome', device_id: 'd-combo', area_id: 'lab' },
    'sensor.test_combo_node_sound_level': { platform: 'esphome', device_id: 'd-combo', area_id: 'lab' },
    'light.loose': { platform: 'demo' },
  });
});

// —— Equipment ——————————————————————————————————————————————————————————————————————————

test('one row per node with its RF and IR, and one per microphone; a node with neither is no equipment', async () => {
  const { adapter } = await opens();
  const { equipment } = adapter.world().ha;
  assert.deepEqual(checkEquipment(equipment), []);
  assert.deepEqual(equipment, [
    {
      id: 'test_combo_node',
      kind: 'emitter',
      name: 'Test combo node',
      model: 'ESPHome · IR + RF',
      area: 'lab',
      tx: ['IR', 'RF'],
      rx: ['IR', 'RF'],
      on: true,
    },
    {
      id: 'test_ir_node',
      kind: 'emitter',
      name: 'Test IR node',
      model: 'ESPHome · IR',
      area: '',
      tx: ['IR'],
      rx: ['IR'],
      on: false,
    },
    {
      id: 'test_combo_node_sound_level',
      kind: 'mic',
      name: 'Test combo node Sound level',
      model: 'ESPHome · sound level',
      area: 'lab',
      tx: [],
      rx: [],
      on: true,
    },
  ]);
});

test('a node only the IR list knows, a sub-device’s emitter, a receiver alone and ids that repeat', async () => {
  const { adapter } = await opens(
    {
      [COMMAND.rf]: {
        ...RF,
        devices: [
          node('lab_node', 'Lab node', 'd-combo', { has_package: true }),
          node('ears', 'Ears', null, { can_capture: true }),
        ],
      },
      [COMMAND.ir]: {
        receivers: [target('a', 'Far node', null)],
        emitters: [target('b', 'Lab node', 'd-sub'), target('c', 'Far node', null, { online: false })],
      },
      [COMMAND.devices]: [...DEVICES, device('d-sub', 'Lab node lamp', null, { via_device_id: 'd-combo' })],
    },
    {
      states: {
        'sensor.ears': state('unavailable', { unit_of_measurement: 'dBA' }),
        'sensor.radio_link': state('-70', { unit_of_measurement: 'dB', device_class: 'signal_strength' }),
        'number.sound_level': state('3'),
      },
    },
  );
  const { equipment } = adapter.world().ha;
  assert.deepEqual(checkEquipment(equipment), []);
  assert.deepEqual(
    equipment.map(e => [e.id, e.name, e.model, e.tx, e.rx, e.on]),
    [
      ['lab_node', 'Lab node', 'ESPHome · IR + RF', ['IR', 'RF'], [], true],
      ['ears', 'Ears', 'ESPHome · RF receiver', [], ['RF'], true],
      ['c'.repeat(32), 'Far node', 'ESPHome · IR', ['IR'], ['IR'], true],
      ['ears-2', 'sensor.ears', 'Home Assistant · sound level', [], [], false],
    ],
  );
});

test('someone who is not an administrator is never asked about emitters: reported, with the microphones there', async () => {
  const { connection, adapter } = await opens({}, { admin: false });
  assert.equal(connection.count(COMMAND.rf) + connection.count(COMMAND.ir), 0);
  assert.deepEqual(
    adapter.problems().map(p => [p.part, p.doing, p.code]),
    [
      ['rf', 'read', 'unauthorized'],
      ['ir', 'read', 'unauthorized'],
    ],
  );
  assert.deepEqual(
    adapter.world().ha.equipment.map(e => e.kind),
    ['mic'],
  );
});

test('a node that goes away or comes back is read again; a microphone that stops listening is told', async () => {
  const { connection, adapter } = await opens();
  const told = listen(adapter, WORLD_KEYS.equipment);
  const asked = () => connection.count(COMMAND.rf);
  connection.answers[COMMAND.rf] = { ...RF, devices: [{ ...RF.devices[0], online: false }] };
  adapter.setStates({ ...STATES, 'infrared.test_combo_node': state('unavailable', { device_class: 'emitter' }) });
  await burst();
  assert.equal(asked(), 2);
  assert.deepEqual(told, [['equipment', ['equipment']]]);
  assert.equal(adapter.world().ha.equipment[0].on, false);

  const mic = 'sensor.test_combo_node_sound_level';
  const now = adapter.world().ha.states;
  adapter.setStates({ ...now, [mic]: state('-40', STATES[mic].attributes) });
  await burst();
  assert.equal(told.length, 1, 'its level is not its row');
  adapter.setStates({ ...now, [mic]: state('unavailable', STATES[mic].attributes) });
  await burst();
  assert.equal(told.length, 2);
  assert.equal(adapter.world().ha.equipment.find(e => e.kind === 'mic').on, false);
});

// —— Following ——————————————————————————————————————————————————————————————————————————

test('a burst of changes is one read of each part and one update', async () => {
  const { connection, adapter } = await opens();
  const told = listen(adapter, ...Object.values(WORLD_KEYS).filter(k => typeof k === 'string'));
  const before = connection.messages.length;
  connection.answers[COMMAND.controls] = { controls: CONTROLS.slice(0, 1) };
  connection.answers[COMMAND.areas] = [{ ...AREAS[0], name: 'Laboratory' }];
  for (let i = 0; i < 20; i++) {
    connection.emit(`${H}remotes/controls/subscribe`);
    connection.emit('area_registry_updated', { event_type: 'area_registry_updated', data: { action: 'update' } });
    connection.emit('entity_registry_updated');
  }
  await burst();
  assert.deepEqual(
    connection.messages
      .slice(before)
      .map(m => m.type)
      .sort(),
    [COMMAND.areas, COMMAND.entities, COMMAND.controls].sort(),
  );
  assert.deepEqual(told, [
    ['controls', ['areas', 'controls']],
    ['areas', ['areas', 'controls']],
  ]);
  assert.deepEqual(Object.keys(adapter.world().ha.controls), ['rf:lamp']);
  assert.equal(adapter.world().ha.areas.lab.name, 'Laboratory');
});

test('a subscriber to several keys is told once, and one that left is not', async () => {
  const { connection, adapter } = await opens();
  let calls = 0;
  const fn = () => calls++;
  const stops = [WORLD_KEYS.controls, WORLD_KEYS.areas].map(k => adapter.subscribe(k, fn));
  const change = async n => {
    connection.answers[COMMAND.controls] = { controls: CONTROLS.slice(n) };
    connection.answers[COMMAND.areas] = AREAS.slice(n);
    connection.emit(`${H}remotes/controls/subscribe`);
    connection.emit('area_registry_updated');
    await burst();
  };
  await change(1);
  assert.equal(calls, 1);
  stops.forEach(stop => stop());
  await change(0);
  assert.equal(calls, 1);
});

test('an event that changes nothing tells no one and keeps every object', async () => {
  const { connection, adapter } = await opens();
  const told = listen(adapter, ...Object.values(WORLD_KEYS).filter(k => typeof k === 'string'));
  const world = adapter.world();
  FOLLOWED.forEach(name => connection.emit(name, name === TIMERS ? { timers: [] } : {}));
  await burst();
  assert.deepEqual(told, []);
  assert.equal(adapter.world(), world);
});

test('an event during a read asks once more when it ends, and the last answer stays', async () => {
  const { connection, adapter } = await opens();
  const release = connection.hold(COMMAND.controls);
  connection.emit(`${H}remotes/controls/subscribe`);
  await pass(BURST_MS);
  for (let i = 0; i < 3; i++) {
    connection.emit(`${H}remotes/controls/subscribe`);
    await pass(BURST_MS);
  }
  assert.equal(connection.count(COMMAND.controls), 2, 'one at a time');
  connection.answers[COMMAND.controls] = { controls: CONTROLS.slice(0, 2) };
  release();
  await burst();
  assert.equal(connection.count(COMMAND.controls), 3);
  assert.deepEqual(Object.keys(adapter.world().ha.controls), ['rf:lamp', 'ir:lamp']);
});

test('a reload does not wait for an answer that never comes', async () => {
  const never = () => new Promise(() => {});
  const { connection, adapter } = await opens();
  connection.answers[COMMAND.controls] = never;
  connection.emit(`${H}remotes/controls/subscribe`);
  await pass(BURST_MS);
  connection.answers[COMMAND.controls] = { controls: CONTROLS.slice(0, 1) };
  await adapter.reload();
  assert.deepEqual(Object.keys(adapter.world().ha.controls), ['rf:lamp']);

  const slow = fakeConnection(answers({ [COMMAND.images]: never }));
  const other = createAdapter(slow);
  await settle();
  assert.deepEqual(other.world().images, {});
  slow.answers[COMMAND.images] = imageAnswer;
  await other.reload();
  assert.equal(Object.keys(other.world().images).length, 3);
});

test('a saved home is read again; an image is read once, and one no background shows any more leaves', async () => {
  const { connection, adapter } = await opens();
  const told = listen(adapter, WORLD_KEYS.home, WORLD_KEYS.images);
  const doc = { ...copy(DEMO), name: 'Renamed home' };
  const [gone] = doc.plan.backgrounds.splice(1, 1);
  connection.answers[COMMAND.home] = opened(doc, 2);
  connection.answers[COMMAND.homes] = { homes: [summary(doc, 2)], app_version: '0.16.0' };
  connection.emit(`${H}app/home/subscribe`, { home_id: 'demo', revision: 2, deleted: false });
  await burst();
  assert.deepEqual(told, [
    ['home', ['home', 'homes', 'images']],
    ['images', ['home', 'homes', 'images']],
  ]);
  assert.equal(adapter.world().home.name, 'Renamed home');
  assert.equal(adapter.openHomeSummary().revision, 2);
  assert.equal(connection.count(COMMAND.images), 3, 'none was asked again');
  assert.ok(!(gone.light.sha256 in adapter.world().images));
  assert.equal(Object.keys(adapter.world().images).length, 2);
});

test('a deleted home stays on show and is reported', async () => {
  const { connection, adapter } = await opens();
  connection.answers[COMMAND.home] = refuse('home_not_found');
  connection.answers[COMMAND.homes] = { homes: [], app_version: '0.16.0' };
  connection.emit(`${H}app/home/subscribe`, { home_id: 'demo', revision: null, deleted: true });
  await burst();
  assert.deepEqual(adapter.world().home, DEMO);
  assert.deepEqual(adapter.homes(), []);
  assert.deepEqual(adapter.problems(), [
    { part: 'home', doing: 'read', code: 'home_not_found', message: 'home_not_found' },
  ]);
});

// —— Which home ————————————————————————————————————————————————————————————————————————————

const SECOND = { ...copy(DEMO), id: 'cabin', name: 'Cabin' };
const twoHomes = {
  [COMMAND.homes]: { homes: [summary(SECOND), summary(DEMO)], app_version: '0.16.0' },
  [COMMAND.home]: ({ home_id }) => opened(home_id === 'cabin' ? SECOND : DEMO),
};

test('the first home opens, or the one asked for; another opens later and a late answer of the old one is ignored', async () => {
  assert.equal((await opens(twoHomes)).adapter.world().home.id, 'cabin');
  const { connection, adapter } = await opens(twoHomes, { homeId: 'demo' });
  assert.equal(adapter.world().home.id, 'demo');

  let late;
  connection.answers[COMMAND.home] = () => new Promise(r => (late = r));
  connection.emit(`${H}app/home/subscribe`);
  await pass(BURST_MS);
  connection.answers[COMMAND.home] = twoHomes[COMMAND.home];
  await adapter.openHome('cabin');
  late(opened(DEMO, 9));
  await settle();
  assert.equal(adapter.world().home.id, 'cabin');
  assert.equal(adapter.openHomeSummary().revision, 1);
  assert.deepEqual(connection.open(), FOLLOWED, 'one subscription to one home');
  assert.deepEqual(connection.messages.filter(m => m.type === `${H}app/home/subscribe`).at(-1).home_id, 'cabin');
});

test('with no home there is no home in the world, nothing is asked about one, and no problem', async () => {
  const { connection, adapter } = await opens({ [COMMAND.homes]: { homes: [], app_version: '0.16.0' } });
  assert.ok(!('home' in adapter.world()));
  assert.equal(connection.count(COMMAND.home), 0);
  assert.deepEqual(adapter.problems(), []);
  assert.equal(createModel(adapter.world()).symbols().length, 0);
});

test('a home this program cannot read is reported with its first problems and the last good one stays', async () => {
  const { connection, adapter } = await opens();
  connection.answers[COMMAND.home] = opened({ ...copy(DEMO), schemaVersion: 99, name: 7 }, 2);
  connection.emit(`${H}app/home/subscribe`);
  await burst();
  assert.deepEqual(adapter.world().home, DEMO);
  assert.equal(adapter.openHomeSummary().revision, 1, 'the revision of the home on show');
  const [problem] = adapter.problems();
  assert.deepEqual([problem.part, problem.code], ['home', 'invalid_home']);
  assert.match(problem.message, /schemaVersion: \w+/);
});

// —— Errors —————————————————————————————————————————————————————————————————————————————

/** What each part gives to the world, to compare the others when one fails. */
const PIECES = {
  homes: a => a.homes(),
  home: a => a.world().home,
  images: a => a.world().images,
  controls: a => a.world().ha.controls,
  areas: a => a.world().ha.areas,
  registry: a => a.world().ha.registry,
  equipment: a => a.world().ha.equipment,
};
/** The pieces each part's failure may change: what is built from it. */
const TOUCHES = {
  homes: ['homes'],
  home: ['home', 'images'],
  images: ['images'],
  controls: ['controls'],
  areas: ['areas'],
  devices: ['registry', 'equipment'],
  entities: ['registry', 'equipment'],
  rf: ['equipment'],
  ir: ['equipment'],
};

/** The parts with a command that reads them; the alerts, the assumed states and the timers come by themselves. */
const READ = PARTS.filter(p => COMMAND[p]);

for (const part of READ)
  test(`when ${part} cannot be read the rest is there, and it is reported by its name`, async () => {
    const whole = (await opens({}, { homeId: 'demo' })).adapter;
    for (const code of ['unauthorized', 'not_loaded', 'home_not_found']) {
      const { adapter } = await opens({ [COMMAND[part]]: refuse(code) }, { homeId: 'demo' });
      const found = adapter.problems();
      assert.ok(found.length && found.every(p => p.part === part && p.doing === 'read' && p.code === code));
      for (const [piece, of] of Object.entries(PIECES))
        if (!TOUCHES[part].includes(piece)) assert.deepEqual(of(adapter), of(whole), `${piece} without ${part}`);
      createModel(adapter.world());
    }
  });

for (const part of READ.filter(p => p !== 'images'))
  test(`when ${part} fails later, or answers something else, what was read stays`, async () => {
    const { connection, adapter } = await opens();
    const before = copy(Object.values(PIECES).map(of => of(adapter)));
    for (const [answer, code] of [
      [refuse('storage_error'), 'storage_error'],
      [null, 'invalid_answer'],
      [{ homes: 1, controls: 'x', devices: 3, entities: {}, receivers: null }, null],
    ]) {
      connection.answers[COMMAND[part]] = answer;
      await adapter.reload();
      const found = adapter.problems();
      assert.deepEqual(
        found.map(p => p.part),
        [part],
      );
      if (code) assert.equal(found[0].code, code);
      assert.deepEqual(copy(Object.values(PIECES).map(of => of(adapter))), before);
    }
    connection.answers = answers();
    const told = listen(adapter, WORLD_KEYS.problems);
    await adapter.reload();
    await pass(TELL_MS);
    assert.deepEqual(adapter.problems(), []);
    assert.deepEqual(told, [['problems', ['problems']]]);
  });

test('an image that cannot be read is reported by its sha256 and the others are there', async () => {
  const [missing] = [DEMO.plan.backgrounds[0].dark.sha256];
  const { connection, adapter } = await opens({
    [COMMAND.images]: m => {
      if (m.sha256 === missing) throw refusal('image_not_found', 'image is missing');
      return imageAnswer(m);
    },
  });
  assert.deepEqual(adapter.problems(), [
    { part: 'images', doing: 'read', code: 'image_not_found', message: 'image is missing', sha256: missing },
  ]);
  assert.equal(Object.keys(adapter.world().images).length, 2);
  // Another picture than the one asked is not drawn in its place.
  connection.answers[COMMAND.images] = () => imageAnswer(DEMO.plan.backgrounds[0].light);
  await adapter.reload();
  assert.deepEqual([adapter.problems()[0].code, missing in adapter.world().images], ['invalid_answer', false]);
});

test('a subscription that is refused is reported apart from the reading, which is there', async () => {
  const { adapter } = await opens({ [`${H}app/home/subscribe`]: refuse('subscription_limit') });
  assert.deepEqual(adapter.problems(), [
    { part: 'home', doing: 'follow', code: 'subscription_limit', message: 'subscription_limit' },
  ]);
  assert.deepEqual(adapter.world().home, DEMO);
});

test('while HomeManager is still loading it asks again, later each time, and subscribes again', async () => {
  const loading = Object.fromEntries(
    Object.keys(answers())
      .filter(c => c.startsWith(H))
      .map(c => [c, refuse(c.includes('controls') ? 'unknown_command' : 'not_loaded')]),
  );
  const { connection, adapter } = await opens(loading);
  const asked = () => connection.count(COMMAND.homes);
  assert.ok(!('home' in adapter.world()));
  assert.equal(asked(), 1);
  await pass(RETRY_MS[0] - TELL_MS);
  assert.equal(asked(), 2);
  await pass(RETRY_MS[0]);
  assert.equal(asked(), 2, 'the second wait is longer');
  Object.assign(connection.answers, answers());
  await pass(RETRY_MS[1] - RETRY_MS[0]);
  assert.deepEqual(adapter.problems(), []);
  assert.deepEqual(adapter.world().home, DEMO);
  assert.deepEqual(connection.open(), FOLLOWED);
  const sent = connection.messages.length;
  await pass(RETRY_MS.at(-1) * 2);
  assert.equal(connection.messages.length, sent, 'then it stops asking');
});

test('what is refused for good is not asked again', async () => {
  const { connection } = await opens({ [COMMAND.homes]: refuse('unauthorized'), [COMMAND.controls]: refuse('x') });
  const sent = connection.messages.length;
  await pass(RETRY_MS.at(-1) * 2);
  assert.equal(connection.messages.length, sent);
});

test('the errors of the server, of Home Assistant’s client and of the program all have a code', () => {
  const lost = { code: 'connection_lost', message: 'Connection lost' };
  assert.deepEqual(errorOf(3), lost);
  assert.deepEqual(errorOf({ type: 'result', success: false, error: { code: 3, message: 'Connection lost' } }), lost);
  assert.deepEqual(errorOf(refusal('unauthorized', 'Unauthorized')), { code: 'unauthorized', message: 'Unauthorized' });
  assert.deepEqual(errorOf(new AdapterError('invalid_home', 'name: type')).code, 'invalid_home');
  assert.deepEqual(errorOf(new Error('boom')), { code: 'unknown_error', message: 'boom' });
  assert.equal(errorOf(undefined).code, 'unknown_error');
});

// —— A lost connection ——————————————————————————————————————————————————————————————————————

test('a lost connection keeps what was read and is reported; when it is back everything is read and followed again', async () => {
  const { connection, adapter } = await opens();
  const world = copy(adapter.world());
  const held = connection.hold(COMMAND.controls);
  connection.emit(`${H}remotes/controls/subscribe`);
  await pass(BURST_MS);
  connection.drop();
  await settle();
  assert.deepEqual([...new Set(adapter.problems().map(p => p.code))], ['connection_lost']);
  assert.deepEqual(
    adapter
      .problems()
      .map(p => `${p.part} ${p.doing}`)
      .sort(),
    [
      'alerts follow',
      'areas follow',
      'assumed follow',
      'controls follow',
      'controls read',
      'devices follow',
      'entities follow',
      'home follow',
      'timers follow',
    ],
  );
  assert.deepEqual(copy(adapter.world()), { ...world, alerts: null, assumed: null, timers: null });

  const doc = { ...copy(DEMO), name: 'Saved meanwhile' };
  connection.answers[COMMAND.home] = opened(doc, 2);
  const told = listen(adapter, WORLD_KEYS.home, WORLD_KEYS.controls, WORLD_KEYS.registry);
  held();
  connection.restore();
  await settle();
  await pass(TELL_MS);
  assert.deepEqual(adapter.problems(), []);
  assert.equal(adapter.world().home.name, 'Saved meanwhile');
  assert.deepEqual(
    told.map(([key]) => key),
    ['home'],
    'only what changed meanwhile',
  );
  assert.deepEqual(connection.open(), FOLLOWED, 'one subscription each');

  connection.answers[COMMAND.controls] = { controls: [] };
  connection.emit(`${H}remotes/controls/subscribe`);
  await burst();
  assert.deepEqual(adapter.world().ha.controls, {}, 'and they are heard');
  adapter.close();
  await settle();
  assert.deepEqual(connection.open(), []);
  assert.equal(connection.strayEnds, 0, 'no subscription of the lost connection was ended on the new one');
});

test('a reconnect finds Home Assistant up and HomeManager still loading: it gets there', async () => {
  const { connection, adapter } = await opens();
  connection.drop();
  const all = connection.answers;
  connection.answers = Object.fromEntries(Object.entries(all).filter(([c]) => !c.startsWith(H)));
  connection.restore();
  await settle();
  assert.deepEqual([...new Set(adapter.problems().map(p => p.code))], ['unknown_command']);
  assert.deepEqual(adapter.world().home, DEMO);
  connection.answers = all;
  await pass(RETRY_MS[0]);
  assert.deepEqual(adapter.problems(), []);
  assert.deepEqual(connection.open(), FOLLOWED);
});

// —— What the server says by itself ——————————————————————————————————————————————————————————

const ALERTS = `${H}alerts/subscribe`;
const ASSUMED = `${H}state/subscribe`;
const TIMERS = `${H}timers/subscribe`;
/** As timers.py gives them. */
const PLUG_OFF = {
  id: 'a1',
  entity_id: 'switch.plug',
  service: 'turn_off',
  data: {},
  minutes: 30,
  end: '2026-01-01T10:30:00+00:00',
};
const LAMP_ON = {
  id: 'b2',
  control: 'ir:lamp',
  button: 'on',
  when: null,
  home: 'demo',
  symbol: 'lamp',
  minutes: 45,
  end: '2026-01-01T10:45:00+00:00',
};

test('the alerts come whole in each event, in the server’s order; none is not the same as not known', async () => {
  const { connection, adapter } = await opens({ [ALERTS]: alertsNow([ALERT]) });
  const door = {
    id: 'rule:door-open',
    kind: 'rule',
    name: 'Back door left open',
    severity: 'crit',
    symbol: 'back-door',
    since: SINCE,
    silencedUntil: null,
  };
  assert.deepEqual(adapter.world().alerts, [door]);
  const told = listen(adapter, WORLD_KEYS.alerts);
  const later = '2026-01-01T11:30:00+00:00';
  const node = { ...ALERT, id: 'offline-node:n', kind: 'offline', name: 'Test node', severity: 'warn', symbol: '' };
  connection.emit(ALERTS, alertsNow([{ ...ALERT, silenced_until: later }, node]));
  await pass(TELL_MS);
  assert.deepEqual(told.splice(0), [['alerts', ['alerts']]]);
  assert.deepEqual(adapter.world().alerts[0], { ...door, silencedUntil: later });
  assert.deepEqual(
    adapter.world().alerts.map(a => [a.id, a.symbol]),
    [
      ['rule:door-open', 'back-door'],
      ['offline-node:n', ''],
    ],
  );
  connection.emit(ALERTS, alertsNow([]));
  connection.emit(ALERTS, alertsNow([]));
  await pass(TELL_MS);
  assert.deepEqual(adapter.world().alerts, []);
  assert.equal(told.splice(0).length, 1);
  // the home is gone: nobody watches it any more
  connection.emit(ALERTS, alertsNow([], { deleted: true }));
  await pass(TELL_MS);
  assert.equal(adapter.world().alerts, null);
  assert.deepEqual(adapter.problems(), []);
});

test('only the state of the symbols that only send is taken; each event after the first adds to it', async () => {
  const { connection, adapter } = await opens({
    [ASSUMED]: statesNow({
      lamp: sends('on'),
      fan: sends(null, null),
      plug: { state: 'on', reading_type: 'reported', since: SINCE },
      pump: { state: 'off', reading_type: 'measured', since: SINCE },
    }),
  });
  assert.deepEqual(adapter.world().assumed, { lamp: { on: true, at: SINCE } });
  const told = listen(adapter, WORLD_KEYS.assumed);
  const say = async symbols => {
    connection.emit(ASSUMED, statesNow(symbols));
    await pass(TELL_MS);
    return adapter.world().assumed;
  };
  assert.deepEqual(await say({ fan: sends('off') }), {
    lamp: { on: true, at: SINCE },
    fan: { on: false, at: SINCE },
  });
  assert.deepEqual(told.splice(0), [['assumed', ['assumed']]]);
  await say({ plug: { state: 'off', reading_type: 'reported', since: SINCE } });
  assert.deepEqual(told, [], 'a state that is read is Home Assistant’s to say');
  assert.deepEqual(await say({ fan: null }), { lamp: { on: true, at: SINCE } }, 'a symbol that is gone');
  assert.deepEqual(await say({ lamp: { state: 'on', reading_type: 'reported', since: SINCE } }), {});
});

test('the timers that run are the last list; those that are over are kept with what came of each', async () => {
  const { connection, adapter } = await opens({ [TIMERS]: { timers: [PLUG_OFF, LAMP_ON] } });
  const [plug, lamp] = adapter.world().timers.running;
  assert.deepEqual(plug, {
    id: 'a1',
    end: Date.parse(PLUG_OFF.end),
    minutes: 30,
    entity: 'switch.plug',
    service: 'turn_off',
  });
  assert.deepEqual(lamp, {
    id: 'b2',
    end: Date.parse(LAMP_ON.end),
    minutes: 45,
    control: 'ir:lamp',
    button: 'on',
    when: '',
    home: 'demo',
    symbol: 'lamp',
  });
  const told = listen(adapter, WORLD_KEYS.timers);
  // the events of one burst are told together, and none is lost
  connection.emit(TIMERS, { timers: [LAMP_ON], ended: { id: 'a1', result: 'running', code: '' } });
  connection.emit(TIMERS, { timers: [LAMP_ON], ended: { id: 'a1', result: 'failed', code: 'not_found' } });
  connection.emit(TIMERS, { timers: [], ended: { id: 'b2', result: 'cancelled', code: '' } });
  await pass(TELL_MS);
  assert.deepEqual(told, [['timers', ['timers']]]);
  assert.deepEqual(adapter.world().timers, {
    running: [],
    over: [
      { id: 'a1', result: 'failed', code: 'not_found' },
      { id: 'b2', result: 'cancelled', code: '' },
    ],
  });
  // a new subscription starts anew, and an end that is not one of the known is not guessed
  connection.answers[TIMERS] = { timers: [PLUG_OFF] };
  await adapter.reload();
  assert.deepEqual(adapter.world().timers, { running: [plug], over: [] });
  connection.emit(TIMERS, { timers: [], ended: { id: 'a1', result: 'done' } });
  assert.equal(adapter.world().timers, null);
});

test('what the server refuses to say, or says in another shape, is not known, and is reported', async () => {
  for (const [part, command, good] of [
    ['alerts', ALERTS, alertsNow([ALERT])],
    ['assumed', ASSUMED, statesNow({ lamp: sends('on') })],
    ['timers', TIMERS, { timers: [PLUG_OFF] }],
  ]) {
    const refused = await opens({ [command]: refuse('unauthorized') });
    assert.equal(refused.adapter.world()[part], null);
    assert.deepEqual(
      refused.adapter.problems().map(p => [p.part, p.doing, p.code]),
      [[part, 'follow', 'unauthorized']],
    );

    const { connection, adapter } = await opens({ [command]: good });
    const known = adapter.world()[part];
    assert.ok(known);
    for (const bad of [
      'x',
      { ...good, alerts: 7, symbols: 7, timers: 7 },
      { ...good, alerts: [{ id: 'x' }], symbols: { lamp: 7 }, timers: [{ ...PLUG_OFF, end: 'soon' }] },
    ]) {
      connection.emit(command, bad);
      assert.equal(adapter.world()[part], null);
      assert.deepEqual(
        adapter.problems().map(p => [p.part, p.doing, p.code]),
        [[part, 'read', 'invalid_answer']],
      );
      connection.emit(command, good);
      assert.deepEqual([adapter.world()[part], adapter.problems()], [known, []]);
    }

    // without a connection nobody says it any more, nor when it is back but HomeManager is not loaded
    connection.drop();
    assert.equal(adapter.world()[part], null);
    connection.answers[command] = refuse('not_loaded');
    connection.restore();
    await settle();
    assert.equal(adapter.world()[part], null);
    connection.answers[command] = good;
    await pass(RETRY_MS[0]);
    assert.deepEqual([adapter.world()[part], adapter.problems()], [known, []]);
  }
});

test('HomeManager reloaded with Home Assistant up: nothing it said stays, and it is asked again until it is back', async () => {
  const good = {
    [ALERTS]: alertsNow([ALERT]),
    [ASSUMED]: statesNow({ lamp: sends('on') }),
    [TIMERS]: { timers: [PLUG_OFF] },
  };
  const OURS = ['home', 'controls', 'alerts', 'assumed', 'timers'];
  for (const [first, second] of [
    [ALERTS, ASSUMED],
    [ASSUMED, TIMERS],
    [TIMERS, ALERTS],
  ]) {
    const { connection, adapter } = await opens(good);
    const all = connection.answers;
    // twice: the wait starts over once it was back
    for (const revision of [2, 3]) {
      const { ha, home } = adapter.world();
      assert.deepEqual([adapter.world().alerts.length, adapter.world().assumed.lamp.on], [1, true]);
      assert.equal(adapter.world().timers.running.length, 1);
      const told = listen(adapter, WORLD_KEYS.alerts, WORLD_KEYS.assumed, WORLD_KEYS.timers);
      connection.emit(first, { home_id: 'demo', closed: true });
      const { alerts, assumed, timers } = adapter.world();
      assert.deepEqual([alerts, assumed, timers], [null, null, null], 'at once');
      connection.emit(second, { home_id: 'demo', closed: true });
      connection.forget(H);
      const absent = Object.keys(all).filter(c => c.startsWith(H));
      connection.answers = { ...all, ...Object.fromEntries(absent.map(c => [c, refuse('not_loaded')])) };
      await pass(TELL_MS);
      assert.deepEqual(told.map(([key]) => key).sort(), ['alerts', 'assumed', 'timers']);
      const missing = () => adapter.problems().map(p => [p.part, p.doing, p.code]);
      assert.deepEqual(
        missing(),
        OURS.map(part => [part, 'follow', 'not_loaded']),
      );
      assert.deepEqual(adapter.world().home, home, 'the plan stays');
      assert.equal(adapter.world().ha.controls, ha.controls);

      // still away the first time it is asked
      const asked = connection.count(ALERTS);
      await pass(RETRY_MS[0] - TELL_MS - 1);
      assert.equal(connection.count(ALERTS), asked);
      await pass(1);
      assert.equal(connection.count(ALERTS), asked + 1);
      assert.equal(adapter.world().alerts, null);
      connection.answers = { ...all, [COMMAND.home]: opened({ ...copy(DEMO), name: `Saved ${revision}` }, revision) };
      await pass(RETRY_MS[1]);
      await pass(TELL_MS);
      assert.deepEqual([adapter.world().alerts.length, adapter.world().assumed.lamp.on], [1, true]);
      assert.equal(adapter.world().home.name, `Saved ${revision}`, 'what was saved meanwhile is not missed');
      assert.deepEqual(adapter.problems(), []);
      assert.deepEqual(connection.open(), FOLLOWED, 'one subscription each');
    }
    adapter.close();
  }
});

test('after a reconnect what the server says first replaces what it had said', async () => {
  const { connection, adapter } = await opens({ [ASSUMED]: statesNow({ lamp: sends('on'), fan: sends('on') }) });
  connection.drop();
  connection.answers[ASSUMED] = statesNow({ fan: sends('off') });
  connection.restore();
  await settle();
  assert.deepEqual(adapter.world().assumed, { fan: { on: false, at: SINCE } });
});

test('a home that opens never shows the alerts or the assumed states of the one before', async () => {
  const { connection, adapter } = await opens(
    { ...twoHomes, [ALERTS]: ({ home_id }) => alertsNow(home_id === 'demo' ? [ALERT] : [], { home_id }) },
    { homeId: 'demo' },
  );
  assert.equal(adapter.world().alerts.length, 1);
  const release = connection.hold(COMMAND.home);
  const opening = adapter.openHome('cabin');
  await settle();
  assert.equal(adapter.world().home.id, 'demo');
  assert.deepEqual([adapter.world().alerts, adapter.world().assumed], [null, null]);
  release();
  await opening;
  assert.deepEqual([adapter.world().home.id, adapter.world().alerts], ['cabin', []]);
  // a late word about the other home is not about this one
  connection.emit(ALERTS, alertsNow([ALERT]));
  assert.deepEqual([adapter.world().alerts, adapter.problems()], [[], []]);
});

// —— Closing ————————————————————————————————————————————————————————————————————————————

test('close ends every subscription, and an answer that comes after it changes nothing', async () => {
  const { connection, adapter } = await opens();
  assert.deepEqual(connection.open(), FOLLOWED);
  const world = adapter.world();
  const before = copy(world);
  const told = listen(adapter, ...Object.values(WORLD_KEYS).filter(k => typeof k === 'string'));
  const releases = Object.values(COMMAND).map(c => connection.hold(c));
  connection.answers[COMMAND.controls] = { controls: [] };
  connection.answers[COMMAND.areas] = refuse('unauthorized');
  connection.answers[COMMAND.home] = opened({ ...copy(DEMO), name: 'Too late' }, 2);
  void adapter.reload();
  await settle();
  adapter.close();
  releases.forEach(release => release());
  await settle();
  assert.deepEqual(connection.open(), []);
  assert.deepEqual(copy(adapter.world()), before);
  assert.deepEqual(adapter.problems(), []);

  const sent = connection.messages.length;
  adapter.setStates({});
  await adapter.reload();
  await adapter.openHome('cabin');
  connection.drop();
  connection.restore();
  await pass(RETRY_MS.at(-1));
  assert.equal(connection.messages.length, sent);
  assert.deepEqual(copy(adapter.world()), before);
  assert.deepEqual(told, []);
  await assert.rejects(adapter.press('ir:lamp', 'on'), { code: 'closed' });
});

test('a subscription answered after close is ended at once', async () => {
  const connection = fakeConnection(answers());
  const releases = FOLLOWED.map(name => connection.hold(name));
  const adapter = createAdapter(connection);
  await settle();
  adapter.close();
  releases.forEach(release => release());
  await adapter.ready;
  await settle();
  assert.deepEqual(connection.open(), []);
});

// —— States —————————————————————————————————————————————————————————————————————————————

test('a change of one entity tells only that one', async () => {
  const { adapter } = await opens();
  const keys = Object.keys(STATES).map(WORLD_KEYS.entity);
  const told = listen(adapter, WORLD_KEYS.states, WORLD_KEYS.home, WORLD_KEYS.equipment, ...keys);
  // Home Assistant gives new objects even where nothing changed: they are compared by what they say.
  const next = { ...copy(STATES), 'light.loose': state('off', { friendly_name: 'Loose light' }) };
  adapter.setStates(next);
  const change = ['entity:light.loose', 'states'];
  assert.deepEqual(told.splice(0), [
    ['states', change],
    ['entity:light.loose', change],
  ]);
  assert.equal(adapter.world().ha.states, next);

  adapter.setStates(copy(next));
  adapter.setStates(next);
  assert.deepEqual(told, []);

  const { 'light.loose': gone, ...rest } = next;
  adapter.setStates(rest);
  assert.deepEqual(
    told.splice(0).map(([key]) => key),
    ['states', 'entity:light.loose'],
  );
  adapter.setStates({ ...rest, 'light.loose': gone });
  assert.equal(told.length, 2, 'one that appears is told too');
});

test('hundreds of sensors that change tell no one but their own subscribers', async () => {
  const { connection, adapter } = await opens();
  const many = n => Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`sensor.meter_${i}`, state(String(n))]));
  adapter.setStates({ ...STATES, ...many(0) });
  await burst();
  const others = Object.values(WORLD_KEYS).filter(k => typeof k === 'string' && k !== 'states');
  const told = listen(adapter, ...others, WORLD_KEYS.entity('light.loose'), WORLD_KEYS.entity('sensor.meter_7'));
  const sent = connection.messages.length;
  for (let n = 1; n <= 5; n++) adapter.setStates({ ...STATES, ...many(n) });
  await burst();
  assert.deepEqual([...new Set(told.map(([key]) => key))], ['entity:sensor.meter_7']);
  assert.equal(told.length, 5);
  assert.equal(connection.messages.length, sent);
});
