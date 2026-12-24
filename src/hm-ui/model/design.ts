/** A control's design as it is saved and compared (docs/hm-ui-model.md «Designs by control»). Pure functions. */
import type { MockDesign } from './ficha.js';
import { sameJson } from './json.js';

/** The design without what is the Editor's own: which piece is open (app-schema.md, «Interface state, never saved»). */
export const designDocument = (d: MockDesign): MockDesign => ({
  ...d,
  controls: d.controls.map(({ open: _open, ...piece }) => piece as MockDesign['controls'][number]),
});

/** Whether two designs are the same to save. */
export const sameDesign = (a: MockDesign, b: MockDesign): boolean =>
  a === b || sameJson(designDocument(a), designDocument(b));
