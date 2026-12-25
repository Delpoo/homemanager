/**
 * What the adapter needs of Home Assistant's connection (docs/hm-ui-adapter.md). `hass.connection` fits as it
 * is. The message types name every command the adapter sends: they read or follow, and none sends a signal.
 */

export type ReadMessage =
  | { type: 'homemanager/app/homes' }
  | { type: 'homemanager/app/home/get'; home_id: string }
  | { type: 'homemanager/image/get'; scope: string; sha256: string }
  | { type: 'homemanager/remotes/controls' }
  | { type: 'homemanager/rf/devices' }
  | { type: 'homemanager/remotes/ir/devices' }
  | { type: 'config/area_registry/list' }
  | { type: 'config/device_registry/list' }
  | { type: 'config/entity_registry/list_for_display' };

export type FollowMessage =
  | { type: 'homemanager/app/home/subscribe'; home_id: string }
  | { type: 'homemanager/remotes/controls/subscribe' }
  | { type: 'homemanager/timers/subscribe' }
  | { type: 'homemanager/alerts/subscribe' | 'homemanager/state/subscribe'; home_id: string }
  | {
      type: 'subscribe_events';
      event_type: 'area_registry_updated' | 'device_registry_updated' | 'entity_registry_updated';
    };

export interface HaConnection {
  sendMessagePromise(message: ReadMessage): Promise<unknown>;
  /**
   * Answers the function that ends the subscription. The adapter always asks for `resubscribe: false`: after a
   * reconnect Home Assistant's client subscribes again by itself and says nothing if that fails, as it does
   * while HomeManager is still loading, so the adapter subscribes again itself.
   */
  subscribeMessage(
    callback: (event: unknown) => void,
    message: FollowMessage,
    options: { resubscribe: false },
  ): Promise<() => unknown>;
  /** `disconnected`: the connection was lost; `ready`: it is back. */
  addEventListener(type: 'ready' | 'disconnected', listener: () => void): void;
  removeEventListener(type: 'ready' | 'disconnected', listener: () => void): void;
}

/** An error with the code the interface words (`unauthorized`, `home_not_found`, `invalid_home`…). */
export class AdapterError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The number Home Assistant's client gives a command whose connection was lost. */
const LOST = 3;

/**
 * The code and message of whatever a command was rejected with: the server's `{code, message}`, the client's
 * bare number, or its `{error: {code, message}}`.
 */
export function errorOf(error: unknown): { code: string; message: string } {
  if (error === LOST) return { code: 'connection_lost', message: 'Connection lost' };
  const outer = (typeof error === 'object' && error !== null ? error : {}) as Record<string, unknown>;
  const e = (typeof outer.error === 'object' && outer.error !== null ? outer.error : outer) as Record<string, unknown>;
  const message = typeof e.message === 'string' ? e.message : String(error);
  if (e.code === LOST) return { code: 'connection_lost', message };
  return { code: typeof e.code === 'string' ? e.code : 'unknown_error', message };
}
