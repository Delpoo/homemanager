/** A control's design as it is saved and compared (docs/hm-ui-model.md «Designs by control»). Pure functions. */
import type { MockDesign, MockPiece } from './ficha.js';
import { itemChanges, sameJson, type Named } from './json.js';

/** The design without what is the Editor's own: which piece is open (app-schema.md, «Interface state, never saved»). */
export const designDocument = (d: MockDesign): MockDesign => ({
  ...d,
  controls: d.controls.map(({ open: _open, ...piece }) => piece as MockPiece),
});

/** The design with the pieces that are open in `now` open: undoing an edit closes none. */
export const withOpen = (d: MockDesign, now: MockDesign): MockDesign => {
  const open = new Map(now.controls.filter(c => 'open' in c).map(c => [c.id, c.open]));
  return { ...d, controls: d.controls.map(c => (open.has(c.id) ? { ...c, open: open.get(c.id) } : c)) };
};

/** Whether two designs are the same to save. */
export const sameDesign = (a: MockDesign, b: MockDesign): boolean =>
  a === b || sameJson(designDocument(a), designDocument(b));

/** One place of a design that differs. */
export interface DesignChange {
  /** `design`: what is neither a piece nor the canvas (the template it is a version of). */
  part: 'piece' | 'canvas' | 'design';
  /** The piece's id; '' for the order of the pieces and for the other parts. */
  id: string;
  /** The piece's name, '' while it shows its function's. */
  name: string;
  how: 'added' | 'removed' | 'changed';
}

/** What differs between two designs. Empty exactly when both are the same to save. */
export function designChanges(from: MockDesign, to: MockDesign): DesignChange[] {
  const [a, b] = [designDocument(from), designDocument(to)];
  const out: DesignChange[] = itemChanges(a.controls as Named[], b.controls as Named[]).map(c => ({
    part: 'piece',
    ...c,
  }));
  if (!sameJson(a.canvas, b.canvas)) out.push({ part: 'canvas', id: '', name: '', how: 'changed' });
  const rest = (d: MockDesign) => ({ ...d, controls: 0, canvas: 0 });
  if (!sameJson(rest(a), rest(b))) out.push({ part: 'design', id: '', name: '', how: 'changed' });
  return out;
}
