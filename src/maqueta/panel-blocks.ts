/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, T, cx, useEffect, useState } from './runtime.js';
import { Ic, Tog, Step19, DUR_STEPS, Drop22, Row } from './kit.js';
import { flat23, leftTx, minTx22, timerCall, timerDevGroups, timerKeyGroups, timerLook, timerPick, trigText20, whenIc23, type Auto, type Timer, type TimerPick } from './autos-model.js';
import type { Block } from './panels-model.js';

/** Now's Automations and Timers blocks (mockup AutosBlock20, TimersBlock20 and their settings),
 * running on Home Assistant through the host's api. */

export interface AutoRow {
  u: Auto;
  entityId: string | null;
  on: boolean;
  star: boolean;
}
export interface BlocksApi {
  autos: AutoRow[] | null;
  /** Runs it in Home Assistant; resolves when HA has its trace, with how it ended. */
  run(id: string): Promise<{ start: number }>;
  trace(id: string, since: number): Promise<{ done: boolean; ok: boolean } | null>;
  setOn(id: string, on: boolean): void;
  setStar(id: string, on: boolean): void;
  openAutos(): void;
  timers: Timer[] | null;
  startTimer(p: TimerPick): Promise<void>;
  cancelTimer(id: string): void;
  toast(text: string): void;
}

/* «Automations» block in Now: run one and see each step; its switch pauses or resumes it */
export function AutosBlock23({ b, api }: { b: Block; api: BlocksApi }) {
  const [run, setRun] = useState<any>(null);
  useEffect(() => {
    if (!run) return;
    if (run.done && run.i >= run.steps.length) {
      const t = setTimeout(() => setRun(null), 2200);
      return () => clearTimeout(t);
    }
    if (run.i >= run.stop) return;
    const t = setTimeout(() => setRun((r: any) => r && { ...r, i: r.i + 1 }), 700);
    return () => clearTimeout(t);
  }, [run && run.i, run && run.id, run && run.done]);
  // Home Assistant's record of the run says when it finished and how
  useEffect(() => {
    if (!run || run.done || !run.start) return;
    let n = 0;
    const t = setInterval(async () => {
      n++;
      const r = await api.trace(run.id, run.start).catch(() => null);
      if (r?.done) {
        clearInterval(t);
        setRun((x: any) => x && x.id === run.id && { ...x, i: x.steps.length, stop: x.steps.length, done: true, ok: r.ok });
      } else if (n > 120) clearInterval(t);
    }, 1500);
    return () => clearInterval(t);
  }, [run && run.id, run && run.start, run && run.done]);
  const start = async (u: Auto) => {
    const steps = flat23(u.acts);
    const wait = u.acts.findIndex((a: any) => a.k === 'wait');
    setRun({ id: u.id, i: 0, stop: wait < 0 ? steps.length : wait, steps, start: 0, done: false, ok: true });
    try {
      const { start } = await api.run(u.id);
      setRun((r: any) => r && r.id === u.id && { ...r, start });
    } catch (e) {
      setRun(null);
      api.toast(e instanceof Error ? e.message : String(e));
    }
  };
  const list = (api.autos ?? []).filter(x => x.star);
  return html`<div className="bk"><div className="bk-h"><span className="mini">${b.title}</span></div><div className="card">${api.autos === null ? html`<div className="li"><i className="led ha"></i><span className="sub">${T('Cargando…', 'Loading…')}</span><span></span></div>` : list.length ? list.map(({ u, on, entityId }) => { const r = run && run.id === u.id ? run : null; const fin = r && r.done && r.i >= r.steps.length; return html`<div key=${u.id} className="li aurow">
      <button type="button" className=${cx('aurun', r && 'on')} disabled=${!!run || !u.acts.length || !entityId} onClick=${() => start(u)} title=${T('Correr ahora', 'Run now')} aria-label=${T('Correr', 'Run') + ' ' + u.name}><${Ic} n=${r ? (fin ? (r.ok ? 'check' : 'warn') : 'sync') : 'play'} s=${15} w=${r ? 2.4 : 2} /></button>
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${u.name}</b>${r ? html`<span className="sub ell au-prog">${fin ? (r.ok ? T('Listo', 'Done') + ' ✓' : T('Falló', 'Failed')) : Math.min(r.i + 1, r.steps.length) + '/' + r.steps.length + ' · ' + (r.steps[Math.min(r.i, r.steps.length - 1)] ?? '')}</span>` : html`<span className="sub ell">${u.when.map(trigText20).join(' · ') || T('Sólo con este botón', 'Only with this button')}</span>`}</span>
      <${Tog} on=${on} disabled=${!entityId} onChange=${(v: boolean) => api.setOn(u.id, v)} label=${on ? T('Activa · tocá para pausarla', 'Active · tap to pause it') : T('En pausa · tocá para activarla', 'Paused · tap to resume it')} />
    </div>`; }) : html`<div className="li"><i className="led off"></i><span className="sub">${T('Ninguna en Ahora', 'None in Now')}</span><span></span></div>`}</div></div>`;
}
/* its settings: only which automations show in Now */
export function AutosEd23({ api }: { api: BlocksApi }) {
  const list = api.autos ?? [];
  return html`<div className="sec"><span>${T('En Ahora', 'In Now')} · ${list.filter(x => x.star).length}/${list.length}</span></div>
    <div className="card">${list.map(({ u, on, star }) => html`<div key=${u.id} className="li aued22"><span className="tile"><${Ic} n=${whenIc23(u)} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${u.name}</b><span className="sub ell">${u.acts.length} ${u.acts.length === 1 ? T('acción', 'action') : T('acciones', 'actions')}${on ? '' : ' · ' + T('en pausa', 'paused')}</span></span><${Tog} on=${star} onChange=${(v: boolean) => api.setStar(u.id, v)} label=${T('En Ahora', 'In Now') + ' · ' + u.name} /></div>`)}</div>
    <button type="button" className="btn w" data-nav="1" onClick=${() => api.openAutos()}><${Ic} n="routine" s=${15} />${T('Abrir Automatizaciones', 'Open Automations')}</button>`;
}

/* «Timers» block: the ones running, the shortcuts and «Other» */
export function TimersBlock23({ b, api }: { b: Block; api: BlocksApi }) {
  const [, tick] = useState(0);
  const [other, setOther] = useState<TimerPick | null>(null);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const startT = (q: TimerPick) => {
    void api.startTimer(q);
    const [, dn, kn] = timerLook(timerCall(q));
    api.toast(dn + ' › ' + kn + ' · ' + T('en', 'in') + ' ' + minTx22(q.min));
  };
  const quick = (b.quick ?? []).filter(q => q.dev && q.key);
  const tm = api.timers ?? [];
  return html`<div className="bk"><div className="bk-h"><span className="mini">${b.title}</span></div>
    ${tm.length ? html`<div className="card">${tm.map(t => { const [ic, dn, kn] = timerLook(t); return html`<div key=${t.id} className="li tmr"><span className="tile"><${Ic} n=${ic} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${dn} › ${kn}</b><span className="sub tnum">${T('en', 'in')} ${leftTx(t.end, true)}</span></span><button type="button" className="ib sm" onClick=${() => api.cancelTimer(t.id)} title=${T('Cancelar', 'Cancel')} aria-label=${T('Cancelar', 'Cancel')}><${Ic} n="close" s=${15} w=${2} /></button></div>`; })}</div>` : null}
    <div className="tq-chips">${quick.map((q, i) => { const [ic, dn, kn] = timerLook(timerCall(q)); return html`<button key=${i} type="button" className="tq-chip" onClick=${() => startT(q)} title=${dn + ' › ' + kn}><${Ic} n=${ic} s=${15} /><span><b>${minTx22(q.min)}</b><small className="ell">${kn}</small></span></button>`; })}${b.other !== false && html`<button type="button" className=${cx('tq-chip more', other && 'on')} disabled=${!timerPick()} onClick=${() => setOther(other ? null : timerPick())} title=${T('Otro', 'Other')}><${Ic} n="plus" s=${15} w=${2.2} /><span><b>${T('Otro', 'Other')}</b></span></button>`}</div>
    ${other && html`<div className="tq-new">
      <${Drop22} value=${other.dev} groups=${timerDevGroups()} onChange=${(v: string) => setOther(timerPick(v, other.min))} label=${T('Aparato', 'Device')} />
      <div className="tq-2"><${Drop22} compact value=${other.key} groups=${timerKeyGroups(other.dev)} onChange=${(v: string) => setOther({ ...other, key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${other.min} onChange=${(v: number) => setOther({ ...other, min: Math.min(1440, Math.max(1, v)) })} unit="min" steps=${DUR_STEPS} /></div>
      <div className="foot19"><button type="button" className="btn" onClick=${() => setOther(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" disabled=${!other.key} onClick=${() => { startT(other); setOther(null); }}><${Ic} n="play" s=${14} />${T('Empezar', 'Start')}</button></div>
    </div>`}
  </div>`;
}
/* its settings: the shortcuts (device, what it does, in how long) and the «Other» button */
export function TimersEd23({ b, upd }: { b: Block; upd: (p: Partial<Block>) => void }) {
  const quick = b.quick ?? [];
  const setQ = (i: number, p: any) => upd({ quick: quick.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const first = timerPick(undefined, 15);
  return html`<div className="sec"><span>${T('Atajos', 'Shortcuts')} · ${quick.length}</span></div>
    <div className="col" style=${{ gap: 8 }}>${quick.map((q, i) => html`<div key=${i} className="tq-ed">
      <div className="tq-2"><${Drop22} value=${q.dev} groups=${timerDevGroups()} onChange=${(v: string) => setQ(i, { dev: v, key: timerPick(v)?.key ?? '' })} label=${T('Aparato', 'Device')} /><button type="button" className="ib sm danger" onClick=${() => upd({ quick: quick.filter((x, j) => j !== i) })} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      <div className="tq-2"><${Drop22} compact value=${q.key} groups=${timerKeyGroups(q.dev)} onChange=${(v: string) => setQ(i, { key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${q.min} onChange=${(v: number) => setQ(i, { min: Math.min(1440, Math.max(1, v)) })} unit="min" steps=${DUR_STEPS} /></div>
    </div>`)}</div>
    <button type="button" className="btn w" disabled=${!first} onClick=${() => first && upd({ quick: [...quick, first] })}><${Ic} n="plus" s=${15} w=${2.2} />${T('Agregar atajo', 'Add a shortcut')}</button>
    <${Row} icon="plus" label=${T('Botón «Otro»', '«Other» button')}><span></span><${Tog} on=${b.other !== false} onChange=${(v: boolean) => upd({ other: v })} label=${T('Botón «Otro»', '«Other» button')} /><//>`;
}
