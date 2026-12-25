/**
 * A Home Assistant connection for tests (docs/hm-ui-adapter.md, «The fake connection»). It behaves as Home
 * Assistant's client does: it writes an id in each message, answers later, rejects with the bare number 3
 * while there is no connection, and leaves a subscription asked for then without an answer.
 */
import type { FollowMessage, HaConnection, ReadMessage } from './connection.js';

type Message = ReadMessage | FollowMessage;
/**
 * What a command answers: a value, or what the function gives for its message (it may throw `refusal(code)`). What a
 * subscription answers, unless null, is its first event: the servers that say what there is now say it so.
 */
export type FakeAnswer = unknown | ((message: Message) => unknown);

/** What the server's refusal of a command rejects with. */
export const refusal = (code: string, message = code) => ({ code, message });

export interface FakeConnection extends HaConnection {
  /** The answer of each command by its type; tests change them as they go. A missing one is `unknown_command`. */
  answers: Record<string, FakeAnswer>;
  /** Every message sent, in order. */
  readonly messages: readonly Message[];
  /** How many messages of a type were sent. */
  count(type: string): number;
  /** The open subscriptions, by type (by event type for `subscribe_events`). */
  open(): string[];
  /** Sends an event to every open subscription of a type. */
  emit(type: string, event?: unknown): void;
  /** The server forgets the open subscriptions whose type starts so without a word, as HomeManager does when unloaded. */
  forget(prefix: string): void;
  /** Keeps the answers of a type back until the function it returns is called. */
  hold(type: string): () => void;
  /** Loses the connection; `restore` brings it back. */
  drop(): void;
  restore(): void;
  /** Subscriptions ended on another connection than theirs: there the id is somebody else's. */
  readonly strayEnds: number;
}

const nameOf = (m: Message): string => (m.type === 'subscribe_events' ? m.event_type : m.type);

export function fakeConnection(answers: Record<string, FakeAnswer>): FakeConnection {
  const messages: Message[] = [];
  const listeners = { ready: new Set<() => void>(), disconnected: new Set<() => void>() };
  let subscriptions = new Map<number, { name: string; callback: (event: unknown) => void }>();
  let waiting = new Set<(error: unknown) => void>();
  const held = new Map<string, Promise<void>>();
  let connected = true;
  let line = 0;
  let id = 2;
  let strayEnds = 0;

  /** Records the message and settles as the server would, unless the connection is lost first. */
  const ask = (message: Message, onLost: 'reject' | 'nothing'): Promise<unknown> =>
    new Promise((resolve, reject) => {
      messages.push({ ...message });
      if (!connected) return void (onLost === 'reject' && reject(3));
      Object.assign(message, { id: ++id });
      const mine = line;
      if (onLost === 'reject') waiting.add(reject);
      const answer = async () => {
        await held.get(nameOf(message));
        if (mine !== line) return;
        const type = nameOf(message);
        try {
          if (!(type in fake.answers)) throw refusal('unknown_command', 'Unknown command.');
          const given = fake.answers[type];
          return await (typeof given === 'function' ? given(message) : given);
        } finally {
          // still waiting until here: an answer that calls `drop` is a command that was done and its answer lost
          waiting.delete(reject);
        }
      };
      // After a lost connection neither settles: the command was rejected and the subscription is forgotten.
      answer().then(
        v => mine === line && resolve(structuredClone(v)),
        e => mine === line && reject(e),
      );
    });

  const fake: FakeConnection = {
    answers,
    messages,
    count: type => messages.filter(m => nameOf(m) === type).length,
    open: () => [...subscriptions.values()].map(s => s.name).sort(),
    emit: (type, event = {}) => {
      for (const s of [...subscriptions.values()]) if (s.name === type) s.callback(event);
    },
    forget: prefix => {
      for (const [key, s] of [...subscriptions]) if (s.name.startsWith(prefix)) subscriptions.delete(key);
    },
    hold: type => {
      let release = () => {};
      held.set(type, new Promise(r => (release = r)));
      return () => {
        held.delete(type);
        release();
      };
    },
    drop: () => {
      connected = false;
      line++;
      id = 1;
      subscriptions = new Map();
      const lost = waiting;
      waiting = new Set();
      lost.forEach(reject =>
        reject({ type: 'result', success: false, error: { code: 3, message: 'Connection lost' } }),
      );
      listeners.disconnected.forEach(fn => fn());
    },
    restore: () => {
      connected = true;
      listeners.ready.forEach(fn => fn());
    },
    get strayEnds() {
      return strayEnds;
    },

    sendMessagePromise: message => ask(message, 'reject'),
    subscribeMessage: async (callback, message, { resubscribe }) => {
      if (resubscribe !== false) throw new Error('the client would subscribe again by itself');
      const mine = line;
      const first = await ask(message, 'nothing');
      const key = (message as unknown as { id: number }).id;
      subscriptions.set(key, { name: nameOf(message), callback });
      // Home Assistant's client gives the events that came with the answer before who asked goes on.
      if (first !== null && first !== undefined) callback(first);
      return async () => {
        if (mine !== line) return void strayEnds++;
        subscriptions.delete(key);
      };
    },
    addEventListener: (type, fn) => void listeners[type].add(fn),
    removeEventListener: (type, fn) => void listeners[type].delete(fn),
  };
  return fake;
}
