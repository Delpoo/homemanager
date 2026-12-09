// Fixes the program makes to the mockup's own code, each with its row in the port's list of differences.
// scripts/ui-fork.mjs applies them to the mockup's main script. The private side-by-side comparison applies the same
// list to the mockup it shows, so the two keep comparing after each fix.
// Each entry: { from, to, why, after? }. `from` must appear once in the mockup (once after `after`, when given).
export const ARREGLOS = [
  {
    from: "cpview: s.via === 'ha' ? 'absolute' : 'remote'",
    to: "cpview: 'remote'",
    why: 'Devices19: un control de HA abre su página',
  },
  {
    from: "onClick=${() => go2('emitters')}",
    to: "onClick=${() => go2('', { cpOpen: 'devices' })}",
    why: '«Equipos» de ¿Respondió? abre Controles con Equipos abierto',
  },
  {
    from: "const [open, setOpen] = useState('learned');",
    to: "const [open, setOpen] = useState(x.s.cpOpen || 'learned');\n  useEffect(() => { if (x.s.cpOpen) x.set({ cpOpen: '' }); }, []);",
    why: 'ControlesHome20 abre el módulo pedido y lo olvida',
    after: 'function ControlesHome20(',
  },
  // The frame says these two names in Spanish only, and calls the gear «Configuración» while its screen is
  // «Ajustes». The program says them in the panel's language, with the screen's name.
  {
    from: "  $('#top-gear').setAttribute('aria-pressed', String(screen === 'ajustes'));",
    to: "  $('#top-gear').setAttribute('aria-pressed', String(screen === 'ajustes'));\n  for (const [id, es, en] of [['#top-edit', 'Editar el plano', 'Edit the plan'], ['#top-gear', 'Ajustes', 'Settings']]) {\n    $(id).title = lang === 'es' ? es : en;\n    $(id).setAttribute('aria-label', $(id).title);\n  }",
    why: 'el marco dice sus nombres en el idioma del panel',
  },
  // The same in the edit bar: undo, redo and discard were written in Spanish only.
  {
    from: "  top.classList.toggle('ctx-panel', c === 'panel');",
    to: "  top.classList.toggle('ctx-panel', c === 'panel');\n  for (const [k, es, en, keys] of [['undo', 'Deshacer', 'Undo', ' · Ctrl+Z'], ['redo', 'Rehacer', 'Redo', ' · Ctrl+Y']]) {\n    const b = top.querySelector(`[data-te=\"${k}\"]`);\n    if (b) {\n      b.setAttribute('aria-label', L19(es, en));\n      b.title = L19(es, en) + keys;\n    }\n  }\n  const discard = top.querySelector('[data-te=\"discard\"]');\n  if (discard) discard.textContent = L19('Descartar', 'Discard');",
    why: 'la barra de edición dice sus nombres en el idioma del panel',
  },
  // The buttons that only move around and change nothing were found by their Spanish names: in English, Back, Close,
  // Try and «Edit the button» counted as a change. «Open in Controls» was missing in both languages: it asked to
  // save the plan with nothing changed.
  {
    from: '[title="Volver"], [aria-label="Volver"], [aria-label="Cerrar"], [title="Editar el botón"], [title^="Probar"], [aria-label^="Probar"],',
    to: '[title="Volver"], [aria-label="Volver"], [aria-label="Cerrar"], [title="Editar el botón"], [title^="Probar"], [aria-label^="Probar"], [title="Back"], [aria-label="Back"], [aria-label="Close"], [title="Edit the button"], [title^="Try"], [aria-label^="Try"], [aria-label="Abrir en Controles"], [aria-label="Open in Controls"],',
    why: 'los botones que sólo llevan a otro lugar no cuentan como cambio, en los dos idiomas',
  },
  // Holding a finger on a button shows its name. A quick tap left the timer running: the name flashed half a second
  // later, and the next tap on a button with no name was lost (and so was Back of the phone, which presses the ‹).
  // Now every touch starts clean, lifting the finger stops the timer, and only a real hold eats its own tap.
  {
    from: "  document.addEventListener('pointerdown', e => {\n    if (e.pointerType === 'mouse') return;\n    const el = e.target.closest('[title]');\n    if (!el || !el.getAttribute('title')) return;\n    fired = false;\n",
    to: "  document.addEventListener('pointerdown', e => {\n    fired = false;\n    if (e.pointerType === 'mouse') return;\n    const el = e.target.closest('[title]');\n    if (!el || !el.getAttribute('title')) return;\n",
    why: 'mantener apretado: cada toque empieza de cero',
  },
  {
    from: "  ['pointerup', 'pointercancel', 'scroll'].forEach(ev => document.addEventListener(ev, () => setTimeout(hide, ev === 'pointerup' ? 900 : 0), true));",
    to: "  ['pointerup', 'pointercancel', 'scroll'].forEach(ev => document.addEventListener(ev, () => {\n    clearTimeout(timer);\n    if (ev !== 'pointerup') fired = false;\n    const b = bub;\n    if (b) setTimeout(() => { b.remove(); if (bub === b) bub = null; }, ev === 'pointerup' ? 900 : 0);\n  }, true));",
    why: 'mantener apretado: soltar el dedo para el reloj; el nombre sólo sale si se mantuvo',
  },
];

// The same list over any text that holds the mockup (the comparison serves the whole page): each `from` once.
export function applyArreglos(text) {
  for (const a of ARREGLOS) {
    const base = a.after ? text.indexOf(a.after) : 0;
    const at = text.indexOf(a.from, base);
    if (base < 0 || at < 0 || (!a.after && text.indexOf(a.from, at + 1) >= 0))
      throw new Error('arreglo must match once: ' + a.from.slice(0, 80));
    text = text.slice(0, at) + a.to + text.slice(at + a.from.length);
  }
  return text;
}
