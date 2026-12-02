/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, T, cx, useState, useEffect, useRef } from './runtime.js';
import { ICONS } from './icons.js';

/** The mockup's small pieces, copied as they are (Ic, Tog, Seg, Row, Step19, ConfirmBar, Drop23).
 * The only change: inside the app they live in a shadow root, so «a tap outside» is read from
 * the event's path instead of its target. */

export function Ic({ n, s = 18, w = 1.8, c }: { n: string; s?: number; w?: number; c?: string }) {
  return html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke=${c || 'currentColor'} strokeWidth=${w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICONS[n] || ''}></path></svg>`;
}
export function Tog({ on, onChange, label, disabled }: any) {
  return html`<button type="button" className=${cx('tog', on && 'y')} role="switch" aria-checked=${!!on} aria-label=${label} title=${label} disabled=${disabled} onClick=${() => onChange(!on)}><i></i></button>`;
}
/* A segmented control. Each option: [value, label, icon?]. With an icon the label is only the tooltip. */
export function Seg({ value, options, onChange, label, small }: any) {
  return html`<div className=${cx('seg', small && 'small')} role="radiogroup" aria-label=${label} style=${{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    ${options.map(([v, l, icon]: any) => html`<button key=${String(v)} type="button" role="radio" aria-checked=${value === v} className=${cx('sg', value === v && 'on')} title=${l} aria-label=${l} onClick=${() => onChange(v)}>${icon ? html`<${Ic} n=${icon} s=${17} />` : l}</button>`)}
  </div>`;
}
export const Row = ({ icon, label, children, wide, top }: any) =>
  html`<div className=${cx('r', top && 'top')}><span className="ic">${icon && html`<${Ic} n=${icon} s=${17} />`}</span><span className="lb">${label}</span><div className=${cx('rc', wide && 'w')}>${children}</div></div>`;
export function ConfirmBar({ text, yes, onYes, onNo, icon = 'trash', tone = 'danger' }: any) {
  return html`<div className="confirm" role="alertdialog" aria-label=${text}>
    <${Ic} n="warn" s=${17} w=${2} c="#B23B32" />
    <span>${text}</span>
    <button type="button" className="btn" onClick=${onNo}>${T('Cancelar', 'Cancel')}</button>
    <button type="button" className=${'btn ' + tone} onClick=${onYes}><${Ic} n=${icon} s=${15} />${yes || T('Quitar', 'Remove')}</button>
  </div>`;
}
/* Minutes: typed freely; the arrows (and the keyboard arrows) jump between the usual values. */
export const DUR_STEPS = [0, 1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 720, 1440];
export function Step19({ value, onChange, unit, steps }: any) {
  const v = Number(value) || 0;
  const nx = (d: number) => {
    if (!steps) return v + d;
    if (d > 0) return steps.find((x: number) => x > v) ?? v + 60;
    const lo = steps.filter((x: number) => x < v);
    return lo.length ? lo[lo.length - 1] : 0;
  };
  return html`<span className="step19"><button type="button" onClick=${() => onChange(nx(-1))} aria-label=${T('Menos', 'Less')} title=${T('Menos', 'Less')}><${Ic} n="minus" s=${14} w=${2.4} /></button><input type="text" inputMode="decimal" value=${value} onInput=${(e: any) => { const n = e.target.value.replace(/[^0-9.,-]/g, '').replace(',', '.'); if (n === '-' || n.endsWith('.')) return; onChange(n === '' ? 0 : Number(n)); }} onKeyDown=${(e: any) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onChange(nx(e.key === 'ArrowUp' ? 1 : -1)); } }} aria-label=${unit} /><span className="u">${unit}</span><button type="button" onClick=${() => onChange(nx(1))} aria-label=${T('Más', 'More')} title=${T('Más', 'More')}><${Ic} n="plus" s=${14} w=${2.4} /></button></span>`;
}

/** One option of a dropdown: [value, icon, name, detail?, disabled?, right?]. */
export type Opt = [string, string, string, string?, (boolean | string)?, string?];
export type Groups = [string | null, Opt[]][];

/* A dropdown with symbols, groups and, for long lists, a search box (Drop22 + `search` and an «add» look). */
/* the nearest box that scrolls around an element, across shadow roots (the window when none) */
function scrollBox(el: Element): { top: number; bottom: number } {
  for (let n: Element | null = el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null); n; n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host || null)) {
    const o = getComputedStyle(n).overflowY;
    if (o === 'auto' || o === 'scroll') return n.getBoundingClientRect();
  }
  return { top: 0, bottom: window.innerHeight };
}
export function Drop23({ value, groups, onChange, label, icon, placeholder, wide, compact, search, add }: any) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [rt, setRt] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const cur = (groups as Groups).flatMap(g => g[1]).find(o => o[0] === value);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => {
      if (ref.current && !e.composedPath().includes(ref.current)) setOpen(false);
    };
    // Escape closes only the list: caught first, so the screen around it does not close too.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  const toggle = () => {
    if (!open && ref.current) {
      // Up only when the whole list fits above inside what scrolls: a list cut at the top cannot be scrolled to.
      const r = ref.current.getBoundingClientRect();
      const box = scrollBox(ref.current);
      const below = Math.min(window.innerHeight, box.bottom) - r.bottom;
      const above = r.top - Math.max(0, box.top);
      setUp(below < 340 && above >= 340);
      setRt(r.left + 300 > window.innerWidth - 8);
    }
    setOpen(!open);
    setQ('');
  };
  const ql = q.trim().toLowerCase();
  const gs: Groups = (groups as Groups).map(([g, opts]) => [
    g,
    ql ? opts.filter(o => (o[2] + ' ' + (o[3] || '') + ' ' + o[0]).toLowerCase().includes(ql)) : opts,
  ]);
  return html`<div className=${cx('dd22', open && 'open', wide && 'wide', compact && 'compact', add && 'add23')} ref=${ref}>
    <button type="button" className="dd-cur" onClick=${toggle} aria-expanded=${open} aria-haspopup="listbox" aria-label=${label} title=${label}>
      <span className="dd-ic"><${Ic} n=${cur ? cur[1] : icon || 'listSel'} s=${16} w=${add ? 2.2 : undefined} /></span>
      <span className="dd-tx"><b className="ell">${cur ? cur[2] : placeholder || ''}</b>${cur && cur[3] && !compact ? html`<small className="ell">${cur[3]}</small>` : null}</span>
      ${add ? null : html`<${Ic} n="chevDown" s=${15} w=${2} />`}
    </button>
    ${open && html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} role="listbox" aria-label=${label}>
      ${search && html`<label className="dd-q"><${Ic} n="search" s=${14} /><input value=${q} onInput=${(e: any) => setQ(e.target.value)} placeholder=${T('Buscar', 'Search')} aria-label=${T('Buscar', 'Search')} ref=${(el: HTMLInputElement | null) => el && requestAnimationFrame(() => el.focus())} /></label>`}
      ${gs.map(([g, opts], gi) => (opts.length ? html`<div key=${gi} className="dd-g">${g ? html`<span className="dd-gt">${g}</span>` : null}${opts.map(o => html`<button key=${String(o[0])} type="button" role="option" aria-selected=${o[0] === value} className=${cx('dd-row', o[0] === value && 'on')} disabled=${!!o[4]} title=${typeof o[4] === 'string' ? o[4] : o[2]} onClick=${() => { onChange(o[0], o); setOpen(false); }}><span className="dd-ic"><${Ic} n=${o[1]} s=${16} /></span><span className="dd-tx"><b className="ell">${o[2]}</b>${o[3] ? html`<small className="ell">${o[3]}</small>` : null}</span>${o[5] != null && o[5] !== '' ? html`<span className="dd-r">${o[5]}</span>` : o[0] === value ? html`<${Ic} n="check" s=${15} w=${2.4} />` : html`<span></span>`}</button>`)}</div>` : null))}
      ${gs.every(g => !g[1].length) && html`<span className="dd-none">${T('Nada con ese nombre', 'Nothing by that name')}</span>`}
    </div>`}
  </div>`;
}
export const Drop22 = (props: any) => html`<${Drop23} ...${props} search=${false} />`;
