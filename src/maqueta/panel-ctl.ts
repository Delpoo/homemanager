/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, T, cx, fmt19, useEffect, useRef, useState } from './runtime.js';
import { Ic, Seg, Tog, IconPick, Drop22 } from './kit.js';
import { catalog, svcList23 } from './autos-model.js';
import type { Block, PanelKind, PanelOf } from './panels-model.js';
import type { BlocksApi } from './panel-blocks.js';
import type { Command } from '../model/control-capabilities.js';

/** The mockup's «Control» block (ctl19, keysRow22, KeysEd22) on Home Assistant: the compact control of
 * each kind reads the device's state and calls its services; a learned remote shows its buttons. */

/** A symbol of the plan, as the panels need it. */
export interface Sym {
  id: string;
  name: string;
  icon: string;
  room: string;
  entityId: string | null;
  deviceId?: string;
  kind: Exclude<PanelKind, 'now'> | null;
  /** Its learned remote (IR or RF), when it has one. */
  remote?: string;
  /** What its control drives when the symbol is bound to a reading of the device (a purifier shown
   * by its PM2.5): the fan, light, AC or curtain among its readings or on the same device. */
  ctl?: string;
}
export interface AlertRow {
  level: 'crit' | 'warn' | 'info';
  text: string;
  sub: string;
  room: string;
  sym: string | null;
}
export interface OnRow {
  id: string;
  icon: string;
  name: string;
  value: string;
  room: string;
  off?: Command;
}
export interface BoardCtx {
  hass: any;
  of: (PanelOf & { sym?: Sym; kind?: PanelKind }) | null;
  syms: Sym[];
  rooms: { id: string; name: string; icon: string }[];
  alerts: AlertRow[];
  on: OnRow[];
  api: BlocksApi;
  call(domain: string, service: string, data: Record<string, unknown>): Promise<void>;
  off(row: OnRow): Promise<void>;
  open(symId: string, tab?: 'screen' | 'control'): void;
  editRemote?(sym: Sym): void;
  toast(text: string): void;
}

export type Ctl = { ha: string } | { remote: string } | null;
const CONTROLLED = ['light', 'fan', 'climate', 'cover', 'media_player', 'vacuum', 'switch', 'input_boolean', 'humidifier', 'water_heater', 'lock', 'siren'];
/** `@self`, an entity or `remote:<id>` → what the block controls. */
export function ctlOf(ref: string | undefined, ctx: BoardCtx): Ctl {
  if (!ref) return null;
  if (ref === '@self') {
    const s = ctx.of?.sym;
    if (!s) return null;
    if (s.entityId && ctx.hass?.states[s.entityId] && CONTROLLED.includes(s.entityId.split('.')[0]!)) return { ha: s.entityId };
    if (s.ctl && ctx.hass?.states[s.ctl]) return { ha: s.ctl };
    if (s.remote) return { remote: s.remote };
    return s.entityId && ctx.hass?.states[s.entityId] ? { ha: s.entityId } : null;
  }
  if (ref.startsWith('remote:')) return { remote: ref.slice(7) };
  return ctx.hass?.states[ref] ? { ha: ref } : null;
}
/** The symbol a control belongs to: the panel's own, or the one bound to that entity or remote. */
export function symOfCtl(c: Ctl, ctx: BoardCtx): Sym | undefined {
  if (!c) return undefined;
  return 'ha' in c ? (ctx.syms.find(s => s.entityId === c.ha) ?? ctx.syms.find(s => s.ctl === c.ha)) : ctx.syms.find(s => s.remote === c.remote);
}
const KIND_IC: Record<string, string> = { light: 'bulb', fan: 'fan', climate: 'ac', cover: 'curtain', media_player: 'tv', vacuum: 'robot', switch: 'power', input_boolean: 'toggleIc', lock: 'lock', humidifier: 'water', water_heater: 'fire' };
export function ctlLook(c: Ctl, ctx: BoardCtx): [string, string, string] {
  if (!c) return ['remote', T('Elegí un control', 'Choose a remote'), ''];
  const s = symOfCtl(c, ctx);
  if ('remote' in c) {
    const r = catalog().remotes.find(x => x.id === c.remote);
    return [s?.icon ?? 'remote', s?.name ?? r?.n ?? c.remote, T('Aprendido', 'Learned') + (r ? ' · ' + r.via.toUpperCase() : '')];
  }
  const st = ctx.hass?.states[c.ha];
  return [s?.icon ?? KIND_IC[c.ha.split('.')[0]!] ?? 'power', s?.name ?? String(st?.attributes?.friendly_name ?? c.ha), 'Home Assistant'];
}
/** Every remote a block can show: this device first, then the learned ones and Home Assistant's. */
export function ctlGroups23(ctx: BoardCtx): any[] {
  const own = ctx.of?.sym ? [[T('Este aparato', 'This device'), [['@self', ctx.of.sym.icon, T('Este aparato', 'This device'), ctx.of.sym.name]]]] : [];
  const learned = catalog().remotes.map(r => {
    const s = ctx.syms.find(x => x.remote === r.id);
    return ['remote:' + r.id, s?.icon ?? 'remote', s?.name ?? r.n, T('Aprendido', 'Learned') + ' · ' + r.via.toUpperCase()];
  });
  const ha = Object.keys(ctx.hass?.states ?? {})
    .filter(id => CONTROLLED.includes(id.split('.')[0]!))
    .map(id => {
      const s = ctx.syms.find(x => x.entityId === id);
      return [id, s?.icon ?? KIND_IC[id.split('.')[0]!] ?? 'power', s?.name ?? String(ctx.hass.states[id].attributes?.friendly_name ?? id), id];
    })
    .sort((x, y) => String(x[2]).localeCompare(String(y[2])));
  return [...own, [T('Controles aprendidos', 'Learned remotes'), learned], [T('De Home Assistant', 'From Home Assistant'), ha]];
}

// —— Buttons ——————————————————————————————————————————————————————————————
/** [id, icon, name]: a remote's learned buttons, or the actions Home Assistant offers for a device. */
type Key = [string, string, string];
const COVERED: Record<string, string[]> = {
  light: ['turn_on', 'turn_off', 'toggle'],
  fan: ['turn_on', 'turn_off', 'toggle', 'set_percentage'],
  climate: ['turn_on', 'turn_off', 'set_hvac_mode', 'set_temperature'],
  cover: ['open_cover', 'close_cover', 'stop_cover', 'set_cover_position'],
  media_player: ['turn_on', 'turn_off', 'toggle', 'volume_set'],
  vacuum: ['start', 'pause', 'return_to_base', 'locate'],
  switch: ['turn_on', 'turn_off', 'toggle'],
  input_boolean: ['turn_on', 'turn_off', 'toggle'],
};
function keysAll23(b: Block, ctx: BoardCtx): Key[] {
  const c = ctlOf(b.ctl, ctx);
  if (!c) return [];
  const full = (b.mode || 'full') === 'full';
  if ('remote' in c) return full ? [] : (catalog().remotes.find(r => r.id === c.remote)?.keys ?? []).map(([id, n, ic]) => [id, ic, n]);
  const covered = full ? (COVERED[c.ha.split('.')[0]!] ?? []) : [];
  return svcList23(c.ha)
    .filter(s => !s[3] && !covered.includes(s[0]))
    .map(s => ['svc:' + s[0], s[2], T(...s[1])]);
}
export function keysOf23(b: Block, ctx: BoardCtx): Key[] {
  const all = keysAll23(b, ctx);
  const ids = b.keys || ((b.mode || 'full') === 'keys' ? all.slice(0, 3).map(x => x[0]) : []);
  return ids.map(id => all.find(x => x[0] === id)).filter((x): x is Key => !!x);
}
const keyNm = (b: Block, k: Key) => b.names?.[k[0]] || k[2];
async function press(b: Block, k: Key, ctx: BoardCtx): Promise<void> {
  const c = ctlOf(b.ctl, ctx);
  if (!c) return;
  if ('remote' in c) await ctx.call('button', 'press', { entity_id: k[0] });
  else await ctx.call(c.ha.split('.')[0]!, k[0].slice(4), { entity_id: c.ha });
}
export function keysRow23(b: Block, ctx: BoardCtx, all = false) {
  const c = ctlOf(b.ctl, ctx);
  const ks: Key[] = all && c && 'remote' in c ? (catalog().remotes.find(r => r.id === c.remote)?.keys ?? []).map(([id, n, ic]): Key => [id, ic, n]) : keysOf23(b, ctx);
  if (!ks.length) return null;
  const [, dn] = ctlLook(c, ctx);
  return html`<div className=${cx('keys20', ks.length > 4 && 'many')}>${ks.map(k => {
    const nm = keyNm(b, k);
    return html`<button key=${k[0]} type="button" className="key20" title=${nm} onClick=${() => press(b, k, ctx).then(() => ctx.toast(T('Enviado', 'Sent') + ' · «' + nm + '» · ' + dn), (e: unknown) => ctx.toast(e instanceof Error ? e.message : String(e)))}><${Ic} n=${b.icons?.[k[0]] || k[1]} s=${19} /><span className="ell">${nm}</span></button>`;
  })}</div>`;
}
/* choose the buttons, their order, their symbol and their name */
export function KeysEd23({ b, upd, ctx }: { b: Block; upd: (p: any) => void; ctx: BoardCtx }) {
  const all = keysAll23(b, ctx);
  if (!all.length) return null;
  const on = keysOf23(b, ctx).map(k => k[0]);
  const setOn = (ids: string[]) => upd({ keys: ids });
  const mv = (i: number, d: number) => {
    const n = [...on];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j]!, n[i]!];
    setOn(n);
  };
  const full = (b.mode || 'full') === 'full';
  const rows = [...on.map(id => all.find(k => k[0] === id)!), ...all.filter(k => !on.includes(k[0]))];
  return html`<div className="sec"><span>${full ? T('Botones extra', 'Extra buttons') : T('Botones', 'Buttons')} · ${on.length}/${all.length}</span></div>
    <div className="card ked22">${rows.map(k => {
      const i = on.indexOf(k[0]);
      const sel = i >= 0;
      return html`<div key=${k[0]} className=${cx('li ked-r', !sel && 'dim')}>
      ${sel ? html`<${IconPick} value=${b.icons?.[k[0]] || k[1]} onChange=${(v: string) => upd((o: Block) => ({ icons: { ...(o.icons || {}), [k[0]]: v } }))} />` : html`<span className="tile"><${Ic} n=${b.icons?.[k[0]] || k[1]} s=${16} /></span>`}
      ${sel ? html`<input className="tx" value=${keyNm(b, k)} onInput=${(e: any) => upd((o: Block) => ({ names: { ...(o.names || {}), [k[0]]: e.target.value } }))} aria-label=${T('Nombre del botón', 'Button name')} />` : html`<span className="ell sub">${keyNm(b, k)}</span>`}
      <span className="row" style=${{ gap: 0 }}>${sel ? html`<button type="button" className="ib sm" disabled=${i === 0} onClick=${() => mv(i, -1)} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button>` : html`<span className="ib-sp"></span>`}<${Tog} on=${sel} onChange=${(v: boolean) => setOn(v ? [...on, k[0]] : on.filter(x => x !== k[0]))} label=${keyNm(b, k)} /></span>
    </div>`;
    })}</div>`;
}

// —— The compact control of each kind ——————————————————————————————————————
/* A slider that sends when the finger lets go: IR and RF devices cannot follow a moving value. */
export function Range23({ value, min, max, step = 1, onCommit, className, label }: any) {
  const [v, setV] = useState<number | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => {
      commit.current(Number(el.value));
      setTimeout(() => setV(null), 1500);
    };
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);
  return html`<input ref=${ref} type="range" className=${className} min=${min} max=${max} step=${step} value=${v ?? value} onInput=${(e: any) => setV(Number(e.target.value))} aria-label=${label} title=${label} />`;
}
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? null : n;
};
/** The light of the same Home Assistant device (a ceiling fan's lamp). */
export function siblingLight(entityId: string, hass: any): string | null {
  const dev = hass?.entities?.[entityId]?.device_id;
  if (!dev) return null;
  return Object.keys(hass.entities).find(id => id.startsWith('light.') && hass.entities[id].device_id === dev && hass.states[id]) ?? null;
}
const levelsOf = (a: any): number => {
  const step = num(a.percentage_step);
  return Math.max(1, Math.min(6, step ? Math.round(100 / step) : 3));
};
export const fanLevel = (a: any, on: boolean): number => (on ? Math.max(1, Math.round((num(a.percentage) ?? 0) / (100 / levelsOf(a)))) : 0);
const PRESET_IC = (p: string) => (/auto/i.test(p) ? 'auto' : /night|sleep|silent|quiet/i.test(p) ? 'moon' : /fav/i.test(p) ? 'star' : /turbo|boost|high/i.test(p) ? 'flash' : 'tune');
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ');
/** Read when drawn, so the names follow the language Home Assistant uses now. */
export const HVAC = (): Record<string, [string, string, string]> => ({
  cool: [T('Frío', 'Cool'), 'snow', T('Enfriando', 'Cooling')],
  heat: [T('Calor', 'Heat'), 'fire', T('Calentando', 'Heating')],
  dry: [T('Seco', 'Dry'), 'water', T('Secando', 'Drying')],
  fan_only: [T('Ventilar', 'Fan'), 'fan', T('Ventilando', 'Fan')],
  auto: [T('Auto', 'Auto'), 'auto', T('Automático', 'Automatic')],
  heat_cool: [T('Frío y calor', 'Heat/cool'), 'sync', T('Automático', 'Automatic')],
});

export function CtlHa23({ id, ctx, kind }: { id: string; ctx: BoardCtx; kind?: PanelKind }) {
  const st = ctx.hass?.states[id];
  if (!st) return null;
  const a = st.attributes ?? {};
  const dom = id.split('.')[0]!;
  const f = Number(a.supported_features) || 0;
  const send = (service: string, data: Record<string, unknown> = {}, on = dom) =>
    ctx.call(on, service, { entity_id: id, ...data }).catch((e: unknown) => ctx.toast(e instanceof Error ? e.message : String(e)));
  const pwr = (on: boolean, toggle: () => void) => html`<button type="button" className=${cx('pwr19', on && 'on')} onClick=${toggle} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button>`;
  const on = !['off', 'unavailable', 'unknown', 'closed', 'standby', 'idle', 'docked'].includes(st.state);
  if (dom === 'light') {
    const modes: string[] = a.supported_color_modes ?? [];
    const dim = modes.some(m => m !== 'onoff');
    const ct = modes.includes('color_temp');
    const lo = num(a.min_color_temp_kelvin) ?? 2700,
      hi = num(a.max_color_temp_kelvin) ?? 6500;
    return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, () => send('toggle'))}${dim && html`<${Range23} className="bigrange" min=${1} max=${100} value=${on ? Math.round((num(a.brightness) ?? 0) / 2.55) : 0} onCommit=${(v: number) => send('turn_on', { brightness_pct: v })} label=${T('Brillo', 'Brightness')} />`}</div>${ct && html`<${Range23} className="bigrange ct" min=${lo} max=${hi} step=${100} value=${num(a.color_temp_kelvin) ?? lo} onCommit=${(v: number) => send('turn_on', { color_temp_kelvin: v })} label=${T('Tono', 'Warmth')} />`}</div>`;
  }
  if (dom === 'fan') {
    const presets: string[] = Array.isArray(a.preset_modes) ? a.preset_modes : [];
    const speeds = (f & 1) !== 0;
    const n = levelsOf(a);
    const lvl = fanLevel(a, on);
    const levels = (grow: boolean, h: (i: number) => number) => html`<div className=${cx('lvl19', grow && 'grow')}>${Array.from({ length: n }, (_, i) => i + 1).map(i => html`<button key=${i} type="button" className=${cx('lv', lvl >= i && 'on')} style=${{ height: h(i) }} onClick=${() => send('set_percentage', { percentage: Math.round((i * 100) / n) })} title=${T('Velocidad', 'Speed') + ' ' + i} aria-label=${T('Velocidad', 'Speed') + ' ' + i}></button>`)}${grow ? null : html`<span className="sub">${T('Nivel', 'Level')} ${lvl}</span>`}</div>`;
    if (presets.length && (kind === 'purifier' || kind === undefined)) {
      const opts = [...presets.slice(0, speeds ? 3 : 4).map(p => [p, capital(p), PRESET_IC(p)]), ...(speeds ? [['manual', T('Manual', 'Manual'), 'tune']] : [])];
      const cur = a.preset_mode && presets.includes(a.preset_mode) ? a.preset_mode : 'manual';
      return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, () => send('toggle'))}<${Seg} value=${cur} options=${opts} onChange=${(v: string) => (v === 'manual' ? send('set_percentage', { percentage: num(a.percentage) || Math.round(100 / n) }) : send('set_preset_mode', { preset_mode: v }))} label=${T('Modo', 'Mode')} /></div>${cur === 'manual' && speeds && levels(false, i => 10 + i * 8)}</div>`;
    }
    const lamp = siblingLight(id, ctx.hass);
    const lampOn = lamp ? ctx.hass.states[lamp].state === 'on' : false;
    return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, () => send('toggle'))}${speeds ? levels(true, i => 8 + i * 5) : html`<span className="grow"></span>`}${lamp && html`<button type="button" className=${cx('pwr19 lt', lampOn && 'on')} onClick=${() => ctx.call('light', 'toggle', { entity_id: lamp }).catch(() => null)} title=${T('Luz', 'Light')} aria-label=${T('Luz', 'Light')}><${Ic} n="bulb" s=${19} /></button>`}</div></div>`;
  }
  if (dom === 'climate') {
    const modes = ((a.hvac_modes ?? []) as string[]).filter(m => m !== 'off' && HVAC()[m]);
    const target = num(a.temperature);
    const step = num(a.target_temp_step) ?? (String(ctx.hass?.config?.unit_system?.temperature ?? '').includes('F') ? 1 : 0.5);
    const set = (d: number) => {
      if (target === null) return;
      const v = Math.min(num(a.max_temp) ?? 35, Math.max(num(a.min_temp) ?? 7, Math.round((target + d * step) * 10) / 10));
      void send('set_temperature', { temperature: v });
    };
    const power = () => (on ? send('turn_off') : f & 128 ? send('turn_on') : modes[0] ? send('set_hvac_mode', { hvac_mode: modes[0] }) : undefined);
    return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, power)}${modes.length > 0 && html`<${Seg} value=${on ? st.state : ''} options=${modes.slice(0, 5).map(m => [m, HVAC()[m]![0], HVAC()[m]![1]])} onChange=${(v: string) => send('set_hvac_mode', { hvac_mode: v })} label=${T('Modo', 'Mode')} />`}</div>${target !== null && html`<div className="row stepper19"><button type="button" onClick=${() => set(-1)} aria-label="−" title="−"><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${fmt19(target)}°</b><button type="button" onClick=${() => set(1)} aria-label="+" title="+"><${Ic} n="plus" s=${18} w=${2.2} /></button></div>`}</div>`;
  }
  if (dom === 'cover') {
    const pos = num(a.current_position);
    const trio = [
      ...(f & 1 ? [['chevUp', T('Abrir', 'Open'), 'open_cover']] : []),
      ...(f & 8 ? [['stopSq', T('Parar', 'Stop'), 'stop_cover']] : []),
      ...(f & 2 ? [['chevDown', T('Cerrar', 'Close'), 'close_cover']] : []),
    ];
    return html`<div className="bk ctl19">${trio.length > 0 && html`<div className="trio19">${trio.map(([ic, n, s]) => html`<button key=${s} type="button" onClick=${() => send(s!)} title=${n} aria-label=${n}><${Ic} n=${ic} s=${20} w=${2.2} /></button>`)}</div>`}${(f & 4) !== 0 && html`<${Range23} className="bigrange" min=${0} max=${100} step=${5} value=${pos ?? 0} onCommit=${(v: number) => send('set_cover_position', { position: v })} label=${T('Posición', 'Position')} /><div className="chipwrap">${[0, 25, 50, 75, 100].map(v => html`<button key=${v} type="button" className=${cx('chip', pos === v && 'on')} onClick=${() => send('set_cover_position', { position: v })}>${v} %</button>`)}</div>`}</div>`;
  }
  if (dom === 'media_player') {
    const src: string[] = Array.isArray(a.source_list) ? a.source_list : [];
    const vol = num(a.volume_level);
    const step = (d: number) => (f & 1024 ? send(d > 0 ? 'volume_up' : 'volume_down') : vol !== null ? send('volume_set', { volume_level: Math.min(1, Math.max(0, Math.round((vol + d * 0.05) * 100) / 100)) }) : undefined);
    return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, () => send(on ? 'turn_off' : 'turn_on'))}${src.length > 0 && src.length <= 4 ? html`<${Seg} value=${a.source ?? ''} options=${src.map(s => [s, s, /hdmi/i.test(s) ? 'input' : /tv/i.test(s) ? 'tv' : 'play'])} onChange=${(v: string) => send('select_source', { source: v })} label=${T('Entrada', 'Input')} />` : src.length > 4 ? html`<div style=${{ flex: 1, minWidth: 0 }}><${Drop22} wide value=${a.source ?? ''} groups=${[[null, src.map(s => [s, 'input', s])]]} onChange=${(v: string) => send('select_source', { source: v })} label=${T('Entrada', 'Input')} /></div>` : null}</div>${vol !== null && html`<div className="row stepper19"><button type="button" onClick=${() => step(-1)} aria-label="−" title=${T('Bajar el volumen', 'Volume down')}><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${Math.round(vol * 100)}</b><button type="button" onClick=${() => step(1)} aria-label="+" title=${T('Subir el volumen', 'Volume up')}><${Ic} n="plus" s=${18} w=${2.2} /></button></div>`}</div>`;
  }
  if (dom === 'vacuum') {
    const keys = [
      ...(f & 8192 ? [['start', 'play', T('Limpiar', 'Clean')]] : []),
      ...(f & 4 ? [['pause', 'pause', T('Pausa', 'Pause')]] : []),
      ...(f & 16 ? [['return_to_base', 'home', T('A la base', 'To the dock')]] : []),
      ...(f & 512 ? [['locate', 'target', T('Buscar', 'Locate')]] : []),
    ];
    return html`<div className="bk ctl19"><div className="keys20">${keys.map(([s, ic, n]) => html`<button key=${s} type="button" className="key20" onClick=${() => send(s!).then(() => ctx.toast(T('Enviado', 'Sent') + ' · «' + n + '»'))} title=${n}><${Ic} n=${ic} s=${19} /><span>${n}</span></button>`)}</div></div>`;
  }
  return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}>${pwr(on, () => send(on ? 'turn_off' : 'turn_on'))}<span className="sub ell">${String(a.friendly_name ?? id)}</span></div></div>`;
}
