/**
 * The adapter (docs/hm-ui-adapter.md): builds the interface's `World` from a Home Assistant connection and
 * HomeManager's own commands, and keeps it up to date. Each source is read, followed and reported by itself, so
 * one that fails leaves the others, and what was read before, as they were.
 *
 * Pure TypeScript, no DOM. It reads and follows; it never saves, and it never sends a signal: `press` hands its
 * message to a transport.
 */
import type { Assumed, Equipment, HaState, HomeAlert, Timers, World, WorldControl } from '../model/model.js';
import {
  imagesOf,
  isClosed,
  toAlerts,
  toAreas,
  toAssumed,
  toTimers,
  toControls,
  toDevices,
  toEntities,
  toHome,
  toHomes,
  toImage,
  withDeviceAreas,
  type Device,
  type HomeSummary,
  type HomesAnswer,
  type OpenHome,
  type RegistryEntry,
} from './answers.js';
import { AdapterError, errorOf, type FollowMessage, type HaConnection, type ReadMessage } from './connection.js';
import { microphoneOf, toEquipment, toIr, toRf, type IrTargets, type RfNode } from './equipment.js';
import { dryRun, pressMessage, type PressAnswer, type PressTransport } from './press.js';

/** How long the first of a burst of events waits for the rest before anything is read again. */
export const BURST_MS = 100;
/** How long the first of a burst of answers waits for the rest before the subscribers are told. */
export const TELL_MS = 30;
/** The waits before asking again for what is not there yet (Home Assistant or HomeManager still starting). */
export const RETRY_MS: readonly number[] = [2000, 5000, 15000, 30000];
const NOT_YET = new Set(['not_loaded', 'unknown_command', 'timeout']);

/**
 * What is read, each by itself: a problem names one of these. `rf` and `ir` are the two halves of the equipment;
 * `alerts`, `assumed` and `timers` have no command to read them: their events carry them.
 */
export type Part =
  | 'homes'
  | 'home'
  | 'images'
  | 'controls'
  | 'areas'
  | 'devices'
  | 'entities'
  | 'rf'
  | 'ir'
  | 'alerts'
  | 'assumed'
  | 'timers';
export const PARTS: readonly Part[] = [
  'homes',
  'home',
  'images',
  'controls',
  'areas',
  'devices',
  'entities',
  'rf',
  'ir',
  'alerts',
  'assumed',
  'timers',
];

export interface PartProblem {
  part: Part;
  /** `read`: it could not be read, so the world keeps the last good answer; `follow`: its changes do not arrive. */
  doing: 'read' | 'follow';
  /** The server's code, or `connection_lost`, `invalid_home`, `invalid_answer`, `unknown_error`. */
  code: string;
  message: string;
  /** The image that could not be read (`images`). */
  sha256?: string;
}

/** What a subscriber listens to, as the model's `KEYS`. */
export const WORLD_KEYS = {
  homes: 'homes',
  home: 'home',
  images: 'images',
  controls: 'controls',
  registry: 'registry',
  areas: 'areas',
  equipment: 'equipment',
  /** The home's active alerts. */
  alerts: 'alerts',
  /** The state assumed of any symbol that only sends. */
  assumed: 'assumed',
  /** The timers that run, of every home, and those that are over. */
  timers: 'timers',
  problems: 'problems',
  /** Any entity's state; the subscriber gets which. */
  states: 'states',
  entity: (id: string) => `entity:${id}`,
} as const;

export interface AdapterOptions {
  /** The home to open; the first of the list when missing. */
  homeId?: string;
  /** Home Assistant's `hass.states` now. */
  states?: Record<string, HaState>;
  /**
   * Whether the user is an administrator (`hass.user.is_admin`), true when missing. The emitters are only for
   * administrators: for anyone else they are reported `unauthorized` without asking, since Home Assistant writes
   * every refusal in its log.
   */
  admin?: boolean;
  /** What a press goes through; a dry run when missing. */
  transport?: PressTransport;
}

export interface HmAdapter {
  /** Settles when everything was read once or reported. It never rejects. */
  readonly ready: Promise<void>;
  /** The world now, for `createModel`. A new object after each change, sharing what did not change. */
  world(): World;
  homes(): readonly HomeSummary[];
  /** The summary (its revision too) of the home `world()` shows, or null. */
  openHomeSummary(): HomeSummary | null;
  /** The home asked for, whose problems are the `home` ones; `world()` shows another until this one is read. */
  homeId(): string;
  /** The release the server runs, '' until it is known. */
  serverVersion(): string;
  /** Opens another home. The one on show stays until the other is read. */
  openHome(homeId: string): Promise<void>;
  /** What could not be read or followed, in the order of PARTS; empty when all is well. */
  problems(): PartProblem[];
  /** Home Assistant's new `hass.states`. Tells, at once, only the entities whose state or attributes changed. */
  setStates(states: Record<string, HaState>): void;
  /** Reads and follows everything again. */
  reload(): Promise<void>;
  /** Calls `fn` with every key that changed when `key` is one of them; returns the function that stops it. */
  subscribe(key: string, fn: (changed: readonly string[]) => void): () => void;
  /** Hands the press of a button, with the control's whole id, to the transport. */
  press(controlId: string, buttonId: string): Promise<PressAnswer>;
  /** Ends every subscription and timer. Nothing changes after it. */
  close(): void;
}

interface Data {
  homes: HomesAnswer;
  home: OpenHome;
  controls: Record<string, WorldControl>;
  areas: Record<string, { name: string }>;
  devices: Record<string, Device>;
  entities: Record<string, RegistryEntry>;
  rf: RfNode[];
  ir: IrTargets;
}
/** What one command answers; the images are one command each. */
type Source = keyof Data;
/** What the server says by itself: null until it does, and again as soon as it can no longer be heard. */
interface Told {
  alerts: HomeAlert[] | null;
  assumed: Record<string, Assumed> | null;
  timers: Timers | null;
}
const TOLD: readonly Part[] = ['alerts', 'assumed', 'timers'];
const isTold = (part: Part): part is keyof Told => TOLD.includes(part);
const SOURCES = PARTS.filter((p): p is Source => p !== 'images' && !isTold(p));

const TAKE: { [S in Source]: (answer: unknown) => Data[S] } = {
  homes: toHomes,
  home: toHome,
  controls: toControls,
  areas: toAreas,
  devices: toDevices,
  entities: toEntities,
  rf: toRf,
  ir: toIr,
};
// Home Assistant's client writes its id in the message it sends, so each one is new.
const ASK: Record<Source, (homeId: string) => ReadMessage> = {
  homes: () => ({ type: 'homemanager/app/homes' }),
  home: home_id => ({ type: 'homemanager/app/home/get', home_id }),
  controls: () => ({ type: 'homemanager/remotes/controls' }),
  areas: () => ({ type: 'config/area_registry/list' }),
  devices: () => ({ type: 'config/device_registry/list' }),
  entities: () => ({ type: 'config/entity_registry/list_for_display' }),
  rf: () => ({ type: 'homemanager/rf/devices' }),
  ir: () => ({ type: 'homemanager/remotes/ir/devices' }),
};
/** The parts with events of their own, and what each event asks to read again (nothing when it says it all). */
const FOLLOWS = {
  home: { reads: ['home', 'homes'], message: home_id => ({ type: 'homemanager/app/home/subscribe', home_id }) },
  controls: { reads: ['controls'], message: () => ({ type: 'homemanager/remotes/controls/subscribe' }) },
  areas: { reads: ['areas'], message: () => ({ type: 'subscribe_events', event_type: 'area_registry_updated' }) },
  devices: {
    reads: ['devices', 'rf', 'ir'],
    message: () => ({ type: 'subscribe_events', event_type: 'device_registry_updated' }),
  },
  entities: {
    reads: ['entities'],
    message: () => ({ type: 'subscribe_events', event_type: 'entity_registry_updated' }),
  },
  alerts: { reads: [], message: home_id => ({ type: 'homemanager/alerts/subscribe', home_id }) },
  assumed: { reads: [], message: home_id => ({ type: 'homemanager/state/subscribe', home_id }) },
  timers: { reads: [], message: () => ({ type: 'homemanager/timers/subscribe' }) },
} satisfies Partial<Record<Part, { reads: Source[]; message: (homeId: string) => FollowMessage }>>;
type Followed = keyof typeof FOLLOWS;
const FOLLOWED = Object.keys(FOLLOWS) as Followed[];
/** What is followed for one home, so again when another one opens. */
const OF_HOME: readonly Followed[] = ['home', 'alerts', 'assumed'];
/** What HomeManager itself tells: it forgets all of it when it is unloaded, and only `Told` hears that it was. */
const OF_HM: readonly Followed[] = ['home', 'controls', 'alerts', 'assumed', 'timers'];

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Home Assistant keeps the object of an entity that did not change; a new object may still say the same. */
const sameState = (a: HaState | undefined, b: HaState | undefined): boolean =>
  a === b || (!!a && !!b && a.state === b.state && same(a.attributes, b.attributes));
const NONE = {};
const away = (s: HaState | undefined): boolean => !s || s.state === 'unavailable';

export function createAdapter(connection: HaConnection, options: AdapterOptions = {}): HmAdapter {
  const admin = options.admin !== false;
  const transport = options.transport ?? dryRun();
  let homeId = options.homeId ?? '';
  let states: Record<string, HaState> = options.states ?? {};
  let closed = false;

  const data: Partial<Data> = {};
  const told: Told = { alerts: null, assumed: null, timers: null };
  let images: Record<string, string> = {};
  let registry: Record<string, RegistryEntry> = {};
  let equipment: Equipment[] = [];
  let world: World | undefined;

  // —— Telling the subscribers ——————————————————————————————————————————————————————————

  const subscribers = new Map<string, Set<(changed: readonly string[]) => void>>();
  const notify = (keys: readonly string[]) => {
    const fns = new Set(keys.flatMap(k => [...(subscribers.get(k) ?? [])]));
    fns.forEach(fn => fn(keys));
  };
  const changed = new Set<string>();
  let telling: ReturnType<typeof setTimeout> | undefined;
  const mark = (key: string) => {
    world = undefined;
    changed.add(key);
    telling ??= setTimeout(() => {
      telling = undefined;
      const keys = [...changed];
      changed.clear();
      notify(keys);
    }, TELL_MS);
  };

  // —— Problems ————————————————————————————————————————————————————————————————————————

  const problems = new Map<string, PartProblem>();
  const problemId = (part: Part, doing: PartProblem['doing'], sha256 = '') => `${part} ${doing} ${sha256}`;
  const solved = (id: string) => void (problems.delete(id) && mark(WORLD_KEYS.problems));
  const failed = (part: Part, doing: PartProblem['doing'], error: unknown, sha256?: string) => {
    const problem: PartProblem = { part, doing, ...errorOf(error), ...(sha256 ? { sha256 } : {}) };
    const id = problemId(part, doing, sha256);
    if (!same(problems.get(id), problem)) {
      problems.set(id, problem);
      mark(WORLD_KEYS.problems);
    }
    if (NOT_YET.has(problem.code)) retryLater();
  };

  let tries = 0;
  let retrying: ReturnType<typeof setTimeout> | undefined;
  const retryLater = () => {
    retrying ??= setTimeout(
      () => {
        retrying = undefined;
        tries++;
        const parts = new Set([...problems.values()].filter(p => NOT_YET.has(p.code)).map(p => p.part));
        // A part that was not there has lost its subscription too, and may have changed meanwhile.
        const lost = FOLLOWED.filter(part => parts.has(part));
        const work = lost.map(follow);
        const sources = new Set([...SOURCES.filter(s => parts.has(s)), ...lost.flatMap(part => FOLLOWS[part].reads)]);
        for (const source of sources) work.push(read(source));
        if (parts.has('images')) work.push(readImages());
        void Promise.all(work).then(() => {
          if (![...problems.values()].some(p => NOT_YET.has(p.code))) tries = 0;
        });
      },
      RETRY_MS[Math.min(tries, RETRY_MS.length - 1)],
    );
  };

  // —— Reading ————————————————————————————————————————————————————————————————————————

  /** The read of each source under way, and the sources to read once more when it ends. */
  const running = new Map<Source, object>();
  const again = new Set<Source>();
  /** Answers still on their way change nothing: what they answer is no longer what is asked. */
  const forget = (source: Source) => {
    running.delete(source);
    again.delete(source);
  };

  const read = async (source: Source): Promise<void> => {
    if (closed || (source === 'home' && !homeId)) return;
    if (!admin && (source === 'rf' || source === 'ir'))
      return failed(source, 'read', new AdapterError('unauthorized', 'only administrators see the emitters'));
    if (running.has(source)) return void again.add(source);
    const turn = {};
    running.set(source, turn);
    const current = () => !closed && running.get(source) === turn;
    try {
      const answer = await connection.sendMessagePromise(ASK[source](homeId));
      if (!current()) return;
      put(source, TAKE[source](answer));
      solved(problemId(source, 'read'));
    } catch (error) {
      if (!current()) return;
      failed(source, 'read', error);
    }
    running.delete(source);
    if (again.delete(source)) return read(source);
    if (source === 'home') await readImages();
    if (source === 'homes' && !homeId && data.homes?.homes.length) await openHome(data.homes.homes[0].home_id);
  };

  const due = new Set<Source>();
  let reading: ReturnType<typeof setTimeout> | undefined;
  /** Reads after a burst: many events are one read of each source they name. */
  const readSoon = (sources: readonly Source[]) => {
    if (closed) return;
    sources.forEach(s => due.add(s));
    reading ??= setTimeout(() => {
      reading = undefined;
      const now = [...due];
      due.clear();
      now.forEach(s => void read(s));
    }, BURST_MS);
  };

  const put = <S extends Source>(source: S, value: Data[S]): void => {
    if (same(data[source], value)) return;
    const document = data.home?.document;
    (data as Data)[source] = value;
    if (source === 'home') {
      // The summary alone can change (`updated_at`): the document keeps its object then.
      if (data.home && same(document, data.home.document)) data.home.document = document!;
      mark(WORLD_KEYS.home);
    } else if (source === 'homes' || source === 'controls' || source === 'areas') mark(source);
    else derive();
  };

  /** What comes from several sources: each entity's area (its device's) and the equipment. */
  const derive = () => {
    const devices = data.devices ?? {};
    const nextRegistry = withDeviceAreas(data.entities ?? {}, devices);
    if (!same(registry, nextRegistry)) {
      registry = nextRegistry;
      mark(WORLD_KEYS.registry);
    }
    const nextEquipment = toEquipment({
      rf: data.rf ?? [],
      ir: data.ir ?? { receivers: [], emitters: [] },
      devices,
      registry,
      states,
    });
    if (!same(equipment, nextEquipment)) {
      equipment = nextEquipment;
      mark(WORLD_KEYS.equipment);
    }
  };

  // An image never changes under its sha256: each is read once.
  const readingImages = new Map<string, object>();
  const readImages = async (): Promise<void> => {
    if (closed || !data.home) return;
    const wanted = new Map(imagesOf(data.home.document).map(ref => [ref.sha256, ref]));
    if (Object.keys(images).some(sha => !wanted.has(sha))) {
      images = Object.fromEntries(Object.entries(images).filter(([sha]) => wanted.has(sha)));
      mark(WORLD_KEYS.images);
    }
    for (const p of [...problems.values()])
      if (p.sha256 && !wanted.has(p.sha256)) solved(problemId('images', 'read', p.sha256));
    await Promise.all(
      [...wanted.values()].map(async ({ scope, sha256 }) => {
        if (sha256 in images || readingImages.has(sha256)) return;
        const turn = {};
        readingImages.set(sha256, turn);
        const current = () => !closed && readingImages.get(sha256) === turn;
        try {
          const answer = await connection.sendMessagePromise({ type: 'homemanager/image/get', scope, sha256 });
          if (!current()) return;
          images = { ...images, [sha256]: toImage(answer, sha256) };
          mark(WORLD_KEYS.images);
          solved(problemId('images', 'read', sha256));
        } catch (error) {
          if (!current()) return;
          failed('images', 'read', error, sha256);
        }
        readingImages.delete(sha256);
      }),
    );
  };

  // —— Following ———————————————————————————————————————————————————————————————————————

  /** Each subscription, with the function that ends it once Home Assistant gives it. */
  const following = new Map<Followed, { stop?: () => unknown }>();
  /** Changes with each lost connection: a subscription's end is only sent on the connection it was made on. */
  let line = {};
  const end = async (stop: (() => unknown) | undefined) => {
    try {
      await stop?.();
    } catch {
      // The connection went away, and the subscription with it.
    }
  };
  const unfollow = (part: Followed) => {
    const was = following.get(part);
    following.delete(part);
    void end(was?.stop);
  };
  const tell = <P extends keyof Told>(part: P, value: Told[P] | undefined) => {
    if (value === undefined || same(told[part], value)) return;
    (told as Told)[part] = value;
    mark(part);
  };
  /** Unknown until HomeManager is back and says it again: it is asked as what is not there yet. */
  const unloaded = () => {
    for (const part of OF_HM) {
      unfollow(part);
      if (isTold(part)) tell(part, null);
      failed(part, 'follow', new AdapterError('not_loaded', 'HomeManager was unloaded'));
    }
  };
  /** An event that says it all. One that cannot be read leaves the part unknown: what it said is not what was heard. */
  const hear = (part: keyof Told, event: unknown, first: boolean) => {
    if (isClosed(event)) return unloaded();
    try {
      if (part === 'alerts') tell(part, toAlerts(event, homeId));
      else if (part === 'timers') tell(part, toTimers(event, (!first && told.timers) || null));
      else tell(part, toAssumed(event, homeId, (!first && told.assumed) || {}));
      solved(problemId(part, 'read'));
    } catch (error) {
      tell(part, null);
      failed(part, 'read', error);
    }
  };
  const follow = async (part: Followed): Promise<void> => {
    unfollow(part);
    if (closed || (OF_HOME.includes(part) && !homeId)) return;
    const mine: { stop?: () => unknown } = {};
    let first = true;
    const on = line;
    following.set(part, mine);
    const current = () => following.get(part) === mine;
    try {
      const stop = await connection.subscribeMessage(
        event => {
          if (!current()) return;
          if (isTold(part)) hear(part, event, first);
          else readSoon(FOLLOWS[part].reads);
          first = false;
        },
        FOLLOWS[part].message(homeId),
        { resubscribe: false },
      );
      if (current()) {
        mine.stop = stop;
        solved(problemId(part, 'follow'));
      } else if (on === line) void end(stop);
    } catch (error) {
      if (!current()) return;
      if (isTold(part)) tell(part, null);
      failed(part, 'follow', error);
    }
  };

  /** Follows first, then reads, so a change between the two is not missed. */
  const startAll = async (): Promise<void> => {
    tries = 0;
    SOURCES.forEach(forget);
    readingImages.clear();
    FOLLOWED.forEach(part => void follow(part));
    await Promise.all(SOURCES.map(read));
  };

  const onLost = () => {
    line = {};
    const lost = [...following.keys()];
    following.clear();
    for (const part of lost) {
      if (isTold(part)) tell(part, null);
      failed(part, 'follow', { code: 'connection_lost', message: 'Connection lost' });
    }
  };
  const onReady = () => void startAll();
  connection.addEventListener('disconnected', onLost);
  connection.addEventListener('ready', onReady);

  const openHome = async (id: string): Promise<void> => {
    if (closed) return;
    homeId = id;
    forget('home');
    solved(problemId('home', 'read'));
    solved(problemId('home', 'follow'));
    // The alerts and the assumed states of a home are never shown with another's symbols
    if (id !== data.home?.summary.home_id) (['alerts', 'assumed'] as const).forEach(part => tell(part, null));
    OF_HOME.forEach(part => void follow(part));
    await read('home');
  };

  const setStates = (next: Record<string, HaState>): void => {
    if (closed || next === states) return;
    const before = states;
    const ids = Object.keys(next).filter(id => !sameState(before[id], next[id]));
    for (const id of Object.keys(before)) if (!(id in next)) ids.push(id);
    states = next;
    if (!ids.length) return;
    world = undefined;
    if (ids.some(id => !same(microphoneOf(id, before[id]), microphoneOf(id, next[id])))) derive();
    // An emitter that goes away or comes back has no event of its own: its node's entities say so.
    if (admin && ids.some(id => registry[id]?.platform === 'esphome' && away(before[id]) !== away(next[id])))
      readSoon(['rf', 'ir']);
    notify([WORLD_KEYS.states, ...ids.map(WORLD_KEYS.entity)]);
  };

  derive();
  return {
    ready: startAll(),
    world: () =>
      (world ??= {
        ...(data.home ? { home: data.home.document } : {}),
        ha: { states, controls: data.controls ?? NONE, registry, equipment, areas: data.areas ?? NONE },
        images,
        // while another home opens, the one on show has none of its own
        ...(data.home && data.home.summary.home_id !== homeId ? { ...told, alerts: null, assumed: null } : told),
      }),
    homes: () => data.homes?.homes ?? [],
    openHomeSummary: () => data.home?.summary ?? null,
    homeId: () => homeId,
    serverVersion: () => data.homes?.appVersion ?? '',
    openHome,
    problems: () => PARTS.flatMap(part => [...problems.values()].filter(p => p.part === part)),
    setStates,
    reload: async () => {
      if (!closed) await startAll();
    },
    subscribe: (key, fn) => {
      if (!subscribers.has(key)) subscribers.set(key, new Set());
      subscribers.get(key)!.add(fn);
      return () => void subscribers.get(key)?.delete(fn);
    },
    press: async (controlId, buttonId) => {
      if (closed) throw new AdapterError('closed', 'the adapter is closed');
      return transport.press(pressMessage(controlId, buttonId));
    },
    close: () => {
      closed = true;
      for (const timer of [telling, retrying, reading]) clearTimeout(timer);
      connection.removeEventListener('disconnected', onLost);
      connection.removeEventListener('ready', onReady);
      FOLLOWED.forEach(unfollow);
      subscribers.clear();
    },
  };
}
