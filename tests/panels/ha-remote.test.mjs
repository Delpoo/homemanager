import test from 'node:test';
import assert from 'node:assert/strict';
import { haCommand, haPieces, haReadings, isHaKey } from '../../.work/ui/ha-remote.js';
import { assertControlLayout } from '../../src/ha/validation.mjs';

globalThis.__homemanagerLanguage = 'es';
const entity = (state, attributes = {}) => ({ state, attributes, last_updated: '2026-01-01T00:00:00Z' });

const air = entity('cool', {
  supported_features: 1 | 8 | 32 | 128 | 256,
  hvac_modes: ['off', 'cool', 'heat', 'dry'],
  fan_modes: ['auto', 'low', 'high'],
  swing_modes: ['off', 'vertical'],
  min_temp: 16,
  max_temp: 30,
  target_temp_step: 0.5,
  temperature: 23.5,
  current_temperature: 24.2,
  fan_mode: 'low',
});
const lamp = entity('on', {
  supported_color_modes: ['color_temp', 'hs'],
  brightness: 128,
  min_color_temp_kelvin: 2700,
  max_color_temp_kelvin: 6500,
  color_temp_kelvin: 3000,
});
const fan = entity('on', { supported_features: 1 | 16 | 32, percentage: 40, percentage_step: 1 });

test('a Home Assistant full control is a valid designed control, with plain identifiers', () => {
  for (const [id, state] of [
    ['climate.synthetic_air', air],
    ['light.synthetic_lamp', lamp],
    ['fan.synthetic_fan', fan],
  ]) {
    const pieces = haPieces(id, state);
    assert.ok(pieces, id);
    assert.doesNotThrow(() => assertControlLayout(pieces.remote.layout), id);
    for (const button of pieces.remote.buttons) assert.ok(isHaKey(button.id), button.id);
  }
});

test('each key sends what it says, worked out from the entity as it is now', () => {
  const { remote } = haPieces('climate.synthetic_air', air);
  const ids = remote.layout.map(piece => piece.id);
  assert.deepEqual(ids.slice(0, 2), ['ha-power', 'ha-current']);
  assert.ok(ids.includes('ha-chart'));
  assert.deepEqual(haCommand('ha-power-off', 'climate.synthetic_air', air), { service: 'turn_off' });
  const temperature = remote.layout.find(piece => piece.id === 'ha-temperature');
  assert.equal(temperature.form, 'thermo');
  assert.equal(temperature.buttons.length, 24 >= temperature.buttons.length ? temperature.buttons.length : -1);
  const last = temperature.buttons.at(-1);
  assert.equal(haCommand(last, 'climate.synthetic_air', air).data.temperature, temperature.values.max);
  const mode = remote.layout.find(piece => piece.id === 'ha-hvac');
  assert.deepEqual(haCommand(mode.buttons[2], 'climate.synthetic_air', air), {
    service: 'set_hvac_mode',
    data: { hvac_mode: 'heat' },
  });
  assert.throws(() => haCommand('ha-hvac-o9', 'climate.synthetic_air', air));
  assert.throws(() => haCommand('ha-nothing-on', 'climate.synthetic_air', air));
});

test('the pieces read the live values of their controls', () => {
  const { remote, controls } = haPieces('fan.synthetic_fan', fan);
  const readings = haReadings(controls);
  const speed = remote.layout.find(piece => piece.type === 'steps' || piece.type === 'slider');
  assert.ok(speed);
  assert.ok(speed.buttons.length <= 24);
  assert.equal(readings[remote.layout.find(piece => piece.id === 'ha-power').reading].state, 'on');
});
