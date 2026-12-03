import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceScreen } from '../../.work/model/device-screen.js';
import { nowSections } from '../../.work/model/now.js';
import { deviceCatalog } from '../../.work/model/device-catalog.js';
import { syntheticRegistry } from '../browser/fixtures/registry.js';
const now = Date.parse('2026-10-30T00:00:05Z');
const rooms = [
  { id: 'kitchen', label: 'Cocina' },
  { id: 'living', label: 'Living' },
];
const meter = () => ({
  id: 'meter',
  roomId: 'kitchen',
  kind: 'energy',
  display: { label: 'Medidor de energía', icon: 'mdi:flash' },
  bindings: {
    deviceId: 'meter-six',
    entityId: 'sensor.energy_meter_6ch_total_power',
    readings: ['sensor.energy_meter_6ch_today', 'sensor.energy_meter_voltage', 'sensor.energy_meter_current'],
  },
});
test('six-channel/20-entity screen groups every channel, caps big values, preserves inputs and IDs', () => {
  const device = meter(),
    hass = syntheticRegistry(),
    before = structuredClone({ device, hass });
  const screen = deviceScreen(device, hass, rooms, now);
  assert.equal(screen.channels.length, 6);
  assert.deepEqual(screen.channels[0], {
    name: 'Canal 1',
    now: '640 W',
    today: '0,4 kWh',
    watts: 640,
    entityIds: ['sensor.energy_meter_6ch_channel_1_power', 'sensor.energy_meter_6ch_channel_1_energy'],
  });
  assert.deepEqual(
    screen.values.map(value => value.name),
    ['Potencia total', 'Energía de hoy', 'Tensión'],
  );
  assert.equal(screen.readings[0].name, 'Corriente');
  assert.deepEqual(
    screen.readingGroups.map(group => group.name),
    ['Corriente'],
  );
  assert.equal(screen.age, 5000);
  assert.equal(screen.health, 'online');
  assert.equal(screen.diagnosis.length, 1);
  assert.equal(screen.controls.length, 0);
  const visible = JSON.stringify(
    [screen.values, screen.readings].map(list => list.map(({ name, value }) => ({ name, value }))),
  );
  assert.doesNotMatch(visible, /_|DO NOT SHOW|sensor\./);
  assert.deepEqual({ device, hass }, before);
});
test('climate exposes live setpoint, bounds and human mode options without optimistic state', () => {
  const hass = syntheticRegistry();
  hass.states['climate.synthetic_air'].attributes = {
    supported_features: 385,
    min_temp: 16,
    max_temp: 30,
    temperature: 22,
    target_temp_step: 0.5,
    hvac_modes: ['off', 'cool', 'heat', 'dry', 'fan_only'],
  };
  const device = { ...meter(), kind: 'ac', bindings: { deviceId: 'device-3', entityId: 'climate.synthetic_air' } };
  const screen = deviceScreen(device, hass, rooms, now);
  assert.equal(screen.controls.find(control => control.kind === 'stepper').value, 22);
  assert.deepEqual(
    screen.controls.find(control => control.id === 'hvac').options.map(option => option.label),
    ['Apagado', 'Frío', 'Calor', 'Seco', 'Ventilar'],
  );
  hass.states['climate.synthetic_air'].state = 'unavailable';
  assert.equal(deviceScreen(device, hass, rooms, now).controls.length, 0);
});
test('an assumed (IR/RF) state is estimated: the last command is never marked as the current mode or power', () => {
  const hass = syntheticRegistry();
  hass.states['climate.synthetic_air'].state = 'cool';
  hass.states['climate.synthetic_air'].attributes = {
    supported_features: 385,
    min_temp: 16,
    max_temp: 30,
    temperature: 22,
    hvac_modes: ['off', 'cool', 'heat'],
    assumed_state: true,
  };
  const device = { ...meter(), kind: 'ac', bindings: { deviceId: 'device-3', entityId: 'climate.synthetic_air' } };
  const screen = deviceScreen(device, hass, rooms, now);
  assert.equal(screen.health, 'estimated');
  assert.equal(screen.controls.find(control => control.id === 'hvac').value, null);
  assert.equal(screen.controls.find(control => control.kind === 'toggle')?.value ?? null, null);
  const air = { ...device, roomId: 'living' };
  const active = nowSections([air], rooms, hass, now).find(section => section.id === 'active');
  assert.equal(active.rows[0].estimated, true);
  // The setpoint is what was asked for, and is labelled as a target.
  assert.equal(screen.controls.find(control => control.kind === 'stepper').value, 22);
  delete hass.states['climate.synthetic_air'].attributes.assumed_state;
  const live = deviceScreen(device, hass, rooms, now);
  assert.equal(live.health, 'online');
  assert.equal(live.controls.find(control => control.id === 'hvac').value, 'cool');
});
test('legacy primary infers a registry device for reading only; missing/excluded/reassigned entities never leak', () => {
  const hass = syntheticRegistry(),
    device = meter();
  delete device.bindings.deviceId;
  delete device.bindings.readings;
  const before = structuredClone(device);
  assert.equal(deviceScreen(device, hass, rooms, now).channels.length, 6);
  assert.deepEqual(device, before);
  device.bindings.deviceId = 'device-3';
  let screen = deviceScreen(device, hass, rooms, now);
  assert.equal(screen.channels.length, 0);
  assert.equal(screen.health, 'unknown');
  assert.ok(screen.issues.includes('device-mismatch'));
  assert.equal(screen.controls.length, 0);
  const alone = { ...meter(), bindings: { entityId: 'sensor.alone' } };
  hass.states['sensor.alone'] = { state: '7', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } };
  assert.equal(deviceScreen(alone, hass, rooms, now).values[0].value, '7 °C');
  assert.equal(deviceScreen(alone, hass, rooms, now).age, null);
  assert.equal(deviceScreen(alone, hass, rooms, now).diagnosis.length, 0);
});
test('all useful readings remain accessible, while hidden, disabled and configuration readings stay excluded', () => {
  const hass = syntheticRegistry();
  hass.entities['sensor.energy_meter_6ch_channel_2_power'].hidden_by = 'user';
  const screen = deviceScreen(meter(), hass, rooms, now);
  assert.equal(screen.channels[1].now, '—');
  assert.equal(screen.diagnosis.length, 1);
  assert.equal(
    screen.readings.some(reading => reading.entityId.includes('configuration')),
    false,
  );
  assert.equal(screen.channels[5].name, 'Canal 6');
});
test('Ahora only has nonempty sections, groups climate by space, filters rooms and avoids duplicate meter totals', () => {
  const hass = syntheticRegistry();
  const climate = {
    id: 'sensor',
    roomId: 'living',
    kind: 'sensor',
    display: { label: 'Sensor', icon: 'mdi:thermometer' },
    bindings: { entityId: 'sensor.synthetic_2_temperature', deviceId: 'device-2' },
  };
  let sections = nowSections([meter(), { ...meter(), id: 'duplicate' }, climate], rooms, hass, now);
  assert.deepEqual(
    sections.map(section => section.id),
    ['climate', 'energy'],
  );
  assert.equal(sections.find(section => section.id === 'energy').rows.length, 1);
  assert.equal(sections[0].rows[0].name, 'Living');
  assert.deepEqual(
    nowSections([meter(), climate], rooms, hass, now, 'living').map(section => section.id),
    ['climate'],
  );
  assert.deepEqual(nowSections([], rooms, hass, now), []);
});
test("0.16: a space's climate comes from what measures its air, never a plant's soil or a meter's own heat", () => {
  const hass = syntheticRegistry();
  const reading = (state, deviceClass, unit) => ({
    state,
    attributes: { device_class: deviceClass, unit_of_measurement: unit },
  });
  hass.states['sensor.soil_moisture'] = reading('40', 'moisture', '%');
  hass.states['sensor.soil_temperature'] = reading('37.6', 'temperature', '°C');
  hass.states['sensor.meter_chip_temperature'] = reading('33.5', 'temperature', '°C');
  const plant = {
    id: 'plant',
    roomId: 'living',
    kind: 'plant',
    display: { label: 'Planta', icon: 'mdi:flower' },
    bindings: { entityId: 'sensor.soil_moisture', readings: ['sensor.soil_temperature'] },
  };
  const air = {
    id: 'sensor',
    roomId: 'living',
    kind: 'sensor',
    display: { label: 'Sensor', icon: 'mdi:thermometer' },
    bindings: { entityId: 'sensor.synthetic_2_temperature', deviceId: 'device-2' },
  };
  const hot = meter();
  hot.bindings.readings = [...hot.bindings.readings, 'sensor.meter_chip_temperature'];
  const rows = nowSections([plant, hot, air], rooms, hass, now).find(section => section.id === 'climate').rows;
  assert.deepEqual(
    rows.map(row => [row.name, row.id]),
    [['Living', 'sensor']],
  );
  // A setting with a temperature class (a «comfort» limit) is not what the room measures: a sensor bound by
  // its humidity, with its temperature as a reading and the limit on the same device.
  const th = {
    states: {
      'sensor.th_humidity': reading('39.8', 'humidity', '%'),
      'sensor.th_temperature': reading('27.5', 'temperature', '°C'),
      'number.th_comfort_temperature_min': reading('19', 'temperature', '°C'),
    },
    entities: {
      'sensor.th_humidity': { device_id: 'th' },
      'sensor.th_temperature': { device_id: 'th' },
      'number.th_comfort_temperature_min': { device_id: 'th', entity_category: 'config' },
    },
    devices: { th: { name: 'T.H.' } },
  };
  const bath = {
    id: 'bath',
    roomId: 'living',
    kind: 'sensor',
    display: { label: 'T.H.', icon: 'mdi:thermometer' },
    bindings: {
      entityId: 'sensor.th_humidity',
      deviceId: 'th',
      readings: ['number.th_comfort_temperature_min', 'sensor.th_temperature'],
    },
  };
  const [row] = nowSections([bath], rooms, th, now).find(section => section.id === 'climate').rows;
  assert.match(row.temp, /^27[.,]5°$/);
});
test('quick-off is an explicit supported command and pending/unknown runtime does not invent activity', () => {
  const hass = { states: { 'light.synthetic': { state: 'on', attributes: {} } } };
  const device = { ...meter(), kind: 'light', bindings: { entityId: 'light.synthetic' } };
  let sections = nowSections([device], rooms, hass, now);
  assert.deepEqual(sections[0].rows[0].off, { service: 'turn_off' });
  sections = nowSections([device], rooms, hass, now, null, { meter: { value: 'unknown', confidence: 'sent' } });
  assert.equal(sections[0].rows[0].value, 'Encendido');
  hass.states['light.synthetic'].state = 'off';
  assert.deepEqual(nowSections([device], rooms, hass, now, null, { meter: { value: 'on', confidence: 'sent' } }), []);
});
test('device activity retains the four command terms and sanitizes untrusted labels and values', () => {
  const activity = ['Enviado', 'en el aire', 'confirmado', 'No se pudo enviar'].map((message, index) => ({
    deviceId: 'meter',
    message,
    updatedAt: now + index,
    actionLabel: 'sensor.secret_name',
    value: 'fan_only',
    tone: 'neutral',
  }));
  const screen = deviceScreen(meter(), syntheticRegistry(), rooms, now, activity);
  assert.equal(screen.activity.length, 4);
  assert.ok(screen.activity.some(entry => entry.message.startsWith('en el aire')));
  assert.doesNotMatch(JSON.stringify(screen.activity), /_|sensor\./);
});

test('a cumulative energy reading is never labeled as today without evidence in its name', () => {
  const hass = syntheticRegistry();
  hass.states['sensor.energy_meter_6ch_channel_1_energy'].attributes.friendly_name =
    'Energy_meter_6ch_Channel_1_Energía acumulada';
  const screen = deviceScreen(meter(), hass, rooms, now);
  assert.equal(screen.channels[0].today, '—');
  assert.ok(screen.readings.some(reading => reading.name === 'Canal 1 · Energía acumulada'));
});

test('0.7 configured panel actions keep their explicit IDs, labels and ordering', () => {
  const device = meter();
  device.bindings.advancedPopupId = 'legacy-panel';
  const screen = deviceScreen(device, syntheticRegistry(), rooms, now, [], {
    'legacy-panel': { controls: [{ actionId: 'existing-action', label: 'Control anterior' }] },
  });
  assert.deepEqual(screen.actions, [{ id: 'existing-action', label: 'Control anterior' }]);
});

test('other useful domains remain readable without exposing commands for an unbound secondary entity', () => {
  const hass = syntheticRegistry();
  hass.entities['select.synthetic_mode'] = { device_id: 'meter-six', has_entity_name: true };
  hass.states['select.synthetic_mode'] = {
    state: 'auto',
    attributes: { friendly_name: 'Medidor de energía Modo de lectura' },
  };
  const screen = deviceScreen(meter(), hass, rooms, now);
  assert.ok(screen.readings.some(reading => reading.name === 'Modo de lectura' && reading.value === 'Automático'));
  assert.equal(screen.controls.length, 0);
});

test('six channels recognize Power 1, Channel 1 Power and Canal 1 · Potencia independently of the manufacturer', () => {
  for (const label of [
    index => `Power ${index}`,
    index => `Channel ${index} Power`,
    index => `Canal ${index} · Potencia`,
  ]) {
    const hass = syntheticRegistry();
    for (let index = 1; index <= 6; index++) {
      hass.states[`sensor.energy_meter_6ch_channel_${index}_power`].attributes.friendly_name = label(index);
      hass.states[`sensor.energy_meter_6ch_channel_${index}_energy`].attributes.friendly_name = `Energy ${index} Today`;
    }
    const original = structuredClone(hass);
    const screen = deviceScreen(meter(), hass, rooms, now);
    assert.equal(screen.channels.length, 6);
    assert.deepEqual(
      screen.channels.map(row => row.name),
      Array.from({ length: 6 }, (_, index) => `Canal ${index + 1}`),
    );
    assert.equal(screen.channels[0].now, '640 W');
    assert.equal(screen.channels[0].today, '0,4 kWh');
    assert.deepEqual(
      screen.values.map(value => value.summaryLabel ?? value.name),
      ['Ahora', 'Hoy', 'Tensión'],
    );
    const exposed = [...screen.values, ...screen.readings]
      .map(reading => reading.entityId)
      .concat(screen.channels.flatMap(row => row.entityIds))
      .sort();
    assert.deepEqual(
      exposed,
      deviceCatalog(hass)
        .find(device => device.deviceId === 'meter-six')
        .readings.map(reading => reading.entityId)
        .sort(),
    );
    assert.deepEqual(hass, original);
    hass.locale.language = 'en-US';
    const english = deviceScreen(meter(), hass, rooms, now);
    assert.equal(english.channels[5].name, 'Channel 6');
    assert.equal(english.values[2].name, 'Voltage');
  }
});

test('a sensor without channels has no empty table and energy without daily evidence stays in other readings', () => {
  const hass = syntheticRegistry();
  const sensor = { ...meter(), bindings: { deviceId: 'device-2', entityId: 'sensor.synthetic_2_temperature' } };
  assert.deepEqual(deviceScreen(sensor, hass, rooms, now).channels, []);
  for (let index = 1; index <= 6; index++) {
    const power = `sensor.energy_meter_6ch_channel_${index}_power`;
    delete hass.states[power];
    delete hass.entities[power];
    hass.states[`sensor.energy_meter_6ch_channel_${index}_energy`].attributes.friendly_name = `Energy ${index}`;
  }
  const screen = deviceScreen(meter(), hass, rooms, now);
  assert.equal(screen.channels.length, 0);
  assert.equal(screen.readings.filter(reading => /^Canal \d+ · Energía$/.test(reading.name)).length, 6);
});

test('duplicate channel measurements remain readable and bars compare watts across units without inventing unavailable values', () => {
  const hass = syntheticRegistry();
  const first = hass.states['sensor.energy_meter_6ch_channel_1_power'];
  first.state = '0.64';
  first.attributes.unit_of_measurement = 'kW';
  hass.entities['sensor.another_reading'] = { device_id: 'meter-six' };
  hass.states['sensor.another_reading'] = {
    state: '123',
    attributes: { friendly_name: 'Power 1', device_class: 'power', unit_of_measurement: 'W' },
  };
  hass.states['sensor.energy_meter_6ch_channel_2_power'].state = 'unavailable';
  const screen = deviceScreen(meter(), hass, rooms, now);
  assert.equal(screen.channels[0].watts, 640);
  assert.equal(screen.channels[1].watts, null);
  assert.equal(screen.channels[1].now, 'No disponible');
  assert.ok(screen.readings.some(reading => reading.entityId === 'sensor.another_reading'));
});

test('a button entity is named by what it does, not "Press"', () => {
  const hass = {
    states: { 'button.robot_deep': { state: 'unknown', attributes: { friendly_name: 'Robot Deep' } } },
    entities: { 'button.robot_deep': { entity_id: 'button.robot_deep', device_id: 'r1' } },
    devices: { r1: { id: 'r1', name: 'Robot' } },
  };
  const device = {
    id: 'robot',
    kind: 'vacuum',
    roomId: null,
    position: { x: 0.5, y: 0.5 },
    display: { label: 'Robot', icon: 'mdi:robot-vacuum' },
    bindings: { entityId: 'button.robot_deep', deviceId: 'r1' },
  };
  const press = deviceScreen(device, hass, [], Date.now()).controls.find(control => control.id === 'press');
  assert.equal(press.buttons[0].label, 'Deep');
});
