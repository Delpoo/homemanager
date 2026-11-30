/** 0.15 (mockup v18): ⓘ «What each part is». The tapped symbol, big, with a numbered pin on each
 * part (the ring, the number, the light, the text, the alerts, its pieces on the plan); the list
 * says what each one is and what it shows now. Opened from the plan; it only reads. */
import { t } from '../i18n/index.js';
import { escapeHTML as e } from './types.js';
import { lineIcon } from '../ui/line-icons.js';
import { renderSymbol } from './markers.js';
import { formattedValue, symbolSpec } from '../model/symbol-spec.js';
import { autoIndicators } from '../model/symbol-look.js';
import { readingInfo, type Indicator } from '../model/indicator.js';
import type { HomeManagerCard } from './home-manager-card.js';

interface Part {
  id: string;
  name: string;
  icon: string;
  what: string;
  now?: string;
  /** Where it is on the symbol (px from its centre, at the map's size) and where its pin goes (degrees). */
  at: [number, number];
  dir: number;
  color: string;
}
const SIZE = 3;

function readingText(card: HomeManagerCard, indicator: Indicator | undefined): string {
  if (!indicator) return '';
  const info = readingInfo(card._hass, indicator.entity, indicator.attribute);
  const name = String(card._hass?.states[indicator.entity]?.attributes?.friendly_name ?? indicator.entity);
  const value =
    info.value === null
      ? t('Sin dato')
      : indicator.attribute
        ? `${typeof info.value === 'number' ? Math.round(info.value * 10) / 10 : info.value}${info.unit ? ` ${info.unit}` : ''}`
        : formattedValue(card._hass?.states[indicator.entity], card._hass);
  return `${name}${indicator.attribute ? ` › ${indicator.attribute.replace(/_/g, ' ')}` : ''} · ${value}`;
}

export function openPartsMap(card: HomeManagerCard): void {
  const device = card.draft?.catalog.devices.find(d => d.id === card.selected);
  if (!device) {
    card.status(t('Tocá un símbolo y después ⓘ para ver qué es cada parte.'));
    return;
  }
  const spec = symbolSpec(
    device,
    card._hass,
    Date.now(),
    card.runtime.states[device.id],
    card.feed.alertContext,
    card.feed.ruleResults,
    card.draft?.baseRules,
  );
  const look = spec.look;
  const list = (
    device.display.indicators?.length ? device.display.indicators : autoIndicators(device, card._hass)
  ).filter(item => !item.hidden);
  const of = (types: string[], place?: string[]) =>
    list.find(item => types.includes(item.type) && (!place || place.includes(item.position ?? 's')));
  const r = 20 * SIZE;
  const parts: Part[] = [];
  parts.push({
    id: 'body',
    name: t('El símbolo'),
    icon: 'tap',
    what: t('Tocalo para ver su pantalla; mantenelo apretado para su control completo.'),
    now: device.bindings.entityId ? formattedValue(card._hass?.states[device.bindings.entityId], card._hass) : '',
    at: look.inner ? [-10 * SIZE, 0] : [0, 0],
    dir: 200,
    color: '#5F6E66',
  });
  if (look.ring)
    parts.push({
      id: 'ring',
      name: t('Anillo'),
      icon: 'ring',
      what: t('Se llena según lo que marca la lectura.'),
      now: readingText(card, of(['ring'])),
      at: [r * 0.7, -r * 0.7],
      dir: 315,
      color: '#3F8FBF',
    });
  if (look.fill !== null)
    parts.push({
      id: 'fill',
      name: t('Relleno'),
      icon: 'fill',
      what: t('Cuánto está cerrada o llena.'),
      now: readingText(card, of(['fill'])),
      at: [0, -8 * SIZE],
      dir: 270,
      color: '#7C8F9E',
    });
  if (look.inner)
    parts.push({
      id: 'inner',
      name: t('Número dentro'),
      icon: 'number',
      what: t('La lectura más importante, dentro del círculo.'),
      now: readingText(card, of(['text', 'number'], ['c'])),
      at: [6 * SIZE, 0],
      dir: 20,
      color: '#B8650F',
    });
  if (look.led)
    parts.push({
      id: 'led',
      name: t('Luz'),
      icon: 'led',
      what: t('Su color dice el estado: prendido, abierto, con agua…'),
      now: readingText(card, of(['led'])),
      at: [17 * SIZE, -17 * SIZE],
      dir: 300,
      color: look.led.color,
    });
  if (look.tag)
    parts.push({
      id: 'tag',
      name: look.tag.side ? t('Texto al costado') : t('Texto debajo'),
      icon: 'text',
      what: t('Una lectura escrita, corta.'),
      now: readingText(card, of(['text', 'number'], look.tag.side ? ['e', 'tr', 'br'] : ['s', 'b'])) || look.tag.text,
      at: look.tag.side ? [r + 18, 0] : [0, r + 10],
      dir: look.tag.side ? 0 : 90,
      color: '#1F2A24',
    });
  if (look.badge)
    parts.push({
      id: 'bubble',
      name: t('Globo con número'),
      icon: 'badge',
      what: t('Un número chico en una esquina.'),
      now: readingText(card, of(['badge'])),
      at: [18 * SIZE, -18 * SIZE],
      dir: 330,
      color: look.badge.color,
    });
  if (spec.badge)
    parts.push({
      id: 'alerts',
      name: t('Alertas'),
      icon: 'warn',
      what: t('Cuántas alertas tiene ahora; tocalo para verlas.'),
      now: String(spec.badge.count),
      at: [-17 * SIZE, -17 * SIZE],
      dir: 225,
      color: '#D98B1F',
    });
  if (look.dock)
    parts.push({
      id: 'dock',
      name: t('Base'),
      icon: 'home',
      what: t('La base del robot, dentro de su símbolo.'),
      at: [-16 * SIZE, 10 * SIZE],
      dir: 150,
      color: '#3F8F5F',
    });
  if (look.offline)
    parts.push({
      id: 'offline',
      name: t('Sin conexión'),
      icon: 'wifi',
      what: t('Home Assistant no llega al aparato: el anillo punteado lo avisa.'),
      at: [-r * 0.7, r * 0.7],
      dir: 135,
      color: '#9AA59F',
    });
  const pieces = device.display.attached?.length ?? 0;
  if (pieces)
    parts.push({
      id: 'pieces',
      name: t('Botones al lado'),
      icon: 'remote',
      what: t('Aparecen al tocar el símbolo o al acercar su espacio.'),
      now: pieces === 1 ? t('1 botón') : t('{count} botones', { count: pieces }),
      at: [r + 30, -r * 0.3],
      dir: 345,
      color: '#4F7A5A',
    });

  const W = 440,
    H = 400,
    cx = W / 2,
    cy = H / 2 - 6,
    R0 = r + 90;
  const pin = (p: Part) => [cx + Math.cos((p.dir * Math.PI) / 180) * R0, cy + Math.sin((p.dir * Math.PI) / 180) * R0];
  const lines = parts
    .map((p, i) => {
      const [x, y] = pin(p);
      return `<line data-part="${i}" x1="${cx + p.at[0]}" y1="${cy + p.at[1]}" x2="${x}" y2="${y}"></line><circle data-part="${i}" cx="${cx + p.at[0]}" cy="${cy + p.at[1]}" r="3"></circle>`;
    })
    .join('');
  const pins = parts
    .map((p, i) => {
      const [x, y] = pin(p);
      return `<button type="button" class="pinn" data-part="${i}" style="left:${x}px;top:${y}px;--pc:${/^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#5F6E66'}" title="${e(p.name)}" aria-label="${e(p.name)}">${i + 1}</button>`;
    })
    .join('');
  const rows = parts
    .map(
      (p, i) =>
        `<div class="pl" data-part="${i}"><button type="button" class="pl-h" data-part="${i}" aria-expanded="false"><span class="pinn sm" style="--pc:${/^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#5F6E66'}">${i + 1}</span>${lineIcon(p.icon, 16)}<span class="col"><b>${e(p.name)}</b>${p.now ? `<span class="sub">${e(p.now)}</span>` : ''}</span>${lineIcon('chevDown', 15)}</button><div class="pl-b" hidden><span class="pl-k">${e(t('Qué es'))}</span><span>${e(p.what)}</span></div></div>`,
    )
    .join('');
  const dialog = document.createElement('dialog');
  dialog.className = 'smap';
  dialog.setAttribute('aria-label', t('Partes del símbolo'));
  dialog.innerHTML = `<div class="smap-h"><span class="tile">${lineIcon('mapIc', 18)}</span><div class="col"><b>${e(t('Partes del símbolo'))}</b><span class="sub">${e(device.display.label)} · ${parts.length} ${e(t('partes'))} · ${e(t('tocá un número'))}</span></div><button type="button" class="ib" data-close aria-label="${e(t('Cerrar'))}" title="${e(t('Cerrar'))}">${lineIcon('close', 18, 2)}</button></div><div class="smap-b"><div class="smap-stage" style="width:${W}px;height:${H}px"><svg class="smap-lines" width="${W}" height="${H}" aria-hidden="true">${lines}</svg><div class="marker smap-sym" style="left:${cx}px;top:${cy}px;--hm-symbol-scale:${SIZE}"${look.off ? ' data-off' : ''}${look.glow ? ' data-glow' : ''}><span class="primary">${renderSymbol({ ...spec, link: null })}</span></div>${pins}</div><div class="smap-list">${rows}</div></div>`;
  const choose = (index: number | null) => {
    for (const node of dialog.querySelectorAll<HTMLElement>('[data-part]'))
      node.classList.toggle('on', index !== null && node.dataset.part === String(index));
    for (const row of dialog.querySelectorAll<HTMLElement>('.pl')) {
      const open = index !== null && row.dataset.part === String(index);
      row.querySelector('.pl-b')!.toggleAttribute('hidden', !open);
      row.querySelector('.pl-h')!.setAttribute('aria-expanded', String(open));
    }
  };
  dialog.addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (target === dialog || target.closest('[data-close]')) {
      dialog.close();
      return;
    }
    const part = target.closest<HTMLElement>('button[data-part]');
    if (part) {
      const index = Number(part.dataset.part);
      choose(part.classList.contains('on') && part.classList.contains('pl-h') ? null : index);
    }
  });
  dialog.addEventListener('close', () => dialog.remove());
  card.root.querySelector('.shell')?.append(dialog);
  dialog.showModal();
  choose(0);
}

export const partsMapStyles = `
.mapbtn{position:absolute;left:16px;top:18px;z-index:4;width:40px;height:40px;min-height:40px;padding:0;border:0;border-radius:12px;background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 6px rgba(0,0,0,.16);display:grid;place-items:center}
.mapbtn:hover:not(:disabled){color:var(--hm-brand)}.mapbtn:disabled{opacity:.45}
.is-editing .mapbtn,.shell[data-overview] .mapbtn{display:none}
dialog.smap{width:min(900px,calc(100vw - 24px));max-width:none;padding:0;border:0;border-radius:18px;overflow:hidden}
dialog.smap::backdrop{background:rgba(20,28,24,.45);backdrop-filter:blur(3px)}
.smap-h{display:grid;grid-template-columns:34px minmax(0,1fr) 34px;gap:12px;align-items:center;padding:14px 16px;border-bottom:1px solid var(--hm-line)}
.smap-h .tile{width:34px;height:34px;border-radius:9px;background:color-mix(in srgb,var(--hm-brand) 14%,var(--hm-surface));display:grid;place-items:center;color:var(--hm-brand)}
.smap-h .col{display:flex;flex-direction:column;min-width:0}.smap-h b{font-weight:500;font-size:16px}.smap-h .sub{font-size:12px;color:var(--hm-muted)}
.smap-b{display:grid;grid-template-columns:auto minmax(0,1fr);max-height:calc(100vh - 120px);overflow:auto}
.smap-stage{position:relative;flex:none;background:radial-gradient(circle,#DCE2D8 1px,transparent 1.5px) 0 0/16px 16px,#FBFAF6;border-right:1px solid var(--hm-line)}
.smap-lines{position:absolute;inset:0;pointer-events:none}
.smap-lines line{stroke:#9AA59F;stroke-width:1.2;stroke-dasharray:3 3}.smap-lines line.on{stroke:var(--hm-ink);stroke-width:1.6;stroke-dasharray:none}
.smap-lines circle{fill:#5F6E66}.smap-lines circle.on{fill:var(--hm-ink)}
.smap .smap-sym{position:absolute;pointer-events:none}
.pinn{position:absolute;transform:translate(-50%,-50%);width:26px;height:26px;min-height:26px;padding:0;border-radius:50%;border:2px solid #fff;background:var(--pc,#5F6E66);color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.pinn.on{transform:translate(-50%,-50%) scale(1.2);box-shadow:0 0 0 4px color-mix(in srgb,var(--pc) 30%,transparent),0 2px 6px rgba(0,0,0,.25)}
.pinn.sm{position:static;transform:none;width:22px;height:22px;min-height:22px;font-size:11px;flex:none}
.smap-list{display:flex;flex-direction:column;gap:4px;padding:12px;overflow:auto;max-height:400px}
.pl{border:1px solid var(--hm-line);border-radius:10px}.pl.on{border-color:color-mix(in srgb,var(--hm-brand) 40%,var(--hm-line))}
.pl-h{width:100%;display:grid;grid-template-columns:22px 18px minmax(0,1fr) 16px;gap:10px;align-items:center;min-height:44px;padding:4px 10px;border:0;background:transparent;color:var(--hm-ink);text-align:left;font:inherit}
.pl-h .col{display:flex;flex-direction:column;min-width:0}.pl-h b{font-weight:500}.pl-h .sub{font-size:12px;color:var(--hm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-b{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 10px;padding:2px 12px 10px 42px;font-size:12.5px}.pl-k{color:var(--hm-muted)}
@media(max-width:650px){.smap-b{grid-template-columns:minmax(0,1fr)}.smap-stage{width:100%!important;height:300px!important;border-right:0;border-bottom:1px solid var(--hm-line);overflow:hidden}.smap-stage>*{scale:.75;transform-origin:50% 50%}}
`;
