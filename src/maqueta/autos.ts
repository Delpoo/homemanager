/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, render, T, LANG, cx, useState, useEffect, useRef } from './runtime.js';
import { Ic, Tog, Seg, Row, Step19, DUR_STEPS, ConfirmBar, Drop22, Drop23, useEscape } from './kit.js';
import {
  A23,
  C23,
  JOIN23,
  OPS23,
  W23,
  DAYS23,
  at23,
  buildCatalog,
  catalog,
  condNow23,
  condText23,
  ctlGroups23,
  ent23,
  entGroups23,
  flat23,
  fromHa23,
  haConfig,
  keyGroups23,
  leftTx,
  newAct23,
  newCond23,
  newWhen23,
  pinIcon23,
  setCatalog,
  stGroups23,
  svcList23,
  svcOf23,
  timerCall,
  timerDevGroups,
  timerKeyGroups,
  timerLook,
  timerPick,
  toHa23,
  trigText20,
  whenIc23,
  yaml23,
  type Auto,
  type Timer,
  type TimerPick,
} from './autos-model.js';
import { AUTOMATIONS_CSS } from './autos-css.js';
import { AUTOMATION_PREFIX, newAutomationId } from '../model/automations.js';
import type { Configuration, Hass } from '../card/types.js';

/** Settings › Automations, the mockup's v23 screen running on Home Assistant:
 * the list with each one's switch, and inside, When → Only if → Do, «Run now», History and
 * «</>» (what is saved in HA). Changes are saved in Home Assistant as you make them, as the
 * mockup shows them applied at once. ★ «Button in Now» lives in the plan (`pinnedAutomations`). */

interface Item {
  u: Auto;
  entityId: string | null;
  on: boolean;
  /** Not in Home Assistant yet: its id comes from the name it has when first saved. */
  fresh?: boolean;
  /** What draws it: stays the same when its first save gives it its real id, so nothing open closes. */
  key?: string;
}
interface Api {
  list: Item[] | null;
  error: string;
  open: string;
  pins: string[];
  upd(id: string, p: any): void;
  setOn(id: string, on: boolean): void;
  setStar(id: string, on: boolean): void;
  create(): void;
  remove(id: string): void;
  run(id: string): Promise<{ start: number }>;
  trace(id: string, since: number): Promise<{ done: boolean; ok: boolean; error: string } | null>;
  runs(id: string): Promise<[string, 'ok' | 'fail'][]>;
  setOpen(id: string): void;
  /** Running timers, as Home Assistant has them (null until it answers). */
  timers: Timer[] | null;
  startTimer(p: TimerPick): Promise<void>;
  cancelTimer(id: string): void;
  subs: Set<() => void>;
}

// —— The editors (as in the mockup) ————————————————————————————————————————

const trashBtn23 = (fn: () => void, label?: string) =>
  html`<button type="button" className="ib sm" onClick=${fn} title=${label || T('Quitar', 'Remove')} aria-label=${label || T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button>`;
function Days23({ days, set }: any) {
  return html`<span className="days">${DAYS23().map((dn, di) => html`<button key=${di} type="button" className=${cx('dayb', days.includes(di) && 'on')} aria-pressed=${days.includes(di)} onClick=${() => set(days.includes(di) ? days.filter((d: number) => d !== di) : [...days, di].sort())}>${dn}</button>`)}</span>`;
}
/* a number with the unit of its entity: when Home Assistant does not give one, none is shown */
const NumOp23 = ({ x, set }: any) =>
  html`<${Seg} small value=${x.op} options=${[['above', T('más de', 'above')], ['below', T('menos de', 'below')]]} onChange=${(v: string) => set({ op: v })} label=${T('Límite', 'Limit')} /><${Step19} value=${x.v} onChange=${(v: number) => set({ v })} unit=${ent23(x.e)?.unit || ''} steps=${null} />`;
const For23 = ({ x, set }: any) =>
  html`<span className="for23"><span className="sub">${T('durante', 'for')}</span><${Step19} value=${x.for || 0} onChange=${(v: number) => set({ for: v })} unit="min" steps=${DUR_STEPS} /></span>`;
const firstOpt = (id: string) => ent23(id)?.opts?.[0]?.[0] ?? '';
const roundSt = (id: string) => {
  const st = ent23(id)?.st;
  return Number.isFinite(st) ? Math.round(st) : 0;
};
function WhenRow23({ w, set, del }: any) {
  const [ic, n] = W23[w.k]!;
  return html`<div className="au-row">
    <div className="au-rh"><span className="tile"><${Ic} n=${ic} s=${15} /></span><b>${T(...n)}</b>${trashBtn23(del)}</div>
    ${w.k === 'time' && html`<div className="au-f"><input type="time" className="tx tm" value=${w.at} onInput=${(e: any) => set({ at: e.target.value })} aria-label=${T('Hora', 'Time')} /><${Days23} days=${w.days} set=${(d: number[]) => set({ days: d })} /></div>`}
    ${w.k === 'sun' && html`<div className="au-f"><${Seg} small value=${w.ev} options=${[['sunrise', T('Sale el sol', 'Sunrise')], ['sunset', T('Se pone el sol', 'Sunset')]]} onChange=${(v: string) => set({ ev: v })} label=${T('Sol', 'Sun')} /></div>
      <div className="au-f"><${Step19} value=${w.min} onChange=${(v: number) => set({ min: v })} unit="min" steps=${DUR_STEPS} />${w.min > 0 ? html`<${Seg} small value=${w.dir} options=${[['before', T('antes', 'before')], ['after', T('después', 'after')]]} onChange=${(v: string) => set({ dir: v })} label=${T('Antes o después', 'Before or after')} />` : html`<span className="sub">${T('justo', 'exactly')}</span>`}</div>`}
    ${w.k === 'state' && html`<${Drop23} wide search value=${w.e} groups=${entGroups23(e => e.k === 'state' && !!e.opts?.length)} onChange=${(v: string) => set({ e: v, to: firstOpt(v) })} label=${T('Qué cambia', 'What changes')} placeholder=${T('Elegir', 'Choose')} />
      <div className="au-f"><span className="sub">${T('pasa a', 'becomes')}</span><${Drop23} compact value=${w.to} groups=${stGroups23(w.e)} onChange=${(v: string) => set({ to: v })} label=${T('Pasa a', 'Becomes')} /><${For23} x=${w} set=${set} /></div>`}
    ${w.k === 'num' && html`<${Drop23} wide search value=${w.e} groups=${entGroups23(e => e.k === 'num')} onChange=${(v: string) => set({ e: v, v: roundSt(v) })} label=${T('Qué valor', 'Which value')} placeholder=${T('Elegir', 'Choose')} />
      <div className="au-f"><${NumOp23} x=${w} set=${set} /><${For23} x=${w} set=${set} /></div>`}
  </div>`;
}
function WhenList23({ list, set }: any) {
  return html`<div className="col l23">
    ${list.map((w: any, i: number) => html`<div key=${i} className="col l23">${i > 0 && html`<span className="join23">${T('o', 'or')}</span>`}<${WhenRow23} w=${w} set=${(p: any) => set((l: any[]) => at23(l, i, p))} del=${() => set((l: any[]) => l.filter((_, j) => j !== i))} /></div>`)}
    ${!list.length && html`<span className="sub">${T('Sólo con el botón en Ahora', 'Only with the button in Now')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${T('Agregar cuándo', 'Add a when')} groups=${[[null, Object.entries(W23).map(([k, [ic, n]]) => [k, ic, T(...n)])]]} onChange=${(k: string) => set((l: any[]) => [...l, newWhen23(k)])} label=${T('Agregar cuándo', 'Add a when')} />
  </div>`;
}
function CondRow23({ c, set, del, depth }: any): any {
  if (c.k === 'group') return html`<${CondGroup23} g=${c} set=${(p: any) => set(typeof p === 'function' ? p : (x: any) => ({ ...x, ...p }))} depth=${depth + 1} del=${del} />`;
  const ok = condNow23(c);
  return html`<div className="au-row">
    <div className="au-rh"><span className="tile"><${Ic} n=${C23[c.k]![0]} s=${15} /></span><b>${T(...C23[c.k]![1])}</b><span className="row" style=${{ gap: 4 }}><i className=${cx('led', ok ? 'ok' : 'off')} title=${ok ? T('Ahora se cumple', 'True now') : T('Ahora no se cumple', 'False now')}></i>${trashBtn23(del)}</span></div>
    ${c.k === 'state' && html`<${Drop23} wide search value=${c.e} groups=${entGroups23(e => e.k === 'state' && !!e.opts?.length)} onChange=${(v: string) => set({ e: v, is: firstOpt(v) })} label=${T('Qué', 'What')} placeholder=${T('Elegir', 'Choose')} />
      <div className="au-f"><span className="sub">${T('está', 'is')}</span><${Drop23} compact value=${c.is} groups=${stGroups23(c.e)} onChange=${(v: string) => set({ is: v })} label=${T('Está', 'Is')} /><${For23} x=${c} set=${set} /></div>`}
    ${c.k === 'num' && html`<${Drop23} wide search value=${c.e} groups=${entGroups23(e => e.k === 'num')} onChange=${(v: string) => set({ e: v, v: roundSt(v) })} label=${T('Qué valor', 'Which value')} placeholder=${T('Elegir', 'Choose')} /><div className="au-f"><${NumOp23} x=${c} set=${set} /></div>`}
    ${c.k === 'time' && html`<div className="au-f"><span className="sub">${T('entre', 'between')}</span><input type="time" className="tx tm" value=${c.after} onInput=${(e: any) => set({ after: e.target.value })} aria-label=${T('Desde', 'From')} /><span className="sub">${T('y', 'and')}</span><input type="time" className="tx tm" value=${c.before} onInput=${(e: any) => set({ before: e.target.value })} aria-label=${T('Hasta', 'To')} /></div><div className="au-f"><${Days23} days=${c.days} set=${(d: number[]) => set({ days: d })} /></div>`}
    ${c.k === 'sun' && html`<div className="au-f"><${Seg} small value=${c.is} options=${[['day', T('De día', 'Daytime'), 'sun'], ['night', T('De noche', 'Night-time'), 'moon']]} onChange=${(v: string) => set({ is: v })} label=${T('Sol', 'Sun')} /><span className="sub">sun.sun</span></div>`}
  </div>`;
}
/* a group: all of them (and), any of them (or) or none of them (nor); groups go inside groups */
function CondGroup23({ g, set, depth = 0, del }: any): any {
  const ok = condNow23(g);
  const items = g.items || [];
  const setItems = (fn: (l: any[]) => any[]) => set((x: any) => ({ ...x, items: fn(x.items || []) }));
  return html`<div className=${cx('cg23', 'op-' + g.op, depth > 0 && 'nested')}>
    <div className="cg-h"><${Seg} small value=${g.op} options=${OPS23()} onChange=${(v: string) => set((x: any) => ({ ...x, op: v }))} label=${T('Cuáles se cumplen', 'Which must be true')} /><i className=${cx('led', ok ? 'ok' : 'off')} title=${ok ? T('Ahora se cumple', 'True now') : T('Ahora no se cumple', 'False now')}></i>${depth > 0 ? trashBtn23(del, T('Quitar el grupo', 'Remove the group')) : html`<span></span>`}</div>
    ${items.map((c: any, i: number) => html`<div key=${i} className="col l23">${i > 0 && html`<span className=${cx('join23', 'op-' + g.op)}>${JOIN23(g.op)}</span>`}<${CondRow23} c=${c} depth=${depth} set=${(p: any) => setItems(l => at23(l, i, p))} del=${() => setItems(l => l.filter((_, j) => j !== i))} /></div>`)}
    ${!items.length && depth === 0 && html`<span className="sub">${T('Sin condiciones: corre siempre', 'No conditions: it always runs')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${depth > 0 ? T('Agregar al grupo', 'Add to the group') : T('Agregar condición', 'Add a condition')} groups=${[[null, Object.entries(C23).filter(([k]) => k !== 'group' || depth < 2).map(([k, [ic, n]]) => [k, ic, T(...n)])]]} onChange=${(k: string) => setItems(l => [...l, newCond23(k)])} label=${T('Agregar condición', 'Add a condition')} />
  </div>`;
}
const NOTIFY_GROUPS = () => {
  const n = catalog().notify;
  return [
    [T('Teléfonos', 'Phones'), n.filter(x => x.phone).map(x => [x.id, x.ic, x.n, x.id])],
    [T('Otros avisos', 'Other notifiers'), n.filter(x => !x.phone && x.id !== 'hm').map(x => [x.id, x.ic, x.n, x.id])],
    [T('En HomeManager', 'In HomeManager'), n.filter(x => x.id === 'hm').map(x => [x.id, x.ic, x.n, T('Bloque Alertas', 'Alerts block')])],
  ];
};
function ActRow23({ a, set, del, i, up, depth }: any): any {
  const [ic, n] = A23[a.k]!;
  const s = a.k === 'svc' ? svcOf23(a.e, a.svc) : null;
  const v = s?.[3];
  return html`<div className=${cx('au-row', a.k === 'if' && 'if23')}>
    <div className="au-rh"><span className="au-n">${i + 1}</span><b><${Ic} n=${ic} s=${15} /> ${T(...n)}</b><span className="row" style=${{ gap: 0 }}>${i > 0 && html`<button type="button" className="ib sm" onClick=${up} title=${T('Antes', 'Earlier')} aria-label=${T('Antes', 'Earlier')}><${Ic} n="chevUp" s=${15} w=${2} /></button>`}${trashBtn23(del)}</span></div>
    ${a.k === 'key' && html`<${Drop23} wide value=${a.rid} groups=${ctlGroups23()} onChange=${(r: string) => set({ rid: r, key: keyGroups23(r)[0][1][0]?.[0] ?? '' })} label=${T('Qué control', 'Which remote')} placeholder=${catalog().remotes.length ? T('Elegir', 'Choose') : T('No hay controles aprendidos', 'No learned remotes')} /><${Drop23} wide value=${a.key} groups=${keyGroups23(a.rid)} onChange=${(k: string) => set({ key: k })} label=${T('Qué botón', 'Which button')} placeholder=${T('Elegir', 'Choose')} />`}
    ${a.k === 'svc' && html`<${Drop23} wide search value=${a.e} groups=${entGroups23(x => !!x.svc)} onChange=${(e: string) => set({ e, svc: svcList23(e)[0]?.[0] ?? '', val: undefined })} label=${T('Qué aparato', 'Which device')} placeholder=${T('Elegir', 'Choose')} />
      <div className="au-f"><${Drop23} compact value=${a.svc} groups=${[[null, svcList23(a.e).map(x => [x[0], x[2], T(...x[1])])]]} onChange=${(x: string) => set({ svc: x, val: undefined })} label=${T('Qué hace', 'What it does')} />
      ${v && (v[1] === 'mode' ? html`<${Drop23} compact value=${a.val ?? firstOpt(a.e)} groups=${stGroups23(a.e)} onChange=${(x: string) => set({ val: x })} label=${T('Modo', 'Mode')} />` : html`<${Step19} value=${a.val ?? v[4]} onChange=${(x: number) => set({ val: Math.max(v[2], Math.min(v[3], x)) })} unit=${v[1]} steps=${null} />`)}</div>`}
    ${a.k === 'notify' && html`<${Drop23} wide value=${a.to} groups=${NOTIFY_GROUPS()} onChange=${(x: string) => set({ to: x })} label=${T('A quién', 'To whom')} /><input className="tx" value=${a.msg || ''} placeholder=${T('Mensaje', 'Message')} onInput=${(ev: any) => set({ msg: ev.target.value })} aria-label=${T('Mensaje', 'Message')} />`}
    ${a.k === 'wait' && html`<div className="au-f"><${Step19} value=${a.min} onChange=${(x: number) => set({ min: x })} unit="min" steps=${DUR_STEPS} /></div>`}
    ${a.k === 'if' && html`<${CondGroup23} g=${a.cond} set=${(fn: any) => set((x: any) => ({ ...x, cond: fn(x.cond) }))} depth=${0} />
      <div className="br23"><span className="mini">${T('Entonces', 'Then')}</span><${ActList23} list=${a.then} set=${(fn: any) => set((x: any) => ({ ...x, then: fn(x.then) }))} depth=${depth + 1} /></div>
      <div className="br23 else"><span className="mini">${T('Si no', 'Else')}</span><${ActList23} list=${a.else} set=${(fn: any) => set((x: any) => ({ ...x, else: fn(x.else) }))} depth=${depth + 1} /></div>`}
  </div>`;
}
function ActList23({ list, set, depth = 0 }: any): any {
  const setAt = (i: number, p: any) => set((l: any[]) => at23(l, i, typeof p === 'function' ? p : (x: any) => ({ ...x, ...p })));
  return html`<div className="col l23">
    ${list.map((a: any, i: number) => html`<${ActRow23} key=${i} a=${a} i=${i} depth=${depth} set=${(p: any) => setAt(i, p)} del=${() => set((l: any[]) => l.filter((_, j) => j !== i))} up=${() => set((l: any[]) => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} />`)}
    ${!list.length && depth === 0 && html`<span className="sub">${T('Agregá lo que tiene que hacer, en orden.', 'Add what it has to do, in order.')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${T('Agregar acción', 'Add an action')} groups=${[[null, Object.entries(A23).filter(([k]) => k !== 'if' || depth < 1).map(([k, [ic, n]]) => [k, ic, T(...n)])]]} onChange=${(k: string) => set((l: any[]) => [...l, newAct23(k)])} label=${T('Agregar acción', 'Add an action')} />
  </div>`;
}

// —— The screen ————————————————————————————————————————————————————————————

function useApi(api: Api): Api {
  const [, f] = useState(0);
  useEffect(() => {
    const g = () => f(x => x + 1);
    api.subs.add(g);
    g(); // anything that changed before this first subscription
    return () => void api.subs.delete(g);
  }, [api]);
  return api;
}
/* the index of the first step that waits: a run shown here goes no further until HA says it finished */
const firstWait = (acts: any[]): number => {
  const steps: any[] = [];
  const walk = (l: any[]) =>
    (l || []).forEach(a => {
      if (a.k === 'if') {
        steps.push(a);
        walk(condNow23(a.cond) ? a.then : a.else);
      } else steps.push(a);
    });
  walk(acts);
  const i = steps.findIndex(a => a.k === 'wait');
  return i < 0 ? steps.length : i;
};
function AjAutos({ api: api0 }: { api: Api }) {
  const api = useApi(api0);
  const open = api.open;
  const setOpen = (v: string) => api.setOpen(v);
  const [ask, setAsk] = useState('');
  const [run, setRun] = useState<any>(null);
  const [hist, setHist] = useState('');
  const [runs, setRuns] = useState<[string, string][] | null>(null);
  const [code, setCode] = useState('');
  const [nt, setNt] = useState<TimerPick | null>(null);
  const [, tick] = useState(0);
  // Escape closes what is open inside, the last first (an automation, a new timer, the question),
  // before the screen itself.
  const root = useRef<HTMLDivElement>(null);
  useEscape(!!open, () => setOpen(''), root);
  useEscape(!!nt, () => setNt(null), root);
  useEscape(!!ask, () => setAsk(''), root);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!run || run.i >= run.stop) return;
    const t = setTimeout(() => setRun((r: any) => r && { ...r, i: r.i + 1 }), 650);
    return () => clearTimeout(t);
  }, [run && run.i, run && run.stop]);
  // Home Assistant's own record of the run says when it finished and how.
  useEffect(() => {
    if (!run || run.result) return;
    let n = 0;
    const t = setInterval(async () => {
      n++;
      const r = await api.trace(run.id, run.start).catch(() => null);
      if (r?.done) {
        clearInterval(t);
        setRun((x: any) => x && x.id === run.id && { ...x, i: x.steps.length, stop: x.steps.length, result: r.ok ? 'ok' : 'fail', error: r.error });
      } else if (n > 120) clearInterval(t);
    }, 1500);
    return () => clearInterval(t);
  }, [run && run.id, run && run.start, run && !!run.result]);
  const startRun = async (u: Auto) => {
    const steps = flat23(u.acts);
    setRun({ id: u.id, i: 0, stop: firstWait(u.acts), ok: condNow23(u.only), steps, start: 0, result: '' });
    try {
      const { start } = await api.run(u.id);
      setRun((r: any) => r && r.id === u.id && { ...r, start });
    } catch (e) {
      setRun((r: any) => r && { ...r, i: 0, stop: 0, result: 'fail', error: e instanceof Error ? e.message : String(e) });
    }
  };
  const showHist = (u: Auto) => {
    if (hist === u.id) return setHist('');
    setHist(u.id);
    setRuns(null);
    api.runs(u.id).then(setRuns, () => setRuns([]));
  };
  const upd = (id: string, p: any) => api.upd(id, p);
  const card = (n: number, title: string, body: any) => html`<div className="au-card"><div className="au-h"><i>${n}</i><b>${title}</b></div>${body}</div>`;
  const editor = (it: Item) => {
    const u = it.u;
    const star = api.pins.includes(u.id);
    return html`<div className="au-ed au23">
    <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${u.name} onInput=${(e: any) => upd(u.id, { name: e.target.value })} aria-label=${T('Nombre', 'Name')} /><//>
    <${Row} icon="star" label=${T('Botón en Ahora', 'Button in Now')}><span></span><${Tog} on=${star} onChange=${(v: boolean) => api.setStar(u.id, v)} label=${T('Botón en Ahora', 'Button in Now')} /><//>
    ${card(1, T('Cuando', 'When'), html`<${WhenList23} list=${u.when} set=${(fn: any) => upd(u.id, (x: Auto) => ({ when: fn(x.when) }))} />`)}
    ${card(2, T('Sólo si', 'Only if'), html`<${CondGroup23} g=${u.only} set=${(fn: any) => upd(u.id, (x: Auto) => ({ only: typeof fn === 'function' ? fn(x.only) : { ...x.only, ...fn } }))} depth=${0} />`)}
    ${card(3, T('Hacer', 'Do'), html`<${ActList23} list=${u.acts} set=${(fn: any) => upd(u.id, (x: Auto) => ({ acts: fn(x.acts) }))} depth=${0} />`)}
    ${run && run.id === u.id && html`<div className="au-run">${!run.ok && html`<div className="ar-step now"><i className="led warn"></i><span>${T('Hoy no correría: ', 'It would not run now: ')}${condText23(u.only)}</span></div>`}${run.steps.map((t: string, i: number) => html`<div key=${i} className=${cx('ar-step', i < run.i ? 'done' : i === run.i ? 'now' : '')}><i className=${cx('led', i < run.i ? (run.result === 'fail' && i === run.steps.length - 1 ? 'bad' : 'ok') : i === run.i ? 'ha' : 'off')}></i><span>${t}</span></div>`)}${run.result === 'ok' && html`<b className="ar-ok">${T('Listo: corrió bien.', 'Done: it ran fine.')}</b>`}${run.result === 'fail' && html`<b className="ar-ok bad">${T('Falló', 'Failed')}${run.error ? ': ' + run.error : ''}</b>`}</div>`}
    ${hist === u.id && html`<div className="tl19">${runs === null ? html`<div className="tl-row"><i className="led ha"></i><span className="sub">${T('Cargando…', 'Loading…')}</span><span></span></div>` : runs.length ? runs.map(([t, r], i) => html`<div key=${i} className="tl-row"><i className=${cx('led', r === 'ok' ? 'ok' : 'bad')}></i><b>${t}</b><span className=${cx('vchip', r === 'ok' ? 'yes' : 'no')}>${r === 'ok' ? T('Bien', 'Fine') : T('Falló', 'Failed')}</span></div>`) : html`<div className="tl-row"><i className="led off"></i><span className="sub">${T('Todavía no corrió.', 'It has not run yet.')}</span><span></span></div>`}</div>`}
    ${code === u.id && html`<pre className="yaml23" aria-label=${T('Cómo queda en Home Assistant', 'How it is saved in Home Assistant')}>${yaml23(toHa23(u))}</pre>`}
    <div className="foot19"><span className="row" style=${{ gap: 6, flexWrap: 'wrap' }}><button type="button" className="btn" data-nav="1" disabled=${!u.acts.length || !it.entityId} onClick=${() => startRun(u)}><${Ic} n="play" s=${15} />${T('Probar ahora', 'Run now')}</button><button type="button" className=${cx('btn', hist === u.id && 'on')} data-nav="1" onClick=${() => showHist(u)}><${Ic} n="clock" s=${15} />${T('Historial', 'History')}</button><button type="button" className=${cx('ib', code === u.id && 'on')} data-nav="1" onClick=${() => setCode(code === u.id ? '' : u.id)} title=${T('Cómo queda en Home Assistant', 'How it is saved in Home Assistant')} aria-label=${T('Cómo queda en Home Assistant', 'How it is saved in Home Assistant')}><${Ic} n="code23" s=${17} /></button></span><button type="button" className="ib danger" onClick=${() => setAsk(u.id)} title=${T('Borrar automatización', 'Delete automation')} aria-label=${T('Borrar automatización', 'Delete automation')}><${Ic} n="trash" s=${16} /></button></div>
    ${ask === u.id && html`<${ConfirmBar} text=${(LANG() === 'es' ? '¿Borrar «' : 'Delete «') + u.name + '»?'} yes=${T('Borrar', 'Delete')} onYes=${() => { api.remove(u.id); setAsk(''); setOpen(''); }} onNo=${() => setAsk('')} />`}
  </div>`;
  };
  const list = api.list;
  const tm = api.timers;
  return html`<div className="sc-ajustes" ref=${root}><div className="root"><div className="aj19 v15">
    <div className="sec"><span>${T('Automatizaciones', 'Automations')} · ${list ? list.length : '…'}</span></div>
    ${api.error && html`<div className="au-err" role="alert"><${Ic} n="warn" s=${15} w=${2} /><span>${api.error}</span></div>`}
    <div className="card">${list === null ? html`<div className="li"><i className="led ha"></i><span className="sub">${T('Cargando…', 'Loading…')}</span><span></span></div>` : list.length ? list.map(it => { const u = it.u; return html`<div key=${it.key ?? u.id} className=${cx('alrow', open === u.id && 'open')}>
      <div className="li alr aur"><span className="tile"><${Ic} n=${whenIc23(u)} s=${15} /></span><button type="button" className="t tbtn" onClick=${() => { setOpen(open === u.id ? '' : u.id); setRun(null); setCode(''); setHist(''); }} aria-expanded=${open === u.id}><b className="ell">${u.name}</b><small className="ell">${u.when.length ? u.when.map(trigText20).join(' · ') : T('Sólo con el botón en Ahora', 'Only with the button in Now')} → ${u.acts.length} ${u.acts.length === 1 ? T('acción', 'action') : T('acciones', 'actions')}</small></button><${Tog} on=${it.on} disabled=${!it.entityId} onChange=${(v: boolean) => api.setOn(u.id, v)} label=${T('Activa', 'Active') + ' · ' + u.name} /></div>
      ${open === u.id && editor(it)}
    </div>`; }) : html`<div className="li"><i className="led off"></i><span className="sub">${T('Todavía no hay automatizaciones.', 'No automations yet.')}</span><span></span></div>`}</div>
    <button type="button" className="btn w" disabled=${list === null} onClick=${() => api.create()}><${Ic} n="plus" s=${16} w=${2.2} />${T('Nueva automatización', 'New automation')}</button>
    <div className="sec"><span>${T('Temporizadores', 'Timers')} · ${tm ? tm.length : '…'}</span></div>
    <div className="card">${tm && tm.length ? tm.map(t => { const [ic, dn, kn] = timerLook(t); return html`<div key=${t.id} className="li tmr"><span className="tile"><${Ic} n=${ic} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${dn} › ${kn}</b><span className="sub">${T('en', 'in')} ${leftTx(t.end)}</span></span><button type="button" className="ib sm" onClick=${() => api.cancelTimer(t.id)} title=${T('Cancelar temporizador', 'Cancel timer')} aria-label=${T('Cancelar temporizador', 'Cancel timer')}><${Ic} n="close" s=${15} w=${2} /></button></div>`; }) : html`<div className="li"><i className="led off"></i><span className="sub">${tm ? T('No hay temporizadores corriendo.', 'No timers running.') : T('Cargando…', 'Loading…')}</span><span></span></div>`}</div>
    ${nt ? html`<div className="card pad col" style=${{ gap: 8, overflow: 'visible' }}><${Drop22} wide value=${nt.dev} groups=${timerDevGroups()} onChange=${(v: string) => setNt(timerPick(v, nt.min))} label=${T('Aparato', 'Device')} /><${Drop22} wide value=${nt.key} groups=${timerKeyGroups(nt.dev)} onChange=${(v: string) => setNt({ ...nt, key: v })} label=${T('Qué hace', 'What it does')} /><div className="row" style=${{ gap: 8 }}><span className="sub">${T('En', 'In')}</span><${Step19} value=${nt.min} onChange=${(v: number) => setNt({ ...nt, min: Math.min(1440, Math.max(1, v)) })} unit="min" steps=${DUR_STEPS} /></div><div className="foot19"><button type="button" className="btn" onClick=${() => setNt(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" disabled=${!nt.key} onClick=${() => { void api.startTimer(nt); setNt(null); }}><${Ic} n="play" s=${15} />${T('Iniciar', 'Start')}</button></div></div>` : html`<button type="button" className="btn w" disabled=${!tm || !timerPick()} onClick=${() => setNt(timerPick())}><${Ic} n="clock" s=${16} />${T('Nuevo temporizador', 'New timer')}</button>`}
  </div></div></div>`;
}

// —— Home Assistant ————————————————————————————————————————————————————————

const when = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const hm = d.toLocaleTimeString(LANG() === 'es' ? 'es' : 'en', { hour: '2-digit', minute: '2-digit', hour12: false });
  const label =
    diff === 0
      ? T('hoy', 'today')
      : diff === 1
        ? T('ayer', 'yesterday')
        : diff < 7
          ? d.toLocaleDateString(LANG() === 'es' ? 'es' : 'en', { weekday: 'short' }).replace('.', '')
          : d.toLocaleDateString(LANG() === 'es' ? 'es' : 'en', { day: 'numeric', month: 'short' }).replace('.', '');
  return label + ' ' + hm;
};
const automationEntity = (hass: Hass | undefined, id: string): string | null => {
  for (const [entityId, entity] of Object.entries(hass?.states ?? {}))
    if (entityId.startsWith('automation.') && entity.attributes?.id === id) return entityId;
  return null;
};
export interface Trace {
  timestamp?: { start?: string; finish?: string };
  state?: string;
  script_execution?: string | null;
  error?: string;
}
export const traceOk = (t: Trace) => !t.error && !['error', 'failed_single', 'failed_conditions', 'aborted'].includes(t.script_execution ?? '');

export class Automations23 extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private hass?: Hass;
  private configuration?: Configuration;
  private changed?: (next: Configuration) => void;
  private items: Item[] | null = null;
  private loading = false;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private drawn = 0;
  private drawTimer?: ReturnType<typeof setTimeout>;
  /** Tells the sheet which plan actions automations use (none: they call HA directly). */
  onList?: (ids: Set<string>) => void;
  private timersOff?: () => void;
  private timersAsked = false;
  private api: Api = {
    timers: null,
    startTimer: async p => {
      if (!this.hass?.callWS) return;
      try {
        await this.hass.callWS({ type: 'homemanager/timers/start', ...timerCall(p) });
        if (this.api.error) this.api.error = '';
      } catch (e) {
        this.fail(e);
      }
    },
    cancelTimer: id => {
      if (this.api.timers) this.api.timers = this.api.timers.filter(t => t.id !== id);
      this.notify();
      this.hass?.callWS?.({ type: 'homemanager/timers/cancel', timer_id: id }).catch(e => this.fail(e));
    },
    list: null,
    error: '',
    open: '',
    pins: [],
    subs: new Set(),
    setOpen: id => {
      const before = this.api.open;
      if (before && before !== id) void this.flush(before);
      this.api.open = id;
      this.notify();
    },
    upd: (id, p) => {
      const it = this.items?.find(x => x.u.id === id);
      if (!it) return;
      it.u = { ...it.u, ...(typeof p === 'function' ? p(it.u) : p) };
      this.publish();
      this.saveSoon(id, it.fresh ? 2500 : 900);
    },
    setOn: (id, on) => {
      const it = this.items?.find(x => x.u.id === id);
      if (!it?.entityId || !this.hass?.callService) return;
      it.on = on;
      this.publish();
      this.hass.callService('automation', on ? 'turn_on' : 'turn_off', {}, { entity_id: it.entityId }).catch(e => this.fail(e));
    },
    setStar: (id, on) => {
      if (!this.configuration) return;
      const it = this.items?.find(x => x.u.id === id);
      const next = structuredClone(this.configuration);
      const pins = next.pinnedAutomations ?? [];
      const at = pins.findIndex(pin => pin.id === id);
      if (on && it && at >= 0) pins[at] = { id, icon: pinIcon23(it.u) };
      else if (on && it) pins.push({ id, icon: pinIcon23(it.u) });
      else if (at >= 0) pins.splice(at, 1);
      if (pins.length) next.pinnedAutomations = pins.slice(0, 12);
      else delete next.pinnedAutomations;
      this.configuration = next;
      this.changed?.(next);
      this.publish();
    },
    create: () => {
      const name = T('Automatización nueva', 'New automation');
      const u: Auto = { id: 'new-' + Date.now().toString(36), name, when: [], only: { op: 'and', items: [] }, acts: [] };
      this.items = [...(this.items ?? []), { u, entityId: null, on: true, fresh: true, key: u.id }];
      this.api.open = u.id;
      this.publish();
    },
    remove: id => {
      const fresh = this.items?.find(x => x.u.id === id)?.fresh;
      this.items = (this.items ?? []).filter(x => x.u.id !== id);
      clearTimeout(this.timers.get(id));
      this.timers.delete(id);
      if (this.api.pins.includes(id)) this.api.setStar(id, false);
      this.publish();
      if (!fresh) this.hass?.callApi?.('DELETE', `config/automation/config/${encodeURIComponent(id)}`).catch(e => this.fail(e));
    },
    run: async id => {
      await this.flush(id);
      const it = this.items?.find(x => x.u.id === id);
      if (!it?.entityId || !this.hass?.callService) throw new Error(T('Home Assistant todavía no la cargó.', 'Home Assistant has not loaded it yet.'));
      const start = Date.now() - 2000;
      await this.hass.callService('automation', 'trigger', { skip_condition: true }, { entity_id: it.entityId });
      return { start };
    },
    trace: async (id, since) => {
      const all = await this.traces(id);
      const t = all.find(x => Date.parse(x.timestamp?.start ?? '') >= since);
      if (!t) return null;
      return { done: t.state !== 'running', ok: traceOk(t), error: t.error ?? '' };
    },
    runs: async id =>
      (await this.traces(id))
        .sort((a, b) => String(b.timestamp?.start).localeCompare(String(a.timestamp?.start)))
        .slice(0, 8)
        .map(t => [when(t.timestamp?.start ?? ''), traceOk(t) ? 'ok' : 'fail'] as [string, 'ok' | 'fail']),
  };

  /** HA's state moves on: the lists and the «true now» lights read the latest one. */
  setHass(hass: Hass | undefined): void {
    this.hass = hass;
    this.refreshSoon();
  }
  configure(configuration: Configuration, hass: Hass | undefined, changed: (next: Configuration) => void): void {
    this.configuration = structuredClone(configuration);
    this.hass = hass;
    this.changed = changed;
    this.api.pins = (configuration.pinnedAutomations ?? []).map(pin => pin.id);
    setCatalog(buildCatalog(hass));
    this.syncEntities();
    if (!this.root.childElementCount) {
      const style = document.createElement('style');
      // Drawn light, as the mockup: a dark Home Assistant must not turn button text white.
      style.textContent = AUTOMATIONS_CSS + ':host{color-scheme:light}';
      const mount = document.createElement('div');
      mount.className = 'mq';
      this.root.append(style, mount);
      render(html`<${AjAutos} api=${this.api} />`, mount);
    }
    if (!this.items && !this.loading) void this.load();
    this.watchTimers();
    this.notify();
  }
  /** Home Assistant pushes the running timers each time one starts, ends or is cancelled. */
  private watchTimers(): void {
    if (this.timersAsked || !this.hass?.connection?.subscribeMessage) return;
    this.timersAsked = true;
    this.hass.connection
      .subscribeMessage(
        m => {
          const timers = (m as { timers?: unknown } | null)?.timers;
          this.api.timers = Array.isArray(timers) ? (timers as Timer[]) : [];
          this.notify();
        },
        { type: 'homemanager/timers/subscribe' },
      )
      .then(
        off => {
          if (this.isConnected) this.timersOff = off;
          else void off();
        },
        () => {
          this.api.timers = [];
          this.timersAsked = false;
          this.notify();
        },
      );
  }
  /** Leaving Settings saves what is pending; the sheet moving this element around does not. */
  disconnectedCallback(): void {
    setTimeout(() => {
      if (this.isConnected) return;
      for (const id of [...this.timers.keys()]) void this.flush(id);
      void this.timersOff?.();
      this.timersOff = undefined;
      this.timersAsked = false;
    });
  }

  private haIds(): string[] {
    return Object.values(this.hass?.states ?? {})
      .map(e => String(e.attributes?.id ?? ''))
      .filter(Boolean);
  }
  private notify(): void {
    this.api.list = this.items;
    this.api.subs.forEach(f => f());
  }
  private publish(): void {
    this.notify();
  }
  /** At most once a second: rebuild what HA has and redraw the lights. */
  private refreshSoon(): void {
    if (this.drawTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - this.drawn));
    this.drawTimer = setTimeout(() => {
      this.drawTimer = undefined;
      this.drawn = Date.now();
      setCatalog(buildCatalog(this.hass));
      this.syncEntities();
      this.notify();
    }, wait);
  }
  private syncEntities(): void {
    for (const it of this.items ?? []) {
      const entityId = automationEntity(this.hass, it.u.id);
      if (entityId !== it.entityId) it.entityId = entityId;
      if (entityId) it.on = this.hass?.states[entityId]?.state === 'on';
    }
  }
  private fail(e: unknown): void {
    this.api.error = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
    this.notify();
  }
  private async load(): Promise<void> {
    if (!this.hass?.callApi) {
      this.items = [];
      this.api.error = T('Home Assistant no permite editar automatizaciones desde acá.', 'Home Assistant does not allow editing automations from here.');
      this.notify();
      return;
    }
    this.loading = true;
    const ids = Object.entries(this.hass.states)
      .filter(([entityId, e]) => entityId.startsWith('automation.') && String(e.attributes?.id ?? '').startsWith(AUTOMATION_PREFIX))
      .map(([entityId, e]) => ({ entityId, id: String(e.attributes.id), on: e.state === 'on' }));
    const read = await Promise.all(
      ids.map(async ({ entityId, id, on }): Promise<Item | null> => {
        try {
          const u = fromHa23(await this.hass!.callApi!('GET', `config/automation/config/${encodeURIComponent(id)}`));
          return u ? { u, entityId, on } : null;
        } catch {
          return null;
        }
      }),
    );
    this.items = read.filter((x): x is Item => !!x).sort((a, b) => a.u.name.localeCompare(b.u.name));
    this.loading = false;
    this.onList?.(new Set());
    this.notify();
  }
  private saveSoon(id: string, wait: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.set(
      id,
      setTimeout(() => void this.save(id), wait),
    );
  }
  private async flush(id: string): Promise<void> {
    if (!this.timers.has(id)) return;
    await this.save(id);
  }
  private async save(id: string): Promise<void> {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    const it = this.items?.find(x => x.u.id === id);
    if (!it || !this.hass?.callApi) return;
    if (it.fresh) {
      // First time in Home Assistant: a readable id from its name (HA names its entity the same way).
      const taken = [...(this.items ?? []).map(x => x.u.id), ...this.haIds()];
      const real = newAutomationId(it.u.name, taken);
      it.u = { ...it.u, id: real };
      it.fresh = false;
      if (this.api.open === id) this.api.open = real;
      if (this.api.pins.includes(id) && this.configuration) {
        const next = structuredClone(this.configuration);
        next.pinnedAutomations = (next.pinnedAutomations ?? []).map(pin => (pin.id === id ? { id: real, icon: pin.icon } : pin));
        this.configuration = next;
        this.api.pins = next.pinnedAutomations.map(pin => pin.id);
        this.changed?.(next);
      }
      id = real;
    }
    try {
      await this.hass.callApi('POST', `config/automation/config/${encodeURIComponent(id)}`, haConfig(it.u));
      if (this.api.error) this.api.error = '';
      // A star keeps its icon in step with how it starts.
      if (this.api.pins.includes(id)) {
        const pin = this.configuration?.pinnedAutomations?.find(p => p.id === id);
        if (pin && pin.icon !== pinIcon23(it.u)) this.api.setStar(id, true);
      }
      this.notify();
    } catch (e) {
      this.fail(e);
    }
  }
  private async traces(id: string): Promise<Trace[]> {
    if (!this.hass?.callWS) return [];
    return (await this.hass.callWS<Trace[]>({ type: 'trace/list', domain: 'automation', item_id: id })) ?? [];
  }
}
if (!customElements.get('homemanager-automations-23')) customElements.define('homemanager-automations-23', Automations23);
