// Fixes the program makes to the mockup's own code, each with its row in the port's list of differences.
// scripts/ui-fork.mjs applies them to the mockup's main script (with in: 'ajustes', to the Ajustes script; with in: 'tpl', to its template). The private side-by-side comparison applies the same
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
  // buttons that are not changes: coming back counted «1 unsaved change» and leaving asked to save. The same with
  // what is pressed in that full control (it is the sheet's Use: it works the device, like Uso) and with a
  // control's «?» (What each button does), anywhere.
  {
    from: "'.mhb, .item-hb, .ptab19, .gfield,",
    to: "'.mhb, .item-hb, .ptab19, .usehead .ib, .usebody, .cbhelp, .gfield,",
    why: 'volver del control completo a la ficha, usarlo y mirar su ayuda no son cambios',
  },
  // Back of the browser and the phone closes first what lies open over the screen (HM_API.back). A view with its own
  // ‹ or × says so with data-hm-back on that button, and the fork refuses a ‹ or × that is neither marked nor on its
  // list of the ones that are not a view (scripts/ui-fork.mjs, NOT_A_VIEW): a list by hand had left two out.
  ...[
    ["onClick=${() => setSel('')} title=${T('Volver a Ahora'", 'la hoja del aparato en Uso'],
    ["onClick=${() => set({ useView: '' })} title=", 'el control completo en la Ficha'],
    ['onClick=${() => (s.dnew === c.id ? cancelNew()', 'la pieza elegida en el Editor'],
    ["onClick=${cancelNew} title=${T('Cancelar', 'Cancel')}", 'el botón nuevo en el Editor'],
    ['onClick=${() => setAdding(null)} title=', 'agregar en un lugar de Paneles'],
    ["onClick=${() => { setPk(from); setFrom(''); }} title=", 'el panel al que se llegó desde otro, en Paneles'],
    ["onClick=${() => setSel('')} title=${T('Volver', 'Back')}", 'el bloque elegido en Paneles'],
    ['onClick=${() => setEdit(null)} title=', 'editar un fondo en Ajustes'],
    ['onClick=${() => setReview(false)} title=', 'revisar espacios en Ajustes'],
    ['onClick=${() => (nw.step > 1 ? setNw', 'hogar nuevo en Ajustes'],
    ['onClick=${() => setPick(false)} aria-label=', '¿qué querés vigilar? en Ajustes'],
  ].map(([from, what]) => ({ from, to: 'data-hm-back="" ' + from, why: 'Atrás cierra ' + what })),
  {
    from: "onClick=${onClose} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n=\"close\" s=${18}",
    to: "data-hm-back=\"\" onClick=${onClose} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n=\"close\" s=${18}",
    why: 'Atrás cierra agregar aparato en la Ficha',
    after: 'function AddDevicePanel(',
  },
  // A question closed without an answer (Escape, a tap outside it, Back) did what its first button does. That is the
  // one that loses nothing (Keep editing, Cancel) in every question but «There are unsaved changes», whose first one is
  // Discard: closing it threw the changes away. A first button that loses something is not pressed: the question
  // just closes. Back closes it the same way (hmDismiss).
  {
    from: "  const key = e => { if (e.key === 'Escape') { close(); buttons[0][2] && buttons[0][2](); } };",
    to: "  const dismiss = () => { close(); if (!/danger/.test(buttons[0][1]) && buttons[0][2]) buttons[0][2](); };\n  back.hmDismiss = dismiss;\n  const key = e => { if (e.key === 'Escape') dismiss(); };",
    why: 'cerrar una pregunta sin responder no descarta nada',
  },
  {
    from: "back.addEventListener('pointerdown', e => { if (e.target === back) { close(); buttons[0][2] && buttons[0][2](); } });",
    to: "back.addEventListener('pointerdown', e => { if (e.target === back) dismiss(); });",
    why: 'cerrar una pregunta sin responder no descarta nada',
  },
  // The animation picker of a piece (Editor › Look) opens leftwards from its button, which sits near the panel's
  // left edge: the panel cut it and hid its first choice, «No animation». It moves inward until it fits in the box
  // that cuts it (measured as it is drawn, before it shows).
  {
    from: "  const cur = OPT_ANIMS.find(a => a[0] === (value || '')) || OPT_ANIMS[0];",
    to: "  const cur = OPT_ANIMS.find(a => a[0] === (value || '')) || OPT_ANIMS[0];\n  const fit = el => { if (!el) return; el.style.transform = ''; let n = el.parentElement; while (n && getComputedStyle(n).overflowX === 'visible') n = n.parentElement || n.parentNode?.host; const r = el.getBoundingClientRect(); const b = n ? n.getBoundingClientRect() : { left: 0, right: innerWidth }; const dx = r.left < b.left + 6 ? b.left + 6 - r.left : r.right > b.right - 6 ? b.right - 6 - r.right : 0; if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`; };",
    why: 'el selector de animación se corre hacia adentro del panel',
  },
  {
    from: '${open && html`<span className="ipk-pop anpop">',
    to: '${open && html`<span className="ipk-pop anpop" ref=${fit}>',
    why: 'el selector de animación se corre hacia adentro del panel',
  },
  // Ajustes keeps its own steps too (stack): the ‹ of a section goes back one, to the list, or, with none and a
  // screen before it, to that screen. A help box of a section closes with its own ×.
  {
    in: 'ajustes',
    from: "goList: () => { const st = s.stack || []; if (st.length) this.setState({ view: st[st.length - 1], stack: st.slice(0, -1) }); else if (NAV.length) navBack(); else this.setState({ view: 'list' }); },",
    to: "goList: () => { const st = s.stack || []; if (st.length) this.setState({ view: st[st.length - 1], stack: st.slice(0, -1) }); else if (NAV.length) navBack(); else this.setState({ view: 'list' }); },\n        backMark: (s.stack || []).length || !NAV.length ? '' : undefined,",
    why: 'Atrás vuelve un paso dentro de Ajustes',
  },
  {
    in: 'tpl',
    from: '<button type="button" class="ib" onClick="{{ goList }}"',
    to: '<button type="button" class="ib" data-hm-back="{{ backMark }}" onClick="{{ goList }}"',
    why: 'Atrás vuelve un paso dentro de Ajustes',
  },
  ...['theme', 'layers', 'link', 'grid', 'sizes', 'initial'].map(k => ({
    in: 'tpl',
    from: `style="width: 26px; height: 26px" onClick="{{ HQ.${k} }}" aria-label="{{ L.close }}"`,
    to: `style="width: 26px; height: 26px" data-hm-back="" onClick="{{ HQ.${k} }}" aria-label="{{ L.close }}"`,
    why: 'Atrás cierra una ayuda de Ajustes',
  })),
  // Controles keeps its own steps (cpStack): its ‹ goes back one of them, or, with none and a screen before it, to
  // that screen (NAV counts that one already).
  {
    from: '${back ? html`<button type="button" className="ib" onClick=${back2}',
    to: '${back ? html`<button type="button" className="ib" data-hm-back=${(s.cpStack || []).length || !NAV.length ? \'\' : undefined} onClick=${back2}',
    why: 'Atrás vuelve un paso dentro de Controles',
  },
  {
    from: '<${CreateWizard} onCancel=${back2} toast=${setToast} />',
    to: '<${CreateWizard} onCancel=${back2} toast=${setToast} sub=${(s.cpStack || []).length > 0 || !NAV.length} />',
    why: 'Atrás vuelve un paso dentro de crear un control',
  },
  {
    from: 'function CreateWizard({ onCancel, toast }) {',
    to: 'function CreateWizard({ onCancel, toast, sub }) {',
    why: 'Atrás vuelve un paso dentro de crear un control',
  },
  {
    from: 'onClick=${goBack} title=',
    to: "data-hm-back=${pos > 0 || sub ? '' : undefined} onClick=${goBack} title=",
    why: 'Atrás vuelve un paso dentro de crear un control',
    after: 'function CreateWizard({',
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
