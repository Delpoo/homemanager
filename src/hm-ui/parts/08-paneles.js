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

const nb = (type, title, extra = {}) => ({ id: 'b' + BID++, type, title, size: 'full', show: true, ...extra });

const PANEL_KINDS = [
  ['now', 'nowIc', ['Panel Ahora', 'Now panel']],
  ['purifier', 'wind', ['Purificador', 'Purifier']],
  ['fan', 'fan', ['Ventilador', 'Fan']],
  ['light', 'bulb', ['Luz', 'Light']],
  ['ac', 'ac', ['Aire', 'AC']],
  ['cover', 'curtain', ['Cortina', 'Curtain']],
  ['plant', 'leaf', ['Planta', 'Plant']],
];

function template19(k) {
  if (k === 'now')
    return [
      nb('alerts', ['Alertas', 'Alerts']),
      nb('tiles', ['Clima', 'Climate'], {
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
        ],
      }),
      nb('energy', ['Energía', 'Energy'], { src: W('template19.now.energy.src', '') }),
      nb('on', ['Prendido ahora', 'On now']),
      nb('autos', ['Automatizaciones', 'Automations']),
      nb('timers', ['Temporizadores', 'Timers']),
      nb('shortcuts', ['Accesos', 'Shortcuts'], { items: W('template19.now.shortcuts', []) }),
    ];
  if (k === 'purifier')
    return [
      nb('hero', ['Aire', 'Air'], { scene: 'purifier', src: W('template19.purifier.hero.src', '') }),
      nb('controls', ['Control', 'Control'], { ctl: '' }),
      nb('tiles', ['Lecturas', 'Readings'], {
        items: [
          { name: ['Temperatura', 'Temperature'], src: W('template19.purifier.tiles.0.src', '') },
          { name: ['Humedad', 'Humidity'], src: W('template19.purifier.tiles.1.src', '') },
          { name: ['Filtro', 'Filter'], src: W('template19.purifier.tiles.2.src', '') },
        ],
      }),
      nb('switches', ['Ajustes del aparato', 'Device settings'], {
        items: [
          { name: ['Luz UV', 'UV light'], src: W('template19.purifier.switches.0.src', ''), icon: 'sun' },
          { name: ['Bloqueo infantil', 'Child lock'], src: W('template19.purifier.switches.1.src', ''), icon: 'lock' },
          { name: ['Pantalla', 'Display'], src: W('template19.purifier.switches.2.src', ''), icon: 'screen' },
          { name: ['Sonido', 'Sound'], src: W('template19.purifier.switches.3.src', ''), icon: 'volume' },
        ],
      }),
      nb('chart', ['PM2,5 · 24 h', 'PM2.5 · 24 h'], {
        src: W('template19.purifier.chart.src', ''),
        period: '24h',
        color: '#3E9C9C',
      }),
    ];
  if (k === 'fan')
    return [
      nb('hero', ['Ventilador', 'Fan'], { scene: 'fan' }),
      nb('controls', ['Control', 'Control'], { ctl: '' }),
      nb('chart', ['Encendido · 7 días', 'On time · 7 days'], {
        src: W('template19.fan.chart.src', ''),
        period: '7d',
        color: '#3E9C9C',
        style: 'bars',
      }),
    ];
  if (k === 'light')
    return [
      nb('hero', ['Luz', 'Light'], { scene: 'light' }),
      nb('controls', ['Control', 'Control'], { ctl: '' }),
      nb('chart', ['Consumo · 24 h', 'Power · 24 h'], {
        src: W('template19.light.chart.src', ''),
        period: '24h',
        color: '#D98B1F',
      }),
    ];
  if (k === 'ac')
    return [
      nb('hero', ['Aire', 'AC'], { scene: 'ac' }),
      nb('controls', ['Control', 'Control'], { ctl: '' }),
      nb('tiles', ['Adentro', 'Inside'], {
        items: [
          { name: ['Temperatura', 'Temperature'], src: W('template19.ac.tiles.0.src', '') },
          { name: ['Humedad', 'Humidity'], src: W('template19.ac.tiles.1.src', '') },
        ],
      }),
      nb('chart', ['Temperatura · 24 h', 'Temperature · 24 h'], {
        src: W('template19.ac.chart.src', ''),
        period: '24h',
        color: '#3F7FBF',
      }),
    ];
  if (k === 'cover')
    return [
      nb('hero', ['Ventana', 'Window'], { scene: 'window', land: 'garden', time: 'auto', side: 'both' }),
      nb('controls', ['Control', 'Control'], { ctl: '' }),
      nb('tiles', ['Lecturas', 'Readings'], {
        items: [
          { name: ['Luz en la ventana', 'Light at the window'], src: W('template19.cover.tiles.0.src', '') },
          { name: ['Batería', 'Battery'], src: W('template19.cover.tiles.1.src', '') },
        ],
      }),
    ];
  return [
    nb('hero', ['Planta', 'Plant'], { scene: 'plant', src: W('template19.plant.hero.src', '') }),
    nb('tiles', ['Lecturas', 'Readings'], {
      items: [
        { name: ['Humedad de la tierra', 'Soil moisture'], src: W('template19.plant.tiles.0.src', '') },
        { name: ['Temperatura', 'Temperature'], src: W('template19.plant.tiles.1.src', '') },
      ],
    }),
    nb('chart', ['Humedad · 7 días', 'Moisture · 7 days'], {
      src: W('template19.plant.chart.src', ''),
      period: '7d',
      color: '#4F8A4C',
    }),
  ];
}

const srcOf22 = r => (r ? r.entity || r.reading || '' : '');

const actOf22 = a =>
  !a
    ? ''
    : a.do === 'scene'
      ? 'scene:' + a.entity.replace(/^scene\./, '')
      : a.do === 'automation'
        ? 'auto:' + a.entity.replace(/^automation\./, '')
        : a.do === 'open'
          ? 'open:' + a.symbol
          : a.do === 'key'
            ? 'key:' + a.symbol + ':' + a.key
            : a.do === 'service'
              ? 'svc:' + a.entity + ':' + a.service
              : '';

function uiBlock22(d, tmpl) {
  const t0 = tmpl.find(x => x.type === d.type);
  const c0 = CATALOG19.find(c => c[0] === d.type);
  const pair = s => [s, s];
  const b = {
    id: d.id,
    type: d.type,
    title: d.title ? pair(d.title) : t0 ? t0.title : c0 ? c0[2] : ['', ''],
    size: d.size,
    show: d.show,
  };
  if (d.type === 'hero')
    return {
      ...b,
      scene: d.scene,
      src: srcOf22(d.source),
      read: srcOf22(d.read),
      win: d.win,
      winSide: d.winSide,
      land: d.land,
      time: d.time,
      fabric: d.fabric,
    };
  if (d.type === 'tiles')
    return { ...b, items: d.items.map(it => ({ name: pair(it.name), src: srcOf22(it.source), sub: srcOf22(it.sub) })) };
  if (d.type === 'chart') return { ...b, src: srcOf22(d.source), period: d.period, style: d.style, color: d.color };
  if (d.type === 'energy') return { ...b, src: srcOf22(d.source) };
  if (d.type === 'controls')
    return {
      ...b,
      ctl: d.symbol || d.control || '',
      mode: d.mode,
      keys: d.keys,
      names: d.names,
      icons: d.icons,
      icon: d.icon,
    };
  if (d.type === 'switches')
    return { ...b, items: d.items.map(it => ({ name: pair(it.name), src: srcOf22(it.source), icon: it.icon })) };
  if (d.type === 'alerts') return { ...b, scope: d.scope, room: d.space, max: d.max };
  if (d.type === 'on') return { ...b, room: d.space, allOff: d.allOff };
  if (d.type === 'shortcuts')
    return { ...b, items: d.items.map(it => ({ name: pair(it.name), icon: it.icon, act: actOf22(it.action) })) };
  if (d.type === 'autos') return { ...b, sw: d.switches };
  if (d.type === 'timers')
    return {
      ...b,
      quick: d.shortcuts
        .filter(q => q.action.do === 'key')
        .map(q => ({ min: q.minutes, dev: q.action.symbol, key: q.action.key })),
    };
  if (d.type === 'readings') return { ...b, dev: d.symbol, openList: d.open };
  if (d.type === 'log') return { ...b, dev: d.symbol };
  return b;
}

function homePanel22(k) {
  const tmpl = template19(k);
  const v = homeModel().panel(k === 'now' ? 'now' : 'type:' + k);
  const has = v && (k === 'now' ? v.blocks.length > 0 : !v.template);
  return has ? v.blocks.map(d => uiBlock22(d, tmpl)) : tmpl;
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

const ALERTS_DEMO20 = W('ALERTS_DEMO20', []);

const PAN_ST0 = {
  pos: 60,
  fanOn: true,
  speed: 3,
  fanLight: true,
  lightOn: true,
  bri: 70,
  ct: 3000,
  acOn: true,
  acMode: 'cool',
  acSet: 24,
  pOn: true,
  pm: 4,
  pmode: 'auto',
  plevel: 2,
  sw: { 0: true, 2: true },
};

const PAN_LIVE = {
  ac: { acOn: 'on', acMode: 'mode', acSet: 'set' },
  light: { lightOn: 'on', bri: 'bri', ct: 'ct' },
  cover: { pos: 'pos' },
  fan: { fanOn: 'on', speed: 'speed', fanLight: 'light' },
  purifier: { pOn: 'on', pm: 'pm', pmode: 'mode', plevel: 'level' },
};

const NOW_ST20 = { st: {}, subs: new Set() };

const stOf = sid => {
  if (!sid) return { ...PAN_ST0, ...NOW_ST20.st };
  const L = liveOf(sid);
  const out = { ...PAN_ST0, ...L };
  for (const [p, l] of Object.entries(PAN_LIVE[typeOf(sid)] || {})) if (l in L) out[p] = L[l];
  return out;
};

const setStOf = sid => p => {
  const patch = typeof p === 'function' ? p(stOf(sid)) : p;
  if (!sid) {
    NOW_ST20.st = { ...NOW_ST20.st, ...patch };
    NOW_ST20.subs.forEach(f => f());
    return;
  }
  const map = PAN_LIVE[typeOf(sid)] || {};
  setLiveOf(sid)(Object.fromEntries(Object.entries(patch).map(([k, v]) => [map[k] || k, v])));
};

const symName = id => (homeModel().symbol(id) || {}).name || id;

const ctlSym20 = (b, sym) => (b.ctl ? dev20(b.ctl)[0] : sym);

const ON_TYPES20 = ['ac', 'light', 'fan', 'purifier', 'tv'];

const OFF_STATES20 = ['off', 'unavailable', 'unknown', 'closed', 'idle', 'standby', 'docked', 'paused', ''];

const haOn20 = s => {
  const e = homeModel().ha().states[s.entities[0]];
  return !!e && !OFF_STATES20.includes(String(e.state));
};

const onText20 = s => {
  const L = stOf(s.id);
  if (s.type === 'ac')
    return (
      T(
        ...({ cool: ['Frío', 'Cool'], heat: ['Calor', 'Heat'], dry: ['Seco', 'Dry'], fan: ['Ventilar', 'Fan'] }[
          L.acMode
        ] || ['', '']),
      ) +
      ' ' +
      L.acSet +
      '°'
    );
  if (s.type === 'light') return L.bri + ' %';
  if (s.type === 'fan') return T('Velocidad', 'Speed') + ' ' + L.speed;
  if (s.type === 'purifier')
    return T(
      ...({
        auto: ['Auto', 'Auto'],
        night: ['Noche', 'Night'],
        fav: ['Favorito', 'Favourite'],
        manual: ['Manual', 'Manual'],
      }[L.pmode] || ['', '']),
    );
  const r = readOf(s.type, s.id).input;
  return r && r.v != null ? (STATE_NAME[r.v] ? T(...STATE_NAME[r.v]) : String(r.v)) : '';
};

const onNow20 = () =>
  homeModel()
    .home()
    .symbols.filter(s => ON_TYPES20.includes(s.type) && haOn20(s) && liveOf(s.id).on !== false)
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

function ActPick20({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const acts = acts20();
  const cur = acts.find(a => a[0] === value) || (value ? actOther20(value) : acts[0]) || ['', '', ['', '']];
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
                  onChange(a[0], a);
                  setOpen(false);
                }}><span className="ep-ic"><${Ic} n=${a[1]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...a[2])}</b></span><span></span></button>`,
            )}</div>`,
      )}</div>`
    }
  </div>`;
}

function LiveChart19({ src, color = '#4F7A5A', style = 'line', period = '24h', live }) {
  const base = useMemo(() => {
    const r = seeded(src.length * 7);
    const v = Number(ent19(src)[3]) || 20;
    return Array.from({ length: style === 'bars' ? 7 : 36 }, (_, i) =>
      Math.max(0, v * (0.75 + r() * 0.5) + Math.sin(i / 4) * v * 0.12),
    );
  }, [src, style]);
  const [pts0, setPts] = useState(base);
  const pts = pts0.length === base.length ? pts0 : base;
  useEffect(() => setPts(base), [base]);
  useEffect(() => {
    if (!live || style === 'bars') return;
    const t = setInterval(
      () => setPts(p => [...p.slice(1), Math.max(0, p[p.length - 1] * (0.94 + Math.random() * 0.12))]),
      2000,
    );
    return () => clearInterval(t);
  }, [live, style]);
  const W = 360,
    H = 110,
    max = Math.max(...pts) * 1.15 || 1;
  const X = i => (i / (pts.length - 1)) * W,
    Y = v => H - (v / max) * (H - 10);
  const d = pts.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
  return html`<div className="lchart">
    <svg viewBox=${`0 0 ${W} ${H + 16}`} preserveAspectRatio="none" aria-hidden="true">
      ${[0.25, 0.5, 0.75].map(f => html`<line key=${f} x1="0" x2=${W} y1=${H * f} y2=${H * f} className="lc-grid" />`)}
      ${style === 'bars' ? pts.map((v, i) => html`<rect key=${i} x=${i * (W / pts.length) + 8} y=${Y(v)} width=${W / pts.length - 16} height=${H - Y(v)} rx="5" fill=${color} opacity=${i === pts.length - 1 ? 1 : 0.55} />`) : html`<path d=${d + ` L${W} ${H} L0 ${H} Z`} fill=${color} opacity=".12" /><path d=${d} fill="none" stroke=${color} strokeWidth="2.2" strokeLinejoin="round" /><circle cx=${X(pts.length - 1)} cy=${Y(pts[pts.length - 1])} r="4" fill=${color} />`}
      ${(style === 'bars' ? DAYS7() : ['00', '06', '12', '18', T('ahora', 'now')]).map((l, i, a) => html`<text key=${i} x=${style === 'bars' ? i * (W / 7) + W / 14 : (i / (a.length - 1)) * (W - 24) + 12} y=${H + 13} textAnchor="middle" className="lc-ax">${l}</text>`)}
    </svg>
  </div>`;
}

function Block19({ b, sym, toast, onOpen, canOpen }) {
  const cs = b.type === 'controls' ? ctlSym20(b, sym) : sym;
  const st = stOf(cs);
  const set = setStOf(cs);
  const t = tname(b.title);
  const head = html`<div className="bk-h"><span className="mini">${t}</span></div>`;
  if (b.type === 'hero') {
    const sc = b.scene;
    const big =
      sc === 'window'
        ? `${st.pos} %`
        : sc === 'fan'
          ? st.fanOn
            ? `${T('Velocidad', 'Speed')} ${st.speed}`
            : T('Apagado', 'Off')
          : sc === 'light'
            ? st.lightOn
              ? `${st.bri} %`
              : T('Apagada', 'Off')
            : sc === 'ac'
              ? st.acOn
                ? `${st.acSet}°`
                : T('Apagado', 'Off')
              : sc === 'purifier'
                ? `${fmt19(st.pm)} µg/m³`
                : `${fmt19(ent19(b.src || W('Block19.plant', ''))[3])} %`;
    const sub =
      sc === 'window'
        ? st.pos >= 100
          ? T('Abierta', 'Open')
          : st.pos <= 0
            ? T('Cerrada', 'Closed')
            : T('Entreabierta', 'Partly open')
        : sc === 'purifier'
          ? T(
              ...{
                auto: ['Auto', 'Auto'],
                night: ['Noche', 'Night'],
                fav: ['Favorito', 'Favourite'],
                manual: ['Manual', 'Manual'],
              }[st.pmode],
            )
          : sc === 'ac'
            ? st.acOn
              ? T(
                  ...{
                    cool: ['Enfriando', 'Cooling'],
                    heat: ['Calentando', 'Heating'],
                    dry: ['Secando', 'Drying'],
                    fan: ['Ventilando', 'Fan'],
                  }[st.acMode],
                )
              : ''
            : sc === 'fan'
              ? (st.fanOn ? T('Girando', 'Spinning') : T('Quieto', 'Still')) +
                (st.fanLight ? ' · ' + T('luz prendida', 'light on') : '')
              : sc === 'light'
                ? st.lightOn
                  ? `${st.ct} K`
                  : ''
                : sc === 'plant'
                  ? T(...ent19(b.src || W('Block19.plant', ''))[1])
                  : '';
    const rd = b.read ? ent19(b.read) : null;
    return html`<div className="bk hero19">
      <div className="hero-scene">${sc === 'window' ? html`<${Window24} ...${winOf24(b)} pos=${st.pos} rad=${0} onDown=${heroDrag24(b, set)} />` : sc === 'fan' ? html`<${FanScene19} on=${st.fanOn} speed=${st.speed} light=${st.fanLight} />` : sc === 'light' ? html`<${LightScene19} on=${st.lightOn} bri=${st.bri} ct=${st.ct} />` : sc === 'ac' ? html`<${AcScene19} on=${st.acOn} mode=${st.acMode} />` : sc === 'purifier' ? html`<${PurifierScene19} on=${st.pOn} pm=${st.pm} />` : html`<${PlantScene19} m=${26} />`}</div>
      <div className="hero-tx"><b className="hero-big">${big}</b><span className="sub">${sub}${rd ? html`${sub ? ' · ' : ''}<span title=${T(...rd[1])}><${Ic} n=${rd[5]} s=${12} /> ${fmt19(rd[3])}${rd[4] ? ' ' + rd[4] : ''}</span>` : null}</span></div>
    </div>`;
  }
  if (b.type === 'tiles')
    return html`<div className="bk">${head}<div className=${cx('tiles19', [3, 6].includes((b.items || []).length) && 'three')}>${(
      b.items || []
    ).map((it, i) => {
      const e = ent19(it.src);
      return html`<div key=${i} className="tile19"><span className="sub ell">${tname(it.name)}</span><b>${fmt19(e[3])}<small>${e[4]}</small></b>${it.sub ? html`<span className="sub"><${Ic} n="water" s=${12} /> ${fmt19(ent19(it.sub)[3])} %</span>` : null}</div>`;
    })}</div></div>`;
  if (b.type === 'chart')
    return html`<div className="bk">${head}<${LiveChart19} src=${b.src} color=${b.color} style=${b.style} period=${b.period} live=${true} /></div>`;
  if (b.type === 'energy')
    return html`<div className="bk">${head}<div className="en19"><b className="hero-big">${fmt19(ent19(b.src)[3])}<small> kW</small></b><span className="sub">${T('Hoy', 'Today')} ${W('Block19.energy.today', '')} · ${T('pico', 'peak')} ${W('Block19.energy.peak', '')}</span></div><${LiveChart19} src=${b.src} color="#D98B1F" live=${true} /></div>`;
  if (b.type === 'alerts') {
    const list = ALERTS_DEMO20.filter(
      a =>
        (b.scope === 'crit' ? a[0] === 'crit' : b.scope === 'warn' ? a[0] !== 'info' : true) &&
        (!b.room || a[4] === b.room),
    ).slice(0, b.max || 3);
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map((a, i) => html`<button key=${i} type="button" className="li rli" onClick=${() => toast(T('Abre la pantalla del aparato.', 'Opens the device screen.'))}><i className=${cx('led', a[0] === 'crit' ? 'bad' : a[0] === 'warn' ? 'warn' : 'ha')}></i><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...a[2])}</b><span className="sub">${T(...a[3])}</span></span><span></span><${Ic} n="chevRight" s=${15} w=${2} c="#8A968F" /></button>`) : html`<div className="li"><i className="led ok"></i><span className="sub">${T('Nada para revisar', 'Nothing to check')}</span><span></span></div>`}</div></div>`;
  }
  if (b.type === 'on') {
    const can = o => !!(canOpen && canOpen(o[0]));
    const list = onNow20().filter(o => !b.room || o[4] === b.room);
    const offAll = os => os.forEach(o => setLiveOf(o[0])({ on: false }));
    const off = o => {
      offAll([o]);
      toast(T('Apagado', 'Turned off') + ' · ' + T(...o[2]));
    };
    const inner = o =>
      html`<${Ic} n=${o[1]} s=${17} /><span className="ell">${T(...o[2])}</span><b className="sub">${o[3]}</b>${can(o) ? html`<${Ic} n="chevRight" s=${14} w=${2} c="#8A968F" />` : html`<span></span>`}`;
    return html`<div className="bk">${head}<div className="card">${list.length ? list.map(o => html`<div key=${o[0]} className="li onrow22">${can(o) ? html`<button type="button" className="onr-b" onClick=${() => onOpen && onOpen(o[0])} title=${T('Abrir su pantalla', 'Open its screen')}>${inner(o)}</button>` : html`<span className="onr-b">${inner(o)}</span>`}<button type="button" className="pwr19 sm on" onClick=${() => off(o)} title=${T('Apagar', 'Turn off')} aria-label=${T('Apagar', 'Turn off') + ' ' + T(...o[2])}><${Ic} n="power" s=${16} w=${2.2} /></button></div>`) : html`<div className="li"><i className="led ok"></i><span className="sub">${T('Nada prendido', 'Nothing on')}</span><span></span></div>`}</div>${
      b.allOff !== false && list.length > 1
        ? html`<button type="button" className="btn w" onClick=${() => {
            offAll(list);
            toast(T('Se apagó todo', 'Everything was turned off'));
          }}><${Ic} n="power" s=${15} />${T('Apagar todo', 'Turn all off')}</button>`
        : null
    }</div>`;
  }
  if (b.type === 'shortcuts')
    return html`<div className="bk">${head}<div className="scuts">${(b.items || []).map((it, i) => html`<button key=${i} type="button" className="scut" onClick=${() => toast((String(it.act || '').startsWith('open:') ? T('Abre', 'Opens') : T('Ejecuta', 'Runs')) + ' «' + tname(it.name) + '»')}><${Ic} n=${it.icon || 'star'} s=${18} /><span>${tname(it.name)}</span></button>`)}</div></div>`;
  if (b.type === 'switches')
    return html`<div className="bk">${head}<div className="card">${(b.items || []).map((it, i) => html`<div key=${i} className="r2 sw19"><${Ic} n=${it.icon || 'power'} s=${17} c="#5F6E66" /><span>${tname(it.name)}</span><span></span><${Tog} on=${!!(st.sw || {})[i]} onChange=${v => set(o => ({ sw: { ...(o.sw || {}), [i]: v } }))} label=${tname(it.name)} /></div>`)}</div></div>`;
  if (b.type === 'readings') {
    const RD = W('Block19.diagnostics', []);
    return html`<div className="bk">${head}<details className="rd19" open=${!!b.openList}><summary><span>${T(...dev20(b.dev || 'purifier')[2])} · ${RD.length + W('Block19.moreReadings', 0)} ${T('lecturas', 'readings')}</span><${Ic} n="chevDown" s=${16} w=${2} /></summary>${RD.map(([ic, n, v, id]) => html`<div key=${id} className="rd-row"><${Ic} n=${ic} s=${16} c="#5F6E66" /><span className="col" style=${{ minWidth: 0 }}><span>${T(...n)}</span><code className="sub">${id}</code></span><b>${v}</b></div>`)}</details></div>`;
  }
  if (b.type === 'log')
    return html`<div className="bk">${head}${b.dev ? html`<span className="sub">${T(...dev20(b.dev)[2])}</span>` : null}<div className="dex-log">${W('Block19.log', []).map(([tm, x], i) => html`<div key=${i} className="dex-row"><span className="dex-t">${tm}</span><span>${T(...x)}</span></div>`)}</div></div>`;
  if (b.type === 'autos') return html`<${AutosBlock20} b=${b} toast=${toast} />`;
  if (b.type === 'timers') return html`<${TimersBlock20} b=${b} toast=${toast} />`;
  if (b.type === 'controls') {
    const D = dev20(cs);
    const c = D[3];
    if ((b.mode || 'full') === 'full' && keysOf22(b, cs).length)
      return html`<div className="ctlx22">${Block19({ b: { ...b, keys: [] }, sym, toast, onOpen, canOpen })}${keysRow22(b, toast, cs)}</div>`;
    if (b.mode === 'one')
      return html`<div className="bk">${head}<button type="button" className="onekey" onClick=${() => onOpen && onOpen(cs)}><span className="ok-ic"><${Ic} n=${b.icon || D[1]} s=${24} /></span><span className="col" style=${{ minWidth: 0, alignItems: 'flex-start' }}><b className="ell">${T(...D[2])}</b><span className="sub">${T('Abre su control', 'Opens its remote')}</span></span><${Ic} n="chevRight" s=${18} w=${2} /></button></div>`;
    if (b.mode === 'keys')
      return html`<div className="bk">${head}<span className="sub">${T(...D[2])}</span>${keysRow22(b, toast, cs)}</div>`;
    if (c === 'tv')
      return html`<div className="bk ctl19">${head}<div className="row" style=${{ gap: 8 }}><button type="button" className="pwr19 on" title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button><${Seg} value="yt" options=${W('Block19.tvSources', [])} onChange=${() => {}} label=${T('Entrada', 'Input')} /></div><div className="row stepper19"><button type="button" aria-label="−"><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${W('Block19.tvVolume', '')}</b><button type="button" aria-label="+"><${Ic} n="plus" s=${18} w=${2.2} /></button></div></div>`;
    if (c === 'robot')
      return html`<div className="bk ctl19">${head}<div className="keys20">${DEVKEYS20.robot.map(([k, ic, n]) => html`<button key=${k} type="button" className="key20" onClick=${() => toast(T('Enviado', 'Sent') + ' · «' + T(...n) + '»')}><${Ic} n=${ic} s=${19} /><span>${T(...n)}</span></button>`)}</div></div>`;
    if (c === 'purifier')
      return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}><button type="button" className=${cx('pwr19', st.pOn && 'on')} onClick=${() => set(o => ({ pOn: !o.pOn }))} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button><${Seg} value=${st.pmode} options=${[
        ['auto', T('Auto', 'Auto'), 'auto'],
        ['night', T('Noche', 'Night'), 'moon'],
        ['fav', T('Favorito', 'Favourite'), 'star'],
        ['manual', T('Manual', 'Manual'), 'tune'],
      ]} onChange=${v => set({ pmode: v })} label=${T('Modo', 'Mode')} /></div>${st.pmode === 'manual' && html`<div className="lvl19">${[1, 2, 3].map(n => html`<button key=${n} type="button" className=${cx('lv', st.plevel >= n && 'on')} style=${{ height: 10 + n * 8 }} onClick=${() => set({ plevel: n })} title=${T('Nivel', 'Level') + ' ' + n} aria-label=${T('Nivel', 'Level') + ' ' + n}></button>`)}<span className="sub">${T('Nivel', 'Level')} ${st.plevel}</span></div>`}</div>`;
    if (c === 'fan')
      return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}><button type="button" className=${cx('pwr19', st.fanOn && 'on')} onClick=${() => set(o => ({ fanOn: !o.fanOn }))} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button><div className="lvl19 grow">${[1, 2, 3, 4, 5, 6].map(n => html`<button key=${n} type="button" className=${cx('lv', st.fanOn && st.speed >= n && 'on')} style=${{ height: 8 + n * 5 }} onClick=${() => set({ speed: n, fanOn: true })} title=${T('Velocidad', 'Speed') + ' ' + n} aria-label=${T('Velocidad', 'Speed') + ' ' + n}></button>`)}</div><button type="button" className=${cx('pwr19 lt', st.fanLight && 'on')} onClick=${() => set(o => ({ fanLight: !o.fanLight }))} title=${T('Luz', 'Light')} aria-label=${T('Luz', 'Light')}><${Ic} n="bulb" s=${19} /></button></div></div>`;
    if (c === 'light')
      return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}><button type="button" className=${cx('pwr19', st.lightOn && 'on')} onClick=${() => set(o => ({ lightOn: !o.lightOn }))} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button><input type="range" className="bigrange" min="1" max="100" value=${st.bri} onInput=${e => set({ bri: Number(e.target.value), lightOn: true })} aria-label=${T('Brillo', 'Brightness')} /></div><input type="range" className="bigrange ct" min="2700" max="6500" step="100" value=${st.ct} onInput=${e => set({ ct: Number(e.target.value) })} aria-label=${T('Tono', 'Warmth')} /></div>`;
    if (c === 'ac')
      return html`<div className="bk ctl19"><div className="row" style=${{ gap: 8 }}><button type="button" className=${cx('pwr19', st.acOn && 'on')} onClick=${() => set(o => ({ acOn: !o.acOn }))} title=${T('Prender / apagar', 'On / off')} aria-label=${T('Prender / apagar', 'On / off')}><${Ic} n="power" s=${20} w=${2.2} /></button><${Seg} value=${st.acMode} options=${[
        ['cool', T('Frío', 'Cool'), 'snow'],
        ['heat', T('Calor', 'Heat'), 'fire'],
        ['dry', T('Seco', 'Dry'), 'water'],
        ['fan', T('Ventilar', 'Fan'), 'fan'],
      ]} onChange=${v => set({ acMode: v, acOn: true })} label=${T('Modo', 'Mode')} /></div><div className="row stepper19"><button type="button" onClick=${() => set(o => ({ acSet: o.acSet - 1 }))} aria-label="−"><${Ic} n="minus" s=${18} w=${2.2} /></button><b>${st.acSet}°</b><button type="button" onClick=${() => set(o => ({ acSet: o.acSet + 1 }))} aria-label="+"><${Ic} n="plus" s=${18} w=${2.2} /></button></div></div>`;
    if (c === 'cover')
      return html`<div className="bk ctl19"><div className="trio19">${[
        ['chevUp', T('Abrir', 'Open'), 100],
        ['stopSq', T('Parar', 'Stop'), -1],
        ['chevDown', T('Cerrar', 'Close'), 0],
      ].map(
        ([ic, n, v]) =>
          html`<button key=${n} type="button" onClick=${() => v >= 0 && set({ pos: v })} title=${n} aria-label=${n}><${Ic} n=${ic} s=${20} w=${2.2} /></button>`,
      )}</div><input type="range" className="bigrange" min="0" max="100" step="5" value=${st.pos} onInput=${e => set({ pos: Number(e.target.value) })} aria-label=${T('Posición', 'Position')} /><div className="chipwrap">${[0, 25, 50, 75, 100].map(v => html`<button key=${v} type="button" className=${cx('chip', st.pos === v && 'on')} onClick=${() => set({ pos: v })}>${v} %</button>`)}</div></div>`;
  }
  return html`<div className="bk">${head}</div>`;
}

const PANS23 = {};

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
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(x => x + 1);
    NOW_ST20.subs.add(f);
    return () => NOW_ST20.subs.delete(f);
  }, []);
  useLives(
    homeModel()
      .home()
      .symbols.map(s => s.id),
  );
  const [psel, setPsel] = useState(() => PANS23.psel || {});
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const blocks = panels[pk];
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
    const b = nb(
      type,
      CATALOG19.find(c => c[0] === type)[2],
      type === 'tiles'
        ? { items: [{ name: ['Valor nuevo', 'New value'], src: W('Paneles.newBlock.value', '') }] }
        : type === 'chart'
          ? { src: W('Paneles.newBlock.chart', ''), period: '24h', color: '#4F7A5A' }
          : type === 'hero'
            ? { scene: 'window', land: 'garden', time: 'day', side: 'both' }
            : type === 'controls'
              ? {
                  ctl: DEVKEYS20[(homeModel().symbol(psym) || {}).type] ? '' : keyed22(),
                  mode: pk === 'now' ? 'keys' : 'full',
                }
              : type === 'energy'
                ? { src: W('Paneles.newBlock.energy', '') }
                : type === 'shortcuts'
                  ? { items: [{ name: ['Noche', 'Night'], icon: 'moon' }] }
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
      setToast(T('Abre su control', 'Opens its remote') + ' · ' + T(...dev20(sid)[2]));
      return;
    }
    const k = homeModel().symbol(sid).type;
    setFrom(pk);
    setPk(k);
    setPsel(o => ({ ...o, [k]: sid }));
    setSel('');
  };
  useEffect(() => {
    Object.assign(PANS23, { pk, panels, mode, uses, psel });
  });
  const catalog = at =>
    html`<div className="cat19">${CATALOG19.map(([t, ic, n]) => html`<button key=${t} type="button" className="gtile" onClick=${() => addAt(t, at)}><${Ic} n=${ic} s=${19} /><span>${T(...n)}</span></button>`)}</div>`;
  const editItems = (b, withSub) => html`<div className="col" style=${{ gap: 8 }}>
    ${(b.items || []).map(
      (it, i) => html`<div key=${i} className="itemed">
      <div className="row" style=${{ gap: 6 }}><span className="itn">${i + 1}</span><input className="tx" value=${tname(it.name)} onInput=${e => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))} aria-label=${T('Nombre', 'Name')} /><button type="button" className="ib sm" disabled=${i === 0} onClick=${() =>
        upd(b.id, o => {
          const n = [...o.items];
          [n[i - 1], n[i]] = [n[i], n[i - 1]];
          return { items: n };
        })} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${15} w=${2} /></button><button type="button" className="ib sm danger" onClick=${() => upd(b.id, o => ({ items: o.items.filter((x, j) => j !== i) }))} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      ${it.src !== undefined && html`<${EntPick19} value=${it.src} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, src: v } : x)) }))} />`}
      ${b.type === 'shortcuts' && html`<div className="row" style=${{ gap: 6 }}><${IconPick} value=${it.icon || 'star'} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, icon: v } : x)) }))} /><div style=${{ flex: 1, minWidth: 0 }}><${ActPick20} value=${it.act || W('Paneles.shortcutAct', '')} onChange=${(v, a) => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, act: v, icon: x.icon || a[1] } : x)) }))} /></div></div>`}
      ${withSub && html`<div className="r2 tight"><span className="sub">${T('Humedad abajo', 'Humidity below')}</span><${Tog} on=${!!it.sub} onChange=${v => upd(b.id, o => ({ items: o.items.map((x, j) => (j === i ? { ...x, sub: v ? W('Paneles.newBlock.sub', '') : '' } : x)) }))} label=${T('Humedad abajo', 'Humidity below')} /></div>`}
    </div>`,
    )}
    <button type="button" className="btn w" onClick=${() => upd(b.id, o => ({ items: [...(o.items || []), b.type === 'shortcuts' ? { name: ['Acceso nuevo', 'New shortcut'], icon: 'star' } : { name: ['Valor nuevo', 'New value'], src: W('Paneles.newBlock.value', '') }] }))}><${Ic} n="plus" s=${16} w=${2.2} />${b.type === 'shortcuts' ? T('Agregar acceso', 'Add shortcut') : T('Agregar un valor de cualquier sensor', 'Add a value from any sensor')}</button>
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
            <div className=${cx(mode === 'edit' && 'inert')}><${Block19} b=${b} sym=${psym} toast=${setToast} onOpen=${openSym} canOpen=${canOpen} /></div>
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
      ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    </div>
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
        <${Row} icon="text" label=${T('Título', 'Title')} wide><input className="tx" value=${tname(cur.title)} onInput=${e => upd(cur.id, { title: e.target.value })} /><//>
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
          html`<div className="sec"><span>${T('Qué control', 'Which remote')}</span></div><${Drop22} wide value=${cur.ctl} groups=${ctlGroups22(psym)} onChange=${v => upd(cur.id, { ctl: v, keys: null, names: {}, icons: {} })} label=${T('Qué control', 'Which remote')} />
          <${Row} icon="eye" label=${T('Cómo se ve', 'How it looks')} wide><${Seg} value=${cur.mode || 'full'} options=${[
            ['full', T('Completo', 'Full')],
            ['keys', T('Botones', 'Buttons')],
            ['one', T('Un acceso', 'A shortcut')],
          ]} onChange=${v => upd(cur.id, { mode: v, keys: null })} label=${T('Cómo se ve', 'How it looks')} /><//>
          ${(cur.mode || 'full') === 'one' ? html`<${Row} icon="shape" label=${T('Símbolo', 'Symbol')}><${IconPick} value=${cur.icon || dev20(ctlSym20(cur, psym))[1]} onChange=${v => upd(cur.id, { icon: v })} /><//>` : html`<${KeysEd22} b=${cur} sid=${ctlSym20(cur, psym)} upd=${p => upd(cur.id, p)} />`}
          ${KIND_LIST.includes(dev20(ctlSym20(cur, psym))[3]) && html`<button type="button" className="btn w" data-nav="1" onClick=${() => openCtl22(ctlSym20(cur, psym))}><${Ic} n="design" s=${15} />${T('Editar el control', 'Edit the remote')}</button>`}`
        }
        ${
          cur.type === 'alerts' &&
          html`<${Row} icon="bell" label=${T('Cuáles', 'Which')} wide><${Seg} value=${cur.scope || 'all'} options=${[
            ['all', T('Todas', 'All')],
            ['warn', T('Avisos', 'Warnings')],
            ['crit', T('Críticas', 'Critical')],
          ]} onChange=${v => upd(cur.id, { scope: v })} label=${T('Cuáles', 'Which')} /><//><${Row} icon="marker" label=${T('Espacio', 'Space')} wide><${Drop23} wide search value=${cur.room || ''} groups=${roomGroups23()} onChange=${v => upd(cur.id, { room: v })} label=${T('Espacio', 'Space')} /><//><${Row} icon="listSel" label=${T('Hasta', 'Up to')}><${Step19} value=${cur.max || 3} onChange=${v => upd(cur.id, { max: Math.max(1, Math.min(10, v)) })} unit="" steps=${null} /><//>`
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

function keysRow22(b, toast, sid) {
  const ks = keysOf22(b, sid);
  const D = dev20(sid);
  if (!ks.length) return null;
  return html`<div className=${cx('keys20', ks.length > 4 && 'many')}>${ks.map(k => {
    const nm = keyNm22(b, k);
    return html`<button key=${k[0]} type="button" className="key20" title=${nm} onClick=${() => toast(T('Enviado', 'Sent') + ' · «' + nm + '» · ' + T(...D[2]))}><${Ic} n=${(b.icons || {})[k[0]] || k[1]} s=${19} /><span className="ell">${nm}</span></button>`;
  })}</div>`;
}

function KeysEd22({ b, sid, upd }) {
  const all = keysAll22(b, sid);
  if (!all.length) return null;
  const on = keysOf22(b, sid).map(k => k[0]);
  const setOn = ids => upd({ keys: ids });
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
      ${sel ? html`<input className="tx" value=${keyNm22(b, k)} onInput=${e => upd(o => ({ names: { ...(o.names || {}), [k[0]]: e.target.value } }))} aria-label=${T('Nombre del botón', 'Button name')} />` : html`<span className="ell sub">${keyNm22(b, k)}</span>`}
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
  QUICK22.map(q => ({ ...q, dev: (devs20().find(d => d[3] === q.dev) || [''])[0] })).filter(q => q.dev);
const keyed22 = () => {
  const all = devs20();
  const ks = d => homeModel().symbolKeys(d[0]).length;
  return (all.find(d => d[3] === 'light' && ks(d)) || all.find(ks) || [''])[0];
};
const offDev22 = () => {
  const all = devs20();
  const pw = d => (DEVKEYS20[d[3]] || []).some(k => k[0] === 'power');
  return (all.find(d => d[3] === 'light') || all.find(pw) || all[0] || [''])[0];
};

const minTx22 = m =>
  m >= 60 ? (m % 60 ? Math.floor(m / 60) + ' h ' + (m % 60) : Math.floor(m / 60) + ' h') : m + ' min';

function TimersBlock20({ b, toast }) {
  const A = useAuto20();
  const [, tick] = useState(0);
  const [other, setOther] = useState(null);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const left = t => {
    const sec = Math.max(0, Math.round((t.end - Date.now()) / 1000));
    const m = Math.floor(sec / 60);
    return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ':' + String(sec % 60).padStart(2, '0');
  };
  const startT = q => {
    autoSet(S => {
      S.timers = [...S.timers, { id: 't' + Date.now(), dev: q.dev, key: q.key, end: Date.now() + q.min * 60000 }];
    });
    toast(T(...dev20(q.dev)[2]) + ' › ' + keyName20(q.dev, q.key) + ' · ' + T('en', 'in') + ' ' + minTx22(q.min));
  };
  const quick = b.quick || quick22();
  return html`<div className="bk"><div className="bk-h"><span className="mini">${tname(b.title)}</span></div>
    ${
      A.timers.length
        ? html`<div className="card">${A.timers.map(
            t =>
              html`<div key=${t.id} className="li tmr"><span className="tile"><${Ic} n=${dev20(t.dev)[1]} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...dev20(t.dev)[2])} › ${keyName20(t.dev, t.key)}</b><span className="sub tnum">${T('en', 'in')} ${left(t)}</span></span><button type="button" className="ib sm" onClick=${() =>
                autoSet(S => {
                  S.timers = S.timers.filter(x => x.id !== t.id);
                })} title=${T('Cancelar', 'Cancel')} aria-label=${T('Cancelar', 'Cancel')}><${Ic} n="close" s=${15} w=${2} /></button></div>`,
          )}</div>`
        : null
    }
    <div className="tq-chips">${quick.map((q, i) => html`<button key=${i} type="button" className="tq-chip" onClick=${() => startT(q)} title=${T(...dev20(q.dev)[2]) + ' › ' + keyName20(q.dev, q.key)}><${Ic} n=${dev20(q.dev)[1]} s=${15} /><span><b>${minTx22(q.min)}</b><small className="ell">${keyName20(q.dev, q.key)}</small></span></button>`)}${b.other !== false && html`<button type="button" className=${cx('tq-chip more', other && 'on')} onClick=${() => setOther(other ? null : { dev: 'ac', key: 'off', min: 30 })} title=${T('Otro', 'Other')}><${Ic} n="plus" s=${15} w=${2.2} /><span><b>${T('Otro', 'Other')}</b></span></button>`}</div>
    ${
      other &&
      html`<div className="tq-new">
      <${Drop22} value=${other.dev} groups=${devOpts22()} onChange=${v => setOther({ ...other, dev: v, key: 'off' })} label=${T('Aparato', 'Device')} />
      <div className="tq-2"><${Drop22} compact value=${other.key} groups=${keyOpts22(other.dev)} onChange=${v => setOther({ ...other, key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${other.min} onChange=${v => setOther({ ...other, min: Math.max(1, v) })} unit="min" steps=${DUR_STEPS} /></div>
      <div className="foot19"><button type="button" className="btn" onClick=${() => setOther(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" onClick=${() => {
        startT(other);
        setOther(null);
      }}><${Ic} n="play" s=${14} />${T('Empezar', 'Start')}</button></div>
    </div>`
    }
  </div>`;
}

function TimersEd22({ b, upd }) {
  const quick = b.quick || quick22();
  const setQ = (i, p) => upd({ quick: quick.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  return html`<div className="sec"><span>${T('Atajos', 'Shortcuts')} · ${quick.length}</span></div>
    <div className="col" style=${{ gap: 8 }}>${quick.map(
      (q, i) => html`<div key=${i} className="tq-ed">
      <div className="tq-2"><${Drop22} value=${q.dev} groups=${devOpts22()} onChange=${v => setQ(i, { dev: v, key: 'off' })} label=${T('Aparato', 'Device')} /><button type="button" className="ib sm danger" onClick=${() => upd({ quick: quick.filter((x, j) => j !== i) })} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>
      <div className="tq-2"><${Drop22} compact value=${q.key} groups=${keyOpts22(q.dev)} onChange=${v => setQ(i, { key: v })} label=${T('Qué hace', 'What it does')} /><${Step19} value=${q.min} onChange=${v => setQ(i, { min: Math.max(1, v) })} unit="min" steps=${DUR_STEPS} /></div>
    </div>`,
    )}</div>
    <button type="button" className="btn w" onClick=${() => upd({ quick: [...quick, { dev: offDev22(), key: 'off', min: 15 }] })}><${Ic} n="plus" s=${15} w=${2.2} />${T('Agregar atajo', 'Add a shortcut')}</button>
    <${Row} icon="plus" label=${T('Botón «Otro»', '«Other» button')}><span></span><${Tog} on=${b.other !== false} onChange=${v => upd({ other: v })} label=${T('Botón «Otro»', '«Other» button')} /><//>`;
}

function AutosBlock20({ b, toast }) {
  const A = useAuto20();
  const [run, setRun] = useState(null);
  useEffect(() => {
    if (!run) return;
    if (run.i >= run.steps.length) {
      const t = setTimeout(() => setRun(null), 2200);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setRun(r => r && { ...r, i: r.i + 1 }), 700);
    return () => clearTimeout(t);
  }, [run && run.i, run && run.id]);
  const start = u => {
    setRun({ id: u.id, i: 0, steps: flat23(u.acts) });
    autoSet(S => {
      S.list = S.list.map(x => (x.id === u.id ? { ...x, runs: [[T('ahora', 'now'), 'ok'], ...x.runs] } : x));
    });
  };
  const list = A.list.filter(u => u.star);
  return html`<div className="bk"><div className="bk-h"><span className="mini">${tname(b.title)}</span></div><div className="card">${
    list.length
      ? list.map(u => {
          const r = run && run.id === u.id ? run : null;
          return html`<div key=${u.id} className="li aurow">
      <button type="button" className=${cx('aurun', r && 'on')} disabled=${!!run || !u.acts.length} onClick=${() => start(u)} title=${T('Correr ahora', 'Run now')} aria-label=${T('Correr', 'Run') + ' ' + nmOf(u)}><${Ic} n=${r ? (r.i >= r.steps.length ? 'check' : 'sync') : 'play'} s=${15} w=${r ? 2.4 : 2} /></button>
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${nmOf(u)}</b>${r ? html`<span className="sub ell au-prog">${r.i >= r.steps.length ? T('Listo', 'Done') + ' ✓' : r.i + 1 + '/' + r.steps.length + ' · ' + r.steps[r.i]}</span>` : html`<span className="sub ell">${u.when.map(trigText20).join(' · ') || T('Sólo con este botón', 'Only with this button')}</span>`}</span>
      <${Tog} on=${u.on} onChange=${v =>
        autoSet(S => {
          S.list = S.list.map(x => (x.id === u.id ? { ...x, on: v } : x));
        })} label=${u.on ? T('Activa · tocá para pausarla', 'Active · tap to pause it') : T('En pausa · tocá para activarla', 'Paused · tap to resume it')} />
    </div>`;
        })
      : html`<div className="li"><i className="led off"></i><span className="sub">${T('Ninguna en Ahora', 'None in Now')}</span><span></span></div>`
  }</div></div>`;
}

function AutosEd22({ b, upd }) {
  const A = useAuto20();
  return html`<div className="sec"><span>${T('En Ahora', 'In Now')} · ${A.list.filter(u => u.star).length}/${A.list.length}</span></div>
    <div className="card">${A.list.map(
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

const heroDrag24 = (b, set) => e => {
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
  set({ pos: at(e) });
  const mv = ev => set({ pos: at(ev) });
  const end = () => {
    el.removeEventListener('pointermove', mv);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
  };
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
};
