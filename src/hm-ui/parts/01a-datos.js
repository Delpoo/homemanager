const $ = s => document.querySelector(s);

const esc = s =>
  String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let ptimer;

const h = React.createElement;

const html = htm.bind(React.createElement);

const { useState, useRef, useEffect, useMemo } = React;

let LANG = 'es';

const T = (es, en) => (LANG === 'en' ? en : es);

const cx = (...a) => a.filter(Boolean).join(' ');

const SWATCHES = ['#4F7A5A', '#3F7FBF', '#6F6BB8', '#D98B1F', '#D0453A', '#C2477F', '#1F2421', '#FFFFFF'];

const STYLE_IDS = ['normal', 'digital', 'retro', 'color', 'glass'];

const STYLES = {
  normal: {
    n: ['Normal', 'Normal'],
    tip: ['Gris grafito, la tecla se hunde al tocarla', 'Graphite grey, the key sinks when tapped'],
    sw: ['#2F3833', '#3B433E', '#8FD19E'],
  },
  digital: {
    n: ['Digital', 'Digital'],
    tip: [
      'Pantalla oscura con números luminosos; la tecla brilla al tocarla',
      'Dark display with glowing digits; the key glows when tapped',
    ],
    sw: ['#070B0C', '#3FE0D0', '#7DF9EA'],
  },
  retro: {
    n: ['Retro', 'Retro'],
    tip: ['Plástico crema con teclas gruesas que bajan con un clic', 'Cream plastic with chunky keys that click down'],
    sw: ['#E2D5B6', '#C8552B', '#4A3524'],
  },
  color: {
    n: ['Colorido', 'Colourful'],
    tip: ['Un color por función; la tecla rebota al tocarla', 'A colour per function; the key bounces when tapped'],
    sw: ['#FF6B6B', '#5B8DEF', '#FFC14D'],
  },
  glass: {
    n: ['Cristal', 'Glass'],
    tip: [
      'Translúcido sobre un fondo de color; un brillo cruza la tecla',
      'See-through over a colour background; a shine sweeps the key',
    ],
    sw: ['#8EA6F0', '#FFFFFF', '#C9A7F5'],
  },
};

const KIND_COLOR = {
  ac: '#5B8DEF',
  tv: '#8E6FD8',
  light: '#F2A93B',
  fan: '#2FB5A5',
  robot: '#45A86E',
  cover: '#F07A57',
};

const SYM_SKIN = {
  normal: () => ({ bg: '#FFFFFF', fg: '#1F2A24', sh: '0 1px 4px rgba(0,0,0,.25)', bd: '0', rad: '30%' }),
  digital: () => ({
    bg: '#0B1012',
    fg: '#7DF9EA',
    sh: '0 0 0 1.5px #3FE0D0, 0 0 12px rgba(63,224,208,.45)',
    bd: '0',
    rad: '22%',
    font: "'Share Tech Mono', ui-monospace, monospace",
  }),
  retro: () => ({
    bg: '#EFE5CC',
    fg: '#4A3524',
    sh: '0 3px 0 #A8956C, 0 4px 6px rgba(0,0,0,.18)',
    bd: '1.5px solid #8C6E4A',
    rad: '50%',
  }),
  color: kind => ({
    bg: KIND_COLOR[kind] || '#5B8DEF',
    fg: '#FFFFFF',
    sh: '0 3px 8px rgba(0,0,0,.22)',
    bd: '0',
    rad: '50%',
  }),
  glass: () => ({
    bg: 'rgba(255,255,255,.45)',
    fg: '#24324A',
    sh: 'inset 0 1px 0 rgba(255,255,255,.9), 0 4px 14px rgba(40,60,90,.2)',
    bd: '1px solid rgba(255,255,255,.9)',
    rad: '36%',
    blur: true,
  }),
};

const GS = { style: 'normal', anim: 'all', layers: true };

const STORE = { kind: 'ac', sel: '', s: null, subs: new Set() };

const pickStyle = (...ids) => ids.find(Boolean) || GS.style;

const DUR_STEPS = [0, 1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 720, 1440];

const STATE_NAME = {
  cool: ['Frío', 'Cool'],
  heat: ['Calor', 'Heat'],
  dry: ['Seco', 'Dry'],
  fan_only: ['Ventilador', 'Fan only'],
  off: ['Apagado', 'Off'],
  on: ['Prendido', 'On'],
  standby: ['En espera', 'Standby'],
  tv: ['TV', 'TV'],
  hdmi1: ['HDMI 1', 'HDMI 1'],
  hdmi2: ['HDMI 2', 'HDMI 2'],
  apps: ['Apps', 'Apps'],
  docked: ['En la base', 'Docked'],
  cleaning: ['Limpiando', 'Cleaning'],
  returning: ['Volviendo', 'Returning'],
  paused: ['En pausa', 'Paused'],
  error: ['Trabado', 'Stuck'],
  open: ['Abierta', 'Open'],
  closed: ['Cerrada', 'Closed'],
  opening: ['Abriendo', 'Opening'],
  closing: ['Cerrando', 'Closing'],
};

const KIND_LIST = ['ac', 'tv', 'light', 'fan', 'robot', 'cover'];

const DEVICE_DOMAINS = {
  ac: ['climate', 'humidifier'],
  tv: ['media_player', 'remote'],
  light: ['light'],
  fan: ['fan'],
  robot: ['vacuum'],
  cover: ['cover'],
};

const KIND_NAME = {
  ac: ['Aire', 'AC', 'ac'],
  tv: ['Tele', 'TV', 'tv'],
  light: ['Luz', 'Light', 'bulb'],
  fan: ['Ventilador', 'Fan', 'fan'],
  robot: ['Robot', 'Robot', 'robot'],
  cover: ['Cortina', 'Curtain', 'curtain'],
  custom: ['A medida', 'Custom', 'tune'],
};

const o3 = (v, ic, es, en) => [v, ic, [es, en]];

const FN = {
  power: {
    k: 'toggle',
    n: ['Encendido', 'Power'],
    ic: 'power',
    cmd: ['Power'],
    ha: 'turn_on · turn_off',
    acc: '#D0453A',
  },
  temp: {
    k: 'value',
    n: ['Temperatura', 'Temperature'],
    ic: 'thermo',
    min: 16,
    max: 30,
    step: 0.5,
    steps: [0.5, 1],
    u: '°',
    def: 24,
    cmd: ['Temp +', 'Temp −'],
    ha: 'climate.set_temperature',
    acc: '#4F8FBF',
  },
  acMode: {
    k: 'options',
    n: ['Modo', 'Mode'],
    ic: 'snow',
    opts: [
      o3('cool', 'snow', 'Frío', 'Cool'),
      o3('heat', 'fire', 'Calor', 'Heat'),
      o3('dry', 'water', 'Seco', 'Dry'),
      o3('fan', 'fan', 'Ventilar', 'Fan'),
      o3('auto', 'autoMode', 'Auto', 'Auto'),
    ],
    cmd: ['Cool', 'Heat', 'Dry', 'Fan only', 'Auto'],
    ha: 'climate.set_hvac_mode',
  },
  acFan: {
    k: 'options',
    n: ['Ventilación', 'Fan speed'],
    ic: 'fan',
    opts: [
      o3('auto', 'autoMode', 'Auto', 'Auto'),
      o3('low', '', 'Baja', 'Low'),
      o3('mid', '', 'Media', 'Mid'),
      o3('high', '', 'Alta', 'High'),
    ],
    cmd: ['Fan auto', 'Fan low', 'Fan mid', 'Fan high'],
    ha: 'climate.set_fan_mode',
  },
  swing: { k: 'toggle', n: ['Oscilar', 'Swing'], ic: 'swing', cmd: ['Swing'], ha: 'climate.set_swing_mode' },
  eco: { k: 'toggle', n: ['Eco', 'Eco'], ic: 'leaf', cmd: ['Eco'], ha: 'climate.set_preset_mode', acc: '#3F8F5F' },
  turbo: { k: 'action', n: ['Turbo', 'Turbo'], ic: 'flash', cmd: ['Turbo'], ha: 'climate.set_preset_mode' },
  sleep: { k: 'toggle', n: ['Dormir', 'Sleep'], ic: 'moon', cmd: ['Sleep'], ha: 'climate.set_preset_mode' },
  timer: {
    k: 'options',
    n: ['Apagar en', 'Off in'],
    ic: 'clock',
    opts: [
      o3('0', '', 'No', 'Off'),
      o3('1', '', '1 h', '1 h'),
      o3('2', '', '2 h', '2 h'),
      o3('4', '', '4 h', '4 h'),
      o3('8', '', '8 h', '8 h'),
    ],
    cmd: ['Timer', 'Timer', 'Timer', 'Timer', 'Timer'],
    ha: 'timer.start',
  },
  oneMode: {
    k: 'action',
    n: ['Un modo (Frío)', 'One mode (Cool)'],
    ic: 'snow',
    cmd: ['Cool'],
    ha: 'climate.set_hvac_mode',
    acc: '#4F8FBF',
  },
  volume: {
    k: 'rel',
    n: ['Volumen', 'Volume'],
    ic: 'volume',
    short: 'VOL',
    min: 0,
    max: 100,
    step: 1,
    steps: [1, 2, 5],
    u: '',
    def: 18,
    cmd: ['Vol +', 'Vol −'],
    ha: 'media_player.volume_set',
    acc: '#6F6BB8',
  },
  channel: {
    k: 'rel',
    n: ['Canal', 'Channel'],
    ic: 'channel',
    short: 'CH',
    min: 1,
    max: 99,
    step: 1,
    steps: [1],
    u: '',
    def: 7,
    cmd: ['Ch +', 'Ch −'],
    ha: 'remote.send_command',
    acc: '#6F6BB8',
  },
  mute: { k: 'toggle', n: ['Silencio', 'Mute'], ic: 'volumeOff', cmd: ['Mute'], ha: 'media_player.volume_mute' },
  source: {
    k: 'options',
    n: ['Entrada', 'Input'],
    ic: 'input',
    opts: [
      o3('tv', 'tv', 'TV', 'TV'),
      o3('hdmi1', 'input', 'HDMI 1', 'HDMI 1'),
      o3('hdmi2', 'input', 'HDMI 2', 'HDMI 2'),
      o3('apps', 'dots', 'Apps', 'Apps'),
    ],
    cmd: ['TV', 'HDMI 1', 'HDMI 2', 'Apps'],
    ha: 'media_player.select_source',
  },
  dpad: {
    k: 'pad',
    n: ['Flechas y OK', 'Arrows and OK'],
    ic: 'dpad',
    cmd: ['Up', 'Down', 'Left', 'Right', 'OK'],
    ha: 'remote.send_command',
  },
  media: {
    k: 'pad',
    n: ['Reproducción', 'Playback'],
    ic: 'play',
    cmd: ['Prev', 'Play/Pause', 'Next'],
    ha: 'media_player.media_play_pause',
  },
  numpad: { k: 'pad', n: ['Números', 'Numbers'], ic: 'dialpad', cmd: ['0–9'], ha: 'remote.send_command' },
  back: { k: 'action', n: ['Volver', 'Back'], ic: 'back', cmd: ['Back'], ha: 'remote.send_command' },
  home: { k: 'action', n: ['Inicio', 'Home'], ic: 'home', cmd: ['Home'], ha: 'remote.send_command' },
  menu: { k: 'action', n: ['Menú', 'Menu'], ic: 'menu', cmd: ['Menu'], ha: 'remote.send_command' },
  bright: {
    k: 'value',
    n: ['Brillo', 'Brightness'],
    ic: 'sun',
    min: 0,
    max: 100,
    step: 5,
    steps: [1, 5, 10],
    u: '%',
    def: 70,
    cmd: ['Brighter', 'Dimmer'],
    ha: 'light.turn_on · brightness',
    acc: '#E9A23B',
  },
  ct: {
    k: 'value',
    n: ['Tono', 'Warmth'],
    ic: 'thermo',
    min: 2700,
    max: 6500,
    step: 100,
    steps: [100, 250, 500],
    u: 'K',
    def: 3000,
    cmd: ['Warmer', 'Cooler'],
    ha: 'light.turn_on · color_temp',
    acc: '#E9A23B',
    grad: 'linear-gradient(90deg, #FFB45C, #FFF4E0, #A9CCFF)',
  },
  color: {
    k: 'options',
    n: ['Color', 'Colour'],
    ic: 'palette',
    sw: true,
    opts: [
      o3('#FFC46B', '', 'Cálido', 'Warm'),
      o3('#FFFFFF', '', 'Blanco', 'White'),
      o3('#7FB2FF', '', 'Azul', 'Blue'),
      o3('#8FD19E', '', 'Verde', 'Green'),
      o3('#F28FB0', '', 'Rosa', 'Pink'),
    ],
    cmd: ['Warm', 'White', 'Blue', 'Green', 'Pink'],
    ha: 'light.turn_on · rgb_color',
  },
  scene: {
    k: 'options',
    n: ['Escena', 'Scene'],
    ic: 'sparkle',
    opts: [
      o3('read', 'sun', 'Leer', 'Read'),
      o3('relax', 'moon', 'Relax', 'Relax'),
      o3('night', 'moon', 'Noche', 'Night'),
      o3('party', 'sparkle', 'Fiesta', 'Party'),
    ],
    cmd: ['Read', 'Relax', 'Night', 'Party'],
    ha: 'scene.turn_on',
  },
  speed: {
    k: 'value',
    n: ['Velocidad', 'Speed'],
    ic: 'fan',
    min: 1,
    max: 5,
    step: 1,
    steps: [1],
    u: '',
    def: 3,
    cmd: ['Speed +', 'Speed −'],
    ha: 'fan.set_percentage',
    acc: '#3E9C9C',
  },
  fanMode: {
    k: 'options',
    n: ['Modo', 'Mode'],
    ic: 'wind',
    opts: [
      o3('normal', 'fan', 'Normal', 'Normal'),
      o3('natural', 'leaf', 'Natural', 'Natural'),
      o3('night', 'moon', 'Noche', 'Night'),
    ],
    cmd: ['Mode', 'Mode', 'Mode'],
    ha: 'fan.set_preset_mode',
  },
  oscillate: { k: 'toggle', n: ['Girar', 'Oscillate'], ic: 'swing', cmd: ['Oscillate'], ha: 'fan.oscillate' },
  direction: {
    k: 'toggle',
    n: ['Invierno / verano', 'Winter / summer'],
    ic: 'sync',
    cmd: ['Direction'],
    ha: 'fan.set_direction',
  },
  clean: {
    k: 'toggle',
    n: ['Limpiar / pausa', 'Clean / pause'],
    ic: 'play',
    icOn: 'pause',
    labOn: ['Pausar', 'Pause'],
    labOff: ['Limpiar', 'Clean'],
    cmd: ['Start', 'Pause'],
    ha: 'vacuum.start · vacuum.pause',
    acc: '#3F8F5F',
  },
  dock: { k: 'action', n: ['A la base', 'To the dock'], ic: 'home', cmd: ['Dock'], ha: 'vacuum.return_to_base' },
  spot: { k: 'action', n: ['Puntual', 'Spot'], ic: 'target', cmd: ['Spot'], ha: 'vacuum.clean_spot' },
  rooms: { k: 'options', n: ['Ambientes', 'Rooms'], ic: 'rooms', opts: [], cmd: [], ha: 'vacuum.send_command · rooms' },
  suction: {
    k: 'options',
    n: ['Succión', 'Suction'],
    ic: 'wind',
    opts: [
      o3('quiet', '', 'Silencio', 'Quiet'),
      o3('std', '', 'Normal', 'Standard'),
      o3('turbo', '', 'Turbo', 'Turbo'),
      o3('max', '', 'Máx.', 'Max'),
    ],
    cmd: ['Quiet', 'Standard', 'Turbo', 'Max'],
    ha: 'vacuum.set_fan_speed',
  },
  locate: { k: 'action', n: ['Encontrar', 'Locate'], ic: 'bell', cmd: ['Locate'], ha: 'vacuum.locate' },
  coverPad: {
    k: 'pad',
    n: ['Abrir · parar · cerrar', 'Open · stop · close'],
    ic: 'curtain',
    cmd: ['Open', 'Stop', 'Close'],
    ha: 'cover.open_cover · stop_cover · close_cover',
  },
  position: {
    k: 'value',
    n: ['Posición', 'Position'],
    ic: 'curtain',
    min: 0,
    max: 100,
    step: 5,
    steps: [1, 5, 10, 25],
    u: '%',
    def: 60,
    cmd: ['Open', 'Close'],
    ha: 'cover.set_cover_position',
    acc: '#6F8597',
  },
  tilt: {
    k: 'value',
    n: ['Inclinación', 'Tilt'],
    ic: 'tilt',
    min: 0,
    max: 100,
    step: 10,
    steps: [5, 10, 25],
    u: '%',
    def: 50,
    cmd: ['Tilt +', 'Tilt −'],
    ha: 'cover.set_cover_tilt_position',
    acc: '#6F8597',
  },
  favorite: {
    k: 'action',
    n: ['Favorita (50 %)', 'Favourite (50 %)'],
    ic: 'star',
    cmd: ['My'],
    ha: 'cover.set_cover_position · 50',
  },
  cButton: { k: 'action', n: ['Botón', 'Button'], ic: 'push', custom: true, cmd: [''] },
  cToggle: {
    k: 'toggle',
    n: ['Prender / apagar', 'On / off'],
    ic: 'toggleIc',
    icDef: 'power',
    custom: true,
    cmd: [''],
  },
  cUpDown: {
    k: 'rel',
    n: ['Subir / bajar', 'Up / down'],
    ic: 'updown',
    custom: true,
    min: 0,
    max: 10,
    step: 1,
    steps: [1],
    u: '',
    def: 5,
    cmd: ['', ''],
  },
  cValue: {
    k: 'value',
    n: ['Valor', 'Value'],
    ic: 'slider',
    custom: true,
    min: 0,
    max: 100,
    step: 5,
    steps: [1, 5, 10],
    u: '%',
    def: 40,
    cmd: ['', ''],
  },
  cOptions: {
    k: 'options',
    n: ['Opciones', 'Options'],
    ic: 'listSel',
    custom: true,
    opts: [o3('a', '', 'Uno', 'One'), o3('b', '', 'Dos', 'Two'), o3('c', '', 'Tres', 'Three')],
    cmd: ['', '', ''],
  },
  cScene: { k: 'action', n: ['Escena o rutina', 'Scene or routine'], ic: 'sparkle', custom: true, cmd: [''] },
};

const REMOTES = {};

const HA_ACTIONS = W('HA_ACTIONS', []);

Object.assign(FN, {
  cReading: { k: 'info', sub: 'reading', n: ['Valor de un sensor', 'Sensor value'], ic: 'gauge', custom: true },
  cGraph: { k: 'info', sub: 'graph', n: ['Gráfica', 'Chart'], ic: 'chart', custom: true },
  cTitle: { k: 'info', sub: 'title', n: ['Título', 'Title'], ic: 'text' },
  cSep: { k: 'info', sub: 'sep', n: ['Separador', 'Divider'], ic: 'minus' },
  cSequence: { k: 'action', sub: 'seq', n: ['Secuencia', 'Sequence'], ic: 'playlist', custom: true, cmd: [''] },
  cBrand: { k: 'action', sub: 'brand', n: ['Botón de app', 'App button'], ic: 'apps', custom: true, cmd: [''] },
  colors: {
    k: 'pad',
    n: ['Botones de colores', 'Colour keys'],
    ic: 'palette',
    cmd: ['Red', 'Green', 'Yellow', 'Blue'],
  },
});

FN.media.cmd = ['Prev', 'Rew', 'Play/Pause', 'FF', 'Next'];

KIND_NAME.info = ['Información', 'Information', 'gauge'];

const KACC = {
  toggle: '#E5534B',
  action: '#5B8DEF',
  value: '#4F8FBF',
  rel: '#6F6BB8',
  options: '#9B6DFF',
  pad: '#2FB5A5',
  info: '#E89A2C',
};

const BRANDS = [
  ['films', ['Películas', 'Films'], '#E50914', 'P'],
  ['music', ['Música', 'Music'], '#1DB954', 'M'],
  ['videos', ['Videos', 'Videos'], '#FF3D2E', 'V'],
  ['news', ['Noticias', 'News'], '#2D6CDF', 'N'],
];

const FORMS = {
  toggle: [
    ['switch', ['Interruptor', 'Switch'], 'toggleIc'],
    ['lamp', ['Botón que se ilumina', 'Button that lights up'], 'bulb'],
    ['round', ['Botón redondo', 'Round button'], 'circle'],
    ['pill', ['Píldora con nombre', 'Pill with name'], 'pill'],
  ],
  action: [
    ['round', ['Botón redondo', 'Round button'], 'circle'],
    ['square', ['Botón cuadrado', 'Square button'], 'rounded'],
    ['pill', ['Píldora con nombre', 'Pill with name'], 'pill'],
    ['icon', ['Sólo el ícono', 'Icon only'], 'circleOff'],
  ],
  value: [
    ['swipe', ['Píldora para deslizar', 'Swipe pill'], 'swipeH'],
    ['fader', ['Barra gruesa', 'Thick bar'], 'fader'],
    ['stepper', ['−  valor  +', '−  value  +'], 'pm'],
    ['slider', ['Barra fina', 'Thin bar'], 'slider'],
    ['knob', ['Perilla', 'Knob'], 'knob'],
    ['steps', ['Escalones', 'Steps'], 'stepsIc'],
  ],
  rel: [
    ['rocker', ['Tecla doble + / −', 'Rocker key + / −'], 'rocker'],
    ['swipe', ['Píldora para deslizar', 'Swipe pill'], 'swipeH'],
    ['stepper', ['−  valor  +', '−  value  +'], 'pm'],
    ['split', ['Dos botones', 'Two buttons'], 'split'],
  ],
  options: [
    ['buttons', ['Botones', 'Buttons'], 'bars'],
    ['cycle', ['Un botón que pasa al siguiente', 'One button that cycles'], 'sync'],
    ['list', ['Lista', 'List'], 'listSel'],
    ['dropdown', ['Desplegable', 'Dropdown'], 'dropdown'],
  ],
  dpad: [
    ['cross', ['Cruz con OK', 'Cross with OK'], 'dpad'],
    ['touch', ['Panel para deslizar', 'Swipe pad'], 'touchpad'],
  ],
  media: [
    ['row', ['Tres botones', 'Three buttons'], 'horiz'],
    ['full', ['Cinco botones', 'Five buttons'], 'transport'],
    ['play', ['Sólo reproducir / pausa', 'Play / pause only'], 'play'],
  ],
  numpad: [['grid', ['Teclado', 'Keypad'], 'dialpad']],
  colors: [
    ['row', ['En fila', 'In a row'], 'horiz'],
    ['square', ['En cuadro', 'In a square'], 'grid4'],
  ],
  coverPad: [
    ['trio', ['Tres botones', 'Three buttons'], 'bars'],
    ['swipe', ['Píldora para deslizar', 'Swipe pill'], 'swipeV'],
  ],
  cReading: [
    ['card', ['Tarjeta', 'Card'], 'rounded'],
    ['big', ['Número grande', 'Big number'], 'number'],
    ['gauge', ['Medidor', 'Gauge'], 'gauge'],
  ],
  cGraph: [
    ['area', ['Línea y área', 'Line and area'], 'chart'],
    ['line', ['Sólo línea', 'Line only'], 'sparkLine'],
  ],
  cTitle: [['title', ['Título', 'Title'], 'text']],
  cSep: [['line', ['Línea', 'Line'], 'minus']],
};

const nSteps = f => (f.k === 'value' || f.k === 'rel' ? Math.round((f.max - f.min) / f.step) + 1 : 0);

const formsOf = (fnId, c) => {
  const f = c ? def(c) : FN[fnId];
  const all = f.k === 'pad' || f.k === 'info' ? FORMS[fnId] || FORMS.dpad : FORMS[f.k];
  return all
    .filter(
      x =>
        !c ||
        typeof isGroup !== 'function' ||
        !isGroup(c) ||
        (((x[0] !== 'cross' && x[0] !== 'touch') || keysOf(c).length === 5) &&
          (x[0] !== 'grid' || keysOf(c).length >= 6)),
    )
    .filter(
      x =>
        (x[0] !== 'steps' || nSteps(f) <= 8) &&
        (x[0] !== 'bars' || f.k === 'options' || nSteps(f) <= 10) &&
        (x[0] !== 'thermo' || f.u === '°') &&
        (x[0] !== 'window' || fnId === 'position'),
    );
};

const ORIENT = ['swipe', 'stepper', 'fader', 'slider', 'rocker', 'split', 'buttons', 'row', 'trio', 'steps'];

const ALWAYS_SWIPE = ['swipe', 'fader', 'slider', 'knob', 'touch'];

const CAN_SWIPE = ['stepper', 'rocker', 'split', 'cycle', 'steps', ...ALWAYS_SWIPE];

const SQUARE = ['round', 'lamp', 'icon', 'play', 'knob', 'cross', 'touch', 'gauge', 'pop'];

const ZP = { panel: { s: 0.85, m: 1, l: 1.2 }, plan: { s: 0.6, m: 0.72, l: 0.86, xl: 1 } };

const ctlName = c => c.name || T(...FN[c.fn].n);

const optsOf = f => f.opts || [];

const stepsOf = (fnId, c) => {
  const f = c ? def(c) : FN[fnId];
  if (f.k === 'toggle') return [T('Prender / apagar', 'On / off')];
  if (f.k === 'value' || f.k === 'rel') {
    const by = c?.sendBy || 'updown';
    if (by === 'advance') return [T('Pasa al siguiente', 'Goes to the next')];
    if (by === 'level') return Array.from({ length: Math.min(24, nSteps(f)) }, (_, i) => fmtV(f, f.min + i * f.step));
    return [T('Sube', 'Up'), T('Baja', 'Down')];
  }
  if (f.k === 'options') return (c?.opts || optsOf(f)).map(o => (o.label != null ? o.label : T(...o[2])));
  if (fnId === 'dpad') return ['↑', '↓', '←', '→', 'OK'];
  if (fnId === 'media') return ['⏮', '⏪', '⏯', '⏩', '⏭'];
  if (fnId === 'colors') return [T('Rojo', 'Red'), T('Verde', 'Green'), T('Amarillo', 'Yellow'), T('Azul', 'Blue')];
  if (fnId === 'coverPad') return [T('Abrir', 'Open'), T('Parar', 'Stop'), T('Cerrar', 'Close')];
  if (fnId === 'numpad') return ['0–9'];
  return [T(...f.n)];
};

const pctOf = (f, v) => Math.max(0, Math.min(1, (v - f.min) / (f.max - f.min || 1)));

const countOf = c => {
  if (FN[c.fn].k === 'pad' && typeof keysOf === 'function' && !['programs', 'presets'].includes(FN[c.fn].sub))
    return keysOf(c).length;
  const f = def(c);
  return c.opts ? c.opts.length : f.opts ? f.opts.length : nSteps(f) || 5;
};

const pfx = {
  onPointerDown: e => pressOn(e.currentTarget),
  onPointerUp: e => pressOff(e.currentTarget),
  onPointerLeave: e => e.currentTarget.classList.remove('down'),
};

const firstReadKey = kind => Object.keys(READ).find(k => READ[k].kind === kind) || Object.keys(READ)[0];

const UNIT8 = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] };

const G = (x, y, w, h) => ({ grid: { x, y, w, h } });

const fromTemplate = (kind, half, entities) => buildDesign(kind, 'full', half, entities);

const valsFor = ctls =>
  Object.fromEntries(
    ctls.map(c => {
      const f = def(c);
      return [
        c.id,
        f.k === 'value' || f.k === 'rel'
          ? (f.def ?? f.min)
          : f.k === 'toggle'
            ? c.fn === 'power' || c.fn === 'clean' || c.fn === 'lightOn'
            : f.k === 'options'
              ? 0
              : null,
      ];
    }),
  );

const DESIGN_DEF = [
  [
    'classic',
    ['Clásico', 'Classic'],
    ['Como el control de verdad: sólo botones.', 'Like the real remote: buttons only.'],
    'push',
  ],
  [
    'modern',
    ['Moderno', 'Modern'],
    ['Una pieza grande para deslizar y las opciones a la vista.', 'One big piece to slide and the options in sight.'],
    'slider',
  ],
  [
    'full',
    ['Completo', 'Complete'],
    ['Moderno, más valores de sensores y gráficas.', 'Modern, plus sensor values and charts.'],
    'chart',
  ],
];

const IT = { look: { show: 'iconText' } };

const PW = { panel: { form: 'round' }, plan: { on: true, form: 'round', at: 'w' } };

const TEMPLATE_D = {
  ac: {
    full: [
      ['cReading', { ...G(0, 0, 3, 1), panel: { form: 'display' }, info: { src: 'temp' } }],
      ['power', { ...G(3, 0, 1, 1), ...PW }],
      ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
      ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
      ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
      ['timer', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
      ['eco', { ...G(0, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['swing', { ...G(1, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['sleep', { ...G(2, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['turbo', { ...G(3, 6, 1, 1), ...IT, panel: { form: 'round' } }],
      ['cGraph', { ...G(0, 7, 4, 2), info: { src: 'power', period: '24h' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['eco', { ...G(1, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['swing', { ...G(2, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['sleep', { ...G(3, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
      ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
      ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
      ['timer', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
    ],
  },
  tv: {
    full: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['source', { ...G(1, 0, 3, 1), look: { show: 'text' }, panel: { form: 'segment' } }],
      ['dpad', { ...G(0, 1, 3, 3), panel: { form: 'cross' } }],
      ['back', { ...G(3, 1, 1, 1), panel: { form: 'round' } }],
      ['home', { ...G(3, 2, 1, 1), panel: { form: 'round' } }],
      ['menu', { ...G(3, 3, 1, 1), panel: { form: 'round' } }],
      [
        'volume',
        {
          ...G(0, 4, 1, 2),
          open: true,
          panel: { form: 'rocker', o: 'v' },
          plan: { on: true, form: 'rocker', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['media', { ...G(1, 4, 2, 1), panel: { form: 'row' } }],
      ['channel', { ...G(3, 4, 1, 2), panel: { form: 'rocker', o: 'v' } }],
      ['mute', { ...G(1, 5, 1, 1), panel: { form: 'round' } }],
      ['colors', { ...G(2, 5, 1, 1), panel: { form: 'square' } }],
      ['cGraph', { ...G(0, 6, 4, 2), info: { src: 'tvPower', period: '7d' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['source', { ...G(1, 0, 3, 1), look: { show: 'text' }, panel: { form: 'segment' } }],
      ['dpad', { ...G(0, 1, 3, 3), panel: { form: 'touch' } }],
      ['back', { ...G(3, 1, 1, 1), panel: { form: 'round' } }],
      ['home', { ...G(3, 2, 1, 1), panel: { form: 'round' } }],
      ['menu', { ...G(3, 3, 1, 1), panel: { form: 'round' } }],
      [
        'volume',
        {
          ...G(0, 4, 1, 2),
          open: true,
          panel: { form: 'rocker', o: 'v' },
          plan: { on: true, form: 'rocker', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['media', { ...G(1, 4, 2, 1), panel: { form: 'row' } }],
      ['channel', { ...G(3, 4, 1, 2), panel: { form: 'rocker', o: 'v' } }],
      ['mute', { ...G(1, 5, 1, 1), panel: { form: 'round' } }],
      ['colors', { ...G(2, 5, 1, 1), panel: { form: 'square' } }],
    ],
  },
  light: {
    full: [
      ['power', { ...G(0, 0, 2, 1), panel: { form: 'switch' } }],
      ['cReading', { ...G(2, 0, 2, 1), info: { src: 'lPower' } }],
      [
        'bright',
        {
          ...G(0, 1, 4, 2),
          open: true,
          panel: { form: 'fader', o: 'h' },
          plan: { on: true, form: 'fader', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['ct', { ...G(0, 3, 4, 1), panel: { form: 'slider' } }],
      ['color', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
      ['scene', { ...G(0, 5, 4, 1), look: { show: 'text' }, panel: { form: 'segment' } }],
      ['cGraph', { ...G(0, 6, 4, 2), info: { src: 'lPower', period: '7d' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 2, 1), panel: { form: 'switch' } }],
      ['ct', { ...G(2, 0, 2, 1), panel: { form: 'slider' } }],
      [
        'bright',
        {
          ...G(0, 1, 4, 2),
          open: true,
          panel: { form: 'fader', o: 'h' },
          plan: { on: true, form: 'fader', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['color', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
      ['scene', { ...G(0, 4, 4, 1), look: { show: 'text' }, panel: { form: 'segment' } }],
    ],
  },
  fan: {
    full: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['speed', { ...G(1, 0, 3, 1), open: true, panel: { form: 'bars' }, plan: { on: true, form: 'swipe', at: 's' } }],
      ['fanMode', { ...G(0, 1, 4, 1), panel: { form: 'segment' } }],
      ['oscillate', { ...G(0, 2, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['direction', { ...G(1, 2, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['timer', { ...G(2, 2, 2, 1), panel: { form: 'bars' } }],
      ['cGraph', { ...G(0, 3, 4, 2), info: { src: 'fPower', period: '24h' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['speed', { ...G(1, 0, 3, 1), open: true, panel: { form: 'bars' }, plan: { on: true, form: 'swipe', at: 's' } }],
      ['fanMode', { ...G(0, 1, 4, 1), panel: { form: 'segment' } }],
      ['oscillate', { ...G(0, 2, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['direction', { ...G(1, 2, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['timer', { ...G(2, 2, 2, 1), panel: { form: 'bars' } }],
    ],
  },
  robot: {
    full: [
      ['clean', { ...G(0, 0, 2, 1), panel: { form: 'pill' }, plan: { on: true, form: 'round', at: 'ne' } }],
      [
        'dock',
        {
          ...G(2, 0, 2, 1),
          open: true,
          panel: { form: 'pill' },
          plan: { on: true, form: 'round', size: 's', at: 'se' },
        },
      ],
      ['cReading', { ...G(0, 1, 2, 2), panel: { form: 'gauge' }, info: { src: 'battery' } }],
      ['spot', { ...G(2, 1, 1, 1), ...IT, panel: { form: 'round' } }],
      ['locate', { ...G(3, 1, 1, 1), ...IT, panel: { form: 'round' } }],
      ['cReading', { ...G(2, 2, 2, 1), info: { src: 'area' } }],
      ['rooms', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
      ['suction', { ...G(0, 4, 4, 1), panel: { form: 'bars' } }],
    ],
    modern: [
      ['clean', { ...G(0, 0, 2, 1), panel: { form: 'pill' }, plan: { on: true, form: 'round', at: 'ne' } }],
      [
        'dock',
        {
          ...G(2, 0, 2, 1),
          open: true,
          panel: { form: 'pill' },
          plan: { on: true, form: 'round', size: 's', at: 'se' },
        },
      ],
      ['spot', { ...G(0, 1, 1, 1), ...IT, panel: { form: 'round' } }],
      ['locate', { ...G(1, 1, 1, 1), ...IT, panel: { form: 'round' } }],
      ['suction', { ...G(2, 1, 2, 1), panel: { form: 'bars' } }],
      ['rooms', { ...G(0, 2, 4, 1), panel: { form: 'segment' } }],
    ],
  },
  cover: {
    full: [
      ['coverPad', { ...G(0, 0, 3, 1), panel: { form: 'trio', o: 'h' }, plan: { on: false, form: 'trio', o: 'v' } }],
      ['favorite', { ...G(3, 0, 1, 1), ...IT, panel: { form: 'round' } }],
      [
        'position',
        {
          ...G(0, 1, 4, 3),
          open: true,
          panel: { form: 'window' },
          plan: { on: true, form: 'fader', o: 'v', size: 's', at: 'w' },
        },
      ],
      ['tilt', { ...G(0, 4, 4, 1), panel: { form: 'slider' } }],
      ['cGraph', { ...G(0, 5, 4, 2), info: { src: 'cpos', period: '7d' } }],
    ],
    modern: [
      ['coverPad', { ...G(0, 0, 3, 1), panel: { form: 'trio', o: 'h' }, plan: { on: false, form: 'trio', o: 'v' } }],
      ['favorite', { ...G(3, 0, 1, 1), ...IT, panel: { form: 'round' } }],
      [
        'position',
        {
          ...G(0, 1, 4, 3),
          open: true,
          panel: { form: 'window' },
          plan: { on: true, form: 'fader', o: 'v', size: 's', at: 'w' },
        },
      ],
      ['tilt', { ...G(0, 4, 4, 1), panel: { form: 'slider' } }],
    ],
  },
};

const CMD_ES = {
  Power: 'Encender / apagar',
  'Temp +': 'Temperatura +',
  'Temp −': 'Temperatura −',
  Cool: 'Frío',
  Heat: 'Calor',
  Dry: 'Seco',
  'Fan only': 'Sólo ventilar',
  Auto: 'Automático',
  'Fan auto': 'Ventilación automática',
  'Fan low': 'Ventilación baja',
  'Fan mid': 'Ventilación media',
  'Fan high': 'Ventilación alta',
  Swing: 'Oscilar',
  Eco: 'Eco',
  Turbo: 'Turbo',
  Sleep: 'Dormir',
  Timer: 'Temporizador',
  'Vol +': 'Volumen +',
  'Vol −': 'Volumen −',
  Mute: 'Silencio',
  'Ch +': 'Canal +',
  'Ch −': 'Canal −',
  Up: 'Arriba',
  Down: 'Abajo',
  Left: 'Izquierda',
  Right: 'Derecha',
  Back: 'Volver',
  Home: 'Inicio',
  Menu: 'Menú',
  Prev: 'Anterior',
  Rew: 'Retroceder',
  'Play/Pause': 'Reproducir / pausa',
  FF: 'Adelantar',
  Next: 'Siguiente',
  Red: 'Rojo',
  Green: 'Verde',
  Yellow: 'Amarillo',
  Blue: 'Azul',
  '0–9': 'Números 0 a 9',
  'Speed +': 'Velocidad +',
  'Speed −': 'Velocidad −',
  Oscillate: 'Girar',
  Mode: 'Modo',
  Direction: 'Invierno / verano',
  Light: 'Luz',
  Open: 'Abrir',
  Stop: 'Parar',
  Close: 'Cerrar',
  My: 'Favorita',
  'Tilt +': 'Inclinar +',
  'Tilt −': 'Inclinar −',
  Brighter: 'Más brillo',
  Dimmer: 'Menos brillo',
  Warmer: 'Más cálida',
  Cooler: 'Más fría',
  Start: 'Empezar',
  Pause: 'Pausa',
  Dock: 'A la base',
  Spot: 'Puntual',
  Locate: 'Encontrar',
  Quiet: 'Silencio',
  Standard: 'Normal',
  Max: 'Máximo',
  All: 'Todo',
  ...W('CMD_ES', {}),
  ...W('CMD_ES.1754', {}),
};

const cmdLabel = cm => (LANG === 'es' ? CMD_ES[cm] || cm : cm);

const rNum = (es, enN, srcEs, srcEn, v, u, min, max, icon) => ({
  n: [es, enN],
  src: [srcEs, srcEn],
  v,
  u,
  kind: 'num',
  min,
  max,
  icon,
});

const rEnum = (es, enN, srcEs, srcEn, v, opts, icon) => ({
  n: [es, enN],
  src: [srcEs, srcEn],
  v,
  kind: 'enum',
  opts,
  icon,
});

const KINDS = {
  ac: {
    icon: 'ac',
    read: {
      temp: rNum('Temperatura', 'Temperature', '', '', null, '°C', 16, 30, 'thermo'),
      hum: rNum('Humedad', 'Humidity', '', '', null, '%', 0, 100, 'water'),
      power: rNum('Consumo', 'Power', '', '', null, 'W', 0, 3000, 'flash'),
      hvac: rEnum('Estado', 'State', '', '', null, ['cool', 'heat', 'dry', 'fan_only', 'off'], 'ac'),
    },
    data: [
      {
        id: 'd1',
        show: 'ring',
        src: 'temp',
        open: true,
        colorMode: 'ranges',
        color: '#4F7A5A',
        empty: '#E3E7E1',
        min: 16,
        max: 30,
        width: 'm',
        ranges: [
          { from: 16, to: 20, color: '#4F8FBF' },
          { from: 20, to: 25, color: '#3F8F5F' },
          { from: 25, to: 30, color: '#D98B1F' },
        ],
      },
      { id: 'd2', show: 'text', src: 'temp', pos: 'c', size: 'm', color: '#1F2A24' },
      {
        id: 'd3',
        show: 'led',
        src: 'hvac',
        pos: 'ne',
        colorMode: 'state',
        color: '#9AA59F',
        states: { cool: '#4F8FBF', heat: '#D98B1F', dry: '#3E9C9C', fan_only: '#7FA37A', off: '#9AA59F' },
      },
      {
        id: 'd4',
        show: 'text',
        src: 'hum',
        pos: 's',
        icon: 'water',
        size: 's',
        colorMode: 'ranges',
        color: '#5F6E66',
        ranges: [{ from: 60, to: 100, color: '#3F7FBF' }],
      },
    ],
  },
  tv: {
    icon: 'tv',
    read: {
      tvState: rEnum('Estado', 'State', '', '', null, ['on', 'standby', 'off'], 'tv'),
      vol: rNum('Volumen', 'Volume', '', '', null, '%', 0, 100, 'volume'),
      input: rEnum('Entrada', 'Input', '', '', null, ['tv', 'hdmi1', 'hdmi2', 'apps'], 'input'),
      tvPower: rNum('Consumo', 'Power', '', '', null, 'W', 0, 300, 'flash'),
    },
    data: [
      {
        id: 'd1',
        show: 'led',
        src: 'tvState',
        pos: 'ne',
        open: true,
        colorMode: 'state',
        states: { on: '#3F8F5F', standby: '#D98B1F', off: '#9AA59F' },
      },
      { id: 'd2', show: 'text', src: 'input', pos: 's', size: 's', color: '#5F6E66' },
      { id: 'd3', show: 'badge', src: 'vol', pos: 'sw', color: '#6F6BB8' },
    ],
  },
  light: {
    icon: 'bulb',
    read: {
      lState: rEnum('Estado', 'State', '', '', null, ['on', 'off'], 'bulb'),
      bri: rNum('Brillo', 'Brightness', '', '', null, '%', 0, 100, 'sun'),
      kelvin: rNum('Tono', 'Warmth', '', '', null, 'K', 2700, 6500, 'thermo'),
      lPower: rNum('Consumo', 'Power', '', '', null, 'W', 0, 60, 'flash'),
    },
    data: [
      {
        id: 'd1',
        show: 'ring',
        src: 'bri',
        open: true,
        colorMode: 'fixed',
        color: '#E9A23B',
        empty: '#EFE7D6',
        min: 0,
        max: 100,
        width: 's',
      },
      {
        id: 'd2',
        show: 'iconColor',
        src: 'lState',
        colorMode: 'state',
        color: '#9AA59F',
        states: { on: '#C98A12', off: '#9AA59F' },
      },
      { id: 'd3', show: 'text', src: 'bri', pos: 's', size: 's', color: '#5F6E66' },
    ],
  },
  fan: {
    icon: 'fan',
    read: {
      fState: rEnum('Estado', 'State', '', '', null, ['on', 'off'], 'fan'),
      speed: rNum('Velocidad', 'Speed', '', '', null, '', 1, 5, 'fan'),
      fPower: rNum('Consumo', 'Power', '', '', null, 'W', 0, 80, 'flash'),
    },
    data: [
      { id: 'd1', show: 'badge', src: 'speed', pos: 'ne', open: true, color: '#3E9C9C' },
      {
        id: 'd2',
        show: 'iconColor',
        src: 'fState',
        colorMode: 'state',
        color: '#9AA59F',
        states: { on: '#3E9C9C', off: '#9AA59F' },
      },
    ],
  },
  robot: {
    icon: 'robot',
    read: {
      rState: rEnum('Estado', 'State', '', '', null, ['docked', 'cleaning', 'returning', 'paused', 'error'], 'robot'),
      battery: rNum('Batería', 'Battery', '', '', null, '%', 0, 100, 'battery'),
      area: rNum('Limpiado', 'Cleaned', '', '', null, 'm²', 0, 80, 'rooms'),
    },
    data: [
      {
        id: 'd1',
        show: 'ring',
        src: 'battery',
        open: true,
        colorMode: 'ranges',
        color: '#3F8F5F',
        empty: '#E3E7E1',
        min: 0,
        max: 100,
        width: 'm',
        ranges: [
          { from: 0, to: 20, color: '#D0453A' },
          { from: 20, to: 40, color: '#D98B1F' },
        ],
      },
      {
        id: 'd2',
        show: 'led',
        src: 'rState',
        pos: 'ne',
        colorMode: 'state',
        color: '#9AA59F',
        states: { docked: '#9AA59F', cleaning: '#3F8F5F', returning: '#4F8FBF', paused: '#D98B1F', error: '#D0453A' },
      },
      { id: 'd3', show: 'text', src: 'area', pos: 's', size: 's', icon: 'rooms', color: '#5F6E66' },
    ],
  },
  cover: {
    icon: 'curtain',
    read: {
      cState: rEnum('Estado', 'State', '', '', null, ['open', 'closed', 'opening', 'closing'], 'curtain'),
      cpos: rNum('Posición', 'Position', '', '', null, '%', 0, 100, 'curtain'),
    },
    data: [
      {
        id: 'd1',
        show: 'fill',
        src: 'cpos',
        open: true,
        from: 't',
        invert: true,
        colorMode: 'fixed',
        color: '#7C8F9E',
        min: 0,
        max: 100,
      },
      { id: 'd2', show: 'text', src: 'cpos', pos: 's', size: 's', color: '#5F6E66' },
    ],
  },
};

STATE_NAME.auto = ['Automático', 'Auto'];

const STATE_ACT = {
  cool: ['Enfriando', 'Cooling'],
  heat: ['Calentando', 'Heating'],
  dry: ['Secando', 'Drying'],
  fan_only: ['Ventilando', 'Fan only'],
  auto: ['Automático', 'Auto'],
  off: ['Apagado', 'Off'],
};

FN.favorite.n = ['Favorita', 'Favourite'];

FN.direction.labOn = ['Invierno', 'Winter'];

FN.direction.labOff = ['Verano', 'Summer'];

FN.acMode.colors = { cool: '#4F8FBF', heat: '#E07B39', dry: '#3E9C9C', fan: '#7FA37A', auto: '#8E6FD8' };

FORMS.value.push(
  ['thermo', ['Termostato', 'Thermostat'], 'thermoDial'],
  ['bars', ['Barras de nivel', 'Level bars'], 'levelIc'],
  ['window', ['Ventana', 'Window'], 'windowIc'],
);

FORMS.options.splice(
  0,
  0,
  ['segment', ['Segmentos', 'Segments'], 'segIc'],
  ['bars', ['Barras de nivel', 'Level bars'], 'levelIc'],
);

FORMS.cReading.push(['display', ['Pantalla', 'Display'], 'dispIc']);

const eqMock = e => {
  const room = homeModel().equipmentSpace(e);
  return { id: e.id, name: [e.name, e.name], model: e.model, room: [room, room], tx: e.tx, rx: e.rx, on: e.on };
};

const mics19 = () => homeModel().microphones().map(eqMock);

const withPlace = (what, room) => [what, T(...room)].filter(Boolean).join(' · ');

const placeOrNone = at => (at ? [at, at] : ['Sin espacio', 'No space']);

const readingsText = (entity, kindName) => {
  const n = homeModel().entityReadings(entity).length;
  const word = n === 1 ? ['lectura', 'reading'] : ['lecturas', 'readings'];
  return kindName
    ? [`${kindName[0]} · ${n} ${word[0]}`, `${kindName[1]} · ${n} ${word[1]}`]
    : [`${n} ${word[0]}`, `${n} ${word[1]}`];
};

const ADDABLE_DOMAINS = [
  'climate',
  'humidifier',
  'media_player',
  'remote',
  'light',
  'fan',
  'vacuum',
  'cover',
  'switch',
  'sensor',
  'binary_sensor',
  'device_tracker',
  'lock',
  'water_heater',
  'valve',
];
const DOMAIN_ICON = {
  switch: 'power',
  sensor: 'gauge',
  binary_sensor: 'door',
  device_tracker: 'router',
  lock: 'lock',
  water_heater: 'water',
  valve: 'water',
};

const haAddable = () => {
  const m = homeModel();
  const on = new Set(m.symbols().flatMap(s => s.entities || []));
  const groups = new Map(m.home().spaces.map(sp => [sp.name, []]));
  for (const id of Object.keys(m.ha().states || {})) {
    const dom = id.split('.')[0];
    if (!ADDABLE_DOMAINS.includes(dom)) continue;
    const kind = Object.keys(DEVICE_DOMAINS).find(k => DEVICE_DOMAINS[k].includes(dom));
    const at = m.entityPlace(id);
    if (!groups.has(at)) groups.set(at, []);
    groups
      .get(at)
      .push([id, [devName(id), devName(id)], kind ? KINDS[kind].icon : DOMAIN_ICON[dom] || 'link', dom, on.has(id)]);
  }
  const none = groups.get('') || [];
  groups.delete('');
  return [...groups, ['', none]].filter(([, l]) => l.length);
};

const CONFIRM = W('CONFIRM', {});

Object.assign(FN, {
  sendState: {
    k: 'action',
    n: ['Reenviar', 'Resend'],
    ic: 'sendState',
    cmd: ['@state'],
    ha: 'climate · estado completo',
    acc: '#2D6CDF',
  },
  ambilight: { k: 'action', n: ['Ambilight', 'Ambilight'], ic: 'ambi', cmd: ['Ambilight'], ha: 'remote.send_command' },
  sources: { k: 'action', n: ['Fuentes', 'Sources'], ic: 'input', cmd: ['Sources'], ha: 'remote.send_command' },
  guide: { k: 'action', n: ['Guía', 'TV guide'], ic: 'guide', cmd: ['TV Guide'], ha: 'remote.send_command' },
  tvInfo: { k: 'action', n: ['Info', 'Info'], ic: 'tvInfo', cmd: ['Info'], ha: 'remote.send_command' },
  exit: { k: 'action', n: ['Salir', 'Exit'], ic: 'exitIc', cmd: ['Exit'], ha: 'remote.send_command' },
  lightOn: { k: 'toggle', n: ['Luz', 'Light'], ic: 'bulb', cmd: ['Light'], ha: 'light.toggle', acc: '#E9A23B' },
  programs: {
    k: 'pad',
    sub: 'programs',
    n: ['Rutinas', 'Routines'],
    ic: 'routine',
    cmd: [],
    ha: 'button.press · rutinas de Roborock',
  },
  mopLevel: {
    k: 'options',
    n: ['Trapeado', 'Mopping'],
    ic: 'mop',
    opts: [
      o3('0', '', 'Sin trapear', 'Off'),
      o3('low', '', 'Suave', 'Mild'),
      o3('mid', '', 'Medio', 'Moderate'),
      o3('high', '', 'Intenso', 'Intense'),
    ],
    cmd: ['Mop off', 'Mop mild', 'Mop moderate', 'Mop intense'],
    ha: 'select.mop_intensity',
  },
  cMore: { k: 'pad', sub: 'more', n: ['Más botones', 'More buttons'], ic: 'dots', custom: true, cmd: [] },
});

FN.clean.n = ['Limpiar / pausa', 'Clean / pause'];

FN.suction.opts = [
  o3('quiet', '', 'Silencio', 'Quiet'),
  o3('std', '', 'Equilibrado', 'Balanced'),
  o3('turbo', '', 'Turbo', 'Turbo'),
  o3('max', '', 'Máximo', 'Max'),
];

FORMS.numpad.push(['pop', ['Botón «123» que abre los números', '«123» button that opens the numbers'], 'dialpad']);

FORMS.cMore = [['round', ['Botón «más»', '«More» button'], 'dots']];

FORMS.programs = [
  ['cards', ['Tarjetas', 'Cards'], 'grid4'],
  ['list', ['Lista', 'List'], 'listSel'],
];

BRANDS.push(
  ['netflix', ['Netflix', 'Netflix'], '#E50914', 'NETFLIX', 'nf'],
  ['youtube', ['YouTube', 'YouTube'], '#FF0000', 'YouTube', 'yt'],
  ['prime', ['Prime Video', 'Prime Video'], '#1A98FF', 'prime video', 'pv'],
  ['apps', ['Apps', 'Apps'], '#3A3F44', '', 'grid'],
);

Object.assign(CMD_ES, {
  Ambilight: 'Ambilight',
  'Prime Video': 'Prime Video',
  YouTube: 'YouTube',
  Netflix: 'Netflix',
  Apps: 'Apps',
  Sources: 'Fuentes',
  'TV Guide': 'Guía',
  Info: 'Info',
  Play: 'Reproducir',
  Pause: 'Pausa',
  Exit: 'Salir',
  AD: 'Audiodescripción',
  Settings: 'Ajustes',
  'Mop off': 'Sin trapear',
  'Mop mild': 'Trapeado suave',
  'Mop moderate': 'Trapeado medio',
  'Mop intense': 'Trapeado intenso',
});

DESIGN_DEF[1][2] = [
  'Una pieza grande para deslizar y las opciones a la vista.',
  'One big piece to slide and the options in sight.',
];

DESIGN_DEF[2][1] = ['Avanzado', 'Advanced'];

DESIGN_DEF[2][2] = [
  'Otra idea del mismo control: datos, gráficas y lo poco usado a un toque.',
  'Another take on the same remote: data, charts, and rarely used keys one tap away.',
];

const DESIGN_CANVAS = { tv: { classic: { cols: 6, cell: 46, gap: 6 } } };

const designCanvas = (kind, id) => ({ cols: 4, cell: 0, gap: 8, ...((DESIGN_CANVAS[kind] || {})[id] || {}) });

const BR = (brand, cm, x, y, w = 1, h = 1) => [
  'cBrand',
  { ...G(x, y, w, h), brand, cmds: [cm], name: cm, panel: { form: 'square' } },
];

const PHILIPS_MORE = [
  ['guide', 'TV Guide'],
  ['tvInfo', 'Info'],
  ['exitIc', 'Exit'],
  ['pause', 'Pause'],
  ['stopSq', 'Stop'],
  ['adIc', 'AD'],
  ['gear', 'Settings'],
  ['#E5534B', 'Red'],
  ['#3FA34D', 'Green'],
  ['#E8B623', 'Yellow'],
  ['#3D7BE0', 'Blue'],
];

const PROGS = W('PROGS', []);

Object.assign(TEMPLATE_D, {
  ac: {
    full: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['cReading', { ...G(1, 0, 2, 1), panel: { form: 'display' }, info: { src: 'temp' } }],
      ['sendState', { ...G(3, 0, 1, 1), panel: { form: 'round' } }],
      ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
      ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
      ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
      ['timer', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
      ['eco', { ...G(0, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['swing', { ...G(1, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['sleep', { ...G(2, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['turbo', { ...G(3, 6, 1, 1), ...IT, panel: { form: 'round' } }],
      ['cGraph', { ...G(0, 7, 4, 2), info: { src: 'power', period: '24h' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['eco', { ...G(1, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['swing', { ...G(2, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['sleep', { ...G(3, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
      ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
      ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
      ['timer', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
      ['sendState', { ...G(1, 6, 2, 1), panel: { form: 'pill' } }],
    ],
  },
  tv: {
    classic: [
      ['power', { ...G(2, 0, 2, 1), ...PW }],
      ['ambilight', { ...G(2, 1, 2, 1), look: { show: 'text' }, panel: { form: 'pill' } }],
      BR('prime', 'Prime Video', 0, 2, 3),
      BR('youtube', 'YouTube', 3, 2, 3),
      BR('netflix', 'Netflix', 0, 3, 3),
      BR('apps', 'Apps', 3, 3, 3),
      ['sources', { ...G(0, 4, 2, 1), panel: { form: 'round' } }],
      ['guide', { ...G(2, 4, 2, 1), panel: { form: 'round' } }],
      ['tvInfo', { ...G(4, 4, 2, 1), panel: { form: 'round' } }],
      ['dpad', { ...G(0, 5, 6, 3), panel: { form: 'cross' } }],
      ['back', { ...G(0, 8, 2, 1), panel: { form: 'round' } }],
      ['home', { ...G(4, 8, 2, 1), panel: { form: 'round' } }],
      [
        'media',
        {
          ...G(0, 9, 6, 1),
          mkeys: [
            ['rew', 'Rew'],
            ['play', 'Play'],
            ['ff', 'FF'],
          ],
          cmds: ['Rew', 'Play', 'FF'],
          panel: { form: 'row' },
        },
      ],
      ['menu', { ...G(0, 10, 2, 1), panel: { form: 'round' } }],
      [
        'media',
        {
          ...G(2, 10, 4, 1),
          mkeys: [
            ['pause', 'Pause'],
            ['stopSq', 'Stop'],
          ],
          cmds: ['Pause', 'Stop'],
          panel: { form: 'row' },
        },
      ],
      ['colors', { ...G(0, 11, 6, 1), panel: { form: 'row' } }],
      [
        'volume',
        {
          ...G(0, 12, 2, 3),
          open: true,
          panel: { form: 'rocker', o: 'v' },
          plan: { on: true, form: 'rocker', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['exit', { ...G(2, 12, 2, 1), panel: { form: 'round' } }],
      ['mute', { ...G(2, 14, 2, 1), panel: { form: 'round' } }],
      ['channel', { ...G(4, 12, 2, 3), panel: { form: 'rocker', o: 'v' } }],
      [
        'numpad',
        { ...G(0, 15, 6, 4), corners: ['AD', 'Settings'], cmds: ['0–9', 'AD', 'Settings'], panel: { form: 'grid' } },
      ],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['ambilight', { ...G(1, 0, 1, 1), panel: { form: 'round' } }],
      ['sources', { ...G(2, 0, 1, 1), panel: { form: 'round' } }],
      ['guide', { ...G(3, 0, 1, 1), panel: { form: 'round' } }],
      BR('netflix', 'Netflix', 0, 1),
      BR('youtube', 'YouTube', 1, 1),
      BR('prime', 'Prime Video', 2, 1),
      BR('apps', 'Apps', 3, 1),
      ['dpad', { ...G(0, 2, 3, 3), panel: { form: 'touch' } }],
      ['back', { ...G(3, 2, 1, 1), panel: { form: 'round' } }],
      ['home', { ...G(3, 3, 1, 1), panel: { form: 'round' } }],
      ['menu', { ...G(3, 4, 1, 1), panel: { form: 'round' } }],
      [
        'volume',
        {
          ...G(0, 5, 1, 2),
          open: true,
          panel: { form: 'rocker', o: 'v' },
          plan: { on: true, form: 'rocker', o: 'v', size: 's', at: 'e' },
        },
      ],
      [
        'media',
        {
          ...G(1, 5, 2, 1),
          mkeys: [
            ['rew', 'Rew'],
            ['play', 'Play'],
            ['pause', 'Pause'],
            ['ff', 'FF'],
          ],
          cmds: ['Rew', 'Play', 'Pause', 'FF'],
          panel: { form: 'row' },
        },
      ],
      ['channel', { ...G(3, 5, 1, 2), panel: { form: 'rocker', o: 'v' } }],
      ['mute', { ...G(1, 6, 1, 1), panel: { form: 'round' } }],
      [
        'numpad',
        { ...G(2, 6, 1, 1), corners: ['AD', 'Settings'], cmds: ['0–9', 'AD', 'Settings'], panel: { form: 'pop' } },
      ],
      ['tvInfo', { ...G(0, 7, 1, 1), panel: { form: 'round' } }],
      ['exit', { ...G(1, 7, 1, 1), panel: { form: 'round' } }],
      ['colors', { ...G(2, 7, 1, 1), panel: { form: 'square' } }],
      [
        'cMore',
        {
          ...G(3, 7, 1, 1),
          more: [
            ['stopSq', 'Stop'],
            ['adIc', 'AD'],
            ['gear', 'Settings'],
          ],
          cmds: ['Stop', 'AD', 'Settings'],
        },
      ],
    ],
    full: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['cReading', { ...G(1, 0, 2, 1), panel: { form: 'display' }, info: { src: 'input' } }],
      ['ambilight', { ...G(3, 0, 1, 1), panel: { form: 'round' } }],
      BR('netflix', 'Netflix', 0, 1, 2),
      BR('youtube', 'YouTube', 2, 1, 2),
      BR('prime', 'Prime Video', 0, 2, 2),
      BR('apps', 'Apps', 2, 2, 2),
      ['dpad', { ...G(0, 3, 4, 3), panel: { form: 'touch' } }],
      ['back', { ...G(0, 6, 1, 1), panel: { form: 'round' } }],
      ['home', { ...G(1, 6, 1, 1), panel: { form: 'round' } }],
      ['menu', { ...G(2, 6, 1, 1), panel: { form: 'round' } }],
      ['sources', { ...G(3, 6, 1, 1), panel: { form: 'round' } }],
      [
        'volume',
        {
          ...G(0, 7, 3, 1),
          open: true,
          panel: { form: 'swipe', o: 'h' },
          plan: { on: true, form: 'rocker', o: 'v', size: 's', at: 'e' },
        },
      ],
      ['mute', { ...G(3, 7, 1, 1), panel: { form: 'round' } }],
      ['channel', { ...G(0, 8, 2, 1), panel: { form: 'rocker', o: 'h' } }],
      [
        'numpad',
        { ...G(2, 8, 1, 1), corners: ['AD', 'Settings'], cmds: ['0–9', 'AD', 'Settings'], panel: { form: 'pop' } },
      ],
      ['cMore', { ...G(3, 8, 1, 1), more: PHILIPS_MORE, cmds: PHILIPS_MORE.map(x => x[1]) }],
      [
        'media',
        {
          ...G(0, 9, 4, 1),
          mkeys: [
            ['rew', 'Rew'],
            ['play', 'Play'],
            ['pause', 'Pause'],
            ['ff', 'FF'],
          ],
          cmds: ['Rew', 'Play', 'Pause', 'FF'],
          panel: { form: 'row' },
        },
      ],
      ['cGraph', { ...G(0, 10, 4, 2), info: { src: 'tvPower', period: '7d' } }],
    ],
  },
  fan: {
    full: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['speed', { ...G(1, 0, 3, 1), open: true, panel: { form: 'bars' }, plan: { on: true, form: 'swipe', at: 's' } }],
      [
        'lightOn',
        {
          ...G(0, 1, 1, 1),
          src: '',
          look: { accent: '#E9A23B' },
          panel: { form: 'lamp' },
          plan: { on: true, form: 'round', size: 's', at: 'n' },
        },
      ],
      [
        'bright',
        {
          ...G(1, 1, 3, 1),
          src: '',
          look: { accent: '#E9A23B' },
          panel: { form: 'fader', o: 'h' },
        },
      ],
      ['fanMode', { ...G(0, 2, 4, 1), panel: { form: 'segment' } }],
      ['oscillate', { ...G(0, 3, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['direction', { ...G(1, 3, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['timer', { ...G(2, 3, 2, 1), panel: { form: 'bars' } }],
      ['cGraph', { ...G(0, 4, 4, 2), info: { src: 'fPower', period: '24h' } }],
    ],
    modern: [
      ['power', { ...G(0, 0, 1, 1), ...PW }],
      ['speed', { ...G(1, 0, 3, 1), open: true, panel: { form: 'bars' }, plan: { on: true, form: 'swipe', at: 's' } }],
      [
        'lightOn',
        {
          ...G(0, 1, 1, 1),
          src: '',
          look: { accent: '#E9A23B' },
          panel: { form: 'lamp' },
          plan: { on: true, form: 'round', size: 's', at: 'n' },
        },
      ],
      [
        'bright',
        {
          ...G(1, 1, 3, 1),
          src: '',
          look: { accent: '#E9A23B' },
          panel: { form: 'fader', o: 'h' },
        },
      ],
      ['fanMode', { ...G(0, 2, 4, 1), panel: { form: 'segment' } }],
      ['oscillate', { ...G(0, 3, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['direction', { ...G(1, 3, 1, 1), ...IT, panel: { form: 'lamp' } }],
      ['timer', { ...G(2, 3, 2, 1), panel: { form: 'bars' } }],
    ],
  },
  robot: {
    full: [
      ['clean', { ...G(0, 0, 1, 1), panel: { form: 'round' }, plan: { on: true, form: 'round', at: 'ne' } }],
      ['cReading', { ...G(1, 0, 2, 1), panel: { form: 'display' }, info: { src: 'battery' } }],
      [
        'dock',
        {
          ...G(3, 0, 1, 1),
          open: true,
          panel: { form: 'round' },
          plan: { on: true, form: 'round', size: 's', at: 'se' },
        },
      ],
      ['programs', { ...G(0, 1, 4, 2), panel: { form: 'cards' } }],
      ['rooms', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
      ['suction', { ...G(0, 4, 2, 1), panel: { form: 'bars' } }],
      ['mopLevel', { ...G(2, 4, 2, 1), panel: { form: 'bars' } }],
      ['spot', { ...G(0, 5, 1, 1), ...IT, panel: { form: 'round' } }],
      ['locate', { ...G(1, 5, 1, 1), ...IT, panel: { form: 'round' } }],
      ['cReading', { ...G(2, 5, 2, 1), info: { src: 'rTime' } }],
    ],
    modern: [
      ['clean', { ...G(0, 0, 1, 1), ...IT, panel: { form: 'round' }, plan: { on: true, form: 'round', at: 'ne' } }],
      ['spot', { ...G(1, 0, 1, 1), ...IT, panel: { form: 'round' } }],
      ['locate', { ...G(2, 0, 1, 1), ...IT, panel: { form: 'round' } }],
      [
        'dock',
        {
          ...G(3, 0, 1, 1),
          ...IT,
          open: true,
          panel: { form: 'round' },
          plan: { on: true, form: 'round', size: 's', at: 'se' },
        },
      ],
      ['programs', { ...G(0, 1, 4, 2), panel: { form: 'cards' } }],
      ['rooms', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
      ['suction', { ...G(0, 4, 2, 1), panel: { form: 'bars' } }],
      ['mopLevel', { ...G(2, 4, 2, 1), panel: { form: 'bars' } }],
    ],
  },
});

KINDS.robot.read.rTime = rNum('Tiempo', 'Time', '', '', null, 'min', 0, 180, 'clock');

Object.assign(FN, {
  vane: {
    k: 'options',
    n: ['Lamas', 'Vane'],
    ic: 'swing',
    opts: [
      o3('auto', 'autoMode', 'Automático', 'Auto'),
      o3('1', '', 'Posición 1', 'Position 1'),
      o3('2', '', 'Posición 2', 'Position 2'),
      o3('3', '', 'Posición 3', 'Position 3'),
      o3('4', '', 'Posición 4', 'Position 4'),
      o3('5', '', 'Posición 5', 'Position 5'),
      o3('swing', 'swing', 'Oscilar', 'Swing'),
    ],
    cmd: ['Vane auto', 'Vane 1', 'Vane 2', 'Vane 3', 'Vane 4', 'Vane 5', 'Vane swing'],
    ha: 'climate.set_swing_mode',
  },
  acPresets: {
    k: 'pad',
    sub: 'presets',
    n: ['Programas', 'Presets'],
    ic: 'presetIc',
    cmd: [],
    ha: 'climate · estado completo',
  },
  acScreen: { k: 'info', sub: 'lcd', n: ['Pantalla del control', 'Remote display'], ic: 'dispIc' },
  smartSet: {
    k: 'action',
    n: ['Favorito', 'Smart set'],
    ic: 'star',
    cmd: ['Smart set'],
    ha: 'climate · favorito del control',
  },
  tmStop: {
    k: 'action',
    n: ['Apagar a las', 'Off timer'],
    ic: 'tmOff',
    cmd: ['Timer stop'],
    ha: 'climate · temporizador',
  },
  tmStart: {
    k: 'action',
    n: ['Prender a las', 'On timer'],
    ic: 'tmOn',
    cmd: ['Timer start'],
    ha: 'climate · temporizador',
  },
  tmTime: {
    k: 'rel',
    n: ['Hora del temporizador', 'Timer time'],
    ic: 'clock',
    short: 'TIME',
    min: 0,
    max: 1430,
    step: 10,
    steps: [10],
    u: '',
    def: 1320,
    cmd: ['Time +', 'Time −'],
    ha: 'climate · temporizador',
  },
  cleanRooms: {
    k: 'action',
    n: ['Limpiar lo elegido', 'Clean selection'],
    ic: 'play',
    cmd: ['Clean rooms'],
    ha: 'vacuum.send_command · app_segment_clean',
    acc: '#3F8F5F',
  },
});

FN.eco.n = ['Ahorro', 'Econo cool'];

FN.vane.capShort = true;

FN.turbo.n = ['Turbo', 'Powerful'];

FN.rooms.multi = true;

Object.defineProperties(FN.rooms, {
  opts: { get: () => W('FN.rooms.opts.1746', []), enumerable: true, configurable: true },
  cmd: { get: () => W('FN.rooms.cmd.1747', []), enumerable: true, configurable: true },
});

FORMS.value.push(['pair', ['Dos teclas ▼ ▲', 'Two keys ▼ ▲'], 'split']);

FORMS.acPresets = [['chips', ['Fila de programas', 'Row of presets'], 'grid4']];

FORMS.acScreen = [['lcd', ['Pantalla', 'Display'], 'dispIc']];

Object.assign(CMD_ES, {
  'Vane auto': 'Lamas automático',
  'Vane 1': 'Lamas 1',
  'Vane 2': 'Lamas 2',
  'Vane 3': 'Lamas 3',
  'Vane 4': 'Lamas 4',
  'Vane 5': 'Lamas 5',
  'Vane swing': 'Lamas oscilan',
  'Smart set': 'Favorito (Smart set)',
  'Timer stop': 'Apagar a las',
  'Timer start': 'Prender a las',
  'Time +': 'Hora +',
  'Time −': 'Hora −',
  'Clean rooms': 'Limpiar ambientes',
});

Object.assign(DESIGN_CANVAS, { ac: { classic: { cols: 3, cell: 64, gap: 8 } } });

const AC_PRESETS = [
  { n: ['Dormir', 'Sleep'], ic: 'moon', st: { power: true, acMode: 0, temp: 25, acFan: 1, vane: 1, eco: true } },
  {
    n: ['Humedad', 'Dehumidify'],
    ic: 'water',
    st: { power: true, acMode: 2, temp: 24, acFan: 0, vane: 0, eco: false },
  },
  { n: ['Ahorro', 'Eco'], ic: 'leaf', st: { power: true, acMode: 4, temp: 26, acFan: 0, vane: 0, eco: true } },
  { n: ['Rápido', 'Quick'], ic: 'flash', st: { power: true, acMode: 0, temp: 20, acFan: 3, vane: 6, eco: false } },
];

const presetSummary = pg => {
  const st = pg.st || {};
  const out = [];
  if (st.power === false) return T('Apagado', 'Off');
  if (st.acMode != null) out.push(T(...optsOf(FN.acMode)[st.acMode][2]));
  if (st.temp != null) out.push(fmtV(FN.temp, st.temp));
  if (st.acFan != null) out.push(T('vent. ', 'fan ') + T(...optsOf(FN.acFan)[st.acFan][2]).toLowerCase());
  if (st.vane != null) out.push(T('lamas ', 'vane ') + T(...optsOf(FN.vane)[st.vane][2]).toLowerCase());
  if (st.eco) out.push(T('ahorro', 'econo'));
  return out.join(' · ');
};

const HELP = {
  power: ['Prende o apaga el aparato.', 'Turns the device on or off.'],
  temp: [
    'La temperatura que querés. Arrastrá el aro o tocá − y +; la flechita marca la de la habitación.',
    'The temperature you want. Drag the ring or tap − and +; the small arrow marks the room temperature.',
  ],
  acMode: [
    'Cómo trabaja: frío, calor, seco (saca humedad), sólo ventilar o automático.',
    'How it works: cool, heat, dry (removes humidity), fan only or auto.',
  ],
  acFan: ['Fuerza del aire. «A» deja que el aire la elija.', 'Fan strength. «A» lets the AC choose.'],
  vane: [
    'Hacia dónde sopla: «A» automático, de 1 (arriba) a 5 (abajo), o la flecha para que oscile.',
    'Where it blows: «A» auto, 1 (up) to 5 (down), or the arrow to swing.',
  ],
  timer: [
    'Apaga el aire solo después de ese tiempo. «×» sin temporizador.',
    'Turns the AC off after that time. «×» no timer.',
  ],
  eco: [
    'Ahorro (Econo cool): mueve las lamas para que se sienta fresco gastando menos.',
    'Econo cool: moves the vanes so it feels cool while using less.',
  ],
  turbo: ['Máxima potencia unos 15 minutos para enfriar rápido.', 'Full power for about 15 minutes to cool fast.'],
  sleep: ['Baja de a poco la potencia durante la noche.', 'Slowly lowers the power during the night.'],
  swing: ['Las lamas van y vienen para repartir el aire.', 'The vanes move back and forth to spread the air.'],
  sendState: [
    'Vuelve a mandar todo lo que ves acá, por si el aire no tomó la última señal. No cambia nada.',
    'Sends everything you see here again, in case the AC missed the last signal. Changes nothing.',
  ],
  acPresets: [
    'Programas: un toque deja el aire como lo guardaste (modo, temperatura, ventilación y lamas). Se cambian en el editor.',
    'Presets: one tap leaves the AC as you saved it (mode, temperature, fan and vane). Edit them in the editor.',
  ],
  acScreen: [
    'Lo que mostraría la pantalla del control real: modo, ventilación, lamas, temperatura y hora.',
    'What the real remote’s screen would show: mode, fan, vane, temperature and clock.',
  ],
  smartSet: [
    'El favorito guardado en el control real (SMART SET).',
    'The favourite stored in the real remote (SMART SET).',
  ],
  tmStop: ['Programa la hora en que el aire se apaga solo.', 'Sets the time the AC turns itself off.'],
  tmStart: ['Programa la hora en que el aire se prende solo.', 'Sets the time the AC turns itself on.'],
  tmTime: ['Cambia la hora del temporizador, de 10 en 10 minutos.', 'Changes the timer time in 10-minute steps.'],
  cReading: ['Datos en vivo de los sensores.', 'Live sensor data.'],
  cGraph: ['Cómo cambió ese dato en el tiempo.', 'How that value changed over time.'],
  clean: [
    'Empieza a limpiar toda la casa. Si está limpiando, pausa.',
    'Starts cleaning the whole house. While cleaning, pauses.',
  ],
  dock: ['Vuelve a la base a cargarse.', 'Goes back to the dock to charge.'],
  programs: [
    'Rutinas que armaste en la app de Roborock: un toque empieza esa limpieza tal como la guardaste.',
    'Routines you made in the Roborock app: one tap starts that cleaning exactly as saved.',
  ],
  rooms: [
    'Elegí uno o varios ambientes; después tocá «Limpiar». Si no elegís ninguno, limpia toda la casa.',
    'Pick one or more rooms, then tap «Clean». With none picked, it cleans the whole house.',
  ],
  cleanRooms: [
    'Limpia los ambientes elegidos con la succión y el trapeado de arriba.',
    'Cleans the picked rooms with the suction and mopping above.',
  ],
  suction: [
    'Fuerza de aspiración. Se aplica ya y queda para las próximas limpiezas.',
    'Suction power. Applies now and stays for the next cleanings.',
  ],
  mopLevel: [
    'Cuánta agua usa el trapo; «×» sin trapear. Se aplica ya y queda guardado.',
    'How much water the mop uses; «×» no mopping. Applies now and is kept.',
  ],
  spot: [
    'Limpia un círculo de 1,5 m alrededor de donde está el robot.',
    'Cleans a 1.5 m circle around where the robot is.',
  ],
  locate: ['El robot habla para que lo encuentres.', 'The robot speaks so you can find it.'],
  dpad: ['Moverse por los menús de la tele; OK confirma.', 'Move through the TV menus; OK confirms.'],
  volume: ['Sube o baja el volumen.', 'Turns the volume up or down.'],
  channel: ['Canal siguiente o anterior.', 'Next or previous channel.'],
  mute: ['Silencia la tele; otro toque devuelve el sonido.', 'Mutes the TV; another tap brings the sound back.'],
  sources: ['Abre el menú de entradas de la tele (HDMI, TV…).', 'Opens the TV’s input menu (HDMI, TV…).'],
  ambilight: [
    'Prende, apaga o cambia las luces de atrás de la tele.',
    'Turns the lights behind the TV on, off or to another mode.',
  ],
  guide: ['Abre la guía de programas.', 'Opens the programme guide.'],
  tvInfo: ['Muestra qué estás viendo.', 'Shows what you are watching.'],
  exit: ['Sale del menú.', 'Leaves the menu.'],
  back: ['Vuelve a la pantalla anterior.', 'Goes back to the previous screen.'],
  home: ['Va al inicio de la tele.', 'Goes to the TV home screen.'],
  menu: ['Abre el menú de la tele.', 'Opens the TV menu.'],
  media: ['Retroceder, reproducir, pausa y adelantar.', 'Rewind, play, pause and fast-forward.'],
  numpad: [
    'Los números para elegir un canal. «123» los abre en un panelcito.',
    'Numbers to pick a channel. «123» opens them in a small panel.',
  ],
  cMore: ['Los botones que se usan poco, a un toque.', 'Rarely used buttons, one tap away.'],
  colors: ['Botones de colores: cada app los usa a su manera.', 'Colour keys: each app uses them its own way.'],
  cBrand: ['Abre esa app directamente.', 'Opens that app directly.'],
  speed: ['Velocidad: deslizá el dedo por las barras.', 'Speed: slide your finger along the bars.'],
  fanMode: [
    'Normal, natural (sube y baja como una brisa) o noche (más suave).',
    'Normal, natural (rises and falls like a breeze) or night (softer).',
  ],
  oscillate: ['Gira de un lado a otro.', 'Turns from side to side.'],
  direction: [
    'Verano empuja el aire hacia abajo; invierno lo sube para repartir el calor.',
    'Summer pushes the air down; winter lifts it to spread the heat.',
  ],
  lightOn: ['Prende o apaga la luz del ventilador.', 'Turns the fan light on or off.'],
  bright: ['Brillo de la luz: deslizá.', 'Light brightness: slide.'],
  ct: ['Tono de la luz: más cálida o más fría.', 'Light tone: warmer or cooler.'],
  color: ['Color de la luz.', 'Light colour.'],
  scene: ['Escenas guardadas: un toque cambia todo junto.', 'Saved scenes: one tap changes everything together.'],
  coverPad: ['Abre, para o cierra.', 'Opens, stops or closes.'],
  position: ['Arrastrá la cortina hasta donde la quieras.', 'Drag the curtain to where you want it.'],
  tilt: ['Inclinación de las lamas.', 'Slat tilt.'],
  favorite: ['Va a tu posición favorita.', 'Goes to your favourite position.'],
};

const helpOf = c => {
  const h = HELP[c.fn];
  return h ? T(...h) : T(...FN[c.fn].n);
};

{
  const tvP = KINDS.tv.read.tvPower;
  delete KINDS.tv.read.tvPower;
  Object.assign(KINDS.tv.read, {
    netDown: rNum(
      'Internet',
      'Internet',
      'Router ASUS › bajada',
      'ASUS router › download',
      312,
      'Mb/s',
      0,
      1000,
      'wifi',
    ),
    netPing: rNum('Ping', 'Ping', 'Prueba de velocidad › ping', 'Speed test › ping', 14, 'ms', 0, 200, 'gauge'),
    tvPower: tvP,
  });
}

Object.assign(TEMPLATE_D.ac, {
  classic: [
    ['acScreen', { ...G(0, 0, 3, 2), panel: { form: 'lcd' } }],
    ['power', { ...G(0, 2, 1, 1), ...PW }],
    ['temp', { ...G(1, 2, 2, 1), open: true, panel: { form: 'pair' }, plan: { on: true, form: 'swipe', at: 'e' } }],
    ['acMode', { ...G(0, 3, 1, 1), look: { show: 'name' }, panel: { form: 'cycle' } }],
    ['acFan', { ...G(1, 3, 1, 1), look: { show: 'name' }, panel: { form: 'cycle' } }],
    ['tmStop', { ...G(2, 3, 1, 1), ...IT, panel: { form: 'square' } }],
    ['eco', { ...G(0, 4, 1, 1), ...IT, panel: { form: 'square' } }],
    ['vane', { ...G(1, 4, 1, 1), look: { show: 'name' }, panel: { form: 'cycle' } }],
    ['tmStart', { ...G(2, 4, 1, 1), ...IT, panel: { form: 'square' } }],
    ['turbo', { ...G(0, 5, 1, 1), ...IT, panel: { form: 'square' } }],
    ['smartSet', { ...G(1, 5, 1, 1), ...IT, panel: { form: 'square' } }],
    ['tmTime', { ...G(2, 5, 1, 2), panel: { form: 'rocker', o: 'v' } }],
    ['sendState', { ...G(0, 6, 2, 1), panel: { form: 'pill' } }],
  ],
  full: [
    ['power', { ...G(0, 0, 1, 1), ...PW }],
    ['cReading', { ...G(1, 0, 2, 1), panel: { form: 'display' }, info: { src: 'temp' } }],
    ['sendState', { ...G(3, 0, 1, 1), panel: { form: 'round' } }],
    ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
    ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
    ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
    ['vane', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
    ['timer', { ...G(0, 6, 2, 1), panel: { form: 'bars' } }],
    ['eco', { ...G(2, 6, 1, 1), ...IT, panel: { form: 'lamp' } }],
    ['turbo', { ...G(3, 6, 1, 1), ...IT, panel: { form: 'round' } }],
    ['acPresets', { ...G(0, 7, 4, 1), presets: AC_PRESETS, panel: { form: 'chips' } }],
    ['cGraph', { ...G(0, 8, 4, 2), info: { src: 'power', period: '24h' } }],
  ],
  modern: [
    ['power', { ...G(0, 0, 1, 1), ...PW }],
    ['eco', { ...G(1, 0, 1, 1), ...IT, panel: { form: 'lamp' } }],
    ['turbo', { ...G(2, 0, 1, 1), ...IT, panel: { form: 'round' } }],
    ['sendState', { ...G(3, 0, 1, 1), panel: { form: 'round' } }],
    ['temp', { ...G(0, 1, 4, 3), open: true, panel: { form: 'thermo' }, plan: { on: true, form: 'swipe', at: 'e' } }],
    ['acMode', { ...G(0, 4, 4, 1), panel: { form: 'segment' } }],
    ['acFan', { ...G(0, 5, 2, 1), panel: { form: 'bars' } }],
    ['vane', { ...G(2, 5, 2, 1), panel: { form: 'bars' } }],
    ['acPresets', { ...G(0, 6, 4, 1), presets: AC_PRESETS, panel: { form: 'chips' } }],
    ['timer', { ...G(1, 7, 2, 1), panel: { form: 'bars' } }],
  ],
});

TEMPLATE_D.tv.full = TEMPLATE_D.tv.full.map(([fn, ex]) =>
  fn === 'cReading'
    ? [fn, { ...ex, info: { src: 'input', chips: ['netDown', 'vol'] } }]
    : fn === 'cGraph'
      ? [fn, { ...ex, info: { src: 'netDown', period: '24h' } }]
      : [fn, ex],
);

Object.assign(TEMPLATE_D.robot, {
  full: [
    ['clean', { ...G(0, 0, 1, 1), panel: { form: 'round' }, plan: { on: true, form: 'round', at: 'ne' } }],
    ['cReading', { ...G(1, 0, 2, 1), panel: { form: 'display' }, info: { src: 'battery' } }],
    [
      'dock',
      {
        ...G(3, 0, 1, 1),
        open: true,
        panel: { form: 'round' },
        plan: { on: true, form: 'round', size: 's', at: 'se' },
      },
    ],
    ['programs', { ...G(0, 1, 4, 2), panel: { form: 'cards' } }],
    ['rooms', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
    ['suction', { ...G(0, 4, 2, 1), panel: { form: 'bars' } }],
    ['mopLevel', { ...G(2, 4, 2, 1), panel: { form: 'bars' } }],
    ['cleanRooms', { ...G(0, 5, 2, 1), panel: { form: 'pill' } }],
    ['spot', { ...G(2, 5, 1, 1), ...IT, panel: { form: 'round' } }],
    ['locate', { ...G(3, 5, 1, 1), ...IT, panel: { form: 'round' } }],
  ],
  modern: [
    ['clean', { ...G(0, 0, 1, 1), ...IT, panel: { form: 'round' }, plan: { on: true, form: 'round', at: 'ne' } }],
    ['spot', { ...G(1, 0, 1, 1), ...IT, panel: { form: 'round' } }],
    ['locate', { ...G(2, 0, 1, 1), ...IT, panel: { form: 'round' } }],
    [
      'dock',
      {
        ...G(3, 0, 1, 1),
        ...IT,
        open: true,
        panel: { form: 'round' },
        plan: { on: true, form: 'round', size: 's', at: 'se' },
      },
    ],
    ['programs', { ...G(0, 1, 4, 2), panel: { form: 'cards' } }],
    ['rooms', { ...G(0, 3, 4, 1), panel: { form: 'segment' } }],
    ['suction', { ...G(0, 4, 2, 1), panel: { form: 'bars' } }],
    ['mopLevel', { ...G(2, 4, 2, 1), panel: { form: 'bars' } }],
    ['cleanRooms', { ...G(1, 5, 2, 1), panel: { form: 'pill' } }],
  ],
});

FN.cGroup = { k: 'pad', sub: 'group', n: ['Grupo de botones', 'Group of buttons'], ic: 'grid4', custom: true, cmd: [] };

const GROUP_FORMS = [
  ['row', ['En fila', 'In a row'], 'horiz'],
  ['quad', ['En cuadro', 'In a square'], 'grid4'],
  ['cross', ['Cruz con el del medio', 'Cross with a middle key'], 'dpad'],
  ['touch', ['Panel para deslizar', 'Swipe pad'], 'touchpad'],
  ['grid', ['Teclado de 3 columnas', '3-column keypad'], 'dialpad'],
  ['pop', ['Un botón que abre los demás', 'One key that opens the others'], 'dots'],
];

['dpad', 'media', 'numpad', 'colors', 'coverPad', 'cMore', 'cGroup'].forEach(fn => {
  FORMS[fn] = GROUP_FORMS.concat(
    fn === 'coverPad' ? [['swipe', ['Píldora para deslizar', 'Swipe pill'], 'swipeV']] : [],
  );
});

const GF_ALIAS = { trio: 'row', square: 'quad', round: 'pop', full: 'row', play: 'row' };

const KEYS_DEF = {
  dpad: [
    ['chevUp', 'Up'],
    ['chevDown', 'Down'],
    ['chevLeft', 'Left'],
    ['chevRight', 'Right'],
    ['OK', 'OK'],
  ],
  media: [
    ['prev', 'Prev'],
    ['rew', 'Rew'],
    ['play', 'Play/Pause'],
    ['ff', 'FF'],
    ['next', 'Next'],
  ],
  coverPad: [
    ['chevUp', 'Open'],
    ['stop', 'Stop'],
    ['chevDown', 'Close'],
  ],
  colors: [
    ['#E5534B', 'Red'],
    ['#3FA34D', 'Green'],
    ['#E8B623', 'Yellow'],
    ['#3D7BE0', 'Blue'],
  ],
  cGroup: [
    ['push', ''],
    ['push', ''],
    ['push', ''],
  ],
};

const isGroup = c => FN[c.fn].k === 'pad' && !['programs', 'presets'].includes(FN[c.fn].sub);

const cmdsOf = c =>
  (isGroup(c) ? [...new Set(keysOf(c).map(k => (/^\d$/.test(k.cmd) ? '0–9' : k.cmd)))] : c.cmds || []).filter(Boolean);

const ANIM_DEF_OPT = {
  cool: 'spinslow',
  heat: 'flicker',
  dry: 'bob',
  fan: 'spin',
  normal: 'spin',
  auto: 'pulse',
  natural: 'pulse',
  night: 'rock',
};

const CAT_TABS = [
  ['btns', ['Botones', 'Buttons'], 'push'],
  ['lvls', ['Niveles y opciones', 'Levels and options'], 'slider'],
  ['info', ['Información', 'Information'], 'gauge'],
  ['spec', ['Especiales', 'Specials'], 'sparkle'],
];

const BASES = [
  ['btn', 'btns', ['Botón', 'Button'], 'push', 'cButton'],
  ['sw', 'btns', ['Prender / apagar', 'On / off'], 'toggleIc', 'cToggle'],
  ['grp', 'btns', ['Grupo de botones', 'Group of buttons'], 'grid4', 'cGroup'],
  ['lvl', 'lvls', ['Nivel', 'Level'], 'slider', 'cValue'],
  ['rel', 'lvls', ['Subir / bajar', 'Up / down'], 'updown', 'cUpDown'],
  ['opt', 'lvls', ['Opciones', 'Options'], 'listSel', 'cOptions'],
  ['read', 'info', ['Valor de un sensor', 'Sensor value'], 'gauge', 'cReading'],
  ['graph', 'info', ['Gráfica', 'Chart'], 'chart', 'cGraph'],
  ['title', 'info', ['Título', 'Title'], 'text', 'cTitle'],
  ['sep', 'info', ['Separador', 'Divider'], 'minus', 'cSep'],
  ['window', 'spec', ['Ventana (cortina)', 'Window (curtain)'], 'winCurtains', 'position'],
  ['lcd', 'spec', ['Pantalla del aire', 'AC remote display'], 'dispIc', 'acScreen'],
  ['presets', 'spec', ['Programas del aire', 'AC presets'], 'presetIc', 'acPresets'],
  ['resend', 'spec', ['Reenviar estado', 'Resend state'], 'sendState', 'sendState'],
  ['routines', 'spec', ['Rutinas del robot', 'Robot routines'], 'routine', 'programs'],
  ['rooms', 'spec', ['Limpiar ambientes elegidos', 'Clean picked rooms'], 'play', 'cleanRooms'],
];

const SPEC_FN = {
  acScreen: 'lcd',
  acPresets: 'presets',
  sendState: 'resend',
  programs: 'routines',
  cleanRooms: 'rooms',
};

const baseDef = id => BASES.find(b => b[0] === id) || BASES[0];

HELP.position = ['Arrastrá la cortina hasta donde la quieras.', 'Drag the curtain to where you want it.'];

HELP.cGroup = [
  'Varios botones juntos: cada uno con su símbolo y su botón aprendido.',
  'Several keys together: each with its symbol and learned button.',
];

HELP.coverPad = [
  'Abre, para o cierra. Los símbolos se cambian en Aspecto (por ejemplo ← → para cortinas que corren de costado).',
  'Opens, stops or closes. Symbols change in Look (e.g. ← → for curtains that slide sideways).',
];

CAT_TABS.length = 0;

CAT_TABS.push(
  ['btns', ['Botones', 'Buttons'], 'push'],
  ['grps', ['Grupos', 'Groups'], 'grid4'],
  ['lvls', ['Niveles y listas', 'Levels and lists'], 'slider'],
  ['info', ['Información', 'Information'], 'gauge'],
  ['spec', ['Especiales', 'Specials'], 'sparkle'],
);

BASES.length = 0;

BASES.push(
  ['btn', 'btns', ['Botón', 'Button'], 'push', 'cButton'],
  ['sw', 'btns', ['Prender / apagar', 'On / off'], 'toggleIc', 'cToggle', { panel: { form: 'switch' } }],
  ['seq', 'btns', ['Secuencia', 'Sequence'], 'playlist', 'cSequence'],
  ['app', 'btns', ['Botón de app', 'App key'], 'apps', 'cBrand'],
  ['cross', 'grps', ['Cruceta', 'Arrow pad'], 'dpad', 'dpad', { panel: { form: 'cross' } }],
  ['nums', 'grps', ['Teclado numérico', 'Number pad'], 'dialpad', 'numpad', { panel: { form: 'grid' } }],
  ['media', 'grps', ['Reproducción', 'Playback'], 'play', 'media', { panel: { form: 'row' } }],
  ['colors', 'grps', ['Colores', 'Colour keys'], 'palette', 'colors', { panel: { form: 'row' } }],
  ['row', 'grps', ['Fila de botones', 'Row of keys'], 'horiz', 'cGroup', { panel: { form: 'row' } }],
  ['more', 'grps', ['Botón «más»', '«More» key'], 'dots', 'cMore', { panel: { form: 'pop' } }],
  ['lvl', 'lvls', ['Nivel', 'Level'], 'slider', 'cValue'],
  ['opt', 'lvls', ['Opciones', 'Options'], 'listSel', 'cOptions', { panel: { form: 'segment' } }],
  ['read', 'info', ['Valor de un sensor', 'Sensor value'], 'gauge', 'cReading'],
  ['graph', 'info', ['Gráfica', 'Chart'], 'chart', 'cGraph'],
  ['title', 'info', ['Título', 'Title'], 'text', 'cTitle'],
  ['sep', 'info', ['Separador', 'Divider'], 'minus', 'cSep'],
  [
    'window',
    'spec',
    ['Ventana (cortina)', 'Window (curtain)'],
    'winCurtains',
    'position',
    { panel: { form: 'window' } },
  ],
  ['lcd', 'spec', ['Pantalla del aire', 'AC remote display'], 'dispIc', 'acScreen'],
  ['presets', 'spec', ['Programas del aire', 'AC presets'], 'presetIc', 'acPresets'],
  ['resend', 'spec', ['Reenviar estado', 'Resend state'], 'sendState', 'sendState'],
  ['routines', 'spec', ['Rutinas del robot', 'Robot routines'], 'routine', 'programs'],
  ['rooms', 'spec', ['Limpiar ambientes elegidos', 'Clean picked rooms'], 'play', 'cleanRooms'],
);

const SEED = {
  acPresets: () => ({ presets: AC_PRESETS.map(p => ({ ...p, st: { ...p.st } })) }),
  programs: () => ({ progs: PROGS.map(p => ({ ...p })) }),
};

TEMPLATE_D.tv.modern = TEMPLATE_D.tv.modern
  .map(([fn, ex]) =>
    fn === 'tvInfo'
      ? [fn, { ...ex, ...G(0, 7, 1, 1) }]
      : fn === 'exit'
        ? null
        : fn === 'colors'
          ? [fn, { ...ex, ...G(1, 7, 2, 1), panel: { form: 'row' } }]
          : fn === 'cMore'
            ? [
                fn,
                {
                  ...ex,
                  more: [
                    ['exitIc', 'Exit'],
                    ['stopSq', 'Stop'],
                    ['adIc', 'AD'],
                    ['gear', 'Settings'],
                  ],
                  cmds: ['Exit', 'Stop', 'AD', 'Settings'],
                },
              ]
            : [fn, ex],
  )
  .filter(Boolean);

Object.entries({ dpad: 'cross', numpad: 'grid', cMore: 'pop' }).forEach(([fn, d]) => {
  FORMS[fn] = [...FORMS[fn].filter(x => x[0] === d), ...FORMS[fn].filter(x => x[0] !== d)];
});

let READ = {};

const SHOW_DEFAULT = {
  text: '#1F2A24',
  badge: '#1F2A24',
  ring: '#4F7A5A',
  fill: '#7C8F9E',
  border: '#4F7A5A',
  led: '#9AA59F',
  iconColor: '#1F2A24',
};

const STATE_COLORS = ['#3F8F5F', '#4F8FBF', '#D98B1F', '#6F6BB8', '#9AA59F', '#D0453A'];

const ANIM_DEF = {
  ac: { on: 'ripple', while: 'waves' },
  tv: { on: 'soft', while: 'glow' },
  light: { on: 'flash', while: 'glow' },
  fan: { on: 'pop', while: 'spin' },
  robot: { on: 'pop', while: 'breathe' },
  cover: { on: 'soft', while: 'none' },
};

const fmtNum = (v, d) => (d === '' || d == null ? String(v) : Number(v).toFixed(Number(d)));

const Row = ({ icon, label, children, wide, top }) =>
  html`<div className=${cx('r', top && 'top')}><span className="ic">${icon && html`<${Ic} n=${icon} s=${17} />`}</span><span className="lb">${label}</span><div className=${cx('rc', wide && 'w')}>${children}</div></div>`;

const CELL = 64;

const canvasOf = s => ({
  cols: 4,
  rows: 0,
  gap: 8,
  radius: 26,
  style: '',
  body: '',
  accent: KIND_COLOR[s.kind] || '',
  ...(s.canvas || {}),
});

const missOf = (s, c) => {
  const src = c.src || s.remote;
  if (String(src).startsWith('ha:') || (!c.src && s.via === 'ha')) return [];
  const r = REMOTES[src];
  return r ? cmdsOf(c).filter(cm => cm && cm[0] !== '@' && !r[2].includes(cm) && !HA_ACTIONS.includes(cm)) : [];
};

const placed = s => s.controls.filter(c => c.panel.on && c.grid && c.grid.y >= 0);

const rowsOf = (s, extra = 0) => {
  const cv = canvasOf(s);
  return Math.max(cv.rows || 0, ...placed(s).map(c => c.grid.y + c.grid.h), 1) + extra;
};

const ctlStyle = s => pickStyle(canvasOf(s).style, s.symStyle);

const REMOTE_KIND = {};

const HOURS = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}h`);

const ROBOT_CTLS = {
  clean: newCtl('clean', { panel: { form: 'pill', size: 'm' } }),
  dock: newCtl('dock', { panel: { form: 'pill', size: 'm' } }),
  spot: newCtl('spot', { panel: { form: 'round', size: 's' } }),
  locate: newCtl('locate', { panel: { form: 'round', size: 's' } }),
};

const px2 = v => Math.round(v * 100) / 100;

const uDev = () => {
  const m = homeModel(),
    { w, h } = m.planSize();
  return m.symbols().map(s => {
    const room = m.placeOf(s.id);
    return {
      id: s.id,
      kind: s.type,
      x: px2(s.position.x * w),
      y: px2(s.position.y * h),
      icon: s.icon,
      name: [s.name, s.name],
      room: [room, room],
    };
  });
};

const uPlan = () =>
  Object.fromEntries(
    homeModel()
      .symbols()
      .filter(s => s.pieces.length)
      .map(s => [s.id, ((homeModel().ficha(s.id) || {}).controls || []).find(c => c.plan && c.plan.on)])
      .filter(([, c]) => c),
  );

const uPlanAt = () =>
  Object.fromEntries(
    homeModel()
      .symbols()
      .filter(s => s.pieces.length)
      .map(s => [s.id, [s.pieces[0].dx, s.pieces[0].dy]]),
  );

const SEVC = { info: '#3F7FBF', warn: '#D98B1F', crit: '#C0392B' };

const SEVN = { info: ['Info', 'Info'], warn: ['Aviso', 'Warning'], crit: ['Crítico', 'Critical'] };

const rooms3 = () => {
  const { w, h } = homeModel().planSize();
  return homeModel()
    .home()
    .spaces.filter(s => s.zone && s.zone[0] && s.zone[0].length)
    .map(s => {
      const xs = s.zone[0].map(p => p[0] * w),
        ys = s.zone[0].map(p => p[1] * h);
      const x = px2(Math.min(...xs)),
        y = px2(Math.min(...ys));
      return [s.id, [s.name, s.name], [x, y, px2(Math.max(...xs) - x), px2(Math.max(...ys) - y)], [x + 24, y + 22]];
    });
};

const uRoom = () =>
  Object.fromEntries(
    homeModel()
      .symbols()
      .map(s => [s.id, s.space]),
  );

const layerOf19 = () =>
  Object.fromEntries(
    homeModel()
      .symbols()
      .map(s => [s.id, homeModel().layerOf(s.id)]),
  );

const udev = id => uDev().find(d => d.id === id);

const nmOf = x => (Array.isArray(x.name) ? T(...x.name) : x.name);

const dec = x => (LANG === 'es' ? x : String(x).replace(',', '.'));

const NOW_TYPES = [
  ['alerts', ['Alertas', 'Alerts'], 'bell'],
  ['climate', ['Clima', 'Climate'], 'thermo'],
  ['energy', ['Energía', 'Energy'], 'flash'],
  ['active', ['Encendido', 'On now'], 'power'],
  ['shortcut', ['Accesos directos', 'Shortcuts'], 'star'],
  ['reading', ['Una lectura', 'One reading'], 'gauge'],
  ['readings', ['Grupo de lecturas', 'Group of readings'], 'chart'],
  ['control', ['Un control', 'One control'], 'remote'],
];

const nowType = t => NOW_TYPES.find(x => x[0] === t) || NOW_TYPES[0];

const NOW_SCENES = W('NOW_SCENES', []);

const NOW_READS = W('NOW_READS', []);

const NOW_HOME0 = [
  { id: 'n1', type: 'alerts', only: 'active' },
  { id: 'n2', type: 'climate' },
  { id: 'n3', type: 'energy', top: 3, period: '24h' },
  { id: 'n4', type: 'active' },
  { id: 'n5', type: 'shortcut', scenes: ['sleep', 'leave', 'movie'] },
];

const NOW_WALL0 = [
  { id: 'w1', type: 'climate' },
  { id: 'w2', type: 'energy', top: 3, period: '24h' },
  { id: 'w3', type: 'shortcut', scenes: ['sleep', 'leave'] },
];

const NOWS = { home: NOW_HOME0.map(b => ({ ...b })), wall: NOW_WALL0.map(b => ({ ...b })), subs: new Set(), seq: 20 };

const emit19 = () => homeModel().emitters().map(eqMock);

const em19 = id =>
  emit19().find(e => e.id === id) ||
  emit19()[0] || { id: '', name: ['—', '—'], model: '', room: ['', ''], tx: [], rx: [], on: false };

const HA_ACT19 = {
  cover: ['open_cover', 'close_cover', 'stop_cover', 'set_cover_position', 'set_cover_tilt_position', 'toggle'],
  light: ['turn_on', 'turn_off', 'toggle', 'turn_on · brightness', 'turn_on · color_temp', 'turn_on · effect'],
  robot: ['start', 'pause', 'return_to_base', 'locate', 'clean_spot', 'set_fan_speed', 'send_command'],
  ac: ['turn_on', 'turn_off', 'set_temperature', 'set_hvac_mode', 'set_fan_mode', 'set_swing_mode', 'set_preset_mode'],
  tv: [
    'turn_on',
    'turn_off',
    'volume_up',
    'volume_down',
    'volume_mute',
    'select_source',
    'media_play_pause',
    'media_next_track',
    'media_previous_track',
  ],
  fan: [
    'turn_on',
    'turn_off',
    'toggle',
    'set_percentage',
    'increase_speed',
    'decrease_speed',
    'oscillate',
    'set_direction',
    'set_preset_mode',
  ],
};

const DOMAIN19 = { cover: 'cover', light: 'light', robot: 'vacuum', ac: 'climate', tv: 'media_player', fan: 'fan' };

const piecesOf19 = ctls =>
  ctls.map(c => ({
    id: c.id,
    name: ctlName(c),
    icon: c.icon || FN[c.fn].ic,
    type: T(...baseDef(baseOf(c))[2]),
    cmds: FN[c.fn].k === 'info' ? [] : cmdsOf(c),
  }));

const ENT19 = W('ENT19', []);

const ent19 = id => ENT19.find(e => e[0] === id) || [id, [id, id], ['', ''], '—', '', 'gauge'];

const fmt19 = v =>
  typeof v === 'number'
    ? LANG === 'es'
      ? String(v).replace('.', ',')
      : String(v)
    : T(
        ...({ abierta: ['Abierta', 'Open'], seco: ['Seco', 'Dry'], on: ['Prendida', 'On'], off: ['Apagado', 'Off'] }[
          v
        ] || [v, v]),
      );

const tname = t => (Array.isArray(t) ? T(...t) : t);

const devs20 = () =>
  homeModel()
    .home()
    .symbols.filter(s => DEVKEYS20[s.type])
    .map(s => [s.id, s.icon || (KINDS[s.type] || {}).icon || 'grid4', [s.name, s.name], s.type]);

const dev20 = k => {
  const all = devs20();
  return (k && (all.find(d => d[0] === k) || all.find(d => d[3] === k))) || ['', '', ['', ''], ''];
};

const devType20 = k => dev20(k)[3] || k;

const kindIc = k => (KINDS[k] || {}).icon || 'shape';

const DEVKEYS20 = {
  ac: [
    ['power', 'power', ['Prender', 'Power']],
    ['cool', 'snow', ['Frío', 'Cool']],
    ['heat', 'fire', ['Calor', 'Heat']],
    ['dry', 'water', ['Seco', 'Dry']],
    ['fan_only', 'fan', ['Ventilar', 'Fan']],
    ['temp_up', 'plus', ['Temp +', 'Temp +']],
    ['temp_down', 'minus', ['Temp −', 'Temp −']],
    ['turbo', 'flash', ['Turbo', 'Turbo']],
    ['eco', 'leaf', ['Ahorro', 'Eco']],
    ['swing', 'sync', ['Oscilar', 'Swing']],
    ['resend', 'sendState', ['Reenviar', 'Resend']],
  ],
  light: [
    ['power', 'power', ['Prender', 'Power']],
    ['read', 'sun', ['Leer', 'Read']],
    ['relax', 'moon', ['Relax', 'Relax']],
    ['night', 'moon', ['Noche', 'Night']],
  ],
  fan: [
    ['power', 'power', ['Prender', 'Power']],
    ['speed_1', 'fan', ['Vel. 1', 'Speed 1']],
    ['speed_3', 'fan', ['Vel. 3', 'Speed 3']],
    ['speed_6', 'fan', ['Vel. 6', 'Speed 6']],
    ['light', 'bulb', ['Luz', 'Light']],
    ['direction', 'sync', ['Dirección', 'Direction']],
  ],
  cover: [
    ['open', 'chevUp', ['Abrir', 'Open']],
    ['stop', 'stopSq', ['Parar', 'Stop']],
    ['close', 'chevDown', ['Cerrar', 'Close']],
    ['favorite', 'star', ['Favorita', 'Favourite']],
  ],
  purifier: [
    ['power', 'power', ['Prender', 'Power']],
    ['auto', 'auto', ['Auto', 'Auto']],
    ['night', 'moon', ['Noche', 'Night']],
    ['favorite', 'star', ['Favorito', 'Favourite']],
  ],
  tv: [
    ['power', 'power', ['Prender', 'Power']],
    ['volume_up', 'volume', ['Volumen +', 'Volume +']],
    ['mute', 'volumeOff', ['Silencio', 'Mute']],
    ['youtube', 'play', ['YouTube', 'YouTube']],
    ['home', 'home', ['Inicio', 'Home']],
  ],
  robot: [
    ['clean', 'play', ['Limpiar', 'Clean']],
    ['pause', 'pause', ['Pausa', 'Pause']],
    ['dock', 'home', ['A la base', 'To the dock']],
    ['locate', 'target', ['Encontrar', 'Locate']],
  ],
};

const acts20 = () => {
  const st = homeModel().ha().states;
  const ents = pre =>
    Object.keys(st)
      .filter(e => e.startsWith(pre))
      .map(e => [e.slice(pre.length), (st[e].attributes || {}).friendly_name || e]);
  const devs = devs20();
  return [
    ...ents('scene.').map(([id, n]) => ['scene:' + id, 'star', ['Escena · ' + n, 'Scene · ' + n]]),
    ...ents('automation.').map(([id, n]) => ['auto:' + id, 'clock', ['Automatización · ' + n, 'Automation · ' + n]]),
    ...devs.map(([k, ic, n]) => ['open:' + k, ic, [T('Abrir ', 'Open ') + n[0], 'Open ' + n[1]]]),
    ...devs.flatMap(([k, , n, type]) =>
      (DEVKEYS20[type] || [])
        .filter(kk => homeModel().symbolKeys(k).includes(kk[0]))
        .slice(0, 2)
        .map(([kk, ic, kn]) => ['key:' + k + ':' + kk, ic, [n[0] + ' › ' + kn[0], n[1] + ' › ' + kn[1]]]),
    ),
  ];
};

const timerKeys22 = dev => AKEYS20(dev).map(k => k[0]).filter(k => homeModel().resolveKey(dev, k, 'timer'));

const timerKey22 = dev => timerKeys22(dev)[0] || 'off';

const devOpts22 = now => [
  [
    null,
    devs20()
      .filter(([k]) => k === now || timerKeys22(k).length)
      .map(([k, ic, n]) => [k, ic, T(...n)]),
  ],
];

const keyOpts22 = (dev, now) => [
  [
    null,
    AKEYS20(dev)
      .filter(([k]) => k === now || timerKeys22(dev).includes(k))
      .map(([k, ic, n]) => [k, ic, T(...n)]),
  ],
];

const CTX_OF = { ficha: 'plan', ajustes: 'plan', disenador: 'control', paneles: 'panel' };

const DIRTY = { plan: new Set(), control: new Set(), panel: new Set() };

const L19 = (es, en) => (lang === 'en' ? en : es);

const ctxNow = () => CTX_OF[screen] || '';

const ctxTitle = c =>
  c === 'control'
    ? L19('Editando el control', 'Editing the remote') + ' «' + (STORE.s ? STORE.s.name : '') + '»'
    : c === 'panel'
      ? L19('Editando los paneles', 'Editing the panels')
      : screen === 'ajustes'
        ? L19('Editando el plano · Ajustes', 'Editing the plan · Settings')
        : L19('Editando el plano', 'Editing the plan');

const ctxSave = c =>
  c === 'control'
    ? L19('Guardar el control', 'Save the remote')
    : c === 'panel'
      ? L19('Guardar los paneles', 'Save the panels')
      : L19('Guardar el plano', 'Save the plan');

const ctxWhat = c =>
  homeCtx19(c) && isDirty(c) && ['plan', 'panel', 'control'].some(x => x !== c && homeCtxHas19(x))
    ? L19('el hogar', 'the home')
    : c === 'control'
      ? L19('el control «', 'the remote «') + (STORE.s ? STORE.s.name : '') + '»'
      : c === 'panel'
        ? L19('los paneles', 'the panels')
        : L19('el plano', 'the plan');

const homeCtx19 = c => !!env.join && (c === 'plan' || c === 'panel' || (c === 'control' && !!designSession19()));

const homeCtxHas19 = c => {
  if (c === 'control') return !!unsavedDesigns19().length;
  if (c === 'plan' && unsavedAutos19().length) return true;
  const s = homeSession();
  return !!s && s.changes().some(x => (x.part === 'panel') === (c === 'panel'));
};

const homeDirty19 = () => {
  const s = homeSession();
  return (!!s && s.dirty()) || !!unsavedDesigns19().length || !!unsavedAutos19().length;
};

const isDirty = c => (homeCtx19(c) ? homeDirty19() : !!(c && DIRTY[c].size));

const changeName19 = ({ part, id, name }) => {
  const of = (es, en) => L19(es, en) + (name ? ' · ' + name : '');
  if (part === 'symbol') return of('Ficha', 'Sheet');
  if (part === 'alert') return of('Alertas', 'Alerts');
  if (part === 'space') return of('Espacios', 'Spaces');
  if (part === 'plan') return L19('Fondo del plano', 'Plan background');
  if (part === 'automation') return L19('Automatizaciones', 'Automations');
  if (part !== 'panel') return L19('Ajustes', 'Settings');
  if (id === 'now') return L19('Panel Ahora', 'Now panel');
  const kind = KIND_NAME[id.replace(/^type:/, '')];
  return of('Paneles', 'Panels') + (!name && kind ? ' · ' + L19(...kind) : '');
};

const dirtyList19 = (c = ctxNow()) =>
  homeCtx19(c)
    ? homeDirty19()
      ? [
          ...new Set([
            ...(homeSession() ? homeSession().changes().map(changeName19) : []),
            ...unsavedDesigns19().map(designName19),
            ...unsavedAutos19().map(autoPlace19),
          ]),
        ]
      : []
    : [...(DIRTY[c] || [])];

const ROOM_ICON20 = id =>
  /sala|living/.test(id)
    ? 'sofa'
    : /cocina|kitchen/.test(id)
      ? 'kitchen'
      : /dorm|bed|master/.test(id)
        ? 'bed'
        : /ba[nñ]o|bath/.test(id)
          ? 'water'
          : /balc/.test(id)
            ? 'leaf'
            : /ofic|office/.test(id)
              ? 'screen'
              : 'home';

const spaceIcon20 = id => {
  const s = homeModel()
    .home()
    .spaces.find(x => x.id === id);
  return (s && s.icon) || ROOM_ICON20(id);
};

const NAV = [];

const goBase = go;

const TOURS = {
  ficha: [
    [
      '.perifstage',
      ['La vista del símbolo', 'The symbol preview'],
      [
        'Así se ve en el plano. Arrastrá un botón para moverlo y la esquina lo agranda; las guías lo alinean. Arriba a la izquierda deshacés. Con la rueda acercás; en «Usar» lo probás como en el plano.',
        'This is how it looks on the plan. Drag a button to move it; the corner resizes it; guides align it. Undo is on the top left. The wheel zooms; in «Use» you try it as on the plan.',
      ],
    ],
    [
      '#mod-look',
      ['Aspecto', 'Look'],
      ['Tamaño, forma, color y estilo del símbolo.', 'Size, shape, colour and style of the symbol.'],
    ],
    [
      '#mod-device',
      ['Dispositivos', 'Devices'],
      [
        'Con qué está conectado: aparatos de Home Assistant y controles. Los botones que van al lado del símbolo salen de estos controles. ¿No tenés uno? Crealo en Controles (aprendiendo las señales, con comandos de Home Assistant o sin señales) y vinculalo acá.',
        'What it is connected to: Home Assistant devices and remotes. The buttons next to the symbol come from these remotes. None yet? Create one in Remotes (learning signals, with Home Assistant commands or with no signals) and link it here.',
      ],
    ],
    [
      '#mod-perif',
      ['Accesorios', 'Accessories'],
      [
        'Lo que se ve alrededor del símbolo: Datos (anillo, número, luz), Animación y Botones de sus controles.',
        'What shows around the symbol: Data (ring, number, light), Animation and Buttons from its remotes.',
      ],
    ],
    [
      '#mod-rules',
      ['Alertas', 'Alerts'],
      [
        'Cuándo avisa este aparato y cómo se ve la alerta en el símbolo.',
        'When this device warns and how the alert looks on the symbol.',
      ],
    ],
    [
      '#mod-gestures',
      ['Gestos', 'Gestures'],
      [
        'Qué pasa al tocar el símbolo y al mantenerlo apretado. Puede abrir su pantalla o usar un botón de sus controles.',
        'What happens on tap and on hold. It can open its screen or use a button of its remotes.',
      ],
    ],
    [
      '#tedit-save',
      ['Guardar', 'Save'],
      [
        'Todo lo que cambiás en el plano y sus fichas se guarda acá. Al lado ves cuántos lugares tienen cambios.',
        'Everything you change on the plan and its sheets is saved here. Next to it you see how many places have changes.',
      ],
    ],
  ],
  controles: [
    [
      '#mod-c-learned',
      ['Controles', 'Remotes'],
      [
        'Tus controles. «Crear un control nuevo» pregunta qué aparato es y cómo se maneja: aprendiendo las señales de su control, con comandos de Home Assistant o sin señales por ahora.',
        'Your remotes. «Create a new remote» asks which device it is and how it is run: learning its remote’s signals, with Home Assistant commands or with no signals for now.',
      ],
    ],
    [
      '#mod-c-devices',
      ['Equipos', 'Devices'],
      [
        'Los equipos de la casa que escuchan y envían señales. Cada control elige con cuál aprende y con cuál envía (en Editar).',
        'The devices at home that listen to and send signals. Each remote chooses which one learns and which one sends (in Edit).',
      ],
    ],
    [
      '#mod-c-libs',
      ['Bibliotecas', 'Libraries'],
      [
        'Códigos listos de marcas conocidas y las tuyas. Una carpeta entera se importa de una vez.',
        'Ready codes from known brands and your own. A whole folder is imported at once.',
      ],
    ],
  ],
  paneles: [
    [
      '.pframe',
      ['El panel', 'The panel'],
      [
        'Así se ve. Tocá un bloque para cambiarlo; el + entre bloques agrega uno en ese lugar.',
        'This is how it looks. Tap a block to change it; the + between blocks adds one there.',
      ],
    ],
    [
      '.ppick',
      ['Qué panel', 'Which panel'],
      [
        'El panel Ahora o la pantalla de un aparato. Todos se arman igual.',
        'The Now panel or a device’s screen. They are all built the same way.',
      ],
    ],
    [
      '.cat19',
      ['Agregar', 'Add'],
      [
        'Valores de cualquier sensor, gráficas, controles, accesos, automatizaciones, temporizadores…',
        'Values from any sensor, charts, remotes, shortcuts, automations, timers…',
      ],
    ],
    ['#tedit-save', ['Guardar', 'Save'], ['Los paneles se guardan acá.', 'The panels are saved here.']],
  ],
};

const AUTO20 = { list: null, subs: new Set() };

const autoSet = fn => {
  fn(AUTO20);
  AUTO20.subs.forEach(f => f());
};

const AKEYS20 = dev => [
  ['off', 'tmOff', ['Apagar', 'Turn off']],
  ...(DEVKEYS20[devType20(dev)] || []).map(k => (k[0] === 'power' ? ['power', 'power', ['Prender', 'Turn on']] : k)),
];

const keyName20 = (dev, key) => {
  const k = AKEYS20(dev).find(x => x[0] === key);
  return k ? T(...k[2]) : key;
};

const PERSON23 = W('PERSON23', []);

const sunNow23 = () => {
  const { state } = homeModel().ha().states['sun.sun'] || {};
  return state === 'above_horizon' || state === 'below_horizon' ? state : null;
};

const THINGS23 = { of: [], list: null, remotes: null, byId: new Map() };

const fresh23 = () => {
  const of = [homeModel().ha().states, homeModel().home(), HOME_GEN];
  if (of.some((x, i) => x !== THINGS23.of[i])) Object.assign(THINGS23, { of, list: null, remotes: null, byId: new Map() });
  return THINGS23;
};

const things23 = () => {
  const kept = fresh23();
  if (!kept.list) kept.list = env.automations.thingsOf(homeModel());
  return kept.list;
};

const ent23 = id => {
  const { byId } = fresh23();
  if (!byId.has(id)) byId.set(id, env.automations.thingOf(homeModel(), id));
  return byId.get(id);
};

const entName23 = id => {
  const e = ent23(id);
  return e ? T(...e.n) : id || T('Elegir', 'Choose');
};

const stName23 = (id, s) => {
  const e = ent23(id);
  const o = e && e.opts && e.opts.find(x => x[0] === s);
  return o ? T(...o[1]) : String(s ?? '') || T('Elegir', 'Choose');
};

const unit23 = id => {
  const e = ent23(id);
  return e && e.unit ? ' ' + e.unit : '';
};

const SVC23 = {
  light: [
    ['turn_on', ['Prender', 'Turn on'], 'power', ['brightness_pct', '%', 1, 100, 80]],
    ['turn_off', ['Apagar', 'Turn off'], 'powerOff'],
    ['toggle', ['Cambiar', 'Toggle'], 'sync'],
  ],
  switch: [
    ['turn_on', ['Prender', 'Turn on'], 'power'],
    ['turn_off', ['Apagar', 'Turn off'], 'powerOff'],
    ['toggle', ['Cambiar', 'Toggle'], 'sync'],
  ],
  fan: [
    ['turn_on', ['Prender', 'Turn on'], 'power'],
    ['turn_off', ['Apagar', 'Turn off'], 'powerOff'],
    ['set_percentage', ['Velocidad', 'Speed'], 'fan', ['percentage', '%', 0, 100, 50]],
  ],
  climate: [
    ['set_hvac_mode', ['Modo', 'Mode'], 'ac', ['hvac_mode', 'mode']],
    ['set_temperature', ['Temperatura', 'Temperature'], 'thermo', ['temperature', '°', 16, 30, 24]],
    ['turn_off', ['Apagar', 'Turn off'], 'powerOff'],
  ],
  cover: [
    ['open_cover', ['Abrir', 'Open'], 'chevUp'],
    ['close_cover', ['Cerrar', 'Close'], 'chevDown'],
    ['set_cover_position', ['Posición', 'Position'], 'slider', ['position', '%', 0, 100, 50]],
  ],
  media: [
    ['turn_on', ['Prender', 'Turn on'], 'power'],
    ['turn_off', ['Apagar', 'Turn off'], 'powerOff'],
    ['volume_set', ['Volumen', 'Volume'], 'volume', ['volume_level', '%', 0, 100, 20]],
  ],
  vacuum: [
    ['start', ['Limpiar', 'Clean'], 'play'],
    ['pause', ['Pausa', 'Pause'], 'pause'],
    ['return_to_base', ['A la base', 'To the dock'], 'home'],
  ],
  scene: [['turn_on', ['Activar', 'Activate'], 'sparkle']],
  script: [['turn_on', ['Correr', 'Run'], 'play']],
};

const SVC_OF23 = { input_boolean: 'switch', media_player: 'media' };

const svcs23 = id => {
  const domain = String(id || '').split('.')[0];
  return SVC23[SVC_OF23[domain] || domain] || [];
};

const svcOf23 = (id, svc) => svcs23(id).find(s => s[0] === svc) || null;

const takes23 = (id, svc) => {
  const { 3: v } = svcOf23(id, svc) || [];
  if (!v || v[1] === 'mode') return v || null;
  const own = (ent23(id) || { takes: {} }).takes[v[0]];
  return own ? [v[0], v[1], ...own] : null;
};

const offers23 = id => svcs23(id).filter(([svc, , , v]) => !v || svc === 'turn_on' || takes23(id, svc));

const valOf23 = (id, svc) => {
  const v = takes23(id, svc);
  if (!v) return undefined;
  if (v[1] !== 'mode') return v[4];
  const modes = ent23(id) ? ent23(id).opts.map(o => o[0]) : [];
  return modes.includes('cool') ? 'cool' : modes[0];
};

const notifiers23 = () => [
  ...((homeModel().home().alerts || {}).phones || []).map(id => [
    id,
    'phone23',
    [homeModel().nameOf(id), homeModel().nameOf(id)],
  ]),
  ['hm', 'bell', ['HomeManager', 'HomeManager']],
];

const notifyName23 = id => {
  const n = notifiers23().find(x => x[0] === id);
  return n ? T(...n[2]) : homeModel().nameOf(id);
};

const remName23 = rid => (REMOTES[rid] ? T(...REMOTES[rid][1]) : String(rid || '').replace(/^(ir|rf|hm):/, ''));

const keyName23 = key => (key ? env.automations.buttonName(homeModel(), key) : T('Elegir', 'Choose'));

const W23 = {
  time: ['clock', ['A una hora', 'At a time']],
  sun: ['sunset23', ['Con el sol', 'With the sun']],
  state: ['state', ['Cambia un estado', 'A state changes']],
  num: ['gauge', ['Un valor pasa un límite', 'A value crosses a limit']],
};

const JOIN23 = op => (op === 'and' ? T('y', 'and') : op === 'or' ? T('o', 'or') : T('ni', 'nor'));

const hm23 = s => {
  const [h, m] = String(s || '0:0')
    .split(':')
    .map(Number);
  return h * 60 + (m || 0);
};

const DAYS23 = () => [T('D', 'S'), T('L', 'M'), T('M', 'T'), T('M', 'W'), T('J', 'T'), T('V', 'F'), T('S', 'S')];

const daysText23 = days =>
  days.length === 7
    ? T('todos los días', 'every day')
    : days.join() === '1,2,3,4,5'
      ? T('de lunes a viernes', 'Monday to Friday')
      : days.join() === '0,6'
        ? T('sábados y domingos', 'weekends')
        : days.map(d => DAYS23()[d]).join(' ');

const whenIc23 = u => (u.when[0] ? W23[u.when[0].k][0] : 'tap');

const skyNow23 = () => {
  const h = new Date().getHours();
  return h >= 7 && h < 18 ? 'day' : h < 20 && h >= 18 ? 'sunset' : 'night';
};

const SKY23 = () => [
  [
    null,
    [
      ['auto', 'auto', T('Como afuera', 'As outside'), 'sun.sun'],
      ['day', 'sun', T('Día', 'Day')],
      ['sunset', 'sunset23', T('Atardecer', 'Sunset')],
      ['night', 'moon', T('Noche', 'Night')],
    ],
  ],
];

const readGroups23 = () => [
  [null, [['', 'nothing', T('Ninguno', 'None')]]],
  ...[...new Set(ENT19.map(x => T(...x[2])))].map(a => [
    a,
    ENT19.filter(x => T(...x[2]) === a && typeof x[3] === 'number').map(x => [
      x[0],
      x[5],
      T(...x[1]),
      x[0],
      false,
      fmt19(x[3]) + (x[4] ? ' ' + x[4] : ''),
    ]),
  ]),
];

const WIN_TYPES24 = () => [
  ['roller', T('Persiana enrollable', 'Roller blind'), 'winRoller'],
  ['venetian', T('Persiana de lamas', 'Venetian blind'), 'winVenetian'],
  ['vertical', T('Bandas verticales', 'Vertical blind'), 'winVertical'],
  ['curtains', T('Dos cortinas que abren al centro', 'Two curtains opening at the centre'), 'winCurtains'],
  ['curtain', T('Una cortina que corre al costado', 'One curtain sliding aside'), 'winCurtain'],
];

const winLat24 = w => w === 'curtain' || w === 'vertical';

const FAB24 = '#D9CBB4';

const winOf24 = o => ({
  win: o.win || { left: 'curtain', right: 'curtain', top: 'roller', both: 'curtains' }[o.side] || 'roller',
  side: o.winSide || (o.side === 'right' ? 'r' : 'l'),
  land: o.land || 'garden',
  time: o.time || 'auto',
  fabric: o.fabric || '',
  read: o.read || '',
});

const garden24 =
  () => html`<svg className="w24-land" viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <path d="M0 70 Q60 40 120 62 T240 52 T300 60 V120 H0Z" fill="#9CC28F" />
  <path d="M0 88 Q70 66 150 84 T300 78 V120 H0Z" fill="#7FAE72" />
  <g className="ws-tree t1"><rect x="44" y="56" width="5" height="34" fill="#6B5A45" /><circle cx="46" cy="50" r="17" fill="#5E9A5A" /><circle cx="36" cy="58" r="11" fill="#6FAA63" /><circle cx="57" cy="58" r="12" fill="#558F50" /></g>
  <g className="ws-tree t2"><rect x="232" y="48" width="6" height="44" fill="#6B5A45" /><circle cx="235" cy="40" r="22" fill="#4F8A4C" /><circle cx="220" cy="50" r="13" fill="#62A15C" /><circle cx="250" cy="52" r="14" fill="#4C8549" /></g>
  <g className="ws-bush"><circle cx="110" cy="104" r="16" fill="#4F8A4C" /><circle cx="128" cy="100" r="13" fill="#5E9A5A" /><circle cx="186" cy="106" r="15" fill="#558F50" /><circle cx="202" cy="102" r="11" fill="#6FAA63" /><circle cx="20" cy="110" r="14" fill="#558F50" /><circle cx="285" cy="108" r="15" fill="#4F8A4C" /></g>
</svg>`;

const city24 = () =>
  html`<svg className="w24-land" viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 120V70h30V50h24v20h20V36h26v34h18V58h30v62zM150 120V46h28v18h22V30h30v40h20V56h24v64h-24" fill="#9AA7B4" /><path d="M0 120V86h40V74h30v12h44V80h40v40z" fill="#7F8D9B" /><path d="M150 120V92h50V80h40v12h60v28z" fill="#8B98A5" /></svg>`;

const ctl24 = (ctx, fn) => (ctx && ctx.controls ? ctx.controls.find(x => x.fn === fn) : null);

const val24 = (ctx, fn) => {
  const k = ctl24(ctx, fn);
  if (!k || !ctx.ctlVal) return undefined;
  const v = ctx.ctlVal[k.id];
  return v ?? (FN[fn].k === 'options' ? 0 : FN[fn].k === 'toggle' ? false : FN[fn].def);
};

const SS_PARTS24 = [
  ['power', 'power'],
  ['acMode', 'snow'],
  ['temp', 'thermo'],
  ['acFan', 'fan'],
  ['vane', 'swing'],
  ['swing', 'swing'],
  ['eco', 'leaf'],
  ['turbo', 'flash'],
  ['sleep', 'moon'],
];

const ssAvail24 = ctx => SS_PARTS24.filter(([fn]) => FN[fn] && ctl24(ctx, fn));

const ssOn24 = (c, fn) => !(c.ssOff || []).includes(fn);

const ssBits24 = (c, ctx) =>
  ssAvail24(ctx)
    .filter(([fn]) => ssOn24(c, fn))
    .map(([fn]) => {
      const v = val24(ctx, fn),
        f = FN[fn];
      if (fn === 'power') return v === false ? T('Apagado', 'Off') : T('Prendido', 'On');
      if (f.k === 'options')
        return (
          (fn === 'acFan' ? T('vent. ', 'fan ') : fn === 'vane' ? T('lamas ', 'vane ') : '') +
          T(...optsOf(f)[v || 0][2]).toLowerCase()
        );
      if (f.k === 'value' || f.k === 'rel') return fmtV(f, v);
      return v ? T(...f.n) : null;
    })
    .filter(Boolean);

const ssText24 = (c, ctx) => {
  if (!ctx || !ctx.controls) return T('Estado completo', 'Full state');
  const b = ssBits24(c, ctx);
  return T('Estado', 'State') + ': ' + (b.join(' · ') || '—') + ((c.ssTimes || 1) > 1 ? ' ×' + c.ssTimes : '');
};

const crRooms24 = ctx => {
  const rc = ctl24(ctx, 'rooms');
  const mask = rc && ctx.ctlVal ? ctx.ctlVal[rc.id] || 0 : 0;
  return optsOf(FN.rooms).filter((o, i) => mask & (1 << i));
};

const crText24 = (c, ctx) => {
  if (!ctx) return T('Limpiar lo elegido', 'Clean the selection');
  const rs = crRooms24(ctx);
  if (!rs.length && c.crEmpty === 'none') return null;
  const su = ctl24(ctx, 'suction'),
    mo = ctl24(ctx, 'mopLevel');
  return (
    (rs.length ? rs.map(o => T(...o[2])).join(', ') : T('Toda la casa', 'Whole house')) +
    (su ? ' · ' + T(...optsOf(FN.suction)[val24(ctx, 'suction') || 0][2]) : '') +
    (mo ? ' · ' + T(...optsOf(FN.mopLevel)[val24(ctx, 'mopLevel') || 0][2]).toLowerCase() : '') +
    ((c.crPasses || 1) > 1 ? ' · ×' + c.crPasses : '')
  );
};

const LCD_TINT24 = {
  green: ['#C3CBB5', '#AEB79F', '#1E2620'],
  blue: ['#CFE0EE', '#AFC7DB', '#16263A'],
  amber: ['#F1DCA8', '#DCBD7B', '#3A2A10'],
  white: ['#ECEFEA', '#D5DAD3', '#1F2421'],
  dark: ['#1E2A28', '#121A18', '#7DF9EA'],
};

const lcdHas24 = (c, k) => !((c.lcd || {}).hide || []).includes(k);

const SCREENS = [
  ['ficha', 'Ficha del símbolo', 'sc-f2', 'ficha'],
  ['uso', 'Uso diario', 'sc-u2', 'uso'],
  ['controles', 'Controles', 'sc-c2', 'controles'],
  ['disenador', 'Editor del control', 'sc-d2', 'disenador'],
  ['ajustes', 'Ajustes', 'sc-ajustes', 'ajustes'],
  ['paneles', 'Paneles', 'sc-u2', 'paneles'],
];

let screen = SCREENS.some(([id]) => id === location.hash.slice(1)) ? location.hash.slice(1) : 'uso';

let lang = env.lang === 'en' ? 'en' : 'es';

const COMPONENTS = {};

let root;
