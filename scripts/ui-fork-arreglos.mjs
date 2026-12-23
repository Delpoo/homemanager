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
    to: "'.mhb, .item-hb, .ptab19, .usehead .ib, .usebody, .cbhelp, .el-head .ib, .ps-board .ps-sym, .ps-board .pctl, .dpick .dpk, .gfield,",
    why: 'volver del control completo a la ficha, usarlo y mirar su ayuda no son cambios; tocar el símbolo o un control de la vista previa de la Ficha tampoco (moverlos sí: lo cuenta el historial de la Ficha), ni tocar el diseño ya elegido (otro diseño pregunta, y su «Cambiar» cuenta)',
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
  // A box that pops open beside its button (the animation picker, the colours, the icons, Uso's layers) can open past
  // the edge of the box around it that cuts it (audit of stage 1, round 3, finding 7, and round 4, finding 4): the
  // panel hid the first choices, and on a phone most colours of a piece were off the screen. As it is drawn, before
  // it shows, it moves inward until it fits inside that box and the screen (fitPop19); wider than both, its start
  // shows. Downwards too (round 5, finding 3: the icons of a shortcut ended 74 px under a phone's screen): one that
  // does not fit below opens above its button if it fits there, or moves up until it fits. A drop-down list
  // (fitDrop19) opens up or down where it fits inside every box that cuts it, not only the window and the box that
  // scrolls («Add an action» hid «If… / else…» under the edge of its card); where it fits neither way, it scrolls on
  // the side with more room. clipBox19 is what is left of the screen after every box around that cuts.
  {
    from: 'function ColorBtn({',
    to: "function clipBox19(el) {\n  let top = 0, bottom = innerHeight;\n  for (let n = el.parentElement || el.parentNode?.host; n; n = n.parentElement || n.parentNode?.host) {\n    const cs = getComputedStyle(n);\n    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {\n      const b = n.getBoundingClientRect();\n      top = Math.max(top, b.top);\n      bottom = Math.min(bottom, b.bottom);\n    }\n  }\n  return { top, bottom };\n}\n\nfunction fitPop19(el) {\n  if (!el) return;\n  el.style.transform = '';\n  let n = el.parentElement;\n  while (n && getComputedStyle(n).overflowX === 'visible') n = n.parentElement || n.parentNode?.host;\n  const r = el.getBoundingClientRect();\n  const b = n ? n.getBoundingClientRect() : { left: 0, right: innerWidth };\n  const lo = Math.max(b.left, 0) + 6, hi = Math.min(b.right, innerWidth) - 6;\n  const dx = r.left < lo ? lo - r.left : r.right > hi ? Math.max(hi - r.right, lo - r.left) : 0;\n  const v = clipBox19(el), top = v.top + 6, bot = v.bottom - 6;\n  const a = el.offsetParent && el.offsetParent.getBoundingClientRect();\n  const flip = a && r.top >= a.top && r.top - a.top <= 80 && a.top - 4 - r.height >= top;\n  const dy = r.bottom <= bot ? 0 : flip ? a.top - 4 - r.height - r.top : Math.max(bot - r.bottom, top - r.top);\n  if (dx || dy) el.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;\n}\n\nfunction fitDrop19(el) {\n  if (!el) return;\n  const st = el.style;\n  st.top = st.bottom = st.maxHeight = '';\n  const r = el.getBoundingClientRect(), a = el.parentElement.getBoundingClientRect(), v = clipBox19(el);\n  if (r.top >= v.top + 4 && r.bottom <= v.bottom - 4) return;\n  const below = v.bottom - a.bottom - 10, above = a.top - v.top - 10;\n  const down = r.height <= below || (r.height > above && below >= above);\n  st.top = down ? 'calc(100% + 4px)' : 'auto';\n  st.bottom = down ? 'auto' : 'calc(100% + 4px)';\n  if (r.height > (down ? below : above)) st.maxHeight = Math.max(120, down ? below : above) + 'px';\n}\n\nfunction askInView19(el) {\n  if (el) el.scrollIntoView({ block: 'nearest' });\n}\n\nfunction leaveInView19(el) {\n  leaveInView19.el = el;\n  if (el) el.scrollIntoView({ block: 'nearest' });\n}\n\nfunction leaveAgain19() {\n  const el = leaveInView19.el;\n  if (el && el.isConnected) el.scrollIntoView({ block: 'nearest' });\n}\n\nconst NEW19 = {\n  was: true,\n  // what the place saves, without the new piece: the Editor's own keys (named one by one) and the live values are not\n  ed: new Set(['ctlVal', 'dask', 'dcat', 'dcatFor', 'dctl', 'ddone', 'dhelp', 'dlearn', 'dlearnName', 'dlearnOpen', 'dleave', 'dmode', 'dnew', 'dnewPlan', 'dredo', 'dsel', 'dsnap', 'dsrc', 'dstep', 'dtab', 'dtoast', 'dundo']),\n  key: o => JSON.stringify(Object.keys(o).sort().filter(k => !NEW19.ed.has(k)).map(k => [k, k === 'controls' ? o.controls.filter(x => x.id !== o.dnew) : o[k]])),\n};\n\nfunction dirtyHere19() {\n  const c = ctxNow();\n  return !c || DIRTY[c].has(placeName19());\n}\n\nfunction undirtyHere19() {\n  const c = ctxNow();\n  if (c && DIRTY[c].delete(placeName19())) paintEdit19();\n}\n\nfunction ColorBtn({",
    why: 'una caja que se abre se corre hacia adentro del panel y de la pantalla, también para arriba; una lista desplegable abre donde entra',
  },
  ...[
    ['${open && html`<span className="ipk-pop anpop">', 'el selector de animación'],
    ["html`<span className=${cx('cbtn-pop', align === 'right' && 'r')}>", 'los colores'],
    ['html`<span className="ipk-pop">', 'los íconos'],
    ['<div className="ulpop" role="group"', 'las capas de Uso'],
  ].map(([from, what]) => ({
    from,
    to: from.replace(/(className=(?:"[^"]*"|\$\{cx\([^}]*\)\}))/, '$1 ref=${fitPop19}'),
    why: what + ' se corren hacia adentro del panel y de la pantalla',
  })),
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
    to: '${back ? html`<button type="button" className="ib" data-hm-back=${own || (s.cpStack || []).length || !NAV.length ? \'\' : undefined} onClick=${own || back2}',
    why: 'Atrás vuelve un paso dentro de Controles',
  },
  // The ‹ of a library goes back to the list of libraries, and that of an import too: head() took where to go back
  // and called back2 anyway, which left Bibliotecas (audit of stage 1, round 4, finding 1). «‹ Marcas» goes back to
  // the brands: Back does the same, one step each.
  {
    from: 'const head = (title, sub, back, extra) =>',
    to: 'const head = (title, sub, back, extra, own) =>',
    why: 'el ‹ de una biblioteca vuelve a la lista de bibliotecas',
  },
  ...["() => u({ open: '', brand: '' }))}", "() => u({ phase: 'list' }))}"].map(from => ({
    from,
    to: from.slice(0, -2) + ', undefined, ' + from.slice(0, -2) + ')}',
    why: 'el ‹ de una biblioteca vuelve a la lista de bibliotecas',
  })),
  {
    from: "onClick=${() => u({ brand: '' })}>‹",
    to: 'data-hm-back="" onClick=${() => u({ brand: \'\' })}>‹',
    why: 'Atrás vuelve de una marca a las marcas',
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
  // The legend «What each button does» of a control and the «?» of a step of the editor say they are open
  // (aria-expanded), like every other help, so Back closes them before what is under them (audit of stage 1, round 4,
  // finding 1). The legend said it with aria-pressed, which Back does not read.
  {
    from: 'aria-pressed=${helpOn}',
    to: 'aria-expanded=${helpOn}',
    why: 'Atrás cierra la leyenda de un control',
  },
  {
    from: "className=${cx('hq', (s.dhelp || {}).form && 'on')}",
    to: "className=${cx('hq', (s.dhelp || {}).form && 'on')} aria-expanded=${!!(s.dhelp || {}).form}",
    why: 'Atrás cierra la ayuda de «Forma y tamaño»',
  },
  // Taps that change nothing count no change (audit of stage 1, round 4, finding 3): a question's Cancel, the new
  // button and its Cancel, a step's Done in the editor (what it accepts was counted as it was done), a block's Done
  // in Panels, the button that asks «Back to how it came?» (its answer counts), and cancelling a timer, which is an
  // action in Home Assistant, not a change of the plan. NAV19 skips what says data-nav.
  ...[
    ['onClick=${onNo}>', 'el Cancelar de una pregunta'],
    ['onClick=${() => startNew(false)}>', 'Botón nuevo'],
    [
      "onClick=${cancelNew}>${T('Cancelar', 'Cancel')}</button>",
      'el Cancelar de un botón nuevo',
      'function Disenador() {',
    ],
    [
      "onClick=${cancelNew}>${T('Cancelar', 'Cancel')}</button>",
      'el Cancelar de un botón nuevo',
      '${!c && html`<div className="step-f">',
    ],
    ['onClick=${() => accept(id)}>', 'el Listo de un paso del Editor'],
    ['onClick=${() => setSel(\'\')}><${Ic} n="check"', 'el Listo de un bloque de Paneles'],
    ["onClick=${() => setAsk('reset')}", 'la pregunta «Volver a como venía»', 'function Paneles() {'],
    ["onClick=${() => setAsk('reset')}", 'la pregunta «Volver a como venía»', "${pk === 'now' && html`<button"],
    [
      'onClick=${() => autoSet(S => { S.timers = S.timers.filter(x => x.id !== t.id); })}',
      'cancelar un temporizador',
      'function scrollBox23(el)',
    ],
  ].map(([from, what, after]) => ({
    from,
    to: 'data-nav="1" ' + from,
    why: what + ' no es un cambio',
    ...(after ? { after } : {}),
  })),
  // A tap that only opens a question in a bar (the trash of the Ficha, of a block, of an alert, «Back to how it came»…)
  // is no change either: its «Yes» is. Each tap still counts at once, as before (what leaves a place checks it in
  // the same tap); if it opened a question and that place had no changes before, the mark goes away on the next tick.
  {
    from: "if (b.closest(NAV19) || b.closest('.nbrow')) return; markDirty19(); }, true);",
    to: "if (b.closest(NAV19) || b.closest('.nbrow')) return; const c = ctxNow(); const place = c && placeName19(); const was = c && DIRTY[c].has(place); const asks = document.querySelectorAll('#root .confirm').length; markDirty19(); if (c && !was) setTimeout(() => { if (document.querySelectorAll('#root .confirm').length > asks && DIRTY[c].has(place)) { DIRTY[c].delete(place); paintEdit19(); } }, 0); }, true);",
    why: 'abrir una pregunta no es un cambio',
  },
  // In the Ficha a row that unfolds (a control, a datum, an alert) keeps «open» inside the data that Undo keeps: it
  // lit Undo and «Cancel all changes». The history no longer sees it.
  {
    from: 'const sig = HIST_KEYS.map(k => s[k]);',
    to: "const sig = [JSON.stringify(HIST_KEYS.map(k => s[k]), (k, v) => (k === 'open' ? undefined : v))];",
    why: 'desplegar una fila de la Ficha no es un cambio',
  },
  // On a phone the Ficha's question («Delete device?») came out at the end of the sheet, far below what shows: the
  // trash seemed to do nothing (audit of stage 1, round 4, finding 8). As it opens, the screen moves just enough to
  // show it (askInView19, a ref that runs once: a later redraw does not pull the screen back). Sticking it to the
  // bottom does not work there: the frame's box (.app) clips with overflow: hidden, and making it clip without that
  // would also make the Ficha's preview and other footers stick on a phone, which nobody asked for.
  {
    from: 'html`<div className="askbar">',
    to: 'html`<div className="askbar" ref=${askInView19}>',
    why: 'la pregunta de la Ficha queda a la vista',
  },
  // The other questions too (round 5, finding 2): a question in a bar (Remove a block, «Back to how it came?»…) and
  // the Editor's «This button has unaccepted changes», which came out 200 px under the window, so its ‹ and Back
  // seemed to do nothing. Asking again (the ‹, Back) shows it again.
  {
    from: 'return html`<div className="confirm" role="alertdialog" aria-label=${text}>',
    to: 'return html`<div className="confirm" role="alertdialog" aria-label=${text} ref=${askInView19}>',
    why: 'una pregunta en una barra queda a la vista',
  },
  {
    from: '${s.dleave && html`<div className="leavebar">',
    to: '${s.dleave && html`<div className="leavebar" ref=${leaveInView19}>',
    why: '«Este botón tiene cambios sin aceptar» queda a la vista',
  },
  // The step bar «This step has unaccepted changes» is switched off in the mockup (`false && …`): dead code goes (round 6).
  {
    from: '            ${false && html`<div className="leavebar"><${Ic} n="warn" s=${16} w=${2} c="#9A5B0C" /><span>${T(\'Hay cambios sin aceptar en este paso.\', \'This step has unaccepted changes.\')}</span><button type="button" className="btn" onClick=${() => set({ dleave: null })}>${T(\'Seguir\', \'Keep editing\')}</button><button type="button" className="btn" onClick=${() => { const n = s.dleave; revert(); n(); }}>${T(\'Descartar\', \'Discard\')}</button><button type="button" className="btn pri" onClick=${() => { const n = s.dleave; set({ dsnap: null, dleave: null }); n(); }}>${T(\'Aceptar\', \'Accept\')}</button></div>`}\n',
    to: '',
    why: 'la barra «Este paso tiene cambios sin aceptar» estaba apagada (false &&) en la maqueta: se va, como el resto del código muerto',
  },
  // Cancel in four views of Ajustes (edit a background, review spaces, a new background, a new home) and in the Ficha's «Link another device or remote», and the buttons that only open them, counted as a change (round 6).
  {
    from: '<button type="button" className="btn" onClick=${() => setEdit(null)}>${T(\'Cancelar\', \'Cancel\')}',
    to: '<button type="button" className="btn" data-nav="" onClick=${() => setEdit(null)}>${T(\'Cancelar\', \'Cancel\')}',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="btn" onClick=${() => setReview(false)}>${T(\'Cancelar\', \'Cancel\')}',
    to: '<button type="button" className="btn" data-nav="" onClick=${() => setReview(false)}>${T(\'Cancelar\', \'Cancel\')}',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="btn" onClick=${() => setNw(null)}>${T(\'Cancelar\', \'Cancel\')}',
    to: '<button type="button" className="btn" data-nav="" onClick=${() => setNw(null)}>${T(\'Cancelar\', \'Cancel\')}',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="set19 add" onClick=${() => setEdit({',
    to: '<button type="button" className="set19 add" data-nav="" onClick=${() => setEdit({',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="home19 add" onClick=${() => setNw({',
    to: '<button type="button" className="home19 add" data-nav="" onClick=${() => setNw({',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="btn w" onClick=${() => setPick(true)} disabled=${s.standalone}>',
    to: '<button type="button" className="btn w" data-nav="" onClick=${() => setPick(true)} disabled=${s.standalone}>',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: '<button type="button" className="lnk" onClick=${() => setQ(\'.\')}>',
    to: '<button type="button" className="lnk" data-nav="" onClick=${() => setQ(\'.\')}>',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: "<button type=\"button\" className=\"btn\" onClick=${() => { setPick(false); setQ(''); }}>${T('Cancelar', 'Cancel')}",
    to: '<button type="button" className="btn" data-nav="" onClick=${() => { setPick(false); setQ(\'\'); }}>${T(\'Cancelar\', \'Cancel\')}',
    why: 'abrir o cancelar sin hacer nada no es un cambio',
  },
  {
    from: 'const leave = next => { if (dirty) set({ dleave: next }); else next(); };',
    to: 'const leave = next => { if (dirty) { set({ dleave: next }); setTimeout(leaveAgain19, 0); } else next(); };',
    why: 'preguntar otra vez por los cambios sin aceptar muestra la pregunta',
  },
  {
    from: "set({ dleave: () => { set({ dsnap: null, dsel: '' }); nx(); } }); return true; }",
    to: "set({ dleave: () => { set({ dsnap: null, dsel: '' }); nx(); } }); setTimeout(leaveAgain19, 0); return true; }",
    why: 'Atrás con cambios sin aceptar muestra la pregunta',
  },
  // A drop-down list opens where it fits (fitDrop19, above).
  ...['const below = window.innerHeight - r.bottom;', 'const box = scrollBox23(ref.current); const below'].map(
    after => ({
      from: "${open && html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} role=\"listbox\" aria-label=${label}>",
      to: "${open && html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} ref=${fitDrop19} role=\"listbox\" aria-label=${label}>",
      why: 'una lista desplegable abre donde entra',
      after,
    }),
  ),
  // What really changes something counts (round 5, finding 1). Taps that only open, accept or go back say data-nav
  // (round 4, finding 3), and with them went four real changes that only those taps had counted: a block added from
  // the catalogue, a new button, a piece's new kind, a duplicated piece. A change counts where it is made: in the
  // Editor every change of its pieces (commit, and a piece dragged), in Panels every change of its blocks, in the
  // Ficha every change its history keeps, while the Ficha is the screen (screens stay drawn when hidden, and the
  // Ficha's history also sees the Editor's pieces). A new button cancelled leaves the place as it was before it.
  {
    from: 'const commit = fn => set(o => ({ dundo: [...(o.dundo || []).slice(-29), o.controls], dredo: [], ...fn(o) }));',
    to: 'const commit = fn => (markDirty19(), set(o => ({ dundo: [...(o.dundo || []).slice(-29), o.controls], dredo: [], ...fn(o) })));',
    why: 'un cambio de las piezas del Editor cuenta',
  },
  {
    from: '      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;\n      moved = true;\n      set(o => {',
    to: '      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;\n      if (!moved) markDirty19();\n      moved = true;\n      set(o => {',
    why: 'mover o agrandar una pieza del Editor cuenta',
  },
  {
    from: "const startNew = plan => leave(() => set({ dsel: '', dnew: 'pending', dstep: 'what', ddone: [], dnewPlan: !!plan, dmode: 'edit', dsnap: null }));",
    to: "const startNew = plan => leave(() => { NEW19.was = dirtyHere19(); set(o => { NEW19.snap = NEW19.key(o); return { dsel: '', dnew: 'pending', dstep: 'what', ddone: [], dnewPlan: !!plan, dmode: 'edit', dsnap: null }; }); });",
    why: 'cancelar un botón nuevo deja el lugar como estaba (sólo si nada más cambió mientras estaba abierto)',
  },
  {
    from: "if (sel && s.dnew === sel.id) set(o => ({ controls: o.controls.filter(x => x.id !== o.dnew), dsel: '', dnew: '', dstep: '', dsnap: null, dleave: null }));",
    to: "if (sel && s.dnew === sel.id) { set(o => ({ controls: o.controls.filter(x => x.id !== o.dnew), dsel: '', dnew: '', dstep: '', dsnap: null, dleave: null })); if (!NEW19.was && NEW19.key(s) === NEW19.snap) undirtyHere19(); else markDirty19(); }",
    why: 'cancelar un botón nuevo deja el lugar como estaba; si no vuelve a como estaba al abrirlo (o se guardó en el medio), lo que saca cuenta',
  },
  // Round 7, finding 1: the copy a new button takes was never cleared, and «Put it in the remote» used it without
  // taking its own; after a Save, cancelling it could take away the mark of a real change (a saved piece removed).
  // «Put it in the remote» takes its copy as «New button» does, and saving or discarding clears it.
  {
    from: "const placeLearned = cm => commit(o => { const c = newCtl('cButton', { name: cmdLabel(cm), cmds: [cm], panel: { form: 'pill' } }); return { controls: packGrid([...o.controls, c], cv.cols), ctlVal: { ...o.ctlVal, ...valsFor([c]) }, dsel: c.id, dnew: c.id, ddone: ['what'], dstep: 'form', dsnap: null }; });",
    to: "const placeLearned = cm => { NEW19.was = dirtyHere19(); commit(o => { NEW19.snap = NEW19.key(o); const c = newCtl('cButton', { name: cmdLabel(cm), cmds: [cm], panel: { form: 'pill' } }); return { controls: packGrid([...o.controls, c], cv.cols), ctlVal: { ...o.ctlVal, ...valsFor([c]) }, dsel: c.id, dnew: c.id, ddone: ['what'], dstep: 'form', dsnap: null }; }); };",
    why: 'poner una señal en el control toma su copia, como «Botón nuevo»',
  },
  {
    from: 'function clearDirty19(c = ctxNow()) { if (c) DIRTY[c] = new Set(); paintEdit19(); }',
    to: 'function clearDirty19(c = ctxNow()) { if (c) DIRTY[c] = new Set(); NEW19.was = true; paintEdit19(); }',
    why: 'guardar o descartar deja vieja la copia de un botón nuevo',
  },
  // Round 7, finding 2: Undo and Redo of the Editor change its pieces, also after a Save.
  {
    from: 'onClick=${() => set(o => ({ controls: o.dundo[o.dundo.length - 1], dundo: o.dundo.slice(0, -1), dredo: [...(o.dredo || []), o.controls] }))}',
    to: 'onClick=${() => { markDirty19(); set(o => ({ controls: o.dundo[o.dundo.length - 1], dundo: o.dundo.slice(0, -1), dredo: [...(o.dredo || []), o.controls] })); }}',
    why: 'Deshacer cambia las piezas: cuenta',
  },
  {
    from: 'onClick=${() => set(o => ({ controls: o.dredo[o.dredo.length - 1], dredo: o.dredo.slice(0, -1), dundo: [...(o.dundo || []), o.controls] }))}',
    to: 'onClick=${() => { markDirty19(); set(o => ({ controls: o.dredo[o.dredo.length - 1], dredo: o.dredo.slice(0, -1), dundo: [...(o.dundo || []), o.controls] })); }}',
    why: 'Rehacer cambia las piezas: cuenta',
  },
  // Round 7, finding 3: what only opens, closes or shows a notice counted as a change. A change of the alerts counts
  // where it is made (a new alert was counted only by the tap on «New alert»); a timer is an action in Home
  // Assistant, not a change of the plan, like cancelling one.
  {
    from: 'const [al, setAl] = useState(',
    to: 'const [al, setAl0] = useState(',
    why: 'un cambio de las alertas cuenta',
    after: 'function AjAlerts19({ toast }) {',
  },
  {
    from: 'const upd = (id, p) => setAl(l => l.map(a => (a.id === id ? { ...a, ...p } : a)));',
    to: 'const setAl = f => (markDirty19(), setAl0(f));\n  const upd = (id, p) => setAl(l => l.map(a => (a.id === id ? { ...a, ...p } : a)));',
    why: 'un cambio de las alertas cuenta',
    after: 'function AjAlerts19({ toast }) {',
  },
  ...[
    [
      "onClick=${() => { set({ dsel: '', dtab: 'ctl' }); if (typeof go === 'function') go('disenador'); }}>",
      '«Editar» del control completo',
    ],
    ['onClick=${() => setPick(true)}><${Ic} n="plus" s=${16} w=${2.2} />${T(\'Nueva alerta\'', '«Nueva alerta»'],
    ["onClick=${() => { setOpen(''); toast(T('Alerta guardada.', 'Alert saved.')); }}", 'el Listo de una alerta'],
    [
      "onClick=${() => setNt({ dev: 'ac', key: 'off', min: 30 })}",
      '«Nuevo temporizador»',
      '<${Drop22} wide value=${nt.dev} groups=${devOpts22()}',
    ],
    [
      "onClick=${() => setNt(null)}>${T('Cancelar', 'Cancel')}",
      'el Cancelar de un temporizador nuevo',
      '<${Drop22} wide value=${nt.dev} groups=${devOpts22()}',
    ],
    [
      'onClick=${() => { autoSet(S => { S.timers = [...S.timers,',
      'iniciar un temporizador',
      '<${Drop22} wide value=${nt.dev} groups=${devOpts22()}',
    ],
    ["onClick=${() => setEdit(edit === x.id ? '' : x.id)}", 'abrir o cerrar «Renombrar» de un hogar'],
    ['onClick=${() => set({ dlearnOpen: true })}', '«Aprender una señal»'],
    ["onClick=${() => toast(T('Descarga una copia del plano y sus espacios.'", '«Exportar», que por ahora sólo avisa,'],
    ["onClick=${() => toast(T('Trae una copia guardada;", '«Importar», que por ahora sólo avisa,'],
    [
      "onClick=${() => toast(T('Duplica el hogar con su plano y sus símbolos.'",
      '«Duplicar» un hogar, que por ahora sólo avisa,',
    ],
    [
      "onClick=${() => toast(T('Abre el editor de zonas en este espacio.'",
      '«Dibujar o mover», que por ahora sólo avisa,',
    ],
    ["onClick=${() => toast(T('Vuelve a revisar la casa.'", '«Revisar de nuevo», que por ahora sólo avisa,'],
    // the piece it puts counts by itself (commit), and the tap counted first would hide the place's copy
    ['onClick=${() => onPlace(cm)}', 'el toque en «Ponerla en el control» (la pieza que pone cuenta sola)'],
  ].map(([from, what, after]) => ({
    from,
    to: 'data-nav="1" ' + from,
    why: what + ' no es un cambio',
    ...(after ? { after } : {}),
  })),
  {
    from: 'const [panels, setPanels] = useState(',
    to: 'const [panels, setPanels0] = useState(',
    why: 'un cambio de los bloques de Paneles cuenta',
  },
  {
    from: 'const setBlocks = fn => setPanels(o => ({ ...o, [pk]: fn(o[pk]) }));',
    to: 'const setPanels = f => (markDirty19(), setPanels0(f));\n  const setBlocks = fn => setPanels(o => ({ ...o, [pk]: fn(o[pk]) }));',
    why: 'un cambio de los bloques de Paneles cuenta',
  },
  {
    from: 'if (h.applying) { h.applying = false; return; }',
    to: "if (h.applying) { h.applying = false; return; }\n    if (h.first && screen === 'ficha') markDirty19();",
    why: 'un cambio que guarda el historial de la Ficha cuenta',
  },
  // A control of the Ficha's preview counted on being pressed, also when a tap only opens its card (round 5, finding
  // 4). Moved, it changes the controls, and the Ficha's history above counts that.
  {
    from: "document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#root .ps-board .pctl.edit, #root .stage .pctl.edit')) markDirty19(); }, true);",
    to: '',
    why: 'tocar un control de la vista previa sin moverlo no es un cambio',
  },
  // Opening «Review spaces» and the zones editor changes nothing (round 5, finding 4): Apply does.
  ...[
    ['onClick=${() => setReview(true)}><${Ic} n="eye"', 'abrir «Revisar espacios»'],
    ["onClick=${() => toast(T('Abre el editor de zonas;", 'abrir el editor de zonas'],
  ].map(([from, what]) => ({ from, to: 'data-nav="1" ' + from, why: what + ' no es un cambio' })),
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
