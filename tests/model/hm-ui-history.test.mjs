// Undo and redo by context (src/hm-ui/model/history.ts, docs/hm-ui-model.md «Undo and redo»). Nothing real is reached
// and every name is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { normalizeHome, validateHome, withDefaults } from '../../.work/hm-ui/model/schema.js';
import { createSession } from '../../.work/hm-ui/model/session.js';
import { carry, createDesigns, createHistory } from '../../.work/hm-ui/model/test-entry.js';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const DEMO = read('world-demo.json');
const HA = read('world-demo-ha.json');
const copy = v => JSON.parse(JSON.stringify(v));
const LAMP = 'rf:desk-light';
const OF_LAMP = `control:${LAMP}`;

const piece = id => ({ id, fn: 'power', name: '', plan: { on: false } });
const design = { controls: [piece('a'), piece('b')], canvas: { cols: 4, gap: 8 }, tmpl: 'light' };
const CONTROLS = Object.fromEntries(Object.entries(HA.controls).map(([id, c]) => [id, { ...c, design }]));

/** A model with its history and a clock that only `wait` moves: each edit after a wait is a step of its own. */
function open(home = DEMO, controls = CONTROLS) {
  let clock = 0;
  const model = createModel({ home: copy(home), ha: { ...copy(HA), controls: copy(controls) } });
  const history = createHistory({ model, now: () => clock });
  const wait = (ms = 1000) => void (clock += ms);
  const step =
    f =>
    (...given) => (wait(), f(...given));
  return {
    model,
    history,
    wait,
    name: id => model.symbol(id).name,
    /** The edits of each screen. */
    rename: step((id, name) => (history.enter('plan'), model.updateSymbol(id, { name }))),
    block: step(id => {
      history.enter('panels');
      model.setPanelBlocks('now', b => [...b, { ...b[0], id }]);
    }),
    settings: step(patch => {
      history.enter('settings');
      const home = model.home();
      model.replaceHome({ ...home, settings: { ...home.settings, ...patch } }, true);
    }),
    canvas: step((key, patch) => model.setDesign(key, d => ({ canvas: { ...d.canvas, ...patch } }))),
    blocks: () => model.home().panels.now.blocks.map(b => b.id),
  };
}
const READING = { id: 'state', entity: 'light.porch', attribute: '' };
const PORCH = { name: 'Porch', readings: [READING], entities: ['light.porch'], position: { x: 0.4, y: 0.4 } };
const NOTHING = { done: false, problems: [] };
const DONE = { done: true, problems: [] };

test('each context undoes its own edits, whatever was done last, and leaves those of the others', () => {
  const a = open();
  const [name, blocks, palette] = [a.name('lounge-ac'), a.blocks(), a.model.home().settings.palette];
  const gap = a.model.design(LAMP).canvas.gap;
  a.rename('lounge-ac', 'Cool corner');
  a.block('mine');
  a.canvas(LAMP, { gap: gap + 5 });
  a.settings({ palette: ['#123456'] });
  const now = () => [a.name('lounge-ac'), a.blocks(), a.model.design(LAMP).canvas.gap, a.model.home().settings.palette];
  const all = ['Cool corner', [...blocks, 'mine'], gap + 5, ['#123456']];
  const none = [name, blocks, gap, palette];
  assert.deepEqual(now(), all);
  const contexts = ['plan', 'panels', OF_LAMP, 'settings'];
  contexts.forEach((context, i) => {
    assert.deepEqual(a.history.can(context), { undo: true, redo: false });
    assert.deepEqual(a.history.undo(context), DONE);
    assert.deepEqual(now(), [...none.slice(0, i + 1), ...all.slice(i + 1)], `only ${context} goes back`);
    assert.deepEqual(a.history.undo(context), NOTHING, 'it had one step');
  });
  contexts.forEach((context, i) => {
    assert.deepEqual(a.history.can(context), { undo: false, redo: true });
    assert.deepEqual(a.history.redo(context), DONE);
    assert.deepEqual(now(), [...all.slice(0, i + 1), ...none.slice(i + 1)], `only ${context} comes again`);
  });
  assert.deepEqual(a.history.redo('plan'), NOTHING);
});

test('undoing everything leaves the home as it was, with nothing to save, and redoing it brings it all back', () => {
  const a = open();
  const before = copy(a.model.home());
  const id = a.model.addSymbol('light', PORCH);
  a.wait();
  a.model.moveSymbol(id, { x: 0.6, y: 0.2 });
  a.rename('desk-light', 'Desk');
  a.wait();
  a.model.unlinkControl('desk-light', LAMP);
  const after = copy(a.model.home());
  while (a.history.undo('plan').done);
  assert.deepEqual(a.model.home(), before);
  while (a.history.redo('plan').done);
  assert.deepEqual(a.model.home(), after);
});

test('a control’s edits are its own wherever they are made, and `ir:x` and `rf:x` never mix', () => {
  const TWIN = 'ir:desk-light';
  const a = open(DEMO, { ...CONTROLS, [TWIN]: CONTROLS[LAMP] });
  const gap = a.model.design(TWIN).canvas.gap;
  a.history.enter('panels');
  a.canvas(LAMP, { gap: 21 });
  a.canvas(TWIN, { gap: 22 });
  assert.deepEqual(a.history.can('panels'), { undo: false, redo: false });
  a.history.undo(`control:${TWIN}`);
  assert.equal(a.model.design(TWIN).canvas.gap, gap);
  assert.equal(a.model.design(LAMP).canvas.gap, 21);
  assert.deepEqual(a.history.can(OF_LAMP), { undo: true, redo: false });
});

test('quick edits are one step; a pause, another context or an undo in between starts a new one', () => {
  const a = open();
  const from = a.model.symbol('lounge-ac');
  const at = x => a.model.updateSymbol('lounge-ac', { position: { x, y: 0.5 } });
  for (const x of [0.1, 0.2, 0.3]) (a.wait(100), at(x));
  assert.equal(a.model.symbol('lounge-ac').position.x, 0.3);
  a.wait(280);
  at(0.4);
  a.history.undo('plan');
  assert.equal(a.model.symbol('lounge-ac').position.x, 0.3, 'the one after a pause');
  a.wait(10);
  at(0.5);
  a.history.undo('plan');
  assert.equal(a.model.symbol('lounge-ac').position.x, 0.3, 'the one after an undo');
  a.history.undo('plan');
  assert.deepEqual(a.model.symbol('lounge-ac'), from, 'the whole drag');

  const b = open();
  b.model.updateSymbol('lounge-ac', { name: 'One' });
  b.history.enter('panels');
  b.model.setPanelBlocks('now', l => l.slice(1));
  b.history.enter('plan');
  b.model.updateSymbol('lounge-ac', { name: 'Two' });
  b.history.undo('plan');
  assert.equal(b.name('lounge-ac'), 'One');
});

test('what ends as it began is no step, and neither is what is not an edit', () => {
  const a = open();
  const name = a.name('lounge-ac');
  a.rename('lounge-ac', 'Other');
  a.model.updateSymbol('lounge-ac', { name });
  a.model.updateSymbol('lounge-ac', s => ({ ...s }));
  a.model.setDesign(LAMP, d => ({ controls: d.controls.map(c => ({ ...c, open: true })) }));
  a.model.select('lounge-ac');
  a.model.setFicha('lounge-ac', { tab: 'plan' });
  a.model.live('desk-light');
  a.model.replaceWorld({ ha: { states: {}, areas: {} }, images: { one: 'data:,' } });
  for (const context of ['plan', 'panels', 'settings', OF_LAMP])
    assert.deepEqual(a.history.can(context), { undo: false, redo: false }, context);
});

test('a new edit forgets what was undone in its context, not in the others', () => {
  const a = open();
  a.rename('lounge-ac', 'One');
  a.block('mine');
  a.history.undo('plan');
  a.history.undo('panels');
  a.canvas(LAMP, { gap: 21 });
  a.history.undo(OF_LAMP);
  // looking around, or touching without a change, is no new edit
  a.model.updateSymbol('lounge-tv', s => ({ ...s }));
  a.model.replaceHome({ ...a.model.home() }, true);
  a.model.setDesign(LAMP, d => ({ controls: d.controls.map(c => ({ ...c, open: true })) }));
  for (const context of ['plan', 'panels', OF_LAMP]) assert.equal(a.history.can(context).redo, true, context);
  a.rename('lounge-tv', 'Two');
  assert.deepEqual(a.history.can('plan'), { undo: true, redo: false });
  assert.deepEqual(a.history.can('panels'), { undo: false, redo: true });
  a.canvas(LAMP, { cols: 7 });
  assert.deepEqual(a.history.can(OF_LAMP), { undo: true, redo: false });
});

test('sixty steps are kept, the oldest go', () => {
  const a = open();
  for (let i = 1; i <= 70; i++) a.rename('lounge-ac', `Name ${i}`);
  let steps = 0;
  while (a.history.undo('plan').done) steps++;
  assert.equal(steps, 60);
  assert.equal(a.name('lounge-ac'), 'Name 10');
});

test('an undo touches only its place in what two contexts wrote, and skips a step that others wrote over', () => {
  const a = open();
  const [x, name] = [a.model.symbol('lounge-ac').position.x, a.name('lounge-ac')];
  a.rename('lounge-ac', 'First');
  a.wait();
  a.model.updateSymbol('lounge-ac', s => ({ ...s, position: { ...s.position, x: x / 2 } }));
  a.rename('lounge-ac', 'From the plan');
  a.wait();
  a.history.enter('panels');
  a.model.updateSymbol('lounge-ac', { name: 'From the panels' });
  a.history.undo('plan');
  assert.equal(a.name('lounge-ac'), 'From the panels');
  assert.equal(a.model.symbol('lounge-ac').position.x, x, 'the step before the name');
  assert.equal(a.history.can('plan').undo, false, 'nothing of the plan is left on the name');
  assert.deepEqual(a.history.undo('plan'), NOTHING);
  assert.equal(a.name('lounge-ac'), 'From the panels');
  a.history.undo('panels');
  assert.equal(a.name('lounge-ac'), 'From the plan');
  a.history.undo('plan');
  assert.equal(a.name('lounge-ac'), 'First', 'its own steps wait until they can be undone again');
  a.history.undo('plan');
  assert.equal(a.name('lounge-ac'), name);
});

test('an undo that would leave the home invalid is not made, and says why', () => {
  const a = open();
  const id = a.model.addSymbol('light', PORCH);
  const rule = { ...copy(DEMO.alerts.rules.find(r => r.source.reading === 'state')), id: 'porch', symbol: id };
  a.wait();
  a.history.enter('settings');
  const alerts = a.model.home().alerts;
  a.model.replaceHome({ ...a.model.home(), alerts: { ...alerts, rules: [...alerts.rules, rule] } }, true);
  assert.deepEqual(validateHome(a.model.home()), []);
  const home = a.model.home();
  const { done, problems } = a.history.undo('plan');
  assert.equal(done, false);
  assert.ok(problems.length, 'the rule would be left without its symbol');
  assert.equal(a.model.home(), home);
  assert.deepEqual(a.history.undo('settings'), DONE);
  assert.deepEqual(a.history.undo('plan'), DONE, 'the step was not lost');
  assert.equal(a.model.symbol(id), null);
});

test('what was half made can be undone and redone', () => {
  const a = open();
  const id = a.model.addSymbol('light', { ...PORCH, entities: [] });
  assert.ok(validateHome(a.model.home()).length, 'it has no entity yet');
  assert.deepEqual(a.history.undo('plan'), DONE);
  assert.deepEqual(a.history.redo('plan'), DONE);
  assert.ok(a.model.symbol(id));

  const b = open();
  b.block('mine');
  b.wait();
  b.history.enter('plan');
  b.model.addSymbol('light', { ...PORCH, entities: [] });
  assert.deepEqual(b.history.undo('panels'), DONE, 'what is wrong elsewhere stops nobody');
});

test('an undo keeps the Fichas, the pieces that are open and the symbol on show, unless it takes that one away', () => {
  const a = open();
  a.model.select('desk-light');
  a.model.setFicha('desk-light', { tab: 'plan' });
  a.rename('desk-light', 'Desk');
  a.canvas(LAMP, { gap: 33 });
  a.model.setDesign(LAMP, d => ({ controls: d.controls.map((c, i) => ({ ...c, open: i === 0 })) }));
  a.history.undo(OF_LAMP);
  assert.equal(a.model.design(LAMP).controls.find(c => c.open)?.id, 'a');
  a.history.undo('plan');
  assert.equal(a.model.ficha('desk-light').tab, 'plan');
  assert.equal(a.model.selected(), 'desk-light');
  a.wait();
  a.model.select(a.model.addSymbol('light', PORCH));
  a.history.undo('plan');
  assert.equal(a.model.selected(), '');
});

test('another version of the home clears the plan, the panels and the settings, and no control', () => {
  const a = open();
  a.rename('lounge-ac', 'One');
  a.rename('lounge-ac', 'Two');
  a.history.undo('plan');
  a.block('mine');
  a.settings({ palette: ['#123456'] });
  a.canvas(LAMP, { gap: 21 });
  // it has all of the above: a step that was left would still find what to undo
  const another = { ...copy(a.model.home()), name: 'Another' };
  a.model.replaceHome(another);
  for (const context of ['plan', 'panels', 'settings'])
    assert.deepEqual(a.history.can(context), { undo: false, redo: false }, context);
  assert.deepEqual(a.history.can(OF_LAMP), { undo: true, redo: false });
  a.rename('lounge-ac', 'Three');
  a.history.undo('plan');
  assert.deepEqual(a.model.home(), another, 'from the new one on');
});

test('another version of a design clears that control only, also when the list brings it', () => {
  const other = 'rf:ceiling-fan';
  const a = open();
  const theirs = d => ({ ...copy(d), canvas: { ...d.canvas, gap: 44 } });
  a.rename('lounge-ac', 'One');
  a.canvas(LAMP, { gap: 21 });
  a.canvas(other, { gap: 21 });
  a.model.replaceDesign(LAMP, theirs(a.model.design(LAMP)));
  assert.deepEqual(a.history.can(OF_LAMP), { undo: false, redo: false });
  assert.deepEqual(a.history.can(`control:${other}`), { undo: true, redo: false });
  assert.equal(a.history.can('plan').undo, true);

  // undone, so it is no edit any more: the list's new design takes its place and the redo goes with the old one
  a.history.undo(`control:${other}`);
  assert.equal(a.history.can(`control:${other}`).redo, true);
  const design = theirs(a.model.savedDesign(other));
  a.model.replaceWorld({ ha: { controls: { ...CONTROLS, [other]: { ...CONTROLS[other], design } } } });
  assert.equal(a.model.design(other).canvas.gap, 44);
  assert.deepEqual(a.history.can(`control:${other}`), { undo: false, redo: false });
});

test('discarding and taking the other device’s home clear it; a save and what Home Assistant tells do not', async () => {
  const server = { document: normalizeHome(withDefaults(copy(DEMO))), revision: 1 };
  const a = open(server.document);
  const session = createSession({
    model: a.model,
    homeId: DEMO.id,
    stored: copy(server),
    appVersion: '1.2.3',
    send: async m => {
      if (m.type.endsWith('/get')) return { home_id: DEMO.id, ...copy(server) };
      if (m.expected_revision !== server.revision) throw { code: 'revision_conflict', message: '' };
      Object.assign(server, { document: copy(m.document), revision: server.revision + 1 });
      return { home_id: DEMO.id, revision: server.revision };
    },
  });
  a.rename('lounge-ac', 'Mine');
  assert.equal(await session.save(), true);
  assert.equal(session.dirty(), false);
  assert.equal(a.history.can('plan').undo, true, 'what was saved can be undone');
  a.history.undo('plan');
  assert.equal(session.dirty(), true, 'and is something to save again');
  a.history.redo('plan');
  assert.equal(session.dirty(), false);

  a.rename('lounge-ac', 'Not this one');
  session.discard();
  assert.equal(a.name('lounge-ac'), 'Mine');
  assert.deepEqual(a.history.can('plan'), { undo: false, redo: false });

  a.rename('lounge-ac', 'Mine again');
  server.document.name = 'Another';
  server.revision++;
  assert.equal(await session.save(), false);
  assert.equal(session.state().problem.kind, 'conflict');
  assert.equal(a.history.can('plan').undo, true, 'the conflict takes nothing away');
  session.takeTheirs();
  assert.equal(a.model.home().name, 'Another');
  assert.deepEqual(a.history.can('plan'), { undo: false, redo: false });
});

test('discarding a control’s design clears its history and no other', async () => {
  const a = open();
  const designs = createDesigns({
    model: a.model,
    store: { read: async () => assert.fail(), save: async () => assert.fail() },
  });
  a.rename('lounge-ac', 'One');
  a.canvas(LAMP, { gap: 21 });
  designs.of(LAMP).discard();
  assert.deepEqual(a.history.can(OF_LAMP), { undo: false, redo: false });
  assert.equal(a.history.can('plan').undo, true);
});

test('the listeners hear when something can be undone, and nothing is recorded once closed', () => {
  const a = open();
  let heard = 0;
  const off = a.history.subscribe(() => heard++);
  a.rename('lounge-ac', 'One');
  assert.equal(heard, 1);
  a.history.undo('plan');
  assert.equal(heard, 2);
  off();
  a.rename('lounge-ac', 'Two');
  assert.equal(heard, 2);
  a.history.close();
  a.rename('lounge-ac', 'Three');
  assert.deepEqual(a.history.can('plan'), { undo: false, redo: false });
});

test('a subscriber is given what changed: a new version of the home is told from an edit', () => {
  const a = open();
  let heard;
  a.model.subscribe('home', changed => (heard = [...changed]));
  a.rename('lounge-ac', 'One');
  assert.deepEqual(heard, ['home', 'symbol:lounge-ac']);
  a.model.replaceHome({ ...a.model.home(), name: 'Other' }, true);
  assert.deepEqual(heard, ['home']);
  a.model.replaceHome(copy(DEMO));
  assert.ok(heard.includes('replaced:home'));
});

const list = (...items) => items.map(i => (typeof i === 'string' ? { id: i } : i));
const ids = l => l.map(x => x.id).join('');

test('a change is carried over place by place: what others wrote since stays', () => {
  const [a, b] = [
    { x: 1, y: { p: 1, q: 1 }, z: 1 },
    { x: 2, y: { p: 2, q: 1 }, w: 1 },
  ];
  assert.deepEqual(carry(a, a, b), b);
  assert.deepEqual(carry({ ...a, y: { p: 1, q: 9 }, v: 7 }, a, b), { x: 2, y: { p: 2, q: 9 }, w: 1, v: 7 });
  assert.deepEqual(carry({ ...a, x: 9 }, a, b), { ...b, x: 9 }, 'somebody else wrote there');
  assert.deepEqual(carry([1, 2, 3], [1, 2], [1]), [1, 2, 3], 'a list without ids is one value');
  const now = { ...a, y: { p: 1, q: 9 }, big: {} };
  assert.equal(carry(now, a, a), now, 'nothing to do');
  assert.equal(carry(now, a, b).big, now.big, 'what does not change is shared');
});

test('in a list with ids each thing comes, goes and changes on its own, and the others keep their place', () => {
  const go = (now, a, b) => ids(carry(list(...now), list(...a), list(...b)));
  assert.equal(go('abcX', 'abc', 'ac'), 'acX', 'one leaves');
  assert.equal(go('acX', 'ac', 'abc'), 'abcX', 'one comes back to its place');
  assert.equal(go('acX', 'ac', 'bac'), 'bacX', 'to the first place');
  assert.equal(go('aXbc', 'abc', 'cba'), 'cbaX', 'another order: what others added stays after its neighbour');
  assert.equal(go('cbaX', 'abc', 'ab'), 'baX', 'an order that others gave stays');
  assert.equal(go('ac', 'abc', 'abcd'), 'acd', 'what others took away does not come back');
  assert.equal(go('abc', 'ab', 'abc'), 'abc', 'and what is there already does not come twice');
  assert.equal(go('cba', 'ab', 'abc'), 'cba', 'in whatever order');
  const named = carry(list({ id: 'a', n: 1, m: 5 }, 'b'), list({ id: 'a', n: 1 }, 'b'), list({ id: 'a', n: 2 }, 'b'));
  assert.deepEqual(named, list({ id: 'a', n: 2, m: 5 }, 'b'));
  const kept = carry(list({ id: 'a', n: 9 }, 'b'), list('a', 'b'), list('b'));
  assert.deepEqual(kept, list({ id: 'a', n: 9 }, 'b'), 'what others changed since does not leave');
});
