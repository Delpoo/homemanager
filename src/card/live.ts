/** 0.15: Home Assistant reports every change in the house, several a second. The plan and the Now
 * panel are redrawn together, at most about three times a second, and only when something they
 * show changed (an entity the plan mentions, the runtime, the alerts, the minute, the session). */
import type { HomeManagerCard } from './home-manager-card.js';

interface LiveState {
  timer: number;
  at: number;
  key: string;
  ids?: { draft: unknown; ids: string[] };
  tokens: WeakMap<object, number>;
  count: number;
}
const states = new WeakMap<HomeManagerCard, LiveState>();
function stateOf(card: HomeManagerCard): LiveState {
  let state = states.get(card);
  if (!state) states.set(card, (state = { timer: 0, at: 0, key: '', tokens: new WeakMap(), count: 0 }));
  return state;
}
function tokenOf(live: LiveState, value: object | undefined): number {
  if (!value) return 0;
  let token = live.tokens.get(value);
  if (token === undefined) live.tokens.set(value, (token = ++live.count));
  return token;
}

export function scheduleLive(card: HomeManagerCard): void {
  const live = stateOf(card);
  if (live.timer) return;
  const wait = Math.max(0, 300 - (performance.now() - live.at));
  live.timer = window.setTimeout(() => {
    live.timer = 0;
    live.at = performance.now();
    const key = liveKey(card, live);
    if (key === live.key) return;
    live.key = key;
    card.refreshState();
  }, wait);
}

function liveKey(card: HomeManagerCard, live: LiveState): string {
  const hass = card._hass;
  if (!hass || !card.draft) return String(Math.random());
  if (live.ids?.draft !== card.draft) {
    // Every entity the plan mentions anywhere, plus the readings of the same devices.
    const text = JSON.stringify(card.draft);
    const ids = new Set<string>();
    for (const match of text.matchAll(/[a-z_]+\.[a-z0-9_]+/g)) if (hass.states[match[0]]) ids.add(match[0]);
    const devices = new Set([...ids].map(id => hass.entities?.[id]?.device_id).filter(Boolean));
    if (devices.size)
      for (const [id, entry] of Object.entries(hass.entities ?? {}))
        if (entry?.device_id && devices.has(entry.device_id)) ids.add(id);
    live.ids = { draft: card.draft, ids: [...ids] };
  }
  // Home Assistant replaces an entity's state object whenever it changes: its identity is enough.
  let key = '';
  for (const id of live.ids.ids) {
    const state = hass.states[id];
    if (!state) key += '-|';
    else
      key += `${tokenOf(live, state)}.${tokenOf(live, state.attributes)}.${state.state}.${state.last_updated ?? ''}|`;
  }
  const alerts = card.feed.alerts.map(alert => `${alert.id}:${alert.level}`).join(',');
  return `${key}#${JSON.stringify(card.runtime?.states ?? {})}#${alerts}#${Math.floor(Date.now() / 60000)}#${card.activity.latest?.updatedAt ?? ''}#${hass.connection?.connected !== false}#${hass.user?.is_admin === true}`;
}
