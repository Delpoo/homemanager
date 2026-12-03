/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, T, cx, useState, useEffect, useLayoutEffect, useRef } from './runtime.js';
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

/* Escape closes the innermost thing open (a list, a sheet, a block's editor), never the screen around it:
   the last one opened closes first, and only while it can be seen. A native dialog keeps its own Escape. */
type Esc = { el: () => Element | null; close: () => void };
const ESCS: Esc[] = [];
let escOn = false;
const seen = (el: Element | null) =>
  !!el && el.isConnected && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true } as any) : el.getClientRects().length > 0);
function escKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (e.composedPath().some(n => n instanceof HTMLDialogElement)) return;
  const top = [...ESCS].reverse().find(x => seen(x.el()));
  if (!top) return;
  e.preventDefault();
  e.stopPropagation();
  top.close();
}
/** While `active`, Escape runs `close` (listening starts as it is drawn, not a frame later). */
export function useEscape(active: boolean, close: () => void, ref: { current: Element | null }) {
  const fn = useRef(close);
  fn.current = close;
  useLayoutEffect(() => {
    if (!active) return;
    if (!escOn) {
      document.addEventListener('keydown', escKey, true);
      escOn = true;
    }
    const x: Esc = { el: () => ref.current, close: () => fn.current() };
    ESCS.push(x);
    return () => {
      const i = ESCS.indexOf(x);
      if (i >= 0) ESCS.splice(i, 1);
    };
  }, [active]);
}
/* A dropdown with symbols, groups and, for long lists, a search box (Drop22 + `search` and an «add» look). */
/* the part of the screen an element can draw in: every box around it that cuts what overflows (one that
   scrolls, or a card with rounded corners), across shadow roots, and the window */
function clipBox(el: Element): { top: number; bottom: number } {
  let top = 0,
    bottom = window.innerHeight;
  for (let n: Element | null = el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null); n; n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host || null)) {
    const cs = getComputedStyle(n);
    if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
      const r = n.getBoundingClientRect();
      top = Math.max(top, r.top);
      bottom = Math.min(bottom, r.bottom);
    }
  }
  return { top, bottom };
}
export function Drop23({ value, groups, onChange, label, icon, placeholder, wide, compact, search, add }: any) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [rt, setRt] = useState(false);
  const [room, setRoom] = useState<number | undefined>();
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const cur = (groups as Groups).flatMap(g => g[1]).find(o => o[0] === value);
  // Escape closes only the list, not the screen around it.
  useEscape(open, () => setOpen(false), ref);
  useLayoutEffect(() => {
    if (!open) return;
    const off = (e: Event) => {
      if (ref.current && !e.composedPath().includes(ref.current)) setOpen(false);
    };
    document.addEventListener('pointerdown', off, true);
    return () => document.removeEventListener('pointerdown', off, true);
  }, [open]);
  const toggle = () => {
    if (!open && ref.current) {
      // As in the mockup: up only when the whole list fits above; otherwise down, where it scrolls. What
      // can be seen is measured through every card or box that cuts it, so the list is never cut off:
      // when the room below is short, the list is shorter and scrolls inside.
      const r = ref.current.getBoundingClientRect();
      const box = clipBox(ref.current);
      const below = box.bottom - r.bottom - 10;
      const above = r.top - box.top - 10;
      const goUp = below < 310 && above >= 310;
      setUp(goUp);
      const space = goUp ? above : below;
      setRoom(space < 310 ? Math.max(140, space) : undefined);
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
    ${open && html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} style=${room ? { maxHeight: room } : null} role="listbox" aria-label=${label}>
      ${search && html`<label className="dd-q"><${Ic} n="search" s=${14} /><input value=${q} onInput=${(e: any) => setQ(e.target.value)} placeholder=${T('Buscar', 'Search')} aria-label=${T('Buscar', 'Search')} ref=${(el: HTMLInputElement | null) => el && requestAnimationFrame(() => el.focus())} /></label>`}
      ${gs.map(([g, opts], gi) => (opts.length ? html`<div key=${gi} className="dd-g">${g ? html`<span className="dd-gt">${g}</span>` : null}${opts.map(o => html`<button key=${String(o[0])} type="button" role="option" aria-selected=${o[0] === value} className=${cx('dd-row', o[0] === value && 'on')} disabled=${!!o[4]} title=${typeof o[4] === 'string' ? o[4] : o[2]} onClick=${() => { onChange(o[0], o); setOpen(false); }}><span className="dd-ic"><${Ic} n=${o[1]} s=${16} /></span><span className="dd-tx"><b className="ell">${o[2]}</b>${o[3] ? html`<small className="ell">${o[3]}</small>` : null}</span>${o[5] != null && o[5] !== '' ? html`<span className="dd-r">${o[5]}</span>` : o[0] === value ? html`<${Ic} n="check" s=${15} w=${2.4} />` : html`<span></span>`}</button>`)}</div>` : null))}
      ${gs.every(g => !g[1].length) && html`<span className="dd-none">${T('Nada con ese nombre', 'Nothing by that name')}</span>`}
    </div>`}
  </div>`;
}
export const Drop22 = (props: any) => html`<${Drop23} ...${props} search=${false} />`;

/* Icon-only choices in one row; the name shows on hover (or holding the finger) and the chosen
   one's name is written beside the row. options: [value, name, icon, badge?]. */
export function Tiles({ options, value, onChange, label, max, wrap }: any) {
  const [more, setMore] = useState(false);
  const shown = max && !more && options.length > max ? options.slice(0, max - 1) : options;
  const cur = options.find((o: any) => o[0] === value);
  return html`<div className=${cx('tiles', wrap && 'wrap')} role="radiogroup" aria-label=${label}>
    ${shown.map(([v, l, i, badge]: any) => html`<button key=${String(v)} type="button" role="radio" aria-checked=${value === v} className=${cx('tl', value === v && 'on')} onClick=${() => onChange(v)} title=${l} aria-label=${l}><${Ic} n=${i} s=${17} />${badge ? html`<i className="tl-b">${badge}</i>` : null}</button>`)}
    ${max && options.length > max && html`<button type="button" className=${cx('tl more', more && 'on')} onClick=${() => setMore(!more)} title=${more ? T('Menos', 'Fewer') : T('Ver todas', 'See all')} aria-expanded=${more}><${Ic} n=${more ? 'minus' : 'plus'} s=${15} w=${2.2} /></button>`}
    ${cur && !wrap && options.length <= 3 && html`<span className="tl-n">${cur[1]}</span>`}
  </div>`;
}
const PICK_ICONS = ['thermo', 'water', 'flash', 'gauge', 'power', 'snow', 'fire', 'fan', 'bulb', 'sun', 'moon', 'clock', 'battery', 'bell', 'home', 'ac'];
export function IconPick({ value, onChange, none }: any) {
  const [open, setOpen] = useState(false);
  const ref = useRef<any>(null);
  useEscape(open, () => setOpen(false), ref);
  return html`<span className="ipk" ref=${ref}>
    <button type="button" className="icp" onClick=${() => setOpen(!open)} aria-expanded=${open} title=${T('Elegir ícono', 'Choose icon')} aria-label=${T('Elegir ícono', 'Choose icon')}>${value ? html`<${Ic} n=${value} s=${17} />` : html`<span className="sub">—</span>`}</button>
    ${open && html`<span className="ipk-pop">
      ${none && html`<button type="button" className=${cx('ipk-b', !value && 'on')} onClick=${() => { onChange(''); setOpen(false); }} title=${T('Sin ícono', 'No icon')}><span className="sub">—</span></button>`}
      ${PICK_ICONS.map(n => html`<button key=${n} type="button" className=${cx('ipk-b', value === n && 'on')} onClick=${() => { onChange(n); setOpen(false); }} title=${n}><${Ic} n=${n} s=${17} /></button>`)}
    </span>`}
  </span>`;
}
const SWATCHES = ['#4F7A5A', '#3F7FBF', '#6F6BB8', '#D98B1F', '#D0453A', '#C2477F', '#1F2421', '#FFFFFF'];
function Swatches({ value, onChange, allowDefault, defaultLabel }: any) {
  const opts = allowDefault ? ['', ...SWATCHES] : SWATCHES;
  return html`<div className="swrow">
    ${opts.map(c => html`<button key=${c || 'def'} type="button" className=${cx('sw', (value || '') === c && 'on', !c && 'def')} style=${c ? { background: c } : null} title=${c || defaultLabel} aria-label=${c || defaultLabel} onClick=${() => onChange(c)}></button>`)}
    <label className="swb" title=${T('Otro color', 'Other colour')}><${Ic} n="dropper" s=${12} w=${2} /><input type="color" value=${/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#4F7A5A'} onChange=${(e: any) => onChange(e.target.value.toUpperCase())} aria-label=${T('Otro color', 'Other colour')} /></label>
  </div>`;
}
/* One colour as a small button; the swatches open below it. */
export function ColorBtn({ value, onChange, label, allowDefault, defaultLabel, align }: any) {
  const [open, setOpen] = useState(false);
  const ref = useRef<any>(null);
  useEscape(open, () => setOpen(false), ref);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => {
      if (ref.current && !e.composedPath().includes(ref.current)) setOpen(false);
    };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);
  return html`<span className="cbtn-w" ref=${ref}>
    <button type="button" className=${cx('cbtn', open && 'on')} onClick=${() => setOpen(!open)} title=${label} aria-label=${label} aria-expanded=${open}><span className=${cx('cdot2', !value && 'auto')} style=${value ? { background: value } : null}></span><${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${13} w=${2} c="#6B7A72" /></button>
    ${open && html`<span className=${cx('cbtn-pop', align === 'right' && 'r')}><${Swatches} value=${value} allowDefault=${allowDefault} defaultLabel=${defaultLabel} onChange=${(c: string) => { onChange(c); setOpen(false); }} /></span>`}
  </span>`;
}
