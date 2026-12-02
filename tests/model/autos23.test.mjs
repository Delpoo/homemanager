import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCatalog,
  setCatalog,
  catalog,
  toHa23,
  haConfig,
  fromHa23,
  condNow23,
  svcList23,
  unit23,
  stName23,
  yaml23,
} from '../../.work/maqueta/autos-model.js';

// Automations v23: the mockup's model on synthetic Home Assistant data.
globalThis.__homemanagerLanguage = 'es';
const hass = {
  states: {
    'sensor.synthetic_temperature': { state: '23.5', attributes: { friendly_name: 'Temperatura', unit_of_measurement: '°C', device_class: 'temperature' } },
    'sensor.synthetic_count': { state: '3', attributes: { friendly_name: 'Cuenta' } },
    'sensor.synthetic_offline': { state: 'unavailable', attributes: { friendly_name: 'Sin datos', unit_of_measurement: 'W' } },
    'sensor.synthetic_text': { state: 'abc', attributes: { friendly_name: 'Texto' } },
    'binary_sensor.synthetic_door': { state: 'on', attributes: { friendly_name: 'Puerta', device_class: 'door' } },
    'person.synthetic': { state: 'home', attributes: { friendly_name: 'Persona' } },
    'zone.home': { state: '1', attributes: { friendly_name: 'Casa' } },
    'zone.work': { state: '0', attributes: { friendly_name: 'Trabajo' } },
    'light.synthetic_dim': { state: 'off', attributes: { friendly_name: 'Luz', supported_color_modes: ['brightness'] } },
    'light.synthetic_plain': { state: 'off', attributes: { friendly_name: 'Luz simple', supported_color_modes: ['onoff'] } },
    'climate.synthetic_air': { state: 'cool', attributes: { friendly_name: 'Aire', hvac_modes: ['off', 'cool', 'heat'], temperature: 24, min_temp: 17, max_temp: 30 } },
    'climate.synthetic_fan_only': { state: 'off', attributes: { friendly_name: 'Ventilación', hvac_modes: ['off', 'fan_only'] } },
    'switch.synthetic_hidden': { state: 'on', attributes: { friendly_name: 'Oculto' } },
    'button.synthetic_tv_power': { state: 'unknown', attributes: { friendly_name: 'TV demo Power', homemanager_ir_remote: 'tv' } },
    'sun.sun': { state: 'below_horizon', attributes: {} },
  },
  entities: {
    'switch.synthetic_hidden': { hidden_by: 'user' },
    'button.synthetic_tv_power': { device_id: 'tv-device' },
    'sensor.synthetic_temperature': { area_id: 'living' },
  },
  devices: { 'tv-device': { name: 'TV demo' } },
  areas: { living: { name: 'Living' } },
  services: { notify: { mobile_app_tv_demo: {}, notify: {}, persistent_notification: {} } },
  config: { unit_system: { temperature: '°C' } },
};

test('the catalog is what Home Assistant has: units only when given, real states, nothing hidden', () => {
  setCatalog(buildCatalog(hass));
  const ids = catalog().ents.map(e => e.id);
  assert.ok(!ids.includes('switch.synthetic_hidden'), 'hidden entities are left out');
  assert.ok(!ids.includes('sensor.synthetic_text'), 'a text sensor is not a value');
  assert.ok(ids.includes('sensor.synthetic_offline'), 'a measured sensor counts while offline');
  assert.equal(unit23('sensor.synthetic_temperature'), ' °C');
  assert.equal(unit23('sensor.synthetic_count'), '');
  assert.equal(stName23('binary_sensor.synthetic_door', 'on'), 'Abierta');
  assert.deepEqual(
    catalog().ents.find(e => e.id === 'person.synthetic').opts.map(o => o[0]),
    ['home', 'not_home', 'Trabajo'],
  );
  assert.deepEqual(catalog().areas.map(a => a[1]), ['Living', 'Toda la casa']);
  assert.deepEqual(catalog().remotes, [{ id: 'tv', n: 'TV demo', via: 'ir', keys: [['button.synthetic_tv_power', 'Power', 'power']] }]);
  assert.deepEqual(catalog().notify.map(n => n.id), ['notify.mobile_app_tv_demo', 'notify.notify', 'hm']);
});

test('a device offers only what it supports, with its own limits', () => {
  assert.deepEqual(svcList23('light.synthetic_dim')[0][3], ['brightness_pct', '%', 1, 100, 80]);
  assert.equal(svcList23('light.synthetic_plain')[0][3], undefined);
  assert.deepEqual(svcList23('climate.synthetic_air').find(s => s[0] === 'set_temperature')[3], ['temperature', '°C', 17, 30, 24]);
  assert.equal(svcList23('climate.synthetic_fan_only').find(s => s[0] === 'set_temperature'), undefined);
});

test('all / any / none, nested, are read now and saved as Home Assistant conditions', () => {
  setCatalog(buildCatalog(hass));
  const only = {
    op: 'and',
    items: [
      { k: 'group', op: 'or', items: [{ k: 'state', e: 'person.synthetic', is: 'home', for: 0 }] },
      { k: 'group', op: 'not', items: [{ k: 'state', e: 'binary_sensor.synthetic_door', is: 'on', for: 0 }] },
    ],
  };
  assert.equal(condNow23(only.items[0]), true);
  assert.equal(condNow23(only.items[1]), false, 'the door is open, so «none» fails');
  assert.equal(condNow23(only), false);
  const u = {
    id: 'homemanager_test',
    name: 'Prueba',
    when: [
      { k: 'time', at: '07:00', days: [1, 2, 3, 4, 5] },
      { k: 'num', e: 'sensor.synthetic_temperature', op: 'above', v: 28, for: 10 },
    ],
    only,
    acts: [
      { k: 'svc', e: 'climate.synthetic_air', svc: 'set_temperature', val: 22 },
      { k: 'key', rid: 'tv', key: 'button.synthetic_tv_power' },
      { k: 'wait', min: 5 },
      { k: 'if', cond: { op: 'and', items: [{ k: 'sun', is: 'night' }] }, then: [{ k: 'notify', to: 'hm', msg: 'Hola' }], else: [] },
    ],
  };
  const ha = toHa23(u);
  assert.deepEqual(ha.triggers, [
    { trigger: 'time', at: '07:00:00', id: 'hora_1' },
    { trigger: 'numeric_state', entity_id: 'sensor.synthetic_temperature', above: 28, for: { minutes: 10 } },
  ]);
  // The weekdays only hold back the time trigger, not the other one.
  assert.deepEqual(ha.conditions[0], {
    condition: 'or',
    conditions: [
      { condition: 'not', conditions: [{ condition: 'trigger', id: 'hora_1' }] },
      { condition: 'time', weekday: ['mon', 'tue', 'wed', 'thu', 'fri'] },
    ],
  });
  assert.deepEqual(ha.conditions.slice(1), [
    { condition: 'or', conditions: [{ condition: 'state', entity_id: 'person.synthetic', state: 'home' }] },
    { condition: 'not', conditions: [{ condition: 'state', entity_id: 'binary_sensor.synthetic_door', state: 'on' }] },
  ]);
  assert.deepEqual(ha.actions, [
    { action: 'climate.set_temperature', target: { entity_id: 'climate.synthetic_air' }, data: { temperature: 22 } },
    { action: 'button.press', target: { entity_id: 'button.synthetic_tv_power' } },
    { delay: { minutes: 5 } },
    {
      if: [{ condition: 'and', conditions: [{ condition: 'state', entity_id: 'sun.sun', state: 'below_horizon' }] }],
      then: [
        {
          action: 'persistent_notification.create',
          data: { notification_id: 'homemanager:fail:homemanager_test:step1', title: 'Prueba', message: 'Hola' },
        },
      ],
    },
  ]);
  // Read back as it was; anything that is not a v23 HomeManager automation is not read.
  assert.deepEqual(fromHa23(JSON.parse(JSON.stringify(haConfig(u)))), u);
  assert.equal(fromHa23({ id: 'x', alias: 'x', variables: { homemanager: { name: 'old', steps: [] } } }), null);
  assert.match(yaml23(ha), /action: button.press/);
});
