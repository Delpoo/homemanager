/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, cx } from './runtime.js';

/** The animated scenes of the panels, copied from the mockup (v19-paneles.js). Each one moves only
 * with a reason: on, speed, brightness, mode, position, air quality or moisture. */

export function WindowScene19({ pos, land = 'garden', time = 'day', side = 'both' }: any) {
  const closed = 100 - pos;
  return html`<div className=${cx('wscene', 't-' + time, 'l-' + land)}>
    <div className="ws-sky"></div>
    <i className="ws-sun"></i>
    <i className="ws-cloud c1"></i><i className="ws-cloud c2"></i><i className="ws-cloud c3"></i>
    <i className="ws-bird b1"></i><i className="ws-bird b2"></i>
    ${land === 'garden' && html`<svg className="ws-land" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 70 Q60 40 120 62 T240 52 T300 60 V120 H0Z" fill="#9CC28F" />
      <path d="M0 88 Q70 66 150 84 T300 78 V120 H0Z" fill="#7FAE72" />
      <g className="ws-tree t1"><rect x="44" y="56" width="5" height="34" fill="#6B5A45" /><circle cx="46" cy="50" r="17" fill="#5E9A5A" /><circle cx="36" cy="58" r="11" fill="#6FAA63" /><circle cx="57" cy="58" r="12" fill="#558F50" /></g>
      <g className="ws-tree t2"><rect x="232" y="48" width="6" height="44" fill="#6B5A45" /><circle cx="235" cy="40" r="22" fill="#4F8A4C" /><circle cx="220" cy="50" r="13" fill="#62A15C" /><circle cx="250" cy="52" r="14" fill="#4C8549" /></g>
      <g className="ws-bush"><circle cx="110" cy="104" r="16" fill="#4F8A4C" /><circle cx="128" cy="100" r="13" fill="#5E9A5A" /><circle cx="186" cy="106" r="15" fill="#558F50" /><circle cx="202" cy="102" r="11" fill="#6FAA63" /><circle cx="20" cy="110" r="14" fill="#558F50" /><circle cx="285" cy="108" r="15" fill="#4F8A4C" /></g>
      <g className="ws-leaves"><circle cx="150" cy="18" r="4" fill="#5E9A5A" /><circle cx="160" cy="26" r="3" fill="#6FAA63" /></g>
    </svg>`}
    ${land === 'city' && html`<svg className="ws-land" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120V70h30V50h24v20h20V36h26v34h18V58h30v62zM150 120V46h28v18h22V30h30v40h20V56h24v64h-24" fill="#9AA7B4" /><path d="M0 120V86h40V74h30v12h44V80h40v40z" fill="#7F8D9B" /></svg>`}
    <div className=${cx('ws-curtain', 'side-' + side)} style=${{ '--closed': closed + '%' }}><i className="cl"></i><i className="cr"></i></div>
    <div className="ws-frame"><i></i></div>
  </div>`;
}
export function FanScene19({ on, speed = 2, light }: any) {
  return html`<div className=${cx('fscene', on && 'on', light && 'lit')} style=${{ '--spd': on ? (2.2 / Math.max(1, speed)).toFixed(2) + 's' : '0s' }}>
    <i className="fs-glow"></i>
    <svg className="fs-fan" viewBox="0 0 120 120" aria-hidden="true"><g className="fs-blades">${[0, 72, 144, 216, 288].map((a: number) => html`<path key=${a} d="M60 60 C62 42 70 22 64 12 C58 8 54 14 54 22 C54 38 57 50 60 60Z" fill="#C9B79C" stroke="#A99677" strokeWidth="1" transform=${`rotate(${a} 60 60)`} />`)}</g><circle cx="60" cy="60" r="11" fill="#E9E3D6" stroke="#B9AC95" /><circle cx="60" cy="60" r="5" fill=${light ? '#FFD983' : '#D6CDBC'} /></svg>
    <span className="fs-air a1"></span><span className="fs-air a2"></span><span className="fs-air a3"></span>
  </div>`;
}
export function LightScene19({ on, bri = 70, ct = 3000 }: any) {
  const warm = Math.max(0, Math.min(1, (ct - 2700) / 3800));
  const col = `rgb(255, ${Math.round(196 + warm * 50)}, ${Math.round(120 + warm * 125)})`;
  return html`<div className=${cx('lscene', on && 'on')} style=${{ '--lc': col, '--lb': on ? (0.25 + bri / 100 * 0.75).toFixed(2) : 0 }}>
    <i className="ls-cord"></i>
    <svg className="ls-lamp" viewBox="0 0 80 50" aria-hidden="true"><path d="M10 44 Q40 -6 70 44Z" fill="#3D4A42" /><rect x="34" y="0" width="12" height="6" rx="2" fill="#2E3833" /></svg>
    <i className="ls-bulb"></i><i className="ls-cone"></i><i className="ls-floor"></i>
  </div>`;
}
export function AcScene19({ on, mode = 'cool' }: any) {
  return html`<div className=${cx('acscene', on && 'on', 'm-' + mode)}>
    <div className="ac-unit"><i className="ac-led"></i><i className="ac-flap"></i></div>
    <div className="ac-air">${[0, 1, 2, 3, 4, 5].map((i: number) => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
  </div>`;
}
export function PurifierScene19({ on, pm = 4 }: any) {
  const q = pm <= 12 ? 'good' : pm <= 35 ? 'mid' : 'bad';
  return html`<div className=${cx('pscene', on && 'on', 'q-' + q)}>
    <div className="ps-tower"><i className="ps-ring"></i><i className="ps-grill"></i></div>
    <div className="ps-dust">${[0, 1, 2, 3, 4, 5, 6, 7].map((i: number) => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
    <div className="ps-clean">${[0, 1, 2].map((i: number) => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
  </div>`;
}
export function PlantScene19({ m = 26 }: any) {
  return html`<div className=${cx('plscene', m < 30 && 'dry')}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><g className="pl-leaves"><path d="M50 62 C30 52 24 34 30 20 C44 30 50 44 50 62Z" fill="#5E9A5A" /><path d="M50 62 C70 50 78 34 72 18 C58 28 50 44 50 62Z" fill="#4F8A4C" /><path d="M50 64 C46 44 50 28 58 16 C62 34 56 50 50 64Z" fill="#6FAA63" /></g><path d="M30 64 h40 l-5 30 h-30z" fill="#C98B5E" /><rect x="28" y="60" width="44" height="7" rx="2" fill="#B57A4F" /></svg>
    <span className="pl-bar"><i style=${{ height: m + '%' }}></i></span>
  </div>`;
}

/* —— Blocks —— */
let BID = 100;
