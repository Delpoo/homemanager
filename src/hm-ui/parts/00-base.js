(function longPressTips() {
  if (typeof document === 'undefined' || window.__hmTips) return;
  window.__hmTips = true;
  let timer = null,
    bub = null,
    fired = false;
  const hide = () => {
    clearTimeout(timer);
    if (bub) {
      bub.remove();
      bub = null;
    }
  };
  document.addEventListener(
    'pointerdown',
    e => {
      fired = false;
      if (e.pointerType === 'mouse') return;
      const el = e.target.closest('[title]');
      if (!el || !el.getAttribute('title')) return;
      timer = setTimeout(() => {
        fired = true;
        const r = el.getBoundingClientRect();
        bub = document.createElement('div');
        bub.className = 'tipbub';
        bub.textContent = el.getAttribute('title');
        document.body.appendChild(bub);
        const bw = bub.offsetWidth;
        const d = document.documentElement,
          p = d.tagName === 'HTML' ? { left: 0, top: 0, right: innerWidth } : d.getBoundingClientRect(),
          B = { left: Math.max(0, p.left), top: Math.max(0, p.top), right: Math.min(innerWidth, p.right) };
        bub.style.left = Math.max(B.left + 8, Math.min(B.right - bw - 8, r.left + r.width / 2 - bw / 2)) + 'px';
        bub.style.top = Math.max(B.top + 8, r.top - bub.offsetHeight - 8) + 'px';
      }, 450);
    },
    true,
  );
  ['pointerup', 'pointercancel', 'scroll'].forEach(ev =>
    document.addEventListener(
      ev,
      () => {
        clearTimeout(timer);
        if (ev !== 'pointerup') fired = false;
        const b = bub;
        if (b)
          setTimeout(
            () => {
              b.remove();
              if (bub === b) bub = null;
            },
            ev === 'pointerup' ? 900 : 0,
          );
      },
      true,
    ),
  );
  document.addEventListener(
    'click',
    e => {
      if (fired) {
        e.preventDefault();
        e.stopPropagation();
        fired = false;
      }
    },
    true,
  );
})();

window.hmCloseSettings19 = () => leaveEdit19(() => navBack(() => go('uso', true)));

document.addEventListener(
  'input',
  e => {
    if (e.target.closest && e.target.closest('#root')) markDirty19();
  },
  true,
);

document.addEventListener(
  'click',
  e => {
    if (!e.target.closest) return;
    const b = e.target.closest('#root button, #root input[type=checkbox], #root .tog');
    if (!b || !b.closest('.panel, .ps-board, .sc-ajustes .aj19, .sc-ajustes .v15')) return;
    if (b.closest(NAV19) || b.closest('.nbrow')) return;
    const c = ctxNow();
    const place = c && placeName19();
    const was = c && DIRTY[c].has(place);
    const asks = document.querySelectorAll('#root .confirm').length;
    markDirty19();
    if (c && !was)
      setTimeout(() => {
        if (document.querySelectorAll('#root .confirm').length > asks && DIRTY[c].has(place)) {
          DIRTY[c].delete(place);
          paintEdit19();
        }
      }, 0);
  },
  true,
);

document.addEventListener(
  'pointerdown',
  e => {
    if (e.target.closest && e.target.closest('#root .ps-board .pctl.edit, #root .stage .pctl.edit')) markDirty19();
  },
  true,
);

document.addEventListener('keydown', e => {
  const c = ctxNow();
  if (!c) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveCtx19(c);
  }
});

document.addEventListener(
  'scroll',
  e => {
    const el = e.target;
    if (!(el instanceof Element) || !el.matches(SCR23)) return;
    const sig = scrollSig23(el);
    if (SIG23.has(el) && SIG23.get(el) !== sig) return;
    SIG23.set(el, sig);
    SCROLL23.set(sig, el.scrollTop);
  },
  true,
);

window.HM_ALERTS = window.HM_ALERTS || {};

window.HM_ALERTS.default = W('HM_ALERTS.default', { n: 0, crit: false });
