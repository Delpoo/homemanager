// Home Assistant's automations run, stopped and paused by hand (src/hm-ui/model/automations.ts, docs/hm-ui-model.md
// «Automations»), over the invented demo home and a server that is a function here. The shapes are those of
// tests/integration/test_automations.py, which asks a real Home Assistant core.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { refusal } from '../../.work/hm-ui/adapter/test-entry.js';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { ANSWER_MS, CONFIRM_MS, KEEP_MS, createAutomations } from '../../.work/hm-ui/model/test-entry.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => mock.timers.reset());
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r));
};
const pass = async ms => {
  await settle();
  mock.timers.tick(ms);
  await settle();
};
const BLINDS = 'automation.morning_blinds';
const [EARLY, NOW] = ['2026-01-01T07:00:00+00:00', '2026-01-01T10:00:00+00:00'];
const trace = (run_id, start, script_execution, more = {}) => ({
  run_id,
  state: script_execution ? 'stopped' : 'running',
  script_execution,
  timestamp: { start, finish: null },
  ...more,
});

function lab({ sends = true, online = () => true } = {}) {
  const world = demoWorld();
  const report = (state, attributes) => {
    const was = world.ha.states[BLINDS] ?? { attributes: {} };
    const next = { state: state ?? was.state, attributes: { ...was.attributes, ...attributes } };
    world.ha = { ...world.ha, states: { ...world.ha.states, [BLINDS]: next } };
  };
  report('on', { id: 'blinds', friendly_name: 'Morning blinds', current: 0, last_triggered: EARLY });
  const model = createModel(world);
  const waiting = [];
  const it = {
    world,
    model,
    sent: [],
    said: [],
    /** The traces, with the context each came from. */
    traces: [],
    read: async message => {
      if (message.type === 'automation/config') return { config: { alias: 'Morning blinds' } };
      if (it.traces === null) throw refusal('unauthorized');
      if (message.type === 'trace/list') return it.traces.map(({ context: _context, ...t }) => t);
      return it.traces.find(t => t.run_id === message.run_id);
    },
    settle: (value, i = 0) => waiting.splice(i, 1)[0].resolve(value),
    fail: (error, i = 0) => waiting.splice(i, 1)[0].reject(error),
    report: (state, attributes) => {
      report(state, attributes);
      model.replaceWorld(world);
      it.autos.check();
    },
    told: () => it.said.map(a => [a.doing, a.phase, a.end || a.code].filter(Boolean).join(' ')),
  };
  const send = message => {
    it.sent.push(message);
    return new Promise((resolve, reject) => waiting.push({ resolve, reject }));
  };
  it.autos = createAutomations({ model, read: message => it.read(message), send: sends ? send : null, online });
  it.autos.subscribe(a => a && it.said.push(a));
  return it;
}
const service = (name, service_data = {}) => ({
  type: 'call_service',
  domain: 'automation',
  service: name,
  service_data,
  target: { entity_id: BLINDS },
});
/** It started: Home Assistant says so before it answers. */
const starts = it => it.report(null, { current: 1, last_triggered: NOW });
const ends = it => it.report(null, { current: 0 });

test('the automations are Home Assistant’s, by name, with what it says of each and nothing that it does not', () => {
  const it = lab();
  assert.deepEqual(it.autos.list(), [
    { entity: 'automation.night_mode', id: '', name: 'automation.night_mode', on: false, running: null, last: null },
    { entity: BLINDS, id: 'blinds', name: 'Morning blinds', on: true, running: 0, last: Date.parse(EARLY) },
  ]);
  it.report('on', { last_triggered: null });
  assert.equal(it.autos.of(BLINDS).last, 0, 'never');
  it.report('unavailable', {});
  const gone = { on: null, running: null };
  const blinds = { entity: BLINDS, id: 'blinds', name: 'Morning blinds' };
  assert.deepEqual({ ...it.autos.of(BLINDS), last: 0 }, { ...blinds, ...gone, last: 0 });
  const other = 'automation.gone';
  assert.deepEqual(it.autos.of(other), { entity: other, id: '', name: other, ...gone, last: null });
  assert.deepEqual([it.autos.run(BLINDS), it.autos.setOn(other, true)], ['gone', 'gone']);
  assert.deepEqual(it.sent, []);
});

test('a run is told as running when Home Assistant shows it, and as ended by the trace of that very run', async () => {
  for (const [how, more, end] of [
    ['finished', {}, 'finished'],
    ['finished', { error: 'the light does not answer' }, 'error'],
    ['error', {}, 'error'],
    ['aborted', {}, 'aborted'],
    ['cancelled', {}, 'cancelled'],
    ['failed_max_runs', {}, 'busy'],
    ['something new', {}, 'unknown'],
  ]) {
    const it = lab();
    assert.equal(it.autos.run(BLINDS, 'here', 'Blinds'), null);
    assert.deepEqual(it.sent, [service('trigger')]);
    await settle();
    assert.deepEqual(it.told(), ['run sending']);
    starts(it);
    assert.deepEqual(it.told(), ['run sending', 'run running']);
    // it takes as long as it takes
    await pass(ANSWER_MS * 4);
    assert.equal(it.autos.asked(BLINDS).phase, 'running');
    assert.equal(it.autos.run(BLINDS), 'busy');
    // another run went well at the same time: it is not this one
    it.traces = [
      trace('ours', NOW, how, { context: { id: 'b', parent_id: 'call' }, ...more }),
      trace('other', NOW, 'finished', { context: { id: 'c', parent_id: null } }),
    ];
    ends(it);
    it.settle({ context: { id: 'call' } });
    await settle();
    assert.deepEqual(it.told().slice(2), [`run done ${end}`]);
    assert.deepEqual([it.said.at(-1).from, it.said.at(-1).what], ['here', 'Blinds']);
    await pass(KEEP_MS);
    assert.equal(it.autos.asked(BLINDS), null);
    assert.equal(it.sent.length, 1);
  }
});

test('Home Assistant’s answer to a run is not taken for how it went', async () => {
  for (const change of [
    it => (it.traces = []),
    it => (it.traces = null),
    it => (it.traces = [trace('other', NOW, 'finished', { context: { id: 'c', parent_id: 'somebody' } })]),
    it => it.report(null, { id: undefined }),
  ]) {
    const it = lab();
    change(it);
    it.autos.run(BLINDS);
    it.settle({ context: { id: 'call' } });
    await settle();
    assert.deepEqual(it.told(), ['run sending', 'run done unknown']);
  }
});

test('a run that is refused, or that nobody answers, did not run; one that was seen to start is not said to have failed', async () => {
  const refused = lab();
  refused.autos.run(BLINDS);
  refused.fail(refusal('unauthorized'));
  await settle();
  assert.deepEqual(refused.told(), ['run sending', 'run failed unauthorized']);

  const silent = lab();
  silent.autos.run(BLINDS);
  await pass(ANSWER_MS);
  assert.deepEqual(silent.told(), ['run sending', 'run failed no_answer']);
  silent.settle({ context: { id: 'call' } });
  await settle();
  assert.equal(silent.said.length, 2, 'late: it was already told');

  const lost = lab();
  lost.autos.run(BLINDS);
  starts(lost);
  lost.fail({ error: { code: 3 }, code: 3 });
  await settle();
  assert.deepEqual(lost.told().slice(2), ['run done unknown']);

  const over = lab();
  over.autos.run(BLINDS);
  starts(over);
  ends(over);
  await pass(ANSWER_MS);
  assert.deepEqual(over.told().slice(2), ['run done unknown']);
  assert.equal(over.sent.length, 1);
});

test('a run is stopped by one command of the server, and told once', async () => {
  const it = lab();
  assert.equal(it.autos.cancel(BLINDS), 'not_running');
  it.autos.run(BLINDS);
  starts(it);
  assert.equal(it.autos.cancel(BLINDS), null);
  assert.equal(it.autos.cancel(BLINDS), 'busy');
  assert.deepEqual(it.sent[1], { type: 'homemanager/automations/cancel', entity_id: BLINDS });
  assert.equal(it.autos.asked(BLINDS).doing, 'cancel');
  it.traces = [trace('ours', NOW, 'cancelled', { context: { id: 'b', parent_id: 'call' } })];
  ends(it);
  it.settle({ context: { id: 'call' } });
  await settle();
  it.settle({ stopped: 1, on: true });
  await settle();
  assert.deepEqual(it.told().slice(2), ['cancel sending', 'cancel done cancelled']);

  // refused: the run goes on, and how it ends is still told
  for (const [fail, code] of [
    [refusal('left_paused'), 'left_paused'],
    [refusal('unauthorized'), 'unauthorized'],
    [null, 'invalid_answer'],
  ]) {
    const on = lab();
    on.autos.run(BLINDS);
    starts(on);
    on.autos.cancel(BLINDS);
    if (fail) on.fail(fail, 1);
    else on.settle({ stopped: 0 }, 1);
    await settle();
    on.traces = [trace('ours', NOW, 'finished', { context: { id: 'b', parent_id: 'call' } })];
    ends(on);
    on.settle({ context: { id: 'call' } });
    await settle();
    assert.deepEqual(on.told().slice(2), ['cancel sending', `cancel failed ${code}`, 'run done finished']);
  }
});

test('paused or active is what Home Assistant reports, and pausing stops nothing', async () => {
  const it = lab();
  it.report(null, { current: 1 });
  assert.equal(it.autos.setOn(BLINDS, false), null);
  assert.deepEqual(it.sent, [service('turn_off', { stop_actions: false })]);
  it.settle({ context: { id: 'call' } });
  await settle();
  assert.deepEqual([it.told(), it.autos.of(BLINDS).on], [['off sending'], true], 'the answer changes nothing');
  assert.equal(it.autos.setOn(BLINDS, true), 'busy');
  it.report('off');
  assert.deepEqual(it.told(), ['off sending', 'off done ok']);

  it.autos.setOn(BLINDS, true);
  it.settle({ context: { id: 'call' } });
  await pass(CONFIRM_MS);
  assert.deepEqual(it.told().slice(2), ['on sending', 'on done unconfirmed']);
  it.report('on');
  assert.equal(it.said.length, 4, 'a report that comes later is only its state');

  // its state came before the answer
  it.autos.setOn(BLINDS, false);
  it.report('off');
  assert.equal(it.autos.asked(BLINDS).phase, 'sending');
  it.settle({ context: { id: 'call' } });
  await settle();
  assert.equal(it.told().at(-1), 'off done ok');
});

test('without a connection, or in a panel that sends nothing, nothing is sent; reading goes on', async () => {
  const off = lab({ online: () => false });
  assert.deepEqual(
    [off.autos.run(BLINDS), off.autos.cancel(BLINDS), off.autos.setOn(BLINDS, true)],
    ['offline', 'offline', 'offline'],
  );
  const reads = lab({ sends: false });
  assert.deepEqual(
    [reads.autos.run(BLINDS), reads.autos.cancel(BLINDS), reads.autos.setOn(BLINDS, true)],
    ['off', 'off', 'off'],
  );
  assert.deepEqual([off.sent, reads.sent], [[], []]);
  reads.traces = [trace('a', EARLY, 'finished'), trace('b', NOW, null)];
  assert.deepEqual(await reads.autos.history(BLINDS), [
    { at: Date.parse(NOW), end: null },
    { at: Date.parse(EARLY), end: 'finished' },
  ]);
  assert.deepEqual(await reads.autos.config(BLINDS), { alias: 'Morning blinds' });
  // not an empty history: one that this user may not see, or that Home Assistant does not keep
  reads.traces = null;
  assert.equal(await reads.autos.history(BLINDS), null);
  assert.equal(await reads.autos.history('automation.night_mode'), null);
});

test('closing tells nobody any more', async () => {
  const it = lab();
  it.autos.run(BLINDS);
  it.autos.close();
  it.settle({ context: { id: 'call' } });
  await pass(ANSWER_MS);
  assert.equal(it.said.length, 1);
});
