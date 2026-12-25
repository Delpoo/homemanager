// The timers of the server (src/hm-ui/model/timers.ts, docs/hm-ui-model.md «Timers»), over the invented demo home and a
// server that is a function here: what was asked, what the server answered and what came of each are never confused.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { refusal } from '../../.work/hm-ui/adapter/test-entry.js';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { ANSWER_MS, KEEP_MS, OVER_MS, createTimers } from '../../.work/hm-ui/model/test-entry.js';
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
const END = '2026-01-01T10:30:00+00:00';
const TV_OFF = { id: 't1', end: Date.parse(END), minutes: 30, entity: 'media_player.lounge_tv', service: 'turn_off' };

/** The demo home and its timers. `edit` changes the world first. */
function lab({ edit = () => {}, sends = true, online = () => true } = {}) {
  const world = { ...demoWorld(), timers: { running: [], over: [] } };
  edit(world);
  const model = createModel(world);
  const waiting = [];
  const it = {
    model,
    sent: [],
    said: [],
    next: [],
    answer: value => waiting.shift()(value),
    /** What the server says now: those that run, and one that is over. */
    tell: (running, ...ended) => {
      const over = [...(model.timers()?.over ?? [])].filter(o => !ended.some(e => e.id === o.id));
      model.replaceWorld({ timers: running && { running, over: [...over, ...ended] } });
      it.timers.check();
    },
    over: () => it.timers.over().map(o => [o.id, o.result, o.code]),
  };
  const send = async message => {
    it.sent.push(message);
    const fate = it.next.shift();
    if (fate === 'wait') return new Promise(r => waiting.push(r));
    if (fate?.code) throw fate;
    return fate !== undefined ? fate : message.type.endsWith('start') ? { id: 't1', end: END } : null;
  };
  it.timers = createTimers({ model, send: sends ? send : null, online });
  it.timers.subscribe(a => a && it.said.push(a));
  return it;
}
const lastSaid = it => {
  const { doing, phase, code, id } = it.said.at(-1);
  return { doing, phase, code, id };
};

test('it is asked for by the action or the button of its symbol, never by a toggle that nobody watches', async () => {
  const it = lab();
  assert.equal(it.timers.start('lounge-tv', 'off', 45, 'here'), null);
  assert.deepEqual(it.sent, [
    { type: 'homemanager/timers/start', entity_id: 'media_player.lounge_tv', service: 'turn_off', minutes: 45 },
  ]);
  assert.deepEqual(it.timers.asked()[0], {
    doing: 'start',
    phase: 'sending',
    code: '',
    id: '',
    symbol: 'lounge-tv',
    key: 'off',
    minutes: 45,
    from: 'here',
  });

  // a remote that has only a toggle: with its state known the server presses it if it is as asked by then; else never
  const only = readingType => world => {
    world.ha.controls['ir:tv'] = {
      name: 'Toggle',
      buttons: [{ id: 'on-off', label: 'On', fn: 'power', part: '', partKind: '', partEntity: '', hasSignal: true }],
    };
    const tv = world.home.symbols.find(s => s.id === 'lounge-tv');
    const stateSource = { ...tv.stateSource, readingType, ...(readingType === 'sendOnly' ? { entity: '' } : {}) };
    world.home.symbols = world.home.symbols.map(s =>
      s === tv ? { ...tv, entities: [], readings: [], controls: ['ir:tv'], stateSource } : s,
    );
  };
  const known = lab({ edit: only('reported') });
  assert.equal(known.timers.start('lounge-tv', 'off', 10), null);
  assert.deepEqual(known.sent, [
    {
      type: 'homemanager/timers/start',
      control: 'ir:tv',
      button: 'on-off',
      when: 'on',
      home: 'demo',
      symbol: 'lounge-tv',
      minutes: 10,
    },
  ]);
  const blind = lab({ edit: only('sendOnly') });
  assert.equal(blind.timers.start('lounge-tv', 'off', 10), 'no_way');
  assert.equal(blind.timers.start('nobody', 'off', 10), 'no_way');
  assert.deepEqual([blind.sent, blind.timers.asked()], [[], []]);
});

test('it runs when the server has it in its list: the answer alone puts nothing there', async () => {
  const it = lab();
  it.timers.start('lounge-tv', 'off', 30);
  await settle();
  assert.deepEqual(lastSaid(it), { doing: 'start', phase: 'done', code: '', id: 't1' });
  assert.deepEqual(it.timers.running(), []);
  it.tell([TV_OFF]);
  assert.deepEqual(it.timers.running(), [TV_OFF]);
  assert.deepEqual(it.timers.look(TV_OFF), { symbol: 'lounge-tv', key: 'off' });
  await pass(KEEP_MS);
  assert.deepEqual(it.timers.asked(), []);
  // the time to run is the server's: here nothing ends by itself
  await pass(60 * 60_000);
  assert.deepEqual([it.timers.running(), it.timers.over()], [[TV_OFF], []]);
});

test('refused, its answer lost or in another shape: it says so, and nothing goes again', async () => {
  for (const [fate, code] of [
    [refusal('too_many_timers'), 'too_many_timers'],
    [refusal('unauthorized'), 'unauthorized'],
    [{ error: { code: 3 }, code: 3 }, 'connection_lost'],
    [{ id: 't1' }, 'invalid_answer'],
    [{ id: 't1', end: 'soon' }, 'invalid_answer'],
  ]) {
    const it = lab();
    it.next = [fate];
    it.timers.start('lounge-tv', 'off', 30);
    await settle();
    assert.equal(it.said.at(-1).phase, 'failed');
    assert.equal(it.said.at(-1).code, code);
    await pass(ANSWER_MS + KEEP_MS);
    assert.equal(it.sent.length, 1);
  }
  const it = lab();
  it.next = ['wait'];
  it.timers.start('lounge-tv', 'off', 30);
  // the same one, tapped twice
  assert.equal(it.timers.start('lounge-tv', 'off', 30), null);
  assert.equal(it.sent.length, 1);
  await pass(ANSWER_MS);
  assert.deepEqual(lastSaid(it), { doing: 'start', phase: 'failed', code: 'no_answer', id: '' });
  // an answer that comes too late says nothing more: the list does
  it.answer({ id: 't1', end: END });
  await settle();
  assert.equal(it.said.at(-1).code, 'no_answer');
});

test('without a connection, or in a panel that sends nothing, nothing is sent', () => {
  let up = false;
  const it = lab({ online: () => up });
  assert.deepEqual([it.timers.start('lounge-tv', 'off', 5), it.timers.cancel('t1')], ['offline', 'offline']);
  up = true;
  assert.deepEqual([it.sent, it.timers.asked()], [[], []], 'nor kept for when it is back');
  const reads = lab({ sends: false });
  reads.tell([TV_OFF]);
  assert.deepEqual(reads.timers.running(), [TV_OFF]);
  assert.deepEqual([reads.timers.start('lounge-tv', 'off', 5), reads.timers.cancel('t1')], ['off', 'off']);
});

test('it is cancelled when the server answers so; one that is no longer there says that', async () => {
  const it = lab();
  it.tell([TV_OFF]);
  it.next = ['wait', refusal('unknown_timer')];
  assert.equal(it.timers.cancel('t1'), null);
  assert.equal(it.timers.cancel('t1'), null);
  assert.deepEqual(it.sent, [{ type: 'homemanager/timers/cancel', timer_id: 't1' }]);
  await settle();
  assert.deepEqual([it.timers.running(), it.said.at(-1).phase], [[TV_OFF], 'sending'], 'it runs until it is answered');
  it.tell([], { id: 't1', result: 'cancelled', code: '' });
  it.answer(null);
  await settle();
  assert.deepEqual(lastSaid(it), { doing: 'cancel', phase: 'done', code: '', id: 't1' });
  assert.deepEqual([it.timers.running(), it.over()], [[], []]);
  it.timers.cancel('t1');
  await settle();
  assert.deepEqual(lastSaid(it), { doing: 'cancel', phase: 'failed', code: 'unknown_timer', id: 't1' });
});

test('what came of one is what the server says: sent, not needed or failed, for a minute', async () => {
  const it = lab();
  it.tell([TV_OFF, { ...TV_OFF, id: 't2' }]);
  it.tell([{ ...TV_OFF, id: 't2' }], { id: 't1', result: 'running', code: '' });
  assert.deepEqual(it.over(), [['t1', 'running', '']]);
  assert.equal(it.timers.over()[0].entity, TV_OFF.entity, 'the server only says its id');
  await pass(OVER_MS * 2);
  assert.deepEqual(it.over(), [['t1', 'running', '']], 'until it says what came of it');
  it.tell([], { id: 't1', result: 'failed', code: 'not_found' }, { id: 't2', result: 'skipped', code: 'gone' });
  assert.deepEqual(it.over(), [
    ['t1', 'failed', 'not_found'],
    ['t2', 'skipped', 'gone'],
  ]);
  await pass(OVER_MS);
  assert.deepEqual(it.over(), []);
  // told again with the list, it is not news
  it.tell([]);
  assert.deepEqual(it.over(), []);
  // one that this never saw running is not told of: nobody knows what it was
  it.tell([], { id: 'other', result: 'sent', code: '' });
  assert.deepEqual(it.over(), []);
});

test('when the server can no longer be heard, none is said to run, to be on its way or to have ended', async () => {
  const it = lab();
  it.tell([TV_OFF, { ...TV_OFF, id: 't2' }]);
  it.tell([{ ...TV_OFF, id: 't2' }], { id: 't1', result: 'running', code: '' });
  it.tell(null);
  assert.deepEqual([it.timers.running(), it.over()], [null, []]);
  // back: only what it says now; whether t2 was done meanwhile is not known
  it.tell([]);
  assert.deepEqual([it.timers.running(), it.over()], [[], []]);
});

test('a timer that something else started is named by what this home has of it', () => {
  const it = lab();
  const look = more => it.timers.look({ id: 'x', end: 0, minutes: 1, ...more });
  assert.deepEqual(look({ entity: 'media_player.lounge_tv', service: 'turn_on' }), {
    symbol: 'lounge-tv',
    key: 'power',
  });
  assert.deepEqual(look({ entity: 'media_player.lounge_tv', service: 'explode' }), { symbol: '', key: '' });
  const button = { control: 'ir:elsewhere', button: 'on', when: '' };
  assert.deepEqual(look({ ...button, home: 'demo', symbol: 'lounge-tv' }), { symbol: 'lounge-tv', key: '' });
  assert.deepEqual(look({ ...button, home: 'cabin', symbol: 'lounge-tv' }), { symbol: '', key: '' });
});

test('closing stops waiting, and an answer that comes later is told to nobody', async () => {
  const it = lab();
  it.next = ['wait'];
  it.timers.start('lounge-tv', 'off', 30);
  const said = it.said.length;
  it.timers.close();
  it.answer({ id: 't1', end: END });
  await pass(ANSWER_MS);
  assert.deepEqual([it.said.length, it.timers.asked()], [said, []]);
});
