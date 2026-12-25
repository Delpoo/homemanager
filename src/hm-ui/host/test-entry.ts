// Tests only (tests/hm-ui/*.browser.spec.mjs): the bridge and the panel, with the hooks the real panel does not pass.
export { mountHmUi, maxwOf, prefixedStorage, retarget } from './host.js';
export { HomeManagerPanel, langOf, themeOf } from './panel-class.js';
export { browserDesignDrafts, browserDrafts } from './drafts.js';
export { MAXW } from 'hm-ui:app';
