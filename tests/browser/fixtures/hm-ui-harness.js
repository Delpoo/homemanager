// The HomeManager panel (src/hm-ui) as Home Assistant mounts it, with the hooks the tests read:
// screens that failed to draw (onError) and the product lists (expose).
import { HomeManagerPanel, browserDrafts, maxwOf, prefixedStorage, MAXW } from '/.work/hm-ui/test-entry.js';
// Loaded with the page, not when a panel opens: Playwright waited for that load, and in CI, with its made-up clock, some
// of those waits ended in «Execution context was destroyed».
import { StandInServer, openDevice } from './hm-ui-server.js';

const serial = v =>
  JSON.parse(
    JSON.stringify(v, (k, x) =>
      typeof x === 'function'
        ? 'ƒ'
        : typeof x === 'symbol'
          ? String(x)
          : k === '_owner' || k === '_store'
            ? undefined
            : x,
    ),
  );

const hm = (window.hm = { caught: [], lists: null, panels: [], maxwOf, prefixedStorage, MAXW, StandInServer });

class TestPanel extends HomeManagerPanel {
  constructor() {
    super();
    this.mountOptions = {
      onError: (screen, e) => hm.caught.push(`${screen}: ${e && e.message}`),
      expose: lists => {
        hm.lists = serial(lists);
      },
    };
  }
}
customElements.define('homemanager-test', TestPanel);

/** Mounts a panel the way Home Assistant does: element, then hass, then narrow. Returns its index.
 * `world`: the home the interface receives (env.world: `{ home, ha, images }`, tests/hm-ui/demo-world.mjs); none,
 * an empty home. */
hm.open = ({ lang = 'en', dark = false, user = 'u1', narrow = false, world, join } = {}) => {
  const el = document.createElement('homemanager-test');
  if (world) el.mountOptions = { ...el.mountOptions, world };
  if (join) el.mountOptions = { ...el.mountOptions, join };
  document.getElementById('slot').append(el);
  el.hass = { language: lang, locale: { language: lang }, themes: { darkMode: dark }, user: { id: user } };
  el.narrow = narrow;
  hm.panels.push(el);
  return hm.panels.length - 1;
};
/** The same panel with its home joined to the stand-in server (`hm.server`, one for every panel of the page), which
 * starts with the home of `world`. `drafts`: what is not saved is kept in this browser's IndexedDB. */
hm.openSaved = async ({ world, drafts = false, appVersion, user = 'u1', ...options }) => {
  hm.server ??= new StandInServer(world, '1.2.3');
  const device = await openDevice(hm.server, { appVersion, drafts: drafts ? browserDrafts(user) : undefined });
  (hm.devices ??= []).push(device);
  return hm.open({ ...options, user, join: device.join });
};
/** The panel as the integration registers it (`config`), with only what Home Assistant gives it: it opens and saves its
 * home by itself, through `hass.connection`, on the stand-in server of release `version`; `recorder`: its `past` and
 * `means`, for what is read as soon as it opens. */
hm.openReal = async ({
  world,
  version,
  config = { saving: true },
  lang = 'en',
  user = 'u1',
  admin = true,
  recorder = {},
}) => {
  Object.assign((hm.server ??= new StandInServer(world, version)), recorder);
  const connection = hm.server.connect();
  const el = document.createElement('homemanager-test');
  el.panel = { config };
  el.hass = {
    connection,
    callApi: (...asked) => hm.server.rest(connection, ...asked),
    states: hm.server.ha.states,
    language: lang,
    themes: { darkMode: false },
    user: { id: user, is_admin: admin },
  };
  document.getElementById('slot').append(el);
  hm.server.watchers.push(states => {
    el.hass = { ...el.hass, states };
  });
  (hm.devices ??= []).push({ connection, saves: () => connection.count('homemanager/app/home/save') });
  hm.panels.push(el);
  return hm.panels.length - 1;
};
hm.el = (k = 0) => hm.panels[k];
hm.root = (k = 0) => hm.panels[k].shadowRoot;
hm.api = (k = 0) => hm.panels[k].mounted.api;
/** The screen on view: the interface draws all six and hides the others. */
hm.screen = (k = 0) => [...hm.root(k).querySelectorAll('#root > .screen')].find(e => e.style.display !== 'none');
hm.ready = true;
