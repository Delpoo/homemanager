import { mountHmUi, prefixedStorage, type Mounted, type MountOptions } from './host.js';

/** What Home Assistant gives a sidebar panel (only the parts the panel reads). */
export interface PanelHass {
  language?: string;
  locale?: { language?: string };
  themes?: { darkMode?: boolean };
  user?: { id?: string };
  /** The user's choice for HA's sidebar: «always_hidden» hides it also on a wide screen. */
  dockedSidebar?: string;
  /** Inside HA's phone app: when the app has a menu of its own, HA shows no menu button. */
  auth?: { external?: { config?: { hasSidebar?: boolean } } };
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
  private readonly shadow = this.attachShadow({ mode: 'open' });
  private mounted?: Mounted;
  private _hass?: PanelHass;
  private _narrow = false;

  set hass(hass: PanelHass) {
    this._hass = hass;
    const saved = prefixedStorage(`hm-app:${hass.user?.id ?? ''}:`)?.getItem('theme');
    const theme = themeOf(hass, saved);
    if (this.dataset.theme !== theme) this.dataset.theme = theme;
    this.mounted?.setLang(langOf(hass));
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
    this.mount();
  }
  disconnectedCallback(): void {
    this.mounted?.unmount();
    this.mounted = undefined;
  }

  private mount(): void {
    if (this.mounted || !this.isConnected || !this._hass) return;
    this.mounted = mountHmUi(this.shadow, {
      lang: langOf(this._hass),
      userId: this._hass.user?.id ?? '',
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
