import { t, tc } from '../i18n/index.js';
import { BLOCK_NAMES, type NowBlock, type NowBlockType } from '../model/now-panel.js';
import type { NowRow } from '../model/now.js';
import { uiEscape as e, uiIcon } from './components.js';

/** 0.15 (mockup v18, P8): the Now panel as cards, and the head of a device's screen (P14). */
export const BLOCK_ICONS: Record<NowBlockType, string> = {
  alerts: 'mdi:bell-outline',
  climate: 'mdi:thermometer',
  energy: 'mdi:flash-outline',
  active: 'mdi:power',
  shortcut: 'mdi:star-outline',
  reading: 'mdi:gauge',
  readings: 'mdi:chart-line',
  control: 'mdi:remote',
};
export const blockName = (type: NowBlockType) => tc('bloque', BLOCK_NAMES[type]);
export const nowCard = (block: NowBlock, body: string) =>
  `<section class="ncard" data-block="${e(block.id)}" aria-label="${e(block.title?.trim() || blockName(block.type))}"><div class="ncard-h">${uiIcon(BLOCK_ICONS[block.type])}<span class="ell">${e(block.title?.trim() || blockName(block.type))}</span></div>${body}</section>`;
export const nowEmpty = (text: string) => `<span class="nempty">${e(text)}</span>`;
export const nowRow = (row: NowRow, value = row.value ?? '') =>
  `<button type="button" class="nrow" data-action="device" data-key="${e(row.id)}">${uiIcon(row.icon)}<span class="ell">${e(row.deviceName ?? row.name)}</span><span class="v">${e(value)}</span></button>`;
export const alertRow = (row: NowRow, text: string) =>
  `<button type="button" class="nrow" data-action="device" data-key="${e(row.id)}"><i class="nsev" data-level="${row.tone === 'alert' ? 'critical' : 'warning'}" title="${e(row.tone === 'alert' ? t('Crítico') : t('Aviso'))}"></i><span class="ell">${e(row.deviceName ?? row.name)}</span><span class="v sub">${e(text)}</span></button>`;
export const climateTiles = (rows: readonly NowRow[]) =>
  `<div class="nclim">${rows.map(row => `<button type="button" data-action="device" data-key="${e(row.id)}"><small>${e(row.name)}</small><b>${e(row.temp ?? row.value ?? '')}</b>${row.humidity ? `<small>${uiIcon('mdi:water-outline')} ${e(row.humidity)}</small>` : ''}</button>`).join('')}</div>`;
/** A number with its unit, big, and a line of the last 24 hours drawn when the recorder answers. */
export const bigReading = (id: string, value: string, unit: string, entityId?: string, period = '24h') =>
  `<button type="button" class="nbig" data-action="device" data-key="${e(id)}"><b>${e(value)}</b><span class="sub">${e(unit)}</span></button>${entityId ? `<svg class="nspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" data-entity="${e(entityId)}" data-period="${e(period)}"></svg>` : ''}`;
export function sparkPath(values: readonly number[]): string {
  if (values.length < 2) return '';
  const lo = Math.min(...values),
    hi = Math.max(...values),
    span = hi - lo || 1;
  const points = values.map((y, i) => [(i / (values.length - 1)) * 100, 28 - ((y - lo) / span) * 24]);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');
  return `<path d="${line} L100 30 L0 30 Z" class="fill"></path><path d="${line}" class="line"></path>`;
}
export const shortcutButtons = (items: readonly { attr: string; name: string; icon: string }[]) =>
  `<div class="nsc">${items.map(item => `<button type="button" ${item.attr} aria-label="${e(item.name)}" title="${e(item.name)}"><span>${uiIcon(item.icon)}</span>${e(item.name)}</button>`).join('')}</div>`;

/** The head of the right panel: Now (its space and ✎) or a device (‹, its space and ✎). */
export const nowHead = (room: string, canEdit: boolean) =>
  `<header class="sheet-head"><span class="sym-icon-btn">${uiIcon('mdi:view-dashboard-outline')}</span><div class="col"><h2 tabindex="-1">${e(t('Ahora'))}</h2><span class="sub">${uiIcon('mdi:map-marker-outline')} ${e(room)}</span></div>${canEdit ? `<button type="button" class="ib" data-action="now-edit" aria-label="${e(t('Editar el panel Ahora'))}" title="${e(t('Editar el panel Ahora'))}">${uiIcon('mdi:pencil-outline')}</button>` : '<span></span>'}</header>`;
export const deviceHead = (id: string, name: string, room: string, icon: string, canEdit: boolean) =>
  `<header class="sheet-head devhead"><button type="button" class="ib" data-action="close" aria-label="${e(t('Volver a Ahora'))}" title="${e(t('Volver a Ahora'))}">${uiIcon('mdi:chevron-left')}</button><span class="sym-icon-btn sm">${uiIcon(icon)}</span><div class="col"><h2 tabindex="-1">${e(name)}</h2><span class="sub">${uiIcon('mdi:map-marker-outline')} ${e(room || t('Sin espacio'))}<span data-age></span></span></div>${canEdit ? `<button type="button" class="ib" data-action="edit" data-key="${e(id)}" aria-label="${e(t('Editar símbolo'))}" title="${e(t('Editar símbolo'))}">${uiIcon('mdi:pencil-outline')}</button>` : '<span></span>'}</header>`;
export const deviceTabs = (tab: 'screen' | 'control') =>
  `<div class="dtabs" role="tablist">${(
    [
      ['screen', 'mdi:chart-box-outline', t('Pantalla')],
      ['control', 'mdi:remote', t('Control')],
    ] as const
  )
    .map(
      ([id, icon, label]) =>
        `<button type="button" role="tab" class="ptab" data-tab="${id}" aria-selected="${tab === id}">${uiIcon(icon)}<span>${e(label)}</span></button>`,
    )
    .join('')}</div>`;
/** P14: what happened today, the technical data folded, and the door to Home Assistant. */
export function deviceExtras(
  log: readonly { time: string; text: string }[],
  diagnosis: readonly { name: string; value: string }[],
  haLink: string | null,
): string {
  return `<div class="dex"><div class="v-sec">${e(t('Actividad de hoy'))}</div><div class="dex-log">${log.length ? log.map(row => `<div class="dex-row"><span class="dex-t">${e(row.time)}</span><span>${e(row.text)}</span></div>`).join('') : `<span class="nempty">${e(t('Sin actividad hoy'))}</span>`}</div><details class="dex-fold"><summary>${uiIcon('mdi:information-outline')}<span>${e(t('Diagnóstico'))}</span>${uiIcon('mdi:chevron-down')}</summary><div class="dex-diag">${diagnosis.length ? diagnosis.map(row => `<div class="r2"><span>${e(row.name)}</span><b>${e(row.value)}</b></div>`).join('') : `<span class="nempty">${e(t('Sin lecturas de diagnóstico'))}</span>`}</div></details>${haLink ? `<a class="dex-ha" href="${e(haLink)}" target="_blank" rel="noopener">${uiIcon('mdi:home-assistant')}${e(t('Abrir en Home Assistant'))}</a>` : ''}</div>`;
}

export const nowCardStyles = `
.sheet-head{display:grid;grid-template-columns:52px minmax(0,1fr) 34px;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--hm-line);background:var(--hm-surface);flex:none}
.sheet-head.devhead{grid-template-columns:34px 44px minmax(0,1fr) 34px;gap:10px}
.sheet-head .col{display:flex;flex-direction:column;gap:2px;min-width:0}
.sheet-head h2{margin:0;font-size:17px;font-weight:500;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;outline:none}
.sheet-head .sub{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--hm-muted);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sheet-head .sub ha-icon{--mdc-icon-size:13px;flex:none}
.sym-icon-btn{width:52px;height:52px;border:1px solid var(--hm-line);border-radius:14px;background:color-mix(in srgb,var(--hm-ink) 3%,var(--hm-surface));display:grid;place-items:center;color:var(--hm-ink)}.sym-icon-btn ha-icon{--mdc-icon-size:24px}
.sym-icon-btn.sm{width:44px;height:44px;border-radius:12px}.sym-icon-btn.sm ha-icon{--mdc-icon-size:22px}
.ib{width:34px;height:34px;min-height:34px;display:grid;place-items:center;border:0;border-radius:9px;background:transparent;color:var(--hm-ink);padding:0;cursor:pointer}.ib:hover{background:color-mix(in srgb,var(--hm-ink) 6%,transparent)}.ib ha-icon{--mdc-icon-size:18px}
.dtabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--hm-line);background:var(--hm-surface);flex:none}
.ptab{position:relative;height:38px;min-height:38px;display:flex;align-items:center;justify-content:center;gap:6px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:var(--hm-muted);font-size:13px;padding:0 8px}.ptab ha-icon{--mdc-icon-size:16px}
.ptab[aria-selected=true]{color:var(--hm-ink);border-bottom-color:var(--hm-brand);font-weight:500}
.panel-body{padding:14px 16px 18px}
.nowp{display:grid;gap:10px}
.ncard{border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);padding:10px 12px 12px;display:grid;gap:6px;min-width:0}
.ncard-h{display:flex;align-items:center;gap:6px;min-height:26px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}.ncard-h ha-icon{--mdc-icon-size:14px}
.ell{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.nclim{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.nclim button{border:0;border-radius:10px;background:color-mix(in srgb,var(--hm-brand) 7%,var(--hm-surface));padding:8px 10px;text-align:left;font:inherit;color:var(--hm-ink);cursor:pointer;display:grid;gap:2px;min-height:0;height:auto}
.nclim b{font-size:22px;font-weight:500;line-height:1.15;font-variant-numeric:tabular-nums}
.nclim small{font-size:12px;color:var(--hm-muted);display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.nclim small ha-icon{--mdc-icon-size:12px}
.nbig{display:flex;align-items:baseline;gap:6px;border:0;background:transparent;padding:0;min-height:0;height:auto;font:inherit;color:var(--hm-ink);cursor:pointer;text-align:left}
.nbig b{font-size:28px;font-weight:500;font-variant-numeric:tabular-nums}.nbig .sub{font-size:12px;color:var(--hm-muted)}
.nspark{width:100%;height:44px;display:block}.nspark .fill{fill:var(--hm-brand);opacity:.14}.nspark .line{fill:none;stroke:var(--hm-brand);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round}
.nrow{width:100%;display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:32px;height:auto;border:0;background:transparent;font:inherit;font-size:13px;color:var(--hm-ink);text-align:left;padding:0 4px;border-radius:8px;cursor:pointer}
.nrow:hover{background:color-mix(in srgb,var(--hm-brand) 8%,transparent)}.nrow>ha-icon{--mdc-icon-size:16px;color:var(--hm-muted)}
.nrow .v{font-variant-numeric:tabular-nums;font-weight:500;white-space:nowrap}.nrow .v.sub{font-weight:400;color:var(--hm-muted)}
.nsev{width:9px;height:9px;border-radius:50%;justify-self:center;background:var(--hm-warn)}.nsev[data-level=critical]{background:var(--hm-alert)}
.nsc{display:flex;gap:6px;flex-wrap:wrap}
.nsc button{flex:1 1 0;min-width:72px;border:0;background:transparent;display:grid;justify-items:center;gap:4px;font:inherit;font-size:12px;color:var(--hm-ink);cursor:pointer;padding:4px;border-radius:10px;height:auto;min-height:0}
.nsc button:hover{background:color-mix(in srgb,var(--hm-brand) 8%,transparent)}
.nsc button span{width:44px;height:44px;border-radius:50%;background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-brand);display:grid;place-items:center}.nsc ha-icon{--mdc-icon-size:20px}
.nempty{font-size:13px;color:var(--hm-muted);padding:2px 4px}
.nctl{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px}
.v-sec{display:flex;align-items:center;gap:6px;min-height:28px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}
.dex{display:flex;flex-direction:column;margin-top:18px;padding-top:14px;border-top:1px solid var(--hm-line);gap:8px}
.dex-log{display:grid;gap:2px}
.dex-row{display:grid;grid-template-columns:46px minmax(0,1fr);gap:8px;align-items:baseline;padding:6px 2px;font-size:13px;border-bottom:1px solid color-mix(in srgb,var(--hm-line) 60%,transparent)}.dex-row:last-child{border-bottom:0}
.dex-t{color:var(--hm-muted);font-variant-numeric:tabular-nums;font-size:12px}
.dex-fold{border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface)}
.dex-fold summary{display:grid;grid-template-columns:20px minmax(0,1fr) 18px;align-items:center;gap:8px;height:42px;padding:0 12px;font-size:13.5px;cursor:pointer;list-style:none}.dex-fold summary::-webkit-details-marker{display:none}.dex-fold summary ha-icon{--mdc-icon-size:16px}
.dex-fold[open]{border-color:color-mix(in srgb,var(--hm-brand) 30%,var(--hm-line));background:color-mix(in srgb,var(--hm-ink) 2%,var(--hm-surface))}.dex-fold[open] summary ha-icon:last-child{transform:rotate(180deg)}
.dex-diag{display:grid;padding:0 12px 8px}.dex-diag .r2{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;min-height:34px;font-size:13px;border-top:1px solid color-mix(in srgb,var(--hm-line) 60%,transparent)}.dex-diag .r2 b{font-weight:500;overflow-wrap:anywhere;text-align:right}
.dex-ha{align-self:flex-start;display:inline-flex;align-items:center;gap:8px;min-height:38px;padding:0 14px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);color:var(--hm-ink);font-size:13px;text-decoration:none}.dex-ha:hover{background:color-mix(in srgb,var(--hm-ink) 5%,var(--hm-surface))}.dex-ha ha-icon{--mdc-icon-size:16px}
.full-control{display:grid;gap:12px}.full-control .group-title{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted);margin:0;font-weight:700}
`;
