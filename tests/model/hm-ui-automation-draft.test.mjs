// What the editor of automations offers of a home and how it reads and writes one for Home Assistant
// (src/hm-ui/model/automation-catalog.ts and automation-draft.ts, docs/hm-ui-model.md «Creating and editing them»).
// What it writes here, tests/integration/test_automation_config.py gives to a real Home Assistant core.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createModel } from '../../.work/hm-ui/model/model.js';
import {
  buttonName,
  configOf,
  draftOf,
  remoteOf,
  remotesOf,
  thingOf,
  thingsOf,
  toHa,
} from '../../.work/hm-ui/model/test-entry.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

const { about: _about, ...written } = JSON.parse(
  readFileSync(new URL('../fixtures/automation-drafts.json', import.meta.url), 'utf8'),
);
const known = {
  remoteOf: entity => (entity === 'button.desk_light_rf_on' ? 'rf:desk-light' : ''),
  acts: (_entity, service) => service !== 'something_else',
};
const read = (config, more = {}) => draftOf({ id: 'x', alias: 'X', ...config, ...more }, known);

for (const [name, { draft, config }] of Object.entries(written))
  test(`${name}: what the editor writes is what it reads back`, () => {
    assert.deepEqual(toHa(draft), config);
    assert.deepEqual(draftOf({ id: 'x', alias: draft.name, ...config }, known), draft);
  });

test('the same thing written in Home Assistant’s other ways is read the same', () => {
  const lamp = { entity_id: 'light.reading_lamp' };
  const plain = {
    triggers: [
      { trigger: 'time', at: '07:00:00' },
      { trigger: 'state', entity_id: 'binary_sensor.back_door', to: 'on', for: { minutes: 5 } },
      { trigger: 'numeric_state', entity_id: 'sensor.lounge_temperature', above: 25 },
      { trigger: 'sun', event: 'sunset', offset: '-00:30:00' },
    ],
    conditions: [{ condition: 'or', conditions: [{ condition: 'state', entity_id: 'light.a', state: 'on' }] }],
    actions: [
      { action: 'light.turn_on', target: lamp },
      { delay: { minutes: 90 } },
      {
        if: [{ condition: 'and', conditions: [{ condition: 'time', after: '08:00:00', before: '09:00:00' }] }],
        then: [],
      },
    ],
  };
  const other = {
    trigger: [
      { platform: 'time', at: ['07:00'] },
      { platform: 'state', entity_id: ['binary_sensor.back_door'], to: ['on'], for: '00:05:00', enabled: true },
      { platform: 'numeric_state', entity_id: 'sensor.lounge_temperature', above: '25', for: { minutes: 0 } },
      { platform: 'sun', event: 'sunset', offset: -1800 },
    ],
    condition: { or: [{ condition: 'state', entity_id: ['light.a'], state: ['on'] }] },
    action: [
      { service: 'light.turn_on', target: { entity_id: ['light.reading_lamp'] }, data: {}, metadata: {} },
      { delay: { hours: 1, minutes: 30, seconds: 0 } },
      { if: { condition: 'time', after: '08:00', before: '09:00' }, then: [], else: [] },
    ],
  };
  assert.ok(read(plain));
  assert.deepEqual(read(other), read(plain));
});

test('one that says anything the editor does not know is not given to it', () => {
  const base = { triggers: [], conditions: [], actions: [] };
  assert.ok(read(base));
  const trigger = t => ({ ...base, triggers: [t] });
  const condition = c => ({ ...base, conditions: [c] });
  const action = a => ({ ...base, actions: [a] });
  const state = { entity_id: 'light.a', to: 'on', trigger: 'state' };
  const turnOn = { action: 'light.turn_on', target: { entity_id: 'light.a' } };
  const unknown = {
    blueprint: { ...base, use_blueprint: { path: 'a.yaml', input: {} } },
    'from a state': trigger({ ...state, from: 'off' }),
    'several entities': trigger({ ...state, entity_id: ['light.a', 'light.b'] }),
    'several states': trigger({ ...state, to: ['on', 'off'] }),
    'any change': trigger({ trigger: 'state', entity_id: 'light.a' }),
    'an attribute': trigger({ ...state, attribute: 'brightness' }),
    'a trigger turned off': trigger({ ...state, enabled: false }),
    'a trigger with its own name': trigger({ ...state, id: 'mine' }),
    'seconds held': trigger({ ...state, for: { seconds: 30 } }),
    'a template held': trigger({ ...state, for: '{{ 5 }}' }),
    'a helper’s hour': trigger({ trigger: 'time', at: 'input_datetime.wake' }),
    'an hour with seconds': trigger({ trigger: 'time', at: '07:00:30' }),
    'between two values': trigger({ trigger: 'numeric_state', entity_id: 'sensor.a', above: 1, below: 5 }),
    'above another entity': trigger({ trigger: 'numeric_state', entity_id: 'sensor.a', above: 'sensor.b' }),
    'a device trigger': trigger({ trigger: 'device', device_id: 'x', domain: 'light', type: 'turned_on' }),
    'an event': trigger({ trigger: 'event', event_type: 'x' }),
    'a template condition': condition("{{ is_state('light.a', 'on') }}"),
    'a trigger condition': condition({ condition: 'trigger', id: 'mine' }),
    'only after an hour': condition({ condition: 'time', after: '08:00:00' }),
    'a sun condition': condition({ condition: 'sun', after: 'sunset' }),
    'an area': action({ action: 'light.turn_on', target: { area_id: 'x' } }),
    'an area besides': action({ action: 'light.turn_on', target: { entity_id: 'light.a', area_id: 'x' } }),
    'other data': action({ ...turnOn, data: { brightness_pct: 40, transition: 3 } }),
    'a brightness of 255': action({ ...turnOn, data: { brightness: 128 } }),
    'a template in the data': action({ ...turnOn, data: { brightness_pct: '{{ 40 }}' }, extra: 1 }),
    'an action the editor does not have': action({ action: 'light.something_else', target: { entity_id: 'light.a' } }),
    'an action over another domain': action({ action: 'homeassistant.turn_on', target: { entity_id: 'light.a' } }),
    'a button of nobody': action({ action: 'button.press', target: { entity_id: 'button.other' } }),
    'a step with its own name': action({ ...turnOn, alias: 'Lamp' }),
    'a choice': action({ choose: [], default: [] }),
    'a wait for something': action({ wait_template: '{{ true }}' }),
    'a wait of seconds': action({ delay: { seconds: 30 } }),
    'an answer kept': action({ ...turnOn, response_variable: 'x' }),
    'no actions named': { ...base, actions: [{}] },
  };
  for (const [name, config] of Object.entries(unknown)) assert.equal(read(config), null, name);
});

test('the days of an hour are its own, and a condition of the person’s is not taken for them', () => {
  const at = { trigger: 'time', at: '07:00:00' };
  const days = { condition: 'time', weekday: ['mon'] };
  const alone = read({ triggers: [at], conditions: [days], actions: [] });
  assert.deepEqual([alone.when[0].days, alone.only.items], [[1], []]);
  // as the first editor of HomeManager wrote it
  const named = read({ triggers: [{ ...at, id: 'hora_1' }], conditions: [days], actions: [] });
  assert.deepEqual(named, alone);
  // the days hold back everything here: the editor has no way to say it
  const both = [at, { trigger: 'sun', event: 'sunset' }];
  assert.equal(read({ triggers: both, conditions: [days], actions: [] }), null);
});

test('what the editor does not show of one stays, and going back by hand is no change', () => {
  const saved = {
    id: 'x',
    alias: 'X',
    description: 'Kept',
    trigger: [{ platform: 'time', at: '07:00' }],
    condition: [],
    action: [{ service: 'light.turn_on', target: { entity_id: 'light.a' } }],
    mode: 'restart',
    max: 3,
    variables: { homemanager: { v: 23, name: 'X' }, limit: 5 },
  };
  const draft = draftOf(saved, known);
  assert.equal(configOf(draft, saved, saved), saved);
  const next = configOf({ ...draft, name: 'Y' }, saved, saved);
  assert.deepEqual(next, {
    id: 'x',
    alias: 'Y',
    description: 'Kept',
    mode: 'restart',
    max: 3,
    // the model the first editor kept there would no longer be what the automation does
    variables: { limit: 5 },
    triggers: [{ trigger: 'time', at: '07:00:00' }],
    conditions: [],
    actions: [{ action: 'light.turn_on', target: { entity_id: 'light.a' } }],
  });
  assert.equal(configOf(draft, next, saved), saved);
});

test('only what Home Assistant has is offered, and what it does not say is not made up', () => {
  const world = demoWorld();
  const { states, registry } = world.ha;
  const say = (id, state, attributes = {}) => (states[id] = { state, attributes });
  say('light.reading_lamp', 'on', { supported_color_modes: ['brightness'], friendly_name: 'Reading lamp' });
  say('light.ceiling_fan_light', 'off', { supported_color_modes: ['onoff'] });
  say('climate.office_ac', 'off', { hvac_modes: ['off', 'heat', 'nap'], min_temp: 7, max_temp: 21 });
  say('sensor.gone', 'unavailable', { unit_of_measurement: 'W' });
  say('sensor.wash', 'rinse', { options: ['rinse', 'spin'] });
  say('switch.water_pump', 'unavailable');
  say('light.hidden', 'on');
  say('switch.inner', 'on');
  registry['light.hidden'] = { hidden: true };
  registry['switch.inner'] = { entity_category: 'config' };
  say('button.den_power', 'unknown', { homemanager_ir_remote: 'den-ac', friendly_name: 'Den AC Power' });
  say('button.other', 'unknown', { friendly_name: 'Other' });
  world.ha.controls['ir:den-ac'].name = 'Den AC';
  const model = createModel(world);
  const ids = thingsOf(model).map(t => t.id);
  for (const id of [
    'light.hidden',
    'switch.inner',
    'button.other',
    'automation.night_mode',
    'plant.basil',
    'light.none',
  ])
    assert.ok(!ids.includes(id), id);
  assert.deepEqual(new Set(ids).size, ids.length);
  assert.equal(thingOf(model, 'light.none'), null);
  // one that is not offered is still named where an automation has it
  assert.equal(thingOf(model, 'light.hidden').st, 'on');

  assert.deepEqual(thingOf(model, 'light.reading_lamp').takes, { brightness_pct: [1, 100, 80] });
  assert.deepEqual(thingOf(model, 'light.ceiling_fan_light').takes, {});
  const air = thingOf(model, 'climate.office_ac');
  assert.deepEqual(air.takes, { temperature: [7, 21, 21] });
  assert.deepEqual(
    air.opts.map(([v, [es]]) => [v, es]),
    [
      ['off', 'Apagado'],
      ['heat', 'Calor'],
      ['nap', 'nap'],
    ],
  );
  const pump = thingOf(model, 'switch.water_pump');
  assert.deepEqual([pump.st, pump.opts.map(o => o[0])], [null, ['on', 'off']]);
  const { k, st, unit } = thingOf(model, 'sensor.gone');
  assert.deepEqual([k, st, unit], ['num', null, 'W']);
  assert.deepEqual([thingOf(model, 'sensor.freezer_temperature').st, thingOf(model, 'sensor.wash').k], [-18, 'state']);
  assert.deepEqual(
    thingOf(model, 'binary_sensor.back_door').opts.map(([v, [, en]]) => [v, en]),
    [
      ['on', 'Open'],
      ['off', 'Closed'],
    ],
  );
  assert.deepEqual(remotesOf(model), [{ id: 'ir:den-ac', keys: [['button.den_power', 'Power']] }]);
  assert.deepEqual([remoteOf(model, 'button.other'), buttonName(model, 'button.other')], ['', 'Other']);
});
