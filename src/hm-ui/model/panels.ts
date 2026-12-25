/**
 * Panels by type and own panels (docs/hm-ui-model.md, «Panels»): they replace the mockup's `PANS23`
 * and its one list of panels by kind. A type's panel serves every symbol of the type whose `panel` is `''`;
 * an own panel serves only the symbols that chose it. Pure functions on a home document: each returns a new
 * home and never edits the one it gets.
 *
 * It also holds the product's template panels as document blocks (`panelTemplate`) and the two ways between a
 * document's block and the one the Panels screen draws (`screenBlock`, `docBlock`, `homeWithPanels`).
 */
import type {
  Block,
  BlockType,
  HomeDocument,
  HomeSymbol,
  ShortcutAction,
  SourceRef,
  SymbolTypeId,
  TimerShortcut,
} from './schema.js';
import { FIELD_DEFAULTS } from './schema.js';
import { refOf } from './ficha.js';
import { randomId, slugId, uniqueId, type Random } from './ids.js';

/** A panel: `now`, `type:<type>` (the type's) or `own:<id>` (an own panel). */
export type PanelRef = 'now' | `type:${string}` | `own:${string}`;

export interface PanelView {
  ref: PanelRef;
  kind: 'now' | 'type' | 'own';
  /** The symbol type it serves ('' for Now). */
  type: string;
  /** An own panel's name (`''` = the symbol's name); '' otherwise. */
  name: string;
  blocks: Block[];
  /** True while a type's panel is its template (no entry in `panels.types`). */
  template: boolean;
  /** How the Panels screen reads and writes blocks: the parts cannot import a module, so each view brings it. */
  screen: typeof PANEL_SCREEN;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export const typeRef = (type: string): PanelRef => `type:${type}`;
export const ownRef = (id: string): PanelRef => `own:${id}`;

/** The panel a symbol opens: its own panel, else its type's. */
export const panelRefOf = (sym: HomeSymbol): PanelRef => (sym.panel ? ownRef(sym.panel) : typeRef(sym.type));

/** The blocks of a panel: a type's entry, else its template; an own panel's; Now's. Null for an unknown panel. */
export function panelView(home: HomeDocument, ref: PanelRef, template: (type: string) => Block[]): PanelView | null {
  const screen = PANEL_SCREEN;
  if (ref === 'now')
    return { ref, kind: 'now', type: '', name: '', blocks: home.panels.now.blocks, template: false, screen };
  if (ref.startsWith('type:')) {
    const type = ref.slice(5);
    const entry = home.panels.types[type as SymbolTypeId];
    return {
      ref,
      kind: 'type',
      type,
      name: '',
      blocks: entry ? entry.blocks : template(type),
      template: !entry,
      screen,
    };
  }
  const own = home.panels.own.find(p => p.id === ref.slice(4));
  return own ? { ref, kind: 'own', type: own.type, name: own.name, blocks: own.blocks, template: false, screen } : null;
}

/** The home with a panel's blocks set (a type's panel gets its entry, so it is no longer the template). */
export function setPanelBlocks(home: HomeDocument, ref: PanelRef, blocks: Block[]): HomeDocument {
  const panels = { ...home.panels };
  if (ref === 'now') panels.now = { ...panels.now, blocks };
  else if (ref.startsWith('type:')) panels.types = { ...panels.types, [ref.slice(5)]: { blocks } };
  else panels.own = panels.own.map(p => (p.id === ref.slice(4) ? { ...p, blocks } : p));
  return { ...home, panels };
}

/** «Símbolos con este panel» (m:8958): the symbols that open this panel, in the home's order. */
export function symbolsWithPanel(home: HomeDocument, ref: PanelRef): HomeSymbol[] {
  if (ref === 'now') return [];
  if (ref.startsWith('type:')) return home.symbols.filter(s => s.type === ref.slice(5) && !s.panel);
  return home.symbols.filter(s => s.panel === ref.slice(4));
}

/** The list of «Usar en otro símbolo»: symbols of the same type that open another panel. */
export function symbolsFreeFor(home: HomeDocument, ref: PanelRef): HomeSymbol[] {
  const view = ref === 'now' ? null : panelView(home, ref, () => []);
  if (!view) return [];
  const users = new Set(symbolsWithPanel(home, ref).map(s => s.id));
  return home.symbols.filter(s => s.type === view.type && !users.has(s.id));
}

const setSymbolPanel = (home: HomeDocument, id: string, panel: string): HomeDocument => ({
  ...home,
  symbols: home.symbols.map(s => (s.id === id ? { ...s, panel } : s)),
});

/**
 * «Que tenga su propio panel» (m:8959): the symbol gets an own panel, a copy of the one it opens now, named ''
 * (it shows the symbol's name). A template's block keeps its `t-` id (and so its default title); a block added
 * from the catalogue gets a new `b-` id, so `b-` ids stay unique in the home. Returns the new home and the own
 * panel's id; a symbol that already has its own panel keeps it.
 */
export function giveOwnPanel(
  home: HomeDocument,
  symbolId: string,
  template: (type: string) => Block[],
  random: Random = Math.random,
): { home: HomeDocument; id: string } {
  const sym = home.symbols.find(s => s.id === symbolId);
  if (!sym) return { home, id: '' };
  if (sym.panel) return { home, id: sym.panel };
  const view = panelView(home, typeRef(sym.type), template);
  const id = uniqueId(
    slugId(sym.id, 'panel'),
    home.panels.own.map(p => p.id),
  );
  const taken = blockIds(home);
  const blocks = clone(view ? view.blocks : []).map(b => {
    if (!b.id.startsWith('b-')) return b;
    const nid = randomId('b', taken, random);
    taken.push(nid);
    return { ...b, id: nid };
  });
  const own = { id, name: '', type: sym.type, blocks };
  const next = { ...home, panels: { ...home.panels, own: [...home.panels.own, own] } };
  return { home: setSymbolPanel(next, symbolId, id), id };
}

/**
 * «Usar en otro símbolo»: the symbol opens this panel: `type:<its type>` makes it use its type's panel
 * again, `own:<id>` an own panel of its type. Null when the panel is not of the symbol's type (an own panel
 * serves one type, m:8960).
 */
export function useOn(home: HomeDocument, symbolId: string, ref: PanelRef): HomeDocument | null {
  const sym = home.symbols.find(s => s.id === symbolId);
  if (!sym || ref === 'now') return null;
  if (ref.startsWith('type:')) return ref.slice(5) === sym.type ? setSymbolPanel(home, symbolId, '') : null;
  const own = home.panels.own.find(p => p.id === ref.slice(4));
  return own && own.type === sym.type ? setSymbolPanel(home, symbolId, own.id) : null;
}

/**
 * «Volver a como venía» (m:8963): a type's panel goes back to its template (its entry leaves `panels.types`);
 * an own panel's blocks become its type's template; Now's become Now's template.
 */
export function resetPanel(home: HomeDocument, ref: PanelRef, template: (type: string) => Block[]): HomeDocument {
  if (ref === 'now') return setPanelBlocks(home, ref, clone(template('now')));
  if (ref.startsWith('type:')) {
    const types = { ...home.panels.types };
    delete types[ref.slice(5) as SymbolTypeId];
    return { ...home, panels: { ...home.panels, types } };
  }
  const own = home.panels.own.find(p => p.id === ref.slice(4));
  return own ? setPanelBlocks(home, ref, clone(template(own.type))) : home;
}

/** Every block id of the home, for a new block id unique in the home (`blockIdFor`). */
export function blockIds(home: HomeDocument): string[] {
  const out = home.panels.now.blocks.map(b => b.id);
  for (const t of Object.values(home.panels.types)) if (t) out.push(...t.blocks.map(b => b.id));
  for (const p of home.panels.own) out.push(...p.blocks.map(b => b.id));
  return out;
}

// —— The product's template panels (template19, m:8688) ————————————————————————————————————————————

/** A text in the interface's two languages, [Spanish, English]. */
export type Pair = [string, string];
export type Lang = 'es' | 'en';

/** «No source yet»: what a new block has until the user picks one. `validateHome` refuses it and says where. */
const NO_SOURCE: SourceRef = { entity: '', attribute: '' };

/** The fields each type of block starts with, but the common ones. */
const BLOCK_START: Readonly<Record<BlockType, object>> = {
  hero: { scene: 'window', source: null, read: null, ...FIELD_DEFAULTS.blocks.hero },
  tiles: { items: [] },
  chart: { source: NO_SOURCE, period: '24h', style: 'line', color: '#4F7A5A' },
  energy: { source: NO_SOURCE },
  controls: { symbol: '', control: '', mode: 'full', keys: null, names: {}, icons: {}, icon: '' },
  switches: { items: [] },
  alerts: { scope: 'all', space: '', max: 3 },
  on: { space: '', allOff: true },
  shortcuts: { items: [] },
  autos: { switches: true },
  timers: { shortcuts: [], other: true },
  readings: { symbol: '', open: false },
  log: { symbol: '' },
};

/** A new block of a type: its title is '' (the default one) and its fields are the type's own start. */
export const newBlock = (id: string, type: BlockType, fields: object = {}): Block =>
  clone({ id, type, title: '', size: 'full', show: true, ...BLOCK_START[type], ...fields }) as Block;

/** A template's block with its default title, and the default name of each of its items, in both languages. */
interface TemplateBlock {
  block: Block;
  title: Pair;
  names: Pair[];
}
const tpl = (type: BlockType, title: Pair, fields: object = {}, names: Pair[] = []): TemplateBlock => ({
  block: newBlock(`t-${type}`, type, fields),
  title,
  names,
});
const reading = (id: string): SourceRef => ({ reading: id });
const tile = (id: string) => ({ name: '', source: reading(id), sub: null });
const toggle = (id: string, icon: string) => ({ name: '', source: reading(id), icon });

const TEMPLATES: Readonly<Partial<Record<string, readonly TemplateBlock[]>>> = {
  // no `energy`: the document wants its entity, and the product knows no home's; the values and the shortcuts
  // start with none for the same reason
  now: [
    tpl('alerts', ['Alertas', 'Alerts']),
    tpl('tiles', ['Clima', 'Climate']),
    tpl('on', ['Prendido ahora', 'On now']),
    tpl('autos', ['Automatizaciones', 'Automations']),
    tpl('timers', ['Temporizadores', 'Timers']),
    tpl('shortcuts', ['Accesos', 'Shortcuts']),
  ],
  purifier: [
    tpl('hero', ['Aire', 'Air'], { scene: 'purifier' }),
    tpl('controls', ['Control', 'Control']),
    tpl('tiles', ['Lecturas', 'Readings'], { items: ['temperature', 'humidity', 'filter_life_remaining'].map(tile) }, [
      ['Temperatura', 'Temperature'],
      ['Humedad', 'Humidity'],
      ['Filtro', 'Filter'],
    ]),
    tpl(
      'switches',
      ['Ajustes del aparato', 'Device settings'],
      {
        items: [
          toggle('uv', 'sun'),
          toggle('child_lock', 'lock'),
          toggle('display', 'screen'),
          toggle('buzzer', 'volume'),
        ],
      },
      [
        ['Luz UV', 'UV light'],
        ['Bloqueo infantil', 'Child lock'],
        ['Pantalla', 'Display'],
        ['Sonido', 'Sound'],
      ],
    ),
    tpl('chart', ['PM2,5 · 24 h', 'PM2.5 · 24 h'], { source: reading('pm25'), color: '#3E9C9C' }),
  ],
  fan: [
    tpl('hero', ['Ventilador', 'Fan'], { scene: 'fan' }),
    tpl('controls', ['Control', 'Control']),
    tpl('chart', ['Encendido · 7 días', 'On time · 7 days'], {
      source: reading('state'),
      period: '7d',
      style: 'bars',
      color: '#3E9C9C',
    }),
  ],
  light: [
    tpl('hero', ['Luz', 'Light'], { scene: 'light' }),
    tpl('controls', ['Control', 'Control']),
    tpl('chart', ['Consumo · 24 h', 'Power · 24 h'], { source: reading('power'), color: '#D98B1F' }),
  ],
  ac: [
    tpl('hero', ['Aire', 'AC'], { scene: 'ac' }),
    tpl('controls', ['Control', 'Control']),
    tpl('tiles', ['Adentro', 'Inside'], { items: ['temperature', 'humidity'].map(tile) }, [
      ['Temperatura', 'Temperature'],
      ['Humedad', 'Humidity'],
    ]),
    tpl('chart', ['Temperatura · 24 h', 'Temperature · 24 h'], { source: reading('temperature'), color: '#3F7FBF' }),
  ],
  cover: [
    tpl('hero', ['Ventana', 'Window'], { scene: 'window', win: 'curtains' }),
    tpl('controls', ['Control', 'Control']),
    tpl('tiles', ['Lecturas', 'Readings'], { items: ['illuminance', 'battery'].map(tile) }, [
      ['Luz en la ventana', 'Light at the window'],
      ['Batería', 'Battery'],
    ]),
  ],
  plant: [
    tpl('hero', ['Planta', 'Plant'], { scene: 'plant' }),
    tpl('tiles', ['Lecturas', 'Readings'], { items: ['moisture', 'temperature'].map(tile) }, [
      ['Humedad de la tierra', 'Soil moisture'],
      ['Temperatura', 'Temperature'],
    ]),
    tpl('chart', ['Humedad · 7 días', 'Moisture · 7 days'], {
      source: reading('moisture'),
      period: '7d',
      color: '#4F8A4C',
    }),
  ],
};

/**
 * The product's template panel as document blocks, `now` for Now: the `Product.panelTemplate` of the interface.
 * `[]` for a type the interface has no panel of yet (their templates come in stage 4).
 */
export const panelTemplate = (type: string): Block[] => clone((TEMPLATES[type] || []).map(t => t.block));

// —— A document's block ↔ the one the Panels screen draws ————————————————————————————————————————

/** A title or a name: a pair is one nobody typed (shown in the viewer's language), a string what the user typed. */
export type ScreenText = string | Pair;

/**
 * A block as the Panels screen draws it (the mockup's `nb()`: `src`, `ctl`, `act`, `quick`…). `kept` is what the
 * screen does not draw: the document's block, whole, and the title and names it showed. An item that comes from
 * the document says which one it was in `at`. `docBlock` gives back the document's own value of everything the
 * user did not change.
 */
export interface ScreenBlock {
  id: string;
  type: BlockType;
  title: ScreenText;
  size: Block['size'];
  show: boolean;
  kept: { doc: Block; title: Pair; names: Pair[] };
  [field: string]: any;
}

const pair = (text: string): Pair => [text, text];

/** A source as the screen names it: its reading or its entity (an attribute stays in the document's block). */
const screenSource = (r: SourceRef | null | undefined): string => (r ? ('reading' in r ? r.reading : r.entity) : '');
const docSource = (src: unknown, was: SourceRef | null | undefined): SourceRef | null => {
  const text = String(src || '');
  if (was !== undefined && screenSource(was) === text) return was;
  return text ? refOf(text) : null;
};

/** A shortcut's action as the screen's picker names it (ACTS20, m:8763): `scene:x`, `key:<symbol>:<key>`… */
export function screenAction(a: ShortcutAction): string {
  if (a.do === 'scene') return 'scene:' + a.entity.replace(/^scene\./, '');
  if (a.do === 'automation') return 'auto:' + a.entity.replace(/^automation\./, '');
  if (a.do === 'open') return 'open:' + a.symbol;
  if (a.do === 'key') return `key:${a.symbol}:${a.key}`;
  return a.do === 'service' ? `svc:${a.entity}:${a.service}` : '';
}
/**
 * The way back. `was` is the action the shortcut had: the same text gives it back whole (a service keeps its
 * values). No action gives `{ do: '' }`, which `validateHome` refuses: the document has no shortcut without one.
 */
export function docAction(act: unknown, was?: ShortcutAction): ShortcutAction {
  const text = String(act || '');
  if (was && screenAction(was) === text) return was;
  const [kind, a = '', b = ''] = text.split(':');
  if (kind === 'scene') return { do: 'scene', entity: 'scene.' + a };
  if (kind === 'auto') return { do: 'automation', entity: 'automation.' + a };
  if (kind === 'open') return { do: 'open', symbol: a };
  if (kind === 'key') return { do: 'key', symbol: a, key: b };
  if (kind === 'svc') return { do: 'service', entity: a, service: b, data: {} };
  return { do: '' } as unknown as ShortcutAction;
}

/**
 * `next` (what the screen shows of a list now) with what it did not show of the list as it was, each back after the
 * item it followed. `origin` says which item is which.
 */
export function keepHidden<T>(
  was: readonly T[],
  shown: (item: T) => boolean,
  next: readonly T[],
  origin: (item: T) => unknown = item => item,
): T[] {
  const out = [...next];
  was.forEach((item, i) => {
    if (shown(item)) return;
    let at = 0;
    for (let j = i - 1; j >= 0 && !at; j--) at = out.findIndex(x => origin(x) === origin(was[j])) + 1;
    out.splice(at, 0, item);
  });
  return out;
}

/**
 * A document's block as the screen draws it. `panel` is the type its panel serves (`now` for Now): a block with the
 * id of one of that template's shows the template's title and names where its own are ''. `catalogue`: the name of
 * its type in the block catalogue, the title of any other.
 */
export function screenBlock(doc: Block, panel: string, catalogue: Pair = ['', '']): ScreenBlock {
  const t = TEMPLATES[panel]?.find(x => x.block.id === doc.id && x.block.type === doc.type);
  const items = (b: Block) => ('items' in b ? (b.items as { name: string; source?: SourceRef }[]) : []);
  const nameOf = (it: { name: string; source?: SourceRef }): Pair => {
    const i = it.name || !t ? -1 : items(t.block).findIndex(x => same(x.source, it.source));
    return i < 0 ? pair(it.name) : t!.names[i];
  };
  const title = doc.title ? pair(doc.title) : t ? t.title : catalogue;
  const names = items(doc).map(nameOf);
  const { id, type, size, show } = doc;
  return { id, type, title, size, show, ...screenFields(doc, names), kept: { doc, title, names } };
}

function screenFields(d: Block, names: Pair[]): Record<string, unknown> {
  switch (d.type) {
    case 'hero': {
      const { scene, win, winSide, land, time, fabric } = d;
      return { scene, src: screenSource(d.source), read: screenSource(d.read), win, winSide, land, time, fabric };
    }
    case 'tiles':
      return {
        items: d.items.map((it, at) => ({
          name: names[at],
          src: screenSource(it.source),
          sub: screenSource(it.sub),
          at,
        })),
      };
    case 'chart':
      return { src: screenSource(d.source), period: d.period, style: d.style, color: d.color };
    case 'energy':
      return { src: screenSource(d.source) };
    case 'controls': {
      const { mode, keys, names: keyNames, icons, icon } = d;
      return { ctl: d.symbol || d.control, mode, keys, names: keyNames, icons, icon };
    }
    case 'switches':
      return { items: d.items.map((it, at) => ({ name: names[at], src: screenSource(it.source), icon: it.icon, at })) };
    case 'alerts':
      return { scope: d.scope, room: d.space, max: d.max };
    case 'on':
      return { room: d.space, allOff: d.allOff };
    case 'shortcuts':
      return { items: d.items.map((it, at) => ({ name: names[at], icon: it.icon, act: screenAction(it.action), at })) };
    case 'autos':
      return { sw: d.switches };
    case 'timers':
      // the screen draws only keys: `docBlock` puts the services back in their place
      return {
        quick: d.shortcuts.flatMap(({ minutes: min, action: a }, at) =>
          a.do === 'key' ? [{ min, dev: a.symbol, key: a.key, at }] : [],
        ),
        other: d.other,
      };
    case 'readings':
      return { dev: d.symbol, openList: d.open };
    case 'log':
      return { dev: d.symbol };
  }
}

/** A name as the document keeps it: the one it had, unless the user typed another. */
function docText(text: ScreenText, lang: Lang, was?: string, shown?: Pair): string {
  const now = Array.isArray(text) ? text[lang === 'en' ? 1 : 0] : String(text ?? '');
  if (was === undefined || shown === undefined) return now;
  return Array.isArray(text) || now === shown[lang === 'en' ? 1 : 0] ? was : now;
}

/**
 * The way back: the document's block of a screen's one. Everything the user did not change is the document's own
 * value, so an untouched block is the very block it came from. `lang`: the viewer's language, for the name of an
 * item added on the screen («New value»). What the user has not finished (a value with no source, a shortcut with
 * no action) goes as it is: `validateHome` refuses it and says where, so nothing is dropped unseen.
 */
export function docBlock(b: ScreenBlock, lang: Lang): Block {
  const { doc, title } = b.kept;
  const next = {
    ...doc,
    title: docText(b.title, lang, doc.title, title),
    size: b.size,
    show: b.show,
    ...docFields(b, lang),
  } as Block;
  return same(next, doc) ? doc : next;
}

function docFields(b: ScreenBlock, lang: Lang): object {
  const { doc: d, names } = b.kept;
  /** The items, each written over the one it came from. */
  const items = <T extends { name: string }>(was: readonly T[], write: (it: Record<string, any>, w?: T) => object) =>
    (b.items as Record<string, any>[]).map(it => ({
      ...was[it.at],
      name: docText(it.name, lang, was[it.at]?.name, names[it.at]),
      ...write(it, was[it.at]),
    }));
  switch (d.type) {
    case 'hero': {
      const { scene, win, winSide, land, time, fabric } = b;
      const source = docSource(b.src, d.source);
      return { scene, source, read: docSource(b.read, d.read), win, winSide, land, time, fabric };
    }
    case 'tiles':
      return {
        items: items(d.items, (it, w) => ({
          source: docSource(it.src, w?.source) || NO_SOURCE,
          sub: docSource(it.sub, w?.sub),
        })),
      };
    case 'chart':
      return { source: docSource(b.src, d.source) || NO_SOURCE, period: b.period, style: b.style, color: b.color };
    case 'energy':
      return { source: docSource(b.src, d.source) || NO_SOURCE };
    case 'controls': {
      const { ctl, mode, keys, names: keyNames, icons, icon } = b;
      // a control's id has its kind before a colon (`ir:x`), which no symbol's id has
      const control = ctl.includes(':') ? ctl : '';
      return { symbol: control ? '' : ctl, control, mode, keys, names: keyNames, icons, icon };
    }
    case 'switches':
      return {
        items: items(d.items, (it, w) => ({ source: docSource(it.src, w?.source) || NO_SOURCE, icon: it.icon })),
      };
    case 'alerts':
      return { scope: b.scope, space: b.room, max: b.max };
    case 'on':
      return { space: b.room, allOff: b.allOff };
    case 'shortcuts':
      return { items: items(d.items, (it, w) => ({ icon: it.icon, action: docAction(it.act, w?.action) })) };
    case 'autos':
      return { switches: b.sw };
    case 'timers': {
      type Timer = { at?: number; to: TimerShortcut };
      const was = d.shortcuts.map((to, at): Timer => ({ at, to }));
      const next = (b.quick as Record<string, any>[]).map(({ at, min: minutes, dev: symbol, key }): Timer => {
        const w = was[at]?.to;
        const kept = w && w.action.do === 'key' && w.action.symbol === symbol && w.action.key === key;
        return { at, to: { ...w, minutes, action: kept ? w.action : { do: 'key', symbol, key } } };
      });
      const all = keepHidden(
        was,
        t => t.to.action.do === 'key',
        next,
        t => t.at,
      );
      return { shortcuts: all.map(t => t.to), other: b.other };
    }
    case 'readings':
      return { symbol: b.dev, open: b.openList };
    case 'log':
      return { symbol: b.dev };
  }
}

/**
 * The home with the panels as the screen has them, `[ref, blocks]` each: what the save sends. The home itself when
 * nothing changed. A type's panel that is the template again leaves `panels.types` («Volver a como venía», m:8963);
 * one that never had an entry gets it only once it differs from the template.
 */
export function homeWithPanels(
  home: HomeDocument,
  panels: Iterable<readonly [PanelRef, readonly ScreenBlock[]]>,
  lang: Lang,
): HomeDocument {
  let out = home;
  for (const [ref, list] of panels) {
    const view = panelView(out, ref, panelTemplate);
    const blocks = list.map(b => docBlock(b, lang));
    if (!view || same(blocks, view.blocks)) continue;
    const back = view.kind === 'type' && same(blocks, panelTemplate(view.type));
    out = back ? resetPanel(out, ref, panelTemplate) : setPanelBlocks(out, ref, blocks);
  }
  return out;
}

/** What the Panels screen (`parts/08-paneles.js`) uses of this module, by way of `panel(ref).screen`. */
export const PANEL_SCREEN = { panelTemplate, newBlock, screenBlock, docBlock, keepHidden, homeWithPanels } as const;
