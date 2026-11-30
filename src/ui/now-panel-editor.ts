import { t } from '../i18n/index.js';
import { clone, escapeHTML as e, type Configuration, type Hass } from '../card/types.js';
import { automaticBlocks, BLOCK_NAMES, type NowBlock, type NowBlockType } from '../model/now-panel.js';
import { nowSections } from '../model/now.js';
import { controlsOf } from '../card/device-controls.js';
import { personName } from '../model/names.js';
import { nowBlockBodies } from '../panels/now-blocks.js';
import { BLOCK_ICONS, blockName, nowCardStyles } from './now-cards.js';
import { tokens } from './theme.js';

/** Settings › Now panel (mockup v18, A3): the same cards as everyday use, each with ˄ ˅, its
 * settings and ✕; «Add block» offers the eight types and «Back to the automatic panel» undoes it all.
 * What changes shows at once in everyday use. */
export class NowPanelEditor extends HTMLElement {
  private root = this.attachShadow({ mode: 'open' });
  private config!: Configuration;
  private hass?: Hass;
  private change!: (c: Configuration) => void;
  private open = '';
  private adding = false;
  private ask = '';
  configure(config: Configuration, hass: Hass | undefined, change: (c: Configuration) => void) {
    this.config = config;
    this.hass = hass;
    this.change = change;
    this.render();
  }
  /** The list to edit: once customized, its own; before that, what Now shows today (#62). */
  private editable(): NowBlock[] {
    return this.config.nowPanels?.home ?? automaticBlocks();
  }
  private write(blocks: NowBlock[]) {
    const config = clone(this.config);
    config.nowPanels ??= {};
    config.nowPanels.home = blocks;
    this.change(config);
  }
  private update(id: string, patch: (block: NowBlock) => void) {
    const next = clone(this.editable());
    const block = next.find(item => item.id === id);
    if (!block) return;
    patch(block);
    this.write(next);
  }
  private settings(block: NowBlock): string {
    const field = (icon: string, label: string, body: string, top = false) =>
      `<div class="v-field${top ? ' vtop' : ''}"><hm-icon icon="${icon}" aria-hidden="true"></hm-icon><span>${e(label)}</span>${body}</div>`;
    const seg = (key: string, value: string, options: [string, string][]) =>
      `<div class="seg small" role="radiogroup">${options.map(([v, l]) => `<button type="button" class="sg${v === value ? ' on' : ''}" role="radio" aria-checked="${v === value}" data-set="${key}" data-value="${e(v)}">${e(l)}</button>`).join('')}</div>`;
    const chips = (key: string, items: { id: string; name: string; icon?: string }[], on: (id: string) => boolean) =>
      `<div class="chipwrap">${items.map(item => `<button type="button" class="chip" aria-pressed="${on(item.id)}" data-chip="${key}" data-value="${e(item.id)}">${item.icon ? `<hm-icon icon="${e(item.icon)}" aria-hidden="true"></hm-icon>` : ''}${e(item.name)}</button>`).join('')}</div>`;
    const states = Object.entries(this.hass?.states ?? {});
    const readings = states
      .filter(([id]) => /^(sensor|binary_sensor)\.[a-z0-9_]+$/.test(id))
      .map(([id, state]) => ({ id, name: personName(state.attributes.friendly_name) || id.split('.')[1].replaceAll('_', ' ') }));
    const automations = states
      .filter(([id]) => id.startsWith('automation.'))
      .map(([id, state]) => ({ id, name: personName(state.attributes.friendly_name) || id.slice(11), icon: 'mdi:star-outline' }));
    const devices = this.config.catalog.devices.map(d => ({ id: d.id, name: d.display.label }));
    const options = (list: { id: string; name: string }[], value?: string) =>
      list.map(item => `<option value="${e(item.id)}"${item.id === value ? ' selected' : ''}>${e(item.name)}</option>`).join('');
    let extra = '';
    if (block.type === 'climate')
      extra = field(
        'mdi:floor-plan',
        t('Espacios'),
        chips(
          'rooms',
          this.config.rooms.map(room => ({ id: room.id, name: room.label })),
          id => !block.rooms || block.rooms.includes(id),
        ),
        true,
      );
    if (block.type === 'energy')
      extra =
        field('mdi:flash-outline', t('Aparatos'), seg('top', String(block.top ?? 3), [['3', '3'], ['5', '5'], ['all', t('Todos')]])) +
        field('mdi:chart-line', t('Gráfico'), seg('period', block.period ?? '24h', [['24h', '24 h'], ['7d', t('7 días')]]));
    if (block.type === 'shortcut')
      extra = automations.length
        ? field('mdi:star-outline', t('Accesos'), chips('automations', automations, id => (block.automations ?? []).includes(id)), true)
        : `<p class="nempty">${e(t('Todavía no hay automatizaciones en Home Assistant.'))}</p>`;
    if (block.type === 'reading')
      extra = field('mdi:gauge', t('Lectura'), `<select data-field="reading" aria-label="${e(t('Lectura'))}"><option value="">${e(t('Elegí una lectura'))}</option>${options(readings, block.readings?.[0])}</select>`);
    if (block.type === 'readings')
      extra = field('mdi:chart-line', t('Lecturas'), chips('readings', readings.slice(0, 60), id => (block.readings ?? []).includes(id)), true);
    if (block.type === 'control') {
      const device = this.config.catalog.devices.find(d => d.id === block.deviceId);
      extra =
        field('mdi:remote', t('Aparato'), `<select data-field="deviceId" aria-label="${e(t('Aparato'))}"><option value="">${e(t('Elegí un aparato'))}</option>${options(devices, block.deviceId)}</select>`) +
        (device
          ? field('mdi:tune-variant', t('Control'), `<select data-field="controlId" aria-label="${e(t('Control'))}"><option value="">${e(t('Elegí un control'))}</option>${options(controlsOf(device).map(c => ({ id: c.id, name: c.label })), block.controlId)}</select>`)
          : '');
    }
    return `<div class="nset">${field('mdi:format-text', t('Nombre'), `<input data-field="title" value="${e(block.title ?? '')}" placeholder="${e(blockName(block.type))}" aria-label="${e(t('Nombre del bloque'))}">`)}${extra}</div>`;
  }
  private render() {
    if (!this.config) return;
    const blocks = this.editable();
    const sections = nowSections(this.config.catalog.devices, this.config.rooms, this.hass, Date.now(), null, {}, {}, this.config.baseRules);
    const bodies = new Map(nowBlockBodies(this.hass, this.config, sections, [], false, blocks).map(item => [item.block.id, item.body]));
    const tool = (label: string, icon: string, attributes: string) =>
      `<button type="button" class="ib sm" aria-label="${e(label)}" title="${e(label)}" ${attributes}><hm-icon icon="${icon}" aria-hidden="true"></hm-icon></button>`;
    const name = (block: NowBlock) => block.title?.trim() || blockName(block.type);
    const confirm = (text: string, yes: string, attr: string) =>
      `<div class="confirm"><span>${e(text)}</span><button type="button" class="cbtn" data-cancel>${e(t('Cancelar'))}</button><button type="button" class="cbtn danger" ${attr}>${e(yes)}</button></div>`;
    const cards = blocks
      .map(
        (block, index) =>
          `<section class="ncard${this.open === block.id ? ' open' : ''}" data-block="${e(block.id)}"><div class="ncard-h"><hm-icon icon="${BLOCK_ICONS[block.type]}" aria-hidden="true"></hm-icon><span class="ell">${e(name(block))}</span><span class="grow"></span>${tool(`${t('Subir')} ${name(block)}`, 'mdi:chevron-up', `data-move="${e(block.id)}" data-offset="-1"${index === 0 ? ' disabled' : ''}`)}${tool(`${t('Bajar')} ${name(block)}`, 'mdi:chevron-down', `data-move="${e(block.id)}" data-offset="1"${index === blocks.length - 1 ? ' disabled' : ''}`)}${tool(`${t('Ajustar')} ${name(block)}`, 'mdi:tune-variant', `data-edit="${e(block.id)}" aria-expanded="${this.open === block.id}"`)}${tool(`${t('Quitar')} ${name(block)}`, 'mdi:close', `data-ask="${e(block.id)}"`)}</div>${this.ask === block.id ? confirm(t('¿Quitar «{name}»?', { name: name(block) }), t('Quitar'), `data-remove="${e(block.id)}"`) : ''}${this.open === block.id ? this.settings(block) : ''}<div class="nprev" aria-hidden="true">${bodies.get(block.id) ?? `<span class="nempty">${e(t('Sin filas ahora'))}</span>`}</div></section>`,
      )
      .join('');
    const add = this.adding
      ? `<div class="v-step"><div class="v-sec">${e(t('Agregar bloque'))}<span class="grow"></span>${tool(t('Cancelar'), 'mdi:close', 'data-adding')}</div><div class="v-tiles">${(Object.keys(BLOCK_NAMES) as NowBlockType[])
          .map(type => `<button type="button" class="v-tile" data-add-type="${type}"><hm-icon icon="${BLOCK_ICONS[type]}" aria-hidden="true"></hm-icon><span>${e(blockName(type))}</span></button>`)
          .join('')}</div></div>`
      : `<button type="button" class="v-btn" data-adding><hm-icon icon="mdi:plus" aria-hidden="true"></hm-icon>${e(t('Agregar bloque'))}</button>`;
    const reset =
      this.ask === '@reset'
        ? confirm(t('¿Volver al panel automático? Se pierden los bloques que armaste.'), t('Volver'), 'data-reset')
        : this.config.nowPanels?.home
          ? `<button type="button" class="lnk" data-ask="@reset"><hm-icon icon="mdi:restore" aria-hidden="true"></hm-icon>${e(t('Volver al panel automático'))}</button>`
          : '';
    this.root.innerHTML = `<style>${tokens}${nowCardStyles}${nowEditorStyles}</style><div class="nowp">${cards || `<span class="nempty">${e(t('El panel Ahora está vacío.'))}</span>`}</div>${add}${reset}`;
  }
  private bound = false;
  connectedCallback() {
    if (this.bound) return;
    this.bound = true;
    this.root.addEventListener('click', event => this.onTap(event));
    this.root.addEventListener('change', event => this.onField(event));
  }
  private onTap(event: Event) {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button) return;
    const blocks = this.editable();
    const d = button.dataset;
    if (d.move) {
      const next = clone(blocks),
        i = next.findIndex(v => v.id === d.move),
        j = i + Number(d.offset);
      if (j >= 0 && j < next.length) {
        [next[i], next[j]] = [next[j], next[i]];
        this.write(next);
      }
      return;
    }
    if (d.edit !== undefined) {
      this.open = this.open === d.edit ? '' : d.edit;
      this.render();
      return;
    }
    if (d.ask !== undefined) {
      this.ask = d.ask;
      this.render();
      return;
    }
    if (button.hasAttribute('data-cancel')) {
      this.ask = '';
      this.render();
      return;
    }
    if (d.remove) {
      this.ask = '';
      this.write(blocks.filter(v => v.id !== d.remove));
      return;
    }
    if (button.hasAttribute('data-reset')) {
      this.ask = '';
      this.open = '';
      const config = clone(this.config);
      if (config.nowPanels) {
        delete config.nowPanels.home;
        if (!Object.keys(config.nowPanels).length) delete config.nowPanels;
      }
      this.change(config);
      return;
    }
    if (button.hasAttribute('data-adding')) {
      this.adding = !this.adding;
      this.render();
      return;
    }
    if (d.addType) {
      const id = 'block-' + crypto.randomUUID().slice(0, 8);
      this.adding = false;
      this.open = id;
      this.write([...blocks, { id, type: d.addType as NowBlockType }]);
      return;
    }
    const id = button.closest<HTMLElement>('[data-block]')?.dataset.block;
    if (!id) return;
    if (d.set)
      this.update(id, block => {
        if (d.set === 'top') block.top = d.value === 'all' ? 'all' : Number(d.value);
        if (d.set === 'period') block.period = d.value === '7d' ? '7d' : '24h';
      });
    if (d.chip)
      this.update(id, block => {
        const value = d.value!;
        if (d.chip === 'rooms') {
          const all = this.config.rooms.map(room => room.id);
          const now = block.rooms ?? all;
          const next = now.includes(value) ? now.filter(item => item !== value) : [...now, value];
          if (next.length === all.length) delete block.rooms;
          else block.rooms = next;
        }
        if (d.chip === 'automations' || d.chip === 'readings') {
          const key = d.chip;
          const now = block[key] ?? [];
          block[key] = now.includes(value) ? now.filter(item => item !== value) : [...now, value];
        }
      });
  }
  private onField(event: Event) {
    const field = event.target as HTMLInputElement | HTMLSelectElement;
    const key = field.dataset.field;
    const id = field.closest<HTMLElement>('[data-block]')?.dataset.block;
    if (!key || !id) return;
    this.update(id, block => {
      if (key === 'reading') {
        if (field.value) block.readings = [field.value];
        else delete block.readings;
        return;
      }
      const record = block as unknown as Record<string, string>;
      if (field.value) record[key] = field.value;
      else delete record[key];
      if (key === 'deviceId') delete block.controlId;
    });
  }
}
const nowEditorStyles = `:host{display:block;min-width:0;max-width:100%;font:14px var(--hm-font);color:var(--hm-ink)}
.ncard-h .grow,.v-sec .grow{flex:1}
.ib.sm{width:28px;height:28px;min-height:28px;border-radius:8px}.ib.sm hm-icon{--mdc-icon-size:16px}.ib:disabled{opacity:.35}.ib[aria-expanded=true]{background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));color:var(--hm-brand)}
.ncard.open{border-color:color-mix(in srgb,var(--hm-brand) 30%,var(--hm-line));box-shadow:0 1px 4px rgba(31,42,36,.06)}
.nset{border-top:1px solid var(--hm-line);padding-top:8px;display:flex;flex-direction:column;gap:4px}
.v-field{display:grid;grid-template-columns:20px 90px minmax(0,1fr);align-items:center;gap:8px;min-height:38px;font-size:13px}.v-field.vtop{align-items:start}.v-field.vtop>hm-icon,.v-field.vtop>span{margin-top:7px}
.v-field hm-icon{--mdc-icon-size:16px;color:var(--hm-muted)}
.v-field input,.v-field select{min-width:0;height:34px;min-height:34px;border:1px solid var(--hm-line);border-radius:8px;padding:0 8px;background:var(--hm-surface);font:inherit;font-size:13px;color:var(--hm-ink)}
.seg{display:inline-grid;grid-auto-flow:column;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--hm-ink) 6%,transparent);justify-self:start}
.sg{min-height:28px;height:28px;border:0;border-radius:7px;background:transparent;font:inherit;font-size:12px;color:color-mix(in srgb,var(--hm-ink) 70%,var(--hm-muted));padding:0 10px;cursor:pointer}.sg.on{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.chipwrap{display:flex;flex-wrap:wrap;gap:4px}
.chip{display:inline-flex;align-items:center;gap:4px;height:28px;min-height:28px;padding:0 10px;border:1px solid var(--hm-line);border-radius:999px;background:var(--hm-surface);font:inherit;font-size:12px;color:var(--hm-ink);cursor:pointer}.chip hm-icon{--mdc-icon-size:14px}
.chip[aria-pressed=true]{background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));border-color:var(--hm-brand);color:var(--hm-brand)}
.nprev{pointer-events:none;display:grid;gap:6px}
.confirm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--hm-alert) 9%,var(--hm-surface));font-size:13px}.confirm span{flex:1;min-width:120px}
.cbtn{height:30px;min-height:30px;padding:0 12px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);font:inherit;font-size:12.5px;cursor:pointer}.cbtn.danger{background:var(--hm-alert);border-color:var(--hm-alert);color:#fff}
.v-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:6px;height:40px;min-height:40px;margin-top:10px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);font:inherit;font-size:13.5px;color:var(--hm-ink);cursor:pointer}.v-btn hm-icon{--mdc-icon-size:16px}
.v-step{margin-top:10px;padding:10px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface)}
.v-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:6px}
.v-tile{display:flex;flex-direction:column;align-items:center;gap:6px;min-height:72px;padding:8px 4px;border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);font:inherit;font-size:11.5px;text-align:center;color:var(--hm-ink);cursor:pointer}.v-tile hm-icon{--mdc-icon-size:20px;color:var(--hm-brand)}.v-tile:hover{border-color:var(--hm-brand)}
.lnk{display:inline-flex;align-items:center;gap:6px;margin-top:12px;border:0;background:transparent;color:var(--hm-brand);font:inherit;font-size:13px;cursor:pointer;padding:4px 0;min-height:0}.lnk hm-icon{--mdc-icon-size:15px}
@media(max-width:650px){.v-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.v-field{grid-template-columns:20px 74px minmax(0,1fr)}}
`;
if (!customElements.get('homemanager-now-panel-editor'))
  customElements.define('homemanager-now-panel-editor', NowPanelEditor);
