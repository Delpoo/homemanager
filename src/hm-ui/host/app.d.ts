// The interface module the build assembles from src/hm-ui (scripts/hm-ui-assemble.mjs, scripts/build.mjs).
declare module 'hm-ui:app' {
  export interface HmApi {
    draw(): void;
    go(id: string): void;
    goBase(id: string, root?: boolean): void;
    /** Opens a screen from its start, with no steps to go back to. */
    tab(id: string): void;
    screen(): string;
    setLang(lang: 'es' | 'en'): void;
    recover(): void;
    /** How many steps Back can take inside the interface. */
    navDepth(): number;
    /** One step back inside the interface (it may ask first, if there are unsaved changes). */
    back(): void;
    unmount(): void;
  }
  export interface HmEnv {
    React: unknown;
    ReactDOM: unknown;
    htm: unknown;
    document: unknown;
    window: unknown;
    location: unknown;
    history: unknown;
    localStorage: Storage | undefined;
    lang: 'es' | 'en';
    /** The home the interface shows (contract C1); missing: an empty home. */
    world?: import('../model/model.js').World;
    /** Builds the interface's model of the home, once the product tables are known. */
    createModel: typeof import('../model/model.js').createModel;
    /** Joins the home with its saving (`joinHome`), once the product tables are known; instead of `world`. */
    join?(model: import('../model/model.js').ModelOptions): import('./join.js').Joined;
    /** What the editor of automations offers of the home, and how it writes one for Home Assistant. */
    automations: typeof import('../model/automation-catalog.js') & typeof import('../model/automation-draft.js');
    /** A screen that failed to draw: the others go on. */
    onError?(screen: string, error: unknown): void;
    /** Tests only: receives the program's product lists. */
    expose?(lists: Record<string, unknown>): void;
  }
  export function start(env: HmEnv): HmApi;
  /** styles.css rewritten for the shadow root (scripts/hm-ui-css.mjs). */
  export const CSS: string;
  /** frame.html: the top bar, #root and the toast. */
  export const FRAME: string;
  /** The max-width thresholds the stylesheet tests on .hm-doc[data-maxw]. */
  export const MAXW: number[];
}
