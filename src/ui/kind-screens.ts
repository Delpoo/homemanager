/** 0.15 (mockup v18, «Everyday use»): the screen of each kind of device. The air conditioner has its
 * dial, modes, fan and swing; a light its lamp, brightness, tone and scenes; a curtain its window;
 * the TV its power, sources and volume; the robot its battery and keys; a sensor its big numbers
 * and the last 24 hours. Every key carries `data-control` / `data-value`, the same commands the
 * screen always sent, so permissions, availability and the activity log stay as they were. */
import { getLanguage, t } from '../i18n/index.js';
import { escapeHTML as e } from '../card/types.js';
import { lineIcon } from './line-icons.js';
import type { Control } from '../model/control-capabilities.js';
import type { DeviceScreen } from '../model/device-screen.js';
import type { LookKind } from '../model/symbol-look.js';

type Entity = { state: string; attributes?: Record<string, unknown> } | undefined;
const num = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};
const fmt = (value: number, digits = 1) =>
  new Intl.NumberFormat(getLanguage(), { maximumFractionDigits: digits }).format(value);
const control = <K extends Control['kind']>(screen: DeviceScreen, id: string, kind?: K) =>
  screen.controls.find(item => item.id === id && (!kind || item.kind === kind)) as
    | Extract<Control, { kind: K }>
    | undefined;
const reading = (screen: DeviceScreen, cls: string) =>
  [...screen.values, ...screen.readings].find(item => item.deviceClass === cls);
const sec = (text: string) => `<div class="ks-sec"><span>${e(text)}</span></div>`;
const chart = (entity: string | undefined, title: string, attribute?: string) =>
  entity
    ? `${sec(title)}<div class="ks-chart"><svg class="nspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" data-entity="${e(entity)}"${attribute ? ` data-attribute="${e(attribute)}"` : ''} data-period="24h"></svg></div>`
    : '';
const key = (controlId: string, value: string, label: string, icon: string, extra = '', cls = 'ks-mode') =>
  `<button type="button" class="${cls}" data-control="${e(controlId)}" data-value="${e(value)}" ${extra} title="${e(label)}">${lineIcon(icon, 20)}<span>${e(label)}</span></button>`;

/** One choice in a row of segments (fan speed, suction, a source). */
function segRow(icon: string, label: string, choice: Extract<Control, { kind: 'select' }> | undefined): string {
  if (!choice) return '';
  return `<div class="ks-r2">${lineIcon(icon, 17)}<span>${e(label)}</span><div class="ks-seg" role="group" aria-label="${e(label)}">${choice.options
    .map(
      option =>
        `<button type="button" class="ks-sg" data-control="${e(choice.id)}" data-value="${e(option.value)}" aria-pressed="${option.value === choice.value}">${e(t(option.label))}</button>`,
    )
    .join('')}</div></div>`;
}
/** A yes/no made of a list (swing «off» or one of its modes). */
function toggleRow(icon: string, label: string, choice: Extract<Control, { kind: 'select' }> | undefined): string {
  if (!choice) return '';
  const on = !!choice.value && choice.value !== 'off';
  const other = choice.options.find(option => option.value !== 'off')?.value;
  if (!other) return '';
  return `<div class="ks-r2">${lineIcon(icon, 17)}<span>${e(label)}</span><button type="button" class="ks-tog${on ? ' y' : ''}" role="switch" aria-checked="${on}" aria-label="${e(label)}" data-control="${e(choice.id)}" data-value="${e(on ? 'off' : other)}"><i></i></button></div>`;
}
function powerBig(power: Extract<Control, { kind: 'toggle' }> | undefined): string {
  if (!power) return '';
  const on = power.value === true;
  return `<button type="button" class="ks-power${on ? ' on' : ''}" data-control="power" data-value="${on ? 'off' : 'on'}">${lineIcon('power', 20, 2.2)}<span>${e(on ? t('Apagar') : t('Encender'))}</span></button>`;
}
function rangeRow(label: string, range: Extract<Control, { kind: 'range' }> | undefined, cls = ''): string {
  if (!range) return '';
  const value = range.value ?? range.min;
  return `<div class="ks-col"><span class="sub">${e(label)}${range.value === null ? '' : ` · ${e(`${fmt(value, 0)} ${range.unit}`.trim())}`}</span><input type="range" class="ks-range${cls ? ` ${cls}` : ''}" data-control="${e(range.id)}" min="${range.min}" max="${range.max}" step="${range.step}" value="${value}" aria-label="${e(label)}"></div>`;
}

const MODE_ICON: Record<string, string> = {
  cool: 'snow',
  heat: 'fire',
  dry: 'water',
  fan_only: 'fan',
  auto: 'autoMode',
  heat_cool: 'autoMode',
  off: 'powerOff',
};
const MODE_NAME: Record<string, string> = {
  cool: 'Frío',
  heat: 'Calor',
  dry: 'Seco',
  fan_only: 'Ventilador',
  auto: 'Auto',
  heat_cool: 'Auto',
  off: 'Apagado',
};
const ACTION_NAME: Record<string, string> = {
  cooling: 'Enfriando',
  heating: 'Calentando',
  drying: 'Secando',
  fan: 'Ventilando',
  idle: 'En espera',
  off: 'Apagado',
};

function acScreen(screen: DeviceScreen, entity: Entity, entityId: string): string {
  const a = entity?.attributes ?? {};
  const target = control(screen, 'temperature', 'stepper');
  const hvac = control(screen, 'hvac', 'select');
  const on = !!entity && entity.state !== 'off';
  const action = typeof a.hvac_action === 'string' ? a.hvac_action : on ? entity!.state : 'off';
  const inside = num(a.current_temperature);
  const humidity =
    num(a.current_humidity) ??
    num(
      reading(screen, 'humidity')
        ?.value?.replace(/[^\d.,-]/g, '')
        .replace(',', '.'),
    );
  const value = target?.value ?? null;
  const pct = target && value !== null ? ((value - target.min) / (target.max - target.min)) * 100 : 0;
  const dial = target
    ? `<div class="ks-dial-wrap"><button type="button" class="ks-dial-btn" data-control="temperature" data-value="decrease" aria-label="${e(t('Bajar temperatura'))}">${lineIcon('minus', 24, 2.4)}</button><div class="ks-dial" style="background:conic-gradient(from -135deg, ${on ? '#3F7FBF' : '#C9D0C6'} ${(pct * 0.75).toFixed(1)}%, #E8ECE6 0 75%, transparent 0)"><div><span class="sub">${e(t('Objetivo'))}</span><b>${value === null ? '—' : `${fmt(value)}°`}</b></div></div><button type="button" class="ks-dial-btn" data-control="temperature" data-value="increase" aria-label="${e(t('Subir temperatura'))}">${lineIcon('plus', 24, 2.4)}</button></div>`
    : '';
  const modes = hvac
    ? `<div class="ks-modes" style="--n:${Math.min(5, hvac.options.filter(option => option.value !== 'off').length)}">${hvac.options
        .filter(option => option.value !== 'off')
        .map(option =>
          key(
            'hvac',
            option.value,
            t(MODE_NAME[option.value] ?? option.label),
            MODE_ICON[option.value] ?? 'tune',
            `aria-pressed="${option.value === hvac.value}"`,
          ),
        )
        .join('')}</div>`
    : '';
  return `<div class="ks-dev"><div class="ks-top"><span class="ks-state${on ? ' on' : ''}">${e(t(ACTION_NAME[action] ?? MODE_NAME[action] ?? action))}</span><span class="sub">${inside !== null ? `${lineIcon('thermo', 14)} ${e(fmt(inside))}°` : ''}${humidity !== null ? ` · ${lineIcon('water', 14)} ${e(fmt(humidity, 0))} %` : ''}</span></div>${dial}${modes}${segRow('fan', t('Ventilador'), control(screen, 'fan_mode', 'select'))}${toggleRow('sync', t('Oscilar'), control(screen, 'swing_mode', 'select'))}${segRow('sparkle', t('Programa'), control(screen, 'preset_mode', 'select'))}${powerBig(control(screen, 'power', 'toggle'))}${chart(entityId, t('Temperatura · 24 h'), 'current_temperature')}</div>`;
}

function lightScreen(screen: DeviceScreen, entity: Entity): string {
  const power = control(screen, 'power', 'toggle');
  const on = power?.value === true;
  const brightness = control(screen, 'brightness', 'range');
  const tone = control(screen, 'color-temp', 'range');
  const pct = brightness?.value ?? (on ? 100 : 0);
  const kelvin = tone?.value ?? 2700;
  const warm = tone ? 1 - (kelvin - tone.min) / (tone.max - tone.min || 1) : 0.6;
  const glow = `rgba(255, ${Math.round(170 + 60 * (1 - warm))}, ${Math.round(80 + 150 * (1 - warm))}, ${on ? (0.25 + pct / 200).toFixed(2) : 0})`;
  const scenes = control(screen, 'scenes', 'buttons');
  const energy = reading(screen, 'energy');
  void entity;
  return `<div class="ks-dev"><button type="button" class="ks-lamp${on ? ' on' : ''}" data-control="power" data-value="${on ? 'off' : 'on'}" style="--glow:${glow}" aria-label="${e(on ? t('Apagar') : t('Encender'))}">${lineIcon('bulb', 44, 1.6)}<b>${e(on ? `${fmt(pct, 0)} %` : t('Apagada'))}</b></button>${rangeRow(t('Brillo'), brightness)}${rangeRow(t('Tono'), tone, 'ct')}${
    scenes
      ? `${sec(t('Escenas'))}<div class="ks-modes" style="--n:3">${scenes.buttons
          .map(button =>
            key(
              'scenes',
              button.id,
              t(button.label),
              button.id === 'night' ? 'moon' : button.id === 'reading' ? 'sun' : 'bulb',
            ),
          )
          .join('')}</div>`
      : ''
  }${energy ? `<div class="ks-r2">${lineIcon('flash', 17)}<span>${e(t('Consumo hoy'))}</span><b>${e(energy.value)}</b></div>` : ''}</div>`;
}

function coverScreen(screen: DeviceScreen, entity: Entity): string {
  const position = control(screen, 'position', 'range');
  const movement = control(screen, 'movement', 'buttons');
  const open = position?.value ?? (entity?.state === 'open' ? 100 : entity?.state === 'closed' ? 0 : null);
  const closed = open === null ? 50 : 100 - open;
  const text =
    open === null
      ? t('Sin dato')
      : open >= 100
        ? t('Abierta')
        : open <= 0
          ? t('Cerrada')
          : t('{n} % abierta', { n: fmt(open, 0) });
  return `<div class="ks-dev"><div class="ks-window"><div class="sky"></div><div class="pl" style="width:${(closed / 2).toFixed(1)}%"></div><div class="pr" style="width:${(closed / 2).toFixed(1)}%"></div><b>${e(text)}</b></div>${rangeRow(t('Posición'), position)}${
    movement
      ? `<div class="ks-modes" style="--n:${movement.buttons.length}">${movement.buttons
          .map(button =>
            key(
              'movement',
              button.id,
              t(button.label),
              button.id === 'open' ? 'open' : button.id === 'close' ? 'closeArr' : 'stop',
            ),
          )
          .join('')}</div>`
      : ''
  }${
    position
      ? `<div class="ks-chips2" role="group" aria-label="${e(t('Posición'))}">${[0, 25, 50, 75, 100]
          .map(
            stop =>
              `<button type="button" data-control="position" data-value="${stop}" aria-pressed="${open === stop}">${e(fmt(stop, 0))} %</button>`,
          )
          .join('')}</div>`
      : ''
  }</div>`;
}

function tvScreen(screen: DeviceScreen, entity: Entity, entityId: string): string {
  const source = control(screen, 'source', 'select');
  const volume = control(screen, 'volume', 'range');
  const on = !!entity && !['off', 'standby', 'unavailable'].includes(entity.state);
  const now = on ? (typeof entity?.attributes?.source === 'string' ? entity.attributes.source : t('Prendida')) : t('Apagada');
  const chip = on
    ? volume?.value !== null && volume?.value !== undefined
      ? t('Prendida · volumen {n}', { n: fmt(volume.value, 0) })
      : t('Prendida')
    : t('Apagada');
  const power = [...screen.values, ...screen.readings].find(item => item.deviceClass === 'power')?.value;
  const inputIcon = (name: string) => (/^(tv|antena|antenna|live)/i.test(name) ? 'tv' : /app|netflix|youtube|prime|disney|spotify/i.test(name) ? 'apps' : 'input');
  return `<div class="ks-dev"><div class="ks-hero"><div><span class="sub">${e(t('Ahora'))}</span><b class="ks-big">${e(now)}</b><span class="ks-state${on ? ' on' : ''}">${e(chip)}</span></div><div class="ks-hero-r"><span class="sub">${e(t('Hoy'))}</span><b data-ontime>—</b>${
    power ? `<span class="sub">${e(t('Consumo'))}</span><b>${e(power)}</b>` : ''
  }</div></div>${
    source
      ? `${sec(t('Entrada'))}<div class="ks-modes" style="--n:${Math.min(4, source.options.length)}">${source.options
          .slice(0, 8)
          .map(option =>
            key('source', option.value, option.label, inputIcon(option.value), `aria-pressed="${option.value === source.value}"`),
          )
          .join('')}</div>`
      : ''
  }${sec(t('Prendida · 24 h'))}<div class="ks-chart"><svg class="nspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" data-entity="${e(entityId)}" data-period="24h" data-ontime></svg></div></div>`;
}

/** The robot as the mockup: its state and battery, one big key that cleans or pauses, back to the dock, and find it. */
function robotScreen(screen: DeviceScreen, entity: Entity): string {
  const keys = control(screen, 'robot', 'buttons');
  const battery = num(entity?.attributes?.battery_level);
  const state = entity?.state ?? 'unknown';
  const names: Record<string, string> = {
    cleaning: 'Limpiando',
    docked: 'En la base',
    returning: 'Volviendo',
    paused: 'En pausa',
    idle: 'Quieto',
    error: 'Con error',
  };
  const has = (id: string) => keys?.buttons.some(button => button.id === id);
  const cleaning = state === 'cleaning';
  const main = cleaning ? (has('pause') ? 'pause' : '') : has('start') ? 'start' : '';
  const pill = (id: string, label: string, icon: string, cls: string) =>
    `<button type="button" class="ks-pill ${cls}" data-control="robot" data-value="${id}">${lineIcon(icon, 18)}<span>${e(label)}</span></button>`;
  const round = (id: string, label: string, icon: string) =>
    `<button type="button" class="ks-round" data-control="robot" data-value="${id}" aria-label="${e(label)}" title="${e(label)}">${lineIcon(icon, 18)}</button>`;
  const actions = keys
    ? `<div class="ks-acts">${main ? pill(main, main === 'pause' ? t('Pausa') : t('Limpiar'), main === 'pause' ? 'pause' : 'play', 'pri') : ''}${
        has('dock') ? pill('dock', t('A la base'), 'home', 'dark') : ''
      }${has('locate') ? round('locate', t('Encontrar'), 'target') : ''}</div>`
    : '';
  return `<div class="ks-dev"><div class="ks-hero"><div><span class="sub">${e(t('Estado'))}</span><b class="ks-big">${e(t(names[state] ?? state))}</b></div><div class="ks-batt sm" style="background:conic-gradient(#3F8F5F ${battery ?? 0}%, #E3E7E1 0)" title="${e(t('Batería'))}"><div><b>${battery === null ? '—' : `${fmt(battery, 0)} %`}</b></div></div></div>${actions}${segRow('wind', t('Succión'), control(screen, 'suction', 'select'))}</div>`;
}


function fanScreen(screen: DeviceScreen): string {
  const speed = control(screen, 'speed', 'steps');
  const oscillate = control(screen, 'oscillate', 'toggle');
  return `<div class="ks-dev">${
    speed
      ? `${sec(t('Velocidad'))}<div class="ks-bars" role="group" aria-label="${e(t('Velocidad'))}">${Array.from(
          { length: speed.count },
          (_, index) => index + 1,
        )
          .map(
            level =>
              `<button type="button" data-control="speed" data-value="${level}" aria-pressed="${speed.value === level}" class="${speed.value !== null && level <= speed.value ? 'on' : ''}" title="${level}"><i style="height:${30 + (70 * level) / speed.count}%"></i></button>`,
          )
          .join('')}</div>`
      : ''
  }${oscillate ? `<div class="ks-r2">${lineIcon('swing', 17)}<span>${e(t('Oscilar'))}</span><button type="button" class="ks-tog${oscillate.value ? ' y' : ''}" role="switch" aria-checked="${oscillate.value === true}" data-control="oscillate" data-value="${oscillate.value ? 'off' : 'on'}"><i></i></button></div>` : ''}${powerBig(control(screen, 'power', 'toggle'))}</div>`;
}

function climaScreen(screen: DeviceScreen): string {
  const temperature = reading(screen, 'temperature');
  const humidity = reading(screen, 'humidity');
  if (!temperature && !humidity) return '';
  const tile = (icon: string, label: string, value: string) =>
    `<div class="ks-tile">${lineIcon(icon, 18)}<span class="sub">${e(label)}</span><b>${e(value)}</b></div>`;
  return `<div class="ks-dev"><div class="ks-tiles">${temperature ? tile('thermo', t('Temperatura'), temperature.value) : ''}${humidity ? tile('water', t('Humedad'), humidity.value) : ''}</div>${chart(temperature?.entityId ?? humidity?.entityId, t('Últimas 24 h'))}</div>`;
}

function doorScreen(entity: Entity, kind: LookKind): string {
  if (!entity) return '';
  const on = entity.state === 'on' || entity.state === 'open';
  const word = kind === 'leak' ? (on ? t('¡Agua!') : t('Seco')) : on ? t('Abierta') : t('Cerrada');
  const since =
    entity && 'last_changed' in entity ? Date.parse(String((entity as { last_changed?: string }).last_changed)) : NaN;
  const minutes = Number.isFinite(since) ? Math.max(0, Math.round((Date.now() - since) / 60000)) : null;
  return `<div class="ks-dev"><div class="ks-hero${on ? ' alert' : ''}">${lineIcon(kind === 'leak' ? 'water' : 'door', 34)}<div class="col"><b>${e(word)}</b>${minutes === null ? '' : `<span class="sub">${e(minutes < 60 ? t('Desde hace {n} min', { n: minutes }) : t('Desde hace {n} h', { n: Math.round(minutes / 60) }))}</span>`}</div></div></div>`;
}

/** The mockup's screen for this kind, or '' to keep the general one. */
/** 0.15 (mockup v18): the energy screen. What it uses now, today and its peak; a chip per channel
 * to chart it; the period; and who uses the most today. Read-only: an energy meter sends nothing. */
const CHANNEL_COLORS = ['#5B8DEF', '#E89A2C', '#8E6FD8', '#D0453A', '#2FB5A5', '#45A86E', '#C2477F', '#6B7A72'];
/** Power as the plan says it, in the app's language («1,39 kW», «926 W»). */
const watts = (value: number) => (Math.abs(value) >= 1000 ? `${fmt(value / 1000, 2)} kW` : `${fmt(Math.round(value), 0)} W`);
/** Energy as people say it: «567,7 kWh», «830 Wh» (whatever precision the meter reports). */
const energy = (text: string | undefined): string => {
  if (!text || !/wh\b/i.test(text)) return text ?? '—';
  const wh = amount(text);
  if (wh === null) return text;
  return Math.abs(wh) >= 1000 ? `${fmt(wh / 1000, 1)} kWh` : `${fmt(Math.round(wh), 0)} Wh`;
};
/** A number written by the app in its own language («1.386,4 kWh» or «1,386.4 kWh»), in W or Wh. */
const amount = (text: string): number | null => {
  const match = /(-?[\d.,]+)\s*(k?W|kWh|Wh|MWh)?/i.exec(text.replace(/\s/g, ' '));
  if (!match) return null;
  const comma = new Intl.NumberFormat(getLanguage()).format(1.5).includes(',');
  const digits = comma ? match[1].replace(/\./g, '').replace(',', '.') : match[1].replace(/,/g, '');
  const number = Number(digits);
  if (!Number.isFinite(number)) return null;
  const unit = (match[2] ?? '').toLowerCase();
  return unit === 'kw' || unit === 'kwh' ? number * 1000 : unit === 'mwh' ? number * 1e6 : number;
};
function energyScreen(screen: DeviceScreen, entity: Entity, entityId: string): string {
  const now = screen.values.find(item => item.summaryLabel === 'Ahora') ?? screen.readings.find(item => item.deviceClass === 'power');
  const today = screen.values.find(item => item.summaryLabel === 'Hoy') ?? screen.readings.find(item => item.deviceClass === 'energy');
  const channels = screen.channels.slice(0, 7);
  const totalEntity = now?.entityId ?? entityId;
  // Power reads as the plan does («1,39 kW», «926 W»), whatever precision the sensor reports.
  const power = (text: string | undefined) => {
    const read = text ? amount(text) : null;
    return read === null || !/w\b/i.test(text ?? '') || /wh\b/i.test(text ?? '') ? (text ?? '—') : watts(read);
  };
  // What it uses now, from the meter itself when it is a power reading (no rounding problems).
  const raw = Number(entity?.state);
  const unit = String(entity?.attributes?.unit_of_measurement ?? '');
  const nowText =
    Number.isFinite(raw) && (unit === 'W' || unit === 'kW') ? watts(unit === 'kW' ? raw * 1000 : raw) : power(now?.value);
  const chips = [
    `<button type="button" class="ks-chip on" data-energy-chip="${e(totalEntity)}" aria-pressed="true"><i style="--c:#1F2421"></i>${e(t('Total'))}</button>`,
    ...channels.map((channel, i) => {
      const id = channel.entityIds.find(item => item.startsWith('sensor.')) ?? channel.entityIds[0] ?? '';
      return id
        ? `<button type="button" class="ks-chip" data-energy-chip="${e(id)}" aria-pressed="false"><i style="--c:${CHANNEL_COLORS[i % CHANNEL_COLORS.length]}"></i>${e(channel.name)}</button>`
        : '';
    }),
  ].join('');
  const periods = (
    [
      ['24h', 'Hoy'],
      ['7d', '7 días'],
      ['30d', '30 días'],
    ] as const
  )
    .map(([period, label], i) => `<button type="button" data-energy-period="${period}" aria-pressed="${i === 0}">${e(t(label))}</button>`)
    .join('');
  // Who uses the most: today's energy of each channel, else what it uses now.
  const use = channels.map((channel, i) => ({
    channel,
    color: CHANNEL_COLORS[i % CHANNEL_COLORS.length],
    amount: (channel.today && channel.today !== '—' ? amount(channel.today) : null) ?? channel.watts ?? 0,
    text:
      channel.today && channel.today !== '—'
        ? energy(channel.today)
        : channel.watts !== null
          ? watts(channel.watts)
          : channel.now,
    watts: channel.watts,
  }));
  const sum = use.reduce((total, item) => total + item.amount, 0);
  const top = Math.max(1, ...use.map(item => item.amount));
  const ranking = use
    .sort((a, b) => b.amount - a.amount)
    .map(
      item =>
        `<div class="ks-rank"><span class="ks-rtile">${lineIcon('flash', 15)}</span><span class="ks-rbody"><span class="ks-rtop"><b>${e(item.channel.name)}</b><span>${e(power(item.text))}</span></span><span class="ks-rbar"><i style="width:${((item.amount / top) * 100).toFixed(1)}%;background:${item.color}"></i></span></span><span class="ks-rpct">${sum ? Math.round((item.amount / sum) * 100) : 0} %</span></div>`,
    )
    .join('');
  return `<div class="ks-dev ks-energy"><div class="ks-hero"><div><span class="sub">${e(t('Usando ahora'))}</span><b class="ks-big">${e(nowText)}</b></div><div class="ks-hero-r"><span class="sub">${e(t('Hoy'))}</span><b>${e(energy(today?.value))}</b><span class="sub">${e(t('Pico'))}</span><b data-energy-peak>—</b></div></div>${
    channels.length ? `<div class="ks-chips" role="group" aria-label="${e(t('Qué se grafica'))}">${chips}</div>` : ''
  }<div class="ks-ehead"><b data-energy-name>${e(t('Toda la casa'))}</b><div class="ks-seg2" role="group" aria-label="${e(t('Período'))}">${periods}</div></div><div class="ks-chart big"><svg class="nspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" data-entity="${e(totalEntity)}" data-period="24h" data-energy-chart></svg></div><span class="sub" data-energy-high></span>${
    ranking ? `${sec(t('Quién usa más'))}<div class="ks-ranks">${ranking}</div>` : ''
  }</div>`;
}

export function kindScreen(kind: LookKind, screen: DeviceScreen, entity: Entity, entityId: string): string {
  switch (kind) {
    case 'ac':
      return screen.controls.some(item => item.id === 'temperature' || item.id === 'hvac')
        ? acScreen(screen, entity, entityId)
        : '';
    case 'light':
      return screen.controls.some(item => item.id === 'power') ? lightScreen(screen, entity) : '';
    case 'cover':
      return screen.controls.some(item => item.id === 'position' || item.id === 'movement')
        ? coverScreen(screen, entity)
        : '';
    case 'tv':
      return screen.controls.length ? tvScreen(screen, entity, entityId) : '';
    case 'robot':
      return screen.controls.some(item => item.id === 'robot') ? robotScreen(screen, entity) : '';
    case 'fan':
    case 'purifier':
      return screen.controls.some(item => item.id === 'speed') ? fanScreen(screen) : '';
    case 'clima':
      return climaScreen(screen);
    case 'door':
    case 'leak':
      return doorScreen(entity, kind);
    case 'energy':
      return screen.values.length || screen.channels.length ? energyScreen(screen, entity, entityId) : '';
  }
  return '';
}

export const kindScreenStyles = `
.ks-hero .ks-state{margin-top:6px}
.ks-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ks-pill{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 16px;border:0;border-radius:999px;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}
.ks-pill.pri{background:var(--hm-brand);color:#fff}.ks-pill.dark{background:#1F2421;color:#fff}
.ks-round{display:grid;place-items:center;width:40px;height:40px;min-height:40px;padding:0;border:0;border-radius:50%;background:#1F2421;color:#fff;cursor:pointer}
.ks-batt.sm{width:64px;height:64px}.ks-batt.sm>div{width:52px;height:52px}.ks-batt.sm b{font-size:13px}
.ks-chips2{display:flex;gap:6px;flex-wrap:wrap}
.ks-chips2 button{min-height:30px;padding:0 12px;border:1px solid var(--hm-line);border-radius:999px;background:var(--hm-surface);color:var(--hm-ink);font:inherit;font-size:12px;cursor:pointer}
.ks-chips2 button[aria-pressed=true]{border-color:var(--hm-brand);color:var(--hm-brand);background:color-mix(in srgb,var(--hm-brand) 10%,var(--hm-surface))}
.ks-hero{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:12px 14px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface)}
.ks-hero>div{display:flex;flex-direction:column;gap:2px}.ks-hero .ks-big{font-size:34px;font-weight:400;line-height:1.1;font-variant-numeric:tabular-nums}
.ks-hero-r{align-items:flex-end;text-align:right}.ks-hero-r b{font-size:15px;font-weight:600}
.ks-chips{display:flex;flex-wrap:wrap;gap:6px}
.ks-chip{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 10px;border:1px solid var(--hm-line);border-radius:999px;background:var(--hm-surface);color:var(--hm-ink);font:inherit;font-size:12px;cursor:pointer}
.ks-chip i{width:8px;height:8px;border-radius:50%;background:var(--c)}
.ks-chip[aria-pressed=true]{background:var(--hm-ink);border-color:var(--hm-ink);color:var(--hm-surface)}.ks-chip[aria-pressed=true] i{background:#fff}
.ks-ehead{display:flex;align-items:center;justify-content:space-between;gap:8px}.ks-ehead b{font-weight:600;font-size:13.5px}
.ks-seg2{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--hm-surface-2)}
.ks-seg2 button{min-height:26px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--hm-muted);font:inherit;font-size:12px;cursor:pointer}
.ks-seg2 button[aria-pressed=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.ks-chart.big{height:auto}.ks-chart.big .nspark{display:block;height:120px}
.ks-energy [data-energy-high]{display:block;margin-top:-4px}
.ks-ranks{display:flex;flex-direction:column;gap:8px}
.ks-rank{display:grid;grid-template-columns:30px minmax(0,1fr) 40px;gap:10px;align-items:center}
.ks-rtile{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:var(--hm-surface-2);color:var(--hm-muted)}
.ks-rbody{display:flex;flex-direction:column;gap:4px;min-width:0}.ks-rtop{display:flex;justify-content:space-between;gap:8px;font-size:13px}.ks-rtop b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ks-rtop span{font-weight:600;white-space:nowrap}
.ks-rbar{height:5px;border-radius:3px;background:var(--hm-surface-2);overflow:hidden}.ks-rbar i{display:block;height:100%;border-radius:3px}
.ks-rpct{font-size:12px;color:var(--hm-muted);text-align:right}
.ks-dev{display:flex;flex-direction:column;gap:12px}
.ks-top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.ks-top .sub{display:inline-flex;align-items:center;gap:4px}
.ks-state{display:inline-flex;align-self:flex-start;padding:3px 10px;border-radius:999px;background:var(--hm-surface-2);color:var(--hm-muted);font-size:12px;font-weight:500}
.ks-state.on{background:color-mix(in srgb,var(--hm-brand) 16%,var(--hm-surface));color:var(--hm-brand)}
.ks-dial-wrap{display:flex;align-items:center;justify-content:center;gap:14px;padding:6px 0}
.ks-dial{width:176px;height:176px;border-radius:50%;display:grid;place-items:center}
.ks-dial>div{width:146px;height:146px;border-radius:50%;background:var(--hm-surface);display:grid;place-items:center;align-content:center;box-shadow:0 2px 10px rgba(0,0,0,.08)}
.ks-dial b{font-size:44px;font-weight:400;font-variant-numeric:tabular-nums}
.ks-dial-btn{width:52px;height:52px;min-height:52px;border-radius:50%;border:1px solid var(--hm-line);background:var(--hm-surface);display:grid;place-items:center;color:var(--hm-ink);padding:0}
.ks-dial-btn:hover:not(:disabled){border-color:var(--hm-brand)}
.ks-modes{display:grid;grid-template-columns:repeat(var(--n,5),minmax(0,1fr));gap:6px}
.ks-mode{min-height:62px;border:1px solid var(--hm-line);border-radius:12px;background:var(--hm-surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font:inherit;font-size:12px;color:var(--hm-ink);padding:4px}
.ks-mode span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ks-mode:hover:not(:disabled){border-color:var(--hm-brand)}
.ks-mode[aria-pressed=true]{border-color:#3F7FBF;background:color-mix(in srgb,#3F7FBF 12%,var(--hm-surface));color:#25507A}
.ks-r2{display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;column-gap:10px;min-height:40px;color:var(--hm-ink)}
.ks-r2>svg{color:var(--hm-muted)}.ks-r2 b{font-weight:500;font-variant-numeric:tabular-nums}
.ks-seg{display:flex;gap:2px;padding:3px;border-radius:10px;background:var(--hm-surface-2);max-width:260px;overflow-x:auto}
.ks-sg{min-height:30px;padding:0 10px;border:0;border-radius:7px;background:transparent;color:var(--hm-muted);font:inherit;font-size:12px;white-space:nowrap}
.ks-sg[aria-pressed=true]{background:var(--hm-surface);color:var(--hm-ink);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.ks-tog{position:relative;width:38px;height:22px;min-height:22px;border:0;border-radius:11px;background:#C5CEC4;padding:0}
.ks-tog i{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}
.ks-tog.y{background:var(--hm-brand)}.ks-tog.y i{left:19px}
.ks-power{min-height:46px;border-radius:12px;border:1px solid var(--hm-line);background:var(--hm-surface);font:inherit;font-size:14px;display:flex;align-items:center;justify-content:center;gap:8px;color:var(--hm-ink)}
.ks-power.on{background:#1F2A24;color:#fff;border-color:#1F2A24}
.ks-lamp{align-self:center;width:170px;height:170px;min-height:170px;border-radius:50%;border:0;background:radial-gradient(circle,var(--glow) 0,rgba(255,255,255,0) 70%),var(--hm-surface-2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:15px;color:#9AA59F}
.ks-lamp.on{color:#B8730A}
.ks-col{display:flex;flex-direction:column;gap:4px}
.ks-range{width:100%;height:30px;padding:0;border:0;background:transparent;accent-color:var(--hm-brand)}
.ks-range.ct{accent-color:#D98B1F}
.ks-sec{display:flex;align-items:center;gap:6px;min-height:24px;font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--hm-muted)}
.ks-chart{height:96px;border-radius:10px;background:var(--hm-surface-2);padding:6px}
.ks-chart svg{width:100%;height:100%}
.ks-window{position:relative;height:160px;border-radius:10px;overflow:hidden;border:6px solid #55665B;background:#fff}
.ks-window .sky{position:absolute;inset:0;background:linear-gradient(180deg,#CFE3F2,#F6E8C9)}
.ks-window .pl,.ks-window .pr{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(90deg,#C9B8A0 0 10px,#BBA88E 10px 12px);transition:width .25s}
.ks-window .pl{left:0}.ks-window .pr{right:0}
.ks-window b{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);background:rgba(255,255,255,.9);padding:3px 10px;border-radius:999px;font-size:12.5px;font-weight:500;color:#1F2A24}
.ks-robot{display:flex;align-items:center;gap:16px}
.ks-batt{width:86px;height:86px;border-radius:50%;display:grid;place-items:center;flex:none}
.ks-batt>div{width:70px;height:70px;border-radius:50%;background:var(--hm-surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.ks-batt b{font-size:15px;font-weight:500}
.ks-bars{display:flex;align-items:flex-end;gap:6px;height:70px}
.ks-bars button{flex:1;height:100%;min-height:0;display:flex;align-items:flex-end;padding:0;border:0;background:transparent}
.ks-bars i{display:block;width:100%;border-radius:4px;background:var(--hm-surface-2)}
.ks-bars button.on i{background:#2FB5A5}
.ks-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.ks-tile{display:flex;flex-direction:column;gap:2px;padding:12px;border-radius:12px;background:var(--hm-surface-2)}
.ks-tile>svg{color:var(--hm-muted)}.ks-tile b{font-size:28px;font-weight:500;font-variant-numeric:tabular-nums}
.ks-hero{display:flex;align-items:center;gap:14px;padding:14px;border-radius:14px;background:var(--hm-surface-2)}
.ks-hero.alert{background:color-mix(in srgb,var(--hm-warn) 14%,var(--hm-surface))}
.ks-hero .col{display:flex;flex-direction:column;gap:2px}.ks-hero b{font-size:22px;font-weight:500}
`;
