import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commandFor,
  defaultPrimaryCommand,
  entityControls,
  scriptFieldControls,
  suggestPresentation,
} from '../../.work/panels/controls.js';
import { boundsOf, clusterPoints } from '../../.work/card/markers.js';
import { deviceScreen } from '../../.work/model/device-screen.js';

globalThis.__homemanagerLanguage = 'es';
const entity = (state, attributes = {}) => ({ state, attributes, last_updated: '2026-01-01T00:00:00Z' });
const ids = controls => controls.map(control => `${control.kind}:${control.id}`);

test('P2: native panels and device screens translate common modes without changing command values', () => {
  const previousLanguage = globalThis.__homemanagerLanguage;
  const presets = [
    ['auto', 'Automático', 'Auto'],
    ['sleep', 'Noche', 'Sleep'],
    ['eco', 'Económico', 'Eco'],
    ['away', 'Ausente', 'Away'],
    ['boost', 'Intensivo', 'Boost'],
    ['comfort', 'Confort', 'Comfort'],
    ['home', 'En casa', 'Home'],
    ['activity', 'Actividad', 'Activity'],
    ['none', 'Sin preajuste', 'None'],
    ['manual', 'Manual', 'Manual'],
    ['normal', 'Normal', 'Normal'],
    ['smart', 'Inteligente', 'Smart'],
    ['quiet', 'Silencioso', 'Quiet'],
    ['silent', 'Silencioso', 'Silent'],
    ['natural', 'Brisa natural', 'Natural'],
    ['nature', 'Brisa natural', 'Nature'],
    ['breeze', 'Brisa', 'Breeze'],
    ['turbo', 'Turbo', 'Turbo'],
    ['Modo personalizado', 'Modo personalizado', 'Modo personalizado'],
  ];
  const speeds = [
    ['auto', 'Automático', 'Auto'],
    ['low', 'Baja', 'Low'],
    ['medium', 'Media', 'Medium'],
    ['high', 'Alta', 'High'],
  ];
  const directions = [
    ['forward', 'Normal', 'Normal'],
    ['reverse', 'Inversa', 'Reverse'],
  ];
  const swing = [
    ['off', 'Apagado', 'Off'],
    ['vertical', 'Vertical', 'Vertical'],
    ['horizontal', 'Horizontal', 'Horizontal'],
    ['both', 'Ambas', 'Both'],
  ];
  try {
    for (const [language, column] of [
      ['es', 1],
      ['en', 2],
    ]) {
      globalThis.__homemanagerLanguage = language;
      for (const [entityId, attributes, groups] of [
        [
          'fan.test',
          { supported_features: 4 | 8, direction: 'reverse', preset_modes: presets.map(row => row[0]) },
          [
            ['direction', directions, 'set_direction', 'direction'],
            ['preset', presets, 'set_preset_mode', 'preset_mode'],
          ],
        ],
        [
          'climate.test',
          {
            supported_features: 8 | 16 | 32,
            fan_modes: speeds.map(row => row[0]),
            preset_modes: presets.map(row => row[0]),
            swing_modes: swing.map(row => row[0]),
          },
          [
            ['fan_mode', speeds, 'set_fan_mode', 'fan_mode'],
            ['preset_mode', presets, 'set_preset_mode', 'preset_mode'],
            ['swing_mode', swing, 'set_swing_mode', 'swing_mode'],
          ],
        ],
      ]) {
        const state = entity('on', attributes);
        const before = structuredClone(state);
        const hass = { locale: { language }, states: { [entityId]: state } };
        const device = {
          id: 'test',
          roomId: null,
          kind: 'fan',
          display: { label: 'Equipo de prueba', icon: 'mdi:fan' },
          bindings: { entityId },
        };
        for (const controls of [entityControls(entityId, state), deviceScreen(device, hass, [], Date.now()).controls]) {
          for (const [id, rows, service, field] of groups) {
            const control = controls.find(item => item.id === id);
            assert.ok(control, `${language}: ${entityId}/${id}`);
            assert.deepEqual(
              control.options,
              rows.map(row => ({ value: row[0], label: row[column] })),
            );
            for (const [value] of rows)
              assert.deepEqual(commandFor(control, value), { service, data: { [field]: value } });
          }
        }
        assert.deepEqual(state, before);
      }
    }
  } finally {
    globalThis.__homemanagerLanguage = previousLanguage;
  }
});

test('controls follow the real capabilities of each entity', () => {
  assert.deepEqual(ids(entityControls('light.a', entity('on', { supported_color_modes: ['onoff'] }))), [
    'toggle:power',
  ]);
  const dimmable = entityControls(
    'light.a',
    entity('on', {
      supported_color_modes: ['color_temp'],
      brightness: 128,
      min_color_temp_kelvin: 2700,
      max_color_temp_kelvin: 6500,
      color_temp_kelvin: 3000,
    }),
  );
  assert.deepEqual(ids(dimmable), ['toggle:power', 'range:brightness', 'range:color-temp', 'buttons:scenes']);
  assert.equal(dimmable[1].value, 50);
  // A fan without on/off flags but with speed and presets (common for RF bridges).
  const fan = entityControls(
    'fan.f',
    entity('on', {
      supported_features: 1 | 8,
      percentage: 66,
      percentage_step: 33.33,
      preset_modes: ['auto', 'sleep'],
    }),
  );
  // Few discrete speeds become stops; every stop sends, the current one too.
  assert.deepEqual(ids(fan), ['steps:speed', 'select:preset']);
  assert.equal(fan[0].count, 3);
  assert.equal(fan[0].value, 2);
  assert.equal(fan[0].off, false);
  assert.deepEqual(commandFor(fan[0], 2), { service: 'set_percentage', data: { percentage: 66 } });
  assert.deepEqual(commandFor(fan[0], 3), { service: 'set_percentage', data: { percentage: 100 } });
  assert.throws(() => commandFor(fan[0], 0));
  const six = entityControls(
    'fan.rf',
    entity('off', { supported_features: 1 | 16 | 32, percentage: 0, percentage_step: 100 / 6, assumed_state: true }),
  );
  assert.deepEqual(ids(six), ['toggle:power', 'steps:speed']);
  assert.equal(six[1].value, 0);
  assert.equal(six[1].off, true);
  assert.deepEqual(commandFor(six[1], 0), { service: 'set_percentage', data: { percentage: 0 } });
  // Home Assistant rounds 4/6 down to 66, which maps back to level 4.
  assert.deepEqual(commandFor(six[1], 4), { service: 'set_percentage', data: { percentage: 66 } });
  // Fine-grained speeds keep the slider.
  const smooth = entityControls('fan.s', entity('on', { supported_features: 1, percentage: 40, percentage_step: 1 }));
  assert.deepEqual(ids(smooth), ['range:speed']);
  assert.deepEqual(
    ids(entityControls('cover.c', entity('open', { supported_features: 1 | 2 | 4 | 8, current_position: 40 }))),
    ['buttons:movement', 'range:position'],
  );
  assert.deepEqual(ids(entityControls('cover.c', entity('open', { supported_features: 1 | 2 }))), ['buttons:movement']);
  const climate = entityControls(
    'climate.ac',
    entity('cool', {
      supported_features: 1 | 8 | 128 | 256,
      hvac_modes: ['off', 'cool', 'heat'],
      min_temp: 16,
      max_temp: 30,
      target_temp_step: 1,
      temperature: 24,
      fan_modes: ['low', 'high'],
    }),
  );
  assert.deepEqual(ids(climate), ['toggle:power', 'select:hvac', 'stepper:temperature', 'select:fan_mode']);
  assert.deepEqual(ids(entityControls('sensor.t', entity('23.4', { unit_of_measurement: '°C' }))), ['reading:reading']);
  assert.deepEqual(entityControls('light.a', entity('unavailable')), []);
  assert.deepEqual(entityControls('light.a', undefined), []);
});

test('commands carry bounded values for the declared field only', () => {
  const [, brightness] = entityControls(
    'light.a',
    entity('on', { supported_color_modes: ['brightness'], brightness: 10 }),
  );
  assert.deepEqual(commandFor(brightness, 140), { service: 'turn_on', data: { brightness_pct: 100 } });
  assert.deepEqual(commandFor(brightness, 0), { service: 'turn_on', data: { brightness_pct: 1 } });
  const [, temperature] = entityControls(
    'climate.ac',
    entity('cool', {
      supported_features: 1,
      hvac_modes: ['cool'],
      min_temp: 16,
      max_temp: 30,
      target_temp_step: 0.5,
      temperature: 24,
    }),
  );
  assert.deepEqual(commandFor(temperature, 24.74), { service: 'set_temperature', data: { temperature: 24.5 } });
  const [preset] = entityControls('fan.f', entity('on', { supported_features: 8, preset_modes: ['auto'] }));
  assert.throws(() => commandFor(preset, 'turbo'));
  assert.deepEqual(commandFor(preset, 'auto'), { service: 'set_preset_mode', data: { preset_mode: 'auto' } });
});

test('script fields become inputs; scripts run through script.turn_on variables', () => {
  const fields = scriptFieldControls({
    speed: {
      name: 'Velocidad',
      required: true,
      selector: { select: { options: ['1', '2', { value: '3', label: 'Max' }] } },
    },
    light: { selector: { boolean: {} } },
    raw: { selector: { object: {} } },
  });
  assert.deepEqual(
    fields.map(field => [field.name, field.type, field.required]),
    [
      ['speed', 'select', true],
      ['light', 'boolean', false],
    ],
  );
  assert.deepEqual(fields[0].options, ['1', '2', '3']);
  const [run] = entityControls('script.rf', entity('off'), {
    speed: { required: true, selector: { select: { options: ['1'] } } },
  });
  assert.deepEqual(commandFor(run, { speed: '1' }), { service: 'turn_on', data: { variables: { speed: '1' } } });
  assert.deepEqual(commandFor(run, {}), { service: 'turn_on' });
});

test('one-step binding suggests a primary action only where it is unambiguous', () => {
  assert.deepEqual(defaultPrimaryCommand('light.a', entity('off')), { service: 'toggle' });
  assert.equal(defaultPrimaryCommand('fan.f', entity('off', { supported_features: 1 })), null);
  assert.equal(defaultPrimaryCommand('cover.c', entity('open')), null);
  assert.equal(defaultPrimaryCommand('climate.ac', entity('cool')), null);
  assert.deepEqual(suggestPresentation('binary_sensor.door', entity('off', { device_class: 'door' })), {
    kind: 'sensor',
    icon: 'mdi:door',
  });
  assert.deepEqual(suggestPresentation('sensor.power', entity('5', { device_class: 'power' })), {
    kind: 'energy',
    icon: 'mdi:flash',
  });
  assert.deepEqual(suggestPresentation('light.a', entity('on', { icon: 'mdi:ceiling-light' })), {
    kind: 'light',
    icon: 'mdi:ceiling-light',
  });
});

test('markers closer than the touch target are grouped deterministically', () => {
  const points = [
    { id: 'a', x: 100, y: 100 },
    { id: 'b', x: 120, y: 110 },
    { id: 'c', x: 300, y: 100 },
    { id: 'd', x: 125, y: 95 },
  ];
  const groups = clusterPoints(points, 46);
  assert.deepEqual(
    groups.map(group => group.ids),
    [['a', 'b', 'd'], ['c']],
  );
  assert.deepEqual(clusterPoints(points, 46), groups);
  assert.deepEqual(
    clusterPoints(points, 10).map(group => group.ids),
    [['a'], ['b'], ['c'], ['d']],
  );
  const bounds = boundsOf(
    [
      { x: 0.5, y: 0.5 },
      { x: 0.5, y: 0.5 },
    ],
    { x: 0, y: 0, width: 100, height: 100 },
    10,
  );
  assert.deepEqual(bounds, { x: 45, y: 45, width: 10, height: 10 });
});
