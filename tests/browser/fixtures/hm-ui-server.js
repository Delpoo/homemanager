// A stand-in for HomeManager's server in the page: the homes of docs/app-home.md («Saving», «Errors») for every panel
// opened over it, each through the adapter's fake connection. Nothing real is reached.
import { createAdapter, fakeConnection, refusal } from '/.work/hm-ui/adapter/test-entry.js';
import { joinHome } from '/.work/hm-ui/model/test-entry.js';
import { designRefusal } from './control-design.js';
import { normalizeHome, validateHome, withDefaults } from '/.work/hm-ui/model/schema.js';

const HOME = 'homemanager/app/home/';
const CONTROL = 'homemanager/remotes/control/';
const ALERTS = 'homemanager/alerts/subscribe';
const STATES = 'homemanager/state/subscribe';
const TIMERS = 'homemanager/timers/subscribe';
const MINUTE = 60000;
const HOUR = 3600000;
const copy = v => JSON.parse(JSON.stringify(v));
/** The document as the server stores it. */
const stored = document => normalizeHome(withDefaults(copy(document)));

const rowOf = b => ({
  id: b.id,
  name: b.label ?? '',
  fn: b.fn,
  part: b.part,
  part_kind: b.partKind,
  part_entity: b.partEntity,
  has_signal: b.hasSignal,
});
const controlsOf = (ha, designs) =>
  Object.entries(ha.controls ?? {}).map(([id, c]) => ({
    id,
    how: 'learn',
    signal: id.split(':')[0],
    remote_id: id.split(':')[1],
    name: c.name ?? '',
    buttons: c.buttons.map(rowOf),
    layout: (c.pieces ?? []).map(piece => ({ id: piece, type: 'button' })),
    ...designs[id],
  }));

export class StandInServer {
  constructor(world, version) {
    this.version = version;
    this.ha = world.ha;
    this.images = world.images;
    this.homes = { [world.home.id]: { document: stored(world.home), revision: 1 } };
    this.homeId = world.home.id;
    this.clock = 0;
    /** What `alerts/subscribe` and `state/subscribe` give (alerts.py, state_source.py): null, the command is refused. */
    this.alerts = [];
    /** The timers that run (timers.py), and what the next starts and cancels do, as `fates`. */
    this.timers = [];
    this.timerFates = [];
    /** How long an action that is due takes to answer, and the code it fails with. */
    this.dueTakes = 0;
    this.dueFails = '';
    /** How long an automation's run takes and how it ends, and the traces kept of each; false: not for this user. */
    this.runTakes = 0;
    this.runEnds = 'finished';
    this.traces = {};
    this.configs = {};
    this.admin = true;
    /** `automations.yaml`, by id, and what the next writes of it do: a status, 'lost' or 'cut' as `fates`. */
    this.automations = {};
    this.fileFates = [];
    /** How long Home Assistant takes to show what changed in it, and every call to it that writes. */
    this.showTakes = 0;
    this.written = [];
    /** Until when each alert is silenced, by its id. */
    this.silenced = {};
    this.states = Object.fromEntries(
      world.home.symbols.map(s => [s.id, { state: null, reading_type: s.stateSource.readingType, since: null }]),
    );
    this.designs = {};
    for (const id of Object.keys(this.ha.controls ?? {})) this.designs[id] = { design: null, updated_at: this.stamp() };
    this.connections = [];
    this.loaded = true;
    /** Every order that reached the server: `[what it moves, its button or action, its data]`. */
    this.orders = [];
    /** What the next orders do: a code (refused), 'lost' (done, its answer lost), 'cut' (the line falls first). */
    this.fates = [];
    /** Whether the invented devices do what they are told, and after how long; a remote's, only what is in `hears`. */
    this.obeys = true;
    this.delay = 0;
    /** What a button does to an entity: `{ 'ir:air power': ['climate.air', { state: 'off' }] }`. */
    this.hears = {};
    this.watchers = [];
    /** What the recorder kept: `{ entity: [[when, state, attributes?]] }`, and the hourly means `[[start, mean]]`. */
    this.past = {};
    this.means = {};
    /** Whether Home Assistant has its recorder. */
    this.recorder = true;
    /** Every reading of it that was asked, and what the next ones do, as `fates`. */
    this.reads = [];
    this.readFates = [];
    /** What the next saves do: a code (refused), 'lost' (stored, its answer lost), 'cut' (the line falls first). */
    this.next = [];
  }
  get home() {
    return this.homes[this.homeId];
  }
  summary(id) {
    const { document, revision } = this.homes[id];
    const counts = { spaces: document.spaces.length, symbols: document.symbols.length };
    return { home_id: id, name: document.name, revision, updated_at: '', ...counts, bytes: 1 };
  }
  tell(event) {
    for (const c of this.connections) c.emit(`${HOME}subscribe`, event);
  }
  save({ home_id, expected_revision, document, app_version }) {
    if (app_version !== this.version) throw refusal('version_mismatch', `server:${this.version}`);
    const now = this.homes[home_id]?.revision ?? null;
    if (expected_revision !== now) throw refusal('revision_conflict', `revision:${now ?? 'None'}`);
    const next = stored(document);
    if (next.id !== home_id || validateHome(next).length) throw refusal('invalid_home');
    // a home created again never repeats a revision it had
    this.last = Math.max(this.last ?? 1, now ?? 0) + 1;
    this.homes[home_id] = { document: next, revision: this.last };
    this.tell({ home_id, revision: this.last, deleted: false });
    return this.summary(home_id);
  }
  stamp() {
    return `2026-01-01T10:00:00.${String(++this.clock).padStart(6, '0')}+00:00`;
  }
  /** As docs/remotes.md has it («Diseño de la interfaz nueva»). */
  saveDesign({ control_id, design, expected_updated_at, app_version }) {
    if (app_version !== this.version) throw refusal('version_mismatch', `server:${this.version}`);
    const now = this.designs[control_id]?.updated_at;
    if (!now || expected_updated_at !== now) throw refusal('revision_conflict', `updated_at:${now ?? 'null'}`);
    const buttons = this.ha.controls[control_id].buttons.map(b => b.id);
    const why = design && designRefusal(design, buttons);
    if (why) throw refusal('invalid_design', why);
    this.designs[control_id] = { design: copy(design), updated_at: this.stamp() };
    for (const c of this.connections) c.emit('homemanager/remotes/controls/subscribe', {});
    return { updated_at: this.designs[control_id].updated_at };
  }
  /** Another device's save of a control's design. */
  editDesign(control_id, design) {
    const expected_updated_at = this.designs[control_id].updated_at;
    this.saveDesign({ control_id, design, expected_updated_at, app_version: this.version });
  }
  /** Another device deletes a control. */
  removeControl(control_id) {
    const { [control_id]: _gone, ...controls } = this.ha.controls;
    this.ha = { ...this.ha, controls };
    delete this.designs[control_id];
    for (const c of this.connections) c.emit('homemanager/remotes/controls/subscribe', {});
  }
  /** HomeManager is unloaded with Home Assistant up: it says so where it can, forgets everyone and answers nothing. */
  unload() {
    this.loaded = false;
    for (const c of this.connections) {
      for (const type of [ALERTS, STATES]) c.emit(type, { home_id: this.homeId, closed: true });
      c.emit(TIMERS, { closed: true });
      c.forget('homemanager/');
    }
  }
  load() {
    this.loaded = true;
    // what came due meanwhile: done if it is not too late
    for (const t of [...this.timers])
      if (Date.parse(t.end) <= Date.now())
        if (Date.now() - Date.parse(t.end) <= 15 * MINUTE) this.due(t.id);
        else this.endTimer(t.id, 'late');
  }
  tellTimers(ended) {
    for (const c of this.connections) c.emit(TIMERS, { timers: copy(this.timers), ...(ended && { ended }) });
  }
  endTimer(id, result, code = '') {
    this.timers = this.timers.filter(t => t.id !== id);
    this.tellTimers({ id, result, code });
  }
  /** What a symbol is at, as state_source.py has it: `on`, `off` or null. */
  stateOf(symbol) {
    const { readingType, entity } = symbol.stateSource;
    if (readingType === 'sendOnly') return this.states[symbol.id]?.state ?? null;
    const state = this.ha.states[entity]?.state;
    return !state || ['unavailable', 'unknown'].includes(state) ? null : state === 'off' ? 'off' : 'on';
  }
  /** As timers.py: it is checked, it runs from now by this clock, and everyone hears the list before the answer. */
  startTimer({ type: _type, id: _id, ...asked }) {
    const { minutes, control, button, home, symbol, entity_id } = asked;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw refusal('invalid_timer');
    if (control) {
      const s = this.homes[home]?.document.symbols.find(x => x.id === symbol);
      const known = this.ha.controls[control]?.buttons.find(b => b.id === button);
      if (!s?.controls.includes(control) || !known?.hasSignal) throw refusal('invalid_timer');
    } else if (!this.ha.states[entity_id]) throw refusal('invalid_timer');
    if (this.timers.length >= 32) throw refusal('too_many_timers');
    const more = control ? { when: null } : { data: {} };
    const end = new Date(Date.now() + minutes * MINUTE).toISOString();
    const timer = { id: `timer-${++this.clock}`, ...more, ...asked, end };
    this.timers = [...this.timers, timer].sort((a, b) => Date.parse(a.end) - Date.parse(b.end));
    setTimeout(() => this.loaded && this.due(timer.id), minutes * MINUTE);
    this.tellTimers();
    return copy(timer);
  }
  cancelTimer({ timer_id }) {
    if (!this.timers.some(t => t.id === timer_id)) throw refusal('unknown_timer');
    this.endTimer(timer_id, 'cancelled');
    return null;
  }
  due(id) {
    const timer = this.timers.find(t => t.id === id);
    if (!timer) return;
    this.endTimer(id, 'running');
    const finish = () => {
      const [result, code] = this.runTimer(timer);
      this.tellTimers({ id, result, code });
    };
    if (this.dueTakes) setTimeout(finish, this.dueTakes);
    else finish();
  }
  /** What it does at its moment, and what came of it. */
  runTimer({ control, button, when, home, symbol, entity_id, service, data }) {
    try {
      if (this.dueFails) throw refusal(this.dueFails);
      if (!control) {
        const target = { entity_id };
        this.act({ domain: entity_id.split('.')[0], service, service_data: data, target });
        return ['sent', ''];
      }
      const s = this.homes[home]?.document.symbols.find(x => x.id === symbol);
      if (!s) return ['skipped', 'gone'];
      const state = this.stateOf(s);
      if (when && state !== when) return ['skipped', state ? 'other_state' : 'unknown_state'];
      this.press({ control_id: control, button_id: button });
      return ['sent', ''];
    } catch (error) {
      return ['failed', error.code];
    }
  }
  /** The alerts active now, each with what it does not say filled. */
  setAlerts(alerts) {
    const whole = { kind: 'rule', severity: 'warn', symbol: '', rule: '', node: '', silenced_until: null };
    this.alerts = alerts && alerts.map(a => ({ ...whole, name: '', since: '2026-01-01T10:00:00+00:00', ...a }));
    for (const c of this.connections) c.emit(ALERTS, this.alertsNow());
  }
  alertsNow() {
    const alerts = this.alerts.map(a => ({ ...a, silenced_until: this.silenced[a.id] ?? a.silenced_until }));
    return { home_id: this.homeId, deleted: false, alerts: copy(alerts) };
  }
  /** As alerts.py: an hour from now by this clock; everyone hears the new list first, and again when the hour ends. */
  silence({ home_id, alert_id }) {
    if (!this.homes[home_id]) throw refusal('home_not_found');
    if (!this.alerts.some(a => a.id === alert_id)) throw refusal('unknown_alert');
    const tellAll = () => this.connections.forEach(c => c.emit(ALERTS, this.alertsNow()));
    const until = new Date(Date.now() + HOUR).toISOString();
    this.silenced[alert_id] = until;
    setTimeout(() => {
      if (this.silenced[alert_id] !== until) return;
      delete this.silenced[alert_id];
      tellAll();
    }, HOUR);
    tellAll();
    return { silenced_until: until };
  }
  /** What the server assumes of a symbol that only sends once something was sent: one event, with that symbol alone. */
  assume(symbol, state, since = '2026-01-01T10:00:00+00:00') {
    this.states[symbol] = { state, reading_type: 'sendOnly', since };
    const symbols = { [symbol]: { ...this.states[symbol] } };
    for (const c of this.connections) c.emit(STATES, { home_id: this.homeId, deleted: false, symbols });
  }
  /** Home Assistant's states change: every panel is given them. */
  report(entity, { state, attributes }) {
    const was = this.ha.states[entity];
    const next = { state: state ?? was.state, attributes: { ...was.attributes, ...attributes } };
    this.ha = { ...this.ha, states: { ...this.ha.states, [entity]: next } };
    this.past[entity]?.push([Date.now(), next.state, next.attributes]);
    this.watchers.forEach(fn => fn(this.ha.states));
  }
  /** `history/history_during_period`, as Home Assistant answers it: when in seconds, and first how it was at the start. */
  history({ start_time, entity_ids, no_attributes }) {
    const from = Date.parse(start_time);
    this.reads.push(['history', ...entity_ids]);
    const rows = id => {
      const all = this.past[id] ?? [];
      const before = all.filter(([at]) => at <= from).slice(-1);
      return [...before, ...all.filter(([at]) => at > from)].map(([at, s, a = {}]) => ({
        s,
        a: no_attributes ? {} : a,
        lu: Math.max(at, from) / 1000,
      }));
    };
    return Object.fromEntries(entity_ids.map(id => [id, rows(id)]).filter(([, list]) => list.length));
  }
  /** `recorder/statistics_during_period`, by the hour. */
  statistics({ start_time, end_time, statistic_ids }) {
    const [from, to] = [Date.parse(start_time), Date.parse(end_time)];
    this.reads.push(['statistics', ...statistic_ids]);
    const rows = id =>
      (this.means[id] ?? [])
        .filter(([start]) => start >= from && start < to)
        .map(([start, mean]) => ({ start, end: start + HOUR, mean }));
    return Object.fromEntries(statistic_ids.map(id => [id, rows(id)]).filter(([, list]) => list.length));
  }
  /** What a device does when it obeys. */
  obey(entity, change) {
    if (!this.obeys) return;
    if (this.delay) setTimeout(() => this.report(entity, change), this.delay);
    else this.report(entity, change);
  }
  /** As remotes/press: the button's signal goes, and the symbols that only send are assumed so (state_source.py). */
  press({ control_id, button_id }) {
    const control = this.ha.controls[control_id];
    if (!control) throw refusal('control_not_found');
    const button = control.buttons.find(b => b.id === button_id);
    if (!button) throw refusal('button_not_found');
    if (!button.hasSignal) throw refusal('no_signal');
    this.orders.push([control_id, button_id]);
    const done = this.hears[`${control_id} ${button_id}`];
    if (done) this.obey(...done);
    for (const s of this.home.document.symbols) {
      if (s.stateSource.readingType !== 'sendOnly' || !s.controls.includes(control_id)) continue;
      const was = this.states[s.id]?.state;
      const now = { 'power.on': 'on', 'power.off': 'off', power: was === 'on' ? 'off' : 'on' }[button.fn];
      if (now) this.assume(s.id, now, new Date().toISOString());
    }
    return { result: 'sent', via: control_id.split(':')[0], emitter: 'Test bench' };
  }
  /** Home Assistant's actions, for the few the tests ask of the invented devices. */
  act({ domain, service, service_data: data, target: { entity_id } }) {
    const s = this.ha.states[entity_id];
    if (!s) throw refusal('not_found');
    this.orders.push([entity_id, service, ...(Object.keys(data).length ? [data] : [])]);
    const context = { id: `context-${++this.clock}` };
    if (domain === 'automation' && service === 'trigger') return this.runAutomation(entity_id, context);
    if (domain === 'automation' && service === 'turn_off' && data.stop_actions !== false) this.stopRuns(entity_id);
    const change = {
      turn_on: () => ({
        state: domain === 'climate' ? 'cool' : 'on',
        attributes: data.brightness_pct ? { brightness: Math.round(data.brightness_pct * 2.55) } : {},
      }),
      turn_off: () => ({ state: 'off', attributes: domain === 'light' ? { brightness: null } : {} }),
      set_hvac_mode: () => ({ state: data.hvac_mode }),
      set_temperature: () => ({ attributes: { temperature: data.temperature } }),
      set_cover_position: () => ({
        state: data.position ? 'open' : 'closed',
        attributes: { current_position: data.position },
      }),
      open_cover: () => ({ state: 'opening' }),
      set_percentage: () => ({ state: 'on', attributes: { percentage: data.percentage } }),
      start: () => ({ state: 'cleaning' }),
      return_to_base: () => ({ state: 'returning' }),
    }[service]?.();
    if (change) this.obey(entity_id, change);
    return { context };
  }
  /** As Home Assistant's: it is answered when it is over, and only its trace says how that was. */
  runAutomation(entity, context) {
    const { attributes } = this.ha.states[entity];
    const list = (this.traces[attributes.id] ??= []);
    const trace = {
      run_id: `run-${++this.clock}`,
      state: 'running',
      script_execution: null,
      timestamp: { start: new Date(Date.now()).toISOString(), finish: null },
      domain: 'automation',
      item_id: attributes.id,
      context: { id: `context-${++this.clock}`, parent_id: context.id, user_id: null },
    };
    list.push(trace);
    list.splice(0, list.length - 5);
    return new Promise(resolve => {
      const end = how => {
        if (trace.state === 'stopped') return;
        Object.assign(trace, { state: 'stopped', script_execution: how });
        trace.timestamp.finish = new Date(Date.now()).toISOString();
        if (how === 'error') trace.error = 'A step failed';
        const { current } = this.ha.states[entity].attributes;
        if (how !== 'failed_single') this.report(entity, { attributes: { current: current - 1 } });
        resolve({ context });
      };
      if (attributes.current) return end('failed_single');
      trace.end = end;
      this.report(entity, { attributes: { current: 1, last_triggered: trace.timestamp.start } });
      if (this.runTakes) setTimeout(() => end(this.runEnds), this.runTakes);
      else end(this.runEnds);
    });
  }
  stopRuns(entity) {
    const going = (this.traces[this.ha.states[entity].attributes.id] ?? []).filter(t => t.state === 'running');
    going.forEach(t => t.end('cancelled'));
    return going.length;
  }
  /** automations.py: it stops, and is as active as it was. */
  cancelAutomation({ entity_id }) {
    const s = this.ha.states[entity_id];
    if (!s) throw refusal('unknown_automation');
    if (!s.attributes.current) throw refusal('not_running');
    return { stopped: this.stopRuns(entity_id), on: s.state === 'on' };
  }
  traceOf({ item_id, run_id }) {
    if (!this.admin) throw refusal('unauthorized');
    const all = (this.traces[item_id] ?? []).map(({ end: _end, ...t }) => t);
    if (!run_id) return all.map(({ context: _context, ...t }) => t);
    const one = all.find(t => t.run_id === run_id);
    if (!one) throw refusal('not_found');
    return one;
  }
  /** `config/automation/config/<id>`, as Home Assistant's own editor uses it (test_automation_config.py). */
  async rest(connection, method, path, body) {
    const id = decodeURIComponent(path.replace('config/automation/config/', ''));
    const fail = (status_code, message) => ({
      error: `Response error: ${status_code}`,
      status_code,
      body: { message },
    });
    const away = { error: 'Request error', status_code: undefined, body: undefined };
    if (!this.admin) throw fail(401, 'Unauthorized');
    if (method === 'GET') {
      if (!this.automations[id]) throw fail(404, 'Resource not found');
      return copy(this.automations[id]);
    }
    const fate = this.fileFates.shift();
    if (fate === 'cut') connection.drop();
    if (fate === 'cut') throw away;
    if (fate && fate !== 'lost') throw fail(fate, 'Message malformed');
    if (/"(entity_id|action|at|after|before)":":?(00)?"/.test(JSON.stringify(body ?? {})))
      throw fail(400, 'Message malformed');
    this.written.push([method, id]);
    this.keepAutomation(id, method === 'POST' ? copy(body) : null);
    if (fate === 'lost') connection.drop();
    if (fate === 'lost') throw away;
    return { result: 'ok' };
  }
  /** The file changes, here or in Home Assistant's own editor; its state follows. */
  keepAutomation(id, config) {
    if (config) this.automations[id] = { ...config, id };
    else delete this.automations[id];
    const show = () => {
      const [entity] = Object.entries(this.ha.states).find(([, s]) => s.attributes.id === id) ?? [];
      const { [entity]: was, ...rest } = this.ha.states;
      const attributes = { id, last_triggered: null, current: 0, ...was?.attributes, friendly_name: config?.alias };
      const name =
        entity ??
        `automation.${String(config?.alias)
          .toLowerCase()
          .replaceAll(/[^a-z0-9]+/g, '_')}`;
      this.ha = { ...this.ha, states: config ? { ...rest, [name]: { state: was?.state ?? 'on', attributes } } : rest };
      this.watchers.forEach(fn => fn(this.ha.states));
    };
    if (this.showTakes) setTimeout(show, this.showTakes);
    else show();
  }
  /** Another device's save. */
  edit(change) {
    const document = copy(this.home.document);
    change(document);
    const { revision } = this.home;
    this.save({ home_id: this.homeId, expected_revision: revision, document, app_version: this.version });
  }
  remove() {
    delete this.homes[this.homeId];
    this.tell({ home_id: this.homeId, revision: null, deleted: true });
  }
  connect() {
    const write =
      (store, fates = () => this.next) =>
      m => {
        const fate = fates().shift();
        if (fate === 'cut') return connection.drop();
        if (fate && fate !== 'lost') throw refusal(fate);
        const answer = store(m);
        if (fate === 'lost') connection.drop();
        return answer;
      };
    const whileLoaded = answers =>
      Object.fromEntries(
        Object.entries(answers).map(([type, answer]) => [
          type,
          !type.startsWith('homemanager/')
            ? answer
            : m => {
                if (!this.loaded) throw refusal('not_loaded');
                return typeof answer === 'function' ? answer(m) : answer;
              },
        ]),
      );
    const answers = {
      'homemanager/app/homes': () => ({
        homes: Object.keys(this.homes).map(id => this.summary(id)),
        app_version: this.version,
      }),
      [`${HOME}get`]: ({ home_id }) => {
        if (!this.homes[home_id]) throw refusal('home_not_found');
        return { ...this.summary(home_id), document: this.homes[home_id].document };
      },
      [`${HOME}save`]: write(m => this.save(m)),
      [`${CONTROL}design/save`]: write(m => this.saveDesign(m)),
      [`${CONTROL}get`]: ({ control_id }) => {
        const control = controlsOf(this.ha, this.designs).find(c => c.id === control_id);
        if (!control) throw refusal('control_not_found');
        return control;
      },
      [`${HOME}subscribe`]: null,
      [ALERTS]: () => {
        if (!this.alerts) throw refusal('not_loaded');
        return this.alertsNow();
      },
      'homemanager/alerts/silence': write(m => this.silence(m)),
      'homemanager/remotes/press': write(
        m => this.press(m),
        () => this.fates,
      ),
      call_service: write(
        m => this.act(m),
        () => this.fates,
      ),
      'homemanager/automations/cancel': write(
        m => this.cancelAutomation(m),
        () => this.fates,
      ),
      'trace/list': m => this.traceOf(m),
      'trace/get': m => this.traceOf(m),
      'automation/config': ({ entity_id }) => {
        const config = this.configs[entity_id] ?? this.automations[this.ha.states[entity_id]?.attributes.id];
        if (!config) throw refusal('not_found');
        return { config };
      },
      [TIMERS]: () => ({ timers: copy(this.timers) }),
      'homemanager/timers/start': write(
        m => this.startTimer(m),
        () => this.timerFates,
      ),
      'homemanager/timers/cancel': write(
        m => this.cancelTimer(m),
        () => this.timerFates,
      ),
      [STATES]: () => {
        if (!this.states) throw refusal('not_loaded');
        return { home_id: this.homeId, deleted: false, symbols: copy(this.states) };
      },
      'history/history_during_period': write(
        m => {
          if (!this.recorder) throw refusal('unknown_command');
          return this.history(m);
        },
        () => this.readFates,
      ),
      'recorder/statistics_during_period': write(
        m => this.statistics(m),
        () => this.readFates,
      ),
      'homemanager/image/get': ({ sha256 }) => {
        const [, format, content] = /^data:image\/([a-z]+)[^,]*,(.*)$/.exec(this.images[sha256]);
        return { format, content, sha256 };
      },
      'homemanager/remotes/controls': () => ({ controls: controlsOf(this.ha, this.designs) }),
      'homemanager/remotes/controls/subscribe': null,
      'homemanager/rf/devices': { devices: [], default_receiver: null, package: '', builder_url: null },
      'homemanager/remotes/ir/devices': { receivers: [], emitters: [] },
      'config/area_registry/list': () =>
        Object.entries(this.ha.areas ?? {}).map(([area_id, { name }]) => ({ area_id, name })),
      'config/device_registry/list': [],
      'config/entity_registry/list_for_display': { entity_categories: {}, entities: [] },
      area_registry_updated: null,
      device_registry_updated: null,
      entity_registry_updated: null,
    };
    const connection = fakeConnection(whileLoaded(answers));
    this.connections.push(connection);
    return connection;
  }
}

/** A device over the server: what the panel is given to open its home, once everything was read. */
export async function openDevice(server, { drafts, appVersion = server.version } = {}) {
  const connection = server.connect();
  const adapter = createAdapter(connection, { states: server.ha.states });
  await adapter.ready;
  const device = {
    connection,
    adapter,
    saves: () => connection.count(`${HOME}save`),
    join: model => (device.joined = joinHome({ connection, adapter, appVersion, model, drafts })),
  };
  return device;
}
