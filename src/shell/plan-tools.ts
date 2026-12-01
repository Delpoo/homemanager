import { t } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import { layerChoice } from './layer-choice.js';

/** 0.15 (mockup v18, P4–P6 and P15): moving around the home from the plan itself.
 * Top left: ⌂ the whole home, ‹ › the previous and next space, and the space's name
 * with its number of alerts. Bottom right: + and −, and the layers button. */
export type PlanLayerId = 'controls' | 'sensors' | 'energy' | 'infrastructure';
export interface PlanLayer {
  id: PlanLayerId;
  label: string;
  icon: string;
}
export const planLayers = (): PlanLayer[] => [
  { id: 'controls', label: t('Controles'), icon: 'mdi:remote' },
  { id: 'sensors', label: t('Sensores'), icon: 'mdi:thermometer' },
  { id: 'energy', label: t('Energía'), icon: 'mdi:flash-outline' },
  { id: 'infrastructure', label: t('Infraestructura'), icon: 'mdi:lan' },
];
/** Infrastructure stays out of everyday use (mockup v16, proposal 1). */
export const defaultLayers = (): Set<string> => new Set(['controls', 'sensors', 'energy']);

const glyph = (icon: string) => `<hm-icon icon="${e(icon)}" aria-hidden="true"></hm-icon>`;
const ub = (command: string, label: string, icon: string, extra = '') =>
  `<button type="button" class="ub" data-command="${e(command)}" aria-label="${e(label)}" title="${e(label)}"${extra}>${glyph(icon)}</button>`;

export function renderPlanNav(): string {
  return `<div class="unav" role="group" aria-label="${e(t('Moverse por la casa'))}">${ub('all', t('Casa entera'), 'mdi:home-outline', ' aria-pressed="true"')}${ub('room-prev', t('Espacio anterior'), 'mdi:chevron-left')}<span class="uname" aria-live="polite"></span>${ub('room-next', t('Espacio siguiente'), 'mdi:chevron-right')}</div>`;
}
export function updatePlanNav(
  root: ParentNode,
  state: { name: string; alerts: number; critical: boolean; whole: boolean; rooms: number },
): void {
  const nav = root.querySelector<HTMLElement>('.unav');
  if (!nav) return;
  const name = nav.querySelector<HTMLElement>('.uname')!;
  const html = `${e(state.name)}${state.alerts ? `<i class="rcount${state.critical ? ' crit' : ''}" aria-label="${e(t('{count} alertas', { count: state.alerts }))}">${state.alerts}</i>` : ''}`;
  if (name.dataset.html !== html) {
    name.innerHTML = html;
    name.dataset.html = html;
  }
  nav.querySelector('[data-command=all]')?.setAttribute('aria-pressed', String(state.whole));
  for (const step of nav.querySelectorAll<HTMLButtonElement>('[data-command^=room-]')) step.disabled = state.rooms < 1;
}

export function renderPlanTools(enabled: ReadonlySet<string>): string {
  const layers = planLayers();
  const off = layers.some(layer => !enabled.has(layer.id) && layer.id !== 'infrastructure');
  return `<div class="uzoom" role="group" aria-label="${e(t('Zoom'))}">${ub('in', t('Acercar'), 'mdi:plus')}${ub('out', t('Alejar'), 'mdi:minus')}</div><div class="ulayers"${layerChoice().hidden ? ' hidden' : ''}><button type="button" class="ub ulbtn" data-command="layers-open" aria-expanded="false" aria-label="${e(t('Capas'))}" title="${e(t('Capas'))}">${glyph('mdi:layers-outline')}<i${off ? '' : ' hidden'}></i></button><div class="ulpop" role="group" aria-label="${e(t('Capas'))}" hidden>${layers
    .map(
      layer =>
        `<div class="lr${enabled.has(layer.id) ? '' : ' off'}" data-layer="${layer.id}">${glyph(layer.icon)}<span>${e(layer.label)}</span><button type="button" class="tog" role="switch" data-command="layer-${layer.id}" aria-checked="${enabled.has(layer.id)}" aria-label="${e(t('Mostrar {name}', { name: layer.label }))}" title="${e(t('Mostrar {name}', { name: layer.label }))}"><i></i></button></div>`,
    )
    .join('')}</div></div>`;
}
/** Keeps the switches, the dot that says a layer is off, and the button's visibility in step. */
export function syncPlanTools(root: ParentNode, enabled: ReadonlySet<string>): void {
  const box = root.querySelector<HTMLElement>('.ulayers');
  if (!box) return;
  box.hidden = layerChoice().hidden;
  for (const row of box.querySelectorAll<HTMLElement>('.lr')) {
    const on = enabled.has(row.dataset.layer!);
    row.classList.toggle('off', !on);
    row.querySelector('.tog')?.setAttribute('aria-checked', String(on));
  }
  const off = planLayers().some(layer => !enabled.has(layer.id) && layer.id !== 'infrastructure');
  box.querySelector<HTMLElement>('.ulbtn i')!.hidden = !off;
}
export function toggleLayerPop(root: ParentNode, open?: boolean): void {
  const pop = root.querySelector<HTMLElement>('.ulpop');
  const button = root.querySelector<HTMLElement>('.ulbtn');
  if (!pop || !button) return;
  const next = open ?? pop.hidden;
  pop.hidden = !next;
  button.setAttribute('aria-expanded', String(next));
  button.classList.toggle('on', next);
}

/** Space names on the plan (P15): a tap frames the space; the number says its alerts. */
export interface RoomLabel {
  id: string;
  label: string;
  x: number;
  y: number;
  alerts: number;
  critical: boolean;
  climate?: string;
  /** Phone overview (mockup v18): the label covers its space and sits in its middle. */
  w?: number;
  h?: number;
}
export function renderRoomLabels(layer: HTMLElement, labels: readonly RoomLabel[]): void {
  const inner = (room: RoomLabel) =>
    `<span class="rn">${e(room.label)}</span>${room.alerts ? `<i class="rcount${room.critical ? ' crit' : ''}" data-level="${room.critical ? 'critical' : 'warning'}">${room.alerts}</i>` : ''}${room.climate ? `<em>${e(room.climate)}</em>` : ''}`;
  const title = (room: RoomLabel) =>
    t('Ver {room}', { room: room.label }) +
    (room.alerts ? ` · ${t(room.alerts === 1 ? '{count} alerta' : '{count} alertas', { count: room.alerts })}` : '');
  const place = (button: HTMLElement, room: RoomLabel) => {
    button.style.left = `${Math.round(room.x)}px`;
    button.style.top = `${Math.round(room.y)}px`;
    button.style.width = room.w ? `${Math.round(room.w)}px` : '';
    button.style.height = room.w ? `${Math.round(room.h ?? 0)}px` : '';
    button.classList.toggle('whole', !!room.w);
  };
  // While the plan moves only the places change: the same buttons stay (a key press or the
  // keyboard focus on one is not lost); they are made again only when the spaces change.
  const buttons = [...layer.querySelectorAll<HTMLElement>(':scope > .rbtn')];
  if (buttons.length === labels.length && buttons.every((button, i) => button.dataset.room === labels[i].id)) {
    labels.forEach((room, i) => {
      const button = buttons[i];
      place(button, room);
      const html = inner(room);
      if (button.dataset.inner !== html) {
        button.innerHTML = html;
        button.dataset.inner = html;
      }
      const said = title(room);
      if (button.title !== said) button.title = said;
      const label = t('Encuadrar {label}', { label: room.label });
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    });
    return;
  }
  layer.innerHTML = labels
    .map(
      room =>
        `<button type="button" class="rbtn" data-room="${e(room.id)}" aria-label="${e(t('Encuadrar {label}', { label: room.label }))}" title="${e(title(room))}">${inner(room)}</button>`,
    )
    .join('');
  layer.querySelectorAll<HTMLElement>(':scope > .rbtn').forEach((button, i) => {
    place(button, labels[i]);
    button.dataset.inner = inner(labels[i]);
  });
}

export const planToolStyles = `
.unav,.uzoom{position:absolute;z-index:4;display:flex;align-items:center;gap:2px;padding:3px;border-radius:12px;background:var(--hm-surface);box-shadow:0 1px 6px rgba(0,0,0,.16)}
.unav{left:16px;top:16px}.shell:not(.is-editing):not([data-overview]) .unav{left:64px}.uzoom{right:16px;bottom:14px;flex-direction:column}
.ub{height:34px;min-height:34px;min-width:34px;display:grid;place-items:center;border:0;border-radius:9px;background:transparent;color:var(--hm-ink);cursor:pointer;padding:0 6px;font:inherit;font-size:13px}
.ub:hover:not(:disabled){background:color-mix(in srgb,var(--hm-ink) 6%,transparent)}.ub[aria-pressed=true],.ub.on{background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-brand)}
.ub hm-icon{--mdc-icon-size:18px}
.unav .uname{min-width:104px;max-width:220px;text-align:center;font-size:13px;font-weight:500;padding:0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rcount{display:inline-grid;place-items:center;min-width:17px;height:17px;padding:0 5px;border-radius:999px;background:var(--hm-warn);color:#fff;font-size:10.5px;font-weight:700;font-style:normal;letter-spacing:0;line-height:1;font-variant-numeric:tabular-nums;vertical-align:1px;margin-left:6px}.rcount.crit{background:var(--hm-alert)}
.ulayers{position:absolute;right:66px;bottom:14px;z-index:5}
.ulayers>.ub{width:40px;height:40px;min-height:40px;border-radius:12px;background:var(--hm-surface);box-shadow:0 1px 6px rgba(0,0,0,.16);position:relative}
.ulayers>.ub i{position:absolute;right:6px;top:6px;width:8px;height:8px;border-radius:50%;background:var(--hm-edit)}
.ulpop{position:absolute;right:0;bottom:48px;width:236px;padding:6px;border-radius:12px;background:var(--hm-surface);box-shadow:0 8px 24px rgba(0,0,0,.18);display:grid;gap:2px}
.ulpop .lr{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:38px;padding:0 6px;font-size:13px;color:var(--hm-ink)}
.ulpop .lr hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}.ulpop .lr.off{color:var(--hm-unknown)}
.tog{width:38px;height:22px;min-height:22px;border:0;border-radius:11px;background:color-mix(in srgb,var(--hm-ink) 22%,transparent);position:relative;cursor:pointer;padding:0;flex:none}
.tog i{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.tog[aria-checked=true]{background:var(--hm-brand)}.tog[aria-checked=true] i{left:19px}
/* Under the symbols, as in the mockup: a symbol on a name keeps its tap. */
.room-labels{position:absolute;inset:0;pointer-events:none;z-index:0}
.rbtn{position:absolute;pointer-events:auto;display:inline-flex;align-items:center;gap:0;min-height:0;height:auto;border:0;background:transparent;font:inherit;font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:500;color:var(--hm-muted);padding:4px 6px;margin:0;border-radius:6px;cursor:pointer;white-space:nowrap}
.rbtn:hover{background:color-mix(in srgb,var(--hm-brand) 12%,transparent);color:var(--hm-brand)}
.rbtn em{font-style:normal;letter-spacing:0;text-transform:none;margin-left:8px;color:var(--hm-muted);font-variant-numeric:tabular-nums}
/* 0.15 (mockup v18): the phone's whole home shows only its spaces; tapping one zooms in. */
.shell[data-overview] .overlay .marker,.shell[data-overview] .overlay .cluster,.shell[data-overview] .overlay .attached{display:none}
.rbtn.whole{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:4px;white-space:normal;text-align:center;line-height:1.25;font-size:10.5px;border-radius:0}
.rbtn.whole:hover{background:color-mix(in srgb,var(--hm-brand) 8%,transparent)}
.rbtn.whole .rn{max-width:100%;overflow:hidden;text-overflow:ellipsis}
.rbtn.whole em{margin:0;font-size:11px;color:#2F5A3D;background:#E3ECE4;padding:1px 6px;border-radius:6px;font-weight:600;white-space:nowrap}
.rbtn.whole .rcount{margin:0}
.shell[data-overview] .room-labels{z-index:1}

.is-editing .unav,.is-editing .ulayers{display:none}
@media(max-width:650px){.unav{left:8px;top:8px}.unav .uname{min-width:84px;max-width:150px}.uzoom{right:8px;bottom:8px}.ulayers{right:56px;bottom:8px}}
/* Below 1100 px Now is a card or a sheet at the bottom: the tools sit above it. */
@container homemanager (max-width:1099px){.uzoom{bottom:72px}.ulayers{bottom:72px}}
@container homemanager (max-width:650px){.uzoom{bottom:58px;right:8px}.ulayers{bottom:58px;right:56px}.ulpop{max-width:calc(100vw - 80px)}}
`;
