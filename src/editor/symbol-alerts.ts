import { t, tc } from '../i18n/index.js';
import { escapeHTML as esc, type Configuration, type Device, type Hass } from '../card/types.js';
import { readingName } from '../model/names.js';
import { rulesForSymbol, type VisualRule } from '../model/visual-rules.js';
import { appliesTo } from '../model/base-rules.js';
import { phonesOf } from '../model/alert-phone.js';

/** The whole-home alerts a symbol can leave: same names and icons as Settings › Alerts. */
const BASE: readonly ['unavailable' | 'battery' | 'safety', string, string][] = [
  ['unavailable', 'mdi:wifi-off', 'Un aparato deja de responder'],
  ['battery', 'mdi:battery-low', 'Batería baja'],
  ['safety', 'mdi:water-alert-outline', 'Fuga, humo o gas'],
];

/** F3 (mockup v18): everything about a symbol's alerts in its sheet. On top, how an active alert
 * looks on the symbol; below, its alerts, each opened and edited right there. They never send
 * commands. All the home's alerts are also in Settings › Alerts. */
export interface AlertLook {
  anim?: 'halo' | 'shake' | 'blink' | 'none';
  border?: boolean;
  mark?: 'none' | 'number' | 'icon';
  place?: 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se';
  colors?: { info?: string; warn?: string; crit?: string };
}
export const ALERT_DEFAULTS = { info: '#3F7FBF', warn: '#D98B1F', crit: '#C0392B' } as const;
const LEVELS: [VisualRule['level'], 'info' | 'warn' | 'crit', string][] = [
  ['indicator', 'info', 'Info'],
  ['warning', 'warn', 'Aviso'],
  ['alert', 'crit', 'Crítico'],
];
const glyph = (icon: string) => `<hm-icon icon="${icon}" aria-hidden="true"></hm-icon>`;
function seg(name: string, value: string, options: [string, string, string?][]): string {
  return `<div class="seg" role="radiogroup" aria-label="${esc(name)}">${options
    .map(
      ([id, label, icon]) =>
        `<button type="button" class="ib${icon ? '' : ' txt'}" role="radio" aria-checked="${id === value}" data-sa-look="${esc(name)}" data-value="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${icon ? glyph(icon) : esc(label)}</button>`,
    )
    .join('')}</div>`;
}
/** Eight places around the symbol, as a small grid; the middle is the symbol. */
function places(value: string): string {
  const cells = ['nw', 'n', 'ne', 'w', '', 'e', 'sw', 's', 'se'];
  return `<div class="pos9" role="radiogroup" aria-label="${esc(t('Lugar de la marca'))}">${cells
    .map(cell =>
      cell
        ? `<button type="button" class="p9" role="radio" aria-checked="${cell === value}" data-sa-look="place" data-value="${cell}" aria-label="${esc(t(PLACE_NAMES[cell]))}" title="${esc(t(PLACE_NAMES[cell]))}"></button>`
        : '<span class="p9c"></span>',
    )
    .join('')}</div>`;
}
const PLACE_NAMES: Record<string, string> = {
  nw: 'Arriba a la izquierda',
  n: 'Arriba',
  ne: 'Arriba a la derecha',
  w: 'A la izquierda',
  e: 'A la derecha',
  sw: 'Abajo a la izquierda',
  s: 'Abajo',
  se: 'Abajo a la derecha',
};
const row = (icon: string, label: string, body: string, wide = false) =>
  `<div class="look-row${wide ? ' wide' : ''}"><hm-icon icon="${icon}" aria-hidden="true"></hm-icon><span class="rl">${esc(label)}</span>${body}</div>`;

/** The readings an alert of this symbol can watch: its entity and the readings linked to it. */
export function alertReadings(device: Device, hass?: Hass): { id: string; name: string; binary: boolean; unit: string }[] {
  const ids = [...new Set([device.bindings.entityId, ...(device.bindings.readings ?? [])].filter(Boolean) as string[])];
  return ids.map(id => ({
    id,
    name: readingName(id, hass),
    binary: id.startsWith('binary_sensor.'),
    unit: String(hass?.states[id]?.attributes?.unit_of_measurement ?? ''),
  }));
}

export function symbolAlertsBody(
  config: Configuration,
  device: Device | undefined,
  hass: Hass | undefined,
  open: ReadonlySet<string>,
  active: ReadonlySet<string>,
  simulating: boolean,
  asking: string,
): string {
  if (!device) return '';
  const look: AlertLook = (device.display as { alertLook?: AlertLook }).alertLook ?? {};
  const colors = { ...ALERT_DEFAULTS, ...(look.colors ?? {}) };
  const anim = look.anim ?? 'halo';
  const mark = look.mark ?? 'number';
  const lookHtml =
    `<div class="sec">${esc(t('Cómo se ve en el símbolo'))}</div>` +
    row(
      'mdi:circle-double',
      t('Animación'),
      seg('anim', anim, [
        ['halo', t('Halo que late'), 'mdi:circle-double'],
        ['shake', t('Se sacude'), 'mdi:vibrate'],
        ['blink', t('Parpadea'), 'mdi:eye-outline'],
        ['none', t('Sin animación'), 'mdi:cancel'],
      ]),
      true,
    ) +
    row(
      'mdi:circle-outline',
      t('Borde'),
      `<button type="button" class="tog" role="switch" aria-checked="${look.border !== false}" data-sa-look="border" data-value="${look.border === false ? 'on' : 'off'}" aria-label="${esc(t('Borde'))}"><i></i></button>`,
    ) +
    row(
      'mdi:numeric-1-circle-outline',
      tc('alerta', 'Marca'),
      seg('mark', mark, [
        ['none', t('Sin marca'), 'mdi:cancel'],
        ['number', t('Globo con la cantidad'), 'mdi:numeric-1-circle'],
        ['icon', t('Ícono de alerta'), 'mdi:alert-outline'],
      ]),
      true,
    ) +
    (mark !== 'none' ? row('mdi:cursor-move', t('Lugar de la marca'), `${places(look.place ?? 'ne')}<span class="sub">${esc(t(PLACE_NAMES[look.place ?? 'ne']))}</span>`) : '') +
    row(
      'mdi:palette-outline',
      t('Color por gravedad'),
      `<div class="sevpicks">${LEVELS.map(
        ([, key, label]) =>
          `<label class="sevpick" title="${esc(t(label))}"><span class="swpick" style="background:${colors[key]}"><input type="color" value="${colors[key]}" data-sa-color="${key}" aria-label="${esc(t(label))}"></span><small>${esc(t(label))}</small></label>`,
      ).join('')}</div>`,
      true,
    ) +
    row(
      'mdi:play-outline',
      t('Simular una alerta'),
      `<span class="sub">${esc(t('en el plano'))}</span><button type="button" class="tog" role="switch" aria-checked="${simulating}" data-sa-simulate aria-label="${esc(t('Simular'))}"><i></i></button>`,
    );
  const rules = rulesForSymbol(config.rules ?? [], device.id);
  const readings = alertReadings(device, hass);
  const items = rules
    .map(rule => {
      const reading = readings.find(item => item.id === rule.sources[0]?.reading);
      const binary = reading?.binary ?? rule.sources[0]?.reading?.startsWith('binary_sensor.') ?? false;
      const level = LEVELS.find(([id]) => id === rule.level) ?? LEVELS[1];
      const condition = binary
        ? `= ${t(rule.state === 'off' ? 'sin detectar' : 'detectado')}`
        : rule.above !== undefined
          ? `> ${rule.above}${reading?.unit ? ` ${reading.unit}` : ''}`
          : rule.below !== undefined
            ? `< ${rule.below}${reading?.unit ? ` ${reading.unit}` : ''}`
            : '';
      const summary = [
        `${reading?.name ?? readingName(rule.sources[0]?.reading ?? '', hass)} ${condition}`.trim(),
        rule.forMinutes ? `${rule.forMinutes} min` : '',
        rule.phone ? t('al teléfono') : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const isOpen = open.has(rule.id);
      const body = isOpen
        ? `<div class="item-b">${row('mdi:format-text', t('Nombre'), `<input class="tx" data-sa-field="name" value="${esc(rule.name)}" maxlength="80" aria-label="${esc(t('Nombre'))}">`, true)}${row(
            'mdi:database-outline',
            t('Cuando'),
            `<select class="tx" data-sa-field="reading" aria-label="${esc(t('Cuando'))}">${readings.map(item => `<option value="${esc(item.id)}"${item.id === rule.sources[0]?.reading ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select>`,
            true,
          )}${
            binary
              ? row(
                  'mdi:gauge',
                  t('Es'),
                  `<div class="seg" role="radiogroup">${(['on', 'off'] as const).map(state => `<button type="button" class="ib txt" role="radio" aria-checked="${(rule.state ?? 'on') === state}" data-sa-field="state" data-value="${state}">${esc(t(state === 'on' ? 'detectado' : 'sin detectar'))}</button>`).join('')}</div>`,
                  true,
                )
              : row(
                  'mdi:gauge',
                  t('Condición'),
                  `<div class="cond"><select class="tx op" data-sa-field="op" aria-label="${esc(t('Condición'))}"><option value="above"${rule.below === undefined ? ' selected' : ''}>&gt;</option><option value="below"${rule.below !== undefined && rule.above === undefined ? ' selected' : ''}>&lt;</option></select><input class="tx num" type="number" step="any" data-sa-field="value" value="${rule.above ?? rule.below ?? ''}" aria-label="${esc(t('Valor'))}"><span class="sub">${esc(reading?.unit ?? '')}</span></div>`,
                  true,
                )
          }${row('mdi:clock-outline', t('Durante'), `<div class="cond"><input class="tx num" type="number" min="0" max="1440" step="1" data-sa-field="minutes" value="${rule.forMinutes ?? 0}" aria-label="${esc(t('Minutos'))}"><span class="sub">min</span></div>`, true)}${row(
            'mdi:alert-circle-outline',
            t('Gravedad'),
            `<div class="seg sev3" role="radiogroup">${LEVELS.map(([id, key, label]) => `<button type="button" class="ib txt" role="radio" aria-checked="${rule.level === id}" data-sa-field="level" data-value="${id}"><i class="sevdot" style="background:${colors[key]}"></i>${esc(t(label))}</button>`).join('')}</div>`,
            true,
          )}${row(
            'mdi:send',
            t('Avisar al teléfono'),
            `<select class="tx" data-sa-field="phone" aria-label="${esc(t('Avisar al teléfono'))}"><option value="">${esc(t('No avisar al teléfono'))}</option>${phonesOf(hass?.services as never)
              .map(([name, label]) => `<option value="${esc(name)}"${rule.phone === name ? ' selected' : ''}>${esc(label)}</option>`)
              .join('')}</select>`,
            true,
          )}${
            asking === rule.id
              ? `<div class="confirm"><span>${esc(t('¿Quitar la alerta «{name}»? Se pierde cómo la configuraste.', { name: rule.name }))}</span><button type="button" class="cbtn" data-sa-cancel>${esc(t('Cancelar'))}</button><button type="button" class="cbtn danger" data-sa-remove>${esc(t('Quitar'))}</button></div>`
              : `<div class="mf"><button type="button" class="ib danger" data-sa-ask aria-label="${esc(t('Quitar alerta'))}" title="${esc(t('Quitar alerta'))}">${glyph('mdi:trash-can-outline')}</button></div>`
          }</div>`
        : '';
      return `<div class="item${isOpen ? ' open' : ''}${rule.enabled ? '' : ' off'}" data-sa-rule="${esc(rule.id)}"><div class="item-h"><button type="button" class="item-hb" data-sa-open aria-expanded="${isOpen}"><span class="sevdot" style="background:${colors[level[1]]}"></span><span class="col"><b>${esc(rule.name)}</b><span class="sub">${esc(summary)}</span></span>${active.has(rule.id) ? `<span class="chip-live">${esc(t('Activa'))}</span>` : ''}</button><button type="button" class="tog" role="switch" aria-checked="${rule.enabled}" data-sa-toggle aria-label="${esc(rule.name)}"><i></i></button></div>${body}</div>`;
    })
    .join('');
  const legacy = (device.display.alerts ?? [])
    .map(
      (rule, index) =>
        `<div class="item legacy"><div class="item-h"><button type="button" class="item-hb" data-command="rules-open" data-rule="legacy:${esc(device.id)}:${index}"><span class="sevdot" style="background:${rule.level === 'alert' ? colors.crit : colors.warn}"></span><span class="col"><b>${esc(readingName(rule.reading, hass))}</b><span class="sub">${esc(rule.above !== undefined ? `> ${rule.above}` : rule.below !== undefined ? `< ${rule.below}` : '')}</span></span></button></div></div>`,
    )
    .join('');
  const count = rules.length + (device.display.alerts?.length ?? 0);
  const off = new Set(device.display.disabledBaseRules ?? []);
  const base = BASE.filter(([kind]) => appliesTo(kind, device, hass));
  const baseHtml = base.length
    ? `<div class="sec">${esc(t('Para toda la casa'))}</div>` +
      base
        .map(([kind, icon, name]) =>
          row(
            icon,
            t(name),
            `<button type="button" class="tog" role="switch" aria-checked="${!off.has(kind)}" data-sa-base="${kind}" aria-label="${esc(t(name))}" title="${esc(t(name))}"><i></i></button>`,
          ),
        )
        .join('')
    : '';
  return `${lookHtml}<div class="sec">${esc(t('Alertas de este símbolo · {count}', { count }))}<span class="grow"></span><button type="button" class="ib sm" data-sa-new aria-label="${esc(t('Alerta nueva'))}" title="${esc(t('Alerta nueva'))}"${readings.length ? '' : ' disabled'}>${glyph('mdi:plus')}</button></div>${items}${legacy}${!count ? `<p class="nempty">${esc(readings.length ? t('Este símbolo todavía no tiene alertas.') : t('Vinculá un dispositivo para crear alertas.'))}</p>` : ''}${baseHtml}`;
}

/** One change from the alerts part of the sheet, as the next configuration; null when nothing changes. */
export function symbolAlertChange(
  config: Configuration,
  device: Device,
  hass: Hass | undefined,
  target: HTMLElement,
): Configuration | null {
  const next = structuredClone(config);
  next.rules ??= [];
  const baseKind = target.dataset.saBase as 'unavailable' | 'battery' | 'safety' | undefined;
  if (baseKind) {
    const own = next.catalog.devices.find(item => item.id === device.id);
    if (!own) return null;
    const off = new Set(own.display.disabledBaseRules ?? []);
    if (off.has(baseKind)) off.delete(baseKind);
    else off.add(baseKind);
    if (off.size) own.display.disabledBaseRules = [...off];
    else delete own.display.disabledBaseRules;
    return next;
  }
  if (target.hasAttribute('data-sa-new')) {
    const reading = alertReadings(device, hass)[0];
    if (!reading) return null;
    let index = 1;
    while (next.rules.some(rule => rule.id === `rule-${index}`)) index++;
    const value = Number(hass?.states[reading.id]?.state);
    next.rules.push({
      id: `rule-${index}`,
      name: t('Alerta nueva'),
      enabled: true,
      sources: [{ reading: reading.id }],
      symbols: [device.id],
      level: 'warning',
      ...(reading.binary ? { state: 'on' as const } : { above: Number.isFinite(value) ? Math.round(value) : 0 }),
    });
    return next;
  }
  const id = target.closest<HTMLElement>('[data-sa-rule]')?.dataset.saRule;
  const rule = next.rules.find(item => item.id === id);
  if (!rule) return null;
  if (target.hasAttribute('data-sa-toggle')) rule.enabled = !rule.enabled;
  else if (target.hasAttribute('data-sa-remove')) next.rules = next.rules.filter(item => item.id !== id);
  else {
    const field = target.dataset.saField;
    const value = target.dataset.value ?? (target as HTMLInputElement).value;
    switch (field) {
      case 'name':
        rule.name = value.trim().slice(0, 80) || rule.name;
        break;
      case 'reading': {
        rule.sources = [{ reading: value }];
        if (value.startsWith('binary_sensor.')) {
          delete rule.above;
          delete rule.below;
          rule.state = 'on';
        } else {
          delete rule.state;
          if (rule.above === undefined && rule.below === undefined) rule.above = 0;
        }
        break;
      }
      case 'state':
        rule.state = value === 'off' ? 'off' : 'on';
        break;
      case 'op': {
        const number = rule.above ?? rule.below ?? 0;
        delete rule.above;
        delete rule.below;
        if (value === 'below') rule.below = number;
        else rule.above = number;
        break;
      }
      case 'value': {
        const number = Number(value);
        if (!Number.isFinite(number)) return null;
        if (rule.below !== undefined && rule.above === undefined) rule.below = number;
        else rule.above = number;
        break;
      }
      case 'minutes': {
        const minutes = Math.max(0, Math.min(1440, Math.round(Number(value))));
        if (minutes) rule.forMinutes = minutes;
        else delete rule.forMinutes;
        break;
      }
      case 'level':
        rule.level = value === 'alert' || value === 'indicator' ? value : 'warning';
        break;
      case 'phone':
        if (/^[a-z0-9_]{1,80}$/.test(value)) rule.phone = value;
        else delete rule.phone;
        break;
      default:
        return null;
    }
  }
  return next;
}

/** A look choice, as the next look of the symbol. */
export function alertLookChange(look: AlertLook, target: HTMLElement): AlertLook {
  const next: AlertLook = structuredClone(look);
  const key = target.dataset.saLook;
  const value = target.dataset.value ?? '';
  if (key === 'anim') next.anim = value as AlertLook['anim'];
  if (key === 'border') next.border = value === 'on';
  if (key === 'mark') next.mark = value as AlertLook['mark'];
  if (key === 'place') next.place = value as AlertLook['place'];
  if (target.dataset.saColor) {
    next.colors = { ...(next.colors ?? {}), [target.dataset.saColor]: (target as HTMLInputElement).value.toUpperCase() };
  }
  return next;
}

export const symbolAlertStyles = `
.sa-host .look-row{display:flex;align-items:center;gap:10px;min-height:40px}.sa-host .look-row>hm-icon{flex:none}.sa-host .look-row .rl{flex:1;min-width:0;font-size:13.5px}.sa-host .look-row.wide .rl{flex:0 0 96px}.sa-host .look-row.wide>:last-child{flex:1;min-width:0}
.seg .ib.txt{width:auto;padding:0 10px;font-size:12px;white-space:nowrap}.seg.sev3{display:flex}.seg.sev3 .ib{flex:1;padding:0 6px}
.pos9{display:grid;grid-template-columns:repeat(3,22px);gap:3px;padding:4px;border-radius:10px;background:var(--hm-surface-2)}
.p9{position:relative;width:22px;height:22px;min-height:22px;padding:0;border:0;border-radius:6px;background:var(--hm-surface)}.p9::after{content:"";position:absolute;inset:0;margin:auto;width:6px;height:6px;border-radius:50%;background:color-mix(in srgb,var(--hm-ink) 28%,transparent)}
.p9[aria-checked=true]{background:var(--hm-brand)}.p9[aria-checked=true]::after{background:#fff}.p9c{width:22px;height:22px;border-radius:6px;background:repeating-linear-gradient(45deg,var(--hm-line) 0 2px,transparent 2px 5px)}
.look-row .sub{font-size:12px;color:var(--hm-muted)}
.sevpicks{display:flex;flex-wrap:wrap;gap:4px 10px}.sevpick{display:flex;align-items:center;gap:4px;cursor:pointer}.sevpick small{font-size:12px;color:var(--hm-ink)}
.swpick{position:relative;width:24px;height:24px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.16);overflow:hidden;display:block}.swpick input{position:absolute;inset:0;width:100%;height:100%;min-height:0;opacity:0;cursor:pointer;padding:0}
.item{border:1px solid var(--hm-line);border-radius:10px;background:var(--hm-surface);margin-top:6px}.item.off{opacity:.65}.item.open{border-color:color-mix(in srgb,var(--hm-brand) 30%,var(--hm-line))}
.item-h{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px;padding-right:8px}
.item-hb{display:grid;grid-template-columns:12px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:6px 10px;border:0;background:transparent;text-align:left;font:inherit;color:var(--hm-ink);cursor:pointer}
.item-hb .col{display:flex;flex-direction:column;min-width:0}.item-hb b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.item-hb .sub{font-size:12px;color:var(--hm-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sevdot{display:inline-block;width:10px;height:10px;border-radius:50%;flex:none}
.chip-live{font-size:11px;font-weight:600;padding:1px 8px;border-radius:999px;background:#FBEBD3;color:#8A520B}
.item-b{border-top:1px solid color-mix(in srgb,var(--hm-line) 60%,transparent);padding:6px 10px 8px;display:flex;flex-direction:column;gap:2px}
.tx{min-height:32px;height:32px;padding:0 8px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);font:inherit;font-size:13px;min-width:0}
.cond{display:flex;align-items:center;gap:6px}.cond .op{width:56px}.cond .num{width:84px}
.seg.sev3 .ib{gap:5px}.mf{display:flex;justify-content:flex-end}
.tog{width:38px;height:22px;min-height:22px;border:0;border-radius:11px;background:color-mix(in srgb,var(--hm-ink) 22%,transparent);position:relative;cursor:pointer;padding:0;flex:none;justify-self:end}
.tog i{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.tog[aria-checked=true]{background:var(--hm-brand)}.tog[aria-checked=true] i{left:19px}
.confirm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--hm-alert) 9%,var(--hm-surface));font-size:13px}.confirm span{flex:1;min-width:120px}
.cbtn{height:30px;min-height:30px;padding:0 12px;border:1px solid var(--hm-line);border-radius:8px;background:var(--hm-surface);font:inherit;font-size:12.5px;cursor:pointer}.cbtn.danger{background:var(--hm-alert);border-color:var(--hm-alert);color:#fff}
.nempty{font-size:13px;color:var(--hm-muted);margin:4px 2px}
`;
