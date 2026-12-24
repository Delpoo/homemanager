// Saving a home (src/hm-ui/model/session.ts, docs/hm-ui-model.md «Saving»): several devices over one server, a stand-in
// that keeps the rules of docs/app-home.md. Nothing real is reached: everything is in this file's memory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { normalizeHome, validateHome, withDefaults } from '../../.work/hm-ui/model/schema.js';
import { createSession, homeChanges, sameJson } from '../../.work/hm-ui/model/session.js';
import { sizeHome } from '../fixtures/app-schema/make.mjs';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const DEMO = read('world-demo.json');
const HA = read('world-demo-ha.json');
const MINIMAL = read('app-schema/valid/minimal.json');
const VERSION = '1.2.3';
const copy = v => JSON.parse(JSON.stringify(v));
/** Everything already promised has run. */
const settled = () => new Promise(r => setTimeout(r, 0));

/** The server of docs/app-home.md, for one home: revisions, the checks and one write at a time. */
class Server {
  constructor(document = DEMO, revision = 1) {
    this.home = document && { document: normalizeHome(withDefaults(copy(document))), revision };
    this.version = VERSION;
    this.log = [];
    this.tabs = new Set();
    /** The next saves: 'lost' stores it and loses the answer, 'cut' loses it before storing, a text refuses it. */
    this.next = [];
    this.lock = Promise.resolve();
  }
  get saves() {
    return this.log.filter(m => m.type.endsWith('/save'));
  }
  tell(event) {
    for (const tab of this.tabs) tab.events.push(event);
  }
  handle(raw) {
    const m = copy(raw);
    this.log.push(m);
    if (m.type === 'homemanager/app/home/get') {
      if (this.down) throw this.down;
      if (!this.home) throw { code: 'home_not_found', message: '' };
      return copy({ home_id: this.home.document.id, ...this.home });
    }
    assert.equal(m.type, 'homemanager/app/home/save');
    const fate = this.next.shift();
    // Home Assistant's connection fails a pending command with a number, not a text code
    if (fate === 'cut') throw { type: 'result', success: false, error: { code: 3, message: 'Connection lost' } };
    if (m.app_version !== this.version) throw { code: 'version_mismatch', message: `server:${this.version}` };
    if (fate && fate !== 'lost') throw { code: fate, message: 'no' };
    const now = this.home?.revision ?? null;
    if (m.expected_revision !== now) throw { code: 'revision_conflict', message: `revision:${now ?? 'None'}` };
    const document = normalizeHome(withDefaults(m.document));
    assert.deepEqual(validateHome(document), [], 'the panel never sends what the server would refuse');
    this.home = { document, revision: (now ?? 0) + 1 };
    this.tell({ revision: this.home.revision, deleted: false });
    if (fate === 'lost') throw 3;
    return { home_id: document.id, revision: this.home.revision };
  }
  remove() {
    this.home = null;
    this.tell({ revision: null, deleted: true });
  }
}

/** Drafts kept as a browser would: a copy, one per home. */
const drafts = (kept = new Map()) => ({
  kept,
  read: async id => copy(kept.get(id) ?? null) ?? undefined,
  write: async d => void kept.set(d.homeId, copy(d)),
  remove: async id => void kept.delete(id),
});

/** A device: its own model and session over the server, and the events it was sent. */
function device(server, { store, send, clock = () => 1000 } = {}) {
  const stored = copy(server.home);
  // the host hands the very same document to both
  const model = createModel({ home: stored.document, ha: copy(HA) });
  const timers = new Set();
  const session = createSession({
    model,
    homeId: stored.document.id,
    stored,
    appVersion: VERSION,
    drafts: store,
    now: clock,
    later: fn => {
      timers.add(fn);
      return () => timers.delete(fn);
    },
    // the answer comes in a later turn, as over a network
    send: send ?? (async m => (await settled(), server.handle(m))),
  });
  const tab = {
    model,
    session,
    events: [],
    rename: (id, name) => model.updateSymbol(id, { name }),
    name: id => model.symbol(id)?.name,
    /** Hands over the events the server sent. */
    async hear() {
      for (const e of tab.events.splice(0)) await session.told(e);
    },
    async tick() {
      for (const fn of [...timers]) (timers.delete(fn), fn());
      await session.flush();
    },
  };
  server.tabs.add(tab);
  return tab;
}

const [A, B] = [DEMO.symbols[0].id, DEMO.symbols[1].id];

// —— Round trip ————————————————————————————————————————————————————————————————————————————

test('opening a home changes nothing: nothing to save, and nothing is sent', async () => {
  for (const [name, doc] of Object.entries({ demo: DEMO, minimal: MINIMAL, size: sizeHome() })) {
    const server = new Server(doc);
    const a = device(server);
    // every Ficha opened and written back as it was, as going through the screens does
    for (const s of a.model.symbols()) {
      a.model.ficha(s.id);
      a.model.setFicha(s.id, {});
    }
    assert.deepEqual(a.model.home(), server.home.document, `${name}: the model holds the document as it came`);
    assert.equal(a.session.dirty(), false, name);
    assert.deepEqual(a.session.changes(), [], name);
    assert.equal(await a.session.save(), true, name);
    assert.equal(server.saves.length, 0, `${name}: nothing was sent`);
  }
});

test('a save sends the whole home with only what changed, and what comes back is the same home', async () => {
  const server = new Server();
  const before = copy(server.home.document);
  const a = device(server);
  a.rename(A, 'Renamed');
  assert.equal(a.session.dirty(), true);
  assert.deepEqual(a.session.changes(), [{ part: 'symbol', id: A, name: 'Renamed', how: 'changed' }]);
  assert.equal(await a.session.save(), true);
  const [sent] = server.saves;
  assert.deepEqual(
    { ...sent, document: 0 },
    { type: 'homemanager/app/home/save', home_id: DEMO.id, expected_revision: 1, app_version: VERSION, document: 0 },
  );
  const expected = copy(before);
  expected.symbols[0].name = 'Renamed';
  assert.deepEqual(sent.document, expected, 'nothing else moved, was dropped or was filled in');
  assert.equal(a.session.dirty(), false);
  assert.equal(a.session.saved().revision, 2);
  // the document read again, opened and saved with one more change: still only that change
  const b = device(server);
  assert.deepEqual(b.model.home(), expected);
  b.rename(A, before.symbols[0].name);
  assert.equal(await b.session.save(), true);
  assert.deepEqual(server.home.document, before, 'there and back');
});

test('positions are saved with five decimals and do not count as unsaved afterwards', async () => {
  const server = new Server();
  const a = device(server);
  a.model.updateSymbol(A, s => ({ ...s, position: { x: 0.123456789, y: 0.5 } }));
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.document.symbols[0].position.x, 0.12346);
  assert.equal(a.session.dirty(), false);
});

test('homeChanges names every place that differs and never says «nothing» about two different homes', () => {
  const home = normalizeHome(withDefaults(copy(DEMO)));
  const cases = {
    home: h => (h.name = 'Other'),
    plan: h => (h.plan.size.w += 1),
    space: h => (h.spaces[0].name = 'Other'),
    symbol: h => (h.symbols[2].look.scale += 1),
    panel: h => (h.panels.now.followSpace = !h.panels.now.followSpace),
    alert: h => (h.alerts.general.battery.below += 1),
    automation: h => h.automationsInNow.push('automation.other'),
    settings: h => (h.settings.palette = [...h.settings.palette, '#123456']),
  };
  for (const [part, edit] of Object.entries(cases)) {
    const next = copy(home);
    edit(next);
    const out = homeChanges(home, next);
    assert.deepEqual([...new Set(out.map(c => c.part))], [part], part);
  }
  const gone = copy(home);
  const [first] = gone.symbols.splice(0, 1);
  assert.deepEqual(homeChanges(home, gone), [{ part: 'symbol', id: first.id, name: first.name, how: 'removed' }]);
  assert.deepEqual(homeChanges(gone, home), [{ part: 'symbol', id: first.id, name: first.name, how: 'added' }]);
  // the order of the symbols is what is drawn on top: it counts
  const turned = copy(home);
  turned.symbols.reverse();
  assert.deepEqual(homeChanges(home, turned), [{ part: 'symbol', id: '', name: '', how: 'changed' }]);
  // a field no place names is still a change; the order of an object's keys is not one
  assert.equal(homeChanges(home, { ...home, later: 1 }).length, 1);
  assert.deepEqual(homeChanges(home, Object.fromEntries(Object.entries(home).reverse())), []);
  assert.equal(sameJson({ a: undefined }, {}), true, 'JSON leaves it out');
  assert.equal(sameJson({ a: null }, {}), false);
  assert.equal(sameJson([0], ['0']), false);
  assert.equal(sameJson({}, []), false);
});

// —— Two devices ———————————————————————————————————————————————————————————————————————————

test('two devices save at the same time: one is stored, the other asks, and nothing is overwritten', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.rename(A, 'From A');
  b.rename(B, 'From B');
  const [okA, okB] = await Promise.all([a.session.save(), b.session.save()]);
  assert.deepEqual([okA, okB].sort(), [false, true], 'exactly one');
  const [won, lost] = okA ? [a, b] : [b, a];
  const [wonId, lostId, wonName, lostName] = okA ? [A, B, 'From A', 'From B'] : [B, A, 'From B', 'From A'];
  assert.equal(server.home.revision, 2);
  assert.deepEqual(server.home.document, won.session.saved().document, 'the stored home is the winner’s, whole');
  const { problem, saving } = lost.session.state();
  assert.equal(saving, false);
  assert.equal(problem.kind, 'conflict');
  assert.equal(problem.revision, 2);
  assert.deepEqual(problem.mine, [{ part: 'symbol', id: lostId, name: lostName, how: 'changed' }]);
  assert.deepEqual(problem.others, [{ part: 'symbol', id: wonId, name: wonName, how: 'changed' }]);
  assert.equal(lost.name(lostId), lostName, 'what was not saved is still here');
  // pressing Save again does not get around the question
  const sent = server.saves.length;
  assert.equal(await lost.session.save(), false);
  assert.equal(server.saves.length, sent);
  assert.equal(server.home.revision, 2);
});

const inConflict = async (options = {}) => {
  const server = new Server();
  const [a, b] = [device(server), device(server, options)];
  a.rename(A, 'From A');
  b.rename(B, 'From B');
  assert.equal(await a.session.save(), true);
  assert.equal(await b.session.save(), false);
  assert.equal(b.session.state().problem.kind, 'conflict');
  return { server, a, b };
};

test('«Ver lo nuevo» shows what the other device saved and leaves nothing pending', async () => {
  const { server, b } = await inConflict();
  b.session.takeTheirs();
  assert.equal(b.name(A), 'From A');
  assert.equal(b.name(B), DEMO.symbols[1].name);
  assert.deepEqual(b.model.home(), server.home.document);
  assert.equal(b.session.dirty(), false);
  assert.deepEqual(b.session.state(), { saving: false, problem: null, behind: false });
  b.rename(B, 'After');
  assert.equal(await b.session.save(), true, 'and saving works again');
  assert.equal(server.home.document.symbols[0].name, 'From A');
});

test('«Guardar igual» saves this home over the one that was shown', async () => {
  const { server, b } = await inConflict();
  assert.equal(await b.session.keepMine(), true);
  assert.equal(server.saves.at(-1).expected_revision, 2);
  assert.equal(server.home.revision, 3);
  assert.equal(server.home.document.symbols[1].name, 'From B');
  assert.equal(server.home.document.symbols[0].name, DEMO.symbols[0].name);
  assert.equal(b.session.dirty(), false);
});

test('«Guardar igual» asks again when a third save came meanwhile', async () => {
  const { server, a, b } = await inConflict();
  a.rename(A, 'From A, again');
  assert.equal(await a.session.save(), true);
  assert.equal(await b.session.keepMine(), false);
  assert.equal(b.session.state().problem.kind, 'conflict');
  assert.equal(b.session.state().problem.revision, 3);
  assert.equal(server.home.document.symbols[0].name, 'From A, again', 'the one the owner had not seen is safe');
});

test('another device’s save shows by itself with nothing pending, and only warns with changes here', async () => {
  const server = new Server();
  const [a, b, c] = [device(server), device(server), device(server)];
  c.rename(B, 'Pending in C');
  a.rename(A, 'From A');
  await a.session.save();
  await a.hear();
  assert.equal(server.log.filter(m => m.type.endsWith('/get')).length, 0, 'its own save is not read back');
  await b.hear();
  assert.equal(b.name(A), 'From A');
  assert.equal(b.session.dirty(), false);
  const reads = server.log.length;
  await c.hear();
  assert.equal(server.log.length, reads, 'with changes here the new one is not even read until it is asked for');
  assert.equal(c.name(A), DEMO.symbols[0].name, 'nothing moves under the owner’s hands');
  assert.equal(c.name(B), 'Pending in C');
  assert.equal(c.session.state().behind, true);
  assert.equal(await c.session.save(), false);
  assert.equal(c.session.state().problem.kind, 'conflict');
});

test('a change made while the other device’s home was being read is kept', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.rename(A, 'From A');
  await a.session.save();
  const heard = b.hear();
  b.rename(B, 'Typed meanwhile');
  await heard;
  assert.equal(b.name(B), 'Typed meanwhile');
  assert.equal(b.session.state().behind, true);
  assert.equal(await b.session.save(), false, 'it asks');
  assert.equal(server.home.document.symbols[0].name, 'From A');
});

test('a home deleted on another device is not brought back by a save unless the owner says so', async () => {
  const server = new Server();
  const b = device(server);
  b.rename(B, 'From B');
  server.remove();
  assert.equal(await b.session.save(), false);
  assert.equal(b.session.state().problem.kind, 'deleted');
  assert.equal(server.home, null);
  assert.equal(await b.session.save(), false);
  assert.equal(server.home, null);
  assert.equal(await b.session.keepMine(), true);
  assert.equal(server.saves.at(-1).expected_revision, null, 'created again');
  assert.equal(server.home.document.symbols[1].name, 'From B');
  // told by the event, with nothing pending
  const c = device(server);
  c.events.length = 0;
  server.remove();
  await c.hear();
  assert.deepEqual(c.session.state().problem, { kind: 'deleted', mine: [] });
});

// —— Answers that do not come ——————————————————————————————————————————————————————————————————

test('a save stored whose answer was lost is not taken for another device’s', async () => {
  const server = new Server();
  const a = device(server);
  server.next = ['lost'];
  a.rename(A, 'Once');
  assert.equal(await a.session.save(), false);
  assert.deepEqual(a.session.state().problem, { kind: 'offline' });
  assert.equal(server.home.revision, 2);
  assert.equal(a.session.dirty(), true, 'it is not known to be stored, so it is not said to be');
  assert.equal(await a.session.save(), true, 'no conflict with itself');
  assert.equal(server.home.revision, 2, 'and not stored twice');
  assert.equal(a.session.dirty(), false);
});

test('a lost answer and more changes after it: both reach the server, without asking', async () => {
  const server = new Server();
  const a = device(server);
  server.next = ['lost'];
  a.rename(A, 'Once');
  await a.session.save();
  a.rename(B, 'Twice');
  assert.equal(await a.session.save(), true);
  assert.deepEqual(
    server.home.document.symbols.slice(0, 2).map(s => s.name),
    ['Once', 'Twice'],
  );
});

test('a lost answer and the change undone: the saved home is the one on screen', async () => {
  const server = new Server();
  const a = device(server);
  server.next = ['lost'];
  a.rename(A, 'Once');
  await a.session.save();
  a.rename(A, DEMO.symbols[0].name);
  assert.equal(a.session.dirty(), false);
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.document.symbols[0].name, DEMO.symbols[0].name);
});

test('a save cut before it arrived is sent again', async () => {
  const server = new Server();
  const a = device(server);
  server.next = ['cut'];
  a.rename(A, 'Once');
  assert.equal(await a.session.save(), false);
  assert.equal(server.home.revision, 1);
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.revision, 2);
});

test('a lost answer with another device’s save on top asks', async () => {
  const server = new Server();
  const a = device(server);
  server.next = ['lost'];
  a.rename(A, 'Once');
  await a.session.save();
  const b = device(server);
  b.rename(B, 'From B');
  await b.session.save();
  assert.equal(await a.session.save(), false);
  assert.equal(a.session.state().problem.kind, 'conflict');
  assert.equal(server.home.document.symbols[1].name, 'From B');
});

test('after the connection came back, `check` finds out what was missed', async () => {
  const server = new Server();
  const [a, b, c] = [device(server), device(server), device(server)];
  a.rename(A, 'From A');
  await a.session.save();
  for (const t of [b, c]) t.events.length = 0; // they were offline
  await b.session.check();
  assert.equal(b.name(A), 'From A');
  c.rename(B, 'From C');
  await c.session.check();
  assert.equal(c.name(B), 'From C');
  const sent = server.saves.length;
  assert.equal(await c.session.save(), false);
  const { problem } = c.session.state();
  assert.equal(problem.kind, 'conflict');
  assert.deepEqual(
    [problem.mine, problem.others].map(l => l.map(x => x.id)),
    [[B], [A]],
  );
  assert.equal(server.saves.length, sent, 'it asked without sending anything');
  // its own save, stored while it was offline, is its own
  server.next = ['lost'];
  b.rename(A, 'From B');
  await b.session.save();
  await b.session.check();
  assert.equal(b.session.dirty(), false);
  assert.deepEqual(b.session.state(), { saving: false, problem: null, behind: false });
});

test('a home deleted and made again elsewhere, with the same revision number, is not overwritten', async () => {
  const server = new Server();
  const a = device(server);
  a.rename(A, 'From A');
  const again = copy(DEMO);
  again.symbols[1].name = 'Another home';
  server.home = { document: again, revision: 1 };
  await a.session.check();
  assert.equal(await a.session.save(), false);
  assert.equal(a.session.state().problem.kind, 'conflict');
  assert.equal(server.home.document.symbols[1].name, 'Another home');
});

test('another device’s save that lands right after this one shows once this one has its answer', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  const { handle } = server;
  a.rename(A, 'From A');
  // b saves over a’s home, and both events reach a before the answer to its own save
  server.handle = m => {
    const answer = handle.call(server, m);
    server.handle = handle;
    const next = copy(server.home.document);
    next.symbols[1].name = 'Right after';
    server.home = { document: next, revision: 3 };
    server.tell({ revision: 3, deleted: false });
    void a.hear();
    return answer;
  };
  assert.equal(await a.session.save(), true);
  assert.equal(a.session.saved().revision, 3);
  assert.equal(a.name(B), 'Right after');
  assert.equal(a.session.dirty(), false);
  b.session.close();
});

// —— Saves that are refused ————————————————————————————————————————————————————————————————————

test('a refused save keeps the changes, says why and can be tried again', async () => {
  const server = new Server();
  const a = device(server);
  a.rename(A, 'Kept');
  server.next = ['storage_quota'];
  assert.equal(await a.session.save(), false);
  assert.deepEqual(a.session.state().problem, { kind: 'refused', code: 'storage_quota', message: 'no' });
  assert.equal(a.name(A), 'Kept');
  assert.equal(a.session.dirty(), true);
  assert.equal(await a.session.save(), true);
  server.version = '1.2.4';
  a.rename(A, 'Kept too');
  assert.equal(await a.session.save(), false);
  assert.deepEqual(a.session.state().problem, { kind: 'reload', server: '1.2.4' });
  assert.equal(a.session.dirty(), true);
});

test('a home with a problem is not sent', async () => {
  const server = new Server();
  const a = device(server);
  a.model.updateSymbol(A, { name: 'x'.repeat(5000) });
  assert.equal(await a.session.save(), false);
  const { problem } = a.session.state();
  assert.equal(problem.kind, 'invalid');
  assert.match(problem.problems[0].path, /symbols\[0\]\.name/);
  assert.equal(server.saves.length, 0);
});

test('a home this release cannot read whole is never shown nor saved over', async () => {
  const { server, b } = await inConflict();
  b.session.takeTheirs();
  await settled();
  b.rename(B, 'Mine');
  server.home = { document: { ...copy(server.home.document), newer: { field: 1 } }, revision: 9 };
  assert.equal(await b.session.save(), false);
  assert.equal(b.session.state().problem.kind, 'invalid');
  assert.deepEqual(server.home.document.newer, { field: 1 });
  assert.equal(await b.session.keepMine(), false);
  assert.equal(server.home.revision, 9);
});

// —— Several saves of one device ———————————————————————————————————————————————————————————————————

test('changes made while a save is on its way go in the next one, one at a time', async () => {
  const server = new Server();
  let inside = 0;
  let most = 0;
  const a = device(server, {
    send: async m => {
      most = Math.max(most, ++inside);
      await settled();
      inside--;
      return server.handle(m);
    },
  });
  a.rename(A, 'First');
  const one = a.session.save();
  a.rename(A, 'Second');
  a.rename(B, 'Second too');
  const two = a.session.save();
  const three = a.session.save();
  assert.equal(await one, true);
  assert.equal(a.session.state().problem, null);
  assert.deepEqual([await two, await three], [true, true]);
  assert.equal(most, 1, 'never two at once');
  assert.deepEqual(
    server.saves.map(m => [m.expected_revision, m.document.symbols[0].name]),
    [
      [1, 'First'],
      [2, 'Second'],
    ],
  );
  assert.equal(a.session.dirty(), false);
  await a.hear();
  assert.equal(a.name(B), 'Second too', 'its own events change nothing');
});

test('a change during a save stays unsaved until it is saved', async () => {
  const server = new Server();
  const a = device(server);
  a.rename(A, 'First');
  const one = a.session.save();
  a.rename(B, 'Later');
  assert.equal(await one, true);
  assert.equal(a.session.dirty(), true);
  assert.deepEqual(
    a.session.changes().map(c => c.id),
    [B],
  );
});

test('«Descartar» goes back to the saved home everywhere, Fichas included', async () => {
  const server = new Server();
  const a = device(server);
  a.model.select(B);
  a.model.setFicha(A, { name: 'Changed in its Ficha' });
  a.model.setPanelBlocks('now', []);
  assert.equal(a.session.dirty(), true);
  a.session.discard();
  assert.equal(a.session.dirty(), false);
  assert.deepEqual(a.model.home(), server.home.document);
  assert.equal(a.model.ficha(A).name, DEMO.symbols[0].name);
  assert.equal(a.model.selected(), B, 'the symbol on show stays');
});

test('the saved home is a copy of its own: something changed in place still counts as unsaved', async () => {
  const server = new Server();
  const a = device(server);
  const { scale } = server.home.document.symbols[0].look;
  a.model.home().symbols[0].look.scale = scale + 5;
  assert.equal(a.session.dirty(), true);
  a.session.discard();
  assert.equal(a.model.symbol(A).look.scale, scale);
  a.model.home().symbols[0].look.scale = scale + 5;
  assert.equal(a.session.dirty(), true, 'also after going back');
});

// —— Drafts ————————————————————————————————————————————————————————————————————————————————

test('what was not saved is kept in this browser and comes back when the owner says so', async () => {
  const server = new Server();
  const store = drafts();
  const a = device(server, { store, clock: () => 12345 });
  assert.equal(await a.session.recoverable(), null);
  a.rename(A, 'Not saved');
  a.rename(B, 'Not saved either');
  assert.equal(store.kept.size, 0, 'not at every key');
  await a.tick();
  assert.equal(store.kept.get(DEMO.id).revision, 1);
  a.session.close();

  const b = device(server, { store });
  const found = await b.session.recoverable();
  assert.equal(found.at, 12345);
  assert.deepEqual(
    found.changes.map(c => c.id),
    [A, B],
  );
  assert.equal(b.name(A), DEMO.symbols[0].name, 'nothing comes back by itself');
  b.session.recover();
  assert.equal(b.name(A), 'Not saved');
  assert.equal(await b.session.save(), true);
  await b.session.flush();
  assert.equal(store.kept.size, 0, 'a saved home leaves no draft');
});

test('a draft waits for its answer: what is done meanwhile does not write over it', async () => {
  const server = new Server();
  const store = drafts();
  const a = device(server, { store });
  a.rename(A, 'Not saved');
  await a.tick();
  const b = device(server, { store });
  b.rename(B, 'Meanwhile');
  await b.tick();
  assert.equal(store.kept.get(DEMO.id).document.symbols[0].name, 'Not saved');
  b.session.forget();
  await b.session.flush();
  assert.equal(await b.session.recoverable(), null);
  assert.equal(store.kept.get(DEMO.id).document.symbols[1].name, 'Meanwhile');
});

test('a draft of an older revision asks before it is saved over the newer home', async () => {
  const server = new Server();
  const store = drafts();
  const a = device(server, { store });
  a.rename(A, 'Not saved');
  await a.tick();
  a.session.close();
  const other = device(server);
  other.rename(B, 'Saved since');
  await other.session.save();

  const b = device(server, { store });
  assert.deepEqual(
    (await b.session.recoverable()).changes.map(c => c.id),
    [A],
    'only what was done here',
  );
  b.session.recover();
  const sent = server.saves.length;
  assert.equal(await b.session.save(), false);
  assert.equal(server.saves.length, sent);
  const { problem } = b.session.state();
  assert.deepEqual(
    [problem.mine, problem.others].map(l => l.map(x => x.id)),
    [[A], [B]],
  );
  assert.equal(server.home.document.symbols[1].name, 'Saved since');
  // left unanswered once more, it is still a draft of the first revision
  await b.tick();
  assert.equal(store.kept.get(DEMO.id).revision, 1);
  assert.equal(await b.session.keepMine(), true);
  assert.equal(server.home.document.symbols[0].name, 'Not saved');
});

test('a browser that keeps no drafts changes nothing else', async () => {
  const server = new Server();
  const no = async () => Promise.reject(new Error('blocked'));
  const a = device(server, { store: { read: no, write: no, remove: no } });
  assert.equal(await a.session.recoverable(), null);
  a.rename(A, 'Saved');
  await a.tick();
  assert.equal(await a.session.save(), true);
});

test('«Descartar» and a saved home take the draft away, even with a write on its way', async () => {
  const server = new Server();
  const store = drafts();
  const a = device(server, { store });
  a.rename(A, 'One');
  const writing = a.tick();
  a.session.discard();
  await writing;
  await a.session.flush();
  assert.equal(store.kept.size, 0);
});

test('a closed session does nothing more', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  b.rename(B, 'Late');
  const late = b.session.told({ revision: 7, deleted: false });
  b.session.close();
  await late;
  a.rename(A, 'From A');
  await a.session.save();
  await b.hear();
  assert.equal(await b.session.save(), false);
  assert.equal(b.name(A), DEMO.symbols[0].name);
  assert.equal(server.saves.length, 1);
});
