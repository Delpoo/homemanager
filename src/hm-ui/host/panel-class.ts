import { VERSION } from '../../version.js';
import { createAdapter, type HmAdapter } from '../adapter/index.js';
import type { WorldHa } from '../model/model.js';
import { browserDesignDrafts, browserDrafts } from './drafts.js';
import { mountHmUi, prefixedStorage, type Mounted, type MountOptions } from './host.js';
import { joinHome, type Joined, type JoinOptions } from './join.js';

/** What Home Assistant gives a sidebar panel (only the parts the panel reads). */
export interface PanelHass {
  language?: string;
  locale?: { language?: string };
  themes?: { darkMode?: boolean };
  user?: { id?: string; is_admin?: boolean };
  states?: WorldHa['states'];
  connection?: JoinOptions['connection'];
  callApi?: JoinOptions['api'];
  /** The user's choice for HA's sidebar: «always_hidden» hides it also on a wide screen. */
  dockedSidebar?: string;
  /** Inside HA's phone app: when the app has a menu of its own, HA shows no menu button. */
  auth?: { external?: { config?: { hasSidebar?: boolean } } };
}

/** What the integration registered the panel with (`panel_custom`); Home Assistant sets it before `hass`. */
export interface PanelInfo {
  /**
   * `saving`: open the server's home and save it. HomeManager does not ask for it yet, so in Home Assistant the panel
   * reads and writes nothing; the tests do, over a stand-in server. `orders`: also send what is asked of the devices of
   * that home. It is apart, so that saving a home some day does not come with moving what is in it.
   */
  config?: { saving?: boolean; orders?: boolean } | null;
}

/** Whether the panel shows the button that opens HA's sidebar: when HA's own pages show theirs (its ha-menu-button). */
export const wantsMenu = (hass: PanelHass | undefined, narrow: boolean): boolean =>
  (narrow || hass?.dockedSidebar === 'always_hidden') && !hass?.auth?.external?.config?.hasSidebar;

const MENU =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';

/** Home Assistant's language: Spanish when it starts with «es», English for any other. */
export const langOf = (hass: PanelHass): 'es' | 'en' =>
  (hass.locale?.language ?? hass.language ?? 'en').toLowerCase().startsWith('es') ? 'es' : 'en';

/** The theme: what this browser chose for HomeManager (Ajustes › Apariencia), or Home Assistant's. Always explicit. */
export function themeOf(hass: PanelHass, saved: string | null | undefined): 'light' | 'dark' {
  if (saved === 'light' || saved === 'dark') return saved;
  return hass.themes?.darkMode ? 'dark' : 'light';
}

/** The HomeManager sidebar panel. */
export class HomeManagerPanel extends HTMLElement {
  protected mountOptions: Partial<MountOptions> = {};
  panel?: PanelInfo;
  private readonly shadow = this.attachShadow({ mode: 'open' });
  private mounted?: Mounted;
  private adapter?: HmAdapter;
  private joined?: Joined;
  private _hass?: PanelHass;
  private _narrow = false;

  set hass(hass: PanelHass) {
    this._hass = hass;
    const saved = prefixedStorage(`hm-app:${hass.user?.id ?? ''}:`)?.getItem('theme');
    const theme = themeOf(hass, saved);
    if (this.dataset.theme !== theme) this.dataset.theme = theme;
    this.mounted?.setLang(langOf(hass));
    if (hass.states) this.adapter?.setStates(hass.states);
    this.mount();
    this.paintMenu();
  }
  get hass(): PanelHass | undefined {
    return this._hass;
  }
  set narrow(v: boolean) {
    this._narrow = !!v;
    this.paintMenu();
  }

  connectedCallback(): void {
    if (!this.dataset.theme) this.dataset.theme = 'light';
    window.addEventListener('pagehide', this.onClose);
    document.addEventListener('visibilitychange', this.onHide);
    this.mount();
  }
  disconnectedCallback(): void {
    window.removeEventListener('pagehide', this.onClose);
    document.removeEventListener('visibilitychange', this.onHide);
    // closing the joined home keeps what is not saved as a draft
    this.mounted?.unmount();
    this.adapter?.close();
    this.mounted = this.adapter = this.joined = undefined;
  }

  // The draft does not wait for its second when the page is being closed, nor when a phone puts it away
  private readonly onClose = (): void => this.joined?.leave();
  private readonly onHide = (): void => void this.joined?.flush();

  private mount(): void {
    if (this.mounted || this.adapter || !this.isConnected || !this._hass) return;
    const { connection } = this._hass;
    if (connection && this.panel?.config?.saving) void this.openHome(connection);
    else this.show();
  }

  /** Shows the server's home once it was read: an empty one in its place could be taken for the owner's. */
  private async openHome(connection: JoinOptions['connection']): Promise<void> {
    const { states, user } = this._hass!;
    const adapter = (this.adapter = createAdapter(connection, { states, admin: user?.is_admin }));
    await adapter.ready;
    // the panel was taken away meanwhile
    if (this.adapter !== adapter) return;
    const userId = user?.id ?? '';
    const drafts = browserDrafts(userId);
    const designDrafts = browserDesignDrafts(userId);
    const orders = this.panel?.config?.orders === true;
    // Home Assistant gives a new `hass` with each state: the one of now is asked
    const api: JoinOptions['api'] = this._hass!.callApi && ((...ask) => this._hass!.callApi!(...ask));
    const options = { connection, adapter, appVersion: VERSION, drafts, designDrafts, orders, api };
    this.show(model => (this.joined = joinHome({ ...options, model })));
  }

  private show(join?: MountOptions['join']): void {
    this.mounted = mountHmUi(this.shadow, {
      lang: langOf(this._hass!),
      userId: this._hass!.user?.id ?? '',
      ...(join && { join }),
      ...this.mountOptions,
    });
    this.paintMenu();
  }

  /** On a phone, or when the user hid it for good, HA hides its sidebar: the panel offers the button that opens it. */
  private paintMenu(): void {
    const top = this.shadow.querySelector('.top');
    if (!top) return;
    let b = this.shadow.querySelector<HTMLButtonElement>('#ha-menu');
    if (!wantsMenu(this._hass, this._narrow)) {
      b?.remove();
      return;
    }
    if (b) return;
    b = document.createElement('button');
    b.type = 'button';
    b.id = 'ha-menu';
    b.className = 'tib';
    b.title = 'Home Assistant';
    b.setAttribute('aria-label', 'Home Assistant');
    b.innerHTML = MENU;
    b.addEventListener('click', () =>
      this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true })),
    );
    top.prepend(b);
  }
}
