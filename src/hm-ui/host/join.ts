/**
 * The pieces of a home together (docs/hm-ui-model.md «The pieces together»): the model over what the adapter reads,
 * the saving of the home and of its controls' designs, and what can be undone. It says who tells whom; the rules are
 * each piece's own. Pure TypeScript, no DOM.
 */
import { WORLD_KEYS, type HaConnection, type HmAdapter } from '../adapter/index.js';
import { createDesigns, type DesignDrafts, type Designs, type DesignStore } from '../model/design-session.js';
import { createHistory, type History } from '../model/history.js';
import { createModel, type HmModel, type ModelOptions } from '../model/model.js';
import type { SavingOptions } from '../model/saving.js';
import { createSession, type DraftStore, type HomeSession, type Send } from '../model/session.js';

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
  /** Missing, no design can be saved: the server has no command that holds one yet. */
  designStore?: DesignStore;
  designDrafts?: DesignDrafts;
}

export interface Joined {
  model: HmModel;
  history: History;
  /** The saving of the home; null until the adapter has read one. */
  session(): HomeSession | null;
  designs: Designs | null;
  /** Writes the drafts now: the page may be put away. */
  flush(): Promise<void>;
  /** Keeps the drafts before it returns: the page is being closed. */
  leave(): void;
  /** Stops everything but the adapter; what was not saved stays as a draft. */
  close(): void;
}

/** One home: to open another, close this one first. */
export function joinHome(options: JoinOptions): Joined {
  const { connection, adapter, appVersion, drafts, designStore, designDrafts, now, later } = options;
  const model = createModel(adapter.world(), options.model);
  const history = createHistory({ model, now });
  const designs = designStore ? createDesigns({ model, store: designStore, drafts: designDrafts, now, later }) : null;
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
      send: message => connection.sendMessagePromise(message),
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
    void session?.check();
    void designs?.check();
  };

  const { home, problems, states, controls, registry, areas, equipment, images } = WORLD_KEYS;
  const takeWorld = () => model.replaceWorld(adapter.world());
  const offs = [
    ...[states, controls, registry, areas, equipment, images].map(key => adapter.subscribe(key, takeWorld)),
    adapter.subscribe(home, hearHome),
    adapter.subscribe(problems, hearHome),
  ];
  connection.addEventListener('ready', onReady);
  hearHome();

  return {
    model,
    history,
    session: () => session,
    designs,
    flush: async () => {
      await Promise.all([session?.flush(), designs?.flush()]);
    },
    leave: () => {
      session?.leave();
      designs?.leave();
    },
    close: () => {
      offs.forEach(off => off());
      connection.removeEventListener('ready', onReady);
      history.close();
      designs?.close();
      session?.close();
    },
  };
}
