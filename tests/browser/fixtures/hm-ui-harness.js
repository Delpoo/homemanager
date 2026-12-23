// The HomeManager panel (src/hm-ui) as Home Assistant mounts it, with the hooks the tests read:
// screens that failed to draw (onError) and the product lists (expose).
import { HomeManagerPanel, maxwOf, prefixedStorage, MAXW } from '/.work/hm-ui/test-entry.js';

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

const hm = (window.hm = { caught: [], lists: null, panels: [], maxwOf, prefixedStorage, MAXW });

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
hm.open = ({ lang = 'en', dark = false, user = 'u1', narrow = false, world } = {}) => {
  const el = document.createElement('homemanager-test');
  if (world) el.mountOptions = { ...el.mountOptions, world };
  document.getElementById('slot').append(el);
  el.hass = { language: lang, locale: { language: lang }, themes: { darkMode: dark }, user: { id: user } };
  el.narrow = narrow;
  hm.panels.push(el);
  return hm.panels.length - 1;
};
hm.el = (k = 0) => hm.panels[k];
hm.root = (k = 0) => hm.panels[k].shadowRoot;
hm.api = (k = 0) => hm.panels[k].mounted.api;
/** The screen on view: the interface draws all six and hides the others. */
hm.screen = (k = 0) => [...hm.root(k).querySelectorAll('#root > .screen')].find(e => e.style.display !== 'none');
hm.ready = true;
