// What a person asks of a device and what became of it (src/hm-ui/model/orders.ts, docs/hm-ui-model.md «Orders»), over
// the invented demo home and a server that is a function here. Nothing is mounted and nothing real is reached.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { refusal } from '../../.work/hm-ui/adapter/test-entry.js';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { ANSWER_MS, CONFIRM_MS, KEEP_MS, createOrders, planOrder } from '../../.work/hm-ui/model/test-entry.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => mock.timers.reset());
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
};
const pass = async ms => {
  await settle();
  mock.timers.tick(ms);
  await settle();
};
const press = (control_id, button_id) => ({ type: 'homemanager/remotes/press', control_id, button_id });
const call = (entity_id, service, service_data = {}) => {
  const domain = entity_id.split('.')[0];
  return { type: 'call_service', domain, service, service_data, target: { entity_id } };
};

/** The demo home with its orders. `states`: what Home Assistant says besides; `answer`: what the server does. */
function lab({ states = {}, online = () => true } = {}) {
  const world = demoWorld();
  const say = given => {
    for (const [id, s] of Object.entries(given)) {
      const was = world.ha.states[id] ?? { state: 'unknown', attributes: {} };
      const state = { state: s.state ?? was.state, attributes: { ...was.attributes, ...s.attributes } };
      world.ha.states = { ...world.ha.states, [id]: state };
    }
  };
  say(states);
  const model = createModel(world);
  const sent = [];
  const waiting = [];
  const it = {
    model,
    sent,
    said: [],
    /** What the next messages are answered; past them, `sent`. 'wait': not until `answer`. */
    next: [],
    answer: value => waiting.shift()(value ?? { result: 'sent', via: 'ir', emitter: null }),
    report: given => {
      say(given);
      model.replaceWorld(world);
      it.orders.check();
    },
    phases: () => it.said.map(o => (o ? o.phase + (o.waiting ? '…' : '') : null)),
  };
  it.orders = createOrders({
    model,
    online,
    send: async message => {
      sent.push(message);
      const fate = it.next.shift();
      if (fate === 'wait') return new Promise(r => waiting.push(r));
      if (fate !== undefined) throw fate;
      return { result: 'sent', via: 'ir', emitter: null };
    },
  });
  it.orders.subscribe(o => it.said.push(o));
  return it;
}
const AIR = {
  attributes: {
    hvac_modes: ['off', 'cool', 'heat', 'dry', 'fan_only', 'heat_cool'],
    fan_modes: ['Auto', 'Low', 'Medium', 'High'],
    swing_modes: ['off', 'vertical'],
    target_temp_step: 1,
    min_temp: 17,
    max_temp: 24,
  },
};

/** What a wish of a symbol sends, or why nothing. */
function plans(states) {
  const { model } = lab({ states });
  return (id, wish) => {
    const { states: all, controls } = model.ha();
    const around = { live: model.liveValues(id), states: all, buttonsOf: c => controls[c]?.buttons };
    const plan = planOrder(model.symbol(id), wish, around);
    return typeof plan === 'string' ? plan : plan.messages;
  };
}

test('a wish goes by the button of the symbol’s control that serves it, else by an action of its entity', () => {
  const plan = plans({ 'climate.office_ac': AIR, 'cover.lounge_blind': {} });
  // a remote with one button for on and off, and one with a button for each
  assert.deepEqual(plan('lounge-ac', { fn: 'power', to: false }), [press('ir:lounge-ac', 'power')]);
  assert.deepEqual(plan('office-ac', { fn: 'power', to: false }), [press('ir:office-ac', 'apagar')]);
  assert.deepEqual(plan('desk-light', { fn: 'power', to: true }), [press('rf:desk-light', 'light-on')]);
  assert.deepEqual(plan('desk-light', { fn: 'power', to: false }), [press('rf:desk-light', 'light-off')]);
  assert.deepEqual(plan('lounge-ac', { fn: 'temp', by: 2 }), Array(2).fill(press('ir:lounge-ac', 'temp-up')));
  assert.deepEqual(plan('lounge-blind', { fn: 'coverPad', to: 'stop' }), [press('rf:lounge-blind', 'stop')]);
  assert.deepEqual(plan('ceiling-fan', { fn: 'speed', to: 3, of: 5 }), [press('rf:ceiling-fan', 'speed-3')]);
  assert.deepEqual(plan('ceiling-fan', { fn: 'lightOn', to: true }), [press('rf:ceiling-fan', 'lamp')]);
  // no button for it: its entity
  assert.deepEqual(plan('ceiling-fan', { fn: 'speed', to: 2, of: 5 }), [
    call('fan.ceiling_fan', 'set_percentage', { percentage: 40 }),
  ]);
  assert.deepEqual(plan('office-ac', { fn: 'acMode', to: 'auto' }), [
    call('climate.office_ac', 'set_hvac_mode', { hvac_mode: 'heat_cool' }),
  ]);
  assert.deepEqual(plan('office-ac', { fn: 'acFan', to: 'mid' }), [
    call('climate.office_ac', 'set_fan_mode', { fan_mode: 'Medium' }),
  ]);
  assert.deepEqual(plan('office-ac', { fn: 'swing', to: true }), [
    call('climate.office_ac', 'set_swing_mode', { swing_mode: 'vertical' }),
  ]);
  assert.deepEqual(plan('lounge-blind', { fn: 'position', to: 30 }), [
    call('cover.lounge_blind', 'set_cover_position', { position: 30 }),
  ]);
  // only Home Assistant's: turned on or off outright when what it is at is known, never blindly toggled then
  assert.deepEqual(plan('boiler', { fn: 'power', to: true }), [call('switch.boiler', 'turn_on')]);
  assert.deepEqual(plan('boiler', { fn: 'power' }), [call('switch.boiler', 'toggle')]);
  assert.deepEqual(plan('reading-lamp', { fn: 'bright', to: 40 }), [
    call('light.reading_lamp', 'turn_on', { brightness_pct: 40 }),
  ]);
  // the on and off of what has none of its own
  assert.deepEqual(plan('mop', { fn: 'power' }), [call('vacuum.mop_robot', 'start')]);
  assert.deepEqual(plan('office-shutter', { fn: 'power', to: true }), [call('cover.office_shutter', 'open_cover')]);
  // a piece's own button, and never one of a control or a part that is not the symbol's
  const own = { fn: 'power', to: true, press: { control: 'ir:lounge-ac', buttons: ['heat'] } };
  assert.deepEqual(plan('lounge-ac', own), [press('ir:lounge-ac', 'heat')]);
  assert.deepEqual(plan('desk-light', own), [press('rf:desk-light', 'light-on')]);
});

test('what cannot be sent says why and sends nothing', async () => {
  const plan = plans();
  assert.equal(plan('den-ac', { fn: 'temp', by: 1, entity: 'climate.other' }), 'unknown_value');
  assert.equal(plan('desk-light', { fn: 'bright', to: 50 }), 'no_way');
  assert.equal(plan('lounge-ac', { fn: 'acMode', to: 'dry' }), 'no_way', 'the entity does not list that mode');
  assert.equal(plan('mop', { fn: 'rooms', to: 'kitchen' }), 'no_way');
  // so many steps from a level nobody knows lead nowhere known
  const warm = { control: 'ir:den-ac', buttons: ['warmer'] };
  assert.equal(plan('den-ac', { fn: 'temp', to: 26, by: 2, press: warm }), 'unknown_value');
  assert.equal(plan('den-ac', { fn: 'temp', by: 1, press: warm }).length, 1, 'one step up is one step up');

  let connected = false;
  const it = lab({ online: () => connected });
  assert.equal(it.orders.send('boiler', { fn: 'power', to: true }), 'offline');
  assert.equal(it.orders.send('nobody', { fn: 'power' }), 'no_way');
  connected = true;
  await pass(ANSWER_MS);
  assert.deepEqual([it.sent, it.said], [[], []], 'nor is it kept for later');
});

test('received is not confirmed: only Home Assistant reporting what was asked confirms it', async () => {
  const it = lab();
  it.next = ['wait'];
  assert.equal(it.orders.send('boiler', { fn: 'power', to: true }, { what: 'Turn on', from: 'x' }), null);
  assert.equal(it.orders.of('boiler').phase, 'sending');
  await pass(1000);
  assert.deepEqual(it.phases(), ['sending'], 'no answer yet');
  it.answer({ context: { id: '1' } });
  await settle();
  assert.deepEqual(it.phases(), ['sending', 'received…']);
  assert.equal(it.model.liveValues('boiler').on, false, 'what is shown is what Home Assistant says');
  // another change of the home, and another state of the same entity
  it.report({ 'light.reading_lamp': { state: 'off' } });
  it.report({ 'switch.boiler': { state: 'unavailable' } });
  assert.equal(it.orders.of('boiler').phase, 'received');
  it.report({ 'switch.boiler': { state: 'on' } });
  assert.deepEqual(it.phases(), ['sending', 'received…', 'confirmed']);
  const { what, from, by } = it.orders.of('boiler');
  assert.deepEqual({ what, from, by }, { what: 'Turn on', from: 'x', by: 'state' });
  await pass(KEEP_MS);
  assert.deepEqual([it.orders.of('boiler'), it.phases().at(-1)], [null, null], 'then it is told no longer');
  assert.equal(it.sent.length, 1);
});

test('a state that came before the answer confirms once the answer comes, not before', async () => {
  const it = lab();
  it.next = ['wait'];
  it.orders.send('boiler', { fn: 'power', to: true });
  await settle();
  it.report({ 'switch.boiler': { state: 'on' } });
  assert.equal(it.orders.of('boiler').phase, 'sending');
  it.answer({});
  await settle();
  assert.deepEqual(it.phases(), ['sending', 'confirmed']);
});

test('what was asked and was already so is received and confirms nothing', async () => {
  const it = lab();
  it.orders.send('boiler', { fn: 'power', to: false });
  await settle();
  const { phase, already, waiting } = it.orders.of('boiler');
  assert.deepEqual({ phase, already, waiting }, { phase: 'received', already: true, waiting: false });
  it.report({ 'switch.boiler': { state: 'off' } });
  await pass(CONFIRM_MS);
  assert.ok(!it.phases().includes('confirmed') && !it.phases().includes('expired'));
});

test('nobody reports it in time: it expires, still received, and it is not sent again', async () => {
  const it = lab();
  it.orders.send('boiler', { fn: 'power', to: true });
  await pass(CONFIRM_MS - 1);
  assert.equal(it.orders.of('boiler').phase, 'received');
  await pass(1);
  assert.equal(it.orders.of('boiler').phase, 'expired');
  // a report that comes late is shown as any other state, and changes nothing of what was told
  it.report({ 'switch.boiler': { state: 'on' } });
  assert.equal(it.orders.of('boiler').phase, 'expired');
  await pass(KEEP_MS + 10 * CONFIRM_MS);
  assert.deepEqual([it.sent.length, it.orders.of('boiler')], [1, null]);
});

test('what only sends, and an entity that assumes its state, are never confirmed nor waited for', async () => {
  const it = lab({ states: { 'switch.boiler': { attributes: { assumed_state: true } } } });
  it.orders.send('desk-light', { fn: 'power', to: true });
  it.orders.send('boiler', { fn: 'power', to: true });
  await settle();
  for (const id of ['desk-light', 'boiler']) {
    const { phase, waiting, already, by } = it.orders.of(id);
    assert.deepEqual({ phase, waiting, already, by }, { phase: 'received', waiting: false, already: false, by: null });
  }
  it.report({ 'switch.boiler': { state: 'on' } });
  await pass(KEEP_MS);
  assert.ok(!it.phases().some(p => p === 'confirmed' || p === 'expired'));
});

test('a power reading confirms a measured device, and says that it was the power', async () => {
  const it = lab({ states: { 'sensor.office_ac_power': { state: '2', attributes: { unit_of_measurement: 'W' } } } });
  it.orders.send('office-ac', { fn: 'power', to: true });
  await settle();
  it.report({ 'climate.office_ac': { state: 'cool' } });
  assert.equal(it.orders.of('office-ac').phase, 'received', 'its entity is not what says it is on');
  it.report({ 'sensor.office_ac_power': { state: '640' } });
  const { phase, by } = it.orders.of('office-ac');
  assert.deepEqual({ phase, by }, { phase: 'confirmed', by: 'power' });
});

test('a refusal, a lost answer and no answer are failures with their reason, and none sends again', async () => {
  for (const [fate, code] of [
    [refusal('transmitter_offline'), 'transmitter_offline'],
    [{ type: 'result', success: false, error: { code: 3, message: 'Connection lost' } }, 'connection_lost'],
    [3, 'connection_lost'],
  ]) {
    const it = lab();
    it.next = [fate];
    it.orders.send('desk-light', { fn: 'power', to: true });
    await settle();
    assert.deepEqual([it.orders.of('desk-light').phase, it.orders.of('desk-light').code], ['failed', code]);
    await pass(10 * CONFIRM_MS);
    assert.equal(it.sent.length, 1);
  }
  const it = lab();
  it.next = ['wait', 'wait'];
  it.orders.send('desk-light', { fn: 'power', to: true });
  await pass(ANSWER_MS);
  assert.equal(it.orders.of('desk-light').code, 'no_answer');
  it.answer();
  await settle();
  assert.equal(it.orders.of('desk-light').phase, 'failed', 'an answer that late is nobody’s');
  it.orders.send('desk-light', { fn: 'power', to: true });
  await settle();
  it.answer({ result: 'dry-run' });
  await settle();
  assert.equal(it.orders.of('desk-light').code, 'invalid_answer', 'only «sent» is received');
});

test('while one is on its way the same one is not sent twice, and another function waits for the person', async () => {
  const it = lab({ states: { 'climate.lounge_ac': AIR } });
  it.next = ['wait'];
  it.orders.send('lounge-ac', { fn: 'power', to: false });
  assert.equal(it.orders.send('lounge-ac', { fn: 'power', to: false }), null);
  assert.equal(it.orders.send('lounge-ac', { fn: 'acMode', to: 'heat' }), 'busy');
  assert.equal(it.orders.send('boiler', { fn: 'power', to: true }), null, 'another device is another matter');
  await settle();
  it.answer();
  await pass(1000);
  assert.deepEqual(it.sent, [press('ir:lounge-ac', 'power'), call('switch.boiler', 'turn_on')]);
  // answered: a tap more is a person asking again, and what the first one waited for is over
  it.orders.send('lounge-ac', { fn: 'power', to: false });
  await settle();
  assert.equal(it.sent.length, 3);
});

test('levels asked one after another: only the last one goes after the one on its way, from the level asked before', async () => {
  const it = lab({ states: { 'climate.office_ac': AIR } });
  const up = { fn: 'temp', by: 1, entity: 'climate.office_ac' };
  it.next = ['wait'];
  for (let i = 0; i < 4; i++) it.orders.send('office-ac', up);
  assert.equal(it.orders.of('office-ac').goal, 24, 'up to the most the entity takes');
  await settle();
  it.answer({});
  await settle();
  assert.deepEqual(
    it.sent.map(m => m.service_data.temperature),
    [23, 24],
  );
  it.report({ 'climate.office_ac': { attributes: { temperature: 23 } } });
  assert.equal(it.orders.of('office-ac').phase, 'received', 'half way is not there');
  it.report({ 'climate.office_ac': { attributes: { temperature: 24 } } });
  assert.equal(it.orders.of('office-ac').phase, 'confirmed');
});

test('steps of a remote go one by one; when one fails, none of the rest goes', async () => {
  const it = lab();
  it.next = [undefined, refusal('transmitter_failed')];
  it.orders.send('lounge-ac', { fn: 'temp', by: 4 });
  await pass(10 * CONFIRM_MS);
  assert.deepEqual(it.sent, Array(2).fill(press('ir:lounge-ac', 'temp-up')));
  assert.ok(it.phases().includes('failed') && !it.phases().includes('received…'));

  // each tap is a step; a finger held down leaves at most one waiting, so nothing runs on once it is lifted
  const two = lab();
  two.next = ['wait'];
  for (let i = 0; i < 3; i++) two.orders.send('lounge-ac', { fn: 'temp', by: 1 });
  for (let i = 0; i < 5; i++) two.orders.send('lounge-ac', { fn: 'temp', by: 1, held: true });
  await settle();
  two.answer();
  await settle();
  assert.equal(two.sent.length, 3);
  const held = lab();
  held.next = ['wait'];
  for (let i = 0; i < 9; i++) held.orders.send('lounge-ac', { fn: 'temp', by: 1, held: true });
  await settle();
  held.answer();
  await settle();
  assert.equal(held.sent.length, 2);
  // it went up, and not as far as three steps of this air
  two.report({ 'climate.lounge_ac': { attributes: { temperature: 24 } } });
  assert.equal(two.orders.of('lounge-ac').phase, 'received');
  two.report({ 'climate.lounge_ac': { attributes: { temperature: 26 } } });
  assert.equal(two.orders.of('lounge-ac').phase, 'confirmed');
});

/** Sends a key of a symbol, as a panel's button does, and gives what went and what is waited for. */
async function pressed(it, id, key) {
  const no = it.orders.send(id, { key });
  await settle();
  const { phase, waiting, already } = it.orders.of(id) ?? {};
  return no ?? [it.sent.splice(0), already ? 'already' : waiting ? 'waiting' : phase];
}

test('a panel’s key goes by the button or the action the panel offers it for', async () => {
  const it = lab();
  // one button for on and off, a button for each, and a mode
  assert.deepEqual(await pressed(it, 'lounge-ac', 'power'), [[press('ir:lounge-ac', 'power')], 'waiting']);
  assert.deepEqual(await pressed(it, 'lounge-ac', 'cool'), [[press('ir:lounge-ac', 'cool')], 'already']);
  assert.deepEqual(await pressed(it, 'lounge-ac', 'temp_up'), [[press('ir:lounge-ac', 'temp-up')], 'waiting']);
  assert.deepEqual(await pressed(it, 'ceiling-fan', 'off'), [[press('rf:ceiling-fan', 'fan-off')], 'waiting']);
  assert.deepEqual(await pressed(it, 'ceiling-fan', 'light'), [[press('rf:ceiling-fan', 'lamp')], 'waiting']);
  assert.deepEqual(await pressed(it, 'lounge-blind', 'stop'), [[press('rf:lounge-blind', 'stop')], 'already']);
  assert.deepEqual(await pressed(it, 'lounge-blind', 'off'), [[press('rf:lounge-blind', 'down')], 'waiting']);
  // nothing reports it
  assert.deepEqual(await pressed(it, 'desk-light', 'power'), [[press('rf:desk-light', 'light-on')], 'received']);
  // only Home Assistant's: outright when what it is at is known, and a robot starts whatever it is doing
  assert.deepEqual(await pressed(it, 'reading-lamp', 'power'), [[call('light.reading_lamp', 'turn_off')], 'waiting']);
  assert.deepEqual(await pressed(it, 'mop', 'clean'), [[call('vacuum.mop_robot', 'start')], 'waiting']);
  assert.deepEqual(await pressed(it, 'mop', 'dock'), [[call('vacuum.mop_robot', 'return_to_base')], 'already']);
  // a key it does not have, or that nothing serves
  assert.equal(await pressed(it, 'lounge-ac', 'clean'), 'no_way');
  assert.equal(await pressed(it, 'lounge-ac', 'dry'), 'no_way');
  assert.deepEqual(it.sent, []);
});

test('a key’s speed is one of the levels its remote has', async () => {
  const it = lab();
  assert.deepEqual(await pressed(it, 'ceiling-fan', 'speed_1'), [[press('rf:ceiling-fan', 'speed-1')], 'waiting']);
  // the first of three, not of six
  it.report({ 'fan.ceiling_fan': { attributes: { percentage: 17 } } });
  assert.equal(it.orders.of('ceiling-fan').phase, 'received');
  it.report({ 'fan.ceiling_fan': { attributes: { percentage: 33 } } });
  assert.equal(it.orders.of('ceiling-fan').phase, 'confirmed');
});

test('a fan of three speeds asked for one of six: the one it takes confirms it, the one it had does not', async () => {
  const fan = { attributes: { percentage: 67, percentage_step: 100 / 3 } };
  const it = lab({ states: { 'fan.tower_fan': { state: 'on', ...fan } } });
  it.orders.send('tower-fan', { fn: 'speed', to: 5, of: 6 });
  await settle();
  assert.deepEqual(it.sent, [call('fan.tower_fan', 'set_percentage', { percentage: 83 })]);
  assert.deepEqual([it.orders.of('tower-fan').waiting, it.orders.of('tower-fan').already], [true, false]);
  it.report({ 'fan.tower_fan': { attributes: { percentage: 100 } } });
  assert.equal(it.orders.of('tower-fan').phase, 'confirmed');
});

test('an entity by its id: a switch is confirmed by its state, a scene by nothing', async () => {
  const it = lab();
  assert.equal(it.orders.send('switch.boiler', { fn: 'power', to: true }), null);
  await settle();
  assert.deepEqual(it.sent.splice(0), [call('switch.boiler', 'turn_on')]);
  assert.equal(it.orders.of('switch.boiler').waiting, true);
  assert.equal(it.orders.of('boiler'), null);
  it.report({ 'switch.boiler': { state: 'on' } });
  assert.equal(it.orders.of('switch.boiler').phase, 'confirmed');

  const service = async (entity, name, data) => {
    it.orders.send(entity, { fn: 'service', service: name, data });
    await settle();
    const { phase, waiting, already } = it.orders.of(entity);
    return [it.sent.splice(0), already ? 'already' : waiting ? 'waiting' : phase];
  };
  assert.deepEqual(await service('scene.evening', 'turn_on'), [[call('scene.evening', 'turn_on')], 'received']);
  assert.deepEqual(await service('light.reading_lamp', 'turn_off'), [
    [call('light.reading_lamp', 'turn_off')],
    'waiting',
  ]);
  // that it is on says nothing of the brightness asked for
  const dim = { brightness_pct: 10 };
  assert.deepEqual(await service('light.reading_lamp', 'turn_on', dim), [
    [call('light.reading_lamp', 'turn_on', dim)],
    'received',
  ]);
  assert.equal(it.orders.send('switch.nobody', { fn: 'power', to: true }), 'no_way');
  assert.equal(it.orders.send('', { fn: 'power', to: true }), 'no_way');
  assert.deepEqual(it.sent, []);
});

test('a cover is given its time, and the way there is not the place', async () => {
  const it = lab();
  it.orders.send('lounge-blind', { fn: 'position', to: 30 });
  await pass(2 * CONFIRM_MS);
  it.report({ 'cover.lounge_blind': { state: 'closing', attributes: { current_position: 55 } } });
  assert.equal(it.orders.of('lounge-blind').phase, 'received');
  it.report({ 'cover.lounge_blind': { state: 'open', attributes: { current_position: 31 } } });
  assert.equal(it.orders.of('lounge-blind').phase, 'confirmed');
});

test('once closed nothing else goes nor is told, whatever still comes', async () => {
  const it = lab();
  it.next = ['wait'];
  it.orders.send('lounge-ac', { fn: 'temp', by: 3 });
  await settle();
  it.orders.close();
  it.answer();
  await pass(10 * CONFIRM_MS);
  assert.deepEqual([it.sent.length, it.phases()], [1, ['sending']]);
});
