const planPx = pt => {
  const { w, h } = homeModel().planSize();
  return { x: px2(pt.x * w), y: px2(pt.y * h) };
};

const planBgStyle = b => {
  const r = b.rect;
  return {
    left: px2(r.cx - r.w / 2),
    top: px2(r.cy - r.h / 2),
    width: px2(r.w),
    height: px2(r.h),
    transform: r.rotate ? `rotate(${r.rotate}deg)` : undefined,
  };
};

function PlanBg() {
  const m = homeModel();
  const light = m.background(false);
  const dark = m.background(true);
  const img = (b, cls) =>
    b && b.url
      ? html`<img key=${cls || 'one'} className=${cx('hm-plan-bg', cls)} data-hm-plan-bg="" src=${b.url} alt="" draggable="false" style=${planBgStyle(b)} />`
      : null;
  if (!light || !dark) return img(light || dark, '');
  if (light.url === dark.url && JSON.stringify(light.rect) === JSON.stringify(dark.rect)) return img(light, '');
  return html`${img(light, 'l')}${img(dark, 'd')}`;
}
