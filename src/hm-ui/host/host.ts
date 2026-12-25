import * as React from 'react';
import * as ReactDOMClient from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import htm from 'htm';
import { start as builtStart, CSS, FRAME, MAXW, type HmApi, type HmEnv } from 'hm-ui:app';
import fontUrl from '@fontsource/share-tech-mono/files/share-tech-mono-latin-400-normal.woff2';
import * as automationCatalog from '../model/automation-catalog.js';
import * as automationDraft from '../model/automation-draft.js';
import { createModel, type ModelOptions, type World } from '../model/model.js';
import type { Joined } from './join.js';

/** Runs the interface (src/hm-ui) inside the panel's shadow root, as if it were the whole page.
 * The interface was written for a page of its own: it looks things up in `document`, listens on
 * `document` and `window`, keeps its screen in `location.hash` and puts popups in `document.body`.
 * Each of those is bridged here to the shadow root (PLAN §4.2), so the interface code runs unchanged. */

export interface MountOptions {
  lang: 'es' | 'en';
  /** The Home Assistant user: what is kept «in this browser» is kept per user. */
  userId: string;
  /** The home the interface shows, with its Home Assistant (contract C1, docs/hm-ui-model.md). Missing: an empty home. */
  world?: World;
  /**
   * The home joined with its saving (`joinHome`), instead of `world`. It is a function because the product tables its
   * model needs are the interface's. Unmounting closes it. Missing: nothing is saved.
   */
  join?: (model: ModelOptions) => Joined;
  /** Tests: another build of the interface. */
  start?: (env: HmEnv) => HmApi;
  /** A screen that failed to draw (default: the console). */
  onError?: (screen: string, error: unknown) => void;
  /** Tests only: receives the product lists. */
  expose?: (lists: Record<string, unknown>) => void;
}

export interface Mounted {
  api: HmApi;
  setLang(lang: 'es' | 'en'): void;
  unmount(): void;
}

// Events that do not cross a shadow boundary must be listened to inside it.
const LOCAL = new Set([
  'scroll',
  'change',
  'select',
  'toggle',
  'load',
  'error',
  'invalid',
  'reset',
  'submit',
  'mouseenter',
  'mouseleave',
  'pointerenter',
  'pointerleave',
]);
const OWN = /^hm-/;

const HOST_CSS = `
:host{display:block;position:relative;height:100dvh;overflow:auto;-webkit-overflow-scrolling:touch;color-scheme:light}
.hm-doc{box-sizing:border-box;min-height:100%}
`;

let fontReady = false;
function loadFont(): void {
  // @font-face is ignored inside a shadow root, so the Digital style's font is registered on the page.
  if (fontReady || document.getElementById('hm-font-share-tech-mono')) return;
  const s = document.createElement('style');
  s.id = 'hm-font-share-tech-mono';
  s.textContent = `@font-face{font-family:'Share Tech Mono';font-style:normal;font-weight:400;font-display:swap;src:url(${fontUrl}) format('woff2')}`;
  document.head.appendChild(s);
  fontReady = true;
}

/** Inside a shadow root, page-level listeners see the host as `target`; give them the real element. */
export function retarget(e: Event): Event {
  const real = e.composedPath()[0];
  if (!real || real === e.target) return e;
  return new Proxy(e, {
    get(t, p) {
      if (p === 'target') return real;
      const v = Reflect.get(t, p, t) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

/** The thresholds a width meets, as the stylesheet's .hm-doc[data-maxw~="N"] reads them. */
export const maxwOf = (width: number, thresholds: readonly number[] = MAXW): string =>
  thresholds.filter(n => width <= n).join(' ');

/** localStorage with the keys of this panel and user only: `hm-app:<user>:<key>`. */
export function prefixedStorage(prefix: string, real?: Storage): Storage | undefined {
  let store: Storage;
  try {
    store = real ?? window.localStorage;
    void store.length;
  } catch {
    return undefined;
  }
  const keys = (): string[] => {
    const out: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(prefix)) out.push(k.slice(prefix.length));
    }
    return out;
  };
  return {
    get length() {
      return keys().length;
    },
    key: (i: number) => keys()[i] ?? null,
    getItem: (k: string) => store.getItem(prefix + k),
    setItem: (k: string, v: string) => store.setItem(prefix + k, String(v)),
    removeItem: (k: string) => store.removeItem(prefix + k),
    clear: () => keys().forEach(k => store.removeItem(prefix + k)),
  };
}

type Listener = EventListenerOrEventListenerObject;
const call = (fn: Listener, e: Event): void => {
  if (typeof fn === 'function') fn(e);
  else fn.handleEvent(e);
};
type HistoryState = { hmDepth?: number; dialog?: unknown; oldState?: HistoryState } | null;
const depthOf = (s: HistoryState): number | null =>
  s && typeof s.hmDepth === 'number' ? s.hmDepth : s?.oldState ? depthOf(s.oldState) : null;

export function mountHmUi(shadow: ShadowRoot, opts: MountOptions): Mounted {
  loadFont();
  shadow.innerHTML = `<style>${HOST_CSS}${CSS}</style><div class="hm-doc">${FRAME}</div>`;
  const body = shadow.querySelector('.hm-doc') as HTMLElement;
  const host = shadow.host as HTMLElement;
  let lang = opts.lang;
  let api: HmApi | undefined;
  let joined: Joined | undefined;

  // Every listener the interface adds is remembered, so unmounting leaves nothing behind.
  const undo = new Set<() => void>();
  const wrapped = new Map<Listener, Map<string, EventListener>>();
  const keyOf = (type: string, o?: boolean | AddEventListenerOptions) =>
    type + ((typeof o === 'boolean' ? o : o?.capture) ? '!' : '');
  const bus = new EventTarget();
  const hashListeners = new Set<Listener>();

  function add(page: EventTarget, type: string, fn: Listener | null, o?: boolean | AddEventListenerOptions): void {
    if (!fn) return;
    if (type === 'hashchange') {
      hashListeners.add(fn);
      return;
    }
    if (OWN.test(type)) {
      bus.addEventListener(type, fn, o);
      return;
    }
    const where: EventTarget = LOCAL.has(type) ? shadow : page;
    const w: EventListener = where === shadow ? e => call(fn, e) : e => call(fn, retarget(e));
    let m = wrapped.get(fn);
    if (!m) wrapped.set(fn, (m = new Map()));
    const k = keyOf(type, o) + (where === shadow ? '@' : '');
    if (m.has(k)) return;
    m.set(k, w);
    where.addEventListener(type, w, o);
    undo.add(() => where.removeEventListener(type, w, o));
  }
  function remove(page: EventTarget, type: string, fn: Listener | null, o?: boolean | EventListenerOptions): void {
    if (!fn) return;
    if (type === 'hashchange') {
      hashListeners.delete(fn);
      return;
    }
    if (OWN.test(type)) {
      bus.removeEventListener(type, fn, o);
      return;
    }
    const where: EventTarget = LOCAL.has(type) ? shadow : page;
    const k = keyOf(type, o) + (where === shadow ? '@' : '');
    const w = wrapped.get(fn)?.get(k);
    if (!w) return;
    wrapped.get(fn)?.delete(k);
    where.removeEventListener(type, w, o);
  }

  const doc = {
    get body() {
      return body;
    },
    get documentElement() {
      return body;
    },
    get activeElement() {
      return shadow.activeElement;
    },
    get head() {
      return document.head;
    },
    querySelector: (s: string) => shadow.querySelector(s),
    querySelectorAll: (s: string) => shadow.querySelectorAll(s),
    getElementById: (id: string) => shadow.getElementById(id),
    createElement: (t: string, o?: ElementCreationOptions) => document.createElement(t, o),
    createElementNS: (ns: string, t: string) => document.createElementNS(ns, t),
    createTextNode: (t: string) => document.createTextNode(t),
    addEventListener: (type: string, fn: Listener | null, o?: boolean | AddEventListenerOptions) =>
      add(document, type, fn, o),
    removeEventListener: (type: string, fn: Listener | null, o?: boolean | EventListenerOptions) =>
      remove(document, type, fn, o),
  };

  // Back of the browser or the phone: each step the interface can go back is an entry of the page's history.
  const page = window.history;
  let depth = 0;
  let skip = 0;
  // A reload, or coming back to this page, can land on an entry of an earlier visit's steps (#hm/…) while the
  // interface starts on its first screen: the page first goes back to that screen's entry, so each Back is one step.
  let landing = depthOf(page.state as HistoryState) ?? 0;
  function syncNav(): void {
    // The page goes back later than it is asked to: an entry added before it lands would be left behind, and the next
    // step back would leave the panel. The count waits, and onPop makes it once the page has landed.
    if (!api || landing || skip) return;
    const want = api.navDepth();
    while (depth < want) {
      depth++;
      page.pushState({ hmDepth: depth }, '', '#hm/' + api.screen());
    }
    if (depth > want) {
      // the interface went back by itself (its own Back button): the page's history follows
      const k = depth - want;
      depth = want;
      skip++;
      page.go(-k);
    }
  }
  // The interface writes its screen (replaceState) before it draws it, and a step can show and hide things over
  // several mutations: counting then would see the new steps over the old screen, and a push and a Back of the
  // page's history would race. One count once the interface has drawn, for all that asked since.
  let soon = 0;
  function syncSoon(): void {
    if (soon) return;
    soon = window.setTimeout(() => {
      soon = 0;
      syncNav();
    }, 0);
  }
  undo.add(() => window.clearTimeout(soon));
  const onPop = (e: PopStateEvent): void => {
    if (landing) {
      landing = 0;
      syncNav();
      return;
    }
    if (skip) {
      skip--;
      syncSoon();
      return;
    }
    const st = e.state as HistoryState;
    if (!api || st?.dialog) return; // a Home Assistant dialog closing
    const at = depthOf(st) ?? 0;
    if (at > depth) {
      // forward: the interface cannot go forward
      skip++;
      page.go(depth - at);
      return;
    }
    const steps = depth - at;
    depth = at;
    for (let k = 0; k < steps; k++) api.back();
    // Back may ask first (unsaved changes): if the interface did not go back, its entry comes back
    window.setTimeout(syncNav, 0);
  };
  window.addEventListener('popstate', onPop);
  undo.add(() => window.removeEventListener('popstate', onPop));
  if (landing) {
    page.go(-landing);
    // Without that entry (a browser that dropped it) the page stays: this one becomes the first screen's.
    const late = window.setTimeout(() => {
      if (!landing) return;
      landing = 0;
      page.replaceState({ ...(page.state as object), hmDepth: 0 }, '', location.pathname + location.search);
      syncNav();
    }, 1500);
    undo.add(() => window.clearTimeout(late));
  }
  // Whatever Back closes before the screen (a notice, the guide, a popover, a list, a picker, a sheet: navDepth counts
  // it) is an entry of the page's history that comes and goes with it. Most open by adding nodes and the rest say so
  // with aria-expanded, anywhere in the panel: one observer on the whole shadow root sees both.
  const overlays = new MutationObserver(() => syncSoon());
  undo.add(() => overlays.disconnect());

  // The interface keeps its screen in location.hash; the panel keeps it here instead.
  let hash = '';
  const loc = {
    get hash() {
      return hash;
    },
    set hash(v: string) {
      const n = v.startsWith('#') || v === '' ? v : '#' + v;
      if (n === hash) return;
      hash = n;
      const ev = new Event('hashchange');
      hashListeners.forEach(f => call(f, ev));
    },
  };
  const hist = {
    replaceState(_s: unknown, _t: string, url?: string | URL | null) {
      if (typeof url === 'string' && url.startsWith('#')) hash = url;
      syncSoon();
    },
    pushState(_s: unknown, _t: string, url?: string | URL | null) {
      if (typeof url === 'string' && url.startsWith('#')) hash = url;
      syncSoon();
    },
  };

  // Properties the interface puts on window (hmLeave, HM_ALERTS…) stay in this panel.
  const own: Record<string | symbol, unknown> = {};
  const win = new Proxy(window, {
    get(t, p) {
      if (p === 'addEventListener')
        return (type: string, fn: Listener | null, o?: boolean | AddEventListenerOptions) => add(window, type, fn, o);
      if (p === 'removeEventListener')
        return (type: string, fn: Listener | null, o?: boolean | EventListenerOptions) => remove(window, type, fn, o);
      if (p === 'dispatchEvent')
        return (e: Event) => (OWN.test(e.type) ? bus.dispatchEvent(e) : window.dispatchEvent(e));
      if (p === 'document') return doc;
      if (p === 'location') return loc;
      if (p === 'history') return hist;
      if (p in own) return own[p];
      const v = Reflect.get(t, p) as unknown;
      return typeof v === 'function' && !/^[A-Z]/.test(String(p)) ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
    set(_t, p, v) {
      own[p] = v;
      return true;
    },
    has(t, p) {
      return p in own || p in t;
    },
  });

  // The panel's width, not the window's (PLAN §4.3): thresholds in data-maxw and 1 % of it in --hm-vw.
  // Its left and top edges in --hm-x and --hm-y: a fixed box (notice, dialog) is placed on the panel, not the window.
  const measure = (): void => {
    const r = host.getBoundingClientRect();
    const w = r.width;
    if (!w) return;
    const m = maxwOf(w);
    if (body.dataset.maxw !== m) body.dataset.maxw = m;
    body.style.setProperty('--hm-vw', w / 100 + 'px');
    body.style.setProperty('--hm-x', r.left + 'px');
    body.style.setProperty('--hm-y', r.top + 'px');
  };
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(host);
  undo.add(() => ro.disconnect());

  // The clock of the top bar (hidden on narrow panels).
  const clock = (): void => {
    const el = shadow.querySelector('.clock');
    if (el)
      el.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  };
  clock();
  const tick = window.setInterval(clock, 15000);
  undo.add(() => window.clearInterval(tick));

  const env: HmEnv = {
    React,
    ReactDOM: { ...ReactDOMClient, createPortal, flushSync },
    htm,
    document: doc,
    window: win,
    location: loc,
    history: hist,
    localStorage: prefixedStorage(`hm-app:${opts.userId}:`),
    lang,
    world: opts.world,
    createModel,
    join: opts.join && (model => (joined = opts.join!(model))),
    automations: { ...automationCatalog, ...automationDraft },
    onError:
      opts.onError ?? ((screen, error) => console.error('HomeManager: the screen', screen, 'could not draw', error)),
    expose: opts.expose,
  };
  api = (opts.start ?? builtStart)(env);
  syncNav();
  overlays.observe(shadow, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded'] });
  const mounted = api;
  return {
    api: mounted,
    setLang(l) {
      if (l === lang) return;
      lang = l;
      mounted.setLang(l);
    },
    unmount() {
      try {
        mounted.unmount();
      } finally {
        undo.forEach(f => f());
        undo.clear();
        joined?.close();
        api = joined = undefined;
        shadow.innerHTML = '';
      }
    },
  };
}
