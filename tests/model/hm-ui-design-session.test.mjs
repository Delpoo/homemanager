// Saving a control's design (src/hm-ui/model/design-session.ts, docs/hm-ui-model.md «Saving a control's design»):
// several devices over one stand-in server that keeps the rules of control_revision.py; nothing real is reached. Every name is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { createDesigns, designChanges } from '../../.work/hm-ui/model/test-entry.js';
import { designRefusal } from '../browser/fixtures/control-design.js';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const DEMO = read('world-demo.json');
const HA = read('world-demo-ha.json');
const copy = v => JSON.parse(JSON.stringify(v));
const settled = () => new Promise(r => setTimeout(r, 0));

const piece = (id, more = {}) => ({ id, fn: 'power', name: '', plan: { on: false }, ...more });
const design = (...ids) => ({ controls: ids.map(id => piece(id)), canvas: { cols: 4, gap: 8 }, tmpl: 'light' });
const LAMP = 'rf:desk-light';
/** The infrared control with the same name: another control altogether. */
const TWIN = 'ir:desk-light';
const stamp = n => `2026-01-01T10:00:00.${String(n).padStart(6, '0')}+00:00`;
const LOST = { type: 'result', success: false, error: { code: 3, message: 'Connection lost' } };

/** The controls as the server keeps them: `updated_at` is new and later after every change (control_revision.py). */
class Server {
  constructor() {
    this.clock = 0;
    this.controls = {};
    for (const id of [LAMP, TWIN]) this.controls[id] = { name: id, design: design('a', 'b'), updatedAt: this.stamp() };
    this.log = [];
    /** The next saves: 'lost' stores it and loses the answer, 'cut' loses it before storing, a text refuses it. */
    this.next = [];
    this.devices = new Set();
  }
  stamp() {
    return stamp(++this.clock);
  }
  get saves() {
    return this.log.filter(([what]) => what === 'save');
  }
  change(id, fields) {
    this.controls[id] = { ...this.controls[id], ...copy(fields), updatedAt: this.stamp() };
  }
  ids(id) {
    return this.controls[id]?.design.controls.map(c => c.id);
  }
  store = {
    read: async id => {
      await settled();
      this.log.push(['read', id]);
      if (this.down) throw LOST;
      if (!this.controls[id]) throw { code: 'control_not_found', message: '' };
      return copy({ design: this.controls[id].design ?? null, updatedAt: this.controls[id].updatedAt });
    },
    save: async (id, given, expected) => {
      await settled();
      this.log.push(['save', id, expected]);
      const fate = this.next.shift();
      if (fate === 'cut') throw LOST;
      if (fate && fate !== 'lost') throw { code: fate, message: 'server:9.9.9' };
      const now = this.controls[id];
      if (!now) throw { code: 'revision_conflict', message: 'updated_at:null' };
      if (expected !== now.updatedAt)
        throw { code: 'revision_conflict', message: `updated_at:${now.updatedAt ?? 'null'}` };
      this.change(id, { design: given });
      if (fate === 'lost') throw LOST;
      return this.controls[id].updatedAt;
    },
  };
}

/**
 * A device: its own model and designs over the server; `hear` gives it the list of controls as it is now. `bare`: a list
 * that does not bring the designs, as the server's today.
 */
function device(server, { bare = false, drafts } = {}) {
  const list = () => {
    const controls = {};
    for (const [id, c] of Object.entries(copy(server.controls)))
      controls[id] = {
        buttons: [],
        pieces: [],
        name: c.name,
        ...(bare ? {} : { design: c.design }),
        updatedAt: c.updatedAt,
      };
    return controls;
  };
  const model = createModel({ home: copy(DEMO), ha: { ...copy(HA), controls: list() } });
  const designs = createDesigns({ model, store: server.store, drafts });
  return {
    model,
    designs,
    list,
    of: id => designs.of(id),
    ids: id => model.design(id).controls.map(c => c.id),
    add: (id, p) => model.setDesign(id, d => ({ controls: [...d.controls, piece(p)] })),
    hear: (controls = list()) => (model.replaceWorld({ ha: { controls } }), settled()),
  };
}

test('the stand-in servers refuse the designs HomeManager’s refuses, and take the templates', () => {
  // the same file is checked against control_design.py in tests/integration/test_control_design.py
  const { refused, ac, tv } = read('control-designs.json');
  for (const [what, given] of Object.entries(refused)) assert.ok(designRefusal(given, ['power', 'mute']), what);
  for (const given of [ac, tv]) assert.equal(designRefusal(given, []), null);
});

test('looking at a design, opening a piece or undoing by hand is nothing to save, and nothing is sent', async () => {
  const server = new Server();
  const a = device(server);
  a.model.ficha('desk-light');
  a.model.setFicha('desk-light', {});
  assert.deepEqual(a.designs.unsaved(), []);
  a.model.setDesign(LAMP, d => ({ controls: d.controls.map(c => ({ ...c, open: true })) }));
  assert.deepEqual(a.designs.unsaved(), [], 'which piece is open is not saved');
  a.add(LAMP, 'c');
  assert.deepEqual(a.designs.unsaved(), [LAMP]);
  assert.deepEqual(a.of(LAMP).changes(), [{ part: 'piece', id: 'c', name: '', how: 'added' }]);
  a.model.setDesign(LAMP, d => ({ controls: d.controls.filter(c => c.id !== 'c') }));
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(await a.of(LAMP).save(), true);
  assert.equal(server.log.length, 0);
});

test('a save sends the design whole with the `updated_at` it was read with, and the next one its new one', async () => {
  const server = new Server();
  const a = device(server);
  const before = server.controls[LAMP].updatedAt;
  a.model.setDesign(LAMP, d => ({
    controls: [...d.controls.map(c => ({ ...c, open: true })), piece('c', { g: { hold: 'open' }, look: { show: '' } })],
    canvas: { ...d.canvas, gap: 0 },
  }));
  assert.equal(await a.of(LAMP).save(), true);
  assert.deepEqual(server.saves, [['save', LAMP, before]]);
  const stored = design('a', 'b');
  stored.controls.push(piece('c', { g: { hold: 'open' }, look: { show: '' } }));
  stored.canvas.gap = 0;
  assert.deepEqual(server.controls[LAMP].design, stored, 'whole, and without which piece was open');
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(a.model.design(LAMP).controls[0].open, true, 'what is open here stays open');
  // its own save comes back in the list of controls: it is not another device's
  await a.hear();
  assert.deepEqual(a.of(LAMP).state(), { saving: false, problem: null, behind: false });
  a.add(LAMP, 'd');
  assert.equal(await a.of(LAMP).save(), true);
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'c', 'd']);
  assert.equal(server.log.filter(([what]) => what === 'read').length, 0);
});

test('designChanges names every place that differs and never says «nothing» about two different designs', () => {
  const from = design('a', 'b');
  const edits = {
    piece: d => (d.controls[1].name = 'Other'),
    canvas: d => (d.canvas.cols = 6),
    design: d => (d.tmpl = 'fan'),
  };
  for (const [part, edit] of Object.entries(edits)) {
    const to = copy(from);
    edit(to);
    assert.deepEqual(
      designChanges(from, to).map(c => c.part),
      [part],
    );
  }
  const turned = { ...from, controls: [...from.controls].reverse() };
  assert.deepEqual(designChanges(from, turned), [{ part: 'piece', id: '', name: '', how: 'changed' }]);
  assert.equal(designChanges(from, { ...from, later: 1 }).length, 1, 'a field no place names is still a change');
  assert.deepEqual(designChanges(from, copy(from)), []);
});

const inConflict = async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.add(LAMP, 'from-a');
  b.add(LAMP, 'from-b');
  assert.equal(await a.of(LAMP).save(), true);
  assert.equal(await b.of(LAMP).save(), false);
  return { server, a, b, sent: server.saves.length };
};

test('two devices: the second one asks, keeps its changes and sends nothing more until the owner chooses', async () => {
  const { server, b, sent } = await inConflict();
  const { problem } = b.of(LAMP).state();
  assert.equal(problem.kind, 'conflict');
  assert.equal(problem.revision, server.controls[LAMP].updatedAt);
  assert.deepEqual(
    [problem.mine, problem.others].map(l => l.map(c => c.id)),
    [['from-b'], ['from-a']],
  );
  assert.deepEqual(b.ids(LAMP), ['a', 'b', 'from-b']);
  // saving again, hearing the list and looking again do not get around the question
  assert.equal(await b.of(LAMP).save(), false);
  await b.hear();
  await b.designs.check();
  assert.equal(await b.of(LAMP).save(), false);
  assert.equal(server.saves.length, sent);
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'from-a']);
  assert.deepEqual(b.ids(LAMP), ['a', 'b', 'from-b']);
  assert.deepEqual(b.designs.unsaved(), [LAMP]);
});

test('«Ver lo nuevo» shows the other device’s design and leaves nothing pending', async () => {
  const { server, b } = await inConflict();
  b.of(LAMP).takeTheirs();
  assert.deepEqual(b.ids(LAMP), ['a', 'b', 'from-a']);
  assert.deepEqual(b.designs.unsaved(), []);
  await settled();
  b.add(LAMP, 'after');
  assert.equal(await b.of(LAMP).save(), true, 'and saving works again');
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'from-a', 'after']);
});

test('«Guardar igual» saves over the design that was shown, and a third one asks again', async () => {
  const { server, a, b } = await inConflict();
  a.add(LAMP, 'again');
  assert.equal(await a.of(LAMP).save(), true);
  assert.equal(await b.of(LAMP).keepMine(), false, 'the owner had not seen this one');
  assert.equal(b.of(LAMP).state().problem.kind, 'conflict');
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'from-a', 'again']);
  assert.equal(await b.of(LAMP).keepMine(), true);
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'from-b']);
  assert.deepEqual(b.designs.unsaved(), []);
});

test('«Guardar igual» does not bring back a control deleted while the owner was choosing', async () => {
  const { server, b } = await inConflict();
  delete server.controls[LAMP];
  assert.equal(await b.of(LAMP).keepMine(), false);
  assert.equal(b.of(LAMP).state().problem.kind, 'deleted');
  assert.equal(server.controls[LAMP], undefined);
});

test('another device’s design shows by itself with nothing pending, and only warns with changes here', async () => {
  const server = new Server();
  const [a, b, c] = [device(server), device(server), device(server)];
  b.of(LAMP);
  c.add(LAMP, 'pending');
  a.add(LAMP, 'from-a');
  await a.of(LAMP).save();
  await Promise.all([b.hear(), c.hear()]);
  assert.deepEqual(b.ids(LAMP), ['a', 'b', 'from-a']);
  assert.deepEqual(b.designs.unsaved(), []);
  assert.equal(b.of(LAMP).state().behind, false);
  assert.deepEqual(c.ids(LAMP), ['a', 'b', 'pending'], 'nothing moves under the owner’s hands');
  assert.equal(c.of(LAMP).state().behind, true);
  const sent = server.saves.length;
  assert.equal(await c.of(LAMP).save(), false);
  assert.equal(c.of(LAMP).state().problem.kind, 'conflict');
  assert.equal(server.saves.length, sent, 'it is known already: nothing is sent');
  c.of(LAMP).discard();
  assert.deepEqual(c.ids(LAMP), ['a', 'b', 'from-a']);
  // and after a save of its own, a newer one still shows
  b.add(LAMP, 'from-b');
  await b.of(LAMP).save();
  a.of(LAMP);
  await a.hear();
  assert.deepEqual(a.ids(LAMP), ['a', 'b', 'from-a', 'from-b']);
});

test('a control that only changed its name elsewhere is no conflict: the design goes over its new `updated_at`', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.add(LAMP, 'mine');
  server.change(LAMP, { name: 'Renamed' });
  assert.equal(await a.of(LAMP).save(), true, 'found out by the save');
  assert.equal(server.controls[LAMP].name, 'Renamed');
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'mine']);
  // told by the list first: the right `updated_at` goes at once
  await b.hear();
  b.add(LAMP, 'more');
  server.change(LAMP, { name: 'Renamed again' });
  await b.hear();
  assert.equal(b.of(LAMP).state().behind, false);
  const sent = server.saves.length;
  assert.equal(await b.of(LAMP).save(), true);
  assert.equal(server.saves.length, sent + 1);
});

test('a save whose answer was lost is this device’s own, not another’s', async () => {
  const server = new Server();
  const a = device(server);
  a.add(LAMP, 'c');
  server.next = ['lost'];
  assert.equal(await a.of(LAMP).save(), false);
  assert.deepEqual(a.of(LAMP).state().problem, { kind: 'offline' });
  a.add(LAMP, 'd');
  assert.equal(await a.of(LAMP).save(), true, 'what was stored is found out and the rest goes over it');
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'c', 'd']);
  assert.equal(a.of(LAMP).state().problem, null);
  // the list of controls may say it first
  a.add(LAMP, 'e');
  server.next = ['lost'];
  await a.of(LAMP).save();
  await a.hear();
  assert.deepEqual(a.of(LAMP).state(), { saving: false, problem: null, behind: false });
  assert.deepEqual(a.designs.unsaved(), []);
  // with more changes made since, too: only those are left to save
  a.add(LAMP, 'e2');
  server.next = ['lost'];
  await a.of(LAMP).save();
  a.add(LAMP, 'e3');
  await a.hear();
  assert.equal(a.of(LAMP).state().behind, false);
  assert.deepEqual(
    a
      .of(LAMP)
      .changes()
      .map(c => c.id),
    ['e3'],
  );
  assert.equal(await a.of(LAMP).save(), true);
  // lost before it was stored: the next save stores it once
  a.add(LAMP, 'f');
  server.next = ['cut'];
  assert.equal(await a.of(LAMP).save(), false);
  assert.deepEqual(a.designs.unsaved(), [LAMP]);
  assert.equal(await a.of(LAMP).save(), true);
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'c', 'd', 'e', 'e2', 'e3', 'f']);
});

test('a list of controls read before a save and delivered after it does not bring the old design back', async () => {
  const server = new Server();
  const a = device(server);
  a.add(LAMP, 'c');
  server.change(LAMP, { name: 'Renamed' });
  const late = a.list();
  assert.equal(await a.of(LAMP).save(), true);
  await a.hear(late);
  assert.deepEqual(a.ids(LAMP), ['a', 'b', 'c']);
  assert.deepEqual(a.of(LAMP).state(), { saving: false, problem: null, behind: false });
  // the same during the save: the event waits for the answer
  a.add(LAMP, 'd');
  const old = a.list();
  old[LAMP].name = 'Seen late';
  const saving = a.of(LAMP).save();
  a.model.replaceWorld({ ha: { controls: old } });
  assert.equal(await saving, true);
  assert.deepEqual(a.ids(LAMP), ['a', 'b', 'c', 'd']);
  assert.deepEqual(a.designs.unsaved(), []);
});

test('a control deleted elsewhere is not brought back by its design, whatever is chosen', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.add(LAMP, 'mine');
  b.of(LAMP);
  delete server.controls[LAMP];
  assert.equal(await a.of(LAMP).save(), false);
  assert.equal(a.of(LAMP).state().problem.kind, 'deleted');
  assert.deepEqual(
    a
      .of(LAMP)
      .state()
      .problem.mine.map(c => c.id),
    ['mine'],
  );
  assert.equal(await a.of(LAMP).save(), false);
  await a.hear();
  assert.equal(await a.of(LAMP).save(), false);
  assert.equal(server.controls[LAMP], undefined);
  assert.deepEqual(a.ids(LAMP), ['a', 'b', 'mine'], 'the changes are still here');
  // nobody edited it there: the control just leaves
  await b.hear();
  assert.equal(b.of(LAMP), null);
  assert.deepEqual(b.designs.unsaved(), []);
  const sent = server.saves.length;
  assert.equal(await a.of(LAMP).keepMine(), false);
  assert.equal(server.saves.length, sent, 'a design has no signals to bring back: nothing is sent');
  assert.equal(a.of(LAMP).state().problem.kind, 'deleted');
  assert.equal(server.controls[LAMP], undefined);
});

test('a control deleted elsewhere can be let go: its changes leave with it', async () => {
  const server = new Server();
  const a = device(server);
  a.add(LAMP, 'mine');
  delete server.controls[LAMP];
  await a.hear();
  assert.equal(a.of(LAMP).state().problem.kind, 'deleted', 'told by the list, before any save');
  a.of(LAMP).discard();
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(a.of(LAMP), null);
  assert.equal(server.saves.length, 0);
});

test('a control from before revisions has no `updated_at`: deleted elsewhere, it is not taken for a new one', async () => {
  const server = new Server();
  server.controls[LAMP].updatedAt = null;
  const [a, b] = [device(server), device(server)];
  a.add(LAMP, 'mine');
  assert.equal(await a.of(LAMP).save(), true);
  assert.equal(server.saves.at(-1)[2], null);
  b.add(LAMP, 'late');
  delete server.controls[LAMP];
  assert.equal(await b.of(LAMP).save(), false);
  assert.equal(b.of(LAMP).state().problem.kind, 'deleted');
  assert.equal(server.controls[LAMP], undefined);
});

test('ir:x and rf:x are two designs: each is edited, saved, asked about and discarded by itself', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.add(LAMP, 'radio');
  a.add(TWIN, 'infrared');
  assert.deepEqual(a.designs.unsaved(), [LAMP, TWIN]);
  assert.equal(await a.of(LAMP).save(), true);
  assert.deepEqual(a.designs.unsaved(), [TWIN]);
  assert.deepEqual(
    [server.ids(LAMP), server.ids(TWIN)],
    [
      ['a', 'b', 'radio'],
      ['a', 'b'],
    ],
  );
  b.add(LAMP, 'b-radio');
  b.add(TWIN, 'b-infrared');
  assert.equal(await b.of(LAMP).save(), false, 'only the radio one changed elsewhere');
  assert.equal(await b.of(TWIN).save(), true);
  assert.deepEqual(server.ids(TWIN), ['a', 'b', 'b-infrared']);
  b.of(LAMP).takeTheirs();
  assert.deepEqual(
    [b.ids(LAMP), b.ids(TWIN)],
    [
      ['a', 'b', 'radio'],
      ['a', 'b', 'b-infrared'],
    ],
  );
  a.of(TWIN).discard();
  assert.deepEqual(
    [a.ids(LAMP), a.ids(TWIN)],
    [
      ['a', 'b', 'radio'],
      ['a', 'b'],
    ],
  );
  assert.equal(a.of('desk-light'), null, 'an id without its kind names neither');
});

test('what is changed during a save goes in the next one, and a refusal keeps everything', async () => {
  const server = new Server();
  const a = device(server);
  a.add(LAMP, 'c');
  const first = a.of(LAMP).save();
  a.add(LAMP, 'd');
  assert.equal(await first, true);
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'c']);
  assert.deepEqual(a.designs.unsaved(), [LAMP]);
  server.next = ['unauthorized'];
  assert.equal(await a.of(LAMP).save(), false);
  assert.equal(a.of(LAMP).state().problem.code, 'unauthorized');
  server.next = ['version_mismatch'];
  assert.equal(await a.of(LAMP).save(), false);
  assert.deepEqual(a.of(LAMP).state().problem, { kind: 'reload', server: '9.9.9' });
  assert.deepEqual(a.ids(LAMP), ['a', 'b', 'c', 'd']);
  assert.equal(await a.of(LAMP).save(), true);
});

test('a control with no design of its own shows its template, and a design taken away elsewhere goes back to it', async () => {
  const server = new Server();
  const [a, b] = [device(server), device(server)];
  a.of(LAMP);
  b.add(LAMP, 'mine');
  server.change(LAMP, { design: null });
  await Promise.all([a.hear(), b.hear()]);
  assert.deepEqual(a.model.design(LAMP), a.model.startingDesign(LAMP));
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(await b.of(LAMP).save(), false);
  assert.equal(b.of(LAMP).state().problem.kind, 'conflict');
});

test('a list that does not bring the designs never lets a save go over one that nobody saw', async () => {
  const server = new Server();
  const a = device(server, { bare: true });
  a.add(LAMP, 'mine');
  assert.equal(await a.of(LAMP).save(), false);
  assert.equal(a.of(LAMP).state().problem.kind, 'conflict');
  assert.deepEqual(server.ids(LAMP), ['a', 'b']);
  a.of(LAMP).takeTheirs();
  assert.deepEqual(a.ids(LAMP), ['a', 'b']);
  // told of another device's save, it is read
  server.change(LAMP, { design: design('z') });
  await a.hear();
  await settled();
  assert.deepEqual(a.ids(LAMP), ['z']);
  // and one that has none yet is simply saved
  server.change(TWIN, { design: null });
  await a.hear();
  a.add(TWIN, 'first');
  assert.equal(await a.of(TWIN).save(), true);
  assert.deepEqual(server.ids(TWIN), ['first']);
});

test('whoever listens is told, and nothing is told or sent after close', async () => {
  const server = new Server();
  const a = device(server);
  let told = 0;
  a.designs.subscribe(() => told++);
  a.add(LAMP, 'c');
  assert.ok(told > 0);
  const session = a.of(LAMP);
  a.designs.close();
  told = 0;
  a.add(LAMP, 'd');
  await a.hear();
  assert.equal(await session.save(), false);
  assert.equal(told, 0);
  assert.equal(server.log.length, 0);
});

/** This browser's drafts of designs, by control. */
function browser() {
  const kept = new Map();
  return {
    kept,
    list: async () => [...kept.keys()],
    read: async id => copy(kept.get(id) ?? null) ?? undefined,
    write: async (id, draft) => void kept.set(id, copy(draft)),
    last: (id, draft) => void kept.set(id, copy(draft)),
    remove: async id => void kept.delete(id),
  };
}

test('a design left unsaved is offered on the next visit, for its control only, and saved once recovered', async () => {
  const server = new Server();
  const drafts = browser();
  const a = device(server, { drafts });
  await settled();
  a.add(LAMP, 'c');
  a.designs.leave();
  assert.deepEqual([...drafts.kept.keys()], [LAMP], 'kept before `leave` returned');
  a.designs.close();

  const b = device(server, { drafts });
  const offered = await b.designs.recoverable();
  assert.deepEqual(
    offered.map(({ controlId, changes }) => [controlId, changes]),
    [[LAMP, [{ part: 'piece', id: 'c', name: '', how: 'added' }]]],
  );
  assert.deepEqual(b.designs.unsaved(), [], 'nothing is put in place before the owner says so');
  b.of(LAMP).recover();
  assert.deepEqual(b.ids(LAMP), ['a', 'b', 'c']);
  assert.equal(await b.of(LAMP).save(), true);
  await b.designs.flush();
  assert.deepEqual(server.ids(LAMP), ['a', 'b', 'c']);
  assert.deepEqual(server.ids(TWIN), ['a', 'b']);
  assert.equal(drafts.kept.size, 0);
  b.designs.close();
});

test('a draft of a design another device saved since asks before it goes over it; forgetting it removes it', async () => {
  const server = new Server();
  const drafts = browser();
  const a = device(server, { drafts });
  await settled();
  a.add(LAMP, 'c');
  await a.designs.flush();
  a.designs.close();
  server.change(LAMP, { design: design('a', 'z') });

  const b = device(server, { drafts });
  assert.equal((await b.designs.recoverable()).length, 1);
  b.of(LAMP).recover();
  assert.equal(await b.of(LAMP).save(), false);
  assert.equal(b.of(LAMP).state().problem.kind, 'conflict');
  assert.deepEqual(server.ids(LAMP), ['a', 'z']);
  await b.designs.flush();
  b.designs.close();

  const c = device(server, { drafts });
  assert.equal((await c.designs.recoverable()).length, 1, 'still kept: nobody chose');
  c.of(LAMP).forget();
  await c.designs.flush();
  await settled();
  assert.equal(drafts.kept.size, 0);
  assert.deepEqual(c.ids(LAMP), ['a', 'z']);
  c.designs.close();
});

test('discarding the design of a control deleted elsewhere leaves no draft of it', async () => {
  const server = new Server();
  const drafts = browser();
  const a = device(server, { drafts });
  await settled();
  a.add(LAMP, 'c');
  a.designs.leave();
  delete server.controls[LAMP];
  await a.hear();
  a.of(LAMP)?.discard();
  a.designs.unsaved().forEach(id => a.of(id)?.discard());
  await settled();
  await settled();
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(drafts.kept.size, 0);
  a.designs.close();
});
