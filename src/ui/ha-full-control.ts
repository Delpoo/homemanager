/** 0.15 (mockup v18): the full control of a Home Assistant device, drawn like a designed remote in
 * the chosen style (graphite «Normal» by default). The air conditioner gets its power key, inside
 * reading, dial, modes, fan and swing bars and programs; a light its lamp, brightness and tone; a
 * curtain its window; the TV and the robot their keys. Each key says which of the screen's controls
 * it uses; the screen sends it, with the same checks as always. */
import { getLanguage, t } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import { lineIcon } from './line-icons.js';
import { keyStyles, bodyVars } from './remote-keys.js';
import { formStyles } from './control-forms.js';
import type { Control } from '../model/control-capabilities.js';
import type { LookKind } from '../model/symbol-look.js';

type Entity = { state: string; attributes?: Record<string, unknown> } | undefined;
const num = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};
const fmt = (value: number, digits = 1) =>
  new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: digits }).format(value);
const find = <K extends Control['kind']>(controls: Control[], id: string, kind: K) =>
  controls.find(item => item.id === id && item.kind === kind) as Extract<Control, { kind: K }> | undefined;
const FN = {
  toggle: '#E5534B',
  action: '#5B8DEF',
  value: '#4F8FBF',
  rel: '#6F6BB8',
  options: '#9B6DFF',
  pad: '#2FB5A5',
  info: '#E89A2C',
};
/** One key of the control: `span` columns × `rows`, its colour and what it sends. */
const k = (inner: string, attrs: string, { span = 1, rows = 1, fa = FN.action, on = false, cls = '' } = {}) =>
  `<button type="button" class="k raised hk${on ? ' on' : ''}${cls ? ` ${cls}` : ''}" style="grid-column:span ${span};grid-row:span ${rows};--fa:${fa}" ${attrs}>${inner}</button>`;
const tile = (inner: string, { span = 2, rows = 1, fa = FN.info, cls = '' } = {}) =>
  `<div class="k raised hk htile${cls ? ` ${cls}` : ''}" style="grid-column:span ${span};grid-row:span ${rows};--fa:${fa}">${inner}</div>`;
const label = (icon: string, text: string, size = 20) =>
  `<span class="hk-in">${lineIcon(icon, size)}<span class="kt">${e(text)}</span></span>`;

const MODE_ICON: Record<string, string> = {
  cool: 'snow',
  heat: 'fire',
  dry: 'water',
  fan_only: 'fan',
  auto: 'autoMode',
  heat_cool: 'autoMode',
};
const MODE_NAME: Record<string, string> = {
  cool: 'Frío',
  heat: 'Calor',
  dry: 'Seco',
  fan_only: 'Ventilador',
  auto: 'Auto',
  heat_cool: 'Auto',
};

/** A row of choices inside one key (modes, a source). */
function segKey(
  choice: Extract<Control, { kind: 'select' }>,
  icons: Record<string, string>,
  fa: string,
  span = 4,
): string {
  const options = choice.options.filter(option => option.value !== 'off');
  return `<div class="k raised hk hseg" style="grid-column:span ${span};--fa:${fa}" role="group" aria-label="${e(t(choice.label))}">${options
    .map(
      option =>
        `<button type="button" data-control="${e(choice.id)}" data-value="${e(option.value)}" aria-pressed="${option.value === choice.value}" title="${e(t(MODE_NAME[option.value] ?? option.label))}">${icons[option.value] ? lineIcon(icons[option.value], 18) : `<span class="kt">${e(t(option.label))}</span>`}</button>`,
    )
    .join('')}</div>`;
}
/** Levels as bars (fan speed, swing): each bar is one option. */
function barsKey(icon: string, choice: Extract<Control, { kind: 'select' }>, fa: string): string {
  const options = choice.options;
  const at = options.findIndex(option => option.value === choice.value);
  return `<div class="k raised hk hbars" style="grid-column:span 2;--fa:${fa}" role="group" aria-label="${e(t(choice.label))}">${lineIcon(icon, 16)}<span class="hb">${options
    .map(
      (option, index) =>
        `<button type="button" data-control="${e(choice.id)}" data-value="${e(option.value)}" aria-pressed="${index === at}" title="${e(t(option.label))}" class="${at >= 0 && index <= at ? 'lit' : ''}"><i style="height:${30 + (70 * (index + 1)) / options.length}%"></i></button>`,
    )
    .join('')}</span><span class="hv">${e(at >= 0 ? t(options[at].label) : '—')}</span></div>`;
}
/** The thermostat's dial, with − and + under it. */
function dialKey(
  target: Extract<Control, { kind: 'stepper' }>,
  mode: string | null,
  inside: number | null,
  on: boolean,
): string {
  const value = target.value;
  const share = value === null ? 0 : (value - target.min) / (target.max - target.min || 1);
  const start = 225,
    sweep = 270;
  const point = (deg: number, r: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [50 + r * Math.cos(rad), 50 + r * Math.sin(rad)];
  };
  const arc = (from: number, to: number, r: number) => {
    const [x1, y1] = point(from, r),
      [x2, y2] = point(to, r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const end = start + sweep * share;
  const [kx, ky] = point(end, 38);
  const ticks = Array.from({ length: 27 }, (_, index) => {
    const deg = start + (sweep * index) / 26;
    const [x1, y1] = point(deg, 46),
      [x2, y2] = point(deg, index % 2 ? 44 : 43);
    return `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" class="${deg <= end ? 'lit' : ''}"></line>`;
  }).join('');
  return `<div class="k raised hk hdial" style="grid-column:span 4;grid-row:span 3;--fa:${FN.value}"><svg viewBox="0 0 100 100" aria-hidden="true">${ticks}<path class="trk" d="${arc(start, start + sweep, 38)}"></path>${on && value !== null ? `<path class="fil" d="${arc(start, Math.max(start + 0.5, end), 38)}"></path><circle class="knb" cx="${kx.toFixed(2)}" cy="${ky.toFixed(2)}" r="4.2"></circle>` : ''}</svg><span class="dmid"><small>${mode ? `${lineIcon(MODE_ICON[mode] ?? 'tune', 12)} ${e(t(MODE_NAME[mode] ?? mode))}` : ''}</small><b>${value === null ? '—' : fmt(value)}<sup>°</sup></b>${inside !== null ? `<small>${lineIcon('arrowUp', 10)} ${e(t('Adentro'))} ${e(fmt(inside))}°</small>` : ''}</span><button type="button" class="dbtn l" data-control="temperature" data-value="decrease" aria-label="${e(t('Bajar temperatura'))}">${lineIcon('minus', 16, 2.4)}</button><button type="button" class="dbtn r" data-control="temperature" data-value="increase" aria-label="${e(t('Subir temperatura'))}">${lineIcon('plus', 16, 2.4)}</button></div>`;
}

function acControl(controls: Control[], entity: Entity): string {
  const a = entity?.attributes ?? {};
  const power = find(controls, 'power', 'toggle');
  const hvac = find(controls, 'hvac', 'select');
  const target = find(controls, 'temperature', 'stepper');
  const fan = find(controls, 'fan_mode', 'select');
  const swing = find(controls, 'swing_mode', 'select');
  const preset = find(controls, 'preset_mode', 'select');
  const on = !!entity && entity.state !== 'off';
  const inside = num(a.current_temperature);
  const humidity = num(a.current_humidity);
  let html = '';
  if (power)
    html += k(
      lineIcon('power', 24, 2.2),
      `data-control="power" data-value="${on ? 'off' : 'on'}" aria-label="${e(on ? t('Apagar') : t('Encender'))}"`,
      { fa: '#5B8DEF', on, cls: 'hround' },
    );
  html += tile(
    `<span class="hinfo"><small>${e(t('Adentro'))}</small><b>${inside === null ? '—' : `${fmt(inside)}°`}</b>${humidity !== null ? `<small>${lineIcon('water', 10)} ${e(fmt(humidity, 0))} %</small>` : ''}</span>`,
    { span: power ? 2 : 3 },
  );
  if (swing) {
    const swinging = !!swing.value && swing.value !== 'off';
    const other = swing.options.find(option => option.value !== 'off')?.value ?? swing.options[0]?.value ?? '';
    html += k(
      lineIcon('sync', 22),
      `data-control="swing_mode" data-value="${e(swinging ? 'off' : other)}" aria-pressed="${swinging}" aria-label="${e(t('Oscilar'))}"`,
      { fa: FN.action, on: swinging, cls: 'hround houtline' },
    );
  } else html += '<span></span>';
  if (target) html += dialKey(target, hvac?.value ?? null, inside, on);
  if (hvac) html += segKey(hvac, MODE_ICON, '#5B8DEF');
  if (fan) html += barsKey('fan', fan, '#5B8DEF');
  if (swing) html += barsKey('swing', swing, '#5B8DEF');
  if (preset)
    html += preset.options
      .slice(0, 8)
      .map(option =>
        k(
          label(
            /eco/i.test(option.value)
              ? 'leaf'
              : /boost|power/i.test(option.value)
                ? 'flash'
                : /sleep|night/i.test(option.value)
                  ? 'moon'
                  : 'sparkle',
            t(option.label),
            18,
          ),
          `data-control="preset_mode" data-value="${e(option.value)}" aria-pressed="${option.value === preset.value}"`,
          { fa: FN.pad, on: option.value === preset.value },
        ),
      )
      .join('');
  return html;
}

function lightControl(controls: Control[], power?: string): string {
  const toggle = find(controls, 'power', 'toggle');
  const brightness = find(controls, 'brightness', 'range');
  const tone = find(controls, 'color-temp', 'range');
  const colors = find(controls, 'colors', 'buttons');
  const scenes = find(controls, 'scenes', 'buttons');
  const on = toggle?.value === true;
  let html = '';
  // Row 1: the switch, and what it uses now.
  if (toggle)
    html += k(
      `${lineIcon('power', 20, 2.2)}<span class="hsw${on ? ' on' : ''}"><i></i></span>`,
      `data-control="power" data-value="${on ? 'off' : 'on'}" role="switch" aria-checked="${on}" aria-label="${e(on ? t('Apagar') : t('Encender'))}"`,
      { span: 2, fa: '#F2A93B', cls: 'hswitch' },
    );
  if (power)
    html += tile(`<span class="hinfo"><small>${e(t('Consumo'))}</small><b>${e(power)}</b></span>`, { span: 2 });
  // The brightness as a wide bar that fills.
  if (brightness) {
    const value = brightness.value ?? (on ? 100 : 0);
    html += `<label class="k raised hk hfill" style="grid-column:span 4;grid-row:span 2;--fa:#F2A93B;--p:${on ? value : 0}%"><span class="hfl"></span><span class="hfv">${lineIcon('sun', 18)} ${e(`${fmt(on ? value : 0, 0)}%`)}</span><input type="range" data-control="brightness" min="${brightness.min}" max="${brightness.max}" step="${brightness.step}" value="${value}" aria-label="${e(t('Brillo'))}"></label>`;
  } else if (toggle)
    html += k(
      `${lineIcon('bulb', 34, 1.6)}<b class="big">${e(on ? t('Prendida') : t('Apagada'))}</b>`,
      `data-control="power" data-value="${on ? 'off' : 'on'}"`,
      { span: 4, rows: 2, fa: '#F2A93B', on, cls: 'hlamp' },
    );
  // The tone, warm to cool.
  if (tone)
    html += `<label class="k hk htone" style="grid-column:span 4"><span class="htv">${e(`${Math.round(tone.value ?? tone.min)}K`)}</span><input type="range" data-control="color-temp" min="${tone.min}" max="${tone.max}" step="${tone.step}" value="${tone.value ?? tone.min}" aria-label="${e(t('Tono'))}"></label>`;
  if (colors)
    html += `<div class="k raised hk hcolors" style="grid-column:span 4" role="group" aria-label="${e(t('Colores'))}">${colors.buttons
      .map(button => {
        const rgb = (button.command.data as { rgb_color: number[] }).rgb_color;
        return `<button type="button" data-control="colors" data-value="${e(button.id)}" title="${e(button.label)}" aria-label="${e(button.label)}" style="--c:rgb(${rgb.join(',')})"><i></i></button>`;
      })
      .join('')}</div>`;
  if (scenes)
    html += `<div class="k raised hk hseg hscenes" style="grid-column:span 4;--fa:#F2A93B" role="group" aria-label="${e(t('Escenas'))}">${scenes.buttons
      .map(
        button =>
          `<button type="button" data-control="scenes" data-value="${e(button.id)}"><span class="kt">${e(t(button.label))}</span></button>`,
      )
      .join('')}</div>`;
  return html;
}

function coverControl(controls: Control[], entity: Entity): string {
  const movement = find(controls, 'movement', 'buttons');
  const position = find(controls, 'position', 'range');
  const open = position?.value ?? (entity?.state === 'open' ? 100 : entity?.state === 'closed' ? 0 : 50);
  let html = movement
    ? movement.buttons
        .map(button =>
          k(
            lineIcon(button.id === 'open' ? 'chevUp' : button.id === 'close' ? 'chevDown' : 'stop', 22),
            `data-control="movement" data-value="${e(button.id)}" aria-label="${e(t(button.label))}"`,
            // Three keys fill the row: stop takes the middle two places.
            { fa: FN.rel, span: movement.buttons.length === 3 && button.id === 'stop' ? 2 : 1 },
          ),
        )
        .join('')
    : '';
  html += `<div class="k raised hk hwin" style="grid-column:span 4;grid-row:span 2"><span class="sky"></span><span class="pl" style="width:${((100 - open) / 2).toFixed(1)}%"></span><span class="pr" style="width:${((100 - open) / 2).toFixed(1)}%"></span><b>${e(fmt(open, 0))} %</b></div>`;
  if (position)
    html += `<label class="k raised hk hslider" style="grid-column:span 4;--fa:${FN.value}"><span class="hsl">${lineIcon('curtain', 16)}<span class="kt">${e(t('Posición'))}</span><span class="hsv">${e(fmt(open, 0))} %</span></span><input type="range" data-control="position" min="0" max="100" step="1" value="${open}" aria-label="${e(t('Posición'))}"></label>`;
  return html;
}

function tvControl(controls: Control[], entity: Entity): string {
  const power = find(controls, 'power', 'toggle');
  const source = find(controls, 'source', 'select');
  const media = find(controls, 'media', 'buttons');
  const volume = find(controls, 'volume', 'range');
  const on = !!entity && !['off', 'standby'].includes(entity.state);
  const button = (id: string) => media?.buttons.find(item => item.id === id);
  const mediaKey = (id: string, icon: string, span = 1, fa = FN.pad) => {
    const found = button(id);
    return found
      ? k(lineIcon(icon, 20), `data-control="media" data-value="${e(id)}" aria-label="${e(t(found.label))}" title="${e(t(found.label))}"`, { span, fa })
      : '';
  };
  // Row 1: power and what it shows now.
  let html = power
    ? k(
        lineIcon('power', 24, 2.2),
        `data-control="power" data-value="${on ? 'off' : 'on'}" aria-label="${e(on ? t('Apagar') : t('Encender'))}"`,
        { fa: FN.toggle, on, cls: 'hround' },
      )
    : '';
  const level = volume?.value;
  html += tile(
    `<span class="hinfo"><small>${e(t('Entrada'))}</small><b class="sm">${e(typeof entity?.attributes?.source === 'string' ? entity.attributes.source : '—')}</b></span>${
      level !== null && level !== undefined ? `<span class="hvol">${lineIcon('volume', 14)} ${e(fmt(level, 0))}</span>` : ''
    }`,
    { span: power ? 3 : 4 },
  );
  // The inputs, four to a row.
  if (source)
    html += source.options
      .slice(0, 8)
      .map(option =>
        k(
          label(/app|netflix|youtube|prime|disney|spotify/i.test(option.value) ? 'apps' : 'input', option.label, 16),
          `data-control="source" data-value="${e(option.value)}" aria-pressed="${option.value === source.value}"`,
          { fa: FN.options, on: option.value === source.value },
        ),
      )
      .join('');
  // Volume as a rocker key, with mute beside it.
  if (button('volume-down') && button('volume-up'))
    html += `<div class="k raised hk hrock" style="grid-column:span ${button('mute') ? 3 : 4};--fa:${FN.rel}"><button type="button" data-control="media" data-value="volume-down" aria-label="${e(t('Bajar volumen'))}">${lineIcon('minus', 20)}</button><span class="hrv">${lineIcon('volume', 16)} ${level !== null && level !== undefined ? e(fmt(level, 0)) : ''}</span><button type="button" data-control="media" data-value="volume-up" aria-label="${e(t('Subir volumen'))}">${lineIcon('plus', 20)}</button></div>`;
  html += mediaKey('mute', 'volumeOff', 1, FN.rel);
  // Previous · play / pause · next.
  if (button('previous') || button('play-pause') || button('next'))
    html += mediaKey('previous', 'prev') + mediaKey('play-pause', 'play', button('previous') && button('next') ? 2 : 1) + mediaKey('next', 'next');
  return html;
}

function robotControl(controls: Control[], entity: Entity): string {
  const keys = find(controls, 'robot', 'buttons');
  const suction = find(controls, 'suction', 'select');
  const battery = num(entity?.attributes?.battery_level);
  const has = (id: string) => keys?.buttons.some(button => button.id === id);
  const cleaning = entity?.state === 'cleaning';
  const main = cleaning ? (has('pause') ? 'pause' : '') : has('start') ? 'start' : '';
  const robotKey = (id: string, inner: string, options: Parameters<typeof k>[2] = {}) =>
    k(inner, `data-control="robot" data-value="${id}" aria-label="${e(t(keys?.buttons.find(button => button.id === id)?.label ?? id))}"`, options);
  // Row 1: one big key that cleans or pauses, the battery and back to the dock.
  let html = main
    ? robotKey(main, lineIcon(main === 'pause' ? 'pause' : 'play', 24, 2.2), { fa: '#45A86E', on: cleaning, cls: 'hround' })
    : '';
  html += tile(
    `<span class="hinfo"><small>${e(t('Batería'))}</small><b>${battery === null ? '—' : `${fmt(battery, 0)} %`}</b></span>`,
    { span: main ? 2 : 3 },
  );
  if (has('dock')) html += robotKey('dock', label('home', t('A la base'), 18), { fa: FN.action });
  if (suction) html += segKey(suction, {}, FN.options);
  if (has('locate')) html += robotKey('locate', label('target', t('Encontrar'), 18), { span: has('start') && cleaning ? 2 : 4, fa: FN.action });
  if (has('start') && cleaning) html += robotKey('start', label('play', t('Limpiar'), 18), { span: 2, fa: FN.toggle });
  return html;
}

function fanControl(controls: Control[]): string {
  const power = find(controls, 'power', 'toggle');
  const speed = controls.find(item => item.id === 'speed' && item.kind === 'steps') as
    | Extract<Control, { kind: 'steps' }>
    | undefined;
  const oscillate = find(controls, 'oscillate', 'toggle');
  let html = power
    ? k(
        lineIcon('power', 24, 2.2),
        `data-control="power" data-value="${power.value ? 'off' : 'on'}" aria-label="${e(power.value ? t('Apagar') : t('Encender'))}"`,
        { fa: FN.toggle, on: power.value === true, cls: 'hround' },
      )
    : '';
  if (speed)
    html += `<div class="k raised hk hbars" style="grid-column:span ${power ? 3 : 4};--fa:#2FB5A5" role="group" aria-label="${e(t('Velocidad'))}">${lineIcon('fan', 16)}<span class="hb">${Array.from(
      { length: speed.count },
      (_, index) => index + 1,
    )
      .map(
        level =>
          `<button type="button" data-control="speed" data-value="${level}" aria-pressed="${speed.value === level}" class="${speed.value !== null && level <= speed.value ? 'lit' : ''}" title="${level}"><i style="height:${30 + (70 * level) / speed.count}%"></i></button>`,
      )
      .join('')}</span><span class="hv">${speed.value ?? '—'}</span></div>`;
  if (oscillate)
    html += k(
      label('swing', t('Oscilar'), 18),
      `data-control="oscillate" data-value="${oscillate.value ? 'off' : 'on'}"`,
      { span: 2, fa: FN.action, on: oscillate.value === true },
    );
  return html;
}

/** The full control of a Home Assistant device, or '' when its kind has none. */
export function haFullControl(kind: LookKind, controls: Control[], entity: Entity, extra?: { power?: string }): string {
  const body =
    kind === 'ac'
      ? acControl(controls, entity)
      : kind === 'light'
        ? lightControl(controls, extra?.power)
        : kind === 'cover'
          ? coverControl(controls, entity)
          : kind === 'tv'
            ? tvControl(controls, entity)
            : kind === 'robot'
              ? robotControl(controls, entity)
              : kind === 'fan' || kind === 'purifier'
                ? fanControl(controls)
                : '';
  if (!body) return '';
  const look = bodyVars(undefined);
  return `<div class="body hbody theme-hm${look.cls ? ` ${look.cls}` : ''}"><div class="hgrid">${body}</div></div>`;
}
export function hasHaFullControl(kind: LookKind, controls: Control[]): boolean {
  return (
    ['ac', 'light', 'cover', 'tv', 'robot', 'fan', 'purifier'].includes(kind) &&
    controls.some(item => item.kind !== 'reading')
  );
}

/** The remote's own keys and forms, plus the layout of this control. */
export const haFullControlStyles =
  keyStyles +
  formStyles +
  `
.hbody{max-width:300px;margin:4px auto;padding:14px}
.hgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-auto-rows:62px;gap:8px}
.hk{border:0;font:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:4px;min-height:0}
.hk:disabled{opacity:.45;cursor:default}
.hk.hround{border-radius:50%!important;aspect-ratio:1;justify-self:center;width:62px}
.hk.houtline{background:transparent!important;box-shadow:inset 0 0 0 2px var(--fa)!important;color:var(--fa)}
.hk.houtline.on{background:var(--fa)!important;color:#fff}
.hk-in{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
.hk .kt{font-size:11.5px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hk.htile{cursor:default;justify-content:flex-start;padding:6px 10px}
.hinfo{display:flex;flex-direction:column;gap:1px;min-width:0}
.hinfo small{font-size:10px;color:var(--rsub);display:inline-flex;align-items:center;gap:3px}
.hinfo b{font-size:18px;font-weight:600;font-variant-numeric:tabular-nums}.hinfo b.sm{font-size:13px}
.hk.hdial{position:relative;cursor:default;padding:0;background:transparent!important;box-shadow:none!important}
.hk.hdial svg{position:absolute;inset:0;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important}
.hk.hdial .dmid svg{position:static;width:12px!important;height:12px!important}
.hk.hdial line{stroke:var(--rsub);stroke-width:.6;opacity:.6}.hk.hdial line.lit{stroke:var(--fa);opacity:1}
.hk.hdial .trk{fill:none;stroke:color-mix(in srgb,var(--kfg) 14%,transparent);stroke-width:4;stroke-linecap:round}
.hk.hdial .fil{fill:none;stroke:var(--fa);stroke-width:4;stroke-linecap:round;filter:drop-shadow(0 0 2px color-mix(in srgb,var(--fa) 55%,transparent))}
.hk.hdial .knb{fill:#fff;stroke:var(--fa);stroke-width:1.5}
.dmid{position:relative;display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none}
.dmid small{display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--rsub)}
.dmid b{font-size:46px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums}.dmid sup{font-size:20px}
.hk.hdial .dbtn{position:absolute;bottom:8px;width:34px;height:34px;min-height:34px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:var(--rkey);color:var(--rfg);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 4px rgba(0,0,0,.35)}
.hk.hdial .dbtn{background:var(--rkey)!important;color:var(--rfg)!important;border-radius:50%!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 4px rgba(0,0,0,.35)!important}
.hk.hdial .dbtn.l{left:10px}.hk.hdial .dbtn.r{right:10px}
.hk.hseg{gap:2px;padding:4px;border-radius:999px!important}
.hk.hseg button{flex:1;min-height:0;height:100%;border:0;border-radius:999px;background:transparent;color:var(--rsub);display:grid;place-items:center;padding:0}
.hk.hseg button[aria-pressed=true]{background:var(--fa);color:#fff}
.hk.hbars{gap:6px;padding:6px 10px;cursor:default}
.hk.hbars>svg{flex:none;color:var(--rsub)}
.hb{flex:1;align-self:stretch;display:flex;align-items:flex-end;gap:4px;padding:4px 0}
.hb button{flex:1;height:100%;min-height:0;display:flex;align-items:flex-end;padding:0;border:0;background:transparent}
.hb i{display:block;width:100%;border-radius:3px;background:color-mix(in srgb,var(--kfg) 16%,transparent)}
.hb button.lit i{background:var(--fa)}
.hv{font-size:11px;font-weight:600;white-space:nowrap}
.hk.hslider{flex-direction:column;align-items:stretch;gap:2px;padding:6px 10px;cursor:default}
.hk.hslider>svg{color:var(--rsub)}
.hk.hslider input{width:100%;padding:0;border:0;background:transparent;accent-color:var(--fa);min-height:20px}
.hk.hswitch{justify-content:space-between;padding:0 12px}
.hsw{position:relative;width:44px;height:26px;border-radius:13px;background:color-mix(in srgb,var(--kfg) 22%,transparent)}
.hsw i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35);transition:left .2s}
.hsw.on{background:var(--fa)}.hsw.on i{left:21px}
.hk.hfill{position:relative;padding:0;cursor:pointer}
.hk.hfill .hfl{position:absolute;left:0;top:0;bottom:0;width:var(--p);background:color-mix(in srgb,var(--fa) 62%,#6b4a12);transition:width .2s}
.hk.hfill .hfv{position:relative;display:inline-flex;align-items:center;gap:6px;font-size:16px;font-weight:700}
.hk.hfill input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0}
.hk.htone{flex-direction:column;align-items:stretch;justify-content:center;gap:6px;padding:4px 6px;background:transparent!important;box-shadow:none!important;cursor:default}
.htv{align-self:flex-end;font-size:12px;font-weight:600}
.hk.htone input{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:3px;background:linear-gradient(90deg,#FFB25E,#FFF1D6,#CFE3FF);padding:0;border:0;min-height:6px}
.hk.htone input::-webkit-slider-thumb{-webkit-appearance:none;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.hk.htone input::-moz-range-thumb{width:20px;height:20px;border-radius:50%;background:#fff;border:0}
.hk.hcolors{justify-content:space-around;border-radius:999px!important}
.hk.hcolors button{width:30px;height:30px;min-height:30px;border-radius:50%!important;border:0;padding:0;background:transparent!important;display:grid;place-items:center}
.hk.hcolors button i{width:22px;height:22px;border-radius:50%;background:var(--c);box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)}
.hk.hscenes button{color:var(--rfg)}
.hk.hlamp{flex-direction:column;gap:6px}.hk.hlamp .big{font-size:16px}
.hk.hlamp.on{box-shadow:0 0 0 4px color-mix(in srgb,#F2A93B 30%,transparent),0 0 22px rgba(242,169,59,.45)!important}
.hk.hwin{position:relative;overflow:hidden;cursor:default;padding:0}
.hk.hwin .sky{position:absolute;inset:6px;border-radius:8px;background:linear-gradient(#8dbfea,#dcebf7)}
.hk.hwin .pl,.hk.hwin .pr{position:absolute;top:6px;bottom:6px;background:repeating-linear-gradient(90deg,#E9A9A0 0 8px,#DD958B 8px 10px);transition:width .25s}
.hk.hwin .pl{left:6px}.hk.hwin .pr{right:6px}
.hk.hwin b{position:relative;margin-top:auto;margin-bottom:10px;background:rgba(0,0,0,.4);color:#fff;padding:2px 8px;border-radius:999px;font-size:12px}
.hvol{position:absolute;right:10px;top:8px;display:inline-flex;align-items:center;gap:4px;font-size:12px;opacity:.85}
.hk.htile{position:relative}
.hk.hrock{display:flex;align-items:center;justify-content:space-between;padding:0 4px}
.hk.hrock button{display:grid;place-items:center;width:40px;height:40px;min-height:40px;padding:0;border:0;border-radius:50%;background:transparent!important;color:inherit;box-shadow:none!important}
.hrv{display:inline-flex;align-items:center;gap:6px;font-size:15px;font-weight:700}
.hsl{display:flex;align-items:center;gap:6px}.hsl .kt{font-size:12px}
.hsv{margin-left:auto;font-size:12px;font-weight:700}
`;

/** The control in its own box, so its key styles never touch the screen around it. */
export class HomeManagerHaControl extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' });
  private last = '';
  /** Called with the screen's control id and the value its key sends. */
  onControl?: (control: string, value: string) => void;
  constructor() {
    super();
    this.root.addEventListener('click', event => {
      const key = (event.target as Element).closest<HTMLElement>('button[data-control]');
      if (key && !(key as HTMLButtonElement).disabled) this.onControl?.(key.dataset.control!, key.dataset.value ?? '');
    });
    this.root.addEventListener('change', event => {
      const input = event.target as HTMLInputElement;
      if (input.matches('input[type=range][data-control]')) this.onControl?.(input.dataset.control!, input.value);
    });
  }
  set html(value: string) {
    if (value === this.last) return;
    this.last = value;
    this.root.innerHTML = `<style>:host{display:block}${haFullControlStyles}</style>${value}`;
  }
}
if (!customElements.get('homemanager-ha-control'))
  customElements.define('homemanager-ha-control', HomeManagerHaControl);
