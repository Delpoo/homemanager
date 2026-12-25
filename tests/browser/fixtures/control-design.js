// What HomeManager's server refuses of a design (custom_components/homemanager/control_design.py), for the stand-in
// servers of the tests. tests/fixtures/control-designs.json is checked against both.
const texts = list => Array.isArray(list) && list.every(x => typeof x === 'string');

/** Why the server would not store `design` on a control with these buttons, or null. */
export function designRefusal(design, buttons) {
  const { controls, canvas, tmpl } = design ?? {};
  if (!Array.isArray(controls) || controls.length > 64) return 'pieces';
  if (typeof canvas !== 'object' || canvas === null || Array.isArray(canvas)) return 'canvas';
  if (typeof tmpl !== 'string' || !/^([a-z][a-z0-9_-]{0,39})?$/.test(tmpl)) return 'template';
  const known = id => id === '' || buttons.includes(id);
  const taken = new Set();
  for (const piece of controls) {
    if (typeof piece?.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(piece.id)) return 'piece id';
    if (taken.has(piece.id)) return 'piece id twice';
    taken.add(piece.id);
    if (typeof piece.fn !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,39}$/.test(piece.fn)) return 'function';
    if ('buttons' in piece && !(texts(piece.buttons) && piece.buttons.every(known))) return 'button';
    if ('holdButton' in piece && !known(piece.holdButton)) return 'held button';
    const steps = piece.sequence ?? [];
    if (!Array.isArray(steps) || !steps.every(s => !('button' in s) || known(s.button))) return 'step';
  }
  return new TextEncoder().encode(JSON.stringify(design)).length > 64 * 1024 ? 'size' : null;
}
