/**
 * The pieces of a home together (docs/hm-ui-model.md «The pieces together»): the model over what the adapter reads,
 * the saving of the home and of its controls' designs, and what can be undone. It says who tells whom; the rules are
 * each piece's own. Pure TypeScript, no DOM.
 */
import { errorOf, WORLD_KEYS, type HaConnection, type HmAdapter } from '../adapter/index.js';
import {
  createAutomationEdits,
  homeAssistantAutomations,
  type AutomationEdits,
  type CallApi,
} from '../model/automation-edits.js';
import { createAutomations, type Automations } from '../model/automations.js';
import { createDesigns, serverDesigns, type DesignDrafts, type Designs } from '../model/design-session.js';
import { createHistory, type History } from '../model/history.js';
import { createModel, type HmModel, type ModelOptions } from '../model/model.js';
import { createOrders, type Orders } from '../model/orders.js';
import { createRecords, type Records } from '../model/records.js';
import type { SavingOptions } from '../model/saving.js';
import { createSession, type DraftStore, type HomeSession, type Send } from '../model/session.js';
import { createTimers, type TimerRunner } from '../model/timers.js';

export interface JoinOptions extends SavingOptions {
  /** The adapter's own connection. The adapter only reads through it; the saves go through it too. */
  connection: HaConnection & { sendMessagePromise: Send };
  /** Wait for its `ready` first. It is closed by who made it. */
  adapter: HmAdapter;
  /** The release the panel was built with (`VERSION`). */
  appVersion: string;
  /** The product tables, as `createModel` takes them. */
  model?: ModelOptions;
  drafts?: DraftStore;
  designDrafts?: DesignDrafts;
  /** Whether what a person asks of a device is sent. It is its own yes: saving a home moves nothing. */
  orders?: boolean;
  /** Home Assistant's REST API (`hass.callApi`), where its automations are kept. */
  api?: CallApi;
}

export interface Joined {
  model: HmModel;
  history: History;
  /** The saving of the home; null until the adapter has read one. */
  session(): HomeSession | null;
  designs: Designs;
  /**
   * Silences one of the home's active alerts for an hour: until when, by the server's own answer, or the code of what
   * went wrong (`invalid_answer` and `connection_lost`: it may have done it). Nothing changes here: the server's list of
   * alerts says that it is silenced, and when that ends. It never rejects.
   */
  silence(alertId: string): Promise<{ until: string } | { code: string }>;
  /** What is asked of the devices and what became of it; null unless `JoinOptions.orders` says so. */
  orders: Orders | null;
  /** The server's timers. It starts and cancels them only with `JoinOptions.orders`: without it, they are only read. */
  timers: TimerRunner;
  /** Home Assistant's automations, as `timers`: without `JoinOptions.orders` they are only read. */
  automations: Automations;
  /**
   * Creating, changing and deleting them; null without `JoinOptions.orders`, since a new one runs as soon as it is saved,
   * or without `JoinOptions.api`.
   */
  automationEdits: AutomationEdits | null;
  /** What Home Assistant recorded, for the charts. It only reads, and only what a chart asks for. */
  records: Records;
  /** Whether Home Assistant is on the line: without it, what it last said may no longer be so. */
  online(): boolean;
  /** Writes the drafts now: the page may be put away. */
  flush(): Promise<void>;
  /** Keeps the drafts before it returns: the page is being closed. */
  leave(): void;
  /** Stops everything but the adapter; what was not saved stays as a draft. */
  close(): void;
}

/** One home: to open another, close this one first. */
export function joinHome(options: JoinOptions): Joined {
  const { connection, adapter, appVersion, drafts, designDrafts, now, later } = options;
  const send: Send = message => connection.sendMessagePromise(message);
  const model = createModel(adapter.world(), options.model);
  const history = createHistory({ model, now });
  const store = serverDesigns(send, appVersion);
  const designs = createDesigns({ model, store, drafts: designDrafts, now, later });
  let online = true;
  const orders = options.orders ? createOrders({ model, send, online: () => online, later }) : null;
  const timers = createTimers({ model, send: options.orders ? send : null, online: () => online, later });
  const automations = createAutomations({
    model,
    read: send,
    send: options.orders ? send : null,
    online: () => online,
    later,
  });
  const automationEdits =
    options.orders && options.api
      ? createAutomationEdits({ model, store: homeAssistantAutomations(options.api, () => online), now, later })
      : null;
  const records = createRecords({ model, send, now, later });
  let session: HomeSession | null = null;
  /** What the adapter last said of the home: its revision, or null when it was deleted. */
  let heard: number | null = null;

  const open = () => {
    const stored = adapter.openHomeSummary();
    const document = adapter.world().home;
    if (!stored || !document) return;
    heard = stored.revision;
    session = createSession({
      model,
      homeId: stored.home_id,
      stored: { document, revision: stored.revision },
      send,
      appVersion,
      drafts,
      now,
      later,
    });
  };
  open();

  /** The home as the adapter has it. The session reads it again itself, so a late answer never shows an old one. */
  const hearHome = () => {
    if (!session) {
      // it could not be read when the interface opened (HomeManager was still loading)
      open();
      const document = adapter.world().home;
      if (session && document) model.replaceHome(document);
      return;
    }
    const { homeId } = session;
    if (adapter.homeId() !== homeId) return;
    const gone = adapter.problems().some(p => p.part === 'home' && p.code === 'home_not_found');
    const revision = gone ? null : (adapter.openHomeSummary()?.revision ?? null);
    // any other problem comes through here too
    if (revision === heard) return;
    heard = revision;
    void session.told({ revision, deleted: revision === null });
  };
  /** Saves that were cut off may have been stored. Nothing is sent again by itself. */
  const onReady = () => {
    online = true;
    records.back();
    void session?.check();
    void designs.check();
    automationEdits?.back();
  };

  const onLost = () => {
    online = false;
    records.lost();
  };

  const {
    home,
    problems,
    states,
    controls,
    registry,
    areas,
    equipment,
    images,
    alerts,
    assumed,
    timers: timersKey,
  } = WORLD_KEYS;
  const takeWorld = () => {
    model.replaceWorld(adapter.world());
    orders?.check();
    timers.check();
    automations.check();
    automationEdits?.check();
    records.check();
  };
  const offs = [
    ...[states, controls, registry, areas, equipment, images, alerts, assumed, timersKey].map(key =>
      adapter.subscribe(key, takeWorld),
    ),
    adapter.subscribe(home, hearHome),
    adapter.subscribe(problems, hearHome),
  ];
  connection.addEventListener('ready', onReady);
  connection.addEventListener('disconnected', onLost);
  hearHome();

  return {
    model,
    history,
    session: () => session,
    designs,
    orders,
    timers,
    automations,
    automationEdits,
    records,
    online: () => online,
    silence: async alert_id => {
      try {
        const message = { type: 'homemanager/alerts/silence', home_id: adapter.homeId(), alert_id };
        const until = ((await send(message)) as { silenced_until?: unknown } | null)?.silenced_until;
        return typeof until === 'string' && !Number.isNaN(Date.parse(until)) ? { until } : { code: 'invalid_answer' };
      } catch (error) {
        return { code: errorOf(error).code };
      }
    },
    flush: async () => {
      await Promise.all([session?.flush(), designs.flush()]);
    },
    leave: () => {
      session?.leave();
      designs.leave();
    },
    close: () => {
      offs.forEach(off => off());
      connection.removeEventListener('ready', onReady);
      connection.removeEventListener('disconnected', onLost);
      records.close();
      orders?.close();
      timers.close();
      automations.close();
      automationEdits?.close();
      history.close();
      designs.close();
      session?.close();
    },
  };
}
