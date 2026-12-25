// Creating, changing and deleting Home Assistant's automations (src/hm-ui/model/automation-edits.ts, docs/hm-ui-model.md
// «Creating and editing them»), over an invented home and a file of automations that is a Map here. How that file answers
// is what tests/integration/test_automation_config.py asks of a real Home Assistant core.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { CONFIRM_MS, createAutomationEdits, homeAssistantAutomations } from '../../.work/hm-ui/model/test-entry.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => mock.timers.reset());
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
};
const pass = async ms => {
  await settle();
  mock.timers.tick(ms);
  await settle();
};
const copy = v => JSON.parse(JSON.stringify(v));
const BLINDS = 'automation.morning_blinds';
const morning = (more = {}) => ({
  id: 'blinds',
  alias: 'Morning blinds',
  triggers: [{ trigger: 'time', at: '07:00:00' }],
  conditions: [],
  actions: [{ action: 'cover.open_cover', target: { entity_id: 'cover.blinds' } }],
  ...more,
});

/** Home Assistant, as far as the editor goes: the file, its API and the states it shows of what is in it. */
function homeAssistant(...configs) {
  const file = new Map(configs.map(c => [c.id, copy(c)]));
  const ha = {
    file,
    calls: [],
    /** What the next calls that change something do: a status, 'lost' (done, its answer lost), 'cut' (it never arrives). */
    fates: [],
    /** The status every read fails with. */
    unread: 0,
    /** What somebody else does right after the next read, or the next write. */
    then: { GET: null, POST: null },
    api: async (method, path, body) => {
      const id = decodeURIComponent(path.replace('config/automation/config/', ''));
      ha.calls.push(method);
      const fate = method === 'GET' ? undefined : ha.fates.shift();
      if (fate === 'cut') throw { error: 'Request error', status_code: undefined, body: undefined };
      if (typeof fate === 'number')
        throw {
          error: `Response error: ${fate}`,
          status_code: fate,
          body: { message: 'Message malformed: synthetic' },
        };
      const missing = { error: 'Response error: 404', status_code: 404, body: { message: 'Resource not found' } };
      if (method === 'GET' && ha.unread) throw { error: 'Response error', status_code: ha.unread, body: 'no' };
      if (method === 'GET' && !file.has(id)) throw missing;
      const answer = method === 'GET' ? copy(file.get(id)) : { result: 'ok' };
      if (method === 'POST') file.set(id, { id, ...copy(body) });
      if (method === 'DELETE') file.delete(id);
      const after = ha.then[method];
      ha.then[method] = null;
      after?.();
      if (fate === 'lost') throw { error: 'Request error', status_code: undefined, body: undefined };
      return answer;
    },
    writes: () => ha.calls.filter(m => m !== 'GET').length,
  };
  return ha;
}
/** A panel with the editor of its automations. */
function panel(ha, { online = () => true } = {}) {
  const world = demoWorld();
  const report = (attributes, state = 'on') => {
    world.ha = { ...world.ha, states: { ...world.ha.states, [BLINDS]: { state, attributes } } };
    model.replaceWorld(world);
    edits.check();
  };
  const model = createModel(world);
  const edits = createAutomationEdits({ model, store: homeAssistantAutomations(ha.api, online) });
  report({ id: 'blinds', friendly_name: 'Morning blinds' });
  return {
    model,
    edits,
    report,
    config: id => edits.of(id)?.config,
    rename: (id, alias) => edits.change(id, { ...edits.of(id).config, alias }),
    problem: id => edits.session(id).state().problem,
  };
}

test('a new automation is stored once it is saved, and is not said to be before', async () => {
  const ha = homeAssistant(morning());
  const { edits, problem, rename } = panel(ha);
  edits.create({ id: 'hm-1', alias: 'Night', triggers: [], conditions: [], actions: [] }, { k: 'draft' });
  assert.deepEqual(edits.unsaved(), ['hm-1']);
  assert.deepEqual(edits.of('hm-1').saved, null);
  assert.equal(ha.calls.length, 0, 'nothing is asked of Home Assistant until it is saved');
  assert.deepEqual(edits.session('hm-1').changes(), [{ part: 'automation', id: 'hm-1', name: 'Night' }]);

  // it was left blank: Home Assistant would refuse it, so it is not asked
  rename('hm-1', '');
  assert.equal(await edits.session('hm-1').save(), false);
  assert.deepEqual([problem('hm-1').kind, problem('hm-1').problems[0].path], ['invalid', 'alias']);
  assert.equal(ha.writes(), 0);

  rename('hm-1', 'Late night');
  assert.equal(await edits.session('hm-1').save(), true);
  assert.equal(ha.file.get('hm-1').alias, 'Late night');
  assert.deepEqual(ha.calls, ['GET', 'POST', 'GET'], 'there was none, it was written, and it is there');
  assert.deepEqual([edits.unsaved(), edits.of('hm-1').saved.alias], [[], 'Late night']);
  assert.deepEqual([...ha.file.keys()], ['blinds', 'hm-1'], 'nobody else is touched');
  edits.close();
});

test('one is read from the file, and what another panel saves shows when nothing is pending here', async () => {
  const ha = homeAssistant(morning({ description: 'kept', mode: 'restart' }));
  const [a, b] = [panel(ha), panel(ha)];
  assert.equal(await a.edits.open('blinds'), '');
  assert.equal(await b.edits.open('blinds'), '');
  a.rename('blinds', 'Blinds at seven');
  assert.equal(await a.edits.session('blinds').save(), true);
  assert.deepEqual(ha.file.get('blinds'), morning({ alias: 'Blinds at seven', description: 'kept', mode: 'restart' }));
  // Home Assistant says that it is another one now
  b.report({ id: 'blinds', friendly_name: 'Blinds at seven' });
  await settle();
  assert.equal(b.config('blinds').alias, 'Blinds at seven');
  assert.deepEqual([b.edits.unsaved(), b.edits.can().undo], [[], false]);
  // one that says nothing in its state is seen when it is opened again
  a.edits.change('blinds', { ...a.config('blinds'), actions: [{ delay: { minutes: 5 } }] });
  assert.equal(await a.edits.session('blinds').save(), true);
  assert.equal(await b.edits.open('blinds'), '');
  assert.deepEqual(b.config('blinds').actions, [{ delay: { minutes: 5 } }]);
  [a, b].forEach(p => p.edits.close());
});

test('a change undone by hand is no change, whatever the order of its keys', async () => {
  const ha = homeAssistant(morning());
  const { edits, rename } = panel(ha);
  await edits.open('blinds');
  rename('blinds', 'Other');
  assert.deepEqual(edits.unsaved(), ['blinds']);
  const { id, alias, ...rest } = morning();
  edits.change('blinds', { ...rest, alias, id });
  assert.deepEqual(edits.unsaved(), []);
  assert.equal(await edits.session('blinds').save(), true);
  assert.equal(ha.writes(), 0);
  edits.close();
});

test('one that somebody else changed is not written over: it is theirs, or this one on purpose', async () => {
  for (const mine of [false, true]) {
    const ha = homeAssistant(morning());
    const { edits, rename, problem, config } = panel(ha);
    await edits.open('blinds');
    rename('blinds', 'Mine');
    ha.file.set('blinds', morning({ alias: 'Theirs' }));
    assert.equal(await edits.session('blinds').save(), false);
    assert.deepEqual([problem('blinds').kind, problem('blinds').theirs.alias], ['conflict', 'Theirs']);
    assert.deepEqual([ha.writes(), ha.file.get('blinds').alias], [0, 'Theirs']);
    assert.equal(await edits.session('blinds').save(), false, 'nothing is sent until it is chosen');
    assert.equal(ha.writes(), 0);
    if (mine) {
      // and the one that was seen is the only one it goes over
      ha.file.set('blinds', morning({ alias: 'Theirs again' }));
      assert.equal(await edits.session('blinds').keepMine(), false);
      assert.equal(problem('blinds').theirs.alias, 'Theirs again');
      assert.equal(await edits.session('blinds').keepMine(), true);
      assert.equal(ha.file.get('blinds').alias, 'Mine');
    } else {
      edits.session('blinds').takeTheirs();
      await settle();
      assert.deepEqual([config('blinds').alias, edits.unsaved(), edits.can().undo], ['Theirs', [], false]);
    }
    edits.close();
  }
});

test('one written by somebody else in the middle of the save is a conflict too, and not said to be stored', async () => {
  const ha = homeAssistant(morning());
  const { edits, rename, problem } = panel(ha);
  await edits.open('blinds');
  rename('blinds', 'Mine');
  ha.then.POST = () => ha.file.set('blinds', morning({ alias: 'Theirs' }));
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([problem('blinds').kind, problem('blinds').theirs.alias], ['conflict', 'Theirs']);
  edits.close();
});

test('one deleted by somebody else is only created again on purpose', async () => {
  const ha = homeAssistant(morning());
  const { edits, rename, problem, config } = panel(ha);
  await edits.open('blinds');
  rename('blinds', 'Mine');
  ha.file.delete('blinds');
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([problem('blinds').kind, problem('blinds').theirs], ['conflict', null]);
  assert.equal(ha.file.size, 0);
  assert.equal(await edits.session('blinds').keepMine(), true);
  assert.equal(ha.file.get('blinds').alias, 'Mine');
  // with nothing pending it just leaves
  ha.file.delete('blinds');
  await edits.open('blinds');
  assert.deepEqual([config('blinds'), edits.unsaved()], [null, []]);
  edits.close();
});

test('a save whose answer is lost is looked for, never written twice; one that did not arrive is still to be saved', async () => {
  const ha = homeAssistant(morning());
  const { edits, rename, problem } = panel(ha);
  await edits.open('blinds');
  rename('blinds', 'Mine');
  ha.fates = ['lost'];
  assert.equal(await edits.session('blinds').save(), false);
  assert.equal(problem('blinds').kind, 'offline');
  assert.deepEqual(edits.unsaved(), ['blinds']);
  assert.equal(await edits.session('blinds').save(), true);
  assert.equal(ha.writes(), 1);

  rename('blinds', 'Mine again');
  ha.fates = ['cut'];
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([ha.file.get('blinds').alias, edits.unsaved()], ['Mine', ['blinds']]);
  assert.equal(await edits.session('blinds').save(), true);
  assert.equal(ha.file.get('blinds').alias, 'Mine again');

  // a new one too
  edits.create({ id: 'hm-1', alias: 'Night' }, null);
  ha.fates = ['lost'];
  assert.equal(await edits.session('hm-1').save(), false);
  const before = ha.writes();
  assert.equal(await edits.session('hm-1').save(), true);
  assert.equal(ha.writes(), before);
  edits.close();
});

test('what Home Assistant refuses stores nothing and stays here; with no connection nothing is asked', async () => {
  const ha = homeAssistant(morning());
  let on = true;
  const { edits, rename, problem } = panel(ha, { online: () => on });
  await edits.open('blinds');
  rename('blinds', 'Mine');
  for (const [status, code] of [
    [400, 'invalid_automation'],
    [401, 'unauthorized'],
    [500, 'home_assistant_error'],
  ]) {
    ha.fates = [status];
    assert.equal(await edits.session('blinds').save(), false);
    assert.deepEqual([problem('blinds').kind, problem('blinds').code], ['refused', code]);
    assert.deepEqual([ha.file.get('blinds').alias, edits.unsaved()], ['Morning blinds', ['blinds']]);
  }
  // one that cannot be read is not one that is not there
  ha.unread = 401;
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([problem('blinds').kind, problem('blinds').code], ['refused', 'unauthorized']);
  assert.equal(await edits.open('night'), 'unauthorized');
  ha.unread = 0;
  on = false;
  const asked = ha.calls.length;
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([problem('blinds').kind, ha.calls.length], ['offline', asked]);
  assert.equal(await edits.open('night'), 'connection_lost');
  edits.close();
});

test('undo and redo go through every automation in order, and what was saved can be undone', async () => {
  const ha = homeAssistant(morning());
  const { edits, rename, config } = panel(ha);
  await edits.open('blinds');
  assert.deepEqual(edits.can(), { undo: false, redo: false });
  rename('blinds', 'One');
  mock.timers.tick(1000);
  edits.create({ id: 'hm-1', alias: 'New' }, 'its draft');
  mock.timers.tick(1000);
  // letters typed in a row are one step
  rename('hm-1', 'New a');
  mock.timers.tick(100);
  rename('hm-1', 'New ab');
  assert.equal(edits.undo(), 'hm-1');
  assert.deepEqual([config('hm-1').alias, edits.of('hm-1').draft], ['New', 'its draft']);
  assert.equal(edits.undo(), 'hm-1');
  assert.deepEqual([config('hm-1'), edits.unsaved()], [null, ['blinds']]);
  assert.equal(edits.undo(), 'blinds');
  assert.deepEqual([config('blinds').alias, edits.unsaved(), edits.undo()], ['Morning blinds', [], '']);
  for (const id of ['blinds', 'hm-1', 'hm-1', '']) assert.equal(edits.redo(), id);
  assert.deepEqual([config('blinds').alias, config('hm-1').alias], ['One', 'New ab']);
  // what is done after an undo leaves nothing to redo
  edits.undo();
  rename('hm-1', 'New ab');
  assert.deepEqual(edits.can(), { undo: true, redo: false });

  for (const id of edits.unsaved()) assert.equal(await edits.session(id).save(), true);
  assert.deepEqual([ha.file.get('blinds').alias, ha.file.get('hm-1').alias], ['One', 'New ab']);
  edits.undo();
  edits.undo();
  assert.deepEqual([config('hm-1'), edits.unsaved()], [null, ['hm-1']], 'the one that was created is taken away');
  assert.ok(ha.file.has('hm-1'), 'but only when it is saved');
  assert.equal(await edits.session('hm-1').save(), true);
  assert.ok(!ha.file.has('hm-1'));
  edits.undo();
  assert.equal(await edits.session('blinds').save(), true);
  assert.deepEqual(ha.file.get('blinds'), morning());
  edits.close();
});

test('a deletion waits for the save, asks if it changed meanwhile, and undone puts it back as it was', async () => {
  const ha = homeAssistant(morning({ description: 'kept' }), { id: 'other', alias: 'Other' });
  const { edits, problem } = panel(ha);
  await edits.open('blinds');
  edits.change('blinds', null);
  assert.deepEqual([edits.unsaved(), ha.file.size], [['blinds'], 2]);
  assert.deepEqual(edits.session('blinds').changes(), [{ part: 'automation', id: 'blinds', name: 'Morning blinds' }]);
  ha.file.set('blinds', morning({ alias: 'Theirs' }));
  assert.equal(await edits.session('blinds').save(), false);
  assert.deepEqual([problem('blinds').kind, ha.file.size], ['conflict', 2]);
  assert.equal(await edits.session('blinds').keepMine(), true);
  assert.deepEqual([...ha.file.keys()], ['other']);
  // it is let go of once Home Assistant had time to, and can still be undone
  await pass(CONFIRM_MS);
  assert.equal(edits.of('blinds'), null);
  assert.equal(edits.undo(), 'blinds');
  assert.deepEqual(edits.unsaved(), ['blinds']);
  assert.equal(await edits.session('blinds').save(), true);
  assert.deepEqual(ha.file.get('blinds'), morning({ description: 'kept' }));
  edits.close();
});

test('one that is in another file, or has no id, is not edited', async () => {
  const ha = homeAssistant();
  const { edits } = panel(ha);
  assert.equal(await edits.open('blinds'), 'elsewhere');
  assert.equal(await edits.open(''), 'elsewhere');
  assert.deepEqual([edits.list(), edits.unsaved()], [[], []]);
  edits.change('blinds', morning());
  assert.deepEqual(edits.unsaved(), []);
  edits.close();
});
