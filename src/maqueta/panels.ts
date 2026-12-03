/* eslint-disable @typescript-eslint/no-explicit-any */
import { html, render, T, LANG, cx, fmt19, useEffect, useRef, useState } from './runtime.js';
import { Ic, Tog, Seg, Row, ConfirmBar, Step19, Drop23, Drop22, Tiles, IconPick, ColorBtn, useEscape } from './kit.js';
import { WindowScene19, FanScene19, LightScene19, AcScene19, PurifierScene19, PlantScene19 } from './scenes.js';
import { LiveChart23 } from './chart.js';
import { PANEL_KINDS, CATALOG23, nb, nowTemplate, resolveSrc, SELF_REFS, template23, type Block, type BlockType, type Boards, type PanelKind } from './panels-model.js';
import { AutosBlock23, AutosEd23, TimersBlock23, TimersEd23, type BlocksApi } from './panel-blocks.js';
import { ctlGroups23, ctlLook, ctlOf, CtlHa23, fanLevel, HVAC, KeysEd23, keysOf23, keysRow23, siblingLight, symOfCtl, type AlertRow, type BoardCtx, type OnRow, type Sym } from './panel-ctl.js';
import { buildCatalog, catalog, entGroups23, setCatalog } from './autos-model.js';
import { PANELS_CSS } from './panels-css.js';
import { nowSections } from '../model/now.js';
import { lookKind } from '../model/symbol-look.js';
import { alertText } from '../ui/alert-components.js';
import type { Configuration } from '../card/types.js';
import type { Command } from '../model/control-capabilities.js';

/** Panels (mockup v19–v23, «Paneles»): Now and each device's screen made of blocks, on Home Assistant.
 * Block23 is the mockup's Block19 reading real states; Paneles23 is its editor (Edit | Use, the block's
 * settings beside it, the list of panels). Two elements carry them into the app: the board inside Now
 * and the device screen, and the editor in Settings. */

// —— What the home has, for the blocks ——————————————————————————————————————
const LOOK_IC: Record<string, string> = { clima: 'thermo', cover: 'curtain', door: 'door', leak: 'water', plant: 'leaf', energy: 'flash', fan: 'fan', ac: 'ac', robot: 'robot', tv: 'tv', purifier: 'wind', light: 'bulb', infra: 'gauge' };
const LOOK_PANEL: Record<string, Exclude<PanelKind, 'now'>> = { purifier: 'purifier', fan: 'fan', light: 'light', ac: 'ac', cover: 'cover', plant: 'plant' };
/** The appliances a panel can drive, by Home Assistant domain. */
const DRIVEN: Record<string, Exclude<PanelKind, 'now'>> = { fan: 'fan', light: 'light', climate: 'ac', cover: 'cover' };
function drivenOf(d: Configuration['catalog']['devices'][number], hass: any): string | undefined {
  const near = [...(d.bindings.readings ?? []), ...(d.bindings.deviceId && hass?.entities ? Object.keys(hass.entities).filter(id => hass.entities[id].device_id === d.bindings.deviceId && !hass.entities[id].hidden && !hass.entities[id].disabled_by) : [])];
  return near.find(id => DRIVEN[id.split('.')[0]!] && hass?.states[id]);
}
/** A fan next to air-quality readings is a purifier. */
function drivenKind(ctl: string, d: Configuration['catalog']['devices'][number], hass: any): Exclude<PanelKind, 'now'> {
  const kind = DRIVEN[ctl.split('.')[0]!]!;
  if (kind !== 'fan') return kind;
  const ids = [d.bindings.entityId, ...(d.bindings.readings ?? [])].filter(Boolean) as string[];
  const air = ids.some(id => ['pm25', 'pm10', 'aqi', 'volatile_organic_compounds'].includes(hass?.states[id]?.attributes?.device_class)) || /purifier|purificador/i.test(ctl + ' ' + d.display.label);
  return air ? 'purifier' : 'fan';
}
export interface Facts {
  syms: Sym[];
  rooms: { id: string; name: string; icon: string }[];
  alerts: AlertRow[];
  on: OnRow[];
}
/** The symbols, spaces, alerts and what is on, from the configuration and Home Assistant. */
export function boardFacts(config: Configuration, hass: any, extra: { runtime?: any; context?: any; rules?: readonly { rule: { name: string; level: string; symbols: string[]; now?: boolean }; alert: any; value: string }[] } = {}): Facts {
  const devices = config.catalog.devices;
  const syms: Sym[] = devices.map(d => {
    const look = lookKind(d as any, hass);
    const ent = d.bindings.entityId ? hass?.states[d.bindings.entityId] : undefined;
    const attr = ent?.attributes ?? {};
    const remote = d.bindings.remoteId ?? (d.bindings as any).irRemoteId ?? attr.homemanager_remote ?? attr.homemanager_remote_button ?? attr.homemanager_ir_remote;
    // Bound to a reading (a purifier shown by its PM2.5): its control is the appliance among its
    // readings or on the same device, and that appliance decides its panel.
    const own = d.bindings.entityId?.split('.')[0] ?? '';
    const ctl = LOOK_PANEL[look] || DRIVEN[own] ? undefined : drivenOf(d, hass);
    const panel = LOOK_PANEL[look] ?? (ctl ? drivenKind(ctl, d, hass) : null);
    return {
      id: d.id,
      name: d.display.label,
      icon: LOOK_IC[look] ?? 'power',
      room: d.roomId ?? '',
      entityId: d.bindings.entityId,
      ...(d.bindings.deviceId ? { deviceId: d.bindings.deviceId } : {}),
      kind: panel,
      ...(typeof remote === 'string' && remote ? { remote } : {}),
      ...(ctl ? { ctl } : {}),
    };
  });
  const rooms = config.rooms.map(r => ({ id: r.id, name: r.label, icon: 'marker' }));
  const sections = nowSections(devices as any, config.rooms, hass, Date.now(), null, extra.runtime ?? {}, extra.context ?? {}, config.baseRules);
  const roomOf = (id: string | null) => devices.find(d => d.id === id)?.roomId ?? '';
  const alerts: AlertRow[] = [
    ...(sections.find(s => s.id === 'alerts')?.rows ?? []).map(r => ({ level: r.alert?.level === 'critical' ? ('crit' as const) : ('warn' as const), text: r.alert ? alertText(r.alert) : r.name, sub: r.detail ?? '', room: roomOf(r.id), sym: r.id })),
    ...(extra.rules ?? [])
      .filter(x => x.rule.now !== false)
      .map(x => ({ level: x.rule.level === 'alert' ? ('crit' as const) : ('warn' as const), text: x.rule.name, sub: x.value || alertText(x.alert), room: roomOf(x.alert?.deviceId ?? x.rule.symbols[0] ?? null), sym: x.alert?.deviceId ?? x.rule.symbols[0] ?? null })),
  ];
  const on: OnRow[] = (sections.find(s => s.id === 'active')?.rows ?? []).map(r => ({ id: r.id, icon: syms.find(s => s.id === r.id)?.icon ?? 'power', name: r.name, value: r.value ?? '', room: roomOf(r.id), ...(r.off ? { off: r.off } : {}) }));
  return { syms, rooms, alerts, on };
}
/** Now's template for this home: Climate per space with a temperature reading, Shortcuts with its scenes. */
function nowDefault(config: Configuration, hass: any, facts: Facts): Block[] {
  const sections = nowSections(config.catalog.devices as any, config.rooms, hass, Date.now());
  const climate = sections.find(s => s.id === 'climate')?.rows ?? [];
  const spaces = climate.flatMap(r => {
    const d = config.catalog.devices.find(x => x.id === r.id);
    const screenTemp = Object.keys(hass?.states ?? {}).find(id => hass.states[id].attributes?.device_class === 'temperature' && (id === d?.bindings.entityId || (d?.bindings.deviceId && hass.entities?.[id]?.device_id === d.bindings.deviceId) || d?.bindings.readings?.includes(id)));
    if (!screenTemp) return [];
    const hum = Object.keys(hass?.states ?? {}).find(id => hass.states[id].attributes?.device_class === 'humidity' && ((d?.bindings.deviceId && hass.entities?.[id]?.device_id === d.bindings.deviceId) || d?.bindings.readings?.includes(id) || id === d?.bindings.entityId));
    return [{ name: r.name, temp: screenTemp, ...(hum ? { humidity: hum } : {}) }];
  });
  const scenes = Object.keys(hass?.states ?? {})
    .filter(id => id.startsWith('scene.'))
    .map(id => ({ id: 'scene:' + id, name: String(hass.states[id].attributes?.friendly_name ?? id) }));
  // Energy shows the home's consumption: the power meter that reads the most (the main one).
  const meters = (sections.find(s => s.id === 'energy')?.rows ?? []).filter(r => r.entityId && r.watts !== null && r.watts !== undefined);
  const power = meters.sort((a, b) => (b.watts ?? 0) - (a.watts ?? 0))[0]?.entityId;
  void facts;
  // Made again when the language, the spaces, the scenes or the meter change (not their values).
  return memo('now|' + LANG() + '|' + JSON.stringify([spaces, scenes, power ?? null]), () => nowTemplate(spaces, scenes, power));
}
/* A panel that was never edited shows its template; made once, so its blocks keep their place. */
const DEFAULTS = new Map<string, Block[]>();
export function blocksOf(boards: Boards | undefined, pk: string, config: Configuration, hass: any, facts: Facts): Block[] {
  if (pk === 'now') return boards?.now ?? nowDefault(config, hass, facts);
  if (pk.startsWith('own:')) return boards?.own?.[pk.slice(4)] ?? [];
  const k = pk as Exclude<PanelKind, 'now'>;
  return boards?.kinds?.[k] ?? memo(k + '|' + LANG(), () => template23(k));
}
/** The same template keeps its blocks (and their ids) while what it is made from stays the same. */
function memo(key: string, make: () => Block[]): Block[] {
  if (!DEFAULTS.has(key)) DEFAULTS.set(key, make());
  return DEFAULTS.get(key)!;
}
/** The panel a symbol shows: its own, or its kind's; none for kinds without a panel. */
export const panelOfSym = (boards: Boards | undefined, sym: Sym): string | null => (boards?.own?.[sym.id] ? 'own:' + sym.id : sym.kind);

// —— Readings ——————————————————————————————————————————————————————————————
const numOf = (hass: any, id: string | null): number | null => {
  const st = id ? hass?.states[id] : undefined;
  const n = Number(st?.state);
  return st && st.state !== '' && Number.isFinite(n) ? n : null;
};
const unitOf = (hass: any, id: string | null): string => String((id && hass?.states[id]?.attributes?.unit_of_measurement) ?? '');
function valueOf(hass: any, id: string | null): [string, string] {
  const st = id ? hass?.states[id] : undefined;
  if (!st) return ['—', ''];
  const n = numOf(hass, id);
  // As Home Assistant shows it (its display precision); temperatures and percentages with one decimal.
  const unit = unitOf(hass, id);
  const precision = hass?.entities?.[id!]?.display_precision;
  const digits = typeof precision === 'number' ? precision : /°|%/.test(unit) ? 1 : null;
  if (n !== null) return [fmt19(digits === null ? n : Number(n.toFixed(digits))), unit];
  try {
    const text = hass.formatEntityState?.(st);
    if (text) return [text, ''];
  } catch {
    /* its plain state then */
  }
  return [st.state, ''];
}
const CLASS_IC: Record<string, string> = { temperature: 'thermo', humidity: 'water', pm25: 'wind', moisture: 'leaf', illuminance: 'sun', battery: 'battery', power: 'flash', energy: 'flash' };
const icOf = (hass: any, id: string | null) => CLASS_IC[String((id && hass?.states[id]?.attributes?.device_class) ?? '')] ?? 'sensor';
const nameOf = (hass: any, id: string | null) => String((id && hass?.states[id]?.attributes?.friendly_name) ?? id ?? '');
/** Watts, whatever unit the meter gives. */
const wattsOf = (hass: any, id: string | null): number | null => {
  const n = numOf(hass, id);
  if (n === null) return null;
  return unitOf(hass, id).toLowerCase() === 'kw' ? n * 1000 : n;
};
const powerTx = (w: number): [string, string] => (Math.abs(w) >= 1000 ? [fmt19(Math.round(w / 100) / 10), 'kW'] : [fmt19(Math.round(w)), 'W']);
/* «As outside»: the sun of Home Assistant; the hour when there is none */
function skyNow(hass: any): string {
  const sun = hass?.states['sun.sun'];
  if (!sun) {
    const h = new Date().getHours();
    return h >= 7 && h < 18 ? 'day' : h < 20 && h >= 18 ? 'sunset' : 'night';
  }
  const elev = Number(sun.attributes?.elevation ?? 0);
  if (sun.state === 'below_horizon') return elev > -6 ? 'sunset' : 'night';
  return elev < 6 && sun.attributes?.rising === false ? 'sunset' : 'day';
}
const SKY23 = (): any[] => [[null, [['auto', 'sun', T('Como afuera', 'As outside'), 'sun.sun'], ['day', 'sun', T('Día', 'Day')], ['sunset', 'sunset23', T('Atardecer', 'Sunset')], ['night', 'moon', T('Noche', 'Night')]]]];
const SCENE_DOMAIN: Record<string, string> = { window: 'cover', fan: 'fan', light: 'light', ac: 'climate', purifier: 'fan' };
const SCENE_SRC: Record<string, string> = { purifier: '@pm25', plant: '@moisture' };

// —— A block, as it is used ————————————————————————————————————————————————
function Hero23({ b, ctx }: { b: Block; ctx: BoardCtx }) {
  const hass = ctx.hass;
  const sc = b.scene ?? 'window';
  const c = sc === 'plant' ? null : ctlOf(b.ctl ?? '@self', ctx);
  const id = c && 'ha' in c ? c.ha : null;
  const st = id ? hass?.states[id] : undefined;
  const a = st?.attributes ?? {};
  const on = !!st && !['off', 'unavailable', 'unknown', 'closed', 'standby'].includes(st.state);
  const srcId = resolveSrc(b.src ?? SCENE_SRC[sc], ctx.of, hass);
  const reading = numOf(hass, srcId);
  const rdUnit = unitOf(hass, srcId);
  let big = '—',
    sub = '',
    scene: any;
  if (sc === 'window') {
    const pos = typeof a.current_position === 'number' ? a.current_position : st?.state === 'open' ? 100 : st?.state === 'closed' ? 0 : null;
    big = pos === null ? '—' : `${pos} %`;
    sub = pos === null ? '' : pos >= 100 ? T('Abierta', 'Open') : pos <= 0 ? T('Cerrada', 'Closed') : T('Entreabierta', 'Partly open');
    scene = html`<${WindowScene19} pos=${pos ?? 100} land=${b.land} time=${!b.time || b.time === 'auto' ? skyNow(hass) : b.time} side=${b.side} />`;
  } else if (sc === 'fan') {
    const lamp = id ? siblingLight(id, hass) : null;
    const lampOn = !!lamp && hass.states[lamp].state === 'on';
    const lvl = fanLevel(a, on);
    big = !st ? '—' : on ? (typeof a.percentage === 'number' ? `${T('Velocidad', 'Speed')} ${lvl}` : T('Prendido', 'On')) : T('Apagado', 'Off');
    sub = st ? (on ? T('Girando', 'Spinning') : T('Quieto', 'Still')) + (lampOn ? ' · ' + T('luz prendida', 'light on') : '') : '';
    scene = html`<${FanScene19} on=${on} speed=${Math.max(1, lvl)} light=${lampOn} />`;
  } else if (sc === 'light') {
    const bri = Math.round((Number(a.brightness) || 0) / 2.55);
    const kelvin = typeof a.color_temp_kelvin === 'number' ? a.color_temp_kelvin : null;
    big = !st ? '—' : on ? (a.brightness != null ? `${bri} %` : T('Prendida', 'On')) : T('Apagada', 'Off');
    sub = on && kelvin ? `${kelvin} K` : '';
    scene = html`<${LightScene19} on=${on} bri=${a.brightness != null ? bri : 100} ct=${kelvin ?? 3000} />`;
  } else if (sc === 'ac') {
    const mode = st?.state === 'heat' ? 'heat' : st?.state === 'dry' ? 'dry' : st?.state === 'fan_only' ? 'fan' : 'cool';
    big = !st ? '—' : on ? (typeof a.temperature === 'number' ? `${fmt19(a.temperature)}°` : T('Prendido', 'On')) : T('Apagado', 'Off');
    sub = on && HVAC()[st.state] ? HVAC()[st.state]![2] : '';
    scene = html`<${AcScene19} on=${on} mode=${mode} />`;
  } else if (sc === 'purifier') {
    big = reading === null ? '—' : fmt19(reading);
    sub = a.preset_mode ? String(a.preset_mode).charAt(0).toUpperCase() + String(a.preset_mode).slice(1).replace(/_/g, ' ') : '';
    scene = html`<${PurifierScene19} on=${st ? on : true} pm=${reading ?? 0} />`;
  } else {
    big = reading === null ? '—' : fmt19(reading);
    sub = srcId ? nameOf(hass, srcId) : '';
    scene = html`<${PlantScene19} m=${reading ?? 0} />`;
  }
  const unit = (sc === 'purifier' || sc === 'plant') && reading !== null && rdUnit ? rdUnit : '';
  const rdId = b.read ? resolveSrc(b.read, ctx.of, hass) : null;
  const rd = rdId ? valueOf(hass, rdId) : null;
  return html`<div className="bk hero19">
    <div className="hero-scene">${scene}</div>
    <div className="hero-tx"><b className="hero-big">${big}${unit ? html`<small> ${unit}</small>` : null}</b><span className="sub">${sub}${rd ? html`${sub ? ' · ' : ''}<span title=${nameOf(hass, rdId)}><${Ic} n=${icOf(hass, rdId)} s=${12} /> ${rd[0]}${rd[1] ? ' ' + rd[1] : ''}</span>` : null}</span></div>
  </div>`;
}
function Energy23({ b, ctx, head }: { b: Block; ctx: BoardCtx; head: any }) {
  const [peak, setPeak] = useState<number | null>(null);
  const id = resolveSrc(b.src, ctx.of, ctx.hass);
  const w = wattsOf(ctx.hass, id);
  const [v, u] = w === null ? ['—', ''] : powerTx(w);
  const kw = unitOf(ctx.hass, id).toLowerCase() === 'kw';
  const today = new Date().setHours(0, 0, 0, 0);
  return html`<div className="bk">${head}<div className="en19"><b className="hero-big">${v}<small> ${u}</small></b>${peak !== null && html`<span className="sub">${T('Pico de hoy', 'Today’s peak')} ${powerTx(kw ? peak * 1000 : peak).join(' ')}</span>`}</div>${id ? html`<${LiveChart23} hass=${ctx.hass} src=${id} color="#D98B1F" onSeries=${(s: { at: number; value: number | null }[]) => { const vals = s.filter(x => x.at >= today && x.value !== null).map(x => x.value as number); setPeak(vals.length ? Math.max(...vals) : null); }} />` : null}</div>`;
}
async function runAct(act: string | undefined, ctx: BoardCtx): Promise<void> {
  const [k, ...rest] = String(act ?? '').split(':');
  const id = rest.join(':');
  if (k === 'open') return ctx.open(id);
  const call: Record<string, [string, string]> = { scene: ['scene', 'turn_on'], script: ['script', 'turn_on'], auto: ['automation', 'trigger'], key: ['button', 'press'] };
  if (!call[k!] || !id) throw new Error(T('Elegí qué hace este acceso', 'Choose what this shortcut does'));
  await ctx.call(call[k!]![0], call[k!]![1], { entity_id: id });
}
export function Block23({ b, ctx }: { b: Block; ctx: BoardCtx }): any {
  const hass = ctx.hass;
  const head = html`<div className="bk-h"><span className="mini">${b.title}</span></div>`;
  const fail = (e: unknown) => ctx.toast(e instanceof Error ? e.message : String((e as any)?.message ?? e));
  if (b.type === 'hero') return html`<${Hero23} b=${b} ctx=${ctx} />`;
  if (b.type === 'tiles') {
    const items = b.items ?? [];
    return html`<div className="bk">${head}<div className=${cx('tiles19', [3, 6].includes(items.length) && 'three')}>${items.map((it, i) => {
      const id = resolveSrc(it.src, ctx.of, hass);
      const [v, u] = valueOf(hass, id);
      const subId = it.sub ? resolveSrc(it.sub, ctx.of, hass) : null;
      const [sv, su] = valueOf(hass, subId);
      return html`<div key=${i} className="tile19" title=${id ? nameOf(hass, id) : ''}><span className="sub ell">${it.name}</span><b>${v}${u ? html`<small>${u}</small>` : null}</b>${subId ? html`<span className="sub"><${Ic} n=${icOf(hass, subId)} s=${12} /> ${sv}${su ? ' ' + su : ''}</span>` : null}</div>`;
    })}</div></div>`;
  }
  if (b.type === 'chart') {
    const id = resolveSrc(b.src, ctx.of, hass);
    return html`<div className="bk">${head}${id ? html`<${LiveChart23} hass=${hass} src=${id} color=${b.color || '#4F7A5A'} style=${b.style} period=${b.period} />` : html`<div className="lchart empty"><span className="sub">${T('Todavía no hay datos guardados.', 'No saved data yet.')}</span></div>`}</div>`;
  }
  if (b.type === 'energy') return html`<${Energy23} b=${b} ctx=${ctx} head=${head} />`;
  if (b.type === 'alerts') {
    const list = ctx.alerts.filter(a => (b.scope === 'crit' ? a.level === 'crit' : b.scope === 'warn' ? a.level !== 'info' : true) && (!b.room || a.room === b.room)).slice(0, b.max || 3);
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map((a, i) => html`<button key=${i} type="button" className="li rli" disabled=${!a.sym} onClick=${() => a.sym && ctx.open(a.sym)}><i className=${cx('led', a.level === 'crit' ? 'bad' : a.level === 'warn' ? 'warn' : 'ha')}></i><span className="col" style=${{ minWidth: 0 }}><b className="ell">${a.text}</b><span className="sub ell">${a.sub}</span></span><span></span><${Ic} n="chevRight" s=${15} w=${2} c="#8A968F" /></button>`) : html`<div className="li"><i className="led ok"></i><span className="sub">${T('Nada para revisar', 'Nothing to check')}</span><span></span></div>`}</div></div>`;
  }
  if (b.type === 'on') {
    const list = ctx.on.filter(o => !b.room || o.room === b.room);
    const off = (o: OnRow) => ctx.off(o).then(() => ctx.toast(T('Apagado', 'Turned off') + ' · ' + o.name), fail);
    const inner = (o: OnRow) => html`<${Ic} n=${o.icon} s=${17} /><span className="ell">${o.name}</span><b className="sub">${o.value}</b><${Ic} n="chevRight" s=${14} w=${2} c="#8A968F" />`;
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map(o => html`<div key=${o.id} className="li onrow22"><button type="button" className="onr-b" onClick=${() => ctx.open(o.id)} title=${T('Abrir su pantalla', 'Open its screen')}>${inner(o)}</button>${o.off ? html`<button type="button" className="pwr19 sm on" onClick=${() => off(o)} title=${T('Apagar', 'Turn off')} aria-label=${T('Apagar', 'Turn off') + ' ' + o.name}><${Ic} n="power" s=${16} w=${2.2} /></button>` : html`<span></span>`}</div>`) : html`<div className="li"><i className="led ok"></i><span className="sub">${T('Nada prendido', 'Nothing on')}</span><span></span></div>`}</div>${b.allOff !== false && list.filter(o => o.off).length > 1 ? html`<button type="button" className="btn w" onClick=${() => Promise.all(list.filter(o => o.off).map(o => ctx.off(o))).then(() => ctx.toast(T('Se apagó todo', 'Everything was turned off')), fail)}><${Ic} n="power" s=${15} />${T('Apagar todo', 'Turn all off')}</button>` : null}</div>`;
  }
  if (b.type === 'shortcuts') return html`<div className="bk">${head}<div className="scuts">${(b.items ?? []).map((it, i) => html`<button key=${i} type="button" className="scut" onClick=${() => runAct(it.act, ctx).then(() => !String(it.act).startsWith('open:') && ctx.toast(T('Enviado', 'Sent') + ' · «' + it.name + '»'), fail)} title=${it.name}><${Ic} n=${it.icon || 'star'} s=${18} /><span>${it.name}</span></button>`)}</div></div>`;
  if (b.type === 'switches')
    return html`<div className="bk">${head}<div className="card">${(b.items ?? []).map((it, i) => {
      const id = resolveSrc(it.src, ctx.of, hass);
      const st = id ? hass?.states[id] : undefined;
      return html`<div key=${i} className="r2 sw19"><${Ic} n=${it.icon || 'power'} s=${17} c="#5F6E66" /><span>${it.name}</span><span></span><${Tog} on=${st?.state === 'on'} disabled=${!st} onChange=${(v: boolean) => id && ctx.call(id.split('.')[0]!, v ? 'turn_on' : 'turn_off', { entity_id: id }).catch(fail)} label=${it.name} /></div>`;
    })}</div></div>`;
  if (b.type === 'autos') return html`<${AutosBlock23} b=${b} api=${ctx.api} />`;
  if (b.type === 'timers') return html`<${TimersBlock23} b=${b} api=${ctx.api} />`;
  if (b.type === 'controls') {
    const c = ctlOf(b.ctl, ctx);
    const [ic, dn] = ctlLook(c, ctx);
    if (!c) return html`<div className="bk">${head}<div className="card"><div className="li"><i className="led off"></i><span className="sub">${T('Elegí qué control', 'Choose which remote')}</span><span></span></div></div></div>`;
    const mode = b.mode || 'full';
    if (mode === 'one') {
      const s = symOfCtl(c, ctx);
      return html`<div className="bk">${head}<button type="button" className="onekey" disabled=${!s} onClick=${() => s && ctx.open(s.id, 'control')}><span className="ok-ic"><${Ic} n=${b.icon || ic} s=${24} /></span><span className="col" style=${{ minWidth: 0, alignItems: 'flex-start' }}><b className="ell">${dn}</b><span className="sub">${T('Abre su control', 'Opens its remote')}</span></span><${Ic} n="chevRight" s=${18} w=${2} /></button></div>`;
    }
    if (mode === 'keys') return html`<div className="bk">${head}<span className="sub">${dn}</span>${keysRow23(b, ctx) ?? html`<span className="sub">${T('Elegí sus botones', 'Choose its buttons')}</span>`}</div>`;
    if ('remote' in c) return html`<div className="bk ctl19">${head}${keysRow23(b, ctx, true) ?? html`<span className="sub">${T('Todavía no tiene botones aprendidos', 'No learned buttons yet')}</span>`}</div>`;
    const extra = keysOf23(b, ctx).length ? keysRow23(b, ctx) : null;
    const dom = c.ha.split('.')[0];
    const main = html`<${CtlHa23} id=${c.ha} ctx=${ctx} kind=${ctx.of?.kind} />`;
    const withHead = dom === 'media_player' || dom === 'vacuum' ? html`<div className="bk ctl19">${head}${main}</div>` : main;
    return extra ? html`<div className="ctlx22">${withHead}${extra}</div>` : withHead;
  }
  return html`<div className="bk">${head}</div>`;
}

/** A panel as it is used: its visible blocks, two halves side by side. */
export function Board23({ blocks, ctx }: { blocks: Block[]; ctx: BoardCtx }) {
  const shown = blocks.filter(b => b.show !== false);
  return html`<div className="pf-body">${shown.length ? shown.map(b => html`<div key=${b.id} className=${cx('bwrap', b.size === 'half' && 'half')} data-block=${b.type}><${Block23} b=${b} ctx=${ctx} /></div>`) : html`<span className="sub">${T('Este panel está vacío.', 'This panel is empty.')}</span>`}</div>`;
}

// —— Pickers ———————————————————————————————————————————————————————————————
/* any reading in the home, searched and grouped by space; «this device» first in a device's panel */
function readGroups(ctx: BoardCtx, none = false, kind = true): any[] {
  const self = kind && ctx.of?.kind && ctx.of.kind !== 'now' ? [[T('Este aparato', 'This device'), SELF_REFS().map(([ref, ic, n]) => { const id = resolveSrc(ref, ctx.of, ctx.hass); return [ref, ic, n, id ?? '', false, id ? valueOf(ctx.hass, id).join(' ').trim() : '—']; })]] : [];
  return [...(none ? [[null, [['', 'nothing', T('Ninguno', 'None')]]]] : []), ...self, ...entGroups23(e => e.k === 'num')];
}
const switchGroups = (): any[] => entGroups23(e => !!e.svc && ['switch', 'boolean', 'light', 'fan'].includes(e.svc));
function actGroups(ctx: BoardCtx): any[] {
  const st = ctx.hass?.states ?? {};
  const by = (pre: string) => Object.keys(st).filter(id => id.startsWith(pre)).sort();
  const nm = (id: string) => String(st[id].attributes?.friendly_name ?? id);
  return [
    [T('Escenas', 'Scenes'), [...by('scene.').map(id => ['scene:' + id, 'sparkle', nm(id)]), ...by('script.').map(id => ['script:' + id, 'play', nm(id)])]],
    [T('Automatizaciones', 'Automations'), by('automation.').map(id => ['auto:' + id, 'routine', nm(id)])],
    [T('Abrir un aparato', 'Open a device'), ctx.syms.map(s => ['open:' + s.id, s.icon, s.name])],
    [T('Botón de un control', 'A remote’s button'), catalog().remotes.flatMap(r => r.keys.map(([id, n, ic]) => ['key:' + id, ic, (ctx.syms.find(s => s.remote === r.id)?.name ?? r.n) + ' › ' + n]))],
  ];
}
const roomGroups = (ctx: BoardCtx): any[] => [[null, [['', 'home', T('Toda la casa', 'Whole home')]]], [T('Espacios', 'Spaces'), ctx.rooms.map(r => [r.id, r.icon, r.name])]];
/* the device a scene shows: this one, or any of its kind in Home Assistant */
function sceneDevGroups(sc: string, ctx: BoardCtx): any[] {
  const dom = SCENE_DOMAIN[sc];
  if (!dom) return [];
  const st = ctx.hass?.states ?? {};
  const self = ctx.of?.kind && ctx.of.kind !== 'now' ? [[T('Este aparato', 'This device'), [['@self', ctx.of.sym?.icon ?? 'target', T('Este aparato', 'This device'), ctx.of.sym?.name ?? '']]]] : [];
  return [...self, [null, Object.keys(st).filter(id => id.startsWith(dom + '.')).sort().map(id => [id, 'power', nameOf(ctx.hass, id), id])]];
}
/* the humidity next to a temperature: the same device's, or the same space's */
function humidityNear(src: string | undefined, ctx: BoardCtx): string {
  if (src?.startsWith('@')) return '@humidity';
  const hass = ctx.hass;
  const reg = hass?.entities ?? {};
  const dev = src ? reg[src]?.device_id : undefined;
  const area = src ? (reg[src]?.area_id ?? (dev ? hass?.devices?.[dev]?.area_id : undefined)) : undefined;
  const hum = Object.keys(hass?.states ?? {}).filter(id => hass.states[id].attributes?.device_class === 'humidity');
  return hum.find(id => dev && reg[id]?.device_id === dev) ?? hum.find(id => area && (reg[id]?.area_id ?? hass?.devices?.[reg[id]?.device_id ?? '']?.area_id) === area) ?? '';
}

// —— The editor (mockup «Paneles») ——————————————————————————————————————————
export interface EditorApi {
  boards: Boards;
  setBoards(next: Boards): void;
  facts: Facts;
  ctxFor(pk: string): BoardCtx;
  blocksOf(pk: string): Block[];
  back?(): void;
  subs: Set<() => void>;
}
/* it remembers the panel and the mode while Settings is open and closed again */
const PANS23: { pk?: string; mode?: string } = {};
/** Settings › Panels opens at this panel next time (Now's pencil opens it at Now). */
export const openPanel23 = (pk: string): void => {
  PANS23.pk = pk;
};
export function Paneles23({ api }: { api: EditorApi }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw(x => x + 1);
    api.subs.add(f);
    return () => {
      api.subs.delete(f);
    };
  }, []);
  const [pk, setPk] = useState(() => PANS23.pk || 'now');
  const [sel, setSel] = useState('');
  const [mode, setMode] = useState(() => PANS23.mode || 'edit');
  const [adding, setAdding] = useState<number | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  const [toastMsg, setToast] = useState('');
  const [from, setFrom] = useState('');
  // Escape closes what is open inside, the last first (the question, the list of panels, the add sheet,
  // a block's editor, a panel opened from the preview), before the screen itself.
  const root = useRef<HTMLDivElement>(null);
  useEscape(!!ask, () => setAsk(null), root);
  useEscape(pickOpen, () => setPickOpen(false), root);
  useEscape(adding !== null, () => setAdding(null), root);
  useEscape(!!sel, () => setSel(''), root);
  useEscape(!!from && mode === 'use', () => { setPk(from); setFrom(''); }, root);
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  useEffect(() => {
    Object.assign(PANS23, { pk, mode });
  });
  const facts = api.facts;
  const own = api.boards.own ?? {};
  // a panel of a symbol that went back to its kind's is no longer there
  const cur_pk = pk.startsWith('own:') && !own[pk.slice(4)] ? 'now' : pk;
  const ctx0 = api.ctxFor(cur_pk);
  const ctx: BoardCtx = { ...ctx0, toast: setToast, open: (id: string, tab?: 'screen' | 'control') => { const s = facts.syms.find(x => x.id === id); const target = s ? (own[s.id] ? 'own:' + s.id : s.kind) : null; if (!target || tab === 'control') { setToast(T('Abre su pantalla', 'Opens its screen') + ' · ' + (s?.name ?? '')); return; } setFrom(cur_pk); setPk(target); setSel(''); } };
  const blocks = api.blocksOf(cur_pk);
  const save = (list: Block[]) => {
    const b = structuredClone(api.boards);
    if (cur_pk === 'now') b.now = list;
    else if (cur_pk.startsWith('own:')) b.own = { ...(b.own ?? {}), [cur_pk.slice(4)]: list };
    else b.kinds = { ...(b.kinds ?? {}), [cur_pk]: list };
    api.setBoards(b);
  };
  const setBlocks = (fn: (l: Block[]) => Block[]) => save(fn(blocks));
  const upd = (id: string, p: any) => setBlocks(list => list.map(b => (b.id === id ? { ...b, ...(typeof p === 'function' ? p(b) : p) } : b)));
  const move = (id: string, d: number) =>
    setBlocks(list => {
      const i = list.findIndex(b => b.id === id),
        j = i + d;
      if (j < 0 || j >= list.length) return list;
      const n = [...list];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });
  const kindOf = (): PanelKind | null => (cur_pk === 'now' ? 'now' : cur_pk.startsWith('own:') ? (facts.syms.find(s => s.id === cur_pk.slice(4))?.kind ?? null) : (cur_pk as PanelKind));
  const firstNum = () => catalog().ents.find(e => e.k === 'num')?.id ?? '';
  const addAt = (type: BlockType, at: number | null) => {
    const inDevice = cur_pk !== 'now';
    const name = CATALOG23().find(c => c[0] === type)![2];
    const k = kindOf();
    const extra: Partial<Block> =
      type === 'tiles'
        ? { items: [{ name: T('Valor nuevo', 'New value'), src: inDevice ? '@temperature' : firstNum() }] }
        : type === 'chart'
          ? { src: inDevice ? '@self' : firstNum(), period: '24h', color: '#4F7A5A' }
          : type === 'hero'
            ? k === 'fan' || k === 'light' || k === 'ac' || k === 'purifier' || k === 'plant'
              ? { scene: k }
              : { scene: 'window', land: 'garden', time: 'auto', side: 'both' }
            : type === 'controls'
              ? { ctl: inDevice ? '@self' : (ctlGroups23(ctx)[1]?.[1]?.[0]?.[0] ?? ctlGroups23(ctx)[2]?.[1]?.[0]?.[0] ?? ''), mode: inDevice ? 'full' : 'keys' }
              : type === 'energy'
                ? { src: Object.keys(ctx.hass?.states ?? {}).find(id => ctx.hass.states[id].attributes?.device_class === 'power') ?? '' }
                : type === 'shortcuts'
                  ? { items: [{ name: T('Acceso nuevo', 'New shortcut'), icon: 'star', act: actGroups(ctx)[0][1][0]?.[0] ?? '' }] }
                  : type === 'switches'
                    ? { items: [{ name: T('Interruptor', 'Switch'), src: switchGroups().flatMap((g: any) => g[1])[0]?.[0] ?? '', icon: 'power' }] }
                    : type === 'timers'
                      ? { quick: [], other: true }
                      : {};
    const b = nb(type, name, extra);
    setBlocks(list => {
      const n = [...list];
      n.splice(at == null ? n.length : at, 0, b);
      return n;
    });
    setSel(b.id);
    setAdding(null);
  };
  const cur = blocks.find(b => b.id === sel);
  const kinds = PANEL_KINDS();
  const ownSym = cur_pk.startsWith('own:') ? facts.syms.find(s => s.id === cur_pk.slice(4)) : undefined;
  const PK = ownSym ? ([cur_pk, ownSym.icon, ownSym.name] as const) : (kinds.find(p => p[0] === cur_pk) ?? kinds[0]!);
  const uses = (k: string) => facts.syms.filter(s => s.kind === k && !own[s.id]);
  const catalogTiles = (at: number | null) => html`<div className="cat19">${CATALOG23().map(([t, ic, n]) => html`<button key=${t} type="button" className="gtile" onClick=${() => addAt(t, at)}><${Ic} n=${ic} s=${19} /><span>${n}</span></button>`)}</div>`;
  const setItem = (b: Block, i: number, p: any) => upd(b.id, (o: Block) => ({ items: (o.items ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  const editItems = (b: Block, withSub?: boolean) => html`<div className="col" style=${{ gap: 8 }}>
    ${(b.items ?? []).map((it, i) => html`<div key=${i} className="itemed">
      <div className="row" style=${{ gap: 6 }}><span className="itn">${i + 1}</span><input className="tx" value=${it.name} onInput=${(e: any) => setItem(b, i, { name: e.target.value })} aria-label=${T('Nombre', 'Name')} /><button type="button" className="ib sm danger" onClick=${() => upd(b.id, (o: Block) => ({ items: (o.items ?? []).filter((x, j) => j !== i) }))} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      ${b.type === 'tiles' && html`<${Drop23} wide search value=${it.src ?? ''} groups=${readGroups(ctx)} onChange=${(v: string) => setItem(b, i, { src: v })} label=${T('Sensor', 'Sensor')} />`}
      ${b.type === 'switches' && html`<div className="row" style=${{ gap: 6 }}><${IconPick} value=${it.icon || 'power'} onChange=${(v: string) => setItem(b, i, { icon: v })} /><div style=${{ flex: 1, minWidth: 0 }}><${Drop23} wide search value=${it.src ?? ''} groups=${switchGroups()} onChange=${(v: string) => setItem(b, i, { src: v })} label=${T('Interruptor', 'Switch')} /></div></div>`}
      ${b.type === 'shortcuts' && html`<div className="row" style=${{ gap: 6 }}><${IconPick} value=${it.icon || 'star'} onChange=${(v: string) => setItem(b, i, { icon: v })} /><div style=${{ flex: 1, minWidth: 0 }}><${Drop23} wide search value=${it.act ?? ''} groups=${actGroups(ctx)} onChange=${(v: string, o: any) => setItem(b, i, { act: v, ...(it.icon && it.icon !== 'star' ? {} : { icon: o?.[1] ?? 'star' }) })} label=${T('Qué hace', 'What it does')} /></div></div>`}
      ${withSub && html`<div className="r2 tight"><span className="sub">${T('Humedad abajo', 'Humidity below')}</span><span></span><${Tog} on=${!!it.sub} onChange=${(v: boolean) => { const h = v ? humidityNear(it.src, ctx) : ''; if (v && !h) { setToast(T('No hay humedad cerca de ese sensor', 'No humidity near that sensor')); return; } setItem(b, i, { sub: h || undefined }); }} label=${T('Humedad abajo', 'Humidity below')} /></div>`}
    </div>`)}
    <button type="button" className="btn w" onClick=${() => upd(b.id, (o: Block) => ({ items: [...(o.items ?? []), b.type === 'shortcuts' ? { name: T('Acceso nuevo', 'New shortcut'), icon: 'star', act: '' } : b.type === 'switches' ? { name: T('Interruptor', 'Switch'), icon: 'power', src: '' } : { name: T('Valor nuevo', 'New value'), src: cur_pk === 'now' ? firstNum() : '@temperature' }] }))}><${Ic} n="plus" s=${16} w=${2.2} />${b.type === 'shortcuts' ? T('Agregar acceso', 'Add shortcut') : b.type === 'switches' ? T('Agregar interruptor', 'Add switch') : T('Agregar un valor de cualquier sensor', 'Add a value from any sensor')}</button>
  </div>`;
  const toOwn = (s: Sym) => {
    const b = structuredClone(api.boards);
    b.own = { ...(b.own ?? {}), [s.id]: structuredClone(blocks) };
    api.setBoards(b);
    setToast('«' + s.name + '» ' + T('queda con su propio panel, copiado de este.', 'keeps its own panel, copied from this one.'));
  };
  const toKind = (id: string) => {
    const b = structuredClone(api.boards);
    if (b.own) delete b.own[id];
    api.setBoards(b);
  };
  const reset = () => {
    const b = structuredClone(api.boards);
    if (cur_pk === 'now') delete b.now;
    else if (cur_pk.startsWith('own:') && ownSym?.kind) b.own = { ...(b.own ?? {}), [ownSym.id]: structuredClone(template23(ownSym.kind)) };
    else if (b.kinds) delete b.kinds[cur_pk as Exclude<PanelKind, 'now'>];
    for (const key of [...DEFAULTS.keys()]) if (key.split('|')[0] === cur_pk) DEFAULTS.delete(key);
    api.setBoards(b);
    setAsk(null);
    setSel('');
  };
  const pick = (k: string) => {
    setPk(k);
    setFrom('');
    setSel('');
    setPickOpen(false);
  };
  const ownList = Object.keys(own)
    .map(id => facts.syms.find(s => s.id === id))
    .filter((s): s is Sym => !!s);
  const symCount = (k: string) => (k === 'now' ? '' : uses(k).length + ' ' + T('símbolos', 'symbols'));
  return html`<div className="u2 pan19" ref=${root}>
    <div className="stage pstage" onClick=${(e: any) => { if (e.target === e.currentTarget) setSel(''); }}>
      <div className="modebar"><${Seg} value=${mode} options=${[['edit', T('Editar', 'Edit'), 'pencil'], ['use', T('Usar', 'Use'), 'tap']]} onChange=${(v: string) => { setMode(v); setSel(''); setFrom(''); }} label=${T('Modo', 'Mode')} /></div>
      <div className=${cx('pframe', mode === 'edit' && 'editing')}>
        <div className="pf-head">${from && mode === 'use' ? html`<button type="button" className="ib" onClick=${() => { setPk(from); setFrom(''); }} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>` : html`<span className="sym-icon-btn sm"><${Ic} n=${PK[1]} s=${20} /></span>`}<div className="col" style=${{ minWidth: 0 }}><b className="ell">${cur_pk === 'now' ? T('Ahora', 'Now') : ownSym ? ownSym.name : (ctx.of?.sym?.name ?? PK[2])}</b><span className="sub">${cur_pk === 'now' ? T('Casa entera', 'Whole home') : ownSym ? T('Panel propio', 'Own panel') : PK[2] + ' · ' + symCount(cur_pk)}</span></div></div>
        <div className="pf-body">
          ${blocks.filter(b => mode === 'edit' || b.show !== false).map((b, i) => html`<div key=${b.id} className=${cx('bwrap', sel === b.id && 'bsel', b.show === false && 'hid', b.size === 'half' && 'half')} data-block=${b.type} onClick=${mode === 'edit' ? (e: any) => { e.stopPropagation(); setSel(b.id); setAdding(null); } : null}>
            ${mode === 'edit' && html`<span className="bw-tag"><${Ic} n=${(CATALOG23().find(c => c[0] === b.type) ?? [0, 'grid4'])[1]} s=${12} />${b.title}</span>`}
            <div className=${cx(mode === 'edit' && 'inert')}><${Block23} b=${b} ctx=${ctx} /></div>
            ${mode === 'edit' && html`<button type="button" className="bw-add" onClick=${(e: any) => { e.stopPropagation(); setSel(''); setAdding(i + 1); }} title=${T('Agregar un bloque acá', 'Add a block here')} aria-label=${T('Agregar un bloque acá', 'Add a block here')}><${Ic} n="plus" s=${14} w=${2.4} /></button>`}
          </div>`)}
        </div>
      </div>
      ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    </div>
    <aside className="panel">
      ${cur ? html`<div className="sheet-head cp-head"><button type="button" className="ib" onClick=${() => setSel('')} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }} className="ell">${cur.title}</b><span className="sub">${(CATALOG23().find(c => c[0] === cur.type) ?? [0, 0, T('Bloque', 'Block')])[2]}</span></div><button type="button" className="ib danger" onClick=${() => setAsk(cur.id)} title=${T('Quitar bloque', 'Remove block')} aria-label=${T('Quitar bloque', 'Remove block')}><${Ic} n="trash" s=${17} /></button></div>
      <div className="panel-body" data-view=${'block:' + cur.id}>
        ${ask === cur.id && html`<${ConfirmBar} text=${T(`¿Quitar «${cur.title}» del panel?`, `Remove «${cur.title}» from the panel?`)} yes=${T('Quitar', 'Remove')} onYes=${() => { setBlocks(list => list.filter(b => b.id !== cur.id)); setSel(''); setAsk(null); }} onNo=${() => setAsk(null)} />`}
        <${Row} icon="text" label=${T('Título', 'Title')} wide><input className="tx" value=${cur.title} onInput=${(e: any) => upd(cur.id, { title: e.target.value })} /><//>
        <${Row} icon="widthIc" label=${T('Ancho', 'Width')} wide><${Seg} value=${cur.size ?? 'full'} options=${[['full', T('Completo', 'Full')], ['half', T('Mitad', 'Half')]]} onChange=${(v: string) => upd(cur.id, { size: v })} label=${T('Ancho', 'Width')} /><//>
        ${cur.type === 'hero' && html`<div className="sec"><span>${T('Escena', 'Scene')}</span></div>
          <${Tiles} options=${[['window', T('Ventana', 'Window'), 'windowIc'], ['fan', T('Ventilador', 'Fan'), 'fan'], ['light', T('Luz', 'Light'), 'bulb'], ['ac', T('Aire', 'AC'), 'ac'], ['purifier', T('Purificador', 'Purifier'), 'wind'], ['plant', T('Planta', 'Plant'), 'leaf']]} value=${cur.scene ?? 'window'} onChange=${(v: string) => upd(cur.id, { scene: v })} label=${T('Escena', 'Scene')} />
          ${SCENE_DOMAIN[cur.scene ?? 'window'] && html`<${Row} icon="target" label=${T('Aparato', 'Device')} wide><${Drop23} wide search value=${cur.ctl ?? '@self'} groups=${sceneDevGroups(cur.scene ?? 'window', ctx)} onChange=${(v: string) => upd(cur.id, { ctl: v })} label=${T('Aparato', 'Device')} /><//>`}
          ${SCENE_SRC[cur.scene ?? 'window'] && html`<${Row} icon="gauge" label=${T('Valor', 'Value')} wide><${Drop23} wide search value=${cur.src ?? SCENE_SRC[cur.scene!]} groups=${readGroups(ctx)} onChange=${(v: string) => upd(cur.id, { src: v })} label=${T('Valor', 'Value')} /><//>`}
          ${(cur.scene ?? 'window') === 'window' && html`<${Row} icon="leaf" label=${T('Afuera', 'Outside')} wide><${Seg} value=${cur.land ?? 'garden'} options=${[['garden', T('Jardín', 'Garden')], ['sky', T('Cielo', 'Sky')], ['city', T('Ciudad', 'City')]]} onChange=${(v: string) => upd(cur.id, { land: v })} label=${T('Afuera', 'Outside')} /><//>
            <${Row} icon="sun" label=${T('Cielo', 'Sky')} wide><${Drop22} wide value=${cur.time || 'auto'} groups=${SKY23()} onChange=${(v: string) => upd(cur.id, { time: v })} label=${T('Cielo', 'Sky')} /><//>
            <${Row} icon="winCurtains" label=${T('Cierra', 'Closes')} wide><${Seg} value=${cur.side ?? 'both'} options=${[['both', T('Al centro', 'To the centre'), 'winCurtains'], ['left', T('Desde la izquierda', 'From the left'), 'chevRight'], ['right', T('Desde la derecha', 'From the right'), 'chevLeft'], ['top', T('Desde arriba', 'From the top'), 'winRoller']]} onChange=${(v: string) => upd(cur.id, { side: v })} label=${T('Cierra', 'Closes')} /><//>`}
          <${Row} icon="sensor" label=${T('Dato', 'Reading')} wide><${Drop23} wide search value=${cur.read || ''} groups=${readGroups(ctx, true)} onChange=${(v: string) => upd(cur.id, { read: v || undefined })} label=${T('Dato', 'Reading')} /><//>`}
        ${cur.type === 'tiles' && html`<div className="sec"><span>${T('Valores', 'Values')} · ${(cur.items ?? []).length}</span></div>${editItems(cur, true)}`}
        ${cur.type === 'shortcuts' && html`<div className="sec"><span>${T('Accesos', 'Shortcuts')}</span></div>${editItems(cur)}`}
        ${cur.type === 'switches' && html`<div className="sec"><span>${T('Interruptores', 'Switches')}</span></div>${editItems(cur)}`}
        ${(cur.type === 'chart' || cur.type === 'energy') && html`<div className="sec"><span>${T('Qué muestra', 'What it shows')}</span></div><${Drop23} wide search value=${cur.src ?? ''} groups=${readGroups(ctx)} onChange=${(v: string) => upd(cur.id, { src: v })} label=${T('Qué muestra', 'What it shows')} placeholder=${T('Elegí una lectura', 'Pick a reading')} />
          ${cur.type === 'chart' && html`<${Row} icon="clock" label=${T('Período', 'Period')} wide><${Seg} value=${cur.period ?? '24h'} options=${[['24h', '24 h'], ['7d', T('7 días', '7 days')], ['30d', T('30 días', '30 days')]]} onChange=${(v: string) => upd(cur.id, { period: v })} label=${T('Período', 'Period')} /><//><${Row} icon="chart" label=${T('Forma', 'Shape')} wide><${Seg} value=${cur.style || 'line'} options=${[['line', T('Línea', 'Line'), 'sparkLine'], ['bars', T('Barras', 'Bars'), 'chart']]} onChange=${(v: string) => upd(cur.id, { style: v })} label=${T('Forma', 'Shape')} /><//><${Row} icon="palette" label=${T('Color', 'Colour')}><${ColorBtn} value=${cur.color} onChange=${(v: string) => upd(cur.id, { color: v })} label=${T('Color', 'Colour')} align="right" /><//>`}`}
        ${cur.type === 'controls' && html`<div className="sec"><span>${T('Qué control', 'Which remote')}</span></div><${Drop23} wide search value=${cur.ctl ?? ''} groups=${ctlGroups23(ctx)} onChange=${(v: string) => upd(cur.id, { ctl: v, keys: undefined, names: undefined, icons: undefined })} label=${T('Qué control', 'Which remote')} />
          <${Row} icon="eye" label=${T('Cómo se ve', 'How it looks')} wide><${Seg} value=${cur.mode || 'full'} options=${[['full', T('Completo', 'Full')], ['keys', T('Botones', 'Buttons')], ['one', T('Un acceso', 'A shortcut')]]} onChange=${(v: string) => upd(cur.id, { mode: v, keys: undefined })} label=${T('Cómo se ve', 'How it looks')} /><//>
          ${(cur.mode || 'full') === 'one' ? html`<${Row} icon="shape" label=${T('Símbolo', 'Symbol')}><${IconPick} value=${cur.icon || ctlLook(ctlOf(cur.ctl, ctx), ctx)[0]} onChange=${(v: string) => upd(cur.id, { icon: v })} /><//>` : html`<${KeysEd23} b=${cur} upd=${(p: any) => upd(cur.id, p)} ctx=${ctx} />`}
          ${(() => { const s = symOfCtl(ctlOf(cur.ctl, ctx), ctx); return s && ctx.editRemote ? html`<button type="button" className="btn w" data-nav="1" onClick=${() => ctx.editRemote!(s)}><${Ic} n="design" s=${15} />${T('Editar el control', 'Edit the remote')}</button>` : null; })()}`}
        ${cur.type === 'alerts' && html`<${Row} icon="bell" label=${T('Cuáles', 'Which')} wide><${Seg} value=${cur.scope || 'all'} options=${[['all', T('Todas', 'All')], ['warn', T('Avisos y críticas', 'Warnings and critical')], ['crit', T('Sólo críticas', 'Critical only')]]} onChange=${(v: string) => upd(cur.id, { scope: v })} label=${T('Cuáles', 'Which')} /><//><${Row} icon="marker" label=${T('Espacio', 'Space')} wide><${Drop23} wide search value=${cur.room || ''} groups=${roomGroups(ctx)} onChange=${(v: string) => upd(cur.id, { room: v || undefined })} label=${T('Espacio', 'Space')} /><//><${Row} icon="listSel" label=${T('Hasta', 'Up to')}><${Step19} value=${cur.max || 3} onChange=${(v: number) => upd(cur.id, { max: Math.max(1, Math.min(10, Math.round(v) || 1)) })} unit="" steps=${null} /><//>`}
        ${cur.type === 'on' && html`<${Row} icon="marker" label=${T('Espacio', 'Space')} wide><${Drop23} wide search value=${cur.room || ''} groups=${roomGroups(ctx)} onChange=${(v: string) => upd(cur.id, { room: v || undefined })} label=${T('Espacio', 'Space')} /><//><${Row} icon="power" label=${T('Botón «Apagar todo»', '«Turn all off» button')}><span></span><${Tog} on=${cur.allOff !== false} onChange=${(v: boolean) => upd(cur.id, { allOff: v })} label=${T('Botón «Apagar todo»', '«Turn all off» button')} /><//>`}
        ${cur.type === 'autos' && html`<${AutosEd23} api=${ctx.api} />`}
        ${cur.type === 'timers' && html`<${TimersEd23} b=${cur} upd=${(p: any) => upd(cur.id, p)} />`}
      </div>
      <div className="wzfoot"><span></span><button type="button" className="btn pri" onClick=${() => setSel('')}><${Ic} n="check" s=${15} w=${2.4} />${T('Listo', 'Done')}</button></div>` : html`
      <div className="sheet-head cp-head">${api.back ? html`<button type="button" className="ib" onClick=${() => api.back!()} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>` : html`<span></span>`}<div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Paneles', 'Panels')}</b><span className="sub">${T('Ahora y la pantalla de cada aparato', 'Now and each device’s screen')}</span></div><span></span></div>
      <div className="panel-body" data-view=${'list:' + cur_pk}>
        <div className="ppick">
          <button type="button" className=${cx('ep-cur', pickOpen && 'on')} onClick=${() => setPickOpen(!pickOpen)} aria-expanded=${pickOpen}><span className="ep-ic"><${Ic} n=${PK[1]} s=${18} /></span><span className="col ep-tx"><b>${ownSym ? ownSym.name : PK[2]}</b><span className="sub ell">${cur_pk === 'now' ? T('Casa entera', 'Whole home') : ownSym ? T('Panel propio', 'Own panel') : uses(cur_pk).map(u => u.name).join(' · ') || T('Ningún símbolo lo usa', 'No symbol uses it')}</span></span><${Ic} n=${pickOpen ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
          ${pickOpen && html`<div className="ppgrid">${kinds.map(([k, ic, n]) => html`<button key=${k} type="button" className=${cx('pptile', k === cur_pk && 'on')} onClick=${() => pick(k)}><span className="pp-ic"><${Ic} n=${ic} s=${20} /></span><b>${n}</b><span className="sub">${api.blocksOf(k).length} ${T('bloques', 'blocks')}</span></button>`)}${ownList.map(s => html`<button key=${s.id} type="button" className=${cx('pptile', 'own:' + s.id === cur_pk && 'on')} onClick=${() => pick('own:' + s.id)}><span className="pp-ic"><${Ic} n=${s.icon} s=${20} /></span><b className="ell">${s.name}</b><span className="sub">${T('Propio', 'Own')}</span></button>`)}</div>`}
        </div>
        <div className="sec"><span>${T('Bloques', 'Blocks')} · ${blocks.length}</span></div>
        <div className="card">${blocks.map((b, i) => html`<div key=${b.id} className=${cx('li blk', b.show === false && 'dim')}>
          <${Ic} n=${(CATALOG23().find(c => c[0] === b.type) ?? [0, 'grid4'])[1]} s=${16} />
          <button type="button" className="blk-b" onClick=${() => setSel(b.id)}><span className="ell">${b.title}</span><span className="sub ell">${(CATALOG23().find(c => c[0] === b.type) ?? [0, 0, ''])[2]}${b.items ? ' · ' + b.items.length : ''}</span></button>
          <span className="row" style=${{ gap: 0 }}><button type="button" className="ib sm" disabled=${i === 0} onClick=${() => move(b.id, -1)} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button><button type="button" className="ib sm" disabled=${i === blocks.length - 1} onClick=${() => move(b.id, 1)} title=${T('Bajar', 'Down')} aria-label=${T('Bajar', 'Down')}><${Ic} n="chevDown" s=${15} w=${2} /></button><button type="button" className="ib sm" onClick=${() => upd(b.id, { show: b.show === false })} title=${b.show !== false ? T('Ocultar', 'Hide') : T('Mostrar', 'Show')} aria-label=${b.show !== false ? T('Ocultar', 'Hide') : T('Mostrar', 'Show')}><${Ic} n=${b.show !== false ? 'eye' : 'eyeOff'} s=${15} /></button></span>
        </div>`)}</div>
        <div className="sec"><span>${T('Agregar un bloque', 'Add a block')}</span></div>
        ${catalogTiles(adding)}
        ${cur_pk !== 'now' && !ownSym && html`<div className="sec"><span>${T('Símbolos con este panel', 'Symbols with this panel')} · ${uses(cur_pk).length}</span></div>
        <div className="card">${uses(cur_pk).map(u => html`<div key=${u.id} className="li use22"><span className="tile"><${Ic} n=${u.icon} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${u.name}</b></span><button type="button" className="ib sm" onClick=${() => toOwn(u)} title=${T('Que tenga su propio panel', 'Give it its own panel')} aria-label=${T('Que tenga su propio panel', 'Give it its own panel')}><${Ic} n="close" s=${15} w=${2} /></button></div>`)}${!uses(cur_pk).length && html`<div className="li"><i className="led off"></i><span className="sub">${T('Ningún símbolo lo usa', 'No symbol uses it')}</span><span></span></div>`}</div>
        ${(() => { const free = ownList.filter(s => s.kind === cur_pk); return free.length ? html`<${Drop22} wide value="" icon="plus" placeholder=${T('Usar en otro símbolo', 'Use on another symbol')} groups=${[[T('Símbolos del mismo tipo', 'Symbols of the same kind'), free.map(x => [x.id, x.icon, x.name, T('Tiene su propio panel', 'Has its own panel')])]]} onChange=${(v: string) => { const x = free.find(q => q.id === v); toKind(v); if (x) setToast('«' + x.name + '» ' + T('ahora usa este panel', 'now uses this panel')); }} label=${T('Usar en otro símbolo', 'Use on another symbol')} />` : null; })()}`}
        ${ownSym && ownSym.kind && html`<button type="button" className="btn w" onClick=${() => { toKind(ownSym.id); pick(ownSym.kind!); }}><${Ic} n=${ownSym.icon} s=${15} />${T('Usar el panel de su tipo', 'Use its kind’s panel')}</button>`}
        <button type="button" className="btn w" onClick=${() => setAsk('reset')}><${Ic} n="reset" s=${15} />${T('Volver a como venía', 'Back to how it came')}</button>
        ${ask === 'reset' && html`<${ConfirmBar} text=${T('¿Volver a como venía? Se pierden los bloques que cambiaste.', 'Back to how it came? The blocks you changed are lost.')} yes=${T('Volver', 'Go back')} icon="reset" tone="warn" onYes=${reset} onNo=${() => setAsk(null)} />`}
      </div>`}
      ${adding !== null && !cur && html`<div className="addsheet"><div className="row" style=${{ justifyContent: 'space-between' }}><b>${T('Agregar en el lugar', 'Add at place')} ${adding + 1}</b><button type="button" className="ib sm" onClick=${() => setAdding(null)} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${15} w=${2} /></button></div>${catalogTiles(adding)}</div>`}
    </aside>
  </div>`;
}

// —— Into the app —————————————————————————————————————————————————————————————
// The mockup's screens are drawn light: color-scheme keeps a dark Home Assistant from turning the
// browser's own button text white on their white buttons.
const EXTRA_CSS = `
.board.u2{display:block;background:transparent;height:auto;min-height:0}
.board .pf-body{padding:0 0 8px}
.board .toast{position:sticky;bottom:8px;margin:8px auto 0;width:max-content;max-width:100%}
.mq23{display:contents}
.lchart.empty{display:grid;place-items:center;min-height:96px;text-align:center}
:host{display:block;container-type:inline-size;color-scheme:light}
/* the mockup on a phone (preview above, its list below), wherever the editor is narrow: Settings beside the plan */
@container (max-width: 760px){.u2.pan19:not(.board){flex-direction:column}.u2.pan19:not(.board)>.stage{flex:0 0 auto;height:min(66vh,560px);min-height:420px}.u2.pan19:not(.board)>.panel{width:100%;flex:0 0 auto;border-left:0;border-top:1px solid var(--line)}.u2.pan19:not(.board)>.panel .panel-body{overflow:visible;padding-left:10px;padding-right:10px}}
`;
/** The blocks of Now or of a device's screen, inside the app's side panel. */
export class Board23El extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private mount?: HTMLDivElement;
  private msg = '';
  private msgTimer?: ReturnType<typeof setTimeout>;
  private last?: { blocks: Block[]; ctx: BoardCtx };
  private catalogAt = 0;
  set(blocks: Block[], ctx: BoardCtx): void {
    if (!this.mount) {
      const style = document.createElement('style');
      style.textContent = PANELS_CSS + EXTRA_CSS;
      this.mount = document.createElement('div');
      this.mount.className = 'u2 pan19 board';
      this.root.append(style, this.mount);
    }
    // The pickers' list of everything in the home: rebuilt at most once a second.
    if (Date.now() - this.catalogAt > 1000) {
      setCatalog(buildCatalog(ctx.hass));
      this.catalogAt = Date.now();
    }
    this.last = { blocks, ctx: { ...ctx, toast: (text: string) => this.say(text) } };
    this.draw();
  }
  private say(text: string): void {
    this.msg = text;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => {
      this.msg = '';
      this.draw();
    }, 2400);
    this.draw();
  }
  private draw(): void {
    if (!this.mount || !this.last) return;
    render(html`<${Board23} blocks=${this.last.blocks} ctx=${this.last.ctx} />${this.msg ? html`<div className="toast" role="status">${this.msg}</div>` : null}`, this.mount);
  }
}
if (!customElements.get('homemanager-board-23')) customElements.define('homemanager-board-23', Board23El);

/** Settings › Panels: the mockup's editor, saving into the configuration. */
/* v23 · Back returns to the same place: each view of the editor (a panel's list, a block's settings)
   remembers where it was scrolled, also in the box around it when the editor is stacked, and goes back
   there when it shows again. Kept while the page is open, so leaving Settings and coming back keeps it. */
const SCROLL23 = new Map<string, { inner: number; outer: number }>();
function scrollParent(el: Element): HTMLElement | null {
  for (let n: Element | null = el.parentElement ?? ((el.getRootNode() as ShadowRoot).host || null); n; n = n.parentElement ?? ((n.getRootNode() as ShadowRoot).host || null)) {
    const oy = getComputedStyle(n).overflowY;
    if (oy === 'auto' || oy === 'scroll') return n as HTMLElement;
  }
  return null;
}

export class Panels23El extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private configuration?: Configuration;
  private hass: any;
  private changed?: (next: Configuration) => void;
  private api: EditorApi;
  blocksApi?: BlocksApi;
  ctxExtra: Partial<BoardCtx> = {};
  constructor() {
    super();
    const self = this;
    this.api = {
      boards: {},
      setBoards(next: Boards) {
        if (!self.configuration) return;
        const config = structuredClone(self.configuration);
        config.boards = cleanBoards(next);
        if (!config.boards.now && !config.boards.kinds && !config.boards.own) delete config.boards;
        self.configuration = config;
        self.api.boards = config.boards ?? {};
        self.changed?.(config);
        self.notify();
      },
      facts: { syms: [], rooms: [], alerts: [], on: [] },
      ctxFor: (pk: string) => self.ctxFor(pk),
      blocksOf: (pk: string) => blocksOf(self.api.boards, pk, self.configuration!, self.hass, self.api.facts),
      subs: new Set(),
    };
  }
  set back(fn: (() => void) | undefined) {
    if (fn) this.api.back = fn;
    else delete this.api.back;
  }
  configure(configuration: Configuration, hass: any, changed: (next: Configuration) => void): void {
    this.configuration = structuredClone(configuration);
    this.hass = hass;
    this.changed = changed;
    this.api.boards = this.configuration.boards ?? {};
    setCatalog(buildCatalog(hass));
    this.api.facts = boardFacts(this.configuration, hass);
    if (!this.root.childElementCount) {
      const style = document.createElement('style');
      style.textContent = PANELS_CSS + EXTRA_CSS;
      const mount = document.createElement('div');
      mount.className = 'mq23';
      this.root.append(style, mount);
      render(html`<${Paneles23} api=${this.api} />`, mount);
      this.watchScroll();
    }
    this.notify();
  }
  private watchScroll(): void {
    let view = '';
    let outer: HTMLElement | null = null;
    let busy = false;
    const body = () => this.root.querySelector<HTMLElement>('.panel-body[data-view]');
    const save = () => {
      const b = body();
      // a scroll that comes from the view changing is not where the old view was
      if (!b || !view || b.dataset.view !== view) return;
      SCROLL23.set(view, { inner: b.scrollTop, outer: outer?.scrollTop ?? 0 });
    };
    this.root.addEventListener('scroll', save, { capture: true, passive: true });
    new MutationObserver(() => {
      if (busy) return;
      busy = true;
      requestAnimationFrame(() => {
        busy = false;
        if (!this.isConnected) return;
        if (!outer?.isConnected) {
          outer?.removeEventListener('scroll', save);
          outer = scrollParent(this);
          outer?.addEventListener('scroll', save, { passive: true });
        }
        const b = body();
        const v = b?.dataset.view ?? '';
        if (!b || v === view) return;
        view = v;
        const was = SCROLL23.get(v);
        b.scrollTop = was?.inner ?? 0;
        if (!outer) return;
        if (was) outer.scrollTop = was.outer;
        else {
          // a view seen for the first time starts at its top, in sight
          const top = b.parentElement!.getBoundingClientRect().top - outer.getBoundingClientRect().top;
          if (top < 0) outer.scrollTop += top;
        }
      });
    }).observe(this.root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-view'] });
  }
  /** Opens the editor at a panel: Now, a kind, or a symbol's own. */
  show(pk: string): void {
    PANS23.pk = pk;
  }
  /** The automations and timers changed: the preview shows them. */
  setBlocksApi(api: BlocksApi): void {
    this.blocksApi = api;
    this.notify();
  }
  private notify(): void {
    this.api.subs.forEach(f => f());
  }
  private ctxFor(pk: string): BoardCtx {
    const facts = this.api.facts;
    const ofKind = (s: Sym) => s.kind === pk && !this.api.boards.own?.[s.id];
    // the preview shows a symbol the panel really applies to: one with an entity or a remote
    const sym = pk.startsWith('own:') ? facts.syms.find(s => s.id === pk.slice(4)) : pk === 'now' ? undefined : (facts.syms.find(s => ofKind(s) && (s.entityId || s.remote)) ?? facts.syms.find(ofKind));
    const kind = pk === 'now' ? 'now' : (sym?.kind ?? (pk as PanelKind));
    const hass = this.hass;
    const empty: BlocksApi = { autos: [], run: async () => ({ start: Date.now() }), trace: async () => null, setOn() {}, setStar() {}, openAutos() {}, timers: [], startTimer: async () => {}, cancelTimer() {}, toast() {} };
    return {
      hass,
      of: pk === 'now' ? null : { entityId: sym?.entityId ?? null, ...(sym?.deviceId ? { deviceId: sym.deviceId } : {}), ...(sym ? { sym } : {}), kind },
      syms: facts.syms,
      rooms: facts.rooms,
      alerts: facts.alerts,
      on: facts.on,
      api: this.blocksApi ?? empty,
      call: (domain, service, data) => hass.callService(domain, service, data),
      off: (row: OnRow) => offRow(hass, facts, row),
      open: () => {},
      toast: () => {},
      ...this.ctxExtra,
    };
  }
}
if (!customElements.get('homemanager-panels-23')) customElements.define('homemanager-panels-23', Panels23El);

/** Turning off a row of «On now» with Home Assistant's own service for that device. */
export async function offRow(hass: any, facts: Facts, row: OnRow, command?: Command): Promise<void> {
  const cmd = command ?? row.off;
  const ent = facts.syms.find(s => s.id === row.id)?.entityId;
  if (!cmd || !ent) return;
  const [domain, service] = cmd.service.includes('.') ? cmd.service.split('.') : [ent.split('.')[0]!, cmd.service];
  await hass.callService(domain, service, { ...(cmd.data ?? {}), entity_id: ent });
}
/* what is saved: no empty values, no keys a block does not use */
function cleanBoards(b: Boards): Boards {
  const clean = (list: Block[]) =>
    list.map(x => {
      const o: any = {};
      for (const [k, v] of Object.entries(x)) {
        if (v === undefined || v === null) continue;
        if (k === 'items') o.items = (v as any[]).map(it => Object.fromEntries(Object.entries(it).filter(([, w]) => w !== undefined && w !== null && w !== '')));
        else if ((k === 'names' || k === 'icons') && typeof v === 'object') {
          const m = Object.fromEntries(Object.entries(v as Record<string, string>).filter(([, w]) => typeof w === 'string'));
          if (Object.keys(m).length) o[k] = m;
        } else o[k] = v;
      }
      return o as Block;
    });
  const out: Boards = {};
  if (b.now) out.now = clean(b.now);
  if (b.kinds && Object.keys(b.kinds).length) out.kinds = Object.fromEntries(Object.entries(b.kinds).map(([k, l]) => [k, clean(l!)]));
  if (b.own && Object.keys(b.own).length) out.own = Object.fromEntries(Object.entries(b.own).map(([k, l]) => [k, clean(l)]));
  return out;
}
