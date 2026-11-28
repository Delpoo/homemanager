import { t } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import { CONTROL_STYLES } from '../model/control-layout.js';
import { STYLE_NAMES, globalControlStyle, setGlobalControlStyle } from './control-style.js';
import { setThemeChoice, themeChoice, type ThemeChoice } from './theme-choice.js';
import { layerChoice, setLayerChoice } from '../shell/layer-choice.js';
import { setShowLink, showLink } from '../shell/show-link.js';
import { gridStep, setGridStep } from '../card/move-grid.js';
import { animations, setAnimations, type Animations } from './animations-choice.js';
import { tokens } from './theme.js';

/** Settings › Appearance (mockup v18, A5): each choice in one row of icons, with ? for what it does.
 * Theme, the style of symbols and controls, animations, layers, the link mark and the grid. All of it
 * is kept in this browser. */
const glyph = (icon: string) => `<ha-icon icon="${icon}" aria-hidden="true"></ha-icon>`;
type Option = [string, string, string?];
function seg(name: string, options: Option[], value: string, wide = false): string {
  return `<div class="seg${wide ? ' wide' : ''}" role="radiogroup" aria-label="${e(name)}" style="grid-template-columns:repeat(${options.length},minmax(0,1fr))">${options
    .map(
      ([id, label, icon]) =>
        `<button type="button" class="sg${id === value ? ' on' : ''}" role="radio" aria-checked="${id === value}" data-value="${e(id)}" title="${e(label)}" aria-label="${e(label)}">${icon ? glyph(icon) : e(label)}</button>`,
    )
    .join('')}</div>`;
}
const help = (id: string, text: string) =>
  `<button type="button" class="hb" data-help="${id}" aria-label="${e(t('Ayuda'))}" title="${e(text)}">${glyph('mdi:help-circle-outline')}</button>`;

class AppearanceField extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private refresh = () => this.render();
  connectedCallback(): void {
    this.render();
    for (const name of [
      'homemanager-theme-change',
      'homemanager-control-style-change',
      'homemanager-layers-change',
      'homemanager-show-link',
      'homemanager-animations-change',
    ])
      document.addEventListener(name, this.refresh);
    // Once: Settings moves this field when it repaints, and a second listener would undo each tap.
    if (this.bound) return;
    this.bound = true;
    this.root.addEventListener('click', event => this.onPick(event));
  }
  private bound = false;
  disconnectedCallback(): void {
    for (const name of [
      'homemanager-theme-change',
      'homemanager-control-style-change',
      'homemanager-layers-change',
      'homemanager-show-link',
      'homemanager-animations-change',
    ])
      document.removeEventListener(name, this.refresh);
  }
  private render(): void {
    const grid = this.hasAttribute('grid');
    const step = gridStep();
    const rows = [
      `<div class="ar" data-row="theme">${glyph('mdi:circle-half-full')}<span>${e(t('Tema'))}</span>${seg(
        t('Tema'),
        [
          ['auto', t('Como Home Assistant'), 'mdi:circle-half-full'],
          ['light', t('Claro'), 'mdi:white-balance-sunny'],
          ['dark', t('Oscuro'), 'mdi:weather-night'],
        ],
        themeChoice(),
      )}${help('theme', t('Automático sigue a Home Assistant; claro u oscuro lo fijan sólo en este navegador.'))}</div>`,
      `<div class="ar stack" data-row="style">${glyph('mdi:view-grid-outline')}<span>${e(t('Estilo de los símbolos y controles'))}</span>${seg(
        t('Estilo'),
        CONTROL_STYLES.map(style => [style, t(STYLE_NAMES[style])] as Option),
        globalControlStyle(),
        true,
      )}</div>`,
      `<div class="ar stack" data-row="anim">${glyph('mdi:creation-outline')}<span>${e(t('Animaciones'))}</span>${seg(
        t('Animaciones'),
        [
          ['all', t('Todas')],
          ['alerts', t('Sólo alertas')],
          ['none', t('Ninguna')],
        ],
        animations(),
        true,
      )}</div>`,
      `<div class="ar" data-row="layers">${glyph('mdi:layers-outline')}<span>${e(t('Mostrar capas'))}<small>${e(t('Sólo en este navegador'))}</small></span><button type="button" class="tog" role="switch" aria-checked="${!layerChoice().hidden}" aria-label="${e(t('Mostrar capas'))}"><i></i></button>${help('layers', t('El botón de capas abajo a la derecha del plano: Controles, Sensores, Energía e Infraestructura.'))}</div>`,
      `<div class="ar" data-row="link">${glyph('mdi:link-variant')}<span>${e(t('Mostrar vínculo'))}</span>${seg(
        t('Mostrar vínculo'),
        [
          ['unlinked', t('Sólo en símbolos sin vincular'), 'mdi:link-variant-off'],
          ['always', t('Siempre'), 'mdi:link-variant'],
          ['never', t('Nunca'), 'mdi:eye-off-outline'],
        ],
        showLink(),
      )}${help('link', t('La marca del vínculo con Home Assistant en cada símbolo.'))}</div>`,
      grid
        ? `<div class="ar" data-row="grid">${glyph('mdi:grid')}<span>${e(t('Cuadrícula al mover'))}</span>${seg(
            t('Cuadrícula al mover'),
            [
              ['0', t('Sin cuadrícula'), 'mdi:checkbox-blank-outline'],
              ['0.005', t('Fina (0,5 %)'), 'mdi:grid'],
              ['0.01', t('Normal (1 %)'), 'mdi:grid-large'],
              ['0.025', t('Gruesa (2,5 %)'), 'mdi:border-all'],
            ],
            String(step),
          )}${help('grid', t('En modo edición, los símbolos saltan de celda en celda. Con Alt se mueven libres; en pantallas táctiles, mantené pulsado un símbolo para moverlo.'))}</div>`
        : '',
    ];
    this.root.innerHTML = `<style>${tokens}${appearanceStyles}</style><div class="aps">${rows.join('')}</div>`;
  }
  private onPick(event: Event): void {
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (!button) return;
    const row = button.closest<HTMLElement>('[data-row]')?.dataset.row;
    const value = button.dataset.value;
    if (button.classList.contains('hb')) {
      button.toggleAttribute('data-open');
      const box = button.closest('.ar')?.nextElementSibling;
      if (box?.classList.contains('helpbox')) box.remove();
      else button.closest('.ar')?.insertAdjacentHTML('afterend', `<p class="helpbox">${e(button.title)}</p>`);
      return;
    }
    if (row === 'layers') {
      setLayerChoice({ hidden: !layerChoice().hidden });
      return;
    }
    if (value === undefined) return;
    if (row === 'theme') setThemeChoice(value as ThemeChoice);
    if (row === 'style') setGlobalControlStyle(value as (typeof CONTROL_STYLES)[number]);
    if (row === 'anim') setAnimations(value as Animations);
    if (row === 'link') setShowLink(value);
    if (row === 'grid') {
      setGridStep(Number(value));
      this.render();
    }
  }
}
if (!customElements.get('homemanager-appearance')) customElements.define('homemanager-appearance', AppearanceField);

const appearanceStyles = `
:host{display:block;font:14px var(--hm-font);color:var(--hm-ink)}
.aps{display:flex;flex-direction:column;gap:4px}
.ar{display:grid;grid-template-columns:20px minmax(0,1fr) auto 26px;align-items:center;column-gap:10px;min-height:44px}
.ar.stack{grid-template-columns:20px minmax(0,1fr);row-gap:6px;padding:4px 0}.ar.stack .seg{grid-column:1/-1}
.ar>ha-icon{--mdc-icon-size:17px;color:var(--hm-muted)}
.ar>span{display:flex;flex-direction:column;line-height:1.25}.ar small{font-size:12px;color:var(--hm-muted)}
.seg{display:inline-grid;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--hm-ink) 6%,transparent);min-width:0}
.seg.wide{display:grid}
.sg{min-height:30px;height:30px;min-width:42px;border:0;border-radius:7px;background:transparent;font:inherit;font-size:12.5px;color:color-mix(in srgb,var(--hm-ink) 70%,var(--hm-muted));cursor:pointer;display:flex;align-items:center;justify-content:center;gap:5px;padding:0 8px;white-space:nowrap}
.sg:hover{color:var(--hm-ink)}.sg.on{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}.sg ha-icon{--mdc-icon-size:17px}
.tog{width:38px;height:22px;min-height:22px;border:0;border-radius:11px;background:color-mix(in srgb,var(--hm-ink) 22%,transparent);position:relative;cursor:pointer;padding:0;justify-self:end}
.tog i{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.tog[aria-checked=true]{background:var(--hm-brand)}.tog[aria-checked=true] i{left:19px}
.hb{width:26px;height:26px;min-height:26px;border:0;border-radius:50%;background:transparent;color:var(--hm-muted);display:grid;place-items:center;padding:0;cursor:pointer}.hb ha-icon{--mdc-icon-size:17px}.hb[data-open]{color:var(--hm-brand)}
.helpbox{margin:0 0 6px 30px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--hm-brand) 9%,var(--hm-surface));font-size:12.5px;line-height:1.45;color:var(--hm-ink)}
`;
