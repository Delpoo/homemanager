/** 0.15 (mockup v18): the symbol sheet's Animations module. Tiles for «when it turns on» and «while
 * it is on», its colour, «when a value changes» and the speed; the preview turns the device on
 * and off so each choice is seen right away. Nothing is sent to the device. */
import { t } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import { ANIM_ON, ANIM_WHILE, type SymbolAnim } from '../model/animations.js';
import { animations } from './animations-choice.js';
import { lineIcon } from './line-icons.js';

const tiles = (name: string, list: [string, string, string][], value: string) =>
  `<div class="an-tiles" role="radiogroup">${list
    .map(
      ([id, label, icon]) =>
        `<button type="button" class="an-tile" role="radio" aria-checked="${value === id}" data-anim-field="${name}" data-anim-value="${id}" title="${e(t(label))}">${lineIcon(icon, 18)}<span>${e(t(label))}</span></button>`,
    )
    .join('')}</div>`;
const seg = (name: string, list: [string, string][], value: string) =>
  `<div class="seg">${list
    .map(
      ([id, label]) =>
        `<button type="button" class="sg" data-anim-field="${name}" data-anim-value="${id}" aria-pressed="${value === id}">${e(t(label))}</button>`,
    )
    .join('')}</div>`;

/** The module's body. `preview` is the symbol drawn by the plan's own renderer. */
export function animModule(anim: Required<SymbolAnim>, preview: string, on: boolean): string {
  const global = animations();
  const note =
    global === 'all'
      ? ''
      : `<div class="an-note">${lineIcon('info', 15)}<span>${e(global === 'none' ? t('En Ajustes están apagadas todas las animaciones.') : t('En Ajustes sólo están encendidas las de alertas.'))}</span><button type="button" class="lnk" data-anim-settings>${e(t('Ajustes'))}</button></div>`;
  const color = /^#[0-9a-fA-F]{6}$/.test(anim.color) ? anim.color : '';
  return `<div class="an-prev" data-anim-preview>${preview}<button type="button" class="btn${on ? ' pri' : ''}" data-anim-try>${lineIcon('power', 16, 2.2)}${e(on ? t('Apagar') : t('Prender'))}</button></div>${note}
<span class="mini">${e(t('Al prender'))}</span>${tiles('on', ANIM_ON, anim.on)}
<span class="mini">${e(t('Mientras está prendido'))}</span>${tiles('while', ANIM_WHILE, anim.while)}
<div class="an-r">${lineIcon('palette', 16)}<span>${e(t('Color de la animación'))}</span><span class="sub">${color ? '' : e(t('el del aparato'))}</span><label class="sw" style="--c:${color || '#9AA59F'}" title="${e(t('Color de la animación'))}"><input type="color" value="${color || '#4F7A5A'}" data-anim-color aria-label="${e(t('Color de la animación'))}"></label>${color ? `<button type="button" class="ib" data-anim-field="color" data-anim-value="" aria-label="${e(t('El color del aparato'))}" title="${e(t('El color del aparato'))}">${lineIcon('reset', 15)}</button>` : ''}</div>
<div class="an-r">${lineIcon('number', 16)}<span>${e(t('Al cambiar un valor'))}</span>${seg(
    'change',
    [
      ['pulse', 'Late'],
      ['none', 'Nada'],
    ],
    anim.change,
  )}</div>
<div class="an-r">${lineIcon('clock', 16)}<span>${e(t('Velocidad'))}</span>${seg(
    'speed',
    [
      ['s', 'Lenta'],
      ['n', 'Normal'],
      ['f', 'Rápida'],
    ],
    anim.speed,
  )}</div>`;
}

/** One change from the module; null when the target is not one of its fields. */
export function animChange(anim: SymbolAnim, target: HTMLElement): SymbolAnim | null {
  const next = { ...anim };
  if (target.hasAttribute('data-anim-color')) {
    next.color = (target as HTMLInputElement).value.toUpperCase();
    return next;
  }
  const field = target.dataset.animField as keyof SymbolAnim | undefined;
  if (!field) return null;
  const value = target.dataset.animValue ?? '';
  if (field === 'color' && !value) delete next.color;
  else (next as Record<string, string>)[field] = value;
  return next;
}

export const animModuleStyles = `
.an-prev{position:relative;display:flex;align-items:center;justify-content:center;gap:28px;height:130px;border-radius:12px;background:var(--hm-surface-2)}
.an-prev .marker{position:relative;transform:none;--hm-symbol-scale:1.4}
.an-prev .btn{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 12px;border:1px solid var(--hm-line);border-radius:9px;background:var(--hm-surface);color:var(--hm-ink);font:inherit;font-size:13px}
.an-prev .btn.pri{background:var(--hm-brand);border-color:var(--hm-brand);color:#fff}
.an-note{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--hm-warn) 14%,var(--hm-surface));font-size:12.5px}.an-note span{flex:1}
.an-note .lnk,.mini+.an-tiles .lnk{border:0;background:transparent;color:var(--hm-brand);font-weight:500;padding:4px 0}
.an-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.an-tile{min-height:56px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font:inherit;font-size:11.5px;color:var(--hm-ink);padding:4px;text-align:center;line-height:1.15}
.an-tile[aria-checked=true]{border-color:var(--hm-brand);background:color-mix(in srgb,var(--hm-brand) 12%,var(--hm-surface));color:var(--hm-brand)}
.an-r{display:grid;grid-template-columns:20px minmax(0,1fr) auto auto;align-items:center;column-gap:10px;min-height:40px;font-size:13px}
.an-r .sub{font-size:12px;color:var(--hm-muted)}
.an-r .seg{grid-column:3 / span 2;display:flex;gap:2px;padding:3px;border-radius:10px;background:var(--hm-surface-2)}
.an-r .sg{min-height:28px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--hm-muted);font-size:12px}
.an-r .sg[aria-pressed=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.an-r .sw{position:relative;overflow:hidden;width:24px;height:24px;border-radius:50%;border:1px solid color-mix(in srgb,var(--hm-ink) 18%,transparent);background:var(--c)}
.an-r .sw input{position:absolute;inset:0;opacity:0;width:100%;height:100%;padding:0;border:0;min-height:0;cursor:pointer}
.mini{font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted);margin-top:6px}
`;
