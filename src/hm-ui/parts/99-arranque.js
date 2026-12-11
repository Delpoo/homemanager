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
  navDepth: () =>
    NAV.length +
    (document.querySelector('.dlg19, .tour-card, .hpop19, .apop20, .cpop19') ? 1 : 0) +
    (document.querySelector('.dd22.open') ? 1 : 0),
  back: () => {
    const near = sel => [...document.querySelectorAll(sel)].filter(b => b.offsetParent !== null && !b.disabled).pop();
    const list = near('.dd22.open > .dd-cur');
    if (list) return list.click();
    const shut = near('.dlg19 [data-i="0"], .tour-card .tc-x');
    if (shut) return shut.click();
    const pop = document.querySelector('.hpop19, .apop20, .cpop19');
    if (pop) return pop.remove();
    const b = near('#root [aria-label="Volver"], #root [aria-label="Back"]');
    if (b) b.click();
    else navBack();
  },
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
