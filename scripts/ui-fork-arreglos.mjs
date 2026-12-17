// Fixes the program makes to the mockup's own code, each with its row in the port's list of differences.
// scripts/ui-fork.mjs applies them to the mockup's main script (with in: 'ajustes', to the Ajustes script). The private side-by-side comparison applies the same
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
  // The name tip and the guide's card keep clear of the page's edges. In Home Assistant the page is the panel, not the
  // window (the sidebar is on its left): they keep clear of the panel's edges. On a page of its own (the mockup's)
  // document.documentElement is <html> and the box is the window, as before; in the panel it is the part of the panel
  // (.hm-doc) that is inside the window (its content may be taller).
  {
    from: "      bub.style.left = Math.max(8, Math.min(window.innerWidth - bw - 8, r.left + r.width / 2 - bw / 2)) + 'px';\n      bub.style.top = Math.max(8, r.top - bub.offsetHeight - 8) + 'px';",
    to: "      const d = document.documentElement, p = d.tagName === 'HTML' ? { left: 0, top: 0, right: innerWidth } : d.getBoundingClientRect(), B = { left: Math.max(0, p.left), top: Math.max(0, p.top), right: Math.min(innerWidth, p.right) };\n      bub.style.left = Math.max(B.left + 8, Math.min(B.right - bw - 8, r.left + r.width / 2 - bw / 2)) + 'px';\n      bub.style.top = Math.max(B.top + 8, r.top - bub.offsetHeight - 8) + 'px';",
    why: 'el globito del nombre queda dentro del panel',
  },
  {
    from: "    const r = el.getBoundingClientRect(), pad = 6;\n    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: Math.min(r.height, innerHeight - 40) + pad * 2 + 'px' });\n    const cw = Math.min(340, innerWidth - 24), below = r.bottom + 14 + 190 < innerHeight;\n    card.style.width = cw + 'px';\n    card.style.left = Math.max(12, Math.min(innerWidth - cw - 12, r.left + r.width / 2 - cw / 2)) + 'px';\n    card.style.top = (below ? Math.min(r.bottom + 14, innerHeight - 200) : Math.max(12, r.top - card.offsetHeight - 14)) + 'px';",
    to: "    const r = el.getBoundingClientRect(), pad = 6;\n    const d = document.documentElement, p = d.tagName === 'HTML' ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : d.getBoundingClientRect();\n    const B = { left: Math.max(0, p.left), top: Math.max(0, p.top), right: Math.min(innerWidth, p.right), bottom: Math.min(innerHeight, p.bottom) };\n    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: Math.min(r.height, B.bottom - B.top - 40) + pad * 2 + 'px' });\n    const cw = Math.min(340, B.right - B.left - 24), below = r.bottom + 14 + 190 < B.bottom;\n    card.style.width = cw + 'px';\n    card.style.left = Math.max(B.left + 12, Math.min(B.right - cw - 12, r.left + r.width / 2 - cw / 2)) + 'px';\n    card.style.top = (below ? Math.min(r.bottom + 14, B.bottom - 200) : Math.max(B.top + 12, r.top - card.offsetHeight - 14)) + 'px';",
    why: 'la tarjeta de la guía queda dentro del panel',
  },
  // The AC's four presets of the template were named in Spanish only: in English they read «Dormir», «Humedad»…
  // A preset made by the template carries both names and is shown in the panel's language; one the user named
  // (or added: «New», in the language of the moment) keeps its text.
  {
    from: "{ n: 'Dormir', ic: 'moon'",
    to: "{ n: ['Dormir', 'Sleep'], ic: 'moon'",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: "{ n: 'Humedad', ic: 'water'",
    to: "{ n: ['Humedad', 'Dehumidify'], ic: 'water'",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: "{ n: 'Ahorro', ic: 'leaf'",
    to: "{ n: ['Ahorro', 'Eco'], ic: 'leaf'",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: "{ n: 'Rápido', ic: 'flash'",
    to: "{ n: ['Rápido', 'Quick'], ic: 'flash'",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: "' «' + pg.n + '» · ' + presetSummary(pg)",
    to: "' «' + (Array.isArray(pg.n) ? T(...pg.n) : pg.n) + '» · ' + presetSummary(pg)",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: 'title=${pg.n + \' · \' + presetSummary(pg)}>${I(pg.ic, 18)}<span className="kcap ell">${pg.n}</span>',
    to: 'title=${(Array.isArray(pg.n) ? T(...pg.n) : pg.n) + \' · \' + presetSummary(pg)}>${I(pg.ic, 18)}<span className="kcap ell">${Array.isArray(pg.n) ? T(...pg.n) : pg.n}</span>',
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: "onClick=${() => apply(pg)} title=${pg.n + ' · ' + presetSummary(pg)}",
    to: "onClick=${() => apply(pg)} title=${(Array.isArray(pg.n) ? T(...pg.n) : pg.n) + ' · ' + presetSummary(pg)}",
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: '<span className="kcap" style=${{ fontSize: Math.max(9.5, 10.5 * z) }}>${pg.n}</span>',
    to: '<span className="kcap" style=${{ fontSize: Math.max(9.5, 10.5 * z) }}>${Array.isArray(pg.n) ? T(...pg.n) : pg.n}</span>',
    why: 'programas del aire en los dos idiomas',
  },
  {
    from: 'value=${pg.n} onChange=${e => up(c.id, () => ({ presets:',
    to: 'value=${Array.isArray(pg.n) ? T(...pg.n) : pg.n} onChange=${e => up(c.id, () => ({ presets:',
    why: 'programas del aire en los dos idiomas',
  },
  // Ajustes' language is `li` (the panel's, this.props.lang): its own s.lang stays «en». The snap grid's steps were
  // written with a decimal comma in both languages, and «Automatic» was followed by «like the system» in Spanish too.
  {
    in: 'ajustes',
    from: "['fine', L.fine, ' · 0,5 %', I.gridFine]",
    to: "['fine', L.fine, li ? ' · 0,5 %' : ' · 0.5 %', I.gridFine]",
    why: 'los pasos de la grilla con el decimal del idioma',
  },
  {
    in: 'ajustes',
    from: "['coarse', L.coarse, ' · 2,5 %', I.gridCoarse]",
    to: "['coarse', L.coarse, li ? ' · 2,5 %' : ' · 2.5 %', I.gridCoarse]",
    why: 'los pasos de la grilla con el decimal del idioma',
  },
  {
    in: 'ajustes',
    from: "L.automatic + (s.lang === 'en' ? ' · like the system' : ' · como el sistema')",
    to: "L.automatic + (li ? ' · como el sistema' : ' · like the system')",
    why: '«Automático · como el sistema» en el idioma del panel',
  },
  {
    // from line to bars, the first drawing still had the line's 36 points: 36 bars of width 360 / 36 − 16 = −6, and an
    // error per bar in the console until the effect brought the 7
    from: 'const [pts, setPts] = useState(base);',
    to: 'const [pts0, setPts] = useState(base);\n  const pts = pts0.length === base.length ? pts0 : base;',
    why: 'el gráfico pasado a barras se dibuja desde el primer momento con sus 7 barras',
  },
  // «Check» and «If it fails» left the automations (note v23-14), but the row that opens them still named them.
  {
    in: 'ajustes',
    from: "pAutos: ['When → Do → Check → If it fails. Saved in Home Assistant.', 'Cuando → Hacer → Comprobar → Si falla. Se guardan en Home Assistant.']",
    to: "pAutos: ['When → Do. Saved in Home Assistant.', 'Cuando → Hacer. Se guardan en Home Assistant.']",
    why: 'la fila de Automatizaciones ya no nombra Comprobar ni Si falla (v23-14)',
  },
  // The ‹ of the full control in the sheet («Back to the sheet») only goes back, but it was not in the list of
  // buttons that are not changes: coming back counted «1 unsaved change» and leaving asked to save.
  {
    from: "'.mhb, .item-hb, .ptab19, .gfield,",
    to: "'.mhb, .item-hb, .ptab19, .usehead .ib, .gfield,",
    why: 'volver del control completo a la ficha no es un cambio',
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
