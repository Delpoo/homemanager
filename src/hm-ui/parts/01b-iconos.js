const ICONS = {
  close: 'M6 6l12 12M18 6L6 18',
  chevDown: 'M6 9l6 6 6-6',
  chevUp: 'M6 15l6-6 6 6',
  chevRight: 'M9 6l6 6-6 6',
  chevLeft: 'M15 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12l5 5 9-10',
  pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  reset: 'M4 4v6h6M4.5 15a8 8 0 1 0 2-8.5L4 10',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.6M12 17h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  marker: 'M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  ac: 'M3 5h18v8H3zM6 10h12M7.5 16.5c0 1.2-1 1.8-1 3M12 16v3.5M16.5 16.5c0 1.2 1 1.8 1 3',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  thermo: 'M10 4a2 2 0 1 1 4 0v10a4 4 0 1 1-4 0zM12 9v7',
  curtain: 'M4 4h16M6 4v16M18 4v16M6 4c3 4 3 12 0 16M18 4c-3 4-3 12 0 16',
  fridge: 'M6 3h12v18H6zM6 10h12M9 6v2M9 13v3',
  meter: 'M4 5h16v14H4zM8 15l3-5 2 3 3-5M7 8h.01',
  door: 'M6 3h10v18H6zM16 21h3M13 12h.01',
  tv: 'M3 6h18v12H3zM8 21h8M12 18v3',
  router: 'M3 14h18v6H3zM7 17h.01M11 17h.01M8 10a6 6 0 0 1 8 0M5.5 7.5a10 10 0 0 1 13 0',
  lan: 'M10 3h4v4h-4zM4 17h4v4H4zM16 17h4v4h-4zM12 7v5M6 17v-3h12v3',
  resize: 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7',
  crop: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  opacity: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v18M12 8h6M12 12h8.5M12 16h6',
  shape: 'M4 4h7v7H4zM17.5 14a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM17 3l4 7h-8z',
  auto: 'M5 19L15 9M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.7 1.3L21 13l-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z',
  circle: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  pill: 'M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7z',
  dot: 'M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  circleOff: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM6.3 6.3l11.4 11.4',
  square: 'M5 5h14v14H5z',
  rounded: 'M9 5h6a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4z',
  palette:
    'M12 3a9 9 0 0 0 0 18c1.4 0 2-.9 2-1.9 0-1-.9-1.5-.9-2.5s.9-1.6 2-1.6h2.1A3.8 3.8 0 0 0 21 11c0-4.4-4-8-9-8zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01',
  dropper: 'M15 4l5 5-2 2-5-5zM13 6l-8 8v5h5l8-8',
  sparkle: 'M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4z',
  plusC: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v8M8 12h8',
  minusC: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12h8',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  linkOff:
    'M10 14a4 4 0 0 0 5.7 0l1.2-1.2M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1M4 4l16 16M13 6.3l.3-.3a4 4 0 0 1 5.7 5.7l-.3.3',
  gauge: 'M5 17a8 8 0 1 1 14 0M12 13l3-4',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0',
  bellAlert: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0M12 8v3M12 13.5h.01',
  tap: 'M9 11V5a1.5 1.5 0 0 1 3 0v6M12 10.5a1.5 1.5 0 0 1 3 0V12M15 11.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15.5a1.6 1.6 0 0 1 2.6-1.8L9 16',
  hold: 'M9 11V5a1.5 1.5 0 0 1 3 0v6M12 10.5a1.5 1.5 0 0 1 3 0V12M15 11.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15.5a1.6 1.6 0 0 1 2.6-1.8L9 16M4 4h4M16 4h4',
  tune: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  pin: 'M9 3h6l-1 6 3 3H7l3-3zM12 12v9',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff:
    'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.3 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2',
  push: 'M4 15h16v5H4zM12 15V8M9 11l3-3 3 3',
  sync: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
  slider: 'M8 4v16M16 4v16M5 9h6M13 15h6',
  updown: 'M7 9l5-5 5 5M7 15l5 5 5-5',
  listSel: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  flash: 'M13 3L5 14h6l-1 7 8-11h-6z',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  lockOpen: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 7.5-2',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  arrowDown: 'M12 5v14M6 13l6 6 6-6',
  tube: 'M9 3h6M10 3v13a2 2 0 0 0 4 0V3M10 12h4',
  db: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  snow: 'M12 2v20M4 7l16 10M20 7L4 17M9 4l3 2 3-2M9 20l3-2 3 2',
  fire: 'M12 21c-4 0-6-3-6-6 0-4 4-6 4-10 3 2 5 5 5 8 1-1 1.5-2 1.5-3 1.5 1.5 1.5 3 1.5 5 0 3-2 6-6 6z',
  water: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  fan: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 10c0-4 1-7 3-7s2 3-1 6M14 12c4 0 7 1 7 3s-3 2-6-1M12 14c0 4-1 7-3 7s-2-3 1-6M10 12c-4 0-7-1-7-3s3-2 6 1',
  power: 'M12 3v8M6.5 6.5a8 8 0 1 0 11 0',
  powerOff: 'M12 3v4M6.5 6.5a8 8 0 1 0 11 0M4 4l16 16',
  autoMode: 'M5 19l7-14 7 14M8 13h8',
  ring: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  led: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v2M12 19v2M3 12h2M19 12h2',
  number: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
  text: 'M5 5h14M12 5v14M9 19h6',
  badge: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM11 9l2-1v8',
  iconColour: 'M12 3l2.5 5.5L20 9.5l-4 4 1 5.5-5-2.7-5 2.7 1-5.5-4-4 5.5-1z',
  borderIc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  widthIc: 'M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3',
  heightIc: 'M12 4v16M9 7l3-3 3 3M9 17l3 3 3-3',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  rf: 'M4 10a10 10 0 0 1 16 0M7 13a6 6 0 0 1 10 0M12 16v5M10 21h4',
  ir: 'M5 12a7 7 0 0 1 14 0M8.5 12a3.5 3.5 0 0 1 7 0M12 12v8M9 20h6',
  design: 'M3 21l4-1 12-12-3-3L4 17zM14 6l3 3M14 21h7',
  textSize: 'M4 7V5h10v2M9 5v14M7 19h4M14 13v-2h6v2M17 11v8M15.5 19h3',
  fill: 'M5 13l7-7 7 7-7 7zM19 17s2 2 2 3a2 2 0 0 1-4 0c0-1 2-3 2-3z',
  textColour: 'M6 20l6-16 6 16M8.5 14h7',
  corners: 'M4 20V10a6 6 0 0 1 6-6h10',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  idIc: 'M4 6h16v12H4zM8 10h3M8 14h6M15 10h1',
  truck: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  screen: 'M3 5h18v12H3zM8 21h8M12 17v4',
  haInfo: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M12 12v4M12 9h.01',
  page: 'M6 3h9l3 3v15H6zM9 12h6M9 16h6',
  web: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  menu: 'M4 6h16M4 12h10M4 18h7M17 15l3 3-3 3',
  nothing: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  fullControl: 'M8 2h8v20H8zM12 6h.01M10 11h4M10 15h4',
  halo: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 22a10 10 0 1 0 0-20',
  gradient: 'M4 6h16v12H4zM8 6v12M12 6v12M16 6v12',
  state: 'M4 12h4l2-5 4 10 2-5h4',
  sevIc: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  bar: 'M4 9h16v6H4zM4 12h9',
  bars: 'M5 20V10M10 20V4M15 20v-8M20 20v-5',
  knob: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 12l3-5',
  stepsIc: 'M3 20h5v-5h5v-5h5V5h3',
  vert: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4',
  horiz: 'M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4',
  split: 'M6 4h12v6H6zM6 14h12v6H6z',
  dropdown: 'M4 6h16v5H4zM15 8l1.5 1.5L18 8M4 15h16M4 19h10',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z',
  send: 'M4 12l16-8-6 16-2-6z',
  sensor: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10',
  relRaised: 'M5 8h14v8H5zM7 18h10',
  relFlat: 'M5 8h14v8H5z',
  relOutline: 'M5 8h14v8H5z',
  sink: 'M12 4v10M8 10l4 4 4-4M5 19h14',
  burst: 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1',
  loop: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  stop: 'M7 7h10v10H7z',
  chart: 'M3 20h18M5 16l4-5 4 3 6-8',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  home: 'M3 11l9-7 9 7M5 9.5V20h14V9.5',
  play: 'M7 4l13 8-13 8z',
  battery: 'M3 8h15v8H3zM20 11v2M6 11h6',
  washer: 'M5 3h14v18H5zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM8 6h.01M11 6h.01',
  heater: 'M7 3h10v18H7zM10 7h4M10 11h4M12 15v3',
  kitchen: 'M4 10h16v10H4zM8 6v4M12 4v6M16 6v4',
  open: 'M7 14l5-5 5 5',
  closeArr: 'M7 10l5 5 5-5',
};

function Ic({ n, s = 18, w = 1.8, c }) {
  return html`<svg width=${s} height=${s} viewBox="0 0 24 24" fill="none" stroke=${c || 'currentColor'} strokeWidth=${w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICONS[n] || (n ? ICONS.shape : '')}></path></svg>`;
}

const PICK_ICONS = [
  'thermo',
  'water',
  'flash',
  'gauge',
  'power',
  'snow',
  'fire',
  'fan',
  'bulb',
  'sun',
  'moon',
  'clock',
  'battery',
  'bell',
  'home',
  'ac',
];

const dotP = (x, y) => `M${x - 1.5} ${y}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0`;

Object.assign(ICONS, {
  volume: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  volumeOff: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  input: 'M4 12h11M11 8l4 4-4 4M15 4h5v16h-5',
  channel: 'M3 8h18v12H3zM8 3l4 5 4-5',
  dpad: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  touchpad: 'M4 4h16v16H4zM9 12h6M12 9v6',
  back: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  dialpad: [
    [6, 4.5],
    [12, 4.5],
    [18, 4.5],
    [6, 10],
    [12, 10],
    [18, 10],
    [6, 15.5],
    [12, 15.5],
    [18, 15.5],
    [12, 21],
  ]
    .map(([x, y]) => dotP(x, y))
    .join(''),
  prev: 'M18 6v12l-8-6zM7 6v12',
  next: 'M6 6v12l8-6zM17 6v12',
  pause: 'M8 5v14M16 5v14',
  robot: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M6.5 8h11M10 15a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  target: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  rooms: 'M3 4h18v16H3zM12 4v9M3 13h9M16 13h5',
  wind: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7',
  swing: 'M12 4v5M6 6l3 4M18 6l-3 4M7 15a5 5 0 0 1 10 0M4 20h16',
  leaf: 'M5 19C5 11 11 5 20 5c0 9-6 15-14 15M5 19l7-7',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 3 1.1-6.2L3 9.7l6.2-.9z',
  tilt: 'M4 6l16 3M4 11l16 3M4 16l16 3',
  fader: 'M8 3h8v18H8zM8 13h8',
  swipeH: 'M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4',
  swipeV: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4',
  rocker: 'M8 3h8v18H8zM12 6.5v4M10 8.5h4M10 15.5h4',
  toggleIc: 'M2 12a5 5 0 0 1 5-5h10a5 5 0 0 1 0 10H7a5 5 0 0 1-5-5zM14.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  remote:
    'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM10.5 6.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M10 11h4M10 14h4M10 17h4',
  planIc: 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2zM9 3v16M15 5v16',
  showIv: 'M4 8h6v8H4zM13 9h7M13 12h7M13 15h5',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  pm: 'M2.5 12h4M17.5 12h4M19.5 10v4M9 7h6v10H9z',
  zoomIn: 'M10.5 10.5m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5L20 20M10.5 7.5v6M7.5 10.5h6',
});

Object.assign(ICONS, {
  playlist: 'M4 6h12M4 11h12M4 16h7M16 14l5 3-5 3z',
  apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  rew: 'M11 6v12l-7-6zM20 6v12l-7-6z',
  ff: 'M13 6v12l7-6zM4 6v12l7-6z',
  sparkLine: 'M3 17l5-6 4 3 4-7 5 5',
  grid4: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  resizeC: 'M14 20h6v-6M20 20l-7-7',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  bold: 'M7 4h6a4 4 0 0 1 0 8H7zM7 12h7a4 4 0 0 1 0 8H7z',
  gap: 'M4 4h6v16H4zM14 4h6v16h-6z',
  dup: 'M8 3h8v18H8zM3 7v10M21 7v10',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  transport: 'M5 5v14l7-7zM14 5h2v14h-2zM19 5h2v14h-2z',
});

Object.assign(ICONS, {
  thermoDial: 'M5.6 18.4A9 9 0 1 1 18.4 18.4M12 12l3.5-3.5M9 21h6',
  segIc: 'M2 8h20v8H2zM9 8v8M15 8v8M3.5 9.5h4v5h-4z',
  levelIc: 'M4 19v-3M9 19v-6M14 19v-9M19 19V5',
  windowIc: 'M4 3h16v18H4zM4 11h16M12 11v10M6 5h12v4H6z',
  dispIc: 'M3 6h18v12H3zM6 13.5h5M6 10h3M15 9.5v5M13.5 11h3',
  mic: 'M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  ear: 'M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.5 1.5M10 9a2 2 0 0 1 4 0',
  waveIc: 'M2 12h3l2-6 3 12 3-9 2 5 2-2h5',
  confirmIc: 'M4 12l4 4 8-9M14 15.5l2 2 4-5',
  retry: 'M4 12a8 8 0 1 1 3 6.2M4 19v-5h5',
  fire: 'M12 22c-4.2 0-7-2.8-7-6.6 0-3 1.8-5 3.4-6.8.3 1.5 1.1 2.5 2.2 3C11 7.8 12.4 4.8 15 2c.3 3.3 1.5 5.2 2.7 7 1 1.5 1.8 3 1.8 5.2 0 4.2-3.3 7.8-7.5 7.8zM12 22c-1.6 0-2.8-1.1-2.8-2.8 0-1.5 1-2.5 1.8-3.6.9 1.2 3.1 2.2 3.1 4 0 1.5-.8 2.4-2.1 2.4',
});

Object.assign(ICONS, {
  sendState: 'M19.5 10A8 8 0 0 0 5 7M4.5 14A8 8 0 0 0 19 17M5 3v4h4M19 21v-4h-4M10 9.2l4.8 2.8-4.8 2.8z',
  ambi: 'M7 7h10v10H7zM3 9v6M21 9v6M9 3h6M9 21h6M4.5 4.5l2 2M19.5 4.5l-2 2M4.5 19.5l2-2M19.5 19.5l-2-2',
  guide: 'M3 5h18v14H3zM3 9h18M7 13h3M7 16h3M12 13h6M12 16h4',
  tvInfo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5',
  exitIc: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  adIc: 'M3 6h18v12H3zM6.5 15l2-6 2 6M7.2 13h2.6M13 9v6h2a3 3 0 0 0 0-6z',
  stopSq: 'M7 7h10v10H7z',
  mop: 'M12 3v10M7 13h10l1 8H6zM9 17v4M12 17v4M15 17v4',
  routine: 'M4 6h11M4 12h8M4 18h6M17 10l4 3-4 3z',
  winRoller: 'M4 3h16v18H4zM4 3h16v9H4zM10 12h4',
  winVenetian: 'M4 3h16v18H4zM5 6h14M5 9h14M5 12h14M5 15h14',
  winVertical: 'M4 3h16v18H4zM7 4v16M10 4v16M13 4v16',
  winCurtains: 'M3 3h18M4 3c0 6 1 12 3 18h2C8 15 8 8 9 3M20 3c0 6-1 12-3 18h-2c1-6 1-13 0-18',
  winCurtain: 'M3 3h18M4 3c0 6 1 12 4 18h4c-2-6-2-12-1-18',
});

Object.assign(ICONS, {
  tmOff:
    'M2.5 12a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0M7 9.8V12l1.3.9M12.5 12h3.5M14.5 10.2l1.6 1.8-1.6 1.8M18 12a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 0 0-4.4 0',
  tmOn: 'M2.5 12a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0M7 9.8V12l1.3.9M12.5 12h3.5M14.5 10.2l1.6 1.8-1.6 1.8M20.5 8.5v7',
  wifi: 'M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01',
  presetIc: 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM15 14l2 2 3-4',
});

PICK_ICONS.length = 0;

PICK_ICONS.push(
  'power',
  'push',
  'bulb',
  'sun',
  'moon',
  'star',
  'fan',
  'wind',
  'swing',
  'snow',
  'fire',
  'water',
  'leaf',
  'flash',
  'thermo',
  'gauge',
  'clock',
  'tmOff',
  'tmOn',
  'bell',
  'home',
  'back',
  'menu',
  'input',
  'tv',
  'volume',
  'volumeOff',
  'channel',
  'play',
  'pause',
  'stopSq',
  'prev',
  'next',
  'rew',
  'ff',
  'chevUp',
  'chevDown',
  'chevLeft',
  'chevRight',
  'stop',
  'curtain',
  'tilt',
  'robot',
  'target',
  'rooms',
  'kitchen',
  'mop',
  'routine',
  'ambi',
  'guide',
  'tvInfo',
  'exitIc',
  'gear',
  'sparkle',
  'palette',
  'sync',
  'dots',
  'ac',
  'presetIc',
  'sendState',
  'wifi',
  'lock',
);

Object.assign(ICONS, { dblCheck: 'M2 12l4.5 4.5L15 8M9 16.5l1.5 1.5L22 7.5' });

Object.assign(ICONS, { mapIc: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM12 8v.01M11 11h1v6h1' });

Object.assign(ICONS, {
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  fileIr: 'M6 3h9l4 4v14H6zM15 3v4h4M9 15a3 3 0 0 1 6 0M10.5 17.5a1.5 1.5 0 0 1 3 0',
  fileJson:
    'M6 3h9l4 4v14H6zM15 3v4h4M10.5 11c-1 0-1 .8-1 1.8s0 1.7-1 1.7c1 0 1 .8 1 1.7s0 1.8 1 1.8M13.5 11c1 0 1 .8 1 1.8s0 1.7 1 1.7c-1 0-1 .8-1 1.7s0 1.8-1 1.8',
  fileChip: 'M6 3h9l4 4v14H6zM15 3v4h4M9.5 11.5h5v5h-5zM9.5 13H8M9.5 15H8M14.5 13H16M14.5 15H16',
  fileBox: 'M6 3h9l4 4v14H6zM15 3v4h4M9 13h6v5H9zM9 13l1.5-2h3L15 13',
});

Object.assign(ICONS, {
  zoomOut: 'M10.5 10.5m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5L20 20M7.5 10.5h6',
  search: 'M10.5 10.5m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5L20 20',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  nowIc: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  away: 'M10 4h8v16h-8M3 12h11M10 8l4 4-4 4',
});

Object.assign(ICONS, {
  rf: 'M12 11v10M9.5 21h5M12 11.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM8.6 6.9a5 5 0 0 0 0 7.1M15.4 6.9a5 5 0 0 1 0 7.1M5.6 4a9 9 0 0 0 0 12.8M18.4 4a9 9 0 0 1 0 12.8',
  zigbee: 'M5 5h14L5 19h14M8.5 12h7',
  cmd: 'M4 5h16v14H4zM7.5 10l2.5 2-2.5 2M12 15h4.5',
  folder: 'M3 6h6l2 2h10v11H3z',
  files: 'M8 3h8l4 4v11H8zM16 3v4h4M4 7v14h11',
  scope: 'M3 4h18v16H3zM3 12h3l2-5 3 10 2-7 2 4h7',
  sendOk: 'M4 12l16-8-6 16-3-7zM11 13l9-9',
  homes: 'M3 11l6-5 6 5M5 10v8h8v-8M13 8l4-3 4 3M19 7v11h-4',
});

Object.assign(ICONS, {
  sofa: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11h18v6H3zM5 17v2M19 17v2',
  bed: 'M3 18V7M3 13h18v5M21 18v-5a3 3 0 0 0-3-3h-7v3M6.5 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  imageIc: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01',
});

Object.assign(ICONS, {
  collapse: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
  expand: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
});

(function editTop19() {
  const top = document.querySelector('.top');
  if (!top || document.getElementById('tedit')) return;
  const box = document.createElement('div');
  box.id = 'tedit';
  box.className = 'tedit';
  const svg = n =>
    `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n]}"></path></svg>`;
  box.innerHTML = `<span class="te-title"><span class="te-ic" id="tedit-ic"></span><span class="te-tx"><small id="tedit-kind"></small><b id="tedit-text"></b></span></span><span class="grow"></span><button type="button" class="te-chg" id="tedit-chg" data-te="changes" hidden><b>0</b><span></span></button><button type="button" class="te-ib" data-te="undo" title="Deshacer · Ctrl+Z" aria-label="Deshacer">${svg('undo')}</button><button type="button" class="te-ib" data-te="redo" title="Rehacer · Ctrl+Y" aria-label="Rehacer">${svg('redo')}</button><span class="te-sep"></span><button type="button" class="te-b" data-te="discard">Descartar</button><button type="button" class="te-b save" id="tedit-save" data-te="save">Guardar</button>`;
  top.appendChild(box);
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-te]');
    if (!b) return;
    const k = b.dataset.te,
      c = ctxNow();
    if (k === 'changes') changesPop19();
    else if (k === 'undo') ptoast(L19('Deshace el último cambio.', 'Undoes the last change.'));
    else if (k === 'redo') ptoast(L19('Rehace lo último que deshiciste.', 'Redoes what you undid.'));
    else if (k === 'save') {
      saveCtx19(c, () => {
        if (c === 'plan') go('uso', true);
        else navBack(() => go('uso', true));
      });
    } else if (k === 'discard') {
      const out = () => (c === 'plan' ? go('uso', true) : navBack(() => go('uso', true)));
      if (!isDirty(c)) {
        out();
        return;
      }
      hmDialog19({
        icon: 'trash',
        title: L19('¿Descartar los cambios de ', 'Discard the changes to ') + ctxWhat(c) + '?',
        text: L19('Vuelve a como estaba la última vez que guardaste:', 'Goes back to how it was when you last saved:'),
        list: dirtyList19(c),
        buttons: [
          [L19('Seguir editando', 'Keep editing'), '', null],
          [
            L19('Descartar', 'Discard'),
            'danger pri',
            () => {
              discardCtx19(c);
              leaveNow19(out);
            },
          ],
        ],
      });
    }
  });
})();

Object.assign(ICONS, { magnet: 'M6 3v8a6 6 0 0 0 12 0V3M6 7h4M14 7h4' });

Object.assign(ICONS, {
  contrast22: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 3v18M12 7h7M12 11h9M12 15h8.4M12 19h4',
  themeAuto22: 'M3 4h18v12H3zM8 20h8M12 16v4M12 4v12M12 7h9M12 10h9M12 13h9',
  beep22: 'M3 12h3l2-5 3 10 3-14 3 12 2-3h2',
  range22: 'M4 12h16M4 8v8M20 8v8M9 10v4M14 10v4',
});

Object.assign(ICONS, {
  sunrise23: 'M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 3v6M9 6l3-3 3 3M4.2 11.2l1.4 1.4M19.8 11.2l-1.4 1.4',
  sunset23: 'M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 3v6M9 6l3 3 3-3M4.2 11.2l1.4 1.4M19.8 11.2l-1.4 1.4',
  person23: 'M12 4a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 12 4zM5 20a7 7 0 0 1 14 0',
  motion23:
    'M13.5 3.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM9 21l2.2-5.5L8.5 12l1.6-4.2 4.4 2.6 2.5 1.1M8.5 12l-3 1.2M13.2 15.2l1.8 5.8',
  branch23: 'M6 3v18M6 8h5a5 5 0 0 1 5 5v8M13 18l3 3 3-3',
  phone23:
    'M8 2h8a1.5 1.5 0 0 1 1.5 1.5v17A1.5 1.5 0 0 1 16 22H8a1.5 1.5 0 0 1-1.5-1.5v-17A1.5 1.5 0 0 1 8 2zM11 18.5h2',
  code23: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  group23: 'M4 6h16M4 12h10M4 18h10M18 10v10',
});
