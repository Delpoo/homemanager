function LineChart({ series, labels, height = 170, fmt = v => v, band, yMin, yMax, unit = '' }) {
  const [hover, setHover] = useState(null);
  const W = 360,
    H = height,
    L = 36,
    R = 8,
    Tp = 10,
    B = 22;
  const all = series.flatMap(s => s.values);
  let lo = yMin ?? Math.min(...all),
    hi = yMax ?? Math.max(...all);
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.08;
  if (yMin == null) lo -= pad;
  if (yMax == null) hi += pad;
  const n = labels.length;
  const X = i => L + (i * (W - L - R)) / (n - 1),
    Y = v => Tp + (H - Tp - B) * (1 - (v - lo) / (hi - lo));
  const ticks = [0, 1, 2, 3].map(k => lo + ((hi - lo) * k) / 3);
  const path = vals => vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((x - L) / (W - L - R)) * (n - 1));
    setHover(i >= 0 && i < n ? i : null);
  };
  const every = Math.ceil(n / 6);
  return html`<div className="chart">
    <svg viewBox=${`0 0 ${W} ${H}`} onMouseMove=${onMove} onMouseLeave=${() => setHover(null)} role="img" aria-label=${T('Gráfico', 'Chart')}>
      ${band && html`<rect x=${L} y=${Y(band[1])} width=${W - L - R} height=${Y(band[0]) - Y(band[1])} fill="var(--band)"></rect>`}
      ${ticks.map((t, k) => html`<g key=${k}><line x1=${L} x2=${W - R} y1=${Y(t)} y2=${Y(t)} stroke="var(--grid)" strokeWidth="1"></line><text x=${L - 6} y=${Y(t) + 3.5} textAnchor="end" className="ax">${fmt(t)}</text></g>`)}
      ${labels.map((l, i) => i % every === 0 && html`<text key=${i} x=${X(i)} y=${H - 6} textAnchor="middle" className="ax">${l}</text>`)}
      ${series.map((s, k) => html`<g key=${k}>${s.area && html`<path d=${path(s.values) + `L${X(n - 1)},${Y(lo)}L${X(0)},${Y(lo)}Z`} fill=${s.color} opacity="0.14"></path>`}<path d=${path(s.values)} fill="none" stroke=${s.color} strokeWidth=${s.width || 2} strokeDasharray=${s.dash || ''} strokeLinejoin="round"></path></g>`)}
      ${hover != null && html`<g><line x1=${X(hover)} x2=${X(hover)} y1=${Tp} y2=${H - B} stroke="var(--ink-soft)" strokeDasharray="3 3"></line>${series.map((s, k) => html`<circle key=${k} cx=${X(hover)} cy=${Y(s.values[hover])} r="4" fill=${s.color} stroke="#fff" strokeWidth="2"></circle>`)}</g>`}
    </svg>
    ${hover != null && html`<div className="chart-tip" style=${{ left: `${(X(hover) / W) * 100}%` }}><b>${labels[hover]}</b>${series.map((s, k) => html`<span key=${k}><i style=${{ background: s.color }}></i>${s.name ? s.name + ' ' : ''}${fmt(s.values[hover])}${unit}</span>`)}</div>`}
  </div>`;
}

const CHANNELS = W('CHANNELS', []);

function energySeries(period) {
  const n = period === 'day' ? 24 : period === 'week' ? 7 : 30;
  const mult = period === 'day' ? 1 : 9;
  const by = {};
  for (const [id, , , , [base, amp, ph, seed]] of CHANNELS)
    by[id] = wave(n, base * mult, amp * mult * 0.6, ph, amp * mult * 0.5, seed + n).map(v =>
      Math.max(0.02, +v.toFixed(2)),
    );
  by.total = Array.from({ length: n }, (_, i) => +CHANNELS.reduce((sum, [id]) => sum + by[id][i], 0).toFixed(2));
  return by;
}

const nf = (v, d = 1) =>
  v.toLocaleString(LANG === 'en' ? 'en-US' : 'es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });

function EnergyScreen() {
  const [ch, setCh] = useState('total');
  const [period, setPeriod] = useState('day');
  const data = useMemo(() => energySeries(period), [period]);
  const labels = period === 'day' ? HOURS : period === 'week' ? DAYS7() : DAYS30;
  const series = data[ch];
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const totalPeriod = sum(data.total);
  const now = data.total[data.total.length - 1];
  const color = ch === 'total' ? '#4F7A5A' : CHANNELS.find(c => c[0] === ch)[2];
  const peakI = series.indexOf(Math.max(...series));
  const unit = period === 'day' ? ' kW' : ' kWh';
  const ranking = CHANNELS.map(([id, n, c, icon]) => ({ id, n, c, icon, v: sum(data[id]) })).sort((a, b) => b.v - a.v);
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Consumo ahora', 'Using now')}</span><b className="big">${nf(now, 2)}<small> kW</small></b><span className="delta up"><${Ic} n="arrowUp" s=${12} w=${2.4} />${W('EnergyScreen.delta', '')}</span></div>
      <div className="kpis"><div><span className="sub">${period === 'day' ? T('Hoy', 'Today') : period === 'week' ? T('7 días', '7 days') : T('30 días', '30 days')}</span><b>${nf(totalPeriod * (period === 'day' ? 1 : 1), 1)} kWh</b></div><div><span className="sub">${T('Pico', 'Peak')}</span><b>${nf(Math.max(...data.total), 2)}${unit}</b></div></div>
    </div>
    <div className="row wrap" style=${{ gap: 6 }}>
      <button type="button" className=${cx('chan', ch === 'total' && 'on')} onClick=${() => setCh('total')}><i style=${{ background: '#4F7A5A' }}></i>${T('Total', 'Total')}</button>
      ${CHANNELS.map(([id, n, c]) => html`<button key=${id} type="button" className=${cx('chan', ch === id && 'on')} onClick=${() => setCh(id)}><i style=${{ background: c }}></i>${T(...n)}</button>`)}
    </div>
    <div className="row" style=${{ justifyContent: 'space-between', alignItems: 'center' }}>
      <b style=${{ fontSize: 14, fontWeight: 500 }}>${ch === 'total' ? T('Toda la casa', 'Whole home') : T(...CHANNELS.find(c => c[0] === ch)[1])}</b>
      <${Seg} small=${true} value=${period} options=${[
        ['day', T('Hoy', 'Today')],
        ['week', T('7 días', '7 days')],
        ['month', T('30 días', '30 days')],
      ]} onChange=${setPeriod} label=${T('Período', 'Period')} />
    </div>
    <${LineChart} series=${[{ values: series, color, area: true, name: '' }]} labels=${labels} fmt=${v => nf(v, period === 'day' ? 1 : 0)} unit=${unit} yMin=${0} />
    <span className="sub">${T('Máximo', 'Highest')}: ${nf(series[peakI], 2)}${unit} · ${labels[peakI]}</span>
    <div className="sec"><span>${T('Quién consume más', 'Who uses the most')}</span></div>
    <div className="col" style=${{ gap: 6 }}>
      ${ranking.map(
        r => html`<button key=${r.id} type="button" className=${cx('rank', ch === r.id && 'on')} onClick=${() => setCh(r.id)}>
        <span className="tile" style=${{ color: r.c }}><${Ic} n=${r.icon} s=${16} /></span>
        <span className="col" style=${{ gap: 3, minWidth: 0 }}><span className="row" style=${{ justifyContent: 'space-between' }}><span>${T(...r.n)}</span><b>${nf(r.v, 1)} kWh</b></span><span className="rbar"><i style=${{ width: `${(r.v / ranking[0].v) * 100}%`, background: r.c }}></i></span></span>
        <span className="sub" style=${{ minWidth: 36, textAlign: 'right' }}>${Math.round((r.v / totalPeriod) * 100)} %</span>
      </button>`,
      )}
    </div>
  </div>`;
}

function AcScreen({ st, set }) {
  const temps = useMemo(() => wave(24, 25, 2.2, 3.5, 0.6, 7), []);
  const pct = ((st.set - 16) / 14) * 100;
  const MODES = [
    ['cool', 'snow', ['Frío', 'Cool']],
    ['heat', 'fire', ['Calor', 'Heat']],
    ['dry', 'water', ['Seco', 'Dry']],
    ['fan', 'fan', ['Ventilador', 'Fan']],
    ['auto', 'autoMode', ['Auto', 'Auto']],
  ];
  return html`<div className="dev">
    <div className="row" style=${{ justifyContent: 'space-between', alignItems: 'center' }}>
      <span className=${cx('state', st.on && 'on')}>${st.on ? T('Enfriando', 'Cooling') : T('Apagado', 'Off')}</span>
      <span className="sub"><${Ic} n="thermo" s=${14} /> ${W('AcScreen.temp', '')} · <${Ic} n="water" s=${14} /> ${W('AcScreen.humidity', '')}</span>
    </div>
    <div className="dial-wrap">
      <button type="button" className="dial-btn" onClick=${() => set({ set: Math.max(16, st.set - 1) })} aria-label=${T('Bajar', 'Lower')}><${Ic} n="minus" s=${24} w=${2.4} /></button>
      <div className="dial" style=${{ background: `conic-gradient(from -135deg, ${st.on ? '#3F7FBF' : '#C9D0C6'} ${pct * 0.75}%, #E8ECE6 0 75%, transparent 0)` }}><div><span className="sub">${T('Objetivo', 'Target')}</span><b>${st.set}°</b></div></div>
      <button type="button" className="dial-btn" onClick=${() => set({ set: Math.min(30, st.set + 1) })} aria-label=${T('Subir', 'Raise')}><${Ic} n="plus" s=${24} w=${2.4} /></button>
    </div>
    <div className="modes">${MODES.map(([m, i, n]) => html`<button key=${m} type="button" className=${cx('mode', st.mode === m && 'on')} onClick=${() => set({ mode: m, on: true })}><${Ic} n=${i} s=${20} /><span>${T(...n)}</span></button>`)}</div>
    <div className="r2"><${Ic} n="fan" s=${17} c="#5F6E66" /><span>${T('Ventilador', 'Fan')}</span><${Seg} small=${true} value=${st.fan} options=${[
      ['auto', 'Auto'],
      ['1', '1'],
      ['2', '2'],
      ['3', '3'],
    ]} onChange=${v => set({ fan: v })} label=${T('Ventilador', 'Fan')} /><span></span></div>
    <div className="r2"><${Ic} n="sync" s=${17} c="#5F6E66" /><span>${T('Oscilar', 'Swing')}</span><${Tog} on=${st.swing} onChange=${v => set({ swing: v })} label=${T('Oscilar', 'Swing')} /><span></span></div>
    <button type="button" className=${cx('powerbig', st.on && 'on')} onClick=${() => set({ on: !st.on })}><${Ic} n="power" s=${20} w=${2.2} />${st.on ? T('Apagar', 'Turn off') : T('Encender', 'Turn on')}</button>
    <div className="sec"><span>${W('AcScreen.chartTitle', '')}</span></div>
    <${LineChart} series=${[
      { values: temps, color: '#D98B1F', name: T('Ambiente', 'Room') },
      {
        values: temps.map((_, i) => (i > 13 && i < 23 ? st.set : 30)),
        color: '#3F7FBF',
        dash: '5 4',
        name: T('Objetivo', 'Target'),
      },
    ]} labels=${HOURS} fmt=${v => nf(v, 0) + '°'} height=${150} />
  </div>`;
}

function LightScreen({ st, set }) {
  const scenes = [
    ['read', ['Lectura', 'Reading'], 100, 4200],
    ['relax', ['Relax', 'Relax'], 45, 2700],
    ['night', ['Noche', 'Night'], 10, 2200],
  ];
  const warm = 1 - (st.ct - 2200) / (6500 - 2200);
  return html`<div className="dev">
    <button type="button" className=${cx('lamp', st.on && 'on')} onClick=${() => set({ on: !st.on })} style=${{ '--glow': `rgba(255, ${Math.round(170 + 60 * (1 - warm))}, ${Math.round(80 + 150 * (1 - warm))}, ${st.on ? 0.25 + st.bri / 200 : 0})` }}><${Ic} n="bulb" s=${44} w=${1.6} /><b>${st.on ? `${st.bri} %` : T('Apagada', 'Off')}</b></button>
    <div className="col" style=${{ gap: 4 }}><span className="sub">${T('Brillo', 'Brightness')}</span><input type="range" className="bigrange" min="1" max="100" value=${st.bri} onChange=${e => set({ bri: +e.target.value, on: true })} aria-label=${T('Brillo', 'Brightness')} /></div>
    <div className="col" style=${{ gap: 4 }}><span className="sub">${T('Tono', 'Tone')} · ${st.ct} K</span><input type="range" className="bigrange ct" min="2200" max="6500" step="100" value=${st.ct} onChange=${e => set({ ct: +e.target.value, on: true })} aria-label=${T('Tono', 'Tone')} /></div>
    <div className="sec"><span>${T('Escenas', 'Scenes')}</span></div>
    <div className="modes three">${scenes.map(([id, n, b, k]) => html`<button key=${id} type="button" className=${cx('mode', st.bri === b && st.ct === k && 'on')} onClick=${() => set({ on: true, bri: b, ct: k })}><${Ic} n=${id === 'night' ? 'moon' : id === 'read' ? 'sun' : 'bulb'} s=${20} /><span>${T(...n)}</span></button>`)}</div>
    <div className="r2"><${Ic} n="flash" s=${17} c="#5F6E66" /><span>${T('Consumo hoy', 'Used today')}</span><b>${W('LightScreen.today', '')}</b><span></span></div>
  </div>`;
}

function CurtainScreen({ st, set }) {
  const open = st.pos;
  return html`<div className="dev">
    <div className="window"><div className="sky"></div><span className="panel-l" style=${{ width: `${50 - open / 2}%` }}></span><span className="panel-r" style=${{ width: `${50 - open / 2}%` }}></span><b>${open} % ${T('abierta', 'open')}</b></div>
    <input type="range" className="bigrange" min="0" max="100" value=${open} onChange=${e => set({ pos: +e.target.value })} aria-label=${T('Posición', 'Position')} />
    <div className="modes three">
      <button type="button" className="mode" onClick=${() => set({ pos: 100 })}><${Ic} n="open" s=${22} w=${2.2} /><span>${T('Abrir', 'Open')}</span></button>
      <button type="button" className="mode" onClick=${() => set({})}><${Ic} n="stop" s=${20} w=${2} /><span>${T('Detener', 'Stop')}</span></button>
      <button type="button" className="mode" onClick=${() => set({ pos: 0 })}><${Ic} n="closeArr" s=${22} w=${2.2} /><span>${T('Cerrar', 'Close')}</span></button>
    </div>
    <div className="row" style=${{ gap: 6 }}>${[0, 25, 50, 75, 100].map(p => html`<button key=${p} type="button" className=${cx('chan', open === p && 'on')} onClick=${() => set({ pos: p })}>${p} %</button>`)}</div>
    <div className="card pad row" style=${{ gap: 10, alignItems: 'center' }}><${Ic} n="clock" s=${18} c="#5F6E66" /><span className="col"><b style=${{ fontWeight: 500 }}>${W('CurtainScreen.auto', '')}</b><span className="sub">${W('CurtainScreen.autoName', '')}</span></span></div>
  </div>`;
}

function TvScreen({ st, set }) {
  const hours = useMemo(
    () =>
      wave(24, 0.35, 0.45, 2.2, 0.25, 17).map((v, i) =>
        i > 18 || i < 1 ? Math.min(1, Math.max(0.55, v + 0.5)) : Math.max(0, Math.min(1, v - 0.15)),
      ),
    [],
  );
  const SRC = W('TvScreen.sources', []);
  return html`<div className="dev">
    <div className="hero"><div className="col"><span className="sub">${T('Ahora', 'Now')}</span><b className="big" style=${{ fontSize: 28 }}>${st.on ? SRC[st.src] : T('Apagada', 'Off')}</b><span className=${cx('state', st.on && 'on')}>${st.on ? T('Prendida', 'On') : T('Apagada', 'Off')} · ${T('volumen', 'volume')} ${st.vol}</span></div><div className="kpis"><div><span className="sub">${T('Hoy', 'Today')}</span><b>${W('TvScreen.today', '')}</b></div><div><span className="sub">${T('Consumo', 'Power')}</span><b>${W('TvScreen.power', '')}</b></div></div></div>
    <div className="sec"><span>${T('Entrada', 'Input')}</span></div>
    <div className="modes four">${SRC.map((n, i) => html`<button key=${n} type="button" className=${cx('mode', st.src === i && 'on')} onClick=${() => set({ src: i, on: true })}><${Ic} n=${i === 0 ? 'tv' : i === 3 ? 'apps' : 'input'} s=${18} /><span>${n}</span></button>`)}</div>
    <div className="sec"><span>${T('Prendida · 24 h', 'On · 24 h')}</span></div>
    <${LineChart} series=${[{ values: hours, color: '#8E6FD8', area: true, name: '' }]} labels=${HOURS} fmt=${v => nf(v * 60, 0) + ' min'} yMin=${0} yMax=${1} height=${120} />
  </div>`;
}

const USO_S = {};

const LIVE0 = () => ({
  ac: { on: true, mode: 'cool', set: 24, fan: 'auto', swing: false },
  light: { on: true, bri: 70, ct: 3000 },
  cover: { pos: 60 },
  tv: { on: true, vol: 18, ch: 7, src: 1, mute: false },
  robot: { cleaning: true, bat: 64, suction: 'std', rooms: W('Uso.robotRooms', '') },
});

const typeOf = id => (homeModel().symbol(id) || {}).type || '';

const liveOf = id => homeModel().live(id, LIVE0()[typeOf(id)] || {});

const setLiveOf = id => p => {
  liveOf(id);
  homeModel().setLive(id, p);
};

const nowLive = () => ({
  of: liveOf,
  ac: liveOf(symbolOfType('ac')),
  light: liveOf(symbolOfType('light')),
  cur: liveOf(symbolOfType('cover')),
  tv: liveOf(symbolOfType('tv')),
  robot: liveOf(symbolOfType('robot')),
});

function useLives(ids) {
  const [, force] = useState(0);
  const key = ids.join(' ');
  useEffect(() => {
    const f = () => force(x => x + 1);
    const offs = ids.map(id => homeModel().subscribe('live:' + id, f));
    return () => offs.forEach(off => off());
  }, [key]);
}

const USO_CTL = ['ac', 'light', 'tv', 'cover', 'robot'];

const ctlOf = id => {
  const s = homeModel().symbol(id);
  return s && (s.controls.length || s.entities.length) && USO_CTL.includes(s.type) ? s.type : '';
};

const USO_COLOR = { ...KIND_COLOR, energy: '#E89A2C', fridge: '#3FA3C9', door: '#9B6DFF', climate: '#2FB5A5' };

const colorOf = id => {
  const s = homeModel().symbol(id);
  return (s && s.look.color) || USO_COLOR[s ? s.type : ''];
};

function UsoControl({ id, kind, toast }) {
  const S = useStore();
  const [, force] = useState(0);
  const mine = !!S.s && S.s.id === id;
  if (!mine && !USO_S[id]) USO_S[id] = makeInit(kind, id);
  const st = mine ? S.s : USO_S[id];
  const set = mine
    ? storeSet
    : p => {
        USO_S[id] = { ...USO_S[id], ...(typeof p === 'function' ? p(USO_S[id]) : p) };
        force(x => x + 1);
      };
  READ = readOf(kind, id);
  return html`<div className="usebody"><${ControlBody} s=${st} set=${set} helpBtn=${true} mode="use" onSend=${(c, t) => toast(t === '@inactive' ? T(`«${ctlName(c)}» todavía no tiene su botón aprendido.`, `«${ctlName(c)}» has no learned button yet.`) : t === '@open' ? T('Ya está abierto', 'Already open') : t === '@power' ? T('Prende o apaga', 'Turns on or off') : ctlName(c) + ' · ' + T('envía', 'sends') + ' «' + t + '»')} /></div>`;
}

function RobotScreen({ st, set, toast }) {
  const ROOMS = W('RobotScreen.rooms', []);
  const say = t => toast(T('Envía', 'Sends') + ' «' + t + '»');
  const SUC = [
    ['quiet', T('Silencio', 'Quiet')],
    ['std', T('Normal', 'Standard')],
    ['turbo', 'Turbo'],
    ['max', T('Máx.', 'Max')],
  ];
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Estado', 'State')}</span><b className="big" style=${{ fontSize: 28 }}>${st.cleaning ? T('Limpiando', 'Cleaning') : T('En la base', 'Docked')}</b><span className=${cx('state', st.cleaning && 'on')}>${st.cleaning ? W('RobotScreen.where', '') : T('Cargando', 'Charging')}</span></div>
      <div className="batt" style=${{ background: `conic-gradient(${st.bat < 20 ? '#D0453A' : st.bat < 40 ? '#D98B1F' : '#3F8F5F'} ${st.bat}%, #E3E7E1 0)` }}><div><${Ic} n="battery" s=${16} /><b>${st.bat} %</b></div></div>
    </div>
    <div className="remote light">
      <div className="rm-row" style=${{ justifyContent: 'center', gap: 10 }}>
        <${Ctl} c=${ROBOT_CTLS.clean} v=${st.cleaning} onV=${u => set({ cleaning: typeof u === 'function' ? u(st.cleaning) : u })} place="panel" onSend=${say} />
        <${Ctl} c=${ROBOT_CTLS.dock} v=${null} onV=${() => {}} place="panel" onSend=${t => {
          set({ cleaning: false });
          say(t);
        }} />
      </div>
      <div className="rm-row" style=${{ justifyContent: 'center', gap: 10 }}><${Ctl} c=${ROBOT_CTLS.spot} v=${null} onV=${() => {}} place="panel" onSend=${say} /><${Ctl} c=${ROBOT_CTLS.locate} v=${null} onV=${() => {}} place="panel" onSend=${say} /></div>
    </div>
    <div className="sec"><span>${T('Ambientes a limpiar', 'Rooms to clean')}</span></div>
    <div className="rooms">${ROOMS.map(([id, n, w, h, x, y]) => html`<button key=${id} type="button" className=${cx('room-b', st.rooms.includes(id) && 'on')} style=${{ gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` }} onClick=${() => set({ rooms: st.rooms.includes(id) ? st.rooms.filter(r => r !== id) : [...st.rooms, id] })} aria-pressed=${st.rooms.includes(id)}>${T(...n)}${st.rooms.includes(id) && html`<${Ic} n="check" s=${14} w=${2.4} />`}</button>`)}</div>
    <div className="r2"><${Ic} n="wind" s=${17} c="#5F6E66" /><span>${T('Succión', 'Suction')}</span><${Seg} small=${true} value=${st.suction} options=${SUC} onChange=${x => set({ suction: x })} label=${T('Succión', 'Suction')} /><span></span></div>
    <div className="r2"><${Ic} n="clock" s=${17} c="#5F6E66" /><span>${T('Última limpieza', 'Last clean')}</span><span className="sub">${W('RobotScreen.lastClean', '')}</span><span></span></div>
  </div>`;
}

function ClimateScreen() {
  const [range, setRange] = useState('24h');
  const n = range === '24h' ? 24 : 7;
  const temp = useMemo(() => wave(n, 21.5, 1.6, 4, 0.6, n + 3), [n]);
  const hum = useMemo(() => wave(n, 50, 6, 1, 3, n + 9), [n]);
  const labels = range === '24h' ? HOURS : DAYS7();
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Temperatura', 'Temperature')}</span><b className="big">${W('ClimateScreen.temp', '')}<small>°C</small></b><span className="state on">${T('Confortable', 'Comfortable')}</span></div>
      <div className="kpis"><div><span className="sub">${T('Humedad', 'Humidity')}</span><b>${W('ClimateScreen.humidity', '')}</b></div><div><span className="sub">${T('Hoy', 'Today')}</span><b>${W('ClimateScreen.range', '')}</b></div></div>
    </div>
    <div className="row" style=${{ justifyContent: 'flex-end' }}><${Seg} small=${true} value=${range} options=${[
      ['24h', '24 h'],
      ['7d', T('7 días', '7 days')],
    ]} onChange=${setRange} label=${T('Período', 'Period')} /></div>
    <${LineChart} series=${[{ values: temp, color: '#D98B1F', area: true, name: '' }]} labels=${labels} fmt=${v => nf(v, 1) + '°'} band=${[20, 24]} height=${160} />
    <span className="sub"><i className="bandkey"></i>${W('ClimateScreen.band', '')}</span>
    <div className="sec"><span>${T('Humedad', 'Humidity')}</span></div>
    <${LineChart} series=${[{ values: hum, color: '#3F7FBF', area: true, name: '' }]} labels=${labels} fmt=${v => nf(v, 0) + '%'} height=${120} />
    <div className="r2"><${Ic} n="battery" s=${17} c="#5F6E66" /><span>${T('Batería', 'Battery')}</span><b>${W('ClimateScreen.battery', '')}</b><span></span></div>
  </div>`;
}

function DoorScreen({ id, toast }) {
  const opens = [
    [7.2, 7.4],
    [8.1, 8.15],
    [9.5, 9.7],
    [12.3, 12.4],
    [13.1, 13.3],
    [15, 15.05],
    [17.5, 17.8],
    [18.2, 18.3],
    [18.5, 18.7],
  ];
  return html`<div className="dev">
    <div className="hero alert"><div className="col"><span className="sub">${(homeModel().symbol(id) || {}).name || ''}</span><b className="big">${T('Abierta', 'Open')}</b><span className="sub">${W('DoorScreen.since', '')}</span></div><span className="halo-mini"></span></div>
    <div className="card pad col" style=${{ gap: 8, borderColor: '#F0C98A', background: '#FFF7EA' }}>
      <span className="row" style=${{ gap: 8, alignItems: 'center' }}><${Ic} n="warn" s=${18} c="#D98B1F" w=${2} /><b style=${{ fontWeight: 500 }}>${W('DoorScreen.alert', '')}</b><span className="chip-live" style=${{ background: '#D98B1F' }}>${T('Aviso', 'Warning')}</span></span>
      <div className="row" style=${{ gap: 6 }}><button type="button" className="btn" onClick=${() => toast(T('Silenciada por 1 hora.', 'Muted for 1 hour.'))}><${Ic} n="bell" s=${16} />${T('Silenciar 1 h', 'Mute 1 h')}</button><button type="button" className="btn" onClick=${() => toast(T('Abre la alerta en la ficha.', 'Opens the alert in the sheet.'))}><${Ic} n="pencil" s=${16} />${T('Editar alerta', 'Edit alert')}</button></div>
    </div>
    <div className="sec"><span>${W('DoorScreen.opensToday', '')}</span></div>
    <div className="timeline">${opens.map(([a, b], i) => html`<i key=${i} style=${{ left: `${(a / 24) * 100}%`, width: `${Math.max(0.6, ((b - a) / 24) * 100)}%` }} title=${`${Math.floor(a)}:${String(Math.round((a % 1) * 60)).padStart(2, '0')}`}></i>`)}<b style=${{ left: `${(18.75 / 24) * 100}%` }}></b></div>
    <div className="row sub" style=${{ justifyContent: 'space-between', fontSize: 11 }}><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
    <div className="r2"><${Ic} n="battery" s=${17} c="#5F6E66" /><span>${T('Batería', 'Battery')}</span><b>${W('DoorScreen.battery', '')}</b><span></span></div>
  </div>`;
}

function FridgeScreen() {
  const p = useMemo(() => wave(24, 0.09, 0.05, 2, 0.06, 31).map(v => Math.max(0.01, v)), []);
  return html`<div className="dev">
    <div className="hero"><div className="col"><span className="sub">${T('Consumo ahora', 'Using now')}</span><b className="big">${W('FridgeScreen.now', '')}<small> W</small></b><span className="state on">${T('Compresor andando', 'Compressor running')}</span></div><div className="kpis"><div><span className="sub">${T('Hoy', 'Today')}</span><b>${W('FridgeScreen.today', '')}</b></div><div><span className="sub">${T('Adentro', 'Inside')}</span><b>${W('FridgeScreen.inside', '')}</b></div></div></div>
    <div className="sec"><span>${T('Consumo · 24 h', 'Power · 24 h')}</span></div>
    <${LineChart} series=${[{ values: p, color: '#D98B1F', area: true, name: '' }]} labels=${HOURS} fmt=${v => nf(v, 2)} unit=" kW" yMin=${0} height=${150} />
  </div>`;
}

function Uso() {
  const [sel, setSel] = useState('');
  const [toastMsg, setToast] = useState('');
  const [ptab, setPtab] = useState('screen');
  const [map, setMap] = useState(false);
  useLives(uDev().map(d => d.id));

  const [zoom, setZoom] = useState({ room: '', k: 1 });
  const [layOff, setLayOff] = useState({});
  const [layOpen, setLayOpen] = useState(false);
  const N = useNow();
  const stageRef = useRef(null);
  const [box, setBox] = useState([0, 0]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setBox([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pv = id => {
    const L = liveOf(id),
      set = setLiveOf(id);
    const f = (u, o) => (typeof u === 'function' ? u(o) : u);
    return (
      {
        ac: [L.set, u => set(o => ({ on: true, set: f(u, o.set) }))],
        light: [L.bri, u => set(o => ({ on: true, bri: Math.max(0, f(u, o.bri)) }))],
        cover: [L.pos, u => set(o => ({ pos: f(u, o.pos) }))],
        tv: [L.vol, u => set(o => ({ vol: f(u, o.vol) }))],
        robot: [L.cleaning, u => set(o => ({ cleaning: f(u, o.cleaning) }))],
      }[typeOf(id)] || [L.v ?? 0, u => set(o => ({ v: f(u, o.v ?? 0) }))]
    );
  };
  const holdTimer = useRef(null);
  const held = useRef(false);
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const dev = uDev().find(d => d.id === sel);
  const devLive = dev ? liveOf(dev.id) : null;
  const devSet = dev ? setLiveOf(dev.id) : null;
  const tag = d => {
    const L = liveOf(d.id);
    return {
      ac: () => (L.on ? `${String(L.set).replace('.', LANG === 'es' ? ',' : '.')}°` : T('Apagado', 'Off')),
      light: () => (L.on ? `${L.bri} %` : T('Apagada', 'Off')),
      energy: () => W('Uso.meter', ''),
      fridge: () => W('Uso.fridge', ''),
      door: () => T('Abierta', 'Open'),
      climate: () => W('Uso.sensor', ''),
      cover: () => `${L.pos} %`,
      tv: () => (L.on ? W('TvScreen.sources', [])[L.src] : T('Apagada', 'Off')),
      robot: () => `${L.bat} %`,
    }[d.kind]?.();
  };
  const openCtl = d => {
    setSel(d.id);
    setPtab(ctlOf(d.id) ? 'control' : 'screen');
    if (!ctlOf(d.id))
      setToast(
        T('Este aparato no tiene control: muestra su pantalla.', 'This device has no control: it shows its screen.'),
      );
  };
  const down = d => () => {
    held.current = false;
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      held.current = true;
      openCtl(d);
    }, 550);
  };
  const tap = d => {
    setSel(d.id);
    setPtab('screen');
  };
  const upFn = d => () => {
    clearTimeout(holdTimer.current);
    if (!held.current) tap(d);
  };
  const animOf = d => {
    const L = liveOf(d.id);
    return GS.anim !== 'all'
      ? ''
      : d.kind === 'ac' && L.on
        ? 'a-waves'
        : d.kind === 'tv' && L.on
          ? 'a-glow'
          : d.kind === 'robot' && L.cleaning
            ? 'a-spin'
            : '';
  };

  const [S0, TX, TY] = (() => {
    const [W, H] = box;
    if (!W || !H) return [1, 0, 0];
    let cx0 = W / 2,
      cy0 = H / 2,
      S = zoom.k;
    if (zoom.room) {
      const r = rooms3().find(x => x[0] === zoom.room)[2];
      S = Math.min(W / (r[2] + 140), H / (r[3] + 140), 2.4) * zoom.k;
      cx0 = r[0] + r[2] / 2;
      cy0 = r[1] + r[3] / 2;
    }
    return [S, W / 2 - cx0 * S, H / 2 - cy0 * S];
  })();
  const tf = box[0] ? `translate(${TX.toFixed(1)}px, ${TY.toFixed(1)}px) scale(${S0.toFixed(3)})` : 'none';

  const [chipMin, setChipMin] = useState(false);
  const zk = f => setZoom(z => ({ ...z, k: Math.max(0.6, Math.min(3, Number((z.k * f).toFixed(3)))) }));
  const hidden = id => !!layOff[layerOf19()[id]];
  const anyOff = LAYERS.some(([k]) => layOff[k]);
  const roomName = zoom.room ? T(...rooms3().find(r => r[0] === zoom.room)[1]) : T('Casa entera', 'Whole home');
  useEffect(() => {
    const f = () => {
      if (typeof screen !== 'undefined' && screen !== 'uso') return;
      setSel('');
      setZoom({ room: '', k: 1 });
    };
    window.addEventListener('hm-alerts', f);
    return () => window.removeEventListener('hm-alerts', f);
  }, []);

  useEffect(() => {
    const f = e => {
      const d = uDev().find(x => x.id === e.detail);
      if (!d) return;
      setSel(d.id);
      setPtab('screen');
      setZoom({ room: uRoom()[d.id] || '', k: 1 });
    };
    window.addEventListener('hm-open-dev', f);
    return () => window.removeEventListener('hm-open-dev', f);
  }, []);

  const goNowSettings = () => {
    if (typeof go === 'function') go('paneles');
  };
  return html`<div className=${cx('u2', 'st-' + GS.style)}>
    <div className="stage" ref=${stageRef} onClick=${e => {
      if (layOpen && !e.target.closest('.ulayers')) setLayOpen(false);
    }}>
      <div className="uplan" style=${{ transform: tf }}>
        <${PlanBg} />
        ${rooms3().map(([id, n, , at]) => html`<button key=${id} type="button" className="room rbtn" style=${{ left: at[0], top: at[1] }} onClick=${() => setZoom({ room: id, k: 1 })} title=${T('Ver', 'Show') + ' ' + T(...n)}>${T(...n)}</button>`)}
        ${uDev()
          .filter(d => !hidden(d.id))
          .map(d => {
            const L = liveOf(d.id);
            const on = ['ac', 'light', 'tv'].includes(d.kind) ? L.on : true;
            const ring =
              d.kind === 'ac' && L.on
                ? `conic-gradient(#3F8F5F ${((W('Uso.acNow', 0) - 16) / 14) * 100}%, #E3E7E1 0)`
                : d.kind === 'energy'
                  ? `conic-gradient(#D98B1F ${W('Uso.meterLoad', '')}%, #E3E7E1 0)`
                  : 'transparent';
            return html`<div key=${d.id} className=${cx('usym', sel === d.id && 'picked', d.kind === 'door' && GS.anim !== 'none' && 'alerting', d.kind === 'light' && L.on && 'glow', animOf(d))} style=${{ left: d.x, top: d.y }}>
            <span className="usym-ring" style=${{ background: ring }}>
              <button type="button" className="usym-body" onPointerDown=${down(d)} onPointerUp=${upFn(d)} onPointerLeave=${() => clearTimeout(holdTimer.current)} onClick=${e => e.detail === 0 && tap(d)} onContextMenu=${e => {
                e.preventDefault();
                openCtl(d);
              }} aria-label=${T(...d.name)} title=${T(...d.name)} style=${{ color: on ? '#1F2A24' : '#9AA59F', '--uc': colorOf(d.id) }}><${Ic} n=${d.icon} s=${21} /></button>
            </span>
            ${d.kind === 'ac' && L.on && html`<i className="uled" style=${{ background: '#3F7FBF' }}></i>`}
            ${d.kind === 'door' && html`<i className="ubadge">${W('Uso.doorBadge', '')}</i>`}
            <span className="utag">${tag(d)}</span>
          </div>`;
          })}
        ${Object.keys(uPlan())
          .filter(id => !hidden(id))
          .map(id => {
            const d = uDev().find(x => x.id === id);
            const [dx, dy] = uPlanAt()[id];
            const [val, onV] = pv(id);
            return html`<div key=${'p-' + id} className="pctl" style=${{ left: d.x + dx, top: d.y + dy }}><${Ctl} c=${uPlan()[id]} v=${val} onV=${onV} place="plan" st=${GS.style} onSend=${t => setToast(t === '@power' ? T('Prende o apaga', 'Turns on or off') + ' ' + T(...d.name) : t === '@open' ? (openCtl(d), T('Control completo de', 'Full control of') + ' ' + T(...d.name)) : T(...d.name) + ' · ' + T('envía', 'sends') + ' «' + t + '»')} /></div>`;
          })}
      </div>
      <${RoomBar19} rooms=${rooms3().map(([id, n]) => [id, n])} room=${zoom.room} setRoom=${id => setZoom({ room: id, k: 1 })} alerts=${Object.fromEntries(Object.entries(W('Uso.roomAlerts', {})).map(([k, v]) => [k === 'sala' ? 'living' : k, v]))} min=${chipMin} setMin=${setChipMin} />
      <div className="uzoom" role="group" aria-label=${T('Zoom', 'Zoom')}>
        <button type="button" className="ub" onClick=${() => zk(1.25)} title=${T('Acercar', 'Zoom in')} aria-label=${T('Acercar', 'Zoom in')}><${Ic} n="plus" s=${17} w=${2} /></button>
        <button type="button" className="ub" onClick=${() => zk(0.8)} title=${T('Alejar', 'Zoom out')} aria-label=${T('Alejar', 'Zoom out')}><${Ic} n="minus" s=${17} w=${2} /></button>
      </div>
      ${
        GS.layers !== false &&
        html`<div className="ulayers">
        <button type="button" className=${cx('ub', layOpen && 'on')} onClick=${() => setLayOpen(!layOpen)} aria-expanded=${layOpen} title=${T('Capas', 'Layers')} aria-label=${T('Capas', 'Layers')}><${Ic} n="layers" s=${18} />${anyOff && html`<i></i>`}</button>
        ${layOpen && html`<div className="ulpop" ref=${fitPop19} role="group" aria-label=${T('Capas', 'Layers')}>${LAYERS.map(([k, n, ic]) => html`<div key=${k} className=${cx('lr', layOff[k] && 'off')}><${Ic} n=${ic} s=${16} /><span>${T(...n)}</span><${Tog} on=${!layOff[k]} onChange=${v => setLayOff(o => ({ ...o, [k]: !v }))} label=${T('Mostrar', 'Show') + ' ' + T(...n)} /></div>`)}</div>`}
      </div>`
      }
      <span className="stage-hint">${T('Tocá un símbolo: su pantalla · mantenelo apretado: su control · deslizá sobre los controles del plano', 'Tap a symbol: its screen · hold it: its control · swipe over the plan controls')}</span>
      ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    </div>
    <aside className="panel">
      ${
        dev
          ? html`
      <div className="sheet-head devhead">
        <button type="button" className="ib" data-hm-back="" onClick=${() => setSel('')} title=${T('Volver a Ahora', 'Back to Now')} aria-label=${T('Volver a Ahora', 'Back to Now')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>
        <span className="sym-icon-btn sm"><${Ic} n=${dev.icon} s=${22} /></span>
        <div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }} className="ell">${T(...dev.name)}</b>${T(...dev.room) && html`<span className="sub"><${Ic} n="marker" s=${13} /> ${T(...dev.room)}</span>`}</div>
        <button type="button" className="ib" onClick=${() => {
          showSymbol(dev.id);
          if (typeof go === 'function') go('ficha');
        }} title=${T('Editar símbolo', 'Edit symbol')} aria-label=${T('Editar símbolo', 'Edit symbol')}><${Ic} n="pencil" s=${17} /></button>
      </div>
      ${
        ctlOf(dev.id) &&
        html`<div className="dtabs two" role="tablist">${[
          ['screen', 'chart', T('Pantalla', 'Screen')],
          ['control', 'remote', T('Control', 'Control')],
        ].map(
          ([k, i, l]) =>
            html`<button key=${k} type="button" role="tab" aria-selected=${ptab === k} className=${cx('ptab', ptab === k && 'on')} onClick=${() => setPtab(k)}><${Ic} n=${i} s=${16} /><span>${l}</span></button>`,
        )}</div>`
      }
      <div className="panel-body">
        ${
          ptab === 'control' && ctlOf(dev.id)
            ? html`<${UsoControl} key=${'c-' + dev.id} id=${dev.id} kind=${ctlOf(dev.id)} toast=${setToast} />`
            : html`<div className="col" style=${{ gap: 0 }}>
        ${dev.kind === 'energy' && html`<${EnergyScreen} />`}
        ${dev.kind === 'ac' && html`<${AcScreen} st=${devLive} set=${devSet} />`}
        ${dev.kind === 'light' && html`<${LightScreen} st=${devLive} set=${devSet} />`}
        ${dev.kind === 'cover' && html`<${CurtainScreen} st=${devLive} set=${devSet} />`}
        ${dev.kind === 'climate' && html`<${ClimateScreen} />`}
        ${dev.kind === 'door' && html`<${DoorScreen} id=${dev.id} toast=${setToast} />`}
        ${dev.kind === 'fridge' && html`<${FridgeScreen} />`}
        ${dev.kind === 'tv' && html`<${TvScreen} st=${devLive} set=${devSet} />`}
        ${dev.kind === 'robot' && html`<${RobotScreen} st=${devLive} set=${devSet} toast=${setToast} />`}
        <${DevExtras} id=${dev.id} key=${'x-' + dev.id} toast=${setToast} />
        </div>`
        }
      </div>`
          : html`
      <div className="sheet-head">
        <span className="sym-icon-btn"><${Ic} n="nowIc" s=${24} /></span>
        <div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Ahora', 'Now')}</b><span className="sub"><${Ic} n="marker" s=${13} /> ${roomName}</span></div>
        <button type="button" className="ib" onClick=${goNowSettings} title=${T('Editar el panel Ahora', 'Edit the Now panel')} aria-label=${T('Editar el panel Ahora', 'Edit the Now panel')}><${Ic} n="pencil" s=${17} /></button>
      </div>
      <div className="panel-body"><${NowCards} blocks=${N.home} st=${nowLive()} room=${zoom.room} onOpen=${id => {
        setSel(id);
        setPtab('screen');
      }} toast=${setToast} /></div>`
      }
    </aside>
  </div>`;
}

const DEV_LOG = W('DEV_LOG', {});

const DEV_DIAG = W('DEV_DIAG', {});

function DevExtras({ id, toast }) {
  const [diag, setDiag] = useState(false);
  const log = DEV_LOG[id] || [],
    dg = DEV_DIAG[id] || [];
  return html`<div className="dev dex">
    <div className="sec"><span>${T('Actividad de hoy', 'Today’s activity')}</span></div>
    <div className="dex-log">${log.map(([t, x], i) => html`<div key=${i} className="dex-row"><span className="dex-t">${t}</span><span>${T(...x)}</span></div>`)}</div>
    <button type="button" className="dex-fold" aria-expanded=${diag} onClick=${() => setDiag(!diag)}><${Ic} n="info" s=${16} /><span>${T('Diagnóstico', 'Diagnostics')}</span><${Ic} n=${diag ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
    ${diag && html`<div className="dex-diag">${dg.map(([ic, n, val], i) => html`<div key=${i} className="r2"><${Ic} n=${ic} s=${16} c="#5F6E66" /><span>${T(...n)}</span><b className=${n[0] === 'Entidad' ? 'mono' : ''}>${Array.isArray(val) ? T(...val) : val}</b><span></span></div>`)}</div>`}
    <button type="button" className="btn dex-ha" onClick=${() => toast(T('Abre este aparato en Home Assistant.', 'Opens this device in Home Assistant.'))}><${Ic} n="haInfo" s=${16} />${T('Abrir en Home Assistant', 'Open in Home Assistant')}</button>
  </div>`;
}

const LAYERS = [
  ['devices', ['Dispositivos', 'Devices'], 'remote'],
  ['infra', ['Infraestructura', 'Infrastructure'], 'lan'],
];

function NowCards({ blocks, st, room, onOpen, toast }) {
  return html`<div className="nowp">${blocks.map(b => html`<section key=${b.id} className="ncard" aria-label=${b.title || T(...nowType(b.type)[1])}><div className="ncard-h"><${Ic} n=${nowType(b.type)[2]} s=${14} w=${2} /><span className="ell">${b.title || T(...nowType(b.type)[1])}</span></div><${NowBody} b=${b} st=${st} room=${room} onOpen=${onOpen} toast=${toast} /></section>`)}
    ${!blocks.length && html`<span className="nempty">${T('El panel Ahora está vacío.', 'The Now panel is empty.')}</span>`}</div>`;
}

function RoomBar19({ rooms, room, setRoom, alerts = {}, min, setMin }) {
  return html`<div className=${cx('roombar', min && 'min')} role="group" aria-label=${T('Espacios', 'Spaces')}>
    <button type="button" className=${cx('rb', !room && 'on')} onClick=${() => setRoom('')} title=${T('Casa entera', 'Whole home')} aria-label=${T('Casa entera', 'Whole home')} aria-pressed=${!room}><${Ic} n="home" s=${17} /></button>
    ${!min && html`<span className="rb-sep"></span>`}
    ${
      !min &&
      rooms.map(([id, n]) => {
        const al = alerts[id];
        return html`<button key=${id} type="button" className=${cx('rb', room === id && 'on')} onClick=${() => setRoom(room === id ? '' : id)} title=${T(...n) + (al ? ' · ' + al.n + ' ' + T(al.n === 1 ? 'alerta' : 'alertas', al.n === 1 ? 'alert' : 'alerts') : '')} aria-label=${T(...n)} aria-pressed=${room === id}><${Ic} n=${spaceIcon20(id)} s=${17} />${al ? html`<i className=${cx('rcount', al.crit && 'crit')}>${al.n}</i>` : null}</button>`;
      })
    }
    <button type="button" className="rb fold" onClick=${() => setMin(!min)} title=${min ? T('Mostrar los espacios', 'Show the spaces') : T('Ocultar los espacios', 'Hide the spaces')} aria-label=${min ? T('Mostrar los espacios', 'Show the spaces') : T('Ocultar los espacios', 'Hide the spaces')}><${Ic} n=${min ? 'chevRight' : 'chevLeft'} s=${16} w=${2} /></button>
  </div>`;
}
