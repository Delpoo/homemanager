import test from 'node:test';
import assert from 'node:assert/strict';
import { alertAutomation, alertPhonePlan, phonesOf } from '../../.work/model/alert-phone.js';

const rule = (extra = {}) => ({
  id: 'too-hot',
  name: 'Too hot {{ x }}',
  enabled: true,
  sources: [{ reading: 'sensor.synthetic_temperature' }],
  symbols: ['air'],
  above: 28,
  forMinutes: 10,
  level: 'warning',
  phone: 'mobile_app_synthetic_phone',
  ...extra,
});

test('an alert that names a phone becomes a Home Assistant automation that only notifies', () => {
  const automation = alertAutomation(rule());
  assert.equal(automation.id, 'homemanager_alert_too-hot');
  assert.deepEqual(automation.triggers, [
    { trigger: 'numeric_state', entity_id: 'sensor.synthetic_temperature', above: 28, for: { minutes: 10 } },
  ]);
  assert.equal(automation.actions.length, 1);
  assert.equal(automation.actions[0].action, 'notify.mobile_app_synthetic_phone');
  // A typed name cannot carry template code into Home Assistant.
  assert.ok(!automation.alias.includes('{{'));
  assert.ok(automation.actions[0].data.message.startsWith('Too hot  x ·'));
  const binary = alertAutomation(rule({ sources: [{ reading: 'binary_sensor.synthetic_door' }], above: undefined, state: 'on' }));
  assert.deepEqual(binary.triggers[0], { trigger: 'state', entity_id: 'binary_sensor.synthetic_door', to: 'on', for: { minutes: 10 } });
});

test('no phone, a phone name that is not plain, or a disabled alert: nothing is written', () => {
  assert.equal(alertAutomation(rule({ phone: undefined })), null);
  assert.equal(alertAutomation(rule({ phone: 'mobile_app; rm' })), null);
  assert.equal(alertAutomation(rule({ enabled: false })), null);
  assert.equal(alertAutomation(rule({ above: undefined })), null);
});

test('saving writes the wanted automations and removes only HomeManager alert automations no longer wanted', () => {
  const plan = alertPhonePlan([rule(), rule({ id: 'quiet', phone: undefined })], [
    'homemanager_alert_too-hot',
    'homemanager_alert_old',
    'homemanager_morning',
    'someone_else',
  ]);
  assert.deepEqual(plan.write.map(item => item.id), ['homemanager_alert_too-hot']);
  assert.deepEqual(plan.remove, ['homemanager_alert_old']);
});

test('the phones offered are the companion app notify services', () => {
  assert.deepEqual(phonesOf({ notify: { mobile_app_pixel_8: {}, persistent_notification: {}, notify: {} } }), [
    ['mobile_app_pixel_8', 'pixel 8'],
  ]);
});
