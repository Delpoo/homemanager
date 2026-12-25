function LineChart({ series, labels, height = 170, fmt = v => v, band, yMin, yMax, unit = '', empty = '—' }) {
  const [hover, setHover] = useState(null);
  const W = 360,
    H = height,
    L = 36,
    R = 8,
    Tp = 10,
    B = 22;
  const all = series.flatMap(s => s.values).filter(v => v != null),
    none = !all.length;
  let lo = yMin ?? (none ? 0 : Math.min(...all)),
    hi = yMax ?? (none ? 1 : Math.max(...all));
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.08;
  if (yMin == null) lo -= pad;
  if (yMax == null) hi += pad;
  const n = labels.length;
  const X = i => L + (i * (W - L - R)) / (n - 1),
    Y = v => Tp + (H - Tp - B) * (1 - (v - lo) / (hi - lo));
  const ticks = [0, 1, 2, 3].map(k => lo + ((hi - lo) * k) / 3);
  const runs = vals => vals.reduce((r, v, i) => (v == null ? r : vals[i - 1] == null || !i ? [...r, [i]] : [...r.slice(0, -1), [...r[r.length - 1], i]]), []);
  const path = (vals, run) => run.map((i, k) => `${k ? 'L' : 'M'}${X(i).toFixed(1)},${Y(vals[i]).toFixed(1)}`).join('') + (run.length > 1 ? '' : 'h0.01');
  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((x - L) / (W - L - R)) * (n - 1));
    setHover(!none && i >= 0 && i < n ? i : null);
  };
  const every = Math.ceil(n / 6);
  return html`<div className="chart">
    <svg viewBox=${`0 0 ${W} ${H}`} onMouseMove=${onMove} onMouseLeave=${() => setHover(null)} role="img" aria-label=${T('Gráfico', 'Chart')}>
      ${none && html`<text x=${(L + W - R) / 2} y=${(Tp + H - B) / 2 + 4} textAnchor="middle" className="ax none">${empty}</text>`}
      ${band && !none && html`<rect x=${L} y=${Y(band[1])} width=${W - L - R} height=${Y(band[0]) - Y(band[1])} fill="var(--band)"></rect>`}
      ${ticks.map((t, k) => html`<g key=${k}><line x1=${L} x2=${W - R} y1=${Y(t)} y2=${Y(t)} stroke="var(--grid)" strokeWidth="1"></line>${!none && html`<text x=${L - 6} y=${Y(t) + 3.5} textAnchor="end" className="ax">${fmt(t)}</text>`}</g>`)}
      ${labels.map((l, i) => i % every === 0 && html`<text key=${i} x=${X(i)} y=${H - 6} textAnchor="middle" className="ax">${l}</text>`)}
      ${!none && series.map((s, k) => html`<g key=${k}>${s.area && runs(s.values).map((r, i) => html`<path key=${i} d=${path(s.values, r) + `L${X(r[r.length - 1])},${Y(lo)}L${X(r[0])},${Y(lo)}Z`} fill=${s.color} opacity="0.14"></path>`)}<path d=${runs(s.values).map(r => path(s.values, r)).join('')} fill="none" stroke=${s.color} strokeWidth=${s.width || 2} strokeDasharray=${s.dash || ''} strokeLinejoin="round" strokeLinecap="round"></path></g>`)}
      ${hover != null && html`<g><line x1=${X(hover)} x2=${X(hover)} y1=${Tp} y2=${H - B} stroke="var(--ink-soft)" strokeDasharray="3 3"></line>${series.map((s, k) => s.values[hover] != null && html`<circle key=${k} cx=${X(hover)} cy=${Y(s.values[hover])} r="4" fill=${s.color} stroke="#fff" strokeWidth="2"></circle>`)}</g>`}
    </svg>
    ${hover != null && html`<div className="chart-tip" style=${{ left: `${(X(hover) / W) * 100}%` }}><b>${labels[hover]}</b>${series.map((s, k) => html`<span key=${k}><i style=${{ background: s.color }}></i>${s.name ? s.name + ' ' : ''}${s.values[hover] == null ? '—' : fmt(s.values[hover]) + unit}</span>`)}</div>`}
  </div>`;
}

const CHANNELS = W('CHANNELS', []);

const nf = (v, d = 1) =>
  v.toLocaleString(LANG === 'en' ? 'en-US' : 'es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });

const liveOf = id => homeModel().liveValues(id) || {};

const HOUR_MS = 3600000;

const NO_RECORD = { values: [], known: false, empty: '—' };

const emptyOf = v =>
  v.phase === 'waiting' ? '…' : v.phase === 'failed' ? T('No se pudo leer', 'Could not be read') : T('Sin dato', 'No data');

function useRecords19(at) {
  const [, setBeat] = useState(0);
  useEffect(() => {
    const beat = () => setBeat(n => n + 1);
    const records = records19();
    const off = records && records.subscribe(beat);
    const t = setInterval(beat, 60000);
    return () => {
      if (off) off();
      clearInterval(t);
    };
  }, []);
  const now = Date.now();
  return (source, span, per = 1, pick = m => m.mean) => {
    const records = records19();
    if (!records) return NO_RECORD;
    if (!source) return { ...NO_RECORD, empty: emptyOf({}) };
    if (typeof at === 'function' ? !at() : screen !== at) return NO_RECORD;
    const view = records.of(source.entity, source.attribute, span === 'today' || span === '1h' ? '24h' : span);
    const parts = records.stretches(span, now, per);
    const measures = parts.map(p => records.measure(view.marks, p, now, source.read));
    const whole = records.measure(view.marks, { from: parts[0].from, to: now }, now, source.read);
    const values = measures.map(m => (m.known ? pick(m) : null));
    return { values, parts, whole, marks: view.marks, known: whole.known > 0, full: whole.known >= (now - parts[0].from) * 0.99, empty: emptyOf(view) };
  };
}

const clockOf = at => {
  const d = new Date(at);
  return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
};

const saidOf = (id, source, v) => {
  if (v == null) return T('Sin dato', 'No data');
  if (!['on', 'off', 'open', 'closed'].includes(v) && STATE_NAME[v]) return uState(v);
  const on = source.read(v);
  return on == null ? String(v) : onWords(id)[on ? 0 : 1];
};

function useActivity(id, at) {
  const source = (id && homeModel().recorded(id, 'on')) || null;
  const past = useRecords19(at)(source, 'today');
  if (!past.marks || !past.marks.length) return [[], past.empty];
  const { readingType } = homeModel().symbol(id).stateSource;
  if (readingType === 'reported' && past.marks.every(m => m.value == null || asNumber(m.value) != null)) return [[], '—'];
  const all = past.marks.map(m => [m.at, saidOf(id, source, m.value)]);
  const rows = all.filter(([t, x], i) => i && x !== all[i - 1][1] && t >= past.parts[0].from);
  return [rows.map(([t, x]) => [clockOf(t), x]).reverse(), past.full ? T('Sin cambios', 'No changes') : '—'];
}

const LOG_MAX = 12;

function ActivityLog({ id, at }) {
  const [rows, none] = useActivity(id, at);
  return html`<div className="dex-log">${!rows.length && html`<span className="sub">${none}</span>`}${rows.slice(0, LOG_MAX).map(([t, x], i) => html`<div key=${i} className="dex-row"><span className="dex-t">${t}</span><span>${x}</span></div>`)}${rows.length > LOG_MAX && html`<span className="sub">+ ${rows.length - LOG_MAX}</span>`}</div>`;
}

const kwh = m => ((m.mean / 1000) * m.known) / HOUR_MS;

const kwhOf = r => (r.full ? nf(kwh(r.whole), 1) + ' kWh' : '—');

const spanLabels = (r, span) =>
  (r.parts || []).map(p => {
    const d = new Date(p.from);
    return span === 'today' || span === '24h'
      ? String(d.getHours()).padStart(2, '0') + 'h'
      : span === '7d'
        ? d.toDateString() === new Date().toDateString()
          ? T('Hoy', 'Today')
          : d.toLocaleDateString(LANG === 'en' ? 'en' : 'es', { weekday: 'short' })
        : String(d.getDate());
  });

const uNum = (v, d = 1) =>
  v == null
    ? '—'
    : v.toLocaleString(LANG === 'en' ? 'en-US' : 'es-AR', { maximumFractionDigits: d, useGrouping: false });

const uWith = (v, unit, d) => (v == null ? '—' : uNum(v, d) + unit);

const uAsk = t => T('¿' + t + '?', t + '?');

const uOn = (L, yes, no) =>
  L.assumed ? uAsk(L.assumed.on ? yes : no) : L.on == null ? '—' : L.on ? yes : no;

const uWhen = iso => {
  const d = new Date(iso || '');
  if (isNaN(d)) return '';
  const day = d.toDateString() === new Date().toDateString() ? {} : { day: 'numeric', month: 'short' };
  return d.toLocaleString(LANG === 'en' ? 'en' : 'es', { ...day, hour: '2-digit', minute: '2-digit' });
};

const assumedTip = L =>
  L.assumed ? [T('Supuesto, sin confirmar', 'Assumed, not confirmed'), uWhen(L.assumed.at)].filter(Boolean).join(' · ') : null;

const ON_WORDS = {
  light: [['Prendida', 'On'], ['Apagada', 'Off']],
  tv: [['Prendida', 'On'], ['Apagada', 'Off']],
  cover: [['Abierta', 'Open'], ['Cerrada', 'Closed']],
  door: [['Abierta', 'Open'], ['Cerrada', 'Closed']],
};

const onWords = id => (ON_WORDS[typeOf(id)] || [['Prendido', 'On'], ['Apagado', 'Off']]).map(w => T(...w));

const uWatts = w => (w == null ? '—' : Math.abs(w) >= 1000 ? uNum(w / 1000, 2) + ' kW' : uNum(w, 0) + ' W');

const uState = v => (v == null ? '—' : STATE_NAME[v] ? T(...STATE_NAME[v]) : v);

const notSent = () => T('Todavía no se envía nada', 'Nothing is sent yet');

function liveText(id) {
  const L = liveOf(id);
  const on = L.assumed ? L.assumed.on : L.on;
  const plain = () => uOn(L, ...onWords(id));
  const say = t => (L.assumed ? uAsk(t) : t);
  return {
    ac: () => (on && L.set != null ? say(uNum(L.set) + '°') : plain()),
    light: () => (on && L.bri != null ? say(L.bri + ' %') : plain()),
    tv: () => (on && L.source ? say(L.source) : plain()),
    fan: () => (on && L.speed != null ? say(uNum(L.speed, 0) + ' %') : plain()),
    purifier: () => (L.on && L.pm != null ? uNum(L.pm) + ' µg/m³' : plain()),
    cover: () => (L.pos != null ? say(uNum(L.pos, 0) + ' %') : plain()),
    door: plain,
    robot: () => (L.battery != null ? uNum(L.battery, 0) + ' %' : uState(L.state)),
    climate: () => (L.temp != null ? uNum(L.temp) + '°' : uWith(L.humidity, ' %', 0)),
    energy: () => uWatts(L.power),
    fridge: () => (L.power != null ? uWatts(L.power) : uWith(L.temp, '°')),
    plant: () => (L.moisture != null ? uNum(L.moisture, 0) + ' %' : uState(L.state)),
    custom: () => {
      const r = Object.values(homeModel().readTable(id))[0];
      return r && typeof r.v === 'number' ? uNum(r.v) + (r.u ? ' ' + r.u : '') : on == null ? uState(L.state) : plain();
    },
  }[typeOf(id)]?.();
}

const alertsOn = id => (env.join ? (alertList() || []).filter(a => a.id === id).length : W('Uso.doorBadge', ''));

const roomAlerts = () => {
  const out = {};
  for (const a of alertList() || []) {
    if (!a.room) continue;
    const r = (out[a.room] ??= { n: 0, crit: false });
    r.n++;
    if (a.sev === 'crit') r.crit = true;
  }
  return out;
};

const NOW_ON = ['ac', 'light', 'fan', 'purifier', 'tv', 'robot', 'custom'];

const FN_WORDS = {
  medium: 'mid',
  middle: 'mid',
  fan_only: 'fan',
  standard: 'std',
  normal: 'std',
  silent: 'quiet',
  balanced: 'std',
  sleep: 'night',
};

const optAt = (c, word) => {
  if (word == null) return null;
  const w = String(word).toLowerCase();
  const opts = c.opts ? c.opts.map(o => [o.v, o.label]) : optsOf(def(c)).map(o => [o[0], ...o[2]]);
  const at = x => opts.findIndex(o => o.some(n => String(n || '').toLowerCase() === x));
  const i = at(w) >= 0 ? at(w) : at(FN_WORDS[w] || '-');
  return i < 0 ? null : i;
};

const speedAt = (c, pct) => {
  if (!pct) return null;
  const f = def(c),
    n = Math.round((f.max - f.min) / (f.step || 1)) + 1;
  return f.min + (Math.max(1, Math.ceil((pct / 100) * n)) - 1) * (f.step || 1);
};

const LIVE_FN = {
  power: L => L.on,
  lightOn: L => L.light,
  clean: L => L.cleaning,
  temp: L => L.set,
  acMode: (L, c) => optAt(c, L.mode),
  acFan: (L, c) => optAt(c, L.fan),
  swing: L => L.swing,
  eco: L => (L.preset == null ? null : L.preset === 'eco'),
  sleep: L => (L.preset == null ? null : L.preset === 'sleep'),
  volume: L => L.vol,
  mute: L => L.mute,
  source: (L, c) => optAt(c, L.source),
  bright: L => L.bri,
  ct: L => L.ct,
  speed: (L, c) => speedAt(c, L.speed),
  fanMode: (L, c) => optAt(c, L.preset),
  oscillate: L => L.oscillate,
  position: L => L.pos,
  tilt: L => L.tilt,
  suction: (L, c) => optAt(c, L.suction),
};

const ctlLive = (c, L) => (LIVE_FN[c.fn] ? (LIVE_FN[c.fn](L, c) ?? null) : null);

const flipOf = L => {
  const on = L.on == null ? (L.assumed ? L.assumed.on : null) : L.on;
  return on == null ? undefined : !on;
};

const onOff = to =>
  to == null ? T('Prender / apagar', 'Turn on / off') : to ? T('Prender', 'Turn on') : T('Apagar', 'Turn off');

const flipSays = id => {
  const to = flipOf(liveOf(id)),
    kind = typeOf(id);
  if (kind === 'cover') return to == null ? '' : to ? T('Abrir', 'Open') : T('Cerrar', 'Close');
  if (kind === 'robot') return liveOf(id).cleaning ? T('A la base', 'To the dock') : T('Limpiar', 'Clean');
  return onOff(to);
};

const ORDER_U = { temp: '°', bright: ' %', ct: ' K', position: ' %', tilt: ' %' };

const orderWhat = o => (o.goal != null && ORDER_U[o.fn] ? uNum(o.goal) + ORDER_U[o.fn] : o.what);

const orderWhy = code => {
  const is = (...codes) => codes.includes(code);
  return is('connection_lost', 'no_answer', 'invalid_answer', 'timeout')
    ? T('No se sabe si llegó', 'It may not have arrived')
    : is('busy')
      ? T('Se está enviando otra orden', 'Another order is being sent')
      : is('offline')
        ? T('Sin conexión, no se envió', 'No connection, not sent')
        : is('unknown_value')
          ? T('No se sabe en qué está ahora', 'What it is at now is not known')
          : is('no_way')
            ? T('No hay botón ni acción para eso', 'There is no button or action for that')
            : is('no_signal', 'button_not_found', 'control_not_found')
              ? T('Ese botón no tiene su señal', 'That button has no signal')
              : is('not_loaded', 'unknown_command')
                ? T('HomeManager no está cargado', 'HomeManager is not loaded')
                : is('unauthorized', 'ha_unauthorized')
                  ? T('Sin permiso', 'Not allowed')
                  : /transmitter|emitter/.test(code)
                    ? T('El emisor no responde', 'The emitter does not answer')
                    : T('No se pudo hacer', 'It could not be done');
};

const orderSays = o =>
  ({
    sending: () => T('Enviando…', 'Sending…'),
    received: () =>
      o.waiting
        ? T('Recibida, falta confirmar', 'Received, not confirmed yet')
        : o.already
          ? T('Recibida, ya estaba así', 'Received, it already was')
          : T('Recibida, no se puede confirmar', 'Received, it cannot be confirmed'),
    confirmed: () =>
      o.by === 'power'
        ? T('Confirmada por el consumo', 'Confirmed by its power use')
        : T('Confirmada por Home Assistant', 'Confirmed by Home Assistant'),
    expired: () => T('Recibida, pero nada la confirmó', 'Received, but nothing confirmed it'),
    failed: () => orderWhy(o.code),
  })[o.phase]();

const orderTip = o => [orderWhat(o), orderSays(o)].filter(Boolean).join(' · ');

const orderSaid = o => [(homeModel().symbol(o.symbol) || {}).name, orderTip(o)].filter(Boolean).join(' · ');

function useOrders19(at, say) {
  const [, setBeat] = useState(0);
  useEffect(() => {
    const orders = orders19();
    if (!orders) return undefined;
    return orders.subscribe(o => {
      setBeat(n => n + 1);
      if (o && o.phase !== 'sending' && screen === at) say(o);
    });
  }, []);
}

const ORDER_LOOK = {
  sending: ['send', 'go'],
  waiting: ['clock', 'go'],
  received: ['send', 'got'],
  confirmed: ['check', 'ok'],
  expired: ['help', 'late'],
  failed: ['warn', 'bad'],
};

function OrderMark({ o }) {
  const [ic, look] = ORDER_LOOK[o.waiting ? 'waiting' : o.phase];
  return html`<i className=${'omark om-' + look} role="img" title=${orderTip(o)} aria-label=${orderTip(o)}><${Ic} n=${ic} s=${12} w=${2.6} /></i>`;
}

const noButton = c =>
  T(`«${ctlName(c)}» todavía no tiene su botón aprendido.`, `«${ctlName(c)}» has no learned button yet.`);

const uSend = (id, wish, toast, what = '', from = '', lacks) => {
  const orders = orders19();
  if (!orders) return toast(notSent());
  const no = orders.send(id, wish, { what, from });
  if (no) toast(no === 'no_way' && lacks ? noButton(lacks) : orderWhy(no));
};

const pieceSays = (c, t, how) => {
  const f = def(c),
    o = f.k === 'options' && how.to !== undefined && (c.opts || optsOf(f))[how.to];
  if (t === '@power') return onOff(how.to);
  if (o) return c.opts ? o.label || ctlName(c) : T(...o[2]);
  if (how.to === undefined)
    return how.by ? ctlName(c) + (how.by > 0 ? ' +' : ' −') : how.key ? cmdLabel(how.key) : ctlName(c);
  return typeof how.to === 'number' ? fmtV(f, how.to) : ['power', 'lightOn'].includes(c.fn) ? onOff(how.to) : ctlName(c);
};

const pieceWish = (id, c, t, how) => {
  const f = def(c),
    src = String(c.src || (homeModel().ficha(id) || {}).remote || ''),
    wish = { fn: how.only || how.no ? '' : c.fn };
  if (t === '@power') return { fn: 'power', to: how.to };
  if (src.startsWith('ha:')) wish.entity = src.slice(3);
  else if (t && !how.no) {
    const cm = String(t).replace(/ ×\d+$/, ''),
      learned = (homeModel().ha().controls || {})[src];
    const buttons = ((learned && learned.buttons) || []).filter(b => b.hasSignal === true && buttonCmd(b) === cm);
    if (buttons.length) wish.press = { control: src, buttons: buttons.map(b => b.id), times: how.times };
  }
  if (how.by) Object.assign(wish, { by: how.by, step: how.step, held: how.held });
  if (how.key) wish.to = cmdPart(how.key);
  if (how.to === undefined) return wish;
  if (f.k === 'options') {
    const o = (c.opts || optsOf(f))[how.to];
    wish.to = String(c.opts ? o.v || o.label : o[0]);
    wish.also = c.opts ? [o.label] : o[2];
  } else if (LEVELS_OF.includes(c.fn)) {
    wish.of = nSteps(f);
    wish.to = Math.round((how.to - f.min) / (f.step || 1)) + 1;
  } else wish.to = how.to;
  return wish;
};

const LEVELS_OF = ['speed', 'fanSpeed5', 'fanSpeed6'];

const uPress = (id, c, t, how = {}, toast) => {
  const h = t === '@power' ? { to: flipOf(liveOf(id)) } : how;
  const lacks = missOf(homeModel().ficha(id) || {}, c).length && c;
  if (h.blind && orders19()) return toast(lacks ? noButton(c) : orderWhy('unknown_value'));
  uSend(id, pieceWish(id, c, t, h), toast, pieceSays(c, t, h), c.id, lacks);
};

function URange({ cls, value, min, max, step, label, onSet }) {
  const [held, setHeld] = useState(null);
  const ref = useRef(null);
  const set = useRef(onSet);
  set.current = onSet;
  useEffect(() => {
    const el = ref.current;
    const end = () => {
      setHeld(null);
      set.current(Number(el.value));
    };
    el.addEventListener('change', end);
    return () => el.removeEventListener('change', end);
  }, []);
  return html`<input ref=${ref} type="range" className=${cx(cls, value == null && 'nd')} min=${min} max=${max} step=${step} value=${held ?? value ?? min} disabled=${value == null} onChange=${e => setHeld(Number(e.target.value))} aria-label=${label} />`;
}

function EnergyScreen({ id }) {
  const [ch, setCh] = useState('total');
  const [period, setPeriod] = useState('day');
  const read = useRecords19('uso');
  const span = { day: 'today', week: '7d', month: '30d' }[period];
  const total = read(homeModel().recorded(id, 'power'), span, 1, period === 'day' ? m => m.mean / 1000 : kwh);
  const users = !records19()
    ? []
    : uDev()
        .filter(d => d.kind !== 'energy' && d.id !== id && homeModel().recorded(d.id, 'power'))
        .map(d => ({ id: d.id, n: d.name, c: colorOf(d.id), icon: d.icon, r: read(homeModel().recorded(d.id, 'power'), span, 1, period === 'day' ? m => m.mean / 1000 : kwh) }))
        .map(u => ({ ...u, v: u.r.full ? kwh(u.r.whole) : null }))
        .sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
  const channels = users.length ? users.map(u => [u.id, u.n, u.c]) : CHANNELS;
  const one = uDev().filter(d => d.kind === 'energy').length === 1 && total.full ? kwh(total.whole) : 0;
  const user = users.find(u => u.id === ch);
  const shown = ch === 'total' ? total : user ? user.r : { ...NO_RECORD, parts: total.parts };
  const labels = total.parts ? spanLabels(total, span) : HOURS;
  const series = shown.values;
  const top = r => (r.known ? Math.max(...r.values.filter(v => v != null)) : null);
  const now = liveOf(id).power;
  const color = ch === 'total' ? '#4F7A5A' : (channels.find(c => c[0] === ch) || [])[2];
  const unit = period === 'day' ? ' kW' : ' kWh';
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Consumo ahora', 'Using now')}</span><b className="big">${now == null ? '—' : html`${uWatts(now).split(' ')[0]}<small> ${uWatts(now).split(' ')[1]}</small>`}</b></div>
      <div className="kpis"><div><span className="sub">${period === 'day' ? T('Hoy', 'Today') : period === 'week' ? T('7 días', '7 days') : T('30 días', '30 days')}</span><b>${kwhOf(total)}</b></div><div><span className="sub">${T('Pico', 'Peak')}</span><b>${!total.known ? '—' : nf(period === 'day' ? total.whole.max / 1000 : top(total), 2) + unit}</b></div></div>
    </div>
    <div className="row wrap" style=${{ gap: 6 }}>
      <button type="button" className=${cx('chan', ch === 'total' && 'on')} onClick=${() => setCh('total')}><i style=${{ background: '#4F7A5A' }}></i>${T('Total', 'Total')}</button>
      ${channels.map(([id, n, c]) => html`<button key=${id} type="button" className=${cx('chan', ch === id && 'on')} onClick=${() => setCh(id)}><i style=${{ background: c }}></i>${T(...n)}</button>`)}
    </div>
    <div className="row" style=${{ justifyContent: 'space-between', alignItems: 'center' }}>
      <b style=${{ fontSize: 14, fontWeight: 500 }}>${ch === 'total' ? T('Toda la casa', 'Whole home') : T(...(channels.find(c => c[0] === ch) || ['', ['', '']])[1])}</b>
      <${Seg} small=${true} value=${period} options=${[
        ['day', T('Hoy', 'Today')],
        ['week', T('7 días', '7 days')],
        ['month', T('30 días', '30 days')],
      ]} onChange=${setPeriod} label=${T('Período', 'Period')} />
    </div>
    <${LineChart} series=${[{ values: series, color, area: true, name: '' }]} labels=${labels} fmt=${v => nf(v, 1)} unit=${unit} yMin=${0} empty=${shown.empty} />
    <span className="sub">${T('Máximo', 'Highest')}: ${top(shown) == null ? '—' : `${nf(top(shown), 2)}${unit} · ${labels[series.indexOf(top(shown))]}`}</span>
    <div className="sec"><span>${T('Quién consume más', 'Who uses the most')}</span></div>
    <div className="col" style=${{ gap: 6 }}>
      ${!users.length && html`<span className="sub">${T('Sin dato', 'No data')}</span>`}
      ${users.map(
        u => html`<button key=${u.id} type="button" className=${cx('rank', ch === u.id && 'on')} onClick=${() => setCh(u.id)}>
        <span className="tile" style=${{ color: u.c }}><${Ic} n=${u.icon} s=${16} /></span>
        <span className="col" style=${{ gap: 3, minWidth: 0 }}><span className="row" style=${{ justifyContent: 'space-between' }}><span className="ell">${T(...u.n)}</span><b>${kwhOf(u.r)}</b></span><span className="rbar"><i style=${{ width: `${u.v ? (u.v / users[0].v) * 100 : 0}%`, background: u.c }}></i></span></span>
        <span className="sub" style=${{ minWidth: 36, textAlign: 'right' }}>${u.v != null && one && u.v <= one ? Math.round((u.v / one) * 100) + ' %' : ''}</span>
      </button>`,
      )}
    </div>
  </div>`;
}

const AC_FAN = { low: '1', medium: '2', mid: '2', high: '3' };

const AC_SPEED = { 1: 'low', 2: 'mid', 3: 'high' };

function AcScreen({ id, st, act }) {
  const read = useRecords19('uso');
  const [room, target] = ['temp', 'set'].map(f => read(homeModel().recorded(id, f), '24h'));
  const pct = st.set == null ? 0 : Math.max(0, Math.min(100, ((st.set - 16) / 14) * 100));
  const fan = String(st.fan).toLowerCase();
  const doing = STATE_ACT[st.mode === 'fan' ? 'fan_only' : st.mode] || STATE_NAME.on;
  const MODES = [
    ['cool', 'snow', ['Frío', 'Cool']],
    ['heat', 'fire', ['Calor', 'Heat']],
    ['dry', 'water', ['Seco', 'Dry']],
    ['fan', 'fan', ['Ventilador', 'Fan']],
    ['auto', 'autoMode', ['Auto', 'Auto']],
  ];
  return html`<div className="dev">
    <div className="row" style=${{ justifyContent: 'space-between', alignItems: 'center' }}>
      <span className=${cx('state', st.on && 'on')} title=${assumedTip(st)}>${uOn(st, T(...doing), T('Apagado', 'Off'))}</span>
      <span className="sub"><${Ic} n="thermo" s=${14} /> ${uWith(st.temp, '°')} · <${Ic} n="water" s=${14} /> ${uWith(st.humidity, ' %', 0)}</span>
    </div>
    <div className="dial-wrap">
      <button type="button" className="dial-btn" onClick=${() => act({ fn: 'temp', by: -1 }, T('Temperatura', 'Temperature') + ' −')} aria-label=${T('Bajar', 'Lower')}><${Ic} n="minus" s=${24} w=${2.4} /></button>
      <div className="dial" style=${{ background: `conic-gradient(from -135deg, ${st.on ? '#3F7FBF' : '#C9D0C6'} ${pct * 0.75}%, #E8ECE6 0 75%, transparent 0)` }}><div><span className="sub">${T('Objetivo', 'Target')}</span><b>${uWith(st.set, '°')}</b></div></div>
      <button type="button" className="dial-btn" onClick=${() => act({ fn: 'temp', by: 1 }, T('Temperatura', 'Temperature') + ' +')} aria-label=${T('Subir', 'Raise')}><${Ic} n="plus" s=${24} w=${2.4} /></button>
    </div>
    <div className="modes">${MODES.map(([m, i, n]) => html`<button key=${m} type="button" className=${cx('mode', st.mode === m && 'on')} onClick=${() => act({ fn: 'acMode', to: m }, T(...n))}><${Ic} n=${i} s=${20} /><span>${T(...n)}</span></button>`)}</div>
    <div className="r2"><${Ic} n="fan" s=${17} c="#5F6E66" /><span>${T('Ventilador', 'Fan')}</span><${Seg} small=${true} value=${AC_FAN[fan] || fan} options=${[
      ['auto', 'Auto'],
      ['1', '1'],
      ['2', '2'],
      ['3', '3'],
    ]} onChange=${v => act({ fn: 'acFan', to: AC_SPEED[v] || v }, T('Ventilador', 'Fan') + ' ' + v)} label=${T('Ventilador', 'Fan')} /><span>${st.fan == null ? '—' : ''}</span></div>
    <div className="r2"><${Ic} n="sync" s=${17} c="#5F6E66" /><span>${T('Oscilar', 'Swing')}</span><${Tog} on=${st.swing} onChange=${() => act({ fn: 'swing', to: st.swing == null ? undefined : !st.swing }, T('Oscilar', 'Swing'))} label=${T('Oscilar', 'Swing')} /><span>${st.swing == null ? '—' : ''}</span></div>
    <button type="button" className=${cx('powerbig', st.on && 'on')} onClick=${() => act({ fn: 'power', to: flipOf(st) }, onOff(flipOf(st)))}><${Ic} n="power" s=${20} w=${2.2} />${st.on == null ? T('Prender / apagar', 'On / off') : st.on ? T('Apagar', 'Turn off') : T('Encender', 'Turn on')}</button>
    <div className="sec"><span>${T('Temperatura · 24 h', 'Temperature · 24 h')}</span></div>
    <${LineChart} series=${[
      { values: room.values, color: '#D98B1F', name: T('Ambiente', 'Room') },
      { values: target.values, color: '#3F7FBF', dash: '5 4', name: T('Objetivo', 'Target') },
    ]} labels=${room.parts || target.parts ? spanLabels(room.parts ? room : target, '24h') : HOURS} fmt=${v => nf(v, 1) + '°'} height=${150} empty=${room.empty} />
  </div>`;
}

function LightScreen({ id, st, act }) {
  const used = useRecords19('uso')(homeModel().recorded(id, 'power'), 'today');
  const scenes = [
    ['read', ['Lectura', 'Reading'], 100, 4200],
    ['relax', ['Relax', 'Relax'], 45, 2700],
    ['night', ['Noche', 'Night'], 10, 2200],
  ];
  const warm = 1 - ((st.ct ?? 3000) - 2200) / (6500 - 2200);
  const lit = st.on ? 0.25 + (st.bri ?? 50) / 200 : 0;
  return html`<div className="dev">
    <button type="button" className=${cx('lamp', st.on && 'on')} onClick=${() => act({ fn: 'power', to: flipOf(st) }, onOff(flipOf(st)))} style=${{ '--glow': `rgba(255, ${Math.round(170 + 60 * (1 - warm))}, ${Math.round(80 + 150 * (1 - warm))}, ${lit})` }}><${Ic} n="bulb" s=${44} w=${1.6} /><b title=${assumedTip(st)}>${uOn(st, st.bri == null ? T('Prendida', 'On') : `${st.bri} %`, T('Apagada', 'Off'))}</b></button>
    <div className="col" style=${{ gap: 4 }}><span className="sub">${T('Brillo', 'Brightness')}</span><${URange} cls="bigrange" value=${st.bri} min=${1} max=${100} label=${T('Brillo', 'Brightness')} onSet=${v => act({ fn: 'bright', to: v })} /></div>
    <div className="col" style=${{ gap: 4 }}><span className="sub">${T('Tono', 'Tone')} · ${uWith(st.ct, ' K', 0)}</span><${URange} cls="bigrange ct" value=${st.ct} min=${2200} max=${6500} step=${100} label=${T('Tono', 'Tone')} onSet=${v => act({ fn: 'ct', to: v })} /></div>
    <div className="sec"><span>${T('Escenas', 'Scenes')}</span></div>
    <div className="modes three">${scenes.map(([id, n, b, k]) => html`<button key=${id} type="button" className=${cx('mode', st.bri === b && st.ct === k && 'on')} onClick=${() => act({ fn: 'scene', to: id, bri: b, ct: k }, T(...n))}><${Ic} n=${id === 'night' ? 'moon' : id === 'read' ? 'sun' : 'bulb'} s=${20} /><span>${T(...n)}</span></button>`)}</div>
    <div className="r2"><${Ic} n="flash" s=${17} c="#5F6E66" /><span>${T('Consumo hoy', 'Used today')}</span><b>${kwhOf(used)}</b><span></span></div>
  </div>`;
}

function CurtainScreen({ st, act }) {
  const open = st.pos;
  const side = `${50 - (open ?? 100) / 2}%`;
  const share = `${uNum(open, 0)} % ${T('abierta', 'open')}`;
  return html`<div className="dev">
    <div className=${cx('window', open == null && 'nd')}><div className="sky"></div><span className="panel-l" style=${{ width: side }}></span><span className="panel-r" style=${{ width: side }}></span><b title=${assumedTip(st)}>${open == null ? uOn(st, T('Abierta', 'Open'), T('Cerrada', 'Closed')) : st.assumed ? uAsk(share) : share}</b></div>
    <${URange} cls="bigrange" value=${open} min=${0} max=${100} label=${T('Posición', 'Position')} onSet=${v => act({ fn: 'position', to: v })} />
    <div className="modes three">
      <button type="button" className="mode" onClick=${() => act({ fn: 'coverPad', to: 'open' }, T('Abrir', 'Open'))}><${Ic} n="open" s=${22} w=${2.2} /><span>${T('Abrir', 'Open')}</span></button>
      <button type="button" className="mode" onClick=${() => act({ fn: 'coverPad', to: 'stop' }, T('Detener', 'Stop'))}><${Ic} n="stop" s=${20} w=${2} /><span>${T('Detener', 'Stop')}</span></button>
      <button type="button" className="mode" onClick=${() => act({ fn: 'coverPad', to: 'close' }, T('Cerrar', 'Close'))}><${Ic} n="closeArr" s=${22} w=${2.2} /><span>${T('Cerrar', 'Close')}</span></button>
    </div>
    <div className="row" style=${{ gap: 6 }}>${[0, 25, 50, 75, 100].map(p => html`<button key=${p} type="button" className=${cx('chan', open === p && 'on')} onClick=${() => act({ fn: 'position', to: p }, p + ' %')}>${p} %</button>`)}</div>
    <div className="card pad row" style=${{ gap: 10, alignItems: 'center' }}><${Ic} n="clock" s=${18} c="#5F6E66" /><span className="col"><b style=${{ fontWeight: 500 }}>${W('CurtainScreen.auto', '') || '—'}</b><span className="sub">${W('CurtainScreen.autoName', '')}</span></span></div>
  </div>`;
}

const srcIcon = n => (/^tv$|antenna|tuner/i.test(n) ? 'tv' : /hdmi|input|^av/i.test(n) ? 'input' : 'apps');

function TvScreen({ id, st, act }) {
  const read = useRecords19('uso');
  const lit = read(homeModel().recorded(id, 'on'), '24h', 1, m => (m.mean * m.known) / HOUR_MS);
  const today = read(homeModel().recorded(id, 'on'), 'today');
  const min = today.full ? Math.round((today.whole.mean * today.whole.known) / 60000) : null;
  const SRC = st.source && !(st.sources || []).includes(st.source) ? [st.source, ...st.sources] : st.sources || [];
  return html`<div className="dev">
    <div className="hero"><div className="col"><span className="sub">${T('Ahora', 'Now')}</span><b className="big" style=${{ fontSize: 28 }}>${uOn(st, st.source || T('Prendida', 'On'), T('Apagada', 'Off'))}</b><span className=${cx('state', st.on && 'on')} title=${assumedTip(st)}>${uOn(st, T('Prendida', 'On'), T('Apagada', 'Off'))} · ${T('volumen', 'volume')} ${uNum(st.vol, 0)}</span></div><div className="kpis"><div><span className="sub">${T('Hoy', 'Today')}</span><b>${min == null ? '—' : `${min >= 60 ? Math.floor(min / 60) + ' h ' : ''}${min % 60} min`}</b></div><div><span className="sub">${T('Consumo', 'Power')}</span><b>${uWatts(st.power)}</b></div></div></div>
    <div className="sec"><span>${T('Entrada', 'Input')}</span></div>
    ${!SRC.length && html`<span className="sub">—</span>`}<div className="modes four">${SRC.map(n => html`<button key=${n} type="button" className=${cx('mode', st.source === n && 'on')} onClick=${() => act({ fn: 'source', to: n }, n)}><${Ic} n=${srcIcon(n)} s=${18} /><span>${n}</span></button>`)}</div>
    <div className="sec"><span>${T('Prendida · 24 h', 'On · 24 h')}</span></div>
    <${LineChart} series=${[{ values: lit.values, color: '#8E6FD8', area: true, name: '' }]} labels=${lit.parts ? spanLabels(lit, '24h') : HOURS} fmt=${v => nf(v * 60, 0) + ' min'} yMin=${0} yMax=${1} height=${120} empty=${lit.empty} />
  </div>`;
}

const USO_S = {};

const typeOf = id => (homeModel().symbol(id) || {}).type || '';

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
  const mine = !!S.s && S.s.id === id;
  if (!mine && !USO_S[id]) USO_S[id] = makeInit(kind, id);
  const L = liveOf(id),
    own = mine ? S.s : USO_S[id];
  const sends = !!orders19();
  const st = {
    ...own,
    live: true,
    sends,
    order: orderOf(id),
    ctlVal: Object.fromEntries(own.controls.map(c => [c.id, ctlLive(c, L)])),
  };
  READ = readOf(kind, id);
  return html`<div className="usebody"><${ControlBody} s=${st} set=${() => sends || toast(notSent())} helpBtn=${true} mode="use" onSend=${(c, t, how) => {
    if (t === '@inactive') toast(noButton(c));
    else if (t === '@open') toast(T('Ya está abierto', 'Already open'));
    else uPress(id, c, t, how, toast);
  }} /></div>`;
}

function UsoPiece({ id, kind, c, toast, onOpen }) {
  READ = readOf(kind, id);
  return html`<${Ctl} c=${c} v=${ctlLive(c, liveOf(id))} live=${true} onV=${orders19() ? undefined : () => toast(notSent())} place="plan" st=${GS.style} onSend=${(t, how) => (t === '@open' ? onOpen() : uPress(id, c, t, how, toast))} />`;
}

const lastClean = past => {
  const m = past.marks || [];
  const last = m.map(x => x.value).lastIndexOf('cleaning');
  if (last < 0) return '';
  let i = last;
  while (i && ['cleaning', 'paused'].includes(m[i - 1].value)) i--;
  while (m[i].value !== 'cleaning') i++;
  if (!i) return '';
  const spent = m.slice(i, last + 1).reduce((n, x, k) => n + (x.value === 'cleaning' ? (m[i + k + 1] ? m[i + k + 1].at : Date.now()) - x.at : 0), 0);
  const known = !m[last + 1] || m[last + 1].value != null;
  return [uWhen(m[i].at), known && Math.round(spent / 60000) + ' min'].filter(Boolean).join(' · ');
};

function RobotScreen({ id, st, act }) {
  const past = useRecords19('uso')(homeModel().recorded(id, 'on'), '7d');
  const ask = (fn, to) =>
    act({ fn, to }, fn === 'clean' && to === false ? T('Pausar', 'Pause') : ctlName(ROBOT_CTLS[fn]));
  const ROOMS = W('RobotScreen.rooms', []);
  const bat = st.battery,
    suc = String(st.suction).toLowerCase();
  const SUC = [
    ['quiet', T('Silencio', 'Quiet')],
    ['std', T('Normal', 'Standard')],
    ['turbo', 'Turbo'],
    ['max', T('Máx.', 'Max')],
  ];
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Estado', 'State')}</span><b className="big" style=${{ fontSize: 28 }}>${uState(st.state)}</b></div>
      <div className="batt" style=${{ background: `conic-gradient(${bat < 20 ? '#D0453A' : bat < 40 ? '#D98B1F' : '#3F8F5F'} ${bat ?? 0}%, #E3E7E1 0)` }}><div><${Ic} n="battery" s=${16} /><b>${uWith(bat, ' %', 0)}</b></div></div>
    </div>
    <div className="remote light">
      <div className="rm-row" style=${{ justifyContent: 'center', gap: 10 }}>
        <${Ctl} c=${ROBOT_CTLS.clean} v=${st.cleaning} live=${true} onV=${() => {}} place="panel" onSend=${() => ask('clean', st.cleaning == null ? undefined : !st.cleaning)} />
        <${Ctl} c=${ROBOT_CTLS.dock} v=${null} onV=${() => {}} place="panel" onSend=${() => ask('dock')} />
      </div>
      <div className="rm-row" style=${{ justifyContent: 'center', gap: 10 }}><${Ctl} c=${ROBOT_CTLS.spot} v=${null} onV=${() => {}} place="panel" onSend=${() => ask('spot')} /><${Ctl} c=${ROBOT_CTLS.locate} v=${null} onV=${() => {}} place="panel" onSend=${() => ask('locate')} /></div>
    </div>
    <div className="sec"><span>${T('Ambientes a limpiar', 'Rooms to clean')}</span></div>
    ${!ROOMS.length && html`<span className="sub">—</span>`}<div className="rooms">${ROOMS.map(([id, n, w, h, x, y]) => html`<button key=${id} type="button" className="room-b" style=${{ gridColumn: `${x + 1} / span ${w}`, gridRow: `${y + 1} / span ${h}` }} onClick=${() => act({ fn: 'rooms', to: id }, T(...n))}>${T(...n)}</button>`)}</div>
    <div className="r2"><${Ic} n="wind" s=${17} c="#5F6E66" /><span>${T('Succión', 'Suction')}</span><${Seg} small=${true} value=${FN_WORDS[suc] || suc} options=${SUC} onChange=${v => act({ fn: 'suction', to: v }, T('Succión', 'Suction'))} label=${T('Succión', 'Suction')} /><span>${st.suction == null ? '—' : ''}</span></div>
    <div className="r2"><${Ic} n="clock" s=${17} c="#5F6E66" /><span>${T('Última limpieza', 'Last clean')}</span><span className="sub">${lastClean(past) || W('RobotScreen.lastClean', '') || (past.full ? '—' : past.empty)}</span><span></span></div>
  </div>`;
}

function ClimateScreen({ id, st }) {
  const [range, setRange] = useState('24h');
  const cosy = st.temp != null && st.tempUnit === '°C' && st.temp >= 20 && st.temp <= 24;
  const read = useRecords19('uso');
  const [temp, hum] = ['temp', 'humidity'].map(f => read(homeModel().recorded(id, f), range));
  const today = read(homeModel().recorded(id, 'temp'), 'today').whole;
  const labels = r => (r.parts ? spanLabels(r, range) : HOURS);
  const celsius = st.tempUnit === '°C';
  return html`<div className="dev">
    <div className="hero">
      <div className="col"><span className="sub">${T('Temperatura', 'Temperature')}</span><b className="big">${uNum(st.temp)}<small>${st.temp == null ? '' : st.tempUnit}</small></b>${cosy && html`<span className="state on">${T('Confortable', 'Comfortable')}</span>`}</div>
      <div className="kpis"><div><span className="sub">${T('Humedad', 'Humidity')}</span><b>${uWith(st.humidity, ' %', 0)}</b></div><div><span className="sub">${T('Hoy', 'Today')}</span><b>${today && today.known ? uNum(today.min) + '–' + uNum(today.max) + '°' : '—'}</b></div></div>
    </div>
    <div className="row" style=${{ justifyContent: 'flex-end' }}><${Seg} small=${true} value=${range} options=${[
      ['24h', '24 h'],
      ['7d', T('7 días', '7 days')],
    ]} onChange=${setRange} label=${T('Período', 'Period')} /></div>
    <${LineChart} series=${[{ values: temp.values, color: '#D98B1F', area: true, name: '' }]} labels=${labels(temp)} fmt=${v => nf(v, 1) + '°'} band=${celsius ? [20, 24] : null} height=${160} empty=${temp.empty} />
    ${celsius && html`<span className="sub"><i className="bandkey"></i>${T('Confortable', 'Comfortable')} · 20–24 °</span>`}
    <div className="sec"><span>${T('Humedad', 'Humidity')}</span></div>
    <${LineChart} series=${[{ values: hum.values, color: '#3F7FBF', area: true, name: '' }]} labels=${labels(hum)} fmt=${v => nf(v, 0) + '%'} height=${120} empty=${hum.empty} />
    <div className="r2"><${Ic} n="battery" s=${17} c="#5F6E66" /><span>${T('Batería', 'Battery')}</span><b>${uWith(st.battery, ' %', 0)}</b><span></span></div>
  </div>`;
}

function MuteBtn({ alert, toast }) {
  const [busy, setBusy] = useState(false);
  const until = at => T('Silenciada hasta', 'Muted until') + ' ' + uWhen(at);
  if (alert.silenced)
    return html`<button type="button" className="btn" disabled=${true} title=${until(alert.silenced)} aria-label=${until(alert.silenced)}><${Ic} n="volumeOff" s=${16} />${T('Hasta', 'Until') + ' ' + uWhen(alert.silenced)}</button>`;
  const mute = async () => {
    const silence = alertSilencer();
    if (!silence) return toast(notSent());
    setBusy(true);
    const got = await silence(alert.key);
    setBusy(false);
    toast(
      got.until
        ? until(got.until)
        : got.code === 'unknown_alert'
          ? T('Esa alerta ya terminó', 'That alert is over')
          : got.code === 'connection_lost' || got.code === 'invalid_answer'
            ? T('Sin confirmación del servidor', 'Not confirmed by the server')
            : T('No se pudo silenciar', 'Could not mute it'),
    );
  };
  return html`<button type="button" className="btn" disabled=${busy} aria-busy=${busy} onClick=${mute}><${Ic} n="bell" s=${16} />${T('Silenciar 1 h', 'Mute 1 h')}</button>`;
}

const openedToday = (past, source) => {
  if (!past.known) return [];
  const [from, now] = [past.parts[0].from, Date.now()];
  const all = past.marks.map((m, i) => [m.at, past.marks[i + 1] ? past.marks[i + 1].at : now, source.read(m.value)]);
  return all
    .filter(([a, b, on]) => on === 1 && b > from)
    .reduce((r, [a, b]) => (r.length && r[r.length - 1][1] === a ? [...r.slice(0, -1), [r[r.length - 1][0], b]] : [...r, [a, b]]), [])
    .map(([a, b]) => [(Math.max(a, from) - from) / HOUR_MS, (b - from) / HOUR_MS, a >= from]);
};

const sinceOf = (past, source, on) => {
  const m = past.marks || [];
  let i = m.length - 1;
  if (!past.known || on == null || source.read(m[i].value) !== Number(on)) return '';
  while (i && source.read(m[i - 1].value) === Number(on)) i--;
  if (i) return m[i - 1].value == null ? '' : T('Desde', 'Since') + ' ' + uWhen(m[i].at);
  return m[0].at <= Date.now() - 24 * HOUR_MS ? T('Hace más de un día', 'For over a day') : '';
};

function DoorScreen({ id, st, toast }) {
  const past = useRecords19('uso')(homeModel().recorded(id, 'on'), 'today');
  const opens = openedToday(past, homeModel().recorded(id, 'on')),
    alerts = (alertList() || []).filter(a => a.id === id);
  const d0 = new Date(),
    nowAt = ((d0.getHours() + d0.getMinutes() / 60) / 24) * 100;
  return html`<div className="dev">
    <div className=${cx('hero', st.on && 'alert')}><div className="col"><span className="sub">${(homeModel().symbol(id) || {}).name || ''}</span><b className="big" title=${assumedTip(st)}>${liveText(id)}</b><span className="sub">${sinceOf(past, homeModel().recorded(id, 'on'), st.on) || W('DoorScreen.since', '')}</span></div>${st.on && html`<span className="halo-mini"></span>`}</div>
    ${alerts.map(
      alert => html`<div key=${alert.key} className="card pad col" style=${{ gap: 8, borderColor: '#F0C98A', background: '#FFF7EA' }}>
      <span className="row" style=${{ gap: 8, alignItems: 'center' }}><${Ic} n="warn" s=${18} c="#D98B1F" w=${2} /><b style=${{ fontWeight: 500 }} title=${uWhen(alert.since)}>${alert.what}</b><span className="chip-live" style=${{ background: SEVC[alert.sev] }}>${T(...SEVN[alert.sev])}</span></span>
      <div className="row" style=${{ gap: 6 }}><${MuteBtn} alert=${alert} toast=${toast} /><button type="button" className="btn" onClick=${() => {
        showSymbol(id);
        storeSet({ open: { rules: true }, flash: 'mod-rules' });
        go('ficha');
      }}><${Ic} n="pencil" s=${16} />${T('Editar alerta', 'Edit alert')}</button></div>
    </div>`,
    )}
    <div className="sec"><span>${T('Aperturas de hoy', 'Opened today')} · ${past.full ? opens.filter(o => o[2]).length : past.known ? '—' : past.empty}</span></div>
    <div className="timeline">${opens.map(([a, b], i) => html`<i key=${i} style=${{ left: `${(a / 24) * 100}%`, width: `${Math.max(0.6, ((b - a) / 24) * 100)}%` }} title=${`${Math.floor(a)}:${String(Math.round((a % 1) * 60)).padStart(2, '0')}`}></i>`)}<b style=${{ left: `${nowAt}%` }}></b></div>
    <div className="row sub" style=${{ justifyContent: 'space-between', fontSize: 11 }}><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div>
    <div className="r2"><${Ic} n="battery" s=${17} c="#5F6E66" /><span>${T('Batería', 'Battery')}</span><b>${uWith(st.battery, ' %', 0)}</b><span></span></div>
  </div>`;
}

function FridgeScreen({ id, st }) {
  const read = useRecords19('uso');
  const source = homeModel().recorded(id, 'power');
  const [day, used] = [read(source, '24h', 1, m => m.mean / 1000), read(source, 'today')];
  return html`<div className="dev">
    <div className="hero"><div className="col"><span className="sub">${T('Consumo ahora', 'Using now')}</span><b className="big">${st.power == null ? '—' : html`${uWatts(st.power).split(' ')[0]}<small> ${uWatts(st.power).split(' ')[1]}</small>`}</b></div><div className="kpis"><div><span className="sub">${T('Hoy', 'Today')}</span><b>${kwhOf(used)}</b></div><div><span className="sub">${T('Adentro', 'Inside')}</span><b>${st.temp == null ? '—' : uNum(st.temp) + ' ' + st.tempUnit}</b></div></div></div>
    <div className="sec"><span>${T('Consumo · 24 h', 'Power · 24 h')}</span></div>
    <${LineChart} series=${[{ values: day.values, color: '#D98B1F', area: true, name: '' }]} labels=${day.parts ? spanLabels(day, '24h') : HOURS} fmt=${v => nf(v, 2)} unit=" kW" yMin=${0} height=${150} empty=${day.empty} />
  </div>`;
}

function Uso() {
  const [sel, setSel] = useState('');
  const [toastMsg, setToast] = useState('');
  const [ptab, setPtab] = useState('screen');
  const [map, setMap] = useState(false);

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

  const act = (wish, what) => uSend(sel, wish, setToast, what);
  useOrders19('uso', o => setToast(orderSaid(o)));
  const holdTimer = useRef(null);
  const held = useRef(false);
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const dev = uDev().find(d => d.id === sel);
  const devLive = dev ? liveOf(dev.id) : null;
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
            const on = ['ac', 'light', 'tv', 'fan', 'purifier', 'custom'].includes(d.kind) ? L.on : true;
            const ring =
              d.kind === 'ac' && L.on && L.temp != null
                ? `conic-gradient(#3F8F5F ${Math.max(0, Math.min(100, ((L.temp - 16) / 14) * 100))}%, #E3E7E1 0)`
                : 'transparent';
            return html`<div key=${d.id} className=${cx('usym', sel === d.id && 'picked', d.kind === 'door' && L.on && GS.anim !== 'none' && 'alerting', d.kind === 'light' && L.on && 'glow', animOf(d))} style=${{ left: d.x, top: d.y }}>
            <span className="usym-ring" style=${{ background: ring }}>
              <button type="button" className="usym-body" onPointerDown=${down(d)} onPointerUp=${upFn(d)} onPointerLeave=${() => clearTimeout(holdTimer.current)} onClick=${e => e.detail === 0 && tap(d)} onContextMenu=${e => {
                e.preventDefault();
                openCtl(d);
              }} aria-label=${T(...d.name)} title=${T(...d.name)} style=${{ color: on ? '#1F2A24' : '#9AA59F', '--uc': colorOf(d.id) }}><${Ic} n=${d.icon} s=${21} /></button>
            </span>
            ${d.kind === 'ac' && L.on && html`<i className="uled" style=${{ background: L.mode === 'cool' ? '#3F7FBF' : FN.acMode.colors[L.mode] || '#9AA59F' }}></i>`}
            ${d.kind === 'door' && L.on && alertsOn(d.id) && html`<i className="ubadge">${alertsOn(d.id)}</i>`}
            ${orderOf(d.id) && html`<${OrderMark} o=${orderOf(d.id)} />`}
            <span className="utag" title=${assumedTip(L)}>${liveText(d.id)}</span>
          </div>`;
          })}
        ${Object.keys(uPlan())
          .filter(id => !hidden(id))
          .map(id => {
            const d = uDev().find(x => x.id === id);
            const [dx, dy] = uPlanAt()[id];
            return html`<div key=${'p-' + id} className="pctl" style=${{ left: d.x + dx, top: d.y + dy }}><${UsoPiece} id=${id} kind=${d.kind} c=${uPlan()[id]} toast=${setToast} onOpen=${() => {
              openCtl(d);
              setToast(T('Control completo de', 'Full control of') + ' ' + T(...d.name));
            }} /></div>`;
          })}
      </div>
      <${RoomBar19} rooms=${rooms3().map(([id, n]) => [id, n])} room=${zoom.room} setRoom=${id => setZoom({ room: id, k: 1 })} alerts=${roomAlerts()} min=${chipMin} setMin=${setChipMin} />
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
        <span className="sym-icon-btn sm"><${Ic} n=${dev.icon} s=${22} />${orderOf(dev.id) && html`<${OrderMark} o=${orderOf(dev.id)} />`}</span>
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
        ${dev.kind === 'energy' && html`<${EnergyScreen} id=${dev.id} />`}
        ${dev.kind === 'ac' && html`<${AcScreen} id=${dev.id} st=${devLive} act=${act} />`}
        ${dev.kind === 'light' && html`<${LightScreen} id=${dev.id} st=${devLive} act=${act} />`}
        ${dev.kind === 'cover' && html`<${CurtainScreen} st=${devLive} act=${act} />`}
        ${dev.kind === 'climate' && html`<${ClimateScreen} id=${dev.id} st=${devLive} />`}
        ${dev.kind === 'door' && html`<${DoorScreen} id=${dev.id} st=${devLive} toast=${setToast} />`}
        ${dev.kind === 'fridge' && html`<${FridgeScreen} id=${dev.id} st=${devLive} />`}
        ${dev.kind === 'tv' && html`<${TvScreen} id=${dev.id} st=${devLive} act=${act} />`}
        ${dev.kind === 'robot' && html`<${RobotScreen} id=${dev.id} st=${devLive} act=${act} />`}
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
      <div className="panel-body"><${NowCards} blocks=${N.home} room=${zoom.room} onOpen=${id => {
        setSel(id);
        setPtab('screen');
      }} toast=${setToast} /></div>`
      }
    </aside>
  </div>`;
}

const assumedRow = id => {
  const L = liveOf(id);
  if (!L.assumed && homeModel().symbol(id)?.stateSource.readingType !== 'sendOnly') return [];
  const [yes, no] = onWords(id);
  const v = L.assumed ? [L.assumed.on ? yes : no, uWhen(L.assumed.at)].filter(Boolean).join(' · ') : '—';
  return [['send', ['Estado supuesto', 'Assumed state'], v]];
};

const DEV_LOG = W('DEV_LOG', {});

const readingNow = r =>
  typeof r.v === 'number'
    ? uNum(r.v, 2) + (r.u ? ' ' + r.u : '')
    : r.v == null || ['unavailable', 'unknown'].includes(r.v)
      ? '—'
      : uState(String(r.v));

const diagOf = id => [
  ...homeModel()
    .entitiesOf(id)
    .map(e => ['haInfo', ['Entidad', 'Entity'], e]),
  ...Object.values(homeModel().readTable(id)).map(r => [
    r.icon || 'gauge',
    r.n,
    readingNow(r),
  ]),
  ...assumedRow(id),
];

function DevExtras({ id, toast }) {
  const [diag, setDiag] = useState(false);
  const log = DEV_LOG[id] || [],
    dg = diagOf(id);
  return html`<div className="dev dex">
    <div className="sec"><span>${T('Actividad de hoy', 'Today’s activity')}</span></div>
    ${log.length ? html`<div className="dex-log">${log.map(([t, x], i) => html`<div key=${i} className="dex-row"><span className="dex-t">${t}</span><span>${T(...x)}</span></div>`)}</div>` : html`<${ActivityLog} id=${id} at="uso" />`}
    <button type="button" className="dex-fold" aria-expanded=${diag} onClick=${() => setDiag(!diag)}><${Ic} n="info" s=${16} /><span>${T('Diagnóstico', 'Diagnostics')}</span><${Ic} n=${diag ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
    ${diag && html`<div className="dex-diag">${dg.map(([ic, n, val], i) => html`<div key=${i} className="r2"><${Ic} n=${ic} s=${16} c="#5F6E66" /><span>${T(...n)}</span><b className=${n[0] === 'Entidad' ? 'mono' : ''}>${Array.isArray(val) ? T(...val) : val}</b><span></span></div>`)}</div>`}
    <button type="button" className="btn dex-ha" onClick=${() => toast(T('Abre este aparato en Home Assistant.', 'Opens this device in Home Assistant.'))}><${Ic} n="haInfo" s=${16} />${T('Abrir en Home Assistant', 'Open in Home Assistant')}</button>
  </div>`;
}

const LAYERS = [
  ['devices', ['Dispositivos', 'Devices'], 'remote'],
  ['infra', ['Infraestructura', 'Infrastructure'], 'lan'],
];

function NowCards({ blocks, room, onOpen, toast }) {
  return html`<div className="nowp">${blocks.map(b => html`<section key=${b.id} className="ncard" aria-label=${b.title || T(...nowType(b.type)[1])}><div className="ncard-h"><${Ic} n=${nowType(b.type)[2]} s=${14} w=${2} /><span className="ell">${b.title || T(...nowType(b.type)[1])}</span></div><${NowBody} b=${b} room=${room} onOpen=${onOpen} toast=${toast} /></section>`)}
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
