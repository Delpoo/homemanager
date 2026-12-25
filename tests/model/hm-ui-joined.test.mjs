// The pieces of a home together (src/hm-ui/host/join.ts, docs/hm-ui-model.md «The pieces together»): the adapter, the
// model, the two savings and the undo of several devices over one stand-in server, each through its own fake
// connection. No screen, nothing mounted and nothing real reached; every name is invented.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import {
  BURST_MS,
  RETRY_MS,
  TELL_MS,
  createAdapter,
  fakeConnection,
  refusal,
} from '../../.work/hm-ui/adapter/test-entry.js';
import { normalizeHome, validateHome, withDefaults } from '../../.work/hm-ui/model/schema.js';
import { joinHome } from '../../.work/hm-ui/model/test-entry.js';
import { designRefusal } from '../browser/fixtures/control-design.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

const { home: DEMO } = demoWorld();
const VERSION = '1.2.3';
const LAMP = 'rf:desk-light';
const TWIN = 'ir:desk-light';
const copy = v => JSON.parse(JSON.stringify(v));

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
/** Long enough for an event to be read and told. */
const told = async () => {
  await pass(BURST_MS);
  await pass(TELL_MS);
};

const HOME = 'homemanager/app/home/';
const HEAR = `${HOME}subscribe`;
const HEAR_CONTROLS = 'homemanager/remotes/controls/subscribe';
const HEAR_ALERTS = 'homemanager/alerts/subscribe';
const HEAR_STATES = 'homemanager/state/subscribe';
const CONTROL = 'homemanager/remotes/control/';
const piece = id => ({ id, fn: 'power', name: '', plan: { on: false } });
const design = (...ids) => ({ controls: ids.map(piece), canvas: { cols: 4, gap: 8 }, tmpl: 'light' });

/** Homes and controls as docs/app-home.md has them, for every connection made to it. */
class Server {
  constructor() {
    this.homes = { [DEMO.id]: { document: normalizeHome(withDefaults(copy(DEMO))), revision: 1 } };
    this.clock = 0;
    this.controls = Object.fromEntries(
      [LAMP, TWIN].map(id => [id, { design: design('a', 'b'), updated_at: this.stamp() }]),
    );
    this.connections = [];
    /** What happens to the next saves of a connection: 'lost' stores it and loses the answer, 'cut' does not store it. */
    this.next = [];
  }
  stamp = () => `2026-01-01T10:00:00.${String(++this.clock).padStart(6, '0')}+00:00`;
  get home() {
    return this.homes[DEMO.id];
  }
  summary(id) {
    const { document, revision } = this.homes[id];
    const counts = { spaces: document.spaces.length, symbols: document.symbols.length, bytes: 1 };
    return { home_id: id, name: document.name, revision, updated_at: `2026-01-01T10:00:0${revision}+00:00`, ...counts };
  }
  tell(type, event) {
    for (const c of this.connections) c.emit(type, event);
  }
  remove(id = DEMO.id) {
    delete this.homes[id];
    this.tell(HEAR, { home_id: id, revision: null, deleted: true });
  }
  /** Runs a write and answers it, unless the connection is lost before or after it. */
  write(connection, work) {
    const fate = this.next.shift();
    if (fate === 'cut') return connection.drop();
    const answer = work();
    if (fate === 'lost') connection.drop();
    return answer;
  }
  save({ home_id, expected_revision, document, app_version }) {
    if (app_version !== VERSION) throw refusal('version_mismatch', `server:${VERSION}`);
    const now = this.homes[home_id]?.revision ?? null;
    if (expected_revision !== now) throw refusal('revision_conflict', `revision:${now ?? 'None'}`);
    assert.deepEqual(validateHome(document), []);
    this.homes[home_id] = { document: normalizeHome(withDefaults(copy(document))), revision: (now ?? 0) + 1 };
    this.tell(HEAR, { home_id, revision: this.homes[home_id].revision, deleted: false });
    return this.summary(home_id);
  }
  saveDesign({ control_id, expected_updated_at, design, app_version }) {
    if (app_version !== VERSION) throw refusal('version_mismatch', `server:${VERSION}`);
    const now = this.controls[control_id];
    assert.equal(designRefusal(design, ['toggle']), null);
    if (!now || now.updated_at !== expected_updated_at)
      throw refusal('revision_conflict', `updated_at:${now?.updated_at ?? 'null'}`);
    this.controls[control_id] = { design: copy(design), updated_at: this.stamp() };
    this.tell(HEAR_CONTROLS, {});
    return { updated_at: this.controls[control_id].updated_at };
  }
  connect() {
    const known = id => {
      if (!this.homes[id]) throw refusal('home_not_found');
      return { ...this.summary(id), document: this.homes[id].document };
    };
    const list = () =>
      Object.entries(this.controls).map(([id, { design, updated_at }]) => {
        const row = {
          id: 'toggle',
          name: 'On / off',
          fn: 'power',
          part: '',
          part_kind: '',
          part_entity: '',
          has_signal: true,
        };
        const [signal, remote_id] = id.split(':');
        const about = { id, how: 'learn', signal, remote_id, name: remote_id, buttons: [row], layout: null };
        return { ...about, design, updated_at };
      });
    const connection = fakeConnection({
      'homemanager/app/homes': () => ({
        homes: Object.keys(this.homes).map(id => this.summary(id)),
        app_version: VERSION,
      }),
      [`${HOME}get`]: m => known(m.home_id),
      [`${HOME}save`]: m => this.write(connection, () => this.save(m)),
      [HEAR]: null,
      'homemanager/image/get': ({ sha256 }) => ({ format: 'png', content: 'AAAA', sha256 }),
      'homemanager/remotes/controls': () => ({ controls: list() }),
      [HEAR_CONTROLS]: null,
      [HEAR_ALERTS]: ({ home_id }) => ({ home_id, deleted: false, alerts: [] }),
      [HEAR_STATES]: ({ home_id }) => ({ home_id, deleted: false, symbols: {} }),
      'homemanager/rf/devices': { devices: [], default_receiver: null, package: '', builder_url: null },
      'homemanager/remotes/ir/devices': { receivers: [], emitters: [] },
      'config/area_registry/list': [],
      'config/device_registry/list': [],
      'config/entity_registry/list_for_display': { entity_categories: {}, entities: [] },
      area_registry_updated: null,
      device_registry_updated: null,
      entity_registry_updated: null,
      [`${CONTROL}get`]: ({ control_id }) => {
        if (!this.controls[control_id]) throw refusal('control_not_found');
        return list().find(c => c.id === control_id);
      },
      [`${CONTROL}design/save`]: m => this.write(connection, () => this.saveDesign(m)),
    });
    this.connections.push(connection);
    return connection;
  }
}

/** Drafts as `host/drafts.ts` keeps them, in memory: they outlive a visit. */
const memory = () => {
  const kept = new Map();
  return {
    kept,
    read: async id => copy(kept.get(id) ?? null) ?? undefined,
    write: async draft => void kept.set(draft.homeId, copy(draft)),
    remove: async id => void kept.delete(id),
  };
};

const opened = [];
afterEach(() => opened.splice(0).forEach(d => d.leave()));

/** A device: everything a screen will use, joined. */
async function device(server, { drafts, prepare = () => {}, orders } = {}) {
  const connection = server.connect();
  prepare(connection);
  const adapter = createAdapter(connection, { states: { 'light.desk': { state: 'off', attributes: {} } } });
  await adapter.ready;
  await pass(TELL_MS);
  const joined = joinHome({ connection, adapter, appVersion: VERSION, drafts, orders });
  const { model, history } = joined;
  const it = {
    ...joined,
    connection,
    adapter,
    get session() {
      return joined.session();
    },
    problem: () => joined.session().state().problem?.kind ?? null,
    name: id => model.symbol(id)?.name,
    /** An edit on the plan, a step of its own. */
    rename: (id, name) => {
      mock.timers.tick(300);
      history.enter('plan');
      model.updateSymbol(id, { name });
    },
    add: (id, p) => {
      mock.timers.tick(300);
      model.setDesign(id, d => ({ controls: [...d.controls, piece(p)] }));
    },
    pieces: id => model.design(id).controls.map(c => c.id),
    saves: () => connection.count(`${HOME}save`),
    leave: () => (joined.close(), adapter.close()),
  };
  opened.push(it);
  return it;
}
const pieces = (server, id) => server.controls[id].design.controls.map(c => c.id);
const nameAt = (server, id) => server.home.document.symbols.find(s => s.id === id).name;

test('open, edit, save: what is on show is the server’s, and its own save’s event is not taken for another’s', async () => {
  const server = new Server();
  const a = await device(server);
  assert.deepEqual(a.model.home(), server.home.document);
  assert.equal(a.session.dirty(), false);
  assert.equal(a.model.ha().controls[LAMP].updatedAt, server.controls[LAMP].updated_at);

  a.rename('desk-light', 'Desk');
  assert.equal(a.session.dirty(), true);
  assert.equal(server.home.revision, 1, 'nothing is saved by itself');
  assert.equal(await a.session.save(), true);
  assert.deepEqual(a.model.home(), server.home.document);
  assert.equal(server.home.revision, 2);
  const reads = a.connection.count(`${HOME}get`);
  a.rename('desk-light', 'Desk lamp');
  await told();
  assert.equal(a.adapter.openHomeSummary().revision, 2, 'the event of the save arrived');
  assert.equal(a.connection.count(`${HOME}get`), reads + 1, 'only the adapter read it');
  assert.deepEqual(a.session.state(), { saving: false, problem: null, behind: false });
  assert.equal(a.name('desk-light'), 'Desk lamp', 'what was edited meanwhile is here');
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.revision, 3);
});

test('another device’s save shows here when nothing is pending, and clears what can no longer be undone', async () => {
  const server = new Server();
  const [a, b] = [await device(server), await device(server)];
  a.rename('desk-light', 'Desk');
  a.add(LAMP, 'mine');
  await a.session.save();
  await told();
  assert.equal(a.history.can('plan').undo, true);
  assert.equal(b.name('desk-light'), 'Desk', 'b shows it');
  b.rename('lounge-ac', 'Cool corner');
  assert.equal(await b.session.save(), true, 'over the revision it was told of');
  await told();
  assert.equal(a.name('lounge-ac'), 'Cool corner');
  assert.equal(a.session.dirty(), false);
  assert.deepEqual(a.history.can('plan'), { undo: false, redo: false });
  assert.equal(a.history.can(`control:${LAMP}`).undo, true);
  assert.deepEqual(a.pieces(LAMP), ['a', 'b', 'mine'], 'the design being edited is not touched');
});

test('two devices change the home at once: the second is asked, sends nothing meanwhile, and either answer works', async () => {
  for (const answer of ['takeTheirs', 'keepMine']) {
    const server = new Server();
    const [a, b] = [await device(server), await device(server)];
    a.rename('desk-light', 'From A');
    b.rename('lounge-ac', 'From B');
    assert.equal(await a.session.save(), true);
    await told();
    assert.equal(b.session.state().behind, true);
    assert.equal(b.name('lounge-ac'), 'From B', 'the edit is still here');
    assert.equal(b.name('desk-light'), DEMO.symbols.find(s => s.id === 'desk-light').name);
    assert.equal(await b.session.save(), false);
    assert.equal(b.problem(), 'conflict');
    const [mine, others] = [b.session.state().problem.mine, b.session.state().problem.others];
    assert.deepEqual([mine.map(c => c.id), others.map(c => c.id)], [['lounge-ac'], ['desk-light']]);
    const sent = b.saves();
    assert.equal(await b.session.save(), false);
    await told();
    assert.equal(b.saves(), sent, 'nothing more is sent until the owner chooses');
    assert.equal(b.history.can('plan').undo, true);

    await b.session[answer]();
    await told();
    const kept = answer === 'keepMine';
    assert.equal(server.home.revision, kept ? 3 : 2);
    assert.equal(nameAt(server, 'lounge-ac') === 'From B', kept);
    assert.equal(b.history.can('plan').undo, kept, 'taking theirs clears the undo, keeping mine does not');
    for (const d of [a, b]) {
      assert.deepEqual(d.model.home(), server.home.document);
      assert.deepEqual([d.session.dirty(), d.problem()], [false, null]);
    }
  }
});

test('what Home Assistant tells reaches the model without touching the edits, and only who shows it hears', async () => {
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  const heard = [];
  a.model.subscribe('entity:light.desk', () => heard.push('desk'));
  a.model.subscribe('home', () => heard.push('home'));
  a.model.subscribe('symbol:lounge-ac', () => heard.push('lounge-ac'));
  a.adapter.setStates({ 'light.desk': { state: 'on', attributes: {} } });
  assert.equal(a.model.ha().states['light.desk'].state, 'on');
  // each part by itself: none waits for another to change
  const plug = {
    id: 'd-plug',
    name: 'Plug',
    name_by_user: null,
    area_id: null,
    via_device_id: null,
    config_entries: [],
  };
  const node = { id: 'node', name: 'Node', device_id: 'd-node', model: 'Test', online: true, has_package: true };
  const parts = [
    ['areas', 'config/area_registry/list', 'area_registry_updated', [{ area_id: 'den', name: 'Den' }]],
    [
      'registry',
      'config/entity_registry/list_for_display',
      'entity_registry_updated',
      { entity_categories: {}, entities: [{ ei: 'light.desk', pl: 'demo', lb: [], ai: 'den' }] },
    ],
    ['equipment', 'homemanager/rf/devices', 'device_registry_updated', { devices: [node] }],
    ['controls', 'homemanager/remotes/controls', HEAR_CONTROLS, { controls: [] }],
  ];
  a.connection.answers['config/device_registry/list'] = [plug];
  for (const [part, command, event, answer] of parts) {
    const before = a.model.ha()[part];
    a.connection.answers[command] = answer;
    a.connection.emit(event);
    await told();
    assert.notDeepEqual(a.model.ha()[part], before, part);
    assert.equal(a.model.ha()[part], a.adapter.world().ha[part], part);
  }
  assert.deepEqual([...new Set(heard)], ['desk']);
  assert.equal(a.name('desk-light'), 'Mine');
  assert.equal(a.history.can('plan').undo, true);

  // another device's home names a new picture: it comes with it
  const sha256 = 'ab'.repeat(32);
  const document = copy(server.home.document);
  document.plan.backgrounds[0].light = { ...document.plan.backgrounds[0].light, sha256 };
  a.session.discard();
  server.save({ home_id: DEMO.id, expected_revision: 1, document, app_version: VERSION });
  await told();
  await told();
  assert.ok(a.model.images()[sha256]);
  assert.equal(a.model.home().plan.backgrounds[0].light.sha256, sha256);
});

test('the alerts and what is assumed of a device that only sends reach the model without touching the edits', async () => {
  const server = new Server();
  const a = await device(server);
  const since = '2026-01-01T10:00:00+00:00';
  assert.deepEqual(a.model.alerts(), []);
  a.rename('desk-light', 'Mine');
  const heard = [];
  for (const key of ['alerts', 'assumed', 'symbol:desk-light']) a.model.subscribe(key, () => heard.push(key));
  const alert = { id: 'rule:x', kind: 'rule', name: 'X', severity: 'crit', symbol: '', since, silenced_until: null };
  server.tell(HEAR_ALERTS, { home_id: DEMO.id, deleted: false, alerts: [alert] });
  const symbols = { 'desk-light': { state: 'on', reading_type: 'sendOnly', since } };
  server.tell(HEAR_STATES, { home_id: DEMO.id, deleted: false, symbols });
  await told();
  assert.deepEqual(heard.sort(), ['alerts', 'assumed', 'symbol:desk-light']);
  assert.equal(a.model.alerts()[0].name, 'X');
  assert.deepEqual(a.model.liveValues('desk-light').assumed, { on: true, at: since });
  assert.deepEqual([a.name('desk-light'), a.session.dirty(), a.saves()], ['Mine', true, 0]);
});

test('silencing an alert is the server’s to do: it answers until when, or why not, and nothing else changes', async () => {
  const SILENCE = 'homemanager/alerts/silence';
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  const sent = () => a.connection.messages.filter(m => m.type === SILENCE);
  const until = '2026-01-01T11:00:00+00:00';
  a.connection.answers[SILENCE] = { silenced_until: until };
  assert.deepEqual(await a.silence('rule:x'), { until });
  assert.deepEqual(sent(), [{ type: SILENCE, home_id: DEMO.id, alert_id: 'rule:x' }]);
  assert.deepEqual(a.model.alerts(), [], 'only the server’s list says which are silenced');

  for (const bad of [null, {}, { silenced_until: null }, { silenced_until: 'later' }]) {
    a.connection.answers[SILENCE] = bad;
    assert.deepEqual(await a.silence('rule:x'), { code: 'invalid_answer' });
  }
  for (const code of ['unknown_alert', 'not_loaded']) {
    a.connection.answers[SILENCE] = () => {
      throw refusal(code);
    };
    assert.deepEqual(await a.silence('rule:x'), { code });
  }
  a.connection.answers[SILENCE] = () => a.connection.drop();
  assert.deepEqual(await a.silence('rule:x'), { code: 'connection_lost' });
  const asked = sent().length;
  a.connection.restore();
  await told();
  assert.equal(sent().length, asked, 'nothing is sent again by itself');
  assert.deepEqual([a.name('desk-light'), a.session.dirty(), a.saves()], ['Mine', true, 0]);
});

test('a save cut off by a lost connection: the edits stay, nothing is sent again by itself, and saving again works', async () => {
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  server.next = ['cut'];
  assert.equal(await a.session.save(), false);
  assert.equal(a.problem(), 'offline');
  a.rename('lounge-ac', 'Also mine');
  assert.equal(await a.session.save(), false, 'there is no connection');
  const sent = a.saves();
  a.connection.restore();
  await told();
  assert.equal(a.saves(), sent);
  assert.equal(server.home.revision, 1);
  assert.deepEqual([a.name('desk-light'), a.name('lounge-ac')], ['Mine', 'Also mine']);
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.revision, 2);
  assert.deepEqual(server.home.document, a.model.home());
});

test('a save whose answer was lost was stored: coming back finds out, and it is not another device’s', async () => {
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  server.next = ['lost'];
  assert.equal(await a.session.save(), false);
  assert.equal(server.home.revision, 2, 'it was stored');
  assert.equal(a.session.dirty(), true, 'which is not known here yet');
  a.connection.restore();
  await told();
  assert.deepEqual([a.session.dirty(), a.problem(), a.session.state().behind], [false, null, false]);
  assert.equal(a.history.can('plan').undo, true, 'it is still this device’s own work');
  a.rename('desk-light', 'Mine again');
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.revision, 3);
});

test('what happened while the connection was lost is known when it is back', async () => {
  const server = new Server();
  const [a, b, c] = [await device(server), await device(server), await device(server)];
  b.rename('lounge-ac', 'From B');
  a.connection.drop();
  b.connection.drop();
  c.rename('desk-light', 'From C');
  await c.session.save();
  await told();
  assert.notEqual(a.name('desk-light'), 'From C');
  a.connection.restore();
  b.connection.restore();
  await told();
  assert.equal(a.name('desk-light'), 'From C', 'with nothing pending it shows');
  assert.equal(b.session.state().behind, true, 'with something pending it waits');
  assert.equal(b.name('lounge-ac'), 'From B');
  assert.equal(await b.session.save(), false);
  assert.equal(b.problem(), 'conflict');
  assert.equal(server.home.revision, 2);
});

test('the home is deleted by another device: it is said, and it only comes back if the owner says so', async () => {
  const server = new Server();
  const [a, b] = [await device(server), await device(server)];
  a.rename('desk-light', 'Mine');
  server.remove();
  await told();
  for (const d of [a, b]) assert.equal(d.problem(), 'deleted');
  assert.deepEqual(
    a.session.state().problem.mine.map(c => c.id),
    ['desk-light'],
  );
  assert.deepEqual(b.session.state().problem.mine, []);
  assert.equal(a.name('desk-light'), 'Mine', 'what was edited is still on show');
  assert.equal(await a.session.save(), false);
  // any other trouble says nothing new of the home
  a.connection.answers['config/area_registry/list'] = () => {
    throw refusal('unauthorized');
  };
  a.connection.emit('area_registry_updated');
  await told();
  assert.equal(a.saves(), 0);
  assert.deepEqual(server.homes, {});

  // the adapter has not read the new one yet when something else goes wrong: it is not deleted again
  const release = a.connection.hold(`${HOME}get`);
  assert.equal(await a.session.keepMine(), true);
  assert.equal(nameAt(server, 'desk-light'), 'Mine');
  a.connection.answers['config/entity_registry/list_for_display'] = null;
  a.connection.emit('entity_registry_updated');
  await told();
  assert.equal(a.adapter.problems().filter(p => p.doing === 'read').length, 3);
  assert.equal(a.problem(), null);
  release();
  await told();
  assert.deepEqual([a.problem(), a.session.dirty(), server.home.revision], [null, false, 1]);
});

test('a home deleted while the connection was lost is known when it is back', async () => {
  const server = new Server();
  const a = await device(server);
  a.connection.drop();
  server.remove();
  await told();
  assert.equal(a.problem(), null);
  a.connection.restore();
  await told();
  assert.equal(a.problem(), 'deleted');
  assert.equal(a.saves(), 0);
});

test('looking for another home that is not there says nothing of the one that is open', async () => {
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  await a.adapter.openHome('no-such-home');
  await told();
  assert.equal(a.adapter.problems()[0].code, 'home_not_found');
  assert.equal(a.problem(), null);
  assert.equal(a.name('desk-light'), 'Mine');
  assert.equal(await a.session.save(), true);
});

test('a home that opens late, with HomeManager still loading, shows and can be saved', async () => {
  const server = new Server();
  let loading = true;
  const prepare = connection => {
    for (const type of ['homemanager/app/homes', `${HOME}get`]) {
      const answer = connection.answers[type];
      connection.answers[type] = m => {
        if (loading) throw refusal('not_loaded');
        return answer(m);
      };
    }
  };
  const a = await device(server, { prepare });
  assert.equal(a.session, null);
  assert.deepEqual(a.model.home().symbols, []);
  loading = false;
  await pass(RETRY_MS[0]);
  await told();
  assert.deepEqual(a.model.home(), server.home.document);
  assert.equal(a.session.dirty(), false);
  assert.deepEqual(a.history.can('plan'), { undo: false, redo: false });
  a.rename('desk-light', 'Desk');
  assert.equal(await a.session.save(), true);
  assert.equal(server.home.revision, 2);
});

test('leaving with something unsaved keeps it for the next visit, and what is left stops listening', async () => {
  const server = new Server();
  const drafts = memory();
  const a = await device(server, { drafts });
  await settle();
  a.rename('desk-light', 'Not saved');
  a.leave();
  await settle();
  const home = a.model.home();
  const b = await device(server);
  b.rename('lounge-ac', 'From B');
  await b.session.save();
  await told();
  a.connection.drop();
  a.connection.restore();
  await told();
  assert.equal(a.model.home(), home, 'the closed one hears nothing');

  const again = await device(server, { drafts });
  assert.equal(again.name('lounge-ac'), 'From B');
  const draft = await again.session.recoverable();
  assert.deepEqual(
    draft.changes.map(c => c.id),
    ['desk-light'],
  );
  again.session.recover();
  assert.equal(again.name('desk-light'), 'Not saved');
  assert.equal(await again.session.save(), false, 'the home changed since: it asks');
  assert.equal(again.problem(), 'conflict');
});

test('closing stops every piece, with the adapter still running', async () => {
  const server = new Server();
  let listening = 0;
  const prepare = connection => {
    for (const [name, by] of [
      ['addEventListener', 1],
      ['removeEventListener', -1],
    ]) {
      const real = connection[name];
      connection[name] = (...given) => ((listening += by), real(...given));
    }
  };
  const a = await device(server, { prepare });
  a.rename('desk-light', 'Mine');
  a.add(LAMP, 'x');
  assert.deepEqual(a.designs.unsaved(), [LAMP]);
  const before = listening;
  a.close();
  a.adapter.setStates({});
  assert.ok(a.model.ha().states['light.desk'], 'the model hears no more');
  // when it is back, and when it is lost
  assert.equal(listening, before - 2, 'nor does anything the connection');
  assert.equal(a.history.can('plan').undo, false);
  assert.deepEqual(a.designs.unsaved(), []);
  assert.equal(await a.session.save(), false);
});

test('what is asked of a device goes once, with its own yes, and never again with the connection', async () => {
  const server = new Server();
  assert.equal((await device(server)).orders, null, 'saving a home moves nothing');
  const calls = [];
  let lose;
  let listening = 0;
  const prepare = connection => {
    const real = connection.sendMessagePromise;
    connection.sendMessagePromise = m => {
      if (m.type !== 'call_service') return real(m);
      calls.push(m);
      return calls.length > 1 ? Promise.resolve({}) : new Promise((_, no) => (lose = no));
    };
    for (const [name, by] of [
      ['addEventListener', 1],
      ['removeEventListener', -1],
    ]) {
      const listen = connection[name];
      connection[name] = (type, ...given) => ((listening += type === 'disconnected' ? by : 0), listen(type, ...given));
    }
  };
  const a = await device(server, { prepare, orders: true });
  const boiler = async state => {
    a.adapter.setStates({ 'switch.boiler': { state, attributes: {} } });
    await pass(TELL_MS);
  };
  await boiler('off');
  const on = () => a.orders.send('boiler', { fn: 'power', to: true });
  const now = () => a.orders.of('boiler')?.phase;
  assert.equal(on(), null);
  a.connection.drop();
  lose(3);
  await settle();
  assert.deepEqual([now(), a.orders.of('boiler').code], ['failed', 'connection_lost']);
  assert.equal(on(), 'offline');
  a.connection.restore();
  await told();
  await pass(60_000);
  assert.equal(calls.length, 1, 'neither the lost one nor the refused one goes when it is back');
  assert.equal(on(), null);
  await settle();
  assert.equal(now(), 'received');
  await boiler('on');
  assert.deepEqual([now(), calls.length], ['confirmed', 2]);
  const before = listening;
  a.close();
  assert.equal(listening, before - 1, 'closed, it does not follow the connection');
});

test('a control is saved by itself, with its own conflict, and the home and its twin know nothing of it', async () => {
  const server = new Server();
  const [a, b] = [await device(server), await device(server)];
  assert.deepEqual(a.pieces(LAMP), ['a', 'b'], 'the list of controls brings it');
  const { updated_at } = server.controls[LAMP];
  a.add(LAMP, 'x');
  assert.equal(await a.designs.of(LAMP).save(), true);
  const { id: _id, ...sent } = a.connection.messages.findLast(m => m.type === `${CONTROL}design/save`);
  assert.deepEqual(sent, {
    type: 'homemanager/remotes/control/design/save',
    control_id: LAMP,
    design: design('a', 'b', 'x'),
    expected_updated_at: updated_at,
    app_version: VERSION,
  });
  assert.deepEqual(pieces(server, LAMP), ['a', 'b', 'x']);
  assert.deepEqual(pieces(server, TWIN), ['a', 'b']);
  await told();
  assert.deepEqual(a.designs.unsaved(), []);
  assert.deepEqual([a.session.dirty(), b.session.dirty(), a.saves()], [false, false, 0]);

  a.add(LAMP, 'y');
  b.add(LAMP, 'z');
  assert.equal(await a.designs.of(LAMP).save(), true, 'over the `updated_at` the last save gave');
  assert.deepEqual(pieces(server, LAMP), ['a', 'b', 'x', 'y']);
  assert.equal(b.designs.of(LAMP).state().behind, false);
  await told();
  assert.equal(b.designs.of(LAMP).state().behind, true, 'the list of controls says it changed');
  assert.equal(await b.designs.of(LAMP).save(), false);
  assert.equal(b.designs.of(LAMP).state().problem.kind, 'conflict');
  b.designs.of(LAMP).takeTheirs();
  await settle();
  assert.deepEqual(b.pieces(LAMP), ['a', 'b', 'x', 'y']);
  assert.equal(b.history.can(`control:${LAMP}`).undo, false);

  a.history.undo(`control:${LAMP}`);
  assert.deepEqual(
    [a.pieces(LAMP), a.designs.unsaved()],
    [['a', 'b', 'x'], [LAMP]],
    'undone after saving, it is to be saved',
  );
});

test('a design’s save with its answer lost is known when the connection is back', async () => {
  const server = new Server();
  const a = await device(server);
  a.add(LAMP, 'x');
  server.next = ['lost'];
  assert.equal(await a.designs.of(LAMP).save(), false);
  assert.deepEqual(a.designs.unsaved(), [LAMP]);
  const sent = a.connection.count(`${CONTROL}design/save`);
  a.connection.restore();
  await told();
  assert.deepEqual(pieces(server, LAMP), ['a', 'b', 'x']);
  assert.deepEqual([a.designs.unsaved(), a.designs.of(LAMP).state().problem], [[], null]);
  assert.equal(a.connection.count(`${CONTROL}design/save`), sent);
});

test('in all of it a press is a dry run, and nothing is sent but what reads, follows and saves', async () => {
  const server = new Server();
  const a = await device(server);
  a.rename('desk-light', 'Mine');
  await a.session.save();
  assert.deepEqual(await a.adapter.press(LAMP, 'toggle'), { result: 'dry-run' });
  a.connection.drop();
  a.connection.restore();
  await told();
  const writes = new Set(
    a.connection.messages
      .map(m => m.type)
      .filter(t => !/\/(homes|get|subscribe|controls|devices|list|list_for_display)$/.test(t)),
  );
  assert.deepEqual([...writes].sort(), [`${HOME}save`, 'subscribe_events']);
});
