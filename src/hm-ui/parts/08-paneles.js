function FanScene19({ on, speed = 2, light }) {
  return html`<div className=${cx('fscene', on && 'on', light && 'lit')} style=${{ '--spd': on ? (2.2 / Math.max(1, speed)).toFixed(2) + 's' : '0s' }}>
    <i className="fs-glow"></i>
    <svg className="fs-fan" viewBox="0 0 120 120" aria-hidden="true"><g className="fs-blades">${[0, 72, 144, 216, 288].map(a => html`<path key=${a} d="M60 60 C62 42 70 22 64 12 C58 8 54 14 54 22 C54 38 57 50 60 60Z" fill="#C9B79C" stroke="#A99677" strokeWidth="1" transform=${`rotate(${a} 60 60)`} />`)}</g><circle cx="60" cy="60" r="11" fill="#E9E3D6" stroke="#B9AC95" /><circle cx="60" cy="60" r="5" fill=${light ? '#FFD983' : '#D6CDBC'} /></svg>
    <span className="fs-air a1"></span><span className="fs-air a2"></span><span className="fs-air a3"></span>
  </div>`;
}

function LightScene19({ on, bri = 70, ct = 3000 }) {
  const warm = Math.max(0, Math.min(1, (ct - 2700) / 3800));
  const col = `rgb(255, ${Math.round(196 + warm * 50)}, ${Math.round(120 + warm * 125)})`;
  return html`<div className=${cx('lscene', on && 'on')} style=${{ '--lc': col, '--lb': on ? (0.25 + (bri / 100) * 0.75).toFixed(2) : 0 }}>
    <i className="ls-cord"></i>
    <svg className="ls-lamp" viewBox="0 0 80 50" aria-hidden="true"><path d="M10 44 Q40 -6 70 44Z" fill="#3D4A42" /><rect x="34" y="0" width="12" height="6" rx="2" fill="#2E3833" /></svg>
    <i className="ls-bulb"></i><i className="ls-cone"></i><i className="ls-floor"></i>
  </div>`;
}

function AcScene19({ on, mode = 'cool' }) {
  return html`<div className=${cx('acscene', on && 'on', 'm-' + mode)}>
    <div className="ac-unit"><i className="ac-led"></i><i className="ac-flap"></i></div>
    <div className="ac-air">${[0, 1, 2, 3, 4, 5].map(i => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
  </div>`;
}

function PurifierScene19({ on, pm = 4 }) {
  const q = pm <= 12 ? 'good' : pm <= 35 ? 'mid' : 'bad';
  return html`<div className=${cx('pscene', on && 'on', 'q-' + q)}>
    <div className="ps-tower"><i className="ps-ring"></i><i className="ps-grill"></i></div>
    <div className="ps-dust">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
    <div className="ps-clean">${[0, 1, 2].map(i => html`<i key=${i} style=${{ '--i': i }}></i>`)}</div>
  </div>`;
}

function PlantScene19({ m = 26 }) {
  return html`<div className=${cx('plscene', m < 30 && 'dry')}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><g className="pl-leaves"><path d="M50 62 C30 52 24 34 30 20 C44 30 50 44 50 62Z" fill="#5E9A5A" /><path d="M50 62 C70 50 78 34 72 18 C58 28 50 44 50 62Z" fill="#4F8A4C" /><path d="M50 64 C46 44 50 28 58 16 C62 34 56 50 50 64Z" fill="#6FAA63" /></g><path d="M30 64 h40 l-5 30 h-30z" fill="#C98B5E" /><rect x="28" y="60" width="44" height="7" rx="2" fill="#B57A4F" /></svg>
    <span className="pl-bar"><i style=${{ height: m + '%' }}></i></span>
  </div>`;
}

let BID = 100;

const panelRef22 = k => (k === 'now' ? 'now' : 'type:' + k);

const panelIO22 = () => homeModel().panel('now').screen;

const catName22 = type => (CATALOG19.find(c => c[0] === type) || [0, 0, ['', '']])[2];

const fromDoc22 = (d, k) => panelIO22().screenBlock(d, k, catName22(d.type));

const nb = (d, k, fill = () => ({})) => {
  const b = { ...fromDoc22(d, k), id: 'b' + BID++ };
  return { ...b, ...fill(b) };
};

const PANEL_KINDS = [
  ['now', 'nowIc', ['Panel Ahora', 'Now panel']],
  ['purifier', 'wind', ['Purificador', 'Purifier']],
  ['fan', 'fan', ['Ventilador', 'Fan']],
  ['light', 'bulb', ['Luz', 'Light']],
  ['ac', 'ac', ['Aire', 'AC']],
  ['cover', 'curtain', ['Cortina', 'Curtain']],
  ['plant', 'leaf', ['Planta', 'Plant']],
];

const fillSrc22 = src => b => ({ src: src || b.src });

const fillItems22 =
  (...src) =>
  b => ({ items: b.items.map((it, i) => ({ ...it, src: src[i] || it.src })) });

const templateFill22 = k =>
  ({
    now: {
      tiles: () => ({
        items: [
          {
            name: W('template19.now.climate.0.name', ['', '']),
            src: W('template19.now.climate.0.src', ''),
            sub: W('template19.now.climate.0.sub', ''),
          },
          {
            name: W('template19.now.climate.1.name', ['', '']),
            src: W('template19.now.climate.1.src', ''),
            sub: W('template19.now.climate.1.sub', ''),
          },
          { name: W('template19.now.climate.2.name', ['', '']), src: W('template19.now.climate.2.src', ''), sub: '' },
          {
            name: W('template19.now.climate.3.name', ['', '']),
            src: W('template19.now.climate.3.src', ''),
            sub: W('template19.now.climate.3.sub', ''),
          },
        ].filter(it => it.src),
      }),
      energy: fillSrc22(W('template19.now.energy.src', '')),
      timers: () => ({ quick: quick22() }),
      shortcuts: () => ({ items: W('template19.now.shortcuts', []) }),
    },
    purifier: {
      hero: fillSrc22(W('template19.purifier.hero.src', '')),
      tiles: fillItems22(
        W('template19.purifier.tiles.0.src', ''),
        W('template19.purifier.tiles.1.src', ''),
        W('template19.purifier.tiles.2.src', ''),
      ),
      switches: fillItems22(
        W('template19.purifier.switches.0.src', ''),
        W('template19.purifier.switches.1.src', ''),
        W('template19.purifier.switches.2.src', ''),
        W('template19.purifier.switches.3.src', ''),
      ),
      chart: fillSrc22(W('template19.purifier.chart.src', '')),
    },
    fan: { chart: fillSrc22(W('template19.fan.chart.src', '')) },
    light: { chart: fillSrc22(W('template19.light.chart.src', '')) },
    ac: {
      tiles: fillItems22(W('template19.ac.tiles.0.src', ''), W('template19.ac.tiles.1.src', '')),
      chart: fillSrc22(W('template19.ac.chart.src', '')),
    },
    cover: { tiles: fillItems22(W('template19.cover.tiles.0.src', ''), W('template19.cover.tiles.1.src', '')) },
    plant: {
      hero: fillSrc22(W('template19.plant.hero.src', '')),
      tiles: fillItems22(W('template19.plant.tiles.0.src', ''), W('template19.plant.tiles.1.src', '')),
      chart: fillSrc22(W('template19.plant.chart.src', '')),
    },
  })[k] || {};

function template19(k) {
  const { panelTemplate, newBlock } = panelIO22();
  const docs = panelTemplate(k);
  if (k === 'now' && W('template19.now.energy.src', '')) docs.splice(2, 0, newBlock('t-energy', 'energy'));
  const fill = templateFill22(k);
  return docs.map(d => nb(d, k, fill[d.type]));
}

function homePanel22(k) {
  const tmpl = template19(k);
  const v = homeModel().panel(panelRef22(k));
  const unset = k === 'now' ? !homeGiven() : v.template;
  return unset ? tmpl : v.blocks.map(d => fromDoc22(d, k));
}

const CATALOG19 = [
  ['hero', 'sparkle', ['Escena animada', 'Animated scene']],
  ['tiles', 'grid4', ['Valores', 'Values']],
  ['chart', 'chart', ['Gráfica', 'Chart']],
  ['controls', 'remote', ['Control', 'Control']],
  ['switches', 'toggleIc', ['Interruptores', 'Switches']],
  ['energy', 'flash', ['Energía', 'Energy']],
  ['alerts', 'bell', ['Alertas', 'Alerts']],
  ['on', 'power', ['Prendido ahora', 'On now']],
  ['shortcuts', 'star', ['Accesos', 'Shortcuts']],
  ['autos', 'routine', ['Automatizaciones', 'Automations']],
  ['timers', 'tmOff', ['Temporizadores', 'Timers']],
];

const PAN_ST0 = {
  on: true,
  pos: 60,
  speed: 50,
  light: true,
  bri: 70,
  ct: 3000,
  mode: 'cool',
  set: 24,
  pm: 4,
  preset: 'auto',
};

const stOf = (sid, use) => (sid || use ? liveOf(sid) : PAN_ST0);

const lvl22 = (v, n) => (v ? Math.max(1, Math.round((v * n) / 100)) : 0);

const PUR_MODE22 = {
  auto: 'auto',
  night: 'night',
  sleep: 'night',
  silent: 'night',
  favorite: 'fav',
  favourite: 'fav',
  manual: 'manual',
};

const purMode22 = st => PUR_MODE22[String(st.preset || '').toLowerCase()] || '';

const PUR_NAME22 = {
  auto: ['Auto', 'Auto'],
  night: ['Noche', 'Night'],
  fav: ['Favorito', 'Favourite'],
  manual: ['Manual', 'Manual'],
};

const AC_NOW22 = {
  cool: ['Enfriando', 'Cooling'],
  heat: ['Calentando', 'Heating'],
  dry: ['Secando', 'Drying'],
  fan: ['Ventilando', 'Fan'],
  auto: ['Automático', 'Auto'],
};

const fanWish22 = (sid, wish) => {
  const fan = ((homeModel().symbol(sid) || {}).entities || []).find(e => e.startsWith('fan.'));
  return fan ? { ...wish, entity: fan } : wish;
};

const doc22 = b => panelIO22().docBlock(b, LANG);

const srcEnt22 = (src, sym) => {
  const r =
    src && src.reading
      ? ((homeModel().symbol(sym) || {}).readings || []).find(x => x.id === src.reading) || {}
      : src || {};
  return r.attribute ? '' : r.entity || '';
};

const markOf22 = (id, from) => {
  const o = orderOf(id);
  return o && (!from || o.from === from) ? html`<${OrderMark} o=${o} />` : null;
};

const ALL22 = 'all:';

const allNo22 = {};

const allSays22 = from => {
  const os = homeModel()
    .home()
    .symbols.map(s => orderOf(s.id))
    .filter(o => o && o.from === from);
  const n = (...phases) => os.filter(o => phases.includes(o.phase)).length;
  return [
    T('Apagar todo', 'Turn all off'),
    ...[
      [n('sending'), T('enviando', 'sending')],
      [n('confirmed'), T('confirmadas', 'confirmed')],
      [n('received', 'expired'), T('sin confirmar', 'not confirmed')],
      [n('failed') + (allNo22[from] || 0), T('con problema', 'with a problem')],
    ].flatMap(([k, t]) => (k ? [k + ' ' + t] : [])),
  ].join(' · ');
};

const allOff22 = (ids, from, toast) => {
  const orders = orders19();
  if (!orders) return toast(notSent());
  allNo22[from] = ids.filter(id =>
    orders.send(id, { fn: 'power', to: false }, { what: T('Apagar', 'Turn off'), from }),
  ).length;
  toast(allSays22(from));
};

const ACT_ENT22 = { scene: 'turn_on' };

const actTo22 = (a, sym) => (a.do === 'key' ? a.symbol || sym : a.entity || '');

const actWish22 = a =>
  a.do === 'key' ? { key: a.key } : { fn: 'service', service: ACT_ENT22[a.do] || a.service, data: a.data };

const idle22 = () => {};

const symName = id => (homeModel().symbol(id) || {}).name || id;

const ctlSym20 = (b, sym) => (b.ctl ? dev20(b.ctl)[0] : sym);

function useEnts22(ids) {
  const [, force] = useState(0);
  const key = ids.join(' ');
  useEffect(() => {
    const f = () => force(x => x + 1);
    const offs = ids.map(id => homeModel().subscribe('entity:' + id, f));
    return () => offs.forEach(off => off());
  }, [key]);
}

const ON_TYPES20 = ['ac', 'light', 'fan', 'purifier', 'tv'];

const isOn20 = s => {
  const { assumed, on } = liveOf(s.id);
  return assumed ? assumed.on : !!on;
};

const onText20 = s => {
  const L = liveOf(s.id);
  const mode = s.type === 'ac' && !L.assumed && optsOf(FN.acMode).find(o => o[0] === L.mode);
  return (mode ? T(...mode[2]) + ' ' : '') + liveText(s.id);
};

const onNow20 = () =>
  homeModel()
    .home()
    .symbols.filter(s => ON_TYPES20.includes(s.type) && isOn20(s))
    .map(s => [s.id, s.icon || (KINDS[s.type] || {}).icon || 'power', [s.name, s.name], onText20(s), s.space]);

const actOther20 = v => {
  const [kind, a = '', b = ''] = String(v || '').split(':');
  if (kind === 'key' || kind === 'open') {
    const [, ic, n] = dev20(a);
    const k = kind === 'key' ? ' › ' + keyName20(a, b) : '';
    return [v, ic || 'star', kind === 'key' ? [n[0] + k, n[1] + k] : ['Abrir ' + n[0], 'Open ' + n[1]]];
  }
  const e = kind === 'scene' ? 'scene.' + a : kind === 'auto' ? 'automation.' + a : a;
  const st = homeModel().ha().states[e];
  const nm = (st && st.attributes && st.attributes.friendly_name) || e;
  return [v || '', 'star', [nm, nm]];
};

const NO_ACT22 = ['', 'nothing', ['Sin acción', 'No action']];

const newAct22 = k =>
  W('Paneles.shortcutAct', '') || (acts20().find(a => k === 'now' || /^(scene|auto):/.test(a[0])) || NO_ACT22)[0];

function ActPick20({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const acts = acts20();
  const cur = acts.find(a => a[0] === value) || (value ? actOther20(value) : NO_ACT22);
  const groups = [
    [T('Escenas', 'Scenes'), 'scene:'],
    [T('Automatizaciones', 'Automations'), 'auto:'],
    [T('Abrir un aparato', 'Open a device'), 'open:'],
    [T('Botón de un control', 'A remote’s button'), 'key:'],
  ];
  return html`<div className="ep19">
    <button type="button" className=${cx('ep-cur', open && 'on')} onClick=${() => setOpen(!open)} aria-expanded=${open}><span className="ep-ic"><${Ic} n=${cur[1]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...cur[2])}</b><span className="sub">${T('Qué hace', 'What it does')}</span></span><${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
    ${
      open &&
      html`<div className="ep-list">${groups.map(
        ([gn, pre]) =>
          html`<div key=${pre}><span className="mini ep-g">${gn}</span>${acts
            .filter(a => a[0].startsWith(pre))
            .map(
              a =>
                html`<button key=${a[0]} type="button" className=${cx('ep-row', a[0] === value && 'on')} onClick=${() => {
                  onChange(a[0]);
                  setOpen(false);
                }}><span className="ep-ic"><${Ic} n=${a[1]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...a[2])}</b></span><span></span></button>`,
            )}</div>`,
      )}</div>`
    }
  </div>`;
}

const FIELD22 = { state: 'on', temperature: 'temp', humidity: 'humidity', power: 'power' };

const srcOf22 = (src, sym) => {
  const r =
    src && src.reading
      ? ((homeModel().symbol(sym) || {}).readings || []).find(x => x.id === src.reading) || {}
      : src || {};
  if (r.entity) return homeModel().recordedValue(r.entity, r.attribute || '');
  const field = src && FIELD22[src.reading];
  const own = field && sym ? homeModel().recorded(sym, field) : null;
  return own && { ...own, power: field === 'power', lit: field === 'on' };
};

const srcNow22 = (src, sym) => {
  const r = srcOf22(src, sym);
  if (!r) return ['—', '', null];
  const s = homeModel().ha().states[r.entity];
  if (!s) return ['—', '', null];
  const away = ['unavailable', 'unknown', ''].includes(s.state);
  const raw = away ? null : r.attribute ? s.attributes[r.attribute] : s.state;
  const n = r.read(raw);
  const name = s.attributes.friendly_name || r.entity;
  if (r.power) return n == null ? ['—', '', null, name] : [...uWatts(n).split(' '), n, name];
  if (n != null) return [uNum(n), (!r.attribute && s.attributes.unit_of_measurement) || '', n, name];
  return [raw == null || typeof raw === 'object' ? '—' : fmt19(raw), '', null, name];
};

function LiveChart19({ source, color = '#4F7A5A', style = 'line', period = '24h', at }) {
  const read = useRecords19('paneles');
  const bars = style === 'bars';
  const r = read(source, period, bars ? 1 : { '24h': 4, '7d': 8, '30d': 1 }[period], source && source.lit && bars ? m => (m.mean * m.known) / HOUR_MS : undefined);
  const W = 360,
    H = 110,
    n = r.values.length;
  const known = r.values.filter(v => v != null);
  const lo = Math.min(0, ...known),
    max = (Math.max(0, ...known) - lo) * 1.15 || 1;
  const X = i => ((i + 0.5) / n) * W,
    Y = v => H - ((v - lo) / max) * (H - 10);
  const runs = r.values.reduce((l, v, i) => (v == null ? l : i && r.values[i - 1] != null ? [...l.slice(0, -1), [...l[l.length - 1], i]] : [...l, [i]]), []);
  const d = run => run.map((i, k) => (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(r.values[i]).toFixed(1)).join(' ') + (run.length > 1 ? '' : 'h0.01');
  const last = r.values.length && r.values[n - 1] != null ? n - 1 : -1;
  const names = r.parts ? spanLabels(r, period) : [];
  const shown = names.filter((_, i) => bars && n <= 7 ? true : i % Math.ceil(n / (period === '30d' ? 6 : period === '7d' ? 7 : 4)) === 0);
  const every = n && shown.length ? n / shown.length : 1;
  return html`<div className="lchart" role="img" aria-label=${at} title=${r.known ? '' : r.empty}>
    <svg viewBox=${`0 0 ${W} ${H + 16}`} preserveAspectRatio="none" aria-hidden="true">
      ${[0.25, 0.5, 0.75].map(f => html`<line key=${f} x1="0" x2=${W} y1=${H * f} y2=${H * f} className="lc-grid" />`)}
      ${bars ? r.values.map((v, i) => v != null && html`<rect key=${i} x=${i * (W / n) + W / n * 0.15} y=${Math.min(Y(v), Y(0))} width=${(W / n) * 0.7} height=${Math.max(0.5, Math.abs(Y(0) - Y(v)))} rx=${n > 7 ? 2 : 5} fill=${color} opacity=${i === n - 1 ? 1 : 0.55} />`) : html`${runs.map((run, i) => html`<path key=${i} d=${d(run) + ` L${X(run[run.length - 1])} ${Y(lo)} L${X(run[0])} ${Y(lo)} Z`} fill=${color} opacity=".12" />`)}<path className="lc-line" d=${runs.map(d).join('')} fill="none" stroke=${color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />${last >= 0 && html`<circle cx=${X(last)} cy=${Y(r.values[last])} r="3.6" fill=${color} />`}`}
      ${r.known ? shown.map((l, i) => html`<text key=${i} x=${Math.min(W - 12, Math.max(12, X(i * every)))} y=${H + 13} textAnchor="middle" className="lc-ax">${l}</text>`) : html`<text x=${W / 2} y=${H / 2 + 4} textAnchor="middle" className="lc-ax none">${r.empty}</text>`}
    </svg>
  </div>`;
}

function EnergyBlock22({ source, now, title }) {
  const r = useRecords19('paneles')(source && source.power ? source : null, 'today');
  return html`<div className="en19"><b className="hero-big">${now[0]}<small> ${now[1]}</small></b><span className="sub">${T('Hoy', 'Today')} ${kwhOf(r)} · ${T('pico', 'peak')} ${r.known ? uWatts(r.whole.max) : '—'}</span></div><${LiveChart19} source=${source} color="#D98B1F" at=${title} />`;
}

function WinScene22({ b, st, onSet }) {
  const [held, setHeld] = useState(null);
  const pos = held ?? st.pos ?? (st.on ? 100 : 0);
  return html`<${Window24} ...${winOf24(b)} pos=${pos} rad=${0} onDown=${heroDrag24(b, setHeld, onSet)} />`;
}

function Block19({ b, sym, use, send, toast, onOpen, canOpen }) {
  const cs = b.type === 'controls' ? ctlSym20(b, sym) : sym;
  const st = stOf(cs, use);
  const act = (wish, what) => send(cs, wish, what, b.id);
  const flip = () => act({ fn: 'power', to: flipOf(st) }, onOff(flipOf(st)));
  const t = tname(b.title);
  const head = html`<div className="bk-h"><span className="mini">${t}</span></div>`;
  if (b.type === 'hero') {
    const sc = b.scene;
    const isOn = uOn(st, T('Prendido', 'On'), T('Apagado', 'Off'));
    const wet = sc === 'plant' ? (st.moisture ?? srcNow22(doc22(b).source, sym)[2] ?? '—') : null;
    const big =
      sc === 'window'
        ? st.pos == null
          ? uOn(st, T('Abierta', 'Open'), T('Cerrada', 'Closed'))
          : st.assumed
            ? uAsk(`${st.pos} %`)
            : `${st.pos} %`
        : sc === 'fan'
          ? st.on && st.speed != null
            ? `${T('Velocidad', 'Speed')} ${lvl22(st.speed, 6)}`
            : isOn
          : sc === 'light'
            ? st.on && st.bri != null
              ? `${st.bri} %`
              : uOn(st, T('Prendida', 'On'), T('Apagada', 'Off'))
            : sc === 'ac'
              ? st.on && st.set != null
                ? uWith(st.set, '°')
                : isOn
              : sc === 'purifier'
                ? uWith(st.pm, ' µg/m³')
                : `${fmt19(wet)} %`;
    const sub =
      sc === 'window'
        ? st.pos == null
          ? ''
          : st.pos >= 100
            ? T('Abierta', 'Open')
            : st.pos <= 0
              ? T('Cerrada', 'Closed')
              : T('Entreabierta', 'Partly open')
        : sc === 'purifier'
          ? st.on && st.preset
            ? T(...(PUR_NAME22[purMode22(st)] || [st.preset, st.preset]))
            : isOn
          : sc === 'ac'
            ? st.on && st.mode
              ? T(...AC_NOW22[st.mode])
              : ''
            : sc === 'fan'
              ? [
                  st.on == null ? '' : st.on ? T('Girando', 'Spinning') : T('Quieto', 'Still'),
                  st.light ? T('luz prendida', 'light on') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : sc === 'light'
                ? st.on && st.ct != null
                  ? `${st.ct} K`
                  : ''
                : sc === 'plant'
                  ? ''
                  : '';
    const rd = b.read ? srcNow22(doc22(b).read, sym) : null;
    return html`<div className="bk hero19">
      <div className="hero-scene">${sc === 'window' ? html`<${WinScene22} b=${b} st=${st} onSet=${v => act({ fn: 'position', to: v }, v + ' %')} />` : sc === 'fan' ? html`<${FanScene19} on=${st.on} speed=${lvl22(st.speed, 6) || 2} light=${st.light} />` : sc === 'light' ? html`<${LightScene19} on=${st.on} bri=${st.bri ?? 70} ct=${st.ct ?? 3000} />` : sc === 'ac' ? html`<${AcScene19} on=${st.on} mode=${st.mode || 'cool'} />` : sc === 'purifier' ? html`<${PurifierScene19} on=${st.on} pm=${st.pm ?? 4} />` : html`<${PlantScene19} m=${typeof wet === 'number' ? wet : 50} />`}</div>
      <div className="hero-tx"><b className="hero-big" title=${assumedTip(st)}>${big}</b><span className="sub">${sub}${rd ? html`${sub ? ' · ' : ''}<span title=${rd[3]}><${Ic} n="gauge" s=${12} /> ${rd[0]}${rd[1] ? ' ' + rd[1] : ''}</span>` : null}</span>${sc === 'window' && markOf22(cs, b.id)}</div>
    </div>`;
  }
  if (b.type === 'tiles')
    return html`<div className="bk">${head}<div className=${cx('tiles19', [3, 6].includes((b.items || []).length) && 'three')}>${(
      b.items || []
    ).map((it, i) => {
      const { source, sub } = doc22(b).items[i];
      const [v, unit] = srcNow22(source, sym);
      const under = sub ? srcNow22(sub, sym) : null;
      return html`<div key=${i} className="tile19"><span className="sub ell">${tname(it.name)}</span><b>${v}<small>${unit ? ' ' + unit : ''}</small></b>${it.sub ? html`<span className="sub"><${Ic} n="water" s=${12} /> ${under[0]}${under[1] ? ' ' + under[1] : ''}</span>` : null}</div>`;
    })}</div></div>`;
  if (b.type === 'chart')
    return html`<div className="bk">${head}<${LiveChart19} source=${srcOf22(doc22(b).source, sym)} color=${b.color} style=${b.style} period=${b.period} at=${t} /></div>`;
  if (b.type === 'energy')
    return html`<div className="bk">${head}<${EnergyBlock22} source=${srcOf22(doc22(b).source, sym)} now=${srcNow22(doc22(b).source, sym)} title=${t} /></div>`;
  if (b.type === 'alerts') {
    const all = alertList(b.room);
    const list = (all || [])
      .filter(a => (b.scope === 'crit' ? a.sev === 'crit' : b.scope === 'warn' ? a.sev !== 'info' : true))
      .slice(0, b.max || 3);
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map(a => html`<button key=${a.key} type="button" className="li rli" onClick=${() => a.id && onOpen(a.id)}><i className=${cx('led', a.sev === 'crit' ? 'bad' : a.sev === 'warn' ? 'warn' : 'ha')}></i><span className="col" style=${{ minWidth: 0 }}><b className="ell">${a.name}</b><span className="sub">${[a.what, uWhen(a.since)].filter(Boolean).join(' · ')}</span></span><span></span>${a.id ? html`<${Ic} n="chevRight" s=${15} w=${2} c="#8A968F" />` : html`<span></span>`}</button>`) : html`<div className="li"><i className=${cx('led', all && 'ok')}></i><span className="sub">${all ? T('Nada para revisar', 'Nothing to check') : '—'}</span><span></span></div>`}</div></div>`;
  }
  if (b.type === 'on') {
    const can = o => !!(canOpen && canOpen(o[0]));
    const list = onNow20().filter(o => !b.room || o[4] === b.room);
    const inner = o =>
      html`<${Ic} n=${o[1]} s=${17} /><span className="ell">${T(...o[2])}</span><b className="sub">${o[3]}</b>${can(o) ? html`<${Ic} n="chevRight" s=${14} w=${2} c="#8A968F" />` : html`<span></span>`}`;
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map(o => html`<div key=${o[0]} className="li onrow22">${can(o) ? html`<button type="button" className="onr-b" onClick=${() => onOpen(o[0])} title=${T('Abrir su pantalla', 'Open its screen')}>${inner(o)}</button>` : html`<span className="onr-b">${inner(o)}</span>`}<button type="button" className="pwr19 sm on" onClick=${() => send(o[0], { fn: 'power', to: false }, T('Apagar', 'Turn off'), b.id)} title=${T('Apagar', 'Turn off')} aria-label=${T('Apagar', 'Turn off') + ' ' + T(...o[2])}><${Ic} n="power" s=${16} w=${2.2} />${markOf22(o[0])}</button></div>`) : html`<div className="li"><i className="led ok"></i><span className="sub">${T('Nada prendido', 'Nothing on')}</span><span></span></div>`}</div>${
      b.allOff !== false && list.length > 1
        ? html`<button type="button" className="btn w" onClick=${() =>
            use &&
            allOff22(
              list.map(o => o[0]),
              ALL22 + b.id,
              toast,
            )}><${Ic} n="power" s=${15} />${T('Apagar todo', 'Turn all off')}</button>`
        : null
    }</div>`;
  }
  if (b.type === 'shortcuts') {
    const acts = doc22(b).items.map(it => it.action);
    return html`<div className="bk">${head}<div className="scuts">${(b.items || []).map((it, i) => {
      const a = acts[i];
      const at = b.id + ':' + i;
      return html`<button key=${i} type="button" className="scut" onClick=${() => (a.do === 'open' ? onOpen(a.symbol) : a.do === 'automation' ? use && autoAsk19('run', a.entity, toast, at, tname(it.name)) : a.do ? send(actTo22(a, sym), actWish22(a), tname(it.name), at) : toast(T(...NO_ACT22[2])))}><${Ic} n=${it.icon || 'star'} s=${18} /><span>${tname(it.name)}</span>${a.do === 'automation' ? html`<${AutoMark} entity=${a.entity} from=${at} />` : markOf22(actTo22(a, sym), at)}</button>`;
    })}</div></div>`;
  }
  if (b.type === 'switches') {
    const srcs = doc22(b).items.map(it => srcEnt22(it.source, sym));
    return html`<div className="bk">${head}<div className="card">${(b.items || []).map((it, i) => {
      const L = liveOf(srcs[i]);
      const at = b.id + ':' + i;
      const says = L.on == null ? uOn(L, T('Prendido', 'On'), T('Apagado', 'Off')) : '';
      return html`<div key=${i} className="r2 sw19"><${Ic} n=${it.icon || 'power'} s=${17} c="#5F6E66" /><span>${tname(it.name)}</span><span className="sub" title=${assumedTip(L)}>${markOf22(srcs[i], at) || says}</span><${Tog} on=${!!L.on} onChange=${() => send(srcs[i], { fn: 'power', to: flipOf(L) }, tname(it.name) + ' · ' + onOff(flipOf(L)), at)} label=${tname(it.name)} /></div>`;
    })}</div></div>`;
  }
  if (b.type === 'readings') {
    const own = env.join ? dev20(b.dev || sym)[0] : '';
    const RD = own
      ? Object.values(homeModel().readTable(own)).map(x => [x.icon || 'gauge', x.n, readingNow(x), x.entity + (x.attribute ? ' · ' + x.attribute : '')])
      : W('Block19.diagnostics', []);
    return html`<div className="bk">${head}<details className="rd19" open=${!!b.openList}><summary><span>${T(...dev20(own || b.dev || 'purifier')[2])} · ${RD.length + (own ? 0 : W('Block19.moreReadings', 0))} ${T('lecturas', 'readings')}</span><${Ic} n="chevDown" s=${16} w=${2} /></summary>${RD.map(([ic, n, v, id]) => html`<div key=${id} className="rd-row"><${Ic} n=${ic} s=${16} c="#5F6E66" /><span className="col" style=${{ minWidth: 0 }}><span>${T(...n)}</span><code className="sub">${id}</code></span><b>${v}</b></div>`)}</details></div>`;
  }
  if (b.type === 'log')
    return html`<div className="bk">${head}${b.dev ? html`<span className="sub">${T(...dev20(b.dev)[2])}</span>` : null}${env.join ? html`<${ActivityLog} id=${dev20(b.dev || sym)[0]} at="paneles" />` : html`<div className="dex-log">${W('Block19.log', []).map(([tm, x], i) => html`<div key=${i} className="dex-row"><span className="dex-t">${tm}</span><span>${T(...x)}</span></div>`)}</div>`}</div>`;
  if (b.type === 'autos') return html`<${AutosBlock20} b=${b} use=${use} toast=${toast} />`;
  if (b.type === 'timers') return html`<${TimersBlock20} b=${b} sym=${sym} use=${use} toast=${toast} />`;
  if (b.type === 'controls') {
    const D = dev20(cs);
    const c = D[3];
    const mark = markOf22(cs, b.id);
    if ((b.mode || 'full') === 'full' && keysOf22(b, cs).length)
      return html`<div className="ctlx22">${Block19({ b: { ...b, keys: [] }, sym, use, send, toast, onOpen, canOpen })}${keysRow22(b, cs, send)}</div>`;
    if (b.mode === 'one')
      return html`<div className="bk">${head}<button type="button" className="onekey" onClick=${() => onOpen(cs)}><span className="ok-ic"><${Ic} n=${b.icon || D[1]} s=${24} /></span><span className="col" style=${{ minWidth: 0, alignItems: 'flex-start' }}><b className="ell">${T(...D[2])}</b><span className="sub">${T('Abre su control', 'Opens its remote')}</span></span><${Ic} n="chevRight" s=${18} w=${2} /></button></div>`;
    if (b.mode === 'keys')
      return html`<div className="bk">${head}<span className="sub">${T(...D[2])}</span>${keysRow22(b, cs, send)}</div>`;
    const power = html`<button type="button" className=${cx('pwr19', st.on && 'on')} onClick=${flip} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button>`;
    if (c === 'tv')
      return html`<div className="bk ctl19">${head}${mark}<div className="row" style=${{ gap: 8 }}>${power}<${Seg} value=${st.source} options=${(st.sources || []).slice(0, 4).map(n => [n, n, srcIcon(n)])} onChange=${v => act({ fn: 'source', to: v }, v)} label=${T('Entrada', 'Input')} /></div><div className="row stepper19"><button type="button" onClick=${() => act({ fn: 'volume', by: -1 }, T('Volumen', 'Volume') + ' −')} aria-label="−"><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${uNum(st.vol, 0)}</b><button type="button" onClick=${() => act({ fn: 'volume', by: 1 }, T('Volumen', 'Volume') + ' +')} aria-label="+"><${Ic} n="plus" s=${18} w=${2.2} /></button></div></div>`;
    if (c === 'robot')
      return html`<div className="bk ctl19">${head}<div className="keys20">${DEVKEYS20.robot.map(([k, ic, n]) => html`<button key=${k} type="button" className="key20" onClick=${() => send(cs, { key: k }, T(...n), b.id + ':' + k)}><${Ic} n=${ic} s=${19} /><span>${T(...n)}</span>${markOf22(cs, b.id + ':' + k)}</button>`)}</div></div>`;
    if (c === 'purifier')
      return html`<div className="bk ctl19">${mark}<div className="row" style=${{ gap: 8 }}>${power}<${Seg} value=${purMode22(st)} options=${[
        ['auto', T('Auto', 'Auto'), 'auto'],
        ['night', T('Noche', 'Night'), 'moon'],
        ['fav', T('Favorito', 'Favourite'), 'star'],
        ['manual', T('Manual', 'Manual'), 'tune'],
      ]} onChange=${v => act({ fn: 'fanMode', to: { night: 'sleep', fav: 'favorite' }[v] || v }, T(...PUR_NAME22[v]))} label=${T('Modo', 'Mode')} /></div>${purMode22(st) === 'manual' && html`<div className="lvl19">${[1, 2, 3].map(n => html`<button key=${n} type="button" className=${cx('lv', lvl22(st.speed, 3) >= n && 'on')} style=${{ height: 10 + n * 8 }} onClick=${() => act(fanWish22(cs, { fn: 'speed', to: n, of: 3 }), T('Nivel', 'Level') + ' ' + n)} title=${T('Nivel', 'Level') + ' ' + n} aria-label=${T('Nivel', 'Level') + ' ' + n}></button>`)}<span className="sub">${T('Nivel', 'Level')} ${st.speed == null ? '—' : lvl22(st.speed, 3)}</span></div>`}</div>`;
    if (c === 'fan')
      return html`<div className="bk ctl19">${mark}<div className="row" style=${{ gap: 8 }}>${power}<div className="lvl19 grow">${[1, 2, 3, 4, 5, 6].map(n => html`<button key=${n} type="button" className=${cx('lv', st.on && lvl22(st.speed, 6) >= n && 'on')} style=${{ height: 8 + n * 5 }} onClick=${() => act(fanWish22(cs, { fn: 'speed', to: n, of: 6 }), T('Velocidad', 'Speed') + ' ' + n)} title=${T('Velocidad', 'Speed') + ' ' + n} aria-label=${T('Velocidad', 'Speed') + ' ' + n}></button>`)}</div><button type="button" className=${cx('pwr19 lt', st.light && 'on')} onClick=${() => act({ fn: 'lightOn', to: st.light == null ? undefined : !st.light }, T('Luz', 'Light'))} title=${T('Luz', 'Light')} aria-label=${T('Luz', 'Light')}><${Ic} n="bulb" s=${19} /></button></div></div>`;
    if (c === 'light')
      return html`<div className="bk ctl19">${mark}<div className="row" style=${{ gap: 8 }}>${power}<${URange} cls="bigrange" value=${st.bri} min=${1} max=${100} label=${T('Brillo', 'Brightness')} onSet=${v => act({ fn: 'bright', to: v })} /></div><${URange} cls="bigrange ct" value=${st.ct} min=${2700} max=${6500} step=${100} label=${T('Tono', 'Warmth')} onSet=${v => act({ fn: 'ct', to: v })} /></div>`;
    if (c === 'ac') {
      const MODES = [
        ['cool', T('Frío', 'Cool'), 'snow'],
        ['heat', T('Calor', 'Heat'), 'fire'],
        ['dry', T('Seco', 'Dry'), 'water'],
        ['fan', T('Ventilar', 'Fan'), 'fan'],
      ];
      return html`<div className="bk ctl19">${mark}<div className="row" style=${{ gap: 8 }}>${power}<${Seg} value=${st.mode} options=${MODES} onChange=${v => act({ fn: 'acMode', to: v }, MODES.find(m => m[0] === v)[1])} label=${T('Modo', 'Mode')} /></div><div className="row stepper19"><button type="button" onClick=${() => act({ fn: 'temp', by: -1 }, T('Temperatura', 'Temperature') + ' −')} aria-label="−"><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${uWith(st.set, '°')}</b><button type="button" onClick=${() => act({ fn: 'temp', by: 1 }, T('Temperatura', 'Temperature') + ' +')} aria-label="+"><${Ic} n="plus" s=${18} w=${2.2} /></button></div></div>`;
    }
    if (c === 'cover')
      return html`<div className="bk ctl19">${mark}<div className="trio19">${[
        ['chevUp', T('Abrir', 'Open'), 'open'],
        ['stopSq', T('Parar', 'Stop'), 'stop'],
        ['chevDown', T('Cerrar', 'Close'), 'close'],
      ].map(
        ([ic, n, v]) =>
          html`<button key=${v} type="button" onClick=${() => act({ fn: 'coverPad', to: v }, n)} title=${n} aria-label=${n}><${Ic} n=${ic} s=${20} w=${2.2} /></button>`,
      )}</div><${URange} cls="bigrange" value=${st.pos} min=${0} max=${100} step=${5} label=${T('Posición', 'Position')} onSet=${v => act({ fn: 'position', to: v })} /><div className="chipwrap">${[0, 25, 50, 75, 100].map(v => html`<button key=${v} type="button" className=${cx('chip', st.pos === v && 'on')} onClick=${() => act({ fn: 'position', to: v }, v + ' %')}>${v} %</button>`)}</div></div>`;
  }
  return html`<div className="bk">${head}</div>`;
}

const PANS23 = {};

const homeWithPanels22 = () =>
  panelIO22().homeWithPanels(
    homeModel().home(),
    Object.entries(PANS23.panels || {}).map(([k, blocks]) => [panelRef22(k), blocks]),
    LANG,
  );

function panelsToHome22() {
  if (!env.join || PANS23.put === PANS23.panels) return;
  PANS23.put = PANS23.panels;
  const next = homeWithPanels22();
  if (next !== homeModel().home()) homeModel().replaceHome(next, true);
}

const ownPanel22 = sid => {
  panelsToHome22();
  homeModel().giveOwnPanel(sid);
  fichaTake('panel');
};

const typePanel22 = (sid, kind) => {
  const m = homeModel();
  const own = m.symbol(sid).panel;
  m.useOn(sid, 'type:' + kind);
  const { panels } = m.home();
  const had = homeSession().saved().document.panels.own;
  if (!had.some(p => p.id === own) && !m.symbols().some(s => s.panel === own))
    homePut({ panels: { ...panels, own: panels.own.filter(p => p.id !== own) } });
  fichaTake('panel');
};

const cut22 = (text, n) => [...text].slice(0, n).join('');

const minutes22 = v => Math.max(1, Math.min(1440, Math.round(v)));

function Paneles() {
  const [pk, setPk] = useState(() => PANS23.pk || 'now');
  const [panels, setPanels0] = useState(
    () => PANS23.panels || Object.fromEntries(PANEL_KINDS.map(([k]) => [k, homePanel22(k)])),
  );
  const [sel, setSel] = useState('');
  const [mode, setMode] = useState(() => PANS23.mode || 'edit');
  const [adding, setAdding] = useState(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [ask, setAsk] = useState(null);
  const [toastMsg, setToast] = useState('');
  useOrders19('paneles', o => setToast(o.from.startsWith(ALL22) ? allSays22(o.from) : orderSaid(o)));
  const send = (id, wish, what, from) => uSend(id, wish, setToast, what, from);
  useAutos19('paneles', a => setToast(autoSaid(a)));
  const [psel, setPsel] = useState(() => PANS23.psel || {});
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const blocks = panels[pk];
  useEnts22(
    blocks
      .filter(b => b.type === 'switches')
      .flatMap(b => (b.items || []).map(it => String(it.src || '')))
      .filter(e => e.includes('.')),
  );
  const setPanels = f => (markDirty19(), setPanels0(f));
  const setBlocks = fn => setPanels(o => ({ ...o, [pk]: fn(o[pk]) }));
  const upd = (id, p) =>
    setBlocks(list => list.map(b => (b.id === id ? { ...b, ...(typeof p === 'function' ? p(b) : p) } : b)));
  const move = (id, d) =>
    setBlocks(list => {
      const i = list.findIndex(b => b.id === id),
        j = i + d;
      if (j < 0 || j >= list.length) return list;
      const n = [...list];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const addAt = (type, at) => {
    const b = nb(panelIO22().newBlock(homeModel().newBlockId(type), type), pk, () =>
      type === 'tiles'
        ? { items: [{ name: ['Valor nuevo', 'New value'], src: W('Paneles.newBlock.value', ''), sub: '' }] }
        : type === 'chart'
          ? { src: W('Paneles.newBlock.chart', '') }
          : type === 'hero'
            ? { win: 'curtains', time: 'day' }
            : type === 'controls'
              ? {
                  ctl: DEVKEYS20[(homeModel().symbol(psym) || {}).type] ? '' : keyed22(),
                  mode: pk === 'now' ? 'keys' : 'full',
                }
              : type === 'energy'
                ? { src: W('Paneles.newBlock.energy', '') }
                : type === 'timers'
                  ? { quick: quick22() }
                  : type === 'shortcuts'
                    ? { items: [{ name: ['Noche', 'Night'], icon: 'moon', act: newAct22(pk) }] }
                    : type === 'switches'
                      ? {
                          items: [
                            { name: ['Interruptor', 'Switch'], src: W('Paneles.newBlock.switch', ''), icon: 'power' },
                          ],
                        }
                      : {},
    );
    setBlocks(list => {
      const n = [...list];
      n.splice(at == null ? n.length : at, 0, b);
      return n;
    });
    setSel(b.id);
    setAdding(null);
  };
  const cur = blocks.find(b => b.id === sel);
  const PK = PANEL_KINDS.find(p => p[0] === pk);
  const [from, setFrom] = useState('');
  const [uses, setUses] = useState(
    () =>
      PANS23.uses ||
      Object.fromEntries(
        PANEL_KINDS.filter(([k]) => k !== 'now').map(([k]) => [
          k,
          homeModel()
            .symbolsWithPanel('type:' + k)
            .map(s => s.id),
        ]),
      ),
  );
  const psym = pk === 'now' ? '' : (uses[pk] || []).includes(psel[pk]) ? psel[pk] : (uses[pk] || [])[0] || '';
  const canOpen = sid => {
    const s = homeModel().symbol(sid);
    return !!(s && panels[s.type] && (uses[s.type] || []).includes(sid));
  };
  const openSym = sid => {
    if (!canOpen(sid)) {
      setToast([symName(sid), T('todavía no se abre desde acá', 'does not open from here yet')].filter(Boolean).join(' · '));
      return;
    }
    const k = homeModel().symbol(sid).type;
    setFrom(pk);
    setPk(k);
    setPsel(o => ({ ...o, [k]: sid }));
    setSel('');
  };
  const gen = HOME_GEN;
  useEffect(() => {
    if (gen !== HOME_GEN) return;
    Object.assign(PANS23, { pk, panels, mode, uses, psel });
    panelsToHome22();
  });
  const catalog = at =>
    html`<div className="cat19">${CATALOG19.map(([t, ic, n]) => html`<button key=${t} type="button" className="gtile" onClick=${() => addAt(t, at)}><${Ic} n=${ic} s=${19} /><span>${T(...n)}</span></button>`)}</div>`;
  const editItems = (b, withSub) => html`<div className="col" style=${{ gap: 8 }}>
    ${(b.items || []).map(
      (it, i) => html`<div key=${i} className="itemed">
      <div className="row" style=${{ gap: 6 }}><span className="itn">${i + 1}</span><input className="tx" value=${tname(it.name)} onInput=${e => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, name: cut22(e.target.value, 40) } : x)) }))} aria-label=${T('Nombre', 'Name')} /><button type="button" className="ib sm" disabled=${i === 0} onClick=${() =>
        upd(b.id, o => {
          const n = [...o.items];
          [n[i - 1], n[i]] = [n[i], n[i - 1]];
          return { items: n };
        })} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button><button type="button" className="ib sm danger" onClick=${() => upd(b.id, o => ({ items: o.items.filter((x, j) => j !== i) }))} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      ${it.src !== undefined && html`<${EntPick19} value=${it.src} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, src: v } : x)) }))} />`}
      ${b.type === 'shortcuts' && html`<div className="row" style=${{ gap: 6 }}><${IconPick} value=${it.icon || 'star'} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, icon: v } : x)) }))} /><div style=${{ flex: 1, minWidth: 0 }}><${ActPick20} value=${it.act || W('Paneles.shortcutAct', '')} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, act: v } : x)) }))} /></div></div>`}
      ${withSub && html`<div className="r2 tight"><span className="sub">${T('Humedad abajo', 'Humidity below')}</span><${Tog} on=${!!it.sub} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, sub: v ? W('Paneles.newBlock.sub', '') || x.sub0 || '' : '', sub0: x.sub || x.sub0 } : x)) }))} label=${T('Humedad abajo', 'Humidity below')} /></div>`}
    </div>`,
    )}
    <button type="button" className="btn w" onClick=${() => upd(b.id, o => ({ items: [...(o.items || []), b.type === 'shortcuts' ? { name: ['Acceso nuevo', 'New shortcut'], icon: 'star', act: newAct22(pk) } : { name: ['Valor nuevo', 'New value'], src: W('Paneles.newBlock.value', ''), ...(withSub ? { sub: '' } : { icon: '' }) }] }))}><${Ic} n="plus" s=${16} w=${2.2} />${b.type === 'shortcuts' ? T('Agregar acceso', 'Add shortcut') : T('Agregar un valor de cualquier sensor', 'Add a value from any sensor')}</button>
  </div>`;
  return html`<div className=${cx('u2 pan19', 'st-' + GS.style)}>
    <div className="stage pstage" onClick=${e => {
      if (e.target === e.currentTarget) setSel('');
    }}>
      <div className="modebar"><${Seg} value=${mode} options=${[
        ['edit', T('Editar', 'Edit'), 'pencil'],
        ['use', T('Usar', 'Use'), 'tap'],
      ]} onChange=${v => {
        setMode(v);
        setSel('');
        setFrom('');
      }} label=${T('Modo', 'Mode')} /></div>
      <div className=${cx('pframe', mode === 'edit' && 'editing')}>
        <div className="pf-head">${
          from && mode === 'use'
            ? html`<button type="button" className="ib" data-hm-back="" onClick=${() => {
                setPk(from);
                setFrom('');
              }} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>`
            : html`<span className="sym-icon-btn sm"><${Ic} n=${PK[1]} s=${20} /></span>`
        }<div className="col" style=${{ minWidth: 0 }}><b className="ell">${pk === 'now' ? T('Ahora', 'Now') : psym ? symName(psym) : T(...PK[2])}</b><span className="sub">${pk === 'now' ? T('Casa entera', 'Whole home') : T(...PK[2]) + ' · ' + (uses[pk] || []).length + ' ' + T('símbolos', 'symbols')}</span></div></div>
        <div className="pf-body">
          ${blocks
            .filter(b => mode === 'edit' || b.show)
            .map(
              (
                b,
                i,
              ) => html`<div key=${b.id} className=${cx('bwrap', sel === b.id && 'bsel', !b.show && 'hid', b.size === 'half' && 'half')} onClick=${
                mode === 'edit'
                  ? e => {
                      e.stopPropagation();
                      setSel(b.id);
                      setAdding(null);
                    }
                  : null
              }>
            ${mode === 'edit' && html`<span className="bw-tag"><${Ic} n=${(CATALOG19.find(c => c[0] === b.type) || [0, 'grid4'])[1]} s=${12} />${tname(b.title)}</span>`}
            <div className=${cx(mode === 'edit' && 'inert')}><${Block19} b=${b} sym=${psym} use=${mode === 'use'} send=${mode === 'use' ? send : idle22} toast=${mode === 'use' ? setToast : idle22} onOpen=${mode === 'use' ? openSym : idle22} canOpen=${canOpen} /></div>
            ${
              mode === 'edit' &&
              html`<button type="button" className="bw-add" onClick=${e => {
                e.stopPropagation();
                setSel('');
                setAdding(i + 1);
              }} title=${T('Agregar un bloque acá', 'Add a block here')} aria-label=${T('Agregar un bloque acá', 'Add a block here')}><${Ic} n="plus" s=${14} w=${2.4} /></button>`
            }
          </div>`,
            )}
        </div>
      </div>
      <span className="stage-hint">${mode === 'edit' ? T('Tocá un bloque para cambiarlo · el + agrega uno en ese lugar', 'Tap a block to change it · the + adds one there') : T('Así se ve en el uso diario: probá los controles', 'This is how it looks every day: try the controls')}</span>
    </div>
    ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    <aside className="panel">
      ${
        cur
          ? html`<div className="sheet-head cp-head"><button type="button" className="ib" data-hm-back="" onClick=${() => setSel('')} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }} className="ell">${tname(cur.title)}</b><span className="sub">${T(...(CATALOG19.find(c => c[0] === cur.type) || [0, 0, ['Bloque', 'Block']])[2])}</span></div><button type="button" className="ib danger" onClick=${() => setAsk(cur.id)} title=${T('Quitar bloque', 'Remove block')} aria-label=${T('Quitar bloque', 'Remove block')}><${Ic} n="trash" s=${17} /></button></div>
      <div className="panel-body" data-view=${'block:' + cur.id}>
        ${
          ask === cur.id &&
          html`<${ConfirmBar} text=${T(`¿Quitar «${tname(cur.title)}» del panel?`, `Remove «${tname(cur.title)}» from the panel?`)} yes=${T('Quitar', 'Remove')} onYes=${() => {
            setBlocks(list => list.filter(b => b.id !== cur.id));
            setSel('');
            setAsk(null);
          }} onNo=${() => setAsk(null)} />`
        }
        <${Row} icon="text" label=${T('Título', 'Title')} wide><input className="tx" value=${tname(cur.title)} onInput=${e => upd(cur.id, { title: cut22(e.target.value, 60) })} /><//>
        <${Row} icon="widthIc" label=${T('Ancho', 'Width')} wide><${Seg} value=${cur.size} options=${[
          ['full', T('Completo', 'Full')],
          ['half', T('Mitad', 'Half')],
        ]} onChange=${v => upd(cur.id, { size: v })} label=${T('Ancho', 'Width')} /><//>
        ${
          cur.type === 'hero' &&
          html`<div className="sec"><span>${T('Escena', 'Scene')}</span></div>
          <${Tiles} options=${[
            ['window', T('Ventana', 'Window'), 'windowIc'],
            ['fan', T('Ventilador', 'Fan'), 'fan'],
            ['light', T('Luz', 'Light'), 'bulb'],
            ['ac', T('Aire', 'AC'), 'ac'],
            ['purifier', T('Purificador', 'Purifier'), 'wind'],
            ['plant', T('Planta', 'Plant'), 'leaf'],
          ]} value=${cur.scene} onChange=${v => upd(cur.id, { scene: v })} label=${T('Escena', 'Scene')} />
          ${
            cur.scene === 'window' &&
            html`<${WinRows24} v=${winOf24(cur)} onChange=${p => {
              const w0 = winOf24(cur);
              upd(cur.id, { win: w0.win, winSide: w0.side, ...p, side: undefined });
            }} />`
          }
          <${Row} icon="sensor" label=${T('Dato', 'Reading')} wide><${Drop23} wide value=${cur.read || ''} groups=${readGroups23()} onChange=${v => upd(cur.id, { read: v })} label=${T('Dato', 'Reading')} /><//>`
        }
        ${cur.type === 'tiles' && html`<div className="sec"><span>${T('Valores', 'Values')} · ${(cur.items || []).length}</span></div>${editItems(cur, true)}`}
        ${cur.type === 'shortcuts' && html`<div className="sec"><span>${T('Accesos', 'Shortcuts')}</span></div>${editItems(cur)}`}
        ${cur.type === 'switches' && html`<div className="sec"><span>${T('Interruptores', 'Switches')}</span></div>${editItems(cur)}`}
        ${
          (cur.type === 'chart' || cur.type === 'energy') &&
          html`<div className="sec"><span>${T('Qué muestra', 'What it shows')}</span></div><${EntPick19} value=${cur.src} onChange=${v => upd(cur.id, { src: v })} />
          ${
            cur.type === 'chart' &&
            html`<${Row} icon="clock" label=${T('Período', 'Period')} wide><${Seg} value=${cur.period} options=${[
              ['24h', '24 h'],
              ['7d', T('7 días', '7 days')],
              ['30d', T('30 días', '30 days')],
            ]} onChange=${v => upd(cur.id, { period: v })} label=${T('Período', 'Period')} /><//><${Row} icon="chart" label=${T('Forma', 'Shape')} wide><${Seg} value=${cur.style || 'line'} options=${[
              ['line', T('Línea', 'Line'), 'sparkLine'],
              ['bars', T('Barras', 'Bars'), 'chart'],
            ]} onChange=${v => upd(cur.id, { style: v })} label=${T('Forma', 'Shape')} /><//><${Row} icon="palette" label=${T('Color', 'Colour')}><${ColorBtn} value=${cur.color} onChange=${v => upd(cur.id, { color: v })} label=${T('Color', 'Colour')} align="right" /><//>`
          }`
        }
        ${
          cur.type === 'controls' &&
          html`<div className="sec"><span>${T('Qué control', 'Which remote')}</span></div><${Drop22} wide value=${cur.ctl} groups=${ctlGroups22(psym)} onChange=${v => v !== cur.ctl && upd(cur.id, { ctl: v, keys: null, names: {}, icons: {} })} label=${T('Qué control', 'Which remote')} />
          <${Row} icon="eye" label=${T('Cómo se ve', 'How it looks')} wide><${Seg} value=${cur.mode || 'full'} options=${[
            ['full', T('Completo', 'Full')],
            ['keys', T('Botones', 'Buttons')],
            ['one', T('Un acceso', 'A shortcut')],
          ]} onChange=${v => upd(cur.id, { mode: v })} label=${T('Cómo se ve', 'How it looks')} /><//>
          ${(cur.mode || 'full') === 'one' ? html`<${Row} icon="shape" label=${T('Símbolo', 'Symbol')}><${IconPick} value=${cur.icon || dev20(ctlSym20(cur, psym))[1]} onChange=${v => upd(cur.id, { icon: v })} /><//>` : html`<${KeysEd22} b=${cur} sid=${ctlSym20(cur, psym)} upd=${p => upd(cur.id, p)} />`}
          ${KIND_LIST.includes(dev20(ctlSym20(cur, psym))[3]) && html`<button type="button" className="btn w" data-nav="1" onClick=${() => openCtl22(ctlSym20(cur, psym))}><${Ic} n="design" s=${15} />${T('Editar el control', 'Edit the remote')}</button>`}`
        }
        ${
          cur.type === 'alerts' &&
          html`<${Row} icon="bell" label=${T('Cuáles', 'Which')} wide><${Seg} value=${cur.scope || 'all'} options=${[
            ['all', T('Todas', 'All')],
            ['warn', T('Avisos', 'Warnings')],
            ['crit', T('Críticas', 'Critical')],
          ]} onChange=${v => upd(cur.id, { scope: v })} label=${T('Cuáles', 'Which')} /><//><${Row} icon="marker" label=${T('Espacio', 'Space')} wide><${Drop23} wide search value=${cur.room || ''} groups=${roomGroups23()} onChange=${v => upd(cur.id, { room: v })} label=${T('Espacio', 'Space')} /><//><${Row} icon="listSel" label=${T('Hasta', 'Up to')}><${Step19} value=${cur.max || 3} onChange=${v => upd(cur.id, { max: Math.max(1, Math.min(10, Math.round(v))) })} unit="" steps=${null} /><//>`
        }
        ${cur.type === 'on' && html`<${Row} icon="marker" label=${T('Espacio', 'Space')} wide><${Drop23} wide search value=${cur.room || ''} groups=${roomGroups23()} onChange=${v => upd(cur.id, { room: v })} label=${T('Espacio', 'Space')} /><//><${Row} icon="power" label=${T('Botón «Apagar todo»', '«Turn all off» button')}><span></span><${Tog} on=${cur.allOff !== false} onChange=${v => upd(cur.id, { allOff: v })} label=${T('Botón «Apagar todo»', '«Turn all off» button')} /><//>`}
        ${cur.type === 'autos' && html`<${AutosEd22} b=${cur} upd=${p => upd(cur.id, p)} />`}
        ${cur.type === 'timers' && html`<${TimersEd22} b=${cur} upd=${p => upd(cur.id, p)} />`}
      </div>
      <div className="wzfoot"><span></span><button type="button" className="btn pri" data-nav="1" onClick=${() => setSel('')}><${Ic} n="check" s=${15} w=${2.4} />${T('Listo', 'Done')}</button></div>`
          : html`
      <div className="sheet-head cp-head"><button type="button" className="ib" onClick=${() => navBack(() => go('uso'))} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Paneles', 'Panels')}</b><span className="sub">${T('Ahora y la pantalla de cada aparato', 'Now and each device’s screen')}</span></div><button type="button" className="ib tour-btn" onClick=${() => tour20('paneles')} title=${T('Guía', 'Guide')} aria-label=${T('Guía', 'Guide')}><${Ic} n="help" s=${18} /></button></div>
      <div className="panel-body" data-view=${'list:' + pk}>
        <div className="ppick">
          <button type="button" className=${cx('ep-cur', pickOpen && 'on')} onClick=${() => setPickOpen(!pickOpen)} aria-expanded=${pickOpen}><span className="ep-ic"><${Ic} n=${PK[1]} s=${18} /></span><span className="col ep-tx"><b>${T(...PK[2])}</b><span className="sub ell">${pk === 'now' ? homeModel().home().name : (uses[pk] || []).map(symName).join(' · ')}</span></span><${Ic} n=${pickOpen ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
          ${
            pickOpen &&
            html`<div className="ppgrid">${PANEL_KINDS.map(
              ([k, ic, n]) =>
                html`<button key=${k} type="button" className=${cx('pptile', k === pk && 'on')} onClick=${() => {
                  setPk(k);
                  setFrom('');
                  setSel('');
                  setPickOpen(false);
                }}><span className="pp-ic"><${Ic} n=${ic} s=${20} /></span><b>${T(...n)}</b><span className="sub">${panels[k].length} ${T('bloques', 'blocks')}</span></button>`,
            )}</div>`
          }
        </div>
        <div className="sec"><span>${T('Bloques', 'Blocks')} · ${blocks.length}</span></div>
        <div className="card">${blocks.map(
          (b, i) => html`<div key=${b.id} className=${cx('li blk', !b.show && 'dim')}>
          <${Ic} n=${(CATALOG19.find(c => c[0] === b.type) || [0, 'grid4'])[1]} s=${16} />
          <button type="button" className="blk-b" onClick=${() => setSel(b.id)}><span className="ell">${tname(b.title)}</span><span className="sub ell">${T(...(CATALOG19.find(c => c[0] === b.type) || [0, 0, ['', '']])[2])}${b.items ? ' · ' + b.items.length : ''}</span></button>
          <span className="row" style=${{ gap: 0 }}><button type="button" className="ib sm" disabled=${i === 0} onClick=${() => move(b.id, -1)} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button><button type="button" className="ib sm" disabled=${i === blocks.length - 1} onClick=${() => move(b.id, 1)} title=${T('Bajar', 'Down')} aria-label=${T('Bajar', 'Down')}><${Ic} n="chevDown" s=${15} w=${2} /></button><button type="button" className="ib sm" onClick=${() => upd(b.id, { show: !b.show })} title=${b.show ? T('Ocultar', 'Hide') : T('Mostrar', 'Show')} aria-label=${b.show ? T('Ocultar', 'Hide') : T('Mostrar', 'Show')}><${Ic} n=${b.show ? 'eye' : 'eyeOff'} s=${15} /></button></span>
        </div>`,
        )}</div>
        <div className="sec"><span>${T('Agregar un bloque', 'Add a block')}</span></div>
        ${catalog(adding)}
        ${
          pk !== 'now' &&
          html`<div className="sec"><span>${T('Símbolos con este panel', 'Symbols with this panel')} · ${(uses[pk] || []).length}</span></div>
        <div className="card">${(uses[pk] || []).map(
          (u, i) =>
            html`<div key=${u} className="li use22"><span className="tile"><${Ic} n=${PK[1]} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${symName(u)}</b></span><button type="button" className="ib sm" onClick=${() => {
              if (env.join) ownPanel22(u);
              setUses(o => ({ ...o, [pk]: o[pk].filter((x, j) => j !== i) }));
              setToast(
                '«' +
                  symName(u) +
                  '» ' +
                  T('queda con su propio panel, copiado de este.', 'keeps its own panel, copied from this one.'),
              );
            }} title=${T('Que tenga su propio panel', 'Give it its own panel')} aria-label=${T('Que tenga su propio panel', 'Give it its own panel')}><${Ic} n="close" s=${15} w=${2} /></button></div>`,
        )}${!(uses[pk] || []).length && html`<div className="li"><i className="led off"></i><span className="sub">${T('Ningún símbolo lo usa', 'No symbol uses it')}</span><span></span></div>`}</div>
        ${(() => {
          const free = homeModel()
            .home()
            .symbols.filter(s => s.type === pk && !(uses[pk] || []).includes(s.id))
            .map(s => s.id);
          return free.length
            ? html`<${Drop22} wide value="" icon="plus" placeholder=${T('Usar en otro símbolo', 'Use on another symbol')} groups=${[[T('Símbolos del mismo tipo', 'Symbols of the same kind'), free.map(x => [x, PK[1], symName(x), T('Tiene su propio panel', 'Has its own panel')])]]} onChange=${v => {
                if (env.join) typePanel22(v, pk);
                setUses(o => ({ ...o, [pk]: [...(o[pk] || []), v] }));
                setToast('«' + symName(v) + '» ' + T('ahora usa este panel', 'now uses this panel'));
              }} label=${T('Usar en otro símbolo', 'Use on another symbol')} />`
            : null;
        })()}
        <button type="button" className="btn w" data-nav="1" onClick=${() => setAsk('reset')}><${Ic} n="reset" s=${15} />${T('Volver a como venía', 'Back to how it came')}</button>`
        }
        ${pk === 'now' && html`<button type="button" className="btn w" data-nav="1" onClick=${() => setAsk('reset')}><${Ic} n="reset" s=${15} />${T('Volver a como venía', 'Back to how it came')}</button>`}
        ${
          ask === 'reset' &&
          html`<${ConfirmBar} text=${T('¿Volver a como venía? Se pierden los bloques que cambiaste.', 'Back to how it came? The blocks you changed are lost.')} yes=${T('Volver', 'Go back')} icon="reset" tone="warn" onYes=${() => {
            setPanels(o => ({ ...o, [pk]: template19(pk) }));
            setAsk(null);
          }} onNo=${() => setAsk(null)} />`
        }
      </div>`
      }
      ${adding !== null && !cur && html`<div className="addsheet"><div className="row" style=${{ justifyContent: 'space-between' }}><b>${T('Agregar en el lugar', 'Add at place')} ${adding + 1}</b><button type="button" className="ib sm" data-hm-back="" onClick=${() => setAdding(null)} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${15} w=${2} /></button></div>${catalog(adding)}</div>`}
    </aside>
  </div>`;
}

const learned22 = sid => {
  const c = ((homeModel().symbol(sid) || {}).controls || []).find(x => /^(ir|rf):/.test(x));
  return c ? c.slice(0, 2).toUpperCase() : '';
};

function ctlGroups22(sym) {
  const opt = ([k, ic, n], v = k) => [
    v,
    ic,
    T(...n),
    learned22(k) ? T('Aprendido', 'Learned') + ' · ' + learned22(k) : 'Home Assistant',
  ];
  const own = sym && DEVKEYS20[(homeModel().symbol(sym) || {}).type] ? [opt(dev20(sym), '')] : [];
  const rest = devs20().filter(d => d[0] !== sym);
  return [
    ...(own.length ? [[T('Este aparato', 'This device'), own]] : []),
    [T('Controles aprendidos', 'Learned remotes'), rest.filter(d => learned22(d[0])).map(d => opt(d))],
    [T('De Home Assistant', 'From Home Assistant'), rest.filter(d => !learned22(d[0])).map(d => opt(d))],
  ];
}

const keysAll22 = (b, sid) => {
  const type = devType20(sid);
  const can = homeModel().symbolKeys(sid);
  const all = (DEVKEYS20[type] || []).filter(k => can.includes(k[0]));
  return (b.mode || 'full') === 'full' ? all.filter(k => !homeModel().fullKeys(type).includes(k[0])) : all;
};

const keysOf22 = (b, sid) => {
  const all = keysAll22(b, sid);
  const ids = b.keys || ((b.mode || 'full') === 'keys' ? all.slice(0, 3).map(x => x[0]) : []);
  return ids.map(id => all.find(x => x[0] === id)).filter(Boolean);
};

const keyNm22 = (b, k) => (b.names || {})[k[0]] || T(...k[2]);

function keysRow22(b, sid, send) {
  const ks = keysOf22(b, sid);
  if (!ks.length) return null;
  return html`<div className=${cx('keys20', ks.length > 4 && 'many')}>${ks.map(k => {
    const nm = keyNm22(b, k);
    const at = b.id + ':' + k[0];
    return html`<button key=${k[0]} type="button" className="key20" title=${nm} onClick=${() => send(sid, { key: k[0] }, nm, at)}><${Ic} n=${(b.icons || {})[k[0]] || k[1]} s=${19} /><span className="ell">${nm}</span>${markOf22(sid, at)}</button>`;
  })}</div>`;
}

function KeysEd22({ b, sid, upd }) {
  const all = keysAll22(b, sid);
  if (!all.length) return null;
  const on = keysOf22(b, sid).map(k => k[0]);
  const setOn = ids => upd({ keys: panelIO22().keepHidden(b.keys || [], id => all.some(k => k[0] === id), ids) });
  const mv = (i, d) => {
    const n = [...on];
    const j = i + d;
    if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]];
    setOn(n);
  };
  const full = (b.mode || 'full') === 'full';
  const rows = [...on.map(id => all.find(k => k[0] === id)), ...all.filter(k => !on.includes(k[0]))];
  return html`<div className="sec"><span>${full ? T('Botones extra', 'Extra buttons') : T('Botones', 'Buttons')} · ${on.length}/${all.length}</span></div>
    <div className="card ked22">${rows.map(k => {
      const i = on.indexOf(k[0]);
      const sel = i >= 0;
      return html`<div key=${k[0]} className=${cx('li ked-r', !sel && 'dim')}>
      ${sel ? html`<${IconPick} value=${(b.icons || {})[k[0]] || k[1]} onChange=${v => upd(o => ({ icons: { ...(o.icons || {}), [k[0]]: v } }))} />` : html`<span className="tile"><${Ic} n=${(b.icons || {})[k[0]] || k[1]} s=${16} /></span>`}
      ${sel ? html`<input className="tx" value=${keyNm22(b, k)} onInput=${e => upd(o => ({ names: { ...(o.names || {}), [k[0]]: cut22(e.target.value, 40) } }))} aria-label=${T('Nombre del botón', 'Button name')} />` : html`<span className="ell sub">${keyNm22(b, k)}</span>`}
      <span className="row" style=${{ gap: 0 }}>${sel ? html`<button type="button" className="ib sm" disabled=${i === 0} onClick=${() => mv(i, -1)} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button>` : html`<span className="ib-sp"></span>`}<${Tog} on=${sel} onChange=${v => setOn(v ? [...on, k[0]] : on.filter(x => x !== k[0]))} label=${keyNm22(b, k)} /></span>
    </div>`;
    })}</div>`;
}

function openCtl22(sid) {
  if (!KIND_LIST.includes(devType20(sid))) return;
  if (STORE.sel !== sid) storeSymbol(sid);
  storeSet({ dsel: '', dtab: 'ctl' });
  go('disenador');
}

const openAutos22 = () => {
  go('ajustes');
  window.dispatchEvent(new CustomEvent('hm-ajustes', { detail: 'autos' }));
};

const QUICK22 = [
  { dev: 'ac', key: 'off', min: 30 },
  { dev: 'ac', key: 'off', min: 60 },
  { dev: 'tv', key: 'off', min: 45 },
];
const quick22 = () =>
  QUICK22.map(q => ({
    ...q,
    dev: (devs20().find(d => d[3] === q.dev && timerKeys22(d[0]).includes(q.key)) || [''])[0],
  })).filter(q => q.dev);
const keyed22 = () => {
  const all = devs20();
  const ks = d => homeModel().symbolKeys(d[0]).length;
  return (all.find(d => d[3] === 'light' && ks(d)) || all.find(ks) || [''])[0];
};
const offDev22 = () => {
  const all = devs20();
  const off = d => timerKeys22(d[0]).includes('off');
  return (all.find(d => d[3] === 'light' && off(d)) || all.find(off) || all.find(d => timerKeys22(d[0]).length) || all[0] || [''])[0];
};

const minTx22 = m =>
  m >= 60 ? (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) : Math.floor(m / 60) + ' h') : m + ' min';

function TimersBlock20({ b, sym, use, toast }) {
  const [other, setOther] = useState(null);
  const A = useTimers19('paneles', a => {
    if (!use) return;
    if (a.from === b.id && a.phase === 'done') setOther(null);
    toast(timerSays(a));
  });
  const start = (dev, key, min, from) => use && timerStart19(dev || sym, key, min, from, toast);
  const rows = use ? timerRows19(A, toast) : [];
  const quick = b.quick;
  return html`<div className="bk"><div className="bk-h"><span className="mini">${tname(b.title)}</span></div>
    ${
      rows.length
        ? html`<div className="card">${rows}</div>`
        : use && !A.running
          ? html`<div className="card"><div className="li"><i className="led off"></i><span className="sub">${T('Sin dato', 'No data')}</span><span></span></div></div>`
          : null
    }
    <div className="tq-chips">${quick.map((q, i) => {
      const dev = q.dev || sym,
        from = b.id + ' ' + i,
        busy = A.starts(from);
      return html`<button key=${i} type="button" className="tq-chip" disabled=${busy} onClick=${() => start(q.dev, q.key, q.min, from)} title=${T(...dev20(dev)[2]) + ' › ' + keyName20(dev, q.key)}><${Ic} n=${dev20(dev)[1]} s=${15} /><span><b>${minTx22(q.min)}</b><small className="ell">${busy ? T('Enviando…', 'Sending…') : keyName20(dev, q.key)}</small></span></button>`;
    })}${b.other !== false && html`<button type="button" className=${cx('tq-chip more', other && 'on')} onClick=${() => setOther(other ? null : { dev: offDev22(), key: timerKey22(offDev22()), min: 30 })} title=${T('Otro', 'Other')}><${Ic} n="plus" s=${15} w=${2.2} /><span><b>${T('Otro', 'Other')}</b></span></button>`}</div>
    ${
      other &&
      html`<div className="tq-new">
      <${Drop22} value=${other.dev} groups=${devOpts22()} onChange=${v => setOther({ ...other, dev: v, key: timerKey22(v) })} label=${T('Aparato', 'Device')} />
      <div className="tq-2"><${Drop22} compact value=${other.key} groups=${keyOpts22(other.dev)} onChange=${v => setOther({ ...other, key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${other.min} onChange=${v => setOther({ ...other, min: Math.max(1, v) })} unit="min" steps=${DUR_STEPS} /></div>
      <div className="foot19"><button type="button" className="btn" onClick=${() => setOther(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" disabled=${A.starts(b.id)} onClick=${() => start(other.dev, other.key, other.min, b.id)}><${Ic} n="play" s=${14} />${A.starts(b.id) ? T('Enviando…', 'Sending…') : T('Empezar', 'Start')}</button></div>
    </div>`
    }
  </div>`;
}

function TimersEd22({ b, upd }) {
  const quick = b.quick;
  const setQ = (i, p) => upd({ quick: quick.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  return html`<div className="sec"><span>${T('Atajos', 'Shortcuts')} · ${quick.length}</span></div>
    <div className="col" style=${{ gap: 8 }}>${quick.map(
      (q, i) => html`<div key=${i} className="tq-ed">
      <div className="tq-2"><${Drop22} value=${q.dev} groups=${devOpts22(q.dev)} onChange=${v => v !== q.dev && setQ(i, { dev: v, key: timerKey22(v) })} label=${T('Aparato', 'Device')} /><button type="button" className="ib sm danger" onClick=${() => upd({ quick: quick.filter((x, j) => j !== i) })} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      <div className="tq-2"><${Drop22} compact value=${q.key} groups=${keyOpts22(q.dev, q.key)} onChange=${v => setQ(i, { key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${q.min} onChange=${v => setQ(i, { min: minutes22(v) })} unit="min" steps=${DUR_STEPS} /></div>
    </div>`,
    )}</div>
    <button type="button" className="btn w" onClick=${() => upd({ quick: [...quick, { dev: offDev22(), key: timerKey22(offDev22()), min: 15 }] })}><${Ic} n="plus" s=${15} w=${2.2} />${T('Agregar atajo', 'Add a shortcut')}</button>
    <${Row} icon="plus" label=${T('Botón «Otro»', '«Other» button')}><span></span><${Tog} on=${b.other !== false} onChange=${v => upd({ other: v })} label=${T('Botón «Otro»', '«Other» button')} /><//>`;
}

function AutosBlock20({ b, use, toast }) {
  const A = useAuto20();
  const list = A.list.filter(u => u.star);
  const HA = starred19().map(autoOf19);
  return html`<div className="bk"><div className="bk-h"><span className="mini">${tname(b.title)}</span></div><div className="card">${HA.map(
    a => html`<div key=${a.entity} className="li aurow">
      <${AutoRun19} a=${a} from=${b.id} toast=${toast} use=${use} />
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${a.name}</b><span className="sub ell">${autoSub19(a)}</span></span>
      <span className="row" style=${{ gap: 6 }}>${use && html`<${AutoMark} entity=${a.entity} from=${b.id} />`}<${AutoTog19} a=${a} from=${b.id} toast=${toast} use=${use} /></span>
    </div>`,
  )}${list.map(
    u => html`<div key=${u.id} className="li aurow">
      <button type="button" className="aurun" disabled=${!u.acts.length} onClick=${() => toast(noAutos19())} title=${T('Correr ahora', 'Run now')} aria-label=${T('Correr', 'Run') + ' ' + nmOf(u)}><${Ic} n="play" s=${15} w=${2} /></button>
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${nmOf(u)}</b><span className="sub ell">${u.when.map(trigText20).join(' · ') || T('Sólo con este botón', 'Only with this button')}</span></span>
      <${Tog} on=${u.on} onChange=${() => toast(noAutos19())} label=${u.on ? T('Activa · tocá para pausarla', 'Active · tap to pause it') : T('En pausa · tocá para activarla', 'Paused · tap to resume it')} />
    </div>`,
  )}${!HA.length && !list.length && html`<div className="li"><i className="led off"></i><span className="sub">${T('Ninguna en Ahora', 'None in Now')}</span><span></span></div>`}</div></div>`;
}

function AutosEd22({ b, upd }) {
  const A = useAuto20();
  const HA = automations19() ? automations19().list() : [];
  const stars = starred19();
  const lost = stars.filter(e => !HA.some(a => a.entity === e)).map(autoOf19);
  return html`<div className="sec"><span>${T('En Ahora', 'In Now')} · ${stars.length + A.list.filter(u => u.star).length}/${HA.length + lost.length + A.list.length}</span></div>
    <div className="card">${[...HA, ...lost].map(
      a =>
        html`<div key=${a.entity} className="li aued22"><span className="tile"><${Ic} n="routine" s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${a.name}</b><span className="sub ell">${autoSub19(a)}${a.on === false ? ' · ' + T('en pausa', 'paused') : ''}</span></span><${Tog} on=${stars.includes(a.entity)} onChange=${v => star19(a.entity, v)} label=${T('En Ahora', 'In Now') + ' · ' + a.name} /></div>`,
    )}${A.list.map(
      u =>
        html`<div key=${u.id} className="li aued22"><span className="tile"><${Ic} n=${whenIc23(u)} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${nmOf(u)}</b><span className="sub ell">${u.acts.length} ${u.acts.length === 1 ? T('acción', 'action') : T('acciones', 'actions')}${u.on ? '' : ' · ' + T('en pausa', 'paused')}</span></span><${Tog} on=${u.star} onChange=${v =>
          autoSet(S => {
            S.list = S.list.map(x => (x.id === u.id ? { ...x, star: v } : x));
          })} label=${T('En Ahora', 'In Now') + ' · ' + nmOf(u)} /></div>`,
    )}</div>
    <button type="button" className="btn w" data-nav="1" onClick=${openAutos22}><${Ic} n="routine" s=${15} />${T('Abrir Automatizaciones', 'Open Automations')}</button>`;
}

const roomGroups23 = () => [
  [null, [['', 'home', T('Toda la casa', 'Whole home')]]],
  [
    T('Espacios', 'Spaces'),
    homeModel()
      .home()
      .spaces.map(s => [s.id, s.icon || ROOM_ICON20(s.id), s.name]),
  ],
];

const heroDrag24 = (b, hold, set) => e => {
  if (e.button !== undefined && e.button !== 0) return;
  const wv = winOf24(b),
    horiz = winLat24(wv.win) || wv.win === 'curtains';
  const el = e.currentTarget;
  const at = ev => {
    const rc = el.getBoundingClientRect(),
      fx = Math.max(0, Math.min(1, (ev.clientX - rc.left) / rc.width)),
      fy = Math.max(0, Math.min(1, (ev.clientY - rc.top) / rc.height));
    const o = wv.win === 'curtains' ? Math.abs(fx - 0.5) * 2 : horiz ? (wv.side === 'r' ? fx : 1 - fx) : 1 - fy;
    return Math.round(o * 20) * 5;
  };
  try {
    el.setPointerCapture(e.pointerId);
  } catch (x) {}
  hold(at(e));
  const mv = ev => hold(at(ev));
  const end = ev => {
    hold(null);
    if (ev.type === 'pointerup') set(at(ev));
    el.removeEventListener('pointermove', mv);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
  };
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
};
