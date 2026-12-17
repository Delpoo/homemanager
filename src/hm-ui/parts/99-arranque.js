window.addEventListener('hashchange', () => {
  const id = location.hash.slice(1);
  if (SCREENS.some(([s]) => s === id) && id !== screen) {
    screen = id;
    draw();
  }
});

$('#top-edit').onclick = () => go('ficha');

$('#top-gear').onclick = () => go('ajustes');

$('#top-alerts').onclick = alertsPop20;

$('#top-home').onclick = homesPop19;

try {
  COMPONENTS.ficha = Ficha;
  COMPONENTS.uso = Uso;
  COMPONENTS.controles = Controles;
  COMPONENTS.disenador = Disenador;
  COMPONENTS.ajustes = screenComponent('ajustes');
  COMPONENTS.paneles = Paneles;
  root = ReactDOM.createRoot($('#root'));
  draw();
} catch (e) {
  $('#root').innerHTML = '<p class="boot">' + esc(e.message) + '</p>';
  throw e;
}
const IN_PLACE = '.dd-cur, .mhb, .more, .bl-main, .dex-fold, .item-hb, .pl-h, .eq-h, .ep-h, .tbtn';
const SHEETS = '.addsheet .row > .ib, .usehead > .ib:first-child, .devhead > .ib:first-child';
const opened = () => {
  const shown = sel => [...document.querySelectorAll(sel)].filter(b => b.getClientRects().length && !b.disabled);
  const out = [];
  for (const sel of ['.dd22.open > .dd-cur', '.dlg19 [data-i="0"]', '.tour-card .tc-x']) {
    const b = shown(sel).pop();
    if (b) out.push(() => b.click());
  }
  for (const p of document.querySelectorAll('.hpop19, .apop20, .cpop19')) out.push(() => p.remove());
  for (const b of shown('#root [aria-expanded="true"]')
    .filter(b => !b.matches(IN_PLACE))
    .reverse())
    out.push(() => b.click());
  for (const b of shown(SHEETS).reverse()) out.push(() => b.click());
  return out;
};
const HM_API = {
  draw,
  go: id => go(id),
  goBase: (id, root) => goBase(id, root),
  tab: id => {
    NAV.length = 0;
    goBase(id, true);
  },
  screen: () => screen,
  setLang: l => {
    lang = l === 'en' ? 'en' : 'es';
    draw();
  },
  recover: () => hmRecover20(),
  navDepth: () => NAV.length + opened().length,
  back: () =>
    ReactDOM.flushSync(() => {
      const first = opened()[0];
      if (first) return first();
      const b = [...document.querySelectorAll('#root [aria-label="Volver"], #root [aria-label="Back"]')]
        .filter(b => b.offsetParent !== null && !b.disabled)
        .pop();
      if (b) b.click();
      else navBack();
    }),
  unmount: () => root.unmount(),
};
env.expose?.({
  BASES,
  BRANDS,
  CAT_TABS,
  CMD_ES,
  DESIGN_CANVAS,
  DESIGN_DEF,
  FN,
  FN_CAT,
  FORMS,
  HELP,
  ICONS,
  KIND_NAME,
  PICK_ICONS,
  STATE_NAME,
  TEMPLATE_D,
});
