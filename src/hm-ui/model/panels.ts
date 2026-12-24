/**
 * Panels by type and own panels (docs/hm-ui-model.md, «Panels»): they replace the mockup's `PANS23`
 * and its one list of panels by kind. A type's panel serves every symbol of the type whose `panel` is `''`;
 * an own panel serves only the symbols that chose it. Pure functions on a home document: each returns a new
 * home and never edits the one it gets.
 */
import type { Block, HomeDocument, HomeSymbol, SymbolTypeId } from './schema.js';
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
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export const typeRef = (type: string): PanelRef => `type:${type}`;
export const ownRef = (id: string): PanelRef => `own:${id}`;

/** The panel a symbol opens: its own panel, else its type's. */
export const panelRefOf = (sym: HomeSymbol): PanelRef => (sym.panel ? ownRef(sym.panel) : typeRef(sym.type));

/** The blocks of a panel: a type's entry, else its template; an own panel's; Now's. Null for an unknown panel. */
export function panelView(home: HomeDocument, ref: PanelRef, template: (type: string) => Block[]): PanelView | null {
  if (ref === 'now') return { ref, kind: 'now', type: '', name: '', blocks: home.panels.now.blocks, template: false };
  if (ref.startsWith('type:')) {
    const type = ref.slice(5);
    const entry = home.panels.types[type as SymbolTypeId];
    return { ref, kind: 'type', type, name: '', blocks: entry ? entry.blocks : template(type), template: !entry };
  }
  const own = home.panels.own.find(p => p.id === ref.slice(4));
  return own ? { ref, kind: 'own', type: own.type, name: own.name, blocks: own.blocks, template: false } : null;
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
