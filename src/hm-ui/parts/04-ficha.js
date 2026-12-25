const POS = ['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se'];

const POS_NAME = {
  nw: ['Arriba a la izquierda', 'Top left'],
  n: ['Arriba', 'Top'],
  ne: ['Arriba a la derecha', 'Top right'],
  w: ['Izquierda', 'Left'],
  c: ['Dentro', 'Inside'],
  e: ['Derecha', 'Right'],
  sw: ['Abajo a la izquierda', 'Bottom left'],
  s: ['Abajo', 'Bottom'],
  se: ['Abajo a la derecha', 'Bottom right'],
};

function Pos9({ value, onChange, centre }) {
  return html`<div className="pos9" role="radiogroup" aria-label=${T('Lugar', 'Place')}>
    ${POS.map(p => (p === 'c' && !centre ? html`<span key=${p} className="pos9-c"></span>` : html`<button key=${p} type="button" role="radio" aria-checked=${value === p} className=${cx('pos9-b', value === p && 'on')} title=${T(...POS_NAME[p])} aria-label=${T(...POS_NAME[p])} onClick=${() => onChange(p)}><i></i></button>`))}
  </div>`;
}

const KIND_OF = f =>
  f.sub === 'seq'
    ? ['seq', T('Secuencia', 'Sequence'), 'playlist']
    : f.sub === 'brand'
      ? ['brand', T('Botón de app', 'App button'), 'apps']
      : {
          toggle: ['toggle', T('Prender / apagar', 'On / off'), 'power'],
          action: ['action', T('Botón', 'Button'), 'push'],
          value: ['level', T('Nivel', 'Level'), 'slider'],
          rel: ['level', T('Nivel', 'Level'), 'slider'],
          options: ['options', T('Opciones', 'Options'), 'listSel'],
          pad: ['block', T('Bloque', 'Block'), 'grid4'],
          info: ['info', T('Información', 'Information'), 'gauge'],
        }[f.k];

const MAX_PLAN = 4;

function Share2({ v, disabled, onSet }) {
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : String(Math.round(v * 100) / 100);
  const commit = x => {
    if (x !== '' && Number.isFinite(+x)) onSet(+x);
    setDraft(null);
  };
  return html`<input className="tx n" type="number" step="0.01" value=${shown} disabled=${disabled} onChange=${e => (e.nativeEvent && e.nativeEvent.inputType ? setDraft(e.target.value) : commit(e.target.value))} onBlur=${e => draft !== null && commit(e.target.value)} onKeyDown=${e => e.key === 'Enter' && commit(e.target.value)} />`;
}

const SHOW = {
  text: ['Texto', 'Text', 'text'],
  badge: ['Globo con número', 'Number bubble', 'badge'],
  ring: ['Anillo', 'Ring', 'ring'],
  fill: ['Relleno', 'Fill', 'fill'],
  border: ['Borde', 'Border', 'borderIc'],
  led: ['LED', 'LED', 'led'],
  iconColor: ['Color del ícono', 'Icon colour', 'iconColour'],
};

const firstKey = kind => Object.keys(READ).find(k => READ[k].kind === kind) || Object.keys(READ)[0];

const firstRule = () => {
  const src = firstKey('num'),
    r = READ[src];
  return r.kind === 'enum'
    ? { src, op: '=', value: r.opts[0] }
    : { src, op: '>', value: Math.round((r.min + r.max) / 2) };
};

const SEV = { info: ['Info', 'Info'], warn: ['Aviso', 'Warning'], crit: ['Crítico', 'Critical'] };

const PAL = {
  home: ['#4F7A5A', '#7FA37A', '#C9A66B', '#D98B1F', '#D0453A', '#B2577F', '#6F6BB8', '#4F8FBF', '#3E9C9C', '#5F6E66'],
  pastel: [
    '#A8D5BA',
    '#F6D6AD',
    '#F7B7A3',
    '#E8A9C9',
    '#C7B8EA',
    '#A7C7E7',
    '#B5E2E0',
    '#F3E8A6',
    '#D9D2C5',
    '#C2CCC4',
  ],
  vivid: ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#00ACC1', '#1E88E5', '#5E35B1', '#D81B60', '#6D4C41', '#212121'],
  earth: ['#8D6E63', '#A1887F', '#C0A080', '#B5833C', '#9C6B3E', '#6B8E23', '#556B2F', '#8F9779', '#A0522D', '#5D4037'],
  greys: ['#111111', '#333333', '#555555', '#777777', '#999999', '#BBBBBB', '#DDDDDD', '#F0F0F0', '#4F7A5A', '#8FB38B'],
};

const ANIM_ON_ = [
  ['none', ['Nada', 'Nothing'], 'nothing'],
  ['flash', ['Destello', 'Flash'], 'flash'],
  ['ripple', ['Onda', 'Ripple'], 'target'],
  ['soft', ['Se enciende suave', 'Soft fade-in'], 'sun'],
  ['pop', ['Rebote', 'Pop'], 'sync'],
];

const ANIM_WHILE_ = [
  ['none', ['Nada', 'Nothing'], 'nothing'],
  ['glow', ['Resplandor', 'Glow'], 'sun'],
  ['breathe', ['Respira', 'Breathes'], 'halo'],
  ['spin', ['Gira el ícono', 'Icon spins'], 'fan'],
  ['waves', ['Ondas', 'Waves'], 'wind'],
  ['blink', ['Parpadea', 'Blinks'], 'eye'],
];

const hexA = (h, a) => {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

const isDark = h => {
  if (!/^#[0-9a-f]{6}$/i.test(h || '')) return false;
  const n = parseInt(h.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 150;
};

const readValue = (s, it) => (s.test[it.id] !== undefined ? s.test[it.id] : READ[it.src].v);

function itemColor(it, v) {
  if (it.colorMode === 'ranges') {
    const hit = (it.ranges || []).find(g => v >= g.from && v <= g.to);
    return hit ? hit.color : it.color;
  }
  if (it.colorMode === 'state') return (it.states || {})[v] || it.color;
  return it.color;
}

function itemText(it, v) {
  const r = READ[it.src];
  if (r.kind === 'enum') return T(...stateName(v));
  if (v == null) return (it.label ? it.label + ' ' : '') + '—';
  let t = fmtNum(v, it.decimals);
  if (it.unit && r.u) t += (r.u === '%' ? '' : ' ') + r.u;
  return (it.label ? it.label + ' ' : '') + t;
}

function alertActive(s) {
  const act = s.alerts.filter(
    a =>
      a.on &&
      READ[a.src] &&
      (() => {
        const v = READ[a.src].v;
        if (v == null) return false;
        return a.op === '>' ? v > a.value : a.op === '<' ? v < a.value : a.op === '=' ? v === a.value : v !== a.value;
      })(),
  );
  if (s.simulate) act.push({ id: 'sim', sev: 'crit', name: T('Alerta simulada', 'Simulated alert') });
  const order = ['info', 'warn', 'crit'];
  const top = act.reduce((m, a) => (order.indexOf(a.sev) > order.indexOf(m) ? a.sev : m), act.length ? 'info' : '');
  return { list: act, count: act.length, sev: top };
}

const anchor = (pos, w, h, pad) => {
  const hw = w / 2 + pad,
    hh = h / 2 + pad,
    k = 0.82;
  return (
    {
      n: [0, -hh],
      s: [0, hh],
      e: [hw, 0],
      w: [-hw, 0],
      ne: [hw * k, -hh * k],
      nw: [-hw * k, -hh * k],
      se: [hw * k, hh * k],
      sw: [-hw * k, hh * k],
      c: [0, 0],
    }[pos] || [0, 0]
  );
};

const TAG_TF = {
  n: 'translate(-50%,-100%)',
  s: 'translate(-50%,0)',
  e: 'translate(0,-50%)',
  w: 'translate(-100%,-50%)',
  ne: 'translate(0,-100%)',
  nw: 'translate(-100%,-100%)',
  se: 'translate(0,0)',
  sw: 'translate(-100%,0)',
};

const TAG_GAP = { n: [0, -5], s: [0, 5], e: [5, 0], w: [-5, 0], ne: [3, -3], nw: [-3, -3], se: [3, 3], sw: [-3, 3] };

function showState(s) {
  const drawn = [s.kind, s.tmpl, REMOTE_KIND[s.remote]].find(k => KINDS[k]) || KIND_LIST[0];
  STORE.kind = drawn;
  STORE.sel = s.id || '';
  STORE.s = KINDS[s.tmpl] ? s : { ...s, tmpl: drawn };
  if (STORE.sel) homeModel().select(STORE.sel);
  STORE.subs.forEach(f => f());
}

function showSymbol(id) {
  if (STORE.sel === id && STORE.s && STORE.s.id === id) return;
  const sym = homeModel().symbol(id);
  if (sym) showState(makeInit(sym.type, id));
}

const symIc = s => (KINDS[s.kind] ? kindIc(s.kind) : s.icon || 'shape');

const ON_OFF = /^(binary_sensor|switch|input_boolean|fan|light|humidifier|siren)\.[^#]*$/;

function readSym(s) {
  const K = KINDS[s.kind];
  if (!s.id)
    return Object.fromEntries(
      Object.entries((K || KINDS.ac).read).map(([r, R]) => [r, { ...R, src: ['', ''], v: null }]),
    );
  const all = readOf(s.kind, s.id);
  for (const a of s.alerts)
    if (!all[a.src]) {
      const kind = typeof a.value === 'number' ? 'num' : 'enum';
      const opts = kind === 'enum' ? [a.value] : [];
      all[a.src] = {
        n: [a.src, a.src],
        src: ['', ''],
        code: '',
        v: null,
        u: '',
        kind,
        min: 0,
        max: 100,
        opts,
        icon: '',
      };
    }
  if (K) return all;
  const own = homeModel().readTable(s.id);
  const used = r => [
    ...s.data.filter(d => d.src === r).flatMap(d => Object.keys(d.states || {})),
    ...s.alerts.filter(a => a.src === r).map(a => String(a.value)),
  ];
  return Object.fromEntries(
    Object.entries(all)
      .filter(([r]) => r in own || r.includes('.') || s.alerts.some(a => a.src === r))
      .map(([r, R]) => {
        const onOff = ON_OFF.test(own[r] ? own[r].entity + (own[r].attribute ? '#' : '') : r);
        const kind = onOff ? 'enum' : R.kind;
        const now = R.v === null || R.v === undefined ? [] : [String(R.v)];
        const opts = [...new Set([...(R.opts || []), ...(onOff ? ['on', 'off'] : []), ...now, ...used(r)])];
        return [r, { ...R, u: R.u || '', kind, opts: kind === 'enum' ? opts : R.opts }];
      }),
  );
}

function Sym(props) {
  const shared = READ;
  READ = readSym(props.s);
  try {
    return SymBody(props);
  } finally {
    READ = shared;
  }
}

function SymBody({ s, size, onPart, drag, dragId, showTargets, fx }) {
  const k = s.scale / 100;
  let h = Math.round(size * k),
    w = h;
  if (s.shape === 'pill') w = Math.round(h * 1.75);
  if (s.shape === 'dot') {
    w = 16;
    h = 16;
  }
  const sk = SYM_SKIN[pickStyle(s.symStyle)](s.kind),
    auto = !s.color;
  const rad =
    s.shape === 'circle' || s.shape === 'dot'
      ? '50%'
      : s.shape === 'pill'
        ? '999px'
        : s.shape === 'icon'
          ? '12px'
          : auto
            ? sk.rad
            : '30%';
  const items = s.data.filter(d => d.visible);
  const ring = items.find(d => d.show === 'ring');
  const pad = ring ? { s: 3, m: 5, l: 8 }[ring.width] + 2 : 0;
  const al = alertActive(s);
  const sevC = al.count ? s.sevColors[al.sev] : '';
  const base = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#FFFFFF';
  const borderIt = items.find(d => d.show === 'border');
  const iconIt = items.find(d => d.show === 'iconColor');
  const centre = items.find(d => d.show === 'text' && d.pos === 'c');
  const W = w + pad * 2,
    H = h + pad * 2;
  const part = (kind, id) => e => {
    if (onPart) {
      e.stopPropagation();
      onPart(kind, id);
    }
  };
  let ringBg = 'transparent';
  if (ring) {
    const v = readValue(s, ring);
    const r = READ[ring.src];
    const pct = r.kind === 'num' ? Math.max(0, Math.min(100, ((v - ring.min) / (ring.max - ring.min || 1)) * 100)) : 0;
    ringBg = `conic-gradient(${itemColor(ring, v)} ${pct.toFixed(1)}%, ${ring.empty} 0)`;
  }
  const border =
    s.alertLook.border && sevC
      ? `3px solid ${sevC}`
      : borderIt
        ? `3px solid ${itemColor(borderIt, readValue(s, borderIt))}`
        : auto
          ? sk.bd
          : '0';
  const fg = iconIt
    ? itemColor(iconIt, readValue(s, iconIt))
    : s.shape === 'icon'
      ? '#1F2A24'
      : auto
        ? sk.fg
        : isDark(base) && s.opacity > 50
          ? '#FFFFFF'
          : '#1F2A24';
  const iz = Math.max(12, Math.round((s.shape === 'pill' ? h : Math.min(w, h)) * (centre ? 0.38 : 0.5)));
  const outside = items.filter(d => ['text', 'badge', 'led'].includes(d.show) && d.pos !== 'c');
  const fillIt = items.find(d => d.show === 'fill');
  let fillEl = null;
  if (fillIt) {
    const v = readValue(s, fillIt);
    let pct = Math.max(0, Math.min(1, (v - fillIt.min) / (fillIt.max - fillIt.min || 1)));
    if (fillIt.invert) pct = 1 - pct;
    const pos =
      fillIt.from === 't'
        ? { left: 0, right: 0, top: 0, height: `${pct * 100}%` }
        : fillIt.from === 'l'
          ? { left: 0, top: 0, bottom: 0, width: `${pct * 100}%` }
          : { left: 0, right: 0, bottom: 0, height: `${pct * 100}%` };
    fillEl = html`<i className="sym-fill" onClick=${part('data', fillIt.id)} style=${{ ...pos, background: hexA(itemColor(fillIt, v), 0.6) }}></i>`;
  }
  const alAnim = s.alertLook.anim || (s.alertLook.halo ? 'halo' : 'none');
  return html`<div className=${cx('sym', fx && fx.cls, ring && 'has-ring', borderIt && 'has-border')} style=${{ width: W, height: H, '--as': fx ? fx.speed : 1, '--fxc': (s.anim && s.anim.color) || KIND_COLOR[s.kind] || '#4F8FBF' }}>
    <i className="sym-fx" style=${{ borderRadius: s.shape === 'pill' ? 999 : rad }}></i><i className="sym-fx2" style=${{ borderRadius: s.shape === 'pill' ? 999 : rad }}></i>
    ${al.count && alAnim === 'halo' ? html`<span className=${cx('halo', GS.anim === 'none' && 'still')} style=${{ borderRadius: s.shape === 'pill' ? 999 : rad, '--hc': sevC }} onClick=${part('alert')}></span>` : null}
    <div className=${cx('sym-ring', dragId === ring?.id && 'drag')} style=${{ width: W, height: H, padding: pad, borderRadius: s.shape === 'pill' ? 999 : rad, background: ringBg }} onClick=${ring ? part('data', ring.id) : undefined}>
      <button type="button" className="sym-body" onClick=${part('body')} aria-label=${s.name} title=${s.name} style=${{ width: w, height: h, borderRadius: rad, border, background: s.shape === 'icon' ? 'transparent' : auto ? sk.bg : hexA(base, s.opacity / 100), opacity: auto && s.shape !== 'icon' ? Math.max(0.35, s.opacity / 100) : undefined, color: fg, boxShadow: s.shape === 'icon' ? 'none' : auto ? sk.sh : '0 1px 4px rgba(0,0,0,.25)', overflow: fillEl ? 'hidden' : undefined, fontFamily: auto ? sk.font : undefined, backdropFilter: auto && sk.blur ? 'blur(6px)' : undefined }}>
        ${fillEl}
        ${s.shape !== 'dot' && html`<${Ic} n=${symIc(s)} s=${iz} />`}
        ${centre && s.shape !== 'dot' && html`<span className="sym-c" onClick=${part('data', centre.id)} style=${{ fontSize: Math.max(9, Math.round(h * { s: 0.18, m: 0.22, l: 0.27 }[centre.size])), color: itemColor(centre, readValue(s, centre)) === '#1F2A24' ? (auto ? sk.fg : isDark(base) ? '#FFFFFF' : '#1F2A24') : itemColor(centre, readValue(s, centre)) }}>${itemText(centre, readValue(s, centre))}</span>`}
      </button>
    </div>
    ${outside.map(d => {
      const [ax, ay] = anchor(d.pos, w, h, pad);
      const v = readValue(s, d),
        c = itemColor(d, v);
      const common = { position: 'absolute', left: W / 2 + ax, top: H / 2 + ay };
      const down = drag ? e => drag(e, d) : undefined;
      if (d.show === 'led')
        return html`<span key=${d.id} className=${cx('sym-led', dragId === d.id && 'drag')} onPointerDown=${down} onClick=${part('data', d.id)} title=${T(...SHOW.led)} style=${{ ...common, background: c }}></span>`;
      if (d.show === 'badge')
        return html`<span key=${d.id} className=${cx('sym-badge', dragId === d.id && 'drag')} onPointerDown=${down} onClick=${part('data', d.id)} style=${{ ...common, background: c, color: isDark(c) ? '#FFFFFF' : '#1F2A24' }}>${READ[d.src].kind === 'num' ? Math.round(v) : T(...stateName(v)).slice(0, 3)}</span>`;
      const [gx, gy] = TAG_GAP[d.pos];
      return html`<span key=${d.id} className=${cx('sym-tag', dragId === d.id && 'drag')} onPointerDown=${down} onClick=${part('data', d.id)} style=${{ ...common, left: common.left + gx, top: common.top + gy, transform: TAG_TF[d.pos], color: c, fontSize: { s: 10.5, m: 12, l: 14 }[d.size] }}>${d.icon && html`<${Ic} n=${d.icon} s=${12} w=${2} />`}${itemText(d, v)}</span>`;
    })}
    ${
      al.count && s.alertLook.mark !== 'none'
        ? (() => {
            const [ax, ay] = anchor(s.alertLook.pos, w, h, pad);
            return html`<span className="sym-alert" onClick=${part('alert')} title=${al.list.map(a => a.name).join(' · ')} style=${{ left: W / 2 + ax, top: H / 2 + ay, background: sevC }}>${s.alertLook.mark === 'number' ? al.count : html`<${Ic} n="warn" s=${11} w=${2.4} c="#fff" />`}</span>`;
          })()
        : null
    }
    ${
      showTargets &&
      POS.map(p => {
        const [ax, ay] = anchor(p, w, h, pad);
        return html`<i key=${p} className=${cx('target', p === 'c' && 'c')} style=${{ left: W / 2 + ax, top: H / 2 + ay }}></i>`;
      })
    }
  </div>`;
}

function Ficha() {
  const S = useStore();
  if (!S.s) S.s = makeInit(S.kind);
  READ = readSym(S.s);
  useEffect(() => {
    READ = readSym(S.s);
  });
  return html`<${FichaInner} key=${S.kind + HOME_GEN} kind=${S.kind} setKind=${storeKind} s=${S.s} />`;
}

function FichaInner({ kind, setKind, s }) {
  READ = readSym(s);
  const set = storeSet;
  const [dragId, setDragId] = useState('');
  const [dragging, setDragging] = useState('');
  const [last] = useState({});
  const previewRef = useRef(null);
  useEffect(() => {
    if (!s.flash) return;
    const el = document.getElementById(s.flash);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const t = setTimeout(() => set({ flash: '' }), 1600);
    return () => clearTimeout(t);
  }, [s.flash]);
  useEffect(() => {
    if (!s.toast) return;
    const t = setTimeout(() => set({ toast: '' }), 2600);
    return () => clearTimeout(t);
  }, [s.toast]);
  const toast = t => set({ toast: t });
  const help = k => ({ helpOpen: !!s.help[k], onHelp: () => set(o => ({ help: { ...o.help, [k]: !o.help[k] } })) });
  const openMod = (id, extra = {}) => set(o => ({ open: { ...o.open, [id]: true }, ...extra }));
  const toggleMod = id => set(o => ({ open: { [id]: !o.open[id] } }));
  const updList = (key, id, patch) =>
    set(o => ({
      [key]: o[key].map(x => (x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)),
    }));
  const al = alertActive(s);
  const ANIM_ON = ANIM_ON_.map(([v, l, i]) => [v, T(...l), i]),
    ANIM_WHILE = ANIM_WHILE_.map(([v, l, i]) => [v, T(...l), i]);
  const askDel = (key, text, yes) => set({ ask: { key, text, yes } });

  const pw = s.controls.find(c => c.fn === 'power' || c.fn === 'clean');
  const devOn = pw ? !!s.ctlVal[pw.id] : s.devOn !== false;
  const [fxOn, setFxOn] = useState(false),
    [chg, setChg] = useState(false);
  const prevOn = useRef(devOn),
    prevVals = useRef('');
  const replayOn = () => {
    setFxOn(false);
    setTimeout(() => setFxOn(true), 20);
    setTimeout(() => setFxOn(false), 1300);
  };
  useEffect(() => {
    if (devOn && !prevOn.current) replayOn();
    prevOn.current = devOn;
  }, [devOn]);
  useEffect(() => {
    const k = JSON.stringify(s.ctlVal) + JSON.stringify(s.test);
    if (prevVals.current && prevVals.current !== k) {
      setChg(true);
      const t = setTimeout(() => setChg(false), 650);
      prevVals.current = k;
      return () => clearTimeout(t);
    }
    prevVals.current = k;
  }, [s.ctlVal, s.test]);
  const togglePower = () => {
    if (pw) set(o => ({ ctlVal: { ...o.ctlVal, [pw.id]: !o.ctlVal[pw.id] } }));
    else set(o => ({ devOn: !(o.devOn !== false) }));
  };
  const fx = {
    speed: { s: 1.6, n: 1, f: 0.6 }[s.anim.speed] || 1,
    cls: cx(
      GS.anim === 'all' && devOn && s.anim.while !== 'none' && 'a-w-' + s.anim.while,
      GS.anim === 'all' && fxOn && s.anim.on !== 'none' && 'a-o-' + s.anim.on,
      GS.anim === 'all' && chg && s.anim.change !== 'none' && 'a-chg',
      GS.anim !== 'none' && al.count && 'a-al-' + (s.alertLook.anim || 'halo'),
      !devOn && 'is-off',
    ),
  };

  const onPart = s.use
    ? null
    : (kind, id) => {
        if (kind === 'body') openMod('look', { flash: 'mod-look' });
        else if (kind === 'data')
          set(o => ({
            open: { ...o.open, indicators: true },
            data: o.data.map(d => ({ ...d, open: d.id === id ? true : d.open })),
            flash: 'fx-' + id,
          }));
        else if (kind === 'alert') openMod('rules', { flash: 'mod-rules' });
        else if (kind === 'ctl')
          set(o => ({
            open: { ...o.open, controls: true },
            controls: o.controls.map(c => (c.id === id ? { ...c, open: true, tab: 'plan' } : c)),
            flash: 'ct-' + id,
          }));
      };
  const GLABEL = v =>
    ({
      '': T('Automático (abre el control completo)', 'Automatic (opens the full control)'),
      '@screen': T('Abre su pantalla', 'Opens its screen'),
      '@more-info': T('Abre la ficha de Home Assistant', 'Opens the Home Assistant info'),
      '@navigate': T('Abre una página de Home Assistant', 'Opens a Home Assistant page'),
      '@url': T('Abre un enlace o una app', 'Opens a link or an app'),
      '@choose': T('Muestra un menú de opciones', 'Shows a menu of options'),
      '@none': T('No hace nada', 'Does nothing'),
    })[v] ?? T('Usa', 'Uses') + ' «' + ctlName(s.controls.find(c => c.id === v) || { fn: 'cButton' }) + '»';
  const onSymbolUse = () => {
    if (!s.use) return;
    set(o => ({ symSel: !o.symSel }));
    if (s.tap === '') set({ useView: 'control' });
    else toast(GLABEL(s.tap));
  };

  const noRead = Object.keys(READ).length ? '' : T('Este símbolo no tiene lecturas', 'This symbol has no readings');
  const { w: planW, h: planH } = homeModel().planSize();
  const [cxp, cyp] = [px2(s.posX * planW), px2(s.posY * planH)];
  const symSize = 46;
  const planCtls = s.controls.filter(c => c.plan.on);
  const kOf = c => (c.plan.grow ? s.scale / 100 : 1);
  const setVal = id => u =>
    set(o => ({ ctlVal: { ...o.ctlVal, [id]: typeof u === 'function' ? u(o.ctlVal[id]) : u } }));
  const sayUse = c => t => {
    if (t === '@inactive') {
      toast(T(`«${ctlName(c)}» todavía no tiene su botón aprendido.`, `«${ctlName(c)}» has no learned button yet.`));
      return;
    }
    if (t === '@open') {
      set({ useView: 'control' });
      return;
    }
    if (t === '@power') {
      togglePower();
      return;
    }
    toast(`${ctlName(c)} · ${T('envía', 'sends')} «${t}»`);
  };
  const symHalf = () => {
    const k = s.scale / 100;
    const h = Math.round(symSize * k);
    const w = s.shape === 'pill' ? Math.round(h * 1.75) : s.shape === 'dot' ? 16 : h;
    const ring = s.data.find(q => q.visible && q.show === 'ring');
    const pad = ring ? { s: 3, m: 5, l: 8 }[ring.width] + 2 : 0;
    return [w / 2 + pad, h / 2 + pad];
  };

  const dragCtl = (e, c, always) => {
    if (s.use && !always) return;
    e.preventDefault();
    e.stopPropagation();
    const k = kOf(c),
      sx = e.clientX,
      sy = e.clientY,
      ox = c.plan.dx,
      oy = c.plan.dy;
    let moved = false;
    const move = ev => {
      const dx = ev.clientX - sx,
        dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (c.plan.locked) return;
      moved = true;
      setDragging(c.id);
      updList('controls', c.id, x => ({
        plan: { ...x.plan, at: '', dx: Math.round((ox + dx / k) / 2) * 2, dy: Math.round((oy + dy / k) / 2) * 2 },
      }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDragging('');
      if (!moved)
        set(o => ({
          open: { ...o.open, controls: true },
          controls: o.controls.map(x => (x.id === c.id ? { ...x, open: true, tab: 'plan' } : x)),
          flash: 'ct-' + c.id,
        }));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const resizeCtl = (e, c) => {
    e.preventDefault();
    e.stopPropagation();
    const k = kOf(c),
      sx = e.clientX,
      sy = e.clientY,
      [w0, h0] = boxOf(c, 'plan');
    const move = ev =>
      updList('controls', c.id, x => ({
        plan: {
          ...x.plan,
          fine: true,
          w: Math.max(24, Math.min(260, Math.round(w0 + ((ev.clientX - sx) * 2) / k))),
          h: Math.max(24, Math.min(240, Math.round(h0 + ((ev.clientY - sy) * 2) / k))),
        },
      }));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const planEl = (c, where) => {
    const k = kOf(c),
      inPv = where === 'pv',
      live = s.use && !inPv;
    if (live && (c.plan.vis === 'zoom' || (c.plan.vis === 'select' && !s.symSel))) return null;
    const pos = inPv
      ? { left: `calc(50% + ${c.plan.dx * k}px)`, top: `calc(50% + ${c.plan.dy * k}px)` }
      : { left: cxp + c.plan.dx * k, top: cyp + c.plan.dy * k };
    return html`<div key=${c.id} className=${cx('pctl', !live && 'edit', dragging === c.id && 'drag', c.plan.locked && 'locked', s.flash === 'ct-' + c.id && 'flash')} style=${pos} onPointerDown=${live ? undefined : e => dragCtl(e, c, inPv)} title=${live ? ctlName(c) : ctlName(c) + (c.plan.locked ? ' · ' + T('fijo', 'locked') : '')}>
      <div className=${cx('pctl-in', !live && 'inert')} style=${k !== 1 ? { transform: `scale(${k})` } : null}><${Ctl} c=${c} v=${s.ctlVal[c.id]} onV=${setVal(c.id)} place="plan" st=${pickStyle(c.plan.style, s.symStyle)} onSend=${sayUse(c)} /></div>
      ${!live && c.plan.vis !== 'always' && html`<i className="pvis" title=${c.plan.vis === 'zoom' ? T('Se ve al acercar el plano', 'Shows when zoomed in') : T('Se ve al tocar el símbolo', 'Shows when the symbol is tapped')}><${Ic} n=${c.plan.vis === 'zoom' ? 'zoomIn' : 'tap'} s=${11} w=${2.2} /></i>`}
      ${!live && c.plan.locked && html`<i className="pvis l"><${Ic} n="lock" s=${10} w=${2.2} /></i>`}
      ${!live && !c.plan.locked && html`<i className="prsz" onPointerDown=${e => resizeCtl(e, c)} title=${T('Arrastrá para agrandar o achicar', 'Drag to resize')}></i>`}
    </div>`;
  };

  const shapes = [
    ['', T('Según el tipo', 'By type'), 'auto'],
    ['circle', T('Círculo', 'Circle'), 'circle'],
    ['pill', T('Píldora', 'Pill'), 'pill'],
    ['dot', T('Punto chico', 'Small dot'), 'dot'],
    ['icon', T('Sólo el ícono', 'Icon only'), 'circleOff'],
  ];
  const palList = s.palette === 'mine' ? s.mine : PAL[s.palette] || PAL.home;

  const startDrag = (e, d) => {
    e.preventDefault();
    e.stopPropagation();
    setDragId(d.id);
    const box = previewRef.current;
    const move = ev => {
      ev.preventDefault();
    };
    const up = ev => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDragId('');
      if (!box) return;
      const r = box.getBoundingClientRect();
      const x = ev.clientX - (r.left + r.width / 2),
        y = ev.clientY - (r.top + r.height / 2);
      const k = s.scale / 100;
      let hh = Math.round(64 * k),
        ww = hh;
      if (s.shape === 'pill') ww = Math.round(hh * 1.75);
      if (s.shape === 'dot') {
        ww = 16;
        hh = 16;
      }
      const ring = s.data.find(q => q.visible && q.show === 'ring');
      const pad = ring ? { s: 3, m: 5, l: 8 }[ring.width] + 2 : 0;
      let best = d.pos,
        bd = Infinity;
      for (const p of POS) {
        if (p === 'c' && d.show !== 'text') continue;
        const [ax, ay] = anchor(p, ww, hh, pad);
        const dd = (ax - x) ** 2 + (ay - y) ** 2;
        if (dd < bd) {
          bd = dd;
          best = p;
        }
      }
      updList('data', d.id, { pos: best });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const addData = type =>
    set(o => {
      const id = 'd' + Date.now();
      const src = ['led', 'border', 'iconColor'].includes(type) ? firstKey('enum') : firstKey('num');
      const r = READ[src];
      const item = {
        id,
        show: type,
        src,
        visible: true,
        open: true,
        pos: type === 'text' ? 's' : 'ne',
        icon: '',
        label: '',
        decimals: '0',
        unit: true,
        size: 'm',
        colorMode: r.kind === 'enum' ? 'state' : 'fixed',
        color: SHOW_DEFAULT[type],
        empty: '#E3E7E1',
        min: r.min ?? 0,
        max: r.max ?? 100,
        width: 'm',
        ranges: [],
        states: Object.fromEntries((r.opts || []).map((o, i) => [o, STATE_COLORS[i % STATE_COLORS.length]])),
        from: 'b',
        invert: false,
      };
      return { data: [...o.data.map(d => ({ ...d, open: false })), item], addingData: false, flash: 'fx-' + id };
    });
  const rangeIssues = (it, r) => {
    const out = [];
    const sorted = [...it.ranges].map((g, i) => ({ ...g, i })).sort((a, b) => a.from - b.from);
    it.ranges.forEach((g, i) => {
      const msgs = [];
      if (g.from > g.to) msgs.push(['bad', T('«Desde» es mayor que «hasta».', '«From» is above «to».')]);
      const prev = sorted.filter(x => x.i !== i && x.from <= g.from).pop();
      if (prev && prev.to > g.from)
        msgs.push([
          'warn',
          T(
            `Se superpone con el rango ${prev.i + 1}: vale el primero.`,
            `Overlaps range ${prev.i + 1}: the first one wins.`,
          ),
        ]);
      out.push(msgs);
    });
    return out;
  };

  const G_GROUPS = [
    [
      T('Abrir', 'Open'),
      [
        ['', 'auto', T('Automático', 'Automatic')],
        ['@screen', 'screen', T('Su pantalla', 'Its screen')],
        ['@more-info', 'haInfo', T('Ficha de HA', 'HA info')],
      ],
    ],
    [
      T('Ir a', 'Go to'),
      [
        ['@navigate', 'page', T('Página de HA', 'HA page')],
        ['@url', 'web', T('Enlace o app', 'Link or app')],
      ],
    ],
    [
      T('Otros', 'Other'),
      [
        ['@choose', 'menu', T('Menú de opciones', 'Options menu')],
        ['@none', 'nothing', T('Nada', 'Nothing')],
      ],
    ],
    [
      T('Usar un control', 'Use a control'),
      s.controls.filter(c => FN[c.fn].k !== 'info').map(c => [c.id, c.icon || FN[c.fn].ic, ctlName(c)]),
    ],
  ];
  const gFind = v => G_GROUPS.flatMap(g => g[1]).find(o => o[0] === v) || ['', 'auto', T('Automático', 'Automatic')];
  const SIMPLE = [
    ['', T('Control completo', 'Full control')],
    ['@screen', T('Su pantalla', 'Its screen')],
    ['@more-info', T('Ficha de HA', 'HA info')],
    ['@navigate', T('Página de HA', 'HA page')],
    ['@url', T('Enlace o app', 'Link or app')],
  ];

  const nRead = Object.values(s.readings).filter(Boolean).length;
  const MOD_DEF = {
    device: ['link', T('Dispositivo', 'Device')],
    indicators: ['gauge', T('Indicadores', 'Indicators')],
    rules: ['bell', T('Alertas', 'Alerts')],
    gestures: ['tap', T('Gestos', 'Gestures')],
    anim: ['sparkle', T('Animaciones', 'Animations')],
    controls: ['remote', T('Controles', 'Controls')],
  };
  const removeMod = id =>
    askDel(
      'mod-' + id,
      T(
        `¿Quitar el módulo «${MOD_DEF[id][1]}»? Se pierde lo que configuraste en él (después podés deshacerlo).`,
        `Remove the «${MOD_DEF[id][1]}» module? What you set up in it is lost (you can undo it afterwards).`,
      ),
      () => set(o => ({ mods: o.mods.filter(x => x !== id), undo: o.mods, open: { ...o.open, [id]: false } })),
    );
  const ORDER = ['device', 'indicators', 'rules', 'gestures', 'anim', 'controls'];
  const has = id => s.mods.includes(id);

  const formName = (fn, fm) => {
    const x = formsOf(fn).find(q => q[0] === fm);
    return x ? T(...x[1]) : '';
  };
  const others = homeModel()
    .symbols()
    .filter(x => x.id !== s.id && x.position)
    .map(x => {
      const p = planPx(x.position);
      return [x.id, p.x, p.y, (KINDS[x.type] || {}).icon || x.icon || 'shape'];
    })
    .filter(([, x, y]) => Math.hypot(x - cxp, y - cyp) > 90);

  return html`<div className="f2">
    <div className="stage">
      <${PlanBg} />
      ${rooms3().map(([id, n, , at]) => html`<span key=${id} className="room" style=${{ left: at[0], top: at[1] }}>${T(...n)}</span>`)}
      ${others.map(([id, x, y, n]) => html`<span key=${id} className="psym" style=${{ left: x, top: y }}><${Ic} n=${n} s=${20} /></span>`)}
      <div className=${cx('sym-at', !s.use && 'editing')} style=${{ left: cxp, top: cyp }} onClick=${e => {
        e.stopPropagation();
        onSymbolUse();
      }}>
        <${Sym} s=${s} size=${symSize} onPart=${onPart} fx=${fx} />
      </div>
      ${has('controls') && planCtls.map(c => planEl(c, 'stage'))}
      ${s.map && html`<${SymbolMap} s=${s} fx=${fx} onClose=${() => set({ map: false })} onEdit=${(mod, flash) => set(o => ({ map: false, use: false, open: { ...o.open, [mod]: true }, flash }))} />`}
      <div className="tooltop">
      <div className="modebar" title=${T('En «Usar» los controles del plano funcionan: tocá, deslizá o mantené apretado.', 'In «Use» the plan controls work: tap, swipe or hold.')}>
        <button type="button" className=${cx('sg', !s.use && 'on')} onClick=${e => {
          e.stopPropagation();
          set({ use: false });
        }}><${Ic} n="pencil" s=${15} w=${2} />${T('Editar', 'Edit')}</button>
        <button type="button" className=${cx('sg', s.use && 'on')} onClick=${e => {
          e.stopPropagation();
          set({ use: true });
        }}><${Ic} n="tap" s=${15} w=${2} />${T('Usar', 'Use')}</button>
      </div>
        <button type="button" className=${cx('addbtn', s.addDev && 'on')} onClick=${e => {
          e.stopPropagation();
          set({ addDev: !s.addDev });
        }} title=${T('Agregar aparato', 'Add device')} aria-label=${T('Agregar aparato', 'Add device')} aria-pressed=${!!s.addDev}><${Ic} n="plus" s=${20} w=${2} /></button>
      </div>
      <span className="stage-hint">${s.use ? T('Probá los controles: tocá, deslizá o mantené apretado', 'Try the controls: tap, swipe or hold') : T('Tocá una parte del símbolo para editarla · arrastrá los controles para moverlos', 'Tap a part of the symbol to edit it · drag the controls to move them')}</span>
      ${s.toast && html`<div className="toast">${s.toast}</div>`}
    </div>

    <aside className="panel">
      ${s.addDev && html`<div className="adp-over"><${AddDevicePanel} onClose=${() => set({ addDev: false })} toast=${toast} /></div>`}
      <div className="sheet-head" style=${{ gridTemplateColumns: (NAV.length ? '32px ' : '') + '52px minmax(0, 1fr) auto' }}>${NAV.length ? html`<button type="button" className="ib" onClick=${() => navBack()} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>` : null}
        <button type="button" className="sym-icon-btn" onClick=${() => toast(T('Abre el selector de íconos, igual que hoy.', 'Opens the icon picker, same as today.'))} title=${T('Ícono del dispositivo', 'Device icon')} aria-label=${T('Ícono del dispositivo', 'Device icon')}><${Ic} n=${symIc(s)} s=${26} /></button>
        <div className="col" style=${{ gap: 4, minWidth: 0 }}>
          <input className="title-in" value=${s.name} onChange=${e => set({ name: e.target.value })} aria-label=${T('Nombre del dispositivo', 'Device name')} />
          <label className="space"><${Ic} n="marker" s=${15} /><select value=${s.room} onChange=${e => set({ room: e.target.value })} aria-label=${T('Espacio', 'Space')}>${homeModel()
            .home()
            .spaces.filter(sp => (sp.zone && sp.zone.length) || sp.id === s.room)
            .map(
              sp => html`<option key=${sp.id} value=${sp.id}>${sp.name}</option>`,
            )}<option value="">${T('Sin espacio', 'No space')}</option></select></label>
        </div>
        <span className="hbtns"><label className=${cx('infra19', s.infra && 'on')} title=${T('Infraestructura: se oculta en el uso diario', 'Infrastructure: hidden in everyday use')}><${Ic} n="lan" s=${16} /><${Tog} on=${s.infra} onChange=${v => set({ infra: v })} label=${T('Infraestructura', 'Infrastructure')} /></label><button type="button" className="ib" onClick=${() => set({ ask: { key: 'device', label: T('Borrar', 'Delete'), text: LANG === 'es' ? `¿Borrar «${s.name}» del plano? Se pierden su aspecto, sus indicadores, sus alertas y sus controles en el plano.` : `Delete «${s.name}» from the plan? Its look, indicators, alerts and plan controls are lost.`, yes: () => toast(LANG === 'es' ? `«${s.name}» se borró. «Deshacer» lo trae de vuelta.` : `«${s.name}» was deleted. «Undo» brings it back.`) } })} aria-label=${T('Borrar aparato', 'Delete device')} title=${T('Borrar aparato', 'Delete device')}><${Ic} n="trash" s=${17} /></button>${!NAV.length && html`<button type="button" className="ib" onClick=${() => leaveEdit19()} aria-label=${T('Cerrar', 'Close')} title=${T('Cerrar', 'Close')}><${Ic} n="close" s=${18} w=${2} /></button>`}</span>
      </div>
      ${
        s.use && s.useView === 'control'
          ? html`<div className="panel-body"><div className="usehead"><button type="button" className="ib" data-hm-back="" onClick=${() => set({ useView: '' })} title=${T('Volver a la ficha', 'Back to the sheet')}><${Ic} n="chevLeft" s=${18} w=${2} /></button><b>${T('Control completo', 'Full control')}</b></div><div className="usebody"><${ControlBody} s=${s} set=${set} helpBtn=${true} mode="use" onSend=${(c, t) => sayUse(c)(t)} /></div></div>`
          : html`<div className="panel-body">
        <${PerifStage19} s=${s} set=${set} fx=${fx} planCtls=${planCtls} kOf=${kOf} setVal=${setVal} sayUse=${sayUse} previewRef=${previewRef} startDrag=${startDrag} dragId=${dragId} updList=${updList} symHalf=${symHalf} devOn=${devOn} togglePower=${togglePower} tab=${s.open.perif || s.open.indicators ? (s.open.indicators ? 'indicators' : s.open.anim ? 'anim' : s.open.controls ? 'controls' : s.ptab || 'controls') : ''} />

        <${Mod} id="look" icon="palette" title=${T('Aspecto', 'Look')} sum=${`${s.scale} % · ${shapes.find(x => x[0] === s.shape)[1]} · ${T(...STYLES[pickStyle(s.symStyle)].n)}${s.symStyle ? '' : ' (' + T('general', 'global') + ')'}`} open=${s.open.look} onToggle=${() => toggleMod('look')} flash=${s.flash} ...${help('look')} helpText=${T('Tamaño: qué tan grande se ve al lado de los demás.\nTamaño por espacio: su tamaño cuando hacés zoom a un espacio.\nOpacidad: 0 % transparente, 100 % sólido.\nForma: al pasar el mouse ves el nombre de cada una.\nColor: tocalo para elegir de la paleta, otro color o automático.', 'Size: how big it looks next to the others.\nSize in room view: its size when you zoom into one space.\nOpacity: 0 % see-through, 100 % solid.\nShape: hover to see each name.\nColour: tap it to choose from the palette, another colour or automatic.')}>
          <${Row} icon="resize" label=${T('Tamaño', 'Size')}><input type="range" min="50" max="250" step="5" value=${s.scale} onChange=${e => set({ scale: +e.target.value })} aria-label=${T('Tamaño', 'Size')} /><span className="num"><input type="number" min="50" max="250" step="5" value=${s.scale} onChange=${e => set({ scale: +e.target.value })} aria-label="%" />%</span><//>
          <${Row} icon="crop" label=${T('Tamaño por espacio', 'Size in room view')}><input type="range" min="50" max="250" step="5" value=${s.roomScale} onChange=${e => set({ roomScale: +e.target.value })} aria-label=${T('Tamaño por espacio', 'Size in room view')} /><span className="num"><input type="number" value=${s.roomScale} onChange=${e => set({ roomScale: +e.target.value })} aria-label="%" />%</span><//>
          <${Row} icon="opacity" label=${T('Opacidad del fondo', 'Background opacity')}><input type="range" min="0" max="100" step="5" value=${s.opacity} onChange=${e => set({ opacity: +e.target.value })} aria-label=${T('Opacidad', 'Opacity')} /><span className="num"><input type="number" value=${s.opacity} onChange=${e => set({ opacity: +e.target.value })} aria-label="%" />%</span><//>
          <${Row} icon="shape" label=${T('Forma', 'Shape')} wide><${Seg} value=${s.shape} options=${shapes} onChange=${v => set({ shape: v })} label=${T('Forma', 'Shape')} /><//>
          <${Row} icon="palette" label=${T('Estilo', 'Style')} wide><${StylePick} value=${s.symStyle || ''} inherit=${true} inheritLabel=${T('Como el general', 'As the global one')} onChange=${v => set({ symStyle: v })} /><//>
          <${Row} icon="palette" label=${T('Color', 'Colour')} wide>
            <button type="button" className="colbtn" onClick=${() => set(o => ({ colOpen: !o.colOpen }))} aria-expanded=${s.colOpen} title=${T('Abrir los colores', 'Open the colours')}><span className="cdot" style=${{ background: s.color || 'conic-gradient(#4F7A5A, #D98B1F, #4F8FBF, #B2577F, #4F7A5A)' }}></span><span>${s.color || T('Automático', 'Automatic')}</span><${Ic} n=${s.colOpen ? 'chevUp' : 'chevDown'} s=${16} w=${2} c="#6B7A72" /></button>
          <//>
          ${
            s.colOpen &&
            html`<div className="subpanel">
            <div className="row" style=${{ gap: 4 }}>
              <select className="sel" value=${s.palette} onChange=${e => set({ palette: e.target.value })} aria-label=${T('Paleta', 'Palette')}><option value="home">${T('Hogar', 'Home')}</option><option value="pastel">Pastel</option><option value="vivid">${T('Vivos', 'Vivid')}</option><option value="earth">${T('Tierra', 'Earth')}</option><option value="greys">${T('Grises', 'Greys')}</option><option value="mine">${T('Mi paleta', 'My palette')}</option></select>
              <button type="button" className="ib" onClick=${() => {
                if (s.color && !s.mine.includes(s.color)) set(o => ({ mine: [...o.mine, o.color] }));
                toast(T('Guardado en Mi paleta', 'Saved in My palette'));
              }} title=${T('Agregar este color a Mi paleta', 'Add this colour to My palette')}><${Ic} n="plusC" /></button>
              <button type="button" className="ib" disabled=${!(s.palette === 'mine' && s.mine.includes(s.color))} onClick=${() => set(o => ({ mine: o.mine.filter(c => c !== o.color) }))} title=${T('Quitar este color de Mi paleta', 'Remove this colour from My palette')}><${Ic} n="minusC" /></button>
            </div>
            <div className="swgrid">
              ${palList.map(c => html`<button key=${c} type="button" className=${cx('sw', s.color === c && 'on')} style=${{ background: c }} title=${c} aria-label=${c} onClick=${() => set({ color: c, colOpen: false })}></button>`)}
              <label className="swb" title=${T('Otro color', 'Other colour')}><${Ic} n="dropper" s=${14} w=${2} /><input type="color" value=${s.color || '#4F7A5A'} onChange=${e => set({ color: e.target.value.toUpperCase() })} aria-label=${T('Otro color', 'Other colour')} /></label>
              <button type="button" className=${cx('swb', !s.color && 'on')} onClick=${() => set({ color: '', colOpen: false })} title=${T('Automático', 'Automatic')}><${Ic} n="sparkle" s=${14} w=${2} /></button>
            </div>
          </div>`
          }
        <//>

        ${
          has('device') &&
          html`<${Mod} id="device" icon="link" title=${T('Dispositivos', 'Devices')} sum=${s.standalone ? T('No necesita vínculo', 'Needs no link') : `${1 + (s.links || []).filter(l => l.id !== 'ha:' + s.device).length} · ${nRead} ${T('lecturas', 'readings')}`} open=${s.open.device} onToggle=${() => toggleMod('device')} flash=${s.flash} ...${help('device')} helpText=${T('Une el símbolo con un dispositivo de Home Assistant y elige qué lecturas puede mostrar. Cambiar el dispositivo conserva los controles.\n«No necesita vínculo»: para símbolos que son sólo un dibujo o un recordatorio.', 'Connects the symbol to a Home Assistant device and chooses which readings it can show. Changing the device keeps the controls.\n«Needs no link»: for symbols that are only a drawing or a reminder.')} onRemove=${() => removeMod('device')}>
          <${Devices19} s=${s} set=${set} nRead=${nRead} toast=${toast} />
        <//>`
        }

        ${
          (has('indicators') || has('anim') || has('controls')) &&
          html`<${Mod} id="perif" icon="sparkle" title=${T('Accesorios', 'Accessories')} sum=${`${s.data.filter(d => d.visible).length} ${T('datos', 'data')} · ${planCtls.length} ${T('en el plano', 'on the plan')}`} open=${!!(s.open.perif || s.open.indicators || s.open.anim || s.open.controls)} onToggle=${() => toggleMod('perif')} flash=${s.flash} ...${help('perif')} helpText=${T('Todo lo que se ve alrededor del símbolo: sus datos (anillos, números, luces), su animación y los controles que van a su lado en el plano. La vista de arriba queda fija mientras editás y se puede simular: prendido, alerta, tocado y cerca. Se abre una parte a la vez.', 'Everything around the symbol: its data (rings, numbers, lights), its animation and the controls next to it on the plan. The preview on top stays while you edit and can be simulated: on, alert, tapped and zoomed in. One part opens at a time.')}>
          <div className="ptabs19" role="tablist">${[
            ['indicators', 'gauge', T('Datos', 'Data'), s.data.length],
            ['anim', 'sparkle', T('Animación', 'Animation'), ''],
            ['controls', 'push', T('Botones', 'Buttons'), planCtls.length + '/' + MAX_PLAN],
          ]
            .filter(([k]) => has(k))
            .map(
              ([k, ic, n, c]) =>
                html`<button key=${k} type="button" role="tab" aria-selected=${(s.open.indicators ? 'indicators' : s.open.anim ? 'anim' : s.open.controls ? 'controls' : s.ptab || 'controls') === k} className=${cx('ptab19', (s.open.indicators ? 'indicators' : s.open.anim ? 'anim' : s.open.controls ? 'controls' : s.ptab || 'controls') === k && 'on')} onClick=${() => set({ ptab: k, open: { perif: true } })}><${Ic} n=${ic} s=${15} />${n}${c !== '' ? html`<i>${c}</i>` : null}</button>`,
            )}</div>
          <div className="perif19">
          ${
            (s.open.indicators
              ? 'indicators'
              : s.open.anim
                ? 'anim'
                : s.open.controls
                  ? 'controls'
                  : s.ptab || 'controls') === 'indicators' &&
            has('indicators') &&
            html`<${Mod} id="indicators" icon="gauge" title=${T('Indicadores', 'Indicators')} sum=${
              s.data
                .filter(d => d.visible)
                .map(d => T(...SHOW[d.show].slice(0, 2)))
                .join(' · ') || T('Nada', 'Nothing')
            } open=${true} onToggle=${() => toggleMod('indicators')} flash=${s.flash} ...${help('indicators')} helpText=${T('Todo lo que el símbolo muestra de sus lecturas, en una sola lista. Cada dato elige:\n• cómo se ve: texto, globo con número, anillo, borde, LED o color del ícono (se pueden usar varios a la vez);\n• dónde va: arrastralo en la vista previa a uno de los 8 puntos, o tocá el punto en la grilla;\n• sus colores: uno fijo, por rangos (sólo los rangos que quieras; fuera de ellos queda el color normal) o por estado.\nLa cantidad de alertas y su color se eligen en Alertas.', 'Everything the symbol shows from its readings, in one list. Each item chooses:\n• how it looks: text, number bubble, ring, border, LED or icon colour (several at once are fine);\n• where it goes: drag it in the preview to one of the 8 points, or tap the point in the grid;\n• its colours: fixed, by ranges (only the ranges you want; outside them it keeps its normal colour) or by state.\nThe number of alerts and its colour are chosen in Alerts.')} onRemove=${() => removeMod('indicators')}>
          <div className="sec" id="sec-data"><span>${T('Datos en el símbolo', 'Data on the symbol')} · ${s.data.length}</span><button type="button" className=${cx('ib sm', s.addingData && 'on')} onClick=${() => set(o => ({ addingData: !o.addingData }))} title=${T('Agregar un dato', 'Add an item')} aria-label=${T('Agregar un dato', 'Add an item')}><${Ic} n="plus" s=${16} w=${2} /></button></div>
          ${s.addingData && html`<div className="addgrid">${Object.keys(SHOW).map(k => html`<button key=${k} type="button" className="addt" disabled=${!!noRead || (SINGLE20.includes(k) && s.data.some(q => q.show === k))} title=${noRead ? noRead : SINGLE20.includes(k) && s.data.some(q => q.show === k) ? T('Ya hay uno en este símbolo', 'There is one already on this symbol') : T(SHOW[k][0], SHOW[k][1])} onClick=${() => addData(k)}><${Ic} n=${SHOW[k][2]} s=${18} /><span>${T(SHOW[k][0], SHOW[k][1])}</span></button>`)}</div>`}
          ${s.data.map((d, idx) => {
            const r = READ[d.src],
              v = readValue(s, d);
            const issues = d.colorMode === 'ranges' ? rangeIssues(d, r) : [];
            const up = patch => updList('data', d.id, patch);
            const clamp = x => (r.kind === 'num' ? Math.max(r.min, Math.min(r.max, x)) : x);
            const span = r.max - r.min || 1;
            return html`<div key=${d.id} id=${'fx-' + d.id} className=${cx('item', d.open && 'open', s.flash === 'fx-' + d.id && 'flash', !d.visible && 'off')}>
              <div className="item-h">
                <button type="button" className="item-hb" onClick=${() => up(x => ({ open: !x.open }))} aria-expanded=${d.open}>
                  <span className="tile">${html`<${Ic} n=${SHOW[d.show][2]} s=${16} />`}</span>
                  <span className="col" style=${{ minWidth: 0 }}><b>${T(SHOW[d.show][0], SHOW[d.show][1])}</b><span className="sub ell">${T(...r.n)} · ${r.kind === 'num' ? fmtNum(v, '') + ' ' + r.u : T(...stateName(v))}</span></span>
                  <${Ic} n=${d.open ? 'chevUp' : 'chevDown'} s=${16} w=${2} c="#6B7A72" />
                </button>
                <button type="button" className="ib" onClick=${() => up(x => ({ visible: !x.visible }))} title=${d.visible ? T('Ocultar', 'Hide') : T('Mostrar', 'Show')}><${Ic} n=${d.visible ? 'eye' : 'eyeOff'} s=${17} /></button>
              </div>
              ${
                d.open &&
                html`<div className="item-b">
                <${Row} icon="db" label=${T('Dato', 'Reading')} wide><${DataSrcPick19} value=${d.src} onChange=${src => {
                  const nr = READ[src];
                  up({
                    src,
                    colorMode: nr.kind === 'enum' ? 'state' : d.colorMode === 'state' ? 'fixed' : d.colorMode,
                    min: nr.min ?? 0,
                    max: nr.max ?? 100,
                    ranges: [],
                  });
                }} /><//>
                <${Row} icon="eye" label=${T('Se muestra como', 'Shown as')} wide><${ShowPick19} s=${s} d=${d} onChange=${v2 => up({ show: v2, pos: v2 === 'text' ? d.pos || 's' : d.pos === 'c' ? 'ne' : d.pos || 'ne' })} /><//>
                ${['text', 'badge', 'led'].includes(d.show) && html`<${Row} icon="move" label=${T('Lugar', 'Place')}><${Pos9} value=${d.pos} centre=${d.show === 'text'} onChange=${p => up({ pos: p })} /><span className="sub">${T(...POS_NAME[d.pos || 'ne'])}</span><//>`}
                ${d.show === 'text' && html`<${Row} icon="text" label=${T('Ícono y etiqueta', 'Icon and label')} wide><div className="row" style=${{ gap: 6 }}><${IconPick} value=${d.icon} none=${true} onChange=${n => up({ icon: n })} /><input className="tx" value=${d.label} maxLength="16" placeholder=${T('p. ej. Temp.', 'e.g. Temp.')} onChange=${e => up({ label: e.target.value })} aria-label=${T('Etiqueta', 'Label')} /></div><//>`}
                ${
                  (d.show === 'text' || d.show === 'badge') &&
                  r.kind === 'num' &&
                  html`<${Row} icon="number" label=${T('Decimales', 'Decimals')} wide><${Seg} value=${d.decimals} options=${[
                    ['', 'Auto'],
                    ['0', '0'],
                    ['1', '0,0'],
                    ['2', '0,00'],
                  ]} onChange=${x => up({ decimals: x })} label=${T('Decimales', 'Decimals')} /><//>`
                }
                ${d.show === 'text' && r.kind === 'num' && r.u && html`<${Row} icon="textSize" label=${T('Unidad', 'Unit')}><span className="sub">${r.u}</span><${Tog} on=${d.unit} onChange=${x => up({ unit: x })} label=${T('Mostrar la unidad', 'Show the unit')} /><//>`}
                ${
                  d.show === 'text' &&
                  html`<${Row} icon="resize" label=${T('Tamaño', 'Size')} wide><${Seg} value=${d.size} options=${[
                    ['s', 'S'],
                    ['m', 'M'],
                    ['l', 'L'],
                  ]} onChange=${x => up({ size: x })} label=${T('Tamaño', 'Size')} /><//>`
                }
                ${(d.show === 'ring' || d.show === 'fill') && html`<${Row} icon="widthIc" label=${T('Vacío · lleno', 'Empty · full')} wide><div className="row" style=${{ gap: 6 }}><input className=${cx('tx n', d.min >= d.max && 'bad')} type="number" value=${d.min} min=${r.min} max=${r.max} onChange=${e => up({ min: clamp(+e.target.value) })} aria-label=${T('Vacío en', 'Empty at')} /><span className="sub">${T('a', 'to')}</span><input className=${cx('tx n', d.min >= d.max && 'bad')} type="number" value=${d.max} min=${r.min} max=${r.max} onChange=${e => up({ max: clamp(+e.target.value) })} aria-label=${T('Lleno en', 'Full at')} /><span className="sub">${r.u}</span></div><//>`}
                ${
                  d.show === 'ring' &&
                  html`<${Row} icon="bar" label=${T('Grosor', 'Thickness')} wide><${Seg} value=${d.width} options=${[
                    ['s', 'S'],
                    ['m', 'M'],
                    ['l', 'L'],
                  ]} onChange=${x => up({ width: x })} label=${T('Grosor', 'Thickness')} /><//>`
                }
                ${
                  d.show === 'fill' &&
                  html`<${Row} icon="fill" label=${T('Se llena desde', 'Fills from')} wide><${Seg} value=${d.from} options=${[
                    ['b', T('Abajo', 'Bottom'), 'arrowUp'],
                    ['t', T('Arriba', 'Top'), 'arrowDown'],
                    ['l', T('La izquierda', 'The left'), 'chevRight'],
                  ]} onChange=${x => up({ from: x })} label=${T('Se llena desde', 'Fills from')} /><//>`
                }
                ${d.show === 'fill' && html`<${Row} icon="sync" label=${T('Al revés', 'Reversed')}><span className="sub">100 % = ${d.invert ? T('vacío', 'empty') : T('lleno', 'full')}</span><${Tog} on=${d.invert} onChange=${x => up({ invert: x })} label=${T('Al revés', 'Reversed')} /><//>`}
                <${Row} icon="palette" label=${T('Colores', 'Colours')} wide><${Seg} value=${d.colorMode} options=${
                  r.kind === 'enum'
                    ? [
                        ['fixed', T('Un color', 'One colour'), 'circle'],
                        ['state', T('Por estado', 'By state'), 'state'],
                      ]
                    : [
                        ['fixed', T('Un color', 'One colour'), 'circle'],
                        ['ranges', T('Por rangos', 'By ranges'), 'gradient'],
                      ]
                } onChange=${x => up({ colorMode: x })} label=${T('Colores', 'Colours')} /><//>
                <div className="colbox">
                  ${d.colorMode === 'fixed' && html`<div className="colrow"><span className="sub">${T('Color', 'Colour')}</span><${Swatches} value=${d.color} onChange=${c => up({ color: c })} /></div>`}
                  ${
                    d.colorMode === 'ranges' &&
                    html`<div className="col" style=${{ gap: 8 }}>
                    <span className="mini">${T('Rangos', 'Ranges')}</span>
                    ${d.ranges.map(
                      (g, i) => html`<div key=${i} className="col" style=${{ gap: 3 }}>
                      <div className="rangerow">
                        <${ColorBtn} value=${g.color} onChange=${c => up(x => ({ ranges: x.ranges.map((q, j) => (j === i ? { ...q, color: c } : q)) }))} label=${T('Color del rango', 'Range colour')} />
                        <span className="sub">${T('de', 'from')}</span>
                        <input className=${cx('tx n', issues[i]?.some(m => m[0] === 'bad') && 'bad')} type="number" value=${g.from} min=${r.min} max=${r.max} onChange=${e => up(x => ({ ranges: x.ranges.map((q, j) => (j === i ? { ...q, from: clamp(+e.target.value) } : q)) }))} aria-label=${T('Desde', 'From')} />
                        <span className="sub">${T('a', 'to')}</span>
                        <input className=${cx('tx n', issues[i]?.some(m => m[0] === 'bad') && 'bad')} type="number" value=${g.to} min=${r.min} max=${r.max} onChange=${e => up(x => ({ ranges: x.ranges.map((q, j) => (j === i ? { ...q, to: clamp(+e.target.value) } : q)) }))} aria-label=${T('Hasta', 'To')} />
                        <span className="sub">${r.u}</span>
                        <button type="button" className="ib sm" onClick=${() => up(x => ({ ranges: x.ranges.filter((q, j) => j !== i) }))} title=${T('Quitar rango', 'Remove range')}><${Ic} n="close" s=${14} w=${2} /></button>
                      </div>
                      ${(issues[i] || []).map((m, k2) => html`<span key=${k2} className=${cx('issue', m[0])}><${Ic} n="warn" s=${12} w=${2} />${m[1]}</span>`)}
                    </div>`,
                    )}
                    <button type="button" className="lnk" onClick=${() =>
                      up(x => {
                        const last = x.ranges[x.ranges.length - 1];
                        const from = last ? Math.min(r.max, last.to) : r.min;
                        return {
                          ranges: [
                            ...x.ranges,
                            { from, to: Math.min(r.max, from + Math.round(span / 4)), color: '#D0453A' },
                          ],
                        };
                      })}>+ ${T('Agregar rango', 'Add range')}</button>
                    <div className="colline"><span>${T('Fuera de los rangos', 'Outside the ranges')}</span><${ColorBtn} value=${d.color} onChange=${c => up({ color: c })} label=${T('Color fuera de los rangos', 'Colour outside the ranges')} align="right" /></div>
                  </div>`
                  }
                  ${d.colorMode === 'state' && r.kind === 'enum' && html`<div className="col" style=${{ gap: 2 }}>${r.opts.map(o => html`<div key=${o} className="colline"><span>${T(...stateName(o))}</span><${ColorBtn} value=${d.states[o]} onChange=${c => up(x => ({ states: { ...x.states, [o]: c } }))} label=${T(...stateName(o))} align="right" /></div>`)}<div className="colline"><span>${T('Si no hay dato', 'When there is no data')}</span><${ColorBtn} value=${d.color} onChange=${c => up({ color: c })} label=${T('Si no hay dato', 'When there is no data')} align="right" /></div></div>`}
                  ${d.show === 'ring' && html`<div className="colline"><span>${T('Parte vacía del anillo', 'Empty part of the ring')}</span><${ColorBtn} value=${d.empty} onChange=${c => up({ empty: c })} label=${T('Parte vacía del anillo', 'Empty part of the ring')} align="right" /></div>`}
                  ${
                    d.colorMode === 'ranges' &&
                    (() => {
                      const nowPct = ((Math.max(r.min, Math.min(r.max, v)) - r.min) / span) * 100;
                      return html`<div className="scalebox" title=${T('Cómo quedan los rangos en la escala', 'How the ranges sit on the scale')}>
                    <div className="scale-now" style=${{ left: `${nowPct}%`, transform: `translateX(-${nowPct}%)` }}>${T('ahora', 'now')} ${fmtNum(v, '')} ${r.u}</div>
                    <div className="scale">
                      ${d.ranges.map((g, i) => g.from <= g.to && html`<i key=${i} style=${{ left: `${((Math.max(r.min, g.from) - r.min) / span) * 100}%`, width: `${((Math.min(r.max, g.to) - Math.max(r.min, g.from)) / span) * 100}%`, background: g.color }}></i>`)}
                      <b style=${{ left: `${nowPct}%` }}></b>
                    </div>
                    <div className="scale-ends"><span>${r.min} ${r.u}</span><span>${r.max} ${r.u}</span></div>
                  </div>`;
                    })()
                  }
                </div>
                ${r.kind === 'num' ? html`<${Row} icon="tube" label=${T('Probar valor', 'Try a value')}><input type="range" min=${r.min} max=${r.max} step=${r.max > 200 ? 10 : 0.5} value=${v} onChange=${e => set(o => ({ test: { ...o.test, [d.id]: +e.target.value } }))} aria-label=${T('Probar valor', 'Try a value')} /><span className="out">${fmtNum(v, '')} ${r.u}</span><//>` : html`<${Row} icon="tube" label=${T('Probar valor', 'Try a value')} wide><${TryState22} opts=${r.opts} value=${v} onChange=${o => set(o2 => ({ test: { ...o2.test, [d.id]: o } }))} /><//>`}
                <div className="mf"><button type="button" className="ib danger" onClick=${() => askDel('d-' + d.id, T(`¿Quitar «${T(SHOW[d.show][0], SHOW[d.show][1])}» del símbolo? Se pierden sus colores y rangos.`, `Remove «${SHOW[d.show][1]}» from the symbol? Its colours and ranges are lost.`), () => set(o => ({ data: o.data.filter(x => x.id !== d.id) })))} title=${T('Quitar este dato', 'Remove this item')}><${Ic} n="trash" s=${17} /></button></div>
              </div>`
              }
            </div>`;
          })}
        <//>`
          }
          ${
            (s.open.indicators
              ? 'indicators'
              : s.open.anim
                ? 'anim'
                : s.open.controls
                  ? 'controls'
                  : s.ptab || 'controls') === 'anim' &&
            has('anim') &&
            html`<${Mod} id="anim" icon="sparkle" title=${T('Animaciones', 'Animations')} sum=${GS.anim === 'none' ? T('Apagadas en Ajustes', 'Off in Settings') : `${ANIM_ON.find(x => x[0] === s.anim.on)[1]} · ${ANIM_WHILE.find(x => x[0] === s.anim.while)[1]}`} open=${true} onToggle=${() => toggleMod('anim')} flash=${s.flash} ...${help('anim')} helpText=${T('Cómo se mueve el símbolo en el plano.\nAl prender: un efecto corto cuando el aparato se enciende.\nMientras está prendido: un efecto suave que dura mientras está encendido (por ejemplo el ventilador gira, la luz resplandece, del aire salen ondas).\nAl cambiar un valor: el número late un momento.\nLa animación de una alerta se elige en Alertas. En Ajustes › Apariencia se pueden apagar todas.', 'How the symbol moves on the plan.\nWhen it turns on: a short effect when the device switches on.\nWhile on: a soft effect while it is on (the fan spins, the light glows, waves come out of the AC).\nWhen a value changes: the number pulses for a moment.\nAn alert’s animation is chosen in Alerts. Settings › Appearance can turn them all off.')} onRemove=${() => removeMod('anim')}>
          ${
            GS.anim !== 'all' &&
            html`<div className="note"><${Ic} n="info" s=${15} /><span>${GS.anim === 'none' ? T('En Ajustes están apagadas todas las animaciones.', 'All animations are off in Settings.') : T('En Ajustes sólo están encendidas las de alertas.', 'Only alert animations are on in Settings.')}</span><button type="button" className="lnk" onClick=${() => {
              if (typeof go === 'function') go('ajustes');
            }}>${T('Ajustes', 'Settings')}</button></div>`
          }
          <span className="mini">${T('Al prender', 'When it turns on')}</span>
          <${Tiles} options=${ANIM_ON} value=${s.anim.on} onChange=${v => {
            set(o => ({ anim: { ...o.anim, on: v } }));
            replayOn();
          }} label=${T('Al prender', 'When it turns on')} />
          <span className="mini">${T('Mientras está prendido', 'While it is on')}</span>
          <${Tiles} options=${ANIM_WHILE} value=${s.anim.while} onChange=${v => set(o => ({ anim: { ...o.anim, while: v } }))} label=${T('Mientras está prendido', 'While it is on')} />
          <${Row} icon="palette" label=${T('Color de la animación', 'Animation colour')}><span className="sub">${s.anim.color ? '' : T('el del aparato', 'the device’s')}</span><${ColorBtn} value=${s.anim.color || ''} allowDefault=${true} defaultLabel=${T('El color del aparato', 'The device’s colour')} onChange=${v => set(o => ({ anim: { ...o.anim, color: v } }))} label=${T('Color de la animación', 'Animation colour')} align="right" /><//>
          <${Row} icon="number" label=${T('Al cambiar un valor', 'When a value changes')} wide><${Seg} value=${s.anim.change} options=${[
            ['pulse', T('Late', 'Pulses'), 'halo'],
            ['none', T('Nada', 'Nothing'), 'nothing'],
          ]} onChange=${v => set(o => ({ anim: { ...o.anim, change: v } }))} label=${T('Al cambiar un valor', 'When a value changes')} /><//>
          <${Row} icon="clock" label=${T('Velocidad', 'Speed')} wide><${Seg} value=${s.anim.speed} options=${[
            ['s', T('Lenta', 'Slow')],
            ['n', T('Normal', 'Normal')],
            ['f', T('Rápida', 'Fast')],
          ]} onChange=${v => set(o => ({ anim: { ...o.anim, speed: v } }))} label=${T('Velocidad', 'Speed')} /><//>
        <//>`
          }
          ${
            (s.open.indicators
              ? 'indicators'
              : s.open.anim
                ? 'anim'
                : s.open.controls
                  ? 'controls'
                  : s.ptab || 'controls') === 'controls' &&
            has('controls') &&
            html`<${Mod} id="controls" icon="remote" title=${T('Controles', 'Controls')} sum=${`${s.controls.length} ${T('controles', 'controls')} · ${planCtls.length} ${T('en el plano', 'on the plan')}`} open=${true} onToggle=${() => toggleMod('controls')} flash=${s.flash} ...${help('controls')} helpText=${T('Cómo se ordenan los controles:\n• Control completo: todos los controles del aparato, en una grilla. Se abre en el panel lateral al tocar el símbolo. Qué hace cada control, su forma, sus gestos y su aspecto se cambian en «Diseñar el control completo».\n• En el plano: algunos de esos mismos controles, al lado del símbolo, para usarlos sin abrir nada (hasta 4). Acá elegís cuáles y cómo se ven ahí. Se mueven arrastrándolos y se agrandan desde la esquina, en la vista previa o en el plano.\n• «Abrir en Controles» lleva a su control aprendido: aprender botones, temporizadores e historial.', 'How controls are organised:\n• Full control: every control of the device, on a grid. It opens in the side panel when you tap the symbol. What each control does, its form, its gestures and its look are changed in «Design the full control».\n• On the plan: some of those same controls, next to the symbol, to use them without opening anything (up to 4). Here you choose which ones and how they look there. Drag them to move them and use the corner to resize, in the preview or on the plan.\n• «Open in Controls» goes to its learned remote: learning buttons, timers and history.')} onRemove=${() => removeMod('controls')}>
          <div className="sec" id="sec-ctls"><span>${T('Botones al lado del símbolo', 'Buttons next to the symbol')} · ${planCtls.length} / ${MAX_PLAN}</span><button type="button" className=${cx('ib sm', s.adding && 'on')} disabled=${planCtls.length >= MAX_PLAN} onClick=${() => set(o => ({ planAdd: !o.planAdd }))} title=${T('Poner un botón en el plano', 'Put a button on the plan')} aria-label=${T('Poner un control nuevo en el plano', 'Put a new control on the plan')}><${Ic} n="plus" s=${16} w=${2} /></button></div>
          ${
            s.planAdd &&
            (() => {
              const avail = s.controls.filter(c => !c.plan.on && FN[c.fn].k !== 'info');
              const groups = [...new Set(avail.map(c => c.src || s.remote || 'ha'))];
              const gname = g =>
                REMOTES[g]
                  ? T(...REMOTES[g][1])
                  : String(g).startsWith('ha:')
                    ? g.slice(3)
                    : T('Control del aparato', 'Device remote');
              return html`<div className="planadd">${
                !s.controls.length
                  ? html`<div className="pa-empty"><b>${T('Este símbolo todavía no tiene un control', 'This symbol has no remote yet')}</b><span className="sub">${T('Los botones que van al lado del símbolo salen de un control. Asociá uno que ya tengas o creá uno nuevo.', 'The buttons next to the symbol come from a remote. Link one you already have or create a new one.')}</span><div className="grid2"><button type="button" className="btn pri" onClick=${() => set({ planAdd: false, devPick: true, open: { device: true } })}><${Ic} n="link" s=${15} />${T('Asociar un control', 'Link a remote')}</button><button type="button" className="btn" onClick=${() => {
                      set({ planAdd: false, cpview: 'create', cpFor: s.id });
                      go('controles');
                    }}><${Ic} n="plus" s=${15} />${T('Crear un control', 'Create a remote')}</button></div></div>`
                  : groups.map(
                      g =>
                        html`<div key=${g} className="pa-g"><span className="mini">${gname(g)}</span><div className="pa-row">${avail
                          .filter(c => (c.src || s.remote || 'ha') === g)
                          .map(
                            c =>
                              html`<button key=${c.id} type="button" className="gtile" disabled=${planCtls.length >= MAX_PLAN} onClick=${() => {
                                updList('controls', c.id, x => ({
                                  open: true,
                                  plan: {
                                    ...x.plan,
                                    on: true,
                                    ...placeAt({ ...x, plan: { ...x.plan, on: true } }, 's', symHalf()),
                                  },
                                }));
                                set({ planAdd: false });
                              }}><${Ic} n=${c.icon || FN[c.fn].ic} s=${18} /><span>${ctlName(c)}</span></button>`,
                          )}</div></div>`,
                    )
              }${s.controls.length > 0 && html`<button type="button" className="lnk" onClick=${() => set({ planAdd: false, devPick: true, open: { device: true } })}>+ ${T('Asociar otro control', 'Link another remote')}</button>`}</div>`;
            })()
          }
          ${!planCtls.length && !s.planAdd && html`<span className="sub">${T('Todavía no hay botones al lado del símbolo. Tocá + para poner uno de sus controles.', 'No buttons next to the symbol yet. Tap + to put one of its remotes’.')}</span>`}
          ${s.controls
            .filter(c => c.plan.on)
            .map(c => {
              const f = FN[c.fn],
                kd = [baseOf(c), T(...baseDef(baseOf(c))[2]), baseDef(baseOf(c))[3]];
              const up = patch => updList('controls', c.id, patch);
              const upP = patch =>
                up(x => {
                  let np = { ...x.plan, ...patch };
                  if (np.at && !('dx' in patch)) np = { ...np, ...placeAt({ ...x, plan: np }, np.at, symHalf()) };
                  return { plan: np };
                });
              const planFull = !c.plan.on && planCtls.length >= MAX_PLAN;
              const P = c.plan;
              return html`<div key=${c.id} id=${'ct-' + c.id} className=${cx('item', c.open && c.plan.on && 'open', s.flash === 'ct-' + c.id && 'flash', !c.plan.on && 'dim')}>
              <div className="item-h">
                <button type="button" className="item-hb" onClick=${() => up(x => ({ open: !x.open }))} aria-expanded=${c.open && c.plan.on} disabled=${!c.plan.on}>
                  <span className="tile"><${Ic} n=${c.icon || f.ic} s=${16} /></span>
                  <span className="col" style=${{ minWidth: 0 }}><b className="ell">${ctlName(c)}</b><span className="sub ell"><span className="kchip">${kd[1]}</span>${c.plan.on ? ' ' + T('plano', 'plan') + ': ' + formName(c.fn, c.plan.form) : c.panel.on ? '' : ' ' + T('oculto', 'hidden')}</span></span>
                  ${c.plan.on ? html`<${Ic} n=${c.open ? 'chevUp' : 'chevDown'} s=${16} w=${2} c="#6B7A72" />` : html`<span></span>`}
                </button>
                <button type="button" className="ib sm danger" onClick=${() => upP({ on: false })} title=${T('Sacar este botón de al lado del símbolo', 'Take this button away from the symbol')} aria-label=${T('Sacar del símbolo', 'Take away from the symbol')}><${Ic} n="trash" s=${15} /></button>
                <button type="button" className="ib" onClick=${() => {
                  set({ dsel: c.id, dtab: 'el' });
                  if (typeof go === 'function') go('disenador');
                }} title=${T('Editar en el editor del control', 'Edit in the remote editor')}><${Ic} n="design" s=${16} /></button>
              </div>
              ${
                c.open &&
                c.plan.on &&
                html`<div className="item-b">
                <${Row} icon="shape" label=${T('Forma', 'Form')} wide><${Drop23} wide value=${P.form} groups=${[[null, formsOf(c.fn, c).map(([v, l, i]) => [v, i, T(...l)])]]} onChange=${v => upP({ form: v, fine: false })} label=${T('Forma en el plano', 'Form on the plan')} /><//>
                ${
                  ORIENT.includes(P.form) &&
                  html`<${Row} icon="sync" label=${T('Orientación', 'Orientation')} wide><${Tiles} options=${[
                    ['h', T('Horizontal', 'Horizontal'), 'horiz'],
                    ['v', T('Vertical', 'Vertical'), 'vert'],
                  ]} value=${P.o} onChange=${v => upP({ o: v, fine: false })} label=${T('Orientación', 'Orientation')} /><//>`
                }
                <${Row} icon="resize" label=${T('Tamaño', 'Size')} wide><${Seg} value=${P.fine ? '' : P.size} options=${[
                  ['s', 'S'],
                  ['m', 'M'],
                  ['l', 'L'],
                  ['xl', 'XL'],
                ]} onChange=${v => upP({ size: v, fine: false })} label=${T('Tamaño', 'Size')} /><//>
                <${Row} icon="move" label=${T('Lugar', 'Place')}><${Pos9} value=${P.at || ''} onChange=${p => upP({ at: p, ...placeAt(c, p, symHalf()) })} /><span className="sub">${P.at ? T(...POS_NAME[P.at]) : T('Donde lo dejaste', 'Where you left it')}</span><//>
                ${
                  ['swipe', 'fader', 'stepper', 'rocker'].includes(P.form) &&
                  html`<${Row} icon="eye" label=${T('Muestra', 'Shows')} wide><${Tiles} options=${[
                    ['iconValue', T('Ícono y valor', 'Icon and value'), 'showIv'],
                    ['value', T('Sólo el valor', 'Value only'), 'number'],
                    ['icon', T('Sólo el ícono', 'Icon only'), 'circle'],
                    ['name', T('El nombre', 'The name'), 'text'],
                  ]} value=${P.show} onChange=${v => upP({ show: v })} label=${T('Muestra', 'Shows')} /><//>`
                }
                <${Row} icon="zoomIn" label=${T('Se ve', 'Visible')} wide><${Tiles} options=${[
                  ['always', T('Siempre', 'Always'), 'eye'],
                  ['zoom', T('Al acercar el plano', 'When zoomed in'), 'zoomIn'],
                  ['select', T('Al tocar el símbolo', 'When the symbol is tapped'), 'tap'],
                ]} value=${P.vis} onChange=${v => upP({ vis: v })} label=${T('Se ve', 'Visible')} /><//>${P.vis === 'zoom' && html`<${Row} icon="zoomIn" label=${T('Desde', 'From')}><${Step19} value=${P.zoomAt || 150} onChange=${v => upP({ zoomAt: v })} unit="%" steps=${[110, 125, 150, 175, 200, 250, 300]} /><//>`}
                <${Row} icon="palette" label=${T('Estilo', 'Style')} wide><${StylePick} value=${P.style || ''} inherit=${true} inheritLabel=${T('Como el símbolo', 'As the symbol')} onChange=${v => upP({ style: v })} /><//>
                <${Row} icon="corners" label=${T('Esquinas', 'Corners')} wide><${Tiles} options=${[
                  ['', T('Del estilo', 'From the style'), 'auto'],
                  ['square', T('Rectas', 'Square'), 'square'],
                  ['round', T('Redondeadas', 'Rounded'), 'rounded'],
                  ['pill', T('Píldora', 'Pill'), 'pill'],
                ]} value=${P.corners || ''} onChange=${v => upP({ corners: v })} label=${T('Esquinas', 'Corners')} /><//>
                <${Row} icon="layers" label=${T('Relieve', 'Relief')} wide><${Tiles} options=${[
                  ['raised', T('Con relieve', 'Raised'), 'relRaised'],
                  ['flat', T('Liso', 'Flat'), 'relFlat'],
                  ['outline', T('Contorno', 'Outline'), 'relOutline'],
                ]} value=${P.relief} onChange=${v => upP({ relief: v })} label=${T('Relieve', 'Relief')} /><//>
                <${Row} icon="palette" label=${T('Colores', 'Colours')}><div className="row" style=${{ gap: 6 }}><span className="cico" title=${T('Fondo', 'Background')}><${Ic} n="fill" s=${15} /></span><${ColorBtn} value=${P.bg} allowDefault=${true} defaultLabel=${T('Del estilo', 'From the style')} onChange=${v => upP({ bg: v })} label=${T('Fondo', 'Background')} /><span className="cico" title=${T('Letra e ícono', 'Text and icon')}><${Ic} n="textColour" s=${15} /></span><${ColorBtn} value=${P.fg} allowDefault=${true} defaultLabel=${T('Del estilo', 'From the style')} onChange=${v => upP({ fg: v })} label=${T('Letra e ícono', 'Text and icon')} align="right" /></div><//>
                <${Row} icon="opacity" label=${T('Opacidad', 'Opacity')}><input type="range" min="30" max="100" value=${P.op} onChange=${e => upP({ op: +e.target.value })} aria-label=${T('Opacidad', 'Opacity')} /><span className="out">${P.op} %</span><//>
                <${Row} icon="resize" label=${T('Crece con el símbolo', 'Grows with the symbol')}><span></span><${Tog} on=${P.grow} onChange=${v => upP({ grow: v })} label=${T('Crece con el símbolo', 'Grows with the symbol')} /><//>
                <${Row} icon="lock" label=${T('Fijo en su lugar', 'Locked in place')}><span></span><${Tog} on=${P.locked} onChange=${v => upP({ locked: v })} label=${T('Fijo en su lugar', 'Locked in place')} /><//>
              </div>`
              }
            </div>`;
            })}
        <//>`
          }
          </div>
        <//>`
        }

        ${
          has('rules') &&
          html`<${Mod} id="rules" icon="bell" title=${T('Alertas', 'Alerts')} sum=${al.count ? `${al.count} ${T('activa', 'active')} · ${T(...SEV[al.sev])}` : `${s.alerts.length} ${T('alertas, ninguna activa', 'alerts, none active')}`} open=${s.open.rules} onToggle=${() => toggleMod('rules')} flash=${s.flash} ...${help('rules')} helpText=${T('Arriba elegís cómo se ve una alerta activa en el símbolo: un halo que late, el borde, y una marca con la cantidad o un ícono, en el lugar que elijas. El color sale de la gravedad.\nAbajo están las alertas de este símbolo: cuándo saltan, su gravedad y si avisan al teléfono. Nunca envían comandos. Todas las alertas de la casa también están en Ajustes › Alertas.', 'At the top you choose how an active alert looks on the symbol: a pulsing halo, the border, and a mark with the count or an icon, where you choose. The colour comes from the severity.\nBelow are this symbol’s alerts: when they fire, their severity and whether they notify the phone. They never send commands. All the home’s alerts are also in Settings › Alerts.')} onRemove=${() => removeMod('rules')}>
          <div className="sec"><span>${T('Cómo se ve en el símbolo', 'How it looks on the symbol')}</span></div>
          <${Row} icon="halo" label=${T('Animación', 'Animation')} wide><${Seg} value=${s.alertLook.anim || 'halo'} options=${[
            ['halo', T('Halo que late', 'Pulsing halo'), 'halo'],
            ['shake', T('Se sacude', 'Shakes'), 'swipeH'],
            ['blink', T('Parpadea', 'Blinks'), 'eye'],
            ['none', T('Sin animación', 'No animation'), 'nothing'],
          ]} onChange=${v => set(o => ({ alertLook: { ...o.alertLook, anim: v, halo: v === 'halo' } }))} label=${T('Animación', 'Animation')} /><//>
          <${Row} icon="borderIc" label=${T('Borde', 'Border')}><span></span><${Tog} on=${s.alertLook.border} onChange=${v => set(o => ({ alertLook: { ...o.alertLook, border: v } }))} label=${T('Borde', 'Border')} /><//>
          <${Row} icon="badge" label=${T('Marca', 'Mark')} wide><${Seg} value=${s.alertLook.mark} options=${[
            ['none', T('Sin marca', 'No mark'), 'nothing'],
            ['number', T('Globo con la cantidad', 'Bubble with the count'), 'badge'],
            ['icon', T('Ícono de alerta', 'Alert icon'), 'warn'],
          ]} onChange=${v => set(o => ({ alertLook: { ...o.alertLook, mark: v } }))} label=${T('Marca', 'Mark')} /><//>
          ${s.alertLook.mark !== 'none' && html`<${Row} icon="move" label=${T('Lugar de la marca', 'Mark place')}><${Pos9} value=${s.alertLook.pos} onChange=${p => set(o => ({ alertLook: { ...o.alertLook, pos: p } }))} /><span className="sub">${T(...POS_NAME[s.alertLook.pos])}</span><//>`}
          <${Row} icon="sevIc" label=${T('Color por gravedad', 'Colour by severity')} wide><div className="row" style=${{ gap: 10 }}>${Object.keys(SEV).map(k => html`<label key=${k} className="sevpick" title=${T(...SEV[k])}><span className="swpick" style=${{ background: s.sevColors[k] }}><input type="color" value=${s.sevColors[k]} onChange=${e => set(o => ({ sevColors: { ...o.sevColors, [k]: e.target.value.toUpperCase() } }))} /></span><span>${T(...SEV[k])}</span></label>`)}</div><//>
          <${Row} icon="play" label=${T('Simular una alerta', 'Simulate an alert')}><span className="sub">${T('en el plano', 'on the plan')}</span><${Tog} on=${s.simulate} onChange=${v => set({ simulate: v })} label=${T('Simular', 'Simulate')} /><//>
          <div className="sec" style=${{ marginTop: 8 }}><span>${T('Alertas de este símbolo', 'This symbol’s alerts')} · ${s.alerts.length}</span><button type="button" className="ib sm" disabled=${!!noRead} onClick=${() => set(o => ({ alerts: [...o.alerts.map(a => ({ ...a, open: false })), { id: 'a' + Date.now(), name: T('Alerta nueva', 'New alert'), ...firstRule(), dur: 5, sev: 'warn', notify: true, on: true, open: true }] }))} title=${noRead || T('Nueva alerta para este símbolo', 'New alert for this symbol')}><${Ic} n="plus" s=${16} w=${2} /></button></div>
          ${s.alerts.map(a => {
            const r = READ[a.src];
            const live = al.list.some(x => x.id === a.id);
            const up = patch => updList('alerts', a.id, patch);
            return html`<div key=${a.id} className=${cx('item', a.open && 'open', !a.on && 'off')}>
              <div className="item-h">
                <button type="button" className="item-hb" onClick=${() => up(x => ({ open: !x.open }))} aria-expanded=${a.open}>
                  <span className="sevdot" style=${{ background: s.sevColors[a.sev] }}></span>
                  <span className="col" style=${{ minWidth: 0 }}><b className="ell">${a.name}</b><span className="sub ell">${T(...r.n)} ${a.op} ${r.kind === 'enum' ? T(...stateName(a.value)) : a.value + ' ' + r.u}${a.dur ? ` · ${a.dur} min` : ''}</span></span>
                  ${live && html`<span className="chip-live">${T('Activa', 'Active')}</span>`}
                </button>
                <${Tog} on=${a.on} onChange=${v => up({ on: v })} label=${a.name} />
              </div>
              ${
                a.open &&
                html`<div className="item-b">
                <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${a.name} onChange=${e => up({ name: e.target.value })} /><//>
                <${Row} icon="db" label=${T('Cuando', 'When')} wide><select className="sel" value=${a.src} onChange=${e => {
                  const k = e.target.value,
                    r2 = READ[k];
                  up({
                    src: k,
                    op: r2.kind === 'enum' ? '=' : a.op === '=' || a.op === '≠' ? '>' : a.op,
                    value: r2.kind === 'enum' ? r2.opts[0] : Math.round((r2.min + r2.max) / 2),
                  });
                }}>${Object.keys(READ).map(k => html`<option key=${k} value=${k}>${T(...READ[k].n)}</option>`)}</select><//>
                ${
                  r.kind === 'enum'
                    ? html`<${Row} icon="gauge" label=${T('Es', 'Is')} wide><div className="row" style=${{ gap: 6 }}><${Seg} small=${true} value=${a.op} options=${[
                        ['=', '='],
                        ['≠', '≠'],
                      ]} onChange=${x => up({ op: x })} label=${T('Condición', 'Condition')} /><select className="sel" value=${a.value} onChange=${e => up({ value: e.target.value })} aria-label=${T('Estado', 'State')}>${r.opts.map(o => html`<option key=${o} value=${o}>${T(...stateName(o))}</option>`)}</select></div><//>`
                    : html`<${Row} icon="gauge" label=${T('Es', 'Is')} wide><div className="row" style=${{ gap: 6 }}><${Seg} small=${true} value=${a.op} options=${[
                        ['>', '>'],
                        ['<', '<'],
                        ['=', '='],
                        ['≠', '≠'],
                      ]} onChange=${x => up({ op: x })} label=${T('Condición', 'Condition')} /><input className="tx n" type="number" value=${a.value} onChange=${e => up({ value: +e.target.value })} aria-label=${T('Valor', 'Value')} /><span className="sub">${r.u}</span></div><//>`
                }
                <${Row} icon="clock" label=${T('Durante', 'For')} wide><${DurInput} value=${a.dur} onChange=${x => up({ dur: x })} label=${T('Minutos', 'Minutes')} /><//>
                <${Row} icon="sevIc" label=${T('Gravedad', 'Severity')} wide><div className="seg" style=${{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>${Object.keys(SEV).map(k => html`<button key=${k} type="button" className=${cx('sg', a.sev === k && 'on')} onClick=${() => up({ sev: k })}><i className="sevdot" style=${{ background: s.sevColors[k] }}></i>${T(...SEV[k])}</button>`)}</div><//>
                <${Row} icon="bell" label=${T('Avisar al teléfono', 'Notify the phone')}><span></span><${Tog} on=${a.notify} onChange=${v => up({ notify: v })} label=${T('Avisar', 'Notify')} /><//>
                <div className="mf"><button type="button" className="ib danger" onClick=${() => askDel('al-' + a.id, T(`¿Quitar la alerta «${a.name}»? Se pierde cómo la configuraste.`, `Remove the alert «${a.name}»? Its setup is lost.`), () => set(o => ({ alerts: o.alerts.filter(x => x.id !== a.id) })))} title=${T('Quitar alerta', 'Remove alert')}><${Ic} n="trash" s=${17} /></button></div>
              </div>`
              }
            </div>`;
          })}
        <//>`
        }

        ${
          has('gestures') &&
          html`<${Mod} id="gestures" icon="tap" title=${T('Gestos', 'Gestures')} sum=${`${T('Tocar', 'Tap')}: ${gFind(s.tap)[2]} · ${T('Mantener', 'Hold')}: ${gFind(s.hold)[2]}`} open=${s.open.gestures} onToggle=${() => toggleMod('gestures')} flash=${s.flash} ...${help('gestures')} helpText=${T('Qué pasa al tocar el símbolo y al mantenerlo apretado. «Automático» hace lo habitual para este aparato. Por seguridad sólo se abren enlaces https y de apps, siempre por un toque tuyo. El clic derecho siempre abre el control completo.', 'What happens on tap and on hold. «Automatic» does the usual for this device. For safety only https and app links open, always by your tap. A right click always opens the full control.')} onRemove=${() => removeMod('gestures')}>
          ${[
            ['tap', T('Al tocar', 'On tap'), 'tap'],
            ['hold', T('Al mantener', 'On hold'), 'hold'],
          ].map(([key, label, icon]) => {
            const v = s[key],
              x = s[key + 'X'],
              cur = gFind(v);
            const upX = patch => set(o => ({ [key + 'X']: { ...o[key + 'X'], ...patch } }));
            return html`<div key=${key} className="gsub">
              <${GestureField19} s=${s} set=${set} gkey=${key} label=${label} icon=${icon} G_GROUPS=${G_GROUPS} gFind=${gFind} />
              ${v === '@navigate' && html`<${Row} label=${T('Página', 'Page')} wide><input className="tx" value=${x.path} onChange=${e => upX({ path: e.target.value })} placeholder="/config/devices/dashboard" /><//>`}
              ${v === '@url' && html`<${Row} label=${T('Enlace o app', 'Link or app')} wide><input className="tx" value=${x.url} onChange=${e => upX({ url: e.target.value })} /><//><${Row} label=${T('En el teléfono', 'On the phone')} wide><input className="tx" value=${x.mobile} placeholder=${T('opcional', 'optional')} onChange=${e => upX({ mobile: e.target.value })} /><//><${Row} label=${T('Si no abre', 'If it fails')} wide><select className="sel" value=${x.fallback} onChange=${e => upX({ fallback: e.target.value })}><option value="">${T('Nada', 'Nothing')}</option><option value="more-info">${T('Ficha de HA', 'HA info')}</option><option value="screen">${T('Su pantalla', 'Its screen')}</option><option value="panel">${T('Control completo', 'Full control')}</option></select><//>`}
              ${v === '@choose' && html`<div className="optbox">${x.options.map((o, i) => html`<div key=${i} className="optrow"><span className="sub">${i + 1}</span><input className="tx" value=${o.label} onChange=${e => upX({ options: x.options.map((q, j) => (j === i ? { ...q, label: e.target.value } : q)) })} aria-label=${T('Nombre', 'Name')} /><select className="sel" value=${o.do} onChange=${e => upX({ options: x.options.map((q, j) => (j === i ? { ...q, do: e.target.value } : q)) })}>${SIMPLE.map(([sv, sl]) => html`<option key=${sv} value=${sv}>${sl}</option>`)}</select><button type="button" className="ib sm" disabled=${x.options.length <= 2} onClick=${() => upX({ options: x.options.filter((q, j) => j !== i) })} title=${T('Quitar', 'Remove')}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}${x.options.length < 4 && html`<button type="button" className="lnk" onClick=${() => upX({ options: [...x.options, { label: T('Opción', 'Option') + ' ' + (x.options.length + 1), do: '@screen', path: '', url: '' }] })}>+ ${T('Agregar opción', 'Add option')}</button>`}</div>`}
            </div>`;
          })}
        <//>`
        }

        ${ORDER.some(id => !has(id)) && html`<div className="col" style=${{ gap: 6 }}><div className="sec"><span>${T('Agregar', 'Add')}</span>${s.undo && html`<button type="button" className="ib sm" onClick=${() => set(o => ({ mods: o.undo, undo: null }))} title=${T('Deshacer cambio de módulo', 'Undo module change')}><${Ic} n="undo" s=${16} w=${2} /></button>`}</div><div className="addgrid">${ORDER.filter(id => !has(id)).map(id => html`<button key=${id} type="button" className="addt" onClick=${() => set(o => ({ mods: [...o.mods, id], undo: o.mods, open: { ...o.open, [id]: true } }))}><${Ic} n=${MOD_DEF[id][0]} s=${18} /><span>+ ${MOD_DEF[id][1]}</span></button>`)}</div></div>`}

        <${Mod} id="more" icon="dots" title=${T('Más opciones', 'More options')} sum=${T('ID, movilidad, posición, fuente de estado', 'ID, mobility, position, state source')} open=${s.open.more} onToggle=${() => toggleMod('more')} flash=${s.flash} ...${help('more')} helpText=${T('ID: su nombre interno, no cambia.\nMovilidad: Fijo bloquea su lugar en el plano, Editable deja moverlo, Portátil es un equipo que cambia de lugar.\nFuente de estado: de dónde lee HomeManager si está prendido. «Medido» sólo si un sensor aparte lo observa (por ejemplo un medidor de consumo).', 'ID: its internal name; it never changes.\nMobility: Fixed locks its place on the plan, Editable lets you move it, Portable is equipment that moves around.\nState source: where HomeManager reads whether it is on. «Measured» only if a separate sensor watches it (for example a power meter).')}>
          <${Row} icon="idIc" label="ID" wide><input className="tx" value=${s.device.split('.')[1] || ''} readOnly=${true} style=${{ background: '#F2F4EF', color: '#5F6E66' }} /><//>
          <${Row} icon="truck" label=${T('Movilidad', 'Mobility')} wide><${Seg} value=${s.mobility} options=${[
            ['fixed', T('Fijo', 'Fixed')],
            ['editable', T('Editable', 'Editable')],
            ['portable', T('Portátil', 'Portable')],
          ]} onChange=${v => set({ mobility: v, fixedOk: false })} label=${T('Movilidad', 'Mobility')} /><//>
          <${Row} icon="move" label=${T('Posición', 'Position')} wide><div className="row" style=${{ gap: 6 }}><span className="sub">X</span><${Share2} v=${s.posX} disabled=${s.mobility === 'fixed' && !s.fixedOk} onSet=${v => set({ posX: v })} /><span className="sub">Y</span><${Share2} v=${s.posY} disabled=${s.mobility === 'fixed' && !s.fixedOk} onSet=${v => set({ posY: v })} />${s.mobility === 'fixed' && !s.fixedOk && html`<button type="button" className="ib" onClick=${() => set({ fixedOk: true })} title=${T('Corregir ubicación fija', 'Correct fixed location')}><${Ic} n="lockOpen" s=${16} /></button>`}</div><//>
          <div className="sec" style=${{ marginTop: 6 }}><span>${T('Fuente de estado', 'State source')}</span></div>
          <${Row} icon="db" label=${T('Entidad', 'Entity')} wide><input className="tx" value=${s.stateEntity} onChange=${e => set({ stateEntity: e.target.value })} /><//>
          <${Row} label=${T('Atributo', 'Attribute')} wide><input className="tx" value=${s.stateAttr} placeholder=${T('Estado principal', 'Main state')} onChange=${e => set({ stateAttr: e.target.value })} /><//>
          <${Row} label=${T('Tipo de lectura', 'Reading type')} wide><${Seg} value=${s.feedback} options=${[
            ['optimistic', T('Lo que informa Home Assistant', 'What Home Assistant reports'), 'home'],
            ['measured', T('Medido por un sensor aparte', 'Measured by a separate sensor'), 'sensor'],
            ['transmitter', T('Sólo envío, sin lectura', 'Send only, no reading'), 'send'],
          ]} onChange=${v => set({ feedback: v })} label=${T('Tipo de lectura', 'Reading type')} /><//>
          <div className="row" style=${{ gap: 8, justifyContent: 'flex-end', marginTop: 6 }}><button type="button" className="ib" onClick=${() => toast(T('Valores sugeridos restablecidos.', 'Suggested values restored.'))} title=${T('Restablecer valores sugeridos', 'Reset to suggested values')}><${Ic} n="reset" s=${17} /></button><button type="button" className="btn pri" onClick=${() => toast(T('Fuente de estado aplicada.', 'State source applied.'))}><${Ic} n="check" s=${16} w=${2.2} />${T('Aplicar', 'Apply')}</button></div>
        <//>
      </div>`
      }
      ${
        s.ask &&
        html`<div className="askbar" ref=${askInView19}><${ConfirmBar} text=${s.ask.text} yes=${s.ask.label} onYes=${() => {
          const y = s.ask.yes;
          set({ ask: null });
          y();
        }} onNo=${() => set({ ask: null })} /></div>`
      }
    </aside>
  </div>`;
}

const DIR = { n: -90, ne: -45, e: 0, se: 45, s: 90, sw: 135, w: 180, nw: -135, c: 25 };

function symParts(s, S0) {
  const k = s.scale / 100;
  let h = Math.round(S0 * k),
    w = h;
  if (s.shape === 'pill') w = Math.round(h * 1.75);
  if (s.shape === 'dot') {
    w = 16;
    h = 16;
  }
  const items = s.data.filter(d => d.visible);
  const ring = items.find(d => d.show === 'ring');
  const pad = ring ? { s: 3, m: 5, l: 8 }[ring.width] + 2 : 0;
  const W = w + pad * 2,
    H = h + pad * 2;
  const parts = [];
  const rd = a => (a * Math.PI) / 180;
  const onRing = a => [Math.cos(rd(a)) * (W / 2 - pad / 2), Math.sin(rd(a)) * (H / 2 - pad / 2)];
  const al = alertActive(s);
  const fmtR = key => {
    const r = READ[key];
    return r.kind === 'enum'
      ? T(...(STATE_NAME[r.v] || ['—', '—']))
      : r.v === null || r.v === undefined
        ? '—'
        : `${String(r.v).replace('.', LANG === 'es' ? ',' : '.')} ${r.u || ''}`;
  };
  items.forEach(d => {
    const r = READ[d.src],
      v = readValue(s, d),
      col = itemColor(d, v);
    const src = { human: T(...r.src), code: r.code || String(d.src).replace('#', ' · ') };
    const colours =
      d.colorMode === 'ranges'
        ? d.ranges.map(g => [g.color, `${g.from}–${g.to} ${r.u || ''}`])
        : d.colorMode === 'state'
          ? (r.opts || []).map(o => [d.states[o], T(...(STATE_NAME[o] || [o, o]))])
          : [[d.color, T('Siempre', 'Always')]];
    const base = {
      id: 'd-' + d.id,
      color: col,
      src,
      colours,
      now: fmtR(d.src),
      mod: 'indicators',
      flash: 'fx-' + d.id,
      icon: SHOW[d.show][2],
    };
    const what = r.kind === 'enum' ? T(...r.n).toLowerCase() : T(...r.n).toLowerCase();
    if (d.show === 'ring')
      parts.push({
        ...base,
        n: T('Anillo', 'Ring'),
        what: T(
          `Se llena de ${d.min} a ${d.max} ${r.u || ''} según la ${what}. Su color cambia por ${d.colorMode === 'ranges' ? 'rangos' : 'un color fijo'}.`,
          `Fills from ${d.min} to ${d.max} ${r.u || ''} with the ${what}. Its colour ${d.colorMode === 'ranges' ? 'changes by ranges' : 'is fixed'}.`,
        ),
        at: onRing(-60),
        dir: -60,
      });
    else if (d.show === 'text' && d.pos === 'c')
      parts.push({
        ...base,
        n: T('Valor en el centro', 'Value in the centre'),
        what: T(`Muestra la ${what} adentro del símbolo.`, `Shows the ${what} inside the symbol.`),
        at: [0, h * 0.18],
        dir: 20,
      });
    else if (d.show === 'fill')
      parts.push({
        ...base,
        n: T('Relleno', 'Fill'),
        what: T(
          `El fondo se llena según la ${what}${d.invert ? ' (al revés: 100 % es vacío)' : ''}.`,
          `The background fills with the ${what}${d.invert ? ' (reversed: 100 % is empty)' : ''}.`,
        ),
        at: [-w * 0.2, -h * 0.25],
        dir: -150,
      });
    else if (d.show === 'iconColor')
      parts.push({
        ...base,
        n: T('Color del ícono', 'Icon colour'),
        what: T(`El ícono toma un color según el ${what}.`, `The icon takes a colour from the ${what}.`),
        at: [0, -h * 0.12],
        dir: -115,
      });
    else if (d.show === 'border')
      parts.push({
        ...base,
        n: T('Borde', 'Border'),
        what: T(`El borde toma un color según la ${what}.`, `The border takes a colour from the ${what}.`),
        at: [w / 2, 0],
        dir: 10,
      });
    else {
      const [ax, ay] = anchor(d.pos, w, h, pad);
      const n =
        d.show === 'led'
          ? T('Luz de estado (LED)', 'Status light (LED)')
          : d.show === 'badge'
            ? T('Globo con número', 'Number bubble')
            : T('Etiqueta', 'Label');
      const txt =
        d.show === 'led'
          ? T(
              `Cambia de color con el ${what}: cada estado tiene el suyo.`,
              `Changes colour with the ${what}: each state has its own.`,
            )
          : d.show === 'badge'
            ? T(`Muestra el número de la ${what}.`, `Shows the number of the ${what}.`)
            : T(
                `Muestra la ${what}${d.label ? ' con la etiqueta «' + d.label + '»' : ''}.`,
                `Shows the ${what}${d.label ? ' labelled «' + d.label + '»' : ''}.`,
              );
      parts.push({ ...base, n, what: txt, at: [ax, ay], dir: DIR[d.pos] ?? 0 });
    }
  });
  if (al.count) {
    const [ax, ay] = anchor(s.alertLook.pos, w, h, pad);
    const look = {
      halo: T('un halo que late', 'a pulsing halo'),
      shake: T('el símbolo se sacude', 'the symbol shakes'),
      blink: T('el símbolo parpadea', 'the symbol blinks'),
      none: T('sin animación', 'no animation'),
    }[s.alertLook.anim || 'halo'];
    parts.push({
      id: 'alert',
      n:
        al.count === 1
          ? T('Alerta activa', 'Active alert')
          : T(`${al.count} alertas activas`, `${al.count} active alerts`),
      icon: 'bell',
      color: s.sevColors[al.sev],
      what: T(
        `Se ve con ${look}${s.alertLook.mark !== 'none' ? ' y una marca' : ''}. El color sale de la gravedad (${T(...SEV[al.sev])}).`,
        `Shown with ${look}${s.alertLook.mark !== 'none' ? ' and a mark' : ''}. The colour comes from the severity (${SEV[al.sev][1]}).`,
      ),
      src: {
        human: al.list.map(a => a.name).join(' · '),
        code:
          al.list
            .filter(a => a.src)
            .map(
              a =>
                `${T(...READ[a.src].n)} ${a.op} ${READ[a.src].kind === 'enum' ? T(...stateName(a.value)) : a.value + ' ' + (READ[a.src].u || '')}${a.dur ? ` · ${a.dur} min` : ''}`,
            )
            .join(' · ') || T('Simulada desde Alertas', 'Simulated from Alerts'),
      },
      colours: Object.keys(SEV).map(k => [s.sevColors[k], T(...SEV[k])]),
      now: T(...SEV[al.sev]),
      mod: 'rules',
      flash: 'mod-rules',
      at: [ax, ay],
      dir: DIR[s.alertLook.pos] ?? -135,
    });
  }
  const pw = s.controls.find(c => c.fn === 'power' || c.fn === 'clean');
  const on = pw ? !!s.ctlVal[pw.id] : s.devOn !== false;
  if (s.anim && s.anim.while !== 'none') {
    const nm = (ANIM_WHILE_.find(x => x[0] === s.anim.while) || [0, ['', '']])[1];
    parts.push({
      id: 'anim',
      n: T(`Animación «${nm[0]}»`, `Animation «${nm[1]}»`),
      icon: 'sparkle',
      color: s.anim.color || KIND_COLOR[s.kind],
      what: T(
        'Se ve mientras el aparato está prendido. No es una alerta: sólo muestra que está funcionando.',
        'Shows while the device is on. It is not an alert: it only shows that it is working.',
      ),
      src: {
        human: T('Si está prendido', 'Whether it is on'),
        code: pw ? `${ctlName(pw)} · ${T('lo último enviado', 'last sent')}` : s.device,
      },
      colours: [
        [
          s.anim.color || KIND_COLOR[s.kind],
          s.anim.color ? T('Elegido', 'Chosen') : T('El del aparato', 'The device’s'),
        ],
      ],
      now: on ? T('Prendido: se ve', 'On: it shows') : T('Apagado: no se ve', 'Off: hidden'),
      mod: 'anim',
      flash: 'mod-anim',
      at: onRing(200),
      dir: 200,
    });
  }
  parts.push({
    id: 'body',
    n: T('Ícono y fondo', 'Icon and background'),
    icon: symIc(s),
    color: '#5F6E66',
    what: T(
      `El ícono dice qué aparato es. Estilo ${T(...STYLES[pickStyle(s.symStyle)].n)}${s.color ? ', color ' + s.color : ''}.`,
      `The icon tells which device it is. ${STYLES[pickStyle(s.symStyle)].n[1]} style${s.color ? ', colour ' + s.color : ''}.`,
    ),
    src: { human: T('Lo elegís en Aspecto', 'Chosen in Look'), code: s.device },
    colours: [],
    now: T(...STYLES[pickStyle(s.symStyle)].n),
    mod: 'look',
    flash: 'mod-look',
    at: [-w * 0.32, h * 0.32],
    dir: 140,
  });
  const m = S0 / 46;
  s.controls
    .filter(c => c.plan.on)
    .forEach(c => {
      const f = FN[c.fn],
        fm = formsOf(c.fn, c).find(x => x[0] === c.plan.form);
      const swipe = ALWAYS_SWIPE.includes(c.plan.form) || (c.g.swipe && CAN_SWIPE.includes(c.plan.form));
      const at = [c.plan.dx * m, c.plan.dy * m];
      parts.push({
        id: 'c-' + c.id,
        ctl: c,
        n: ctlName(c),
        icon: c.icon || f.ic,
        color: f.acc || KACC[f.k],
        what: T(
          `${KIND_OF(f)[1]} al lado del símbolo, con forma «${fm ? fm[1][0] : ''}»${swipe ? '. Se desliza para cambiar el valor' : ''}. Es el mismo control que está en el control completo.`,
          `${KIND_OF(f)[1]} next to the symbol, as «${fm ? fm[1][1] : ''}»${swipe ? '. Swipe it to change the value' : ''}. It is the same control as in the full control.`,
        ),
        src: {
          human: s.via === 'ha' && !f.custom ? 'Home Assistant' : T(...(REMOTES[s.remote] || [0, ['', '']])[1]),
          code: s.via === 'ha' && !f.custom ? f.ha || '' : (c.cmds || []).filter(Boolean).join(' · '),
        },
        colours: [],
        now:
          f.k === 'value' || f.k === 'rel'
            ? fmtV(def(c), s.ctlVal[c.id])
            : f.k === 'toggle'
              ? s.ctlVal[c.id]
                ? T('Prendido', 'On')
                : T('Apagado', 'Off')
              : '',
        mod: 'controls',
        flash: 'ct-' + c.id,
        at,
        dir: (Math.atan2(at[1], at[0]) * 180) / Math.PI,
        far: true,
      });
    });

  const around = parts.filter(p => !p.far).sort((a, b) => a.dir - b.dir);
  for (let i = 1; i < around.length; i++)
    if (around[i].dir - around[i - 1].dir < 24) around[i].dir = around[i - 1].dir + 24;
  return { parts, W, H, w, h };
}

function SymbolMap({ s, fx, onClose, onEdit }) {
  READ = readSym(s);
  const S0 = 96;
  const { parts, W, H } = symParts(s, S0);
  const [pick, setPick] = useState(parts[0] ? parts[0].id : '');
  useEffect(() => {
    const k = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const CW = 480,
    CH = 440,
    cx0 = CW / 2,
    cy0 = CH / 2 - 6;
  const R0 = Math.max(W, H) / 2 + 40;
  const pinOf = p => {
    if (p.far) {
      const len = Math.hypot(p.at[0], p.at[1]) || 1;
      return [cx0 + p.at[0] + (p.at[0] / len) * 46, cy0 + p.at[1] + (p.at[1] / len) * 46];
    }
    const a = (p.dir * Math.PI) / 180;
    return [cx0 + Math.cos(a) * R0, cy0 + Math.sin(a) * R0];
  };
  const cur = parts.find(p => p.id === pick);
  return html`<div className="smap-back" onPointerDown=${e => {
    if (e.target === e.currentTarget) onClose();
  }} role="dialog" aria-modal="true" aria-label=${T('Partes del símbolo', 'Parts of the symbol')}>
    <div className="smap">
      <div className="smap-h">
        <span className="tile g"><${Ic} n=${symIc(s)} s=${18} /></span>
        <div className="col" style=${{ minWidth: 0 }}><b>${T('Partes del símbolo', 'Parts of the symbol')}</b><span className="sub ell">${s.name} · ${parts.length} ${T('partes', 'parts')} · ${T('tocá un número', 'tap a number')}</span></div>
        <button type="button" className="ib" onClick=${onClose} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${18} w=${2} /></button>
      </div>
      <div className="smap-b">
        <div className="smap-stage" style=${{ width: CW, height: CH }}>
          <svg className="smap-lines" width=${CW} height=${CH} aria-hidden="true">${parts.map(p => {
            const [px, py] = pinOf(p);
            return html`<line key=${p.id} x1=${cx0 + p.at[0]} y1=${cy0 + p.at[1]} x2=${px} y2=${py} className=${cx(p.id === pick && 'on')} />`;
          })}${parts.map(p => html`<circle key=${'d' + p.id} cx=${cx0 + p.at[0]} cy=${cy0 + p.at[1]} r=${p.id === pick ? 4.5 : 3} className=${cx('dotp', p.id === pick && 'on')} />`)}</svg>
          <span className="smap-sym" style=${{ left: cx0, top: cy0 }}><${Sym} s=${s} size=${S0} fx=${fx} /></span>
          ${s.controls.filter(c => c.plan.on).map(c => html`<span key=${c.id} className="smap-ctl inert" style=${{ left: cx0 + c.plan.dx * (S0 / 46), top: cy0 + c.plan.dy * (S0 / 46) }}><${Ctl} c=${c} v=${s.ctlVal[c.id]} onV=${() => {}} place="plan" st=${pickStyle(c.plan.style, s.symStyle)} /></span>`)}
          ${parts.map((p, i) => {
            const [px, py] = pinOf(p);
            return html`<button key=${p.id} type="button" className=${cx('pinn', p.id === pick && 'on')} style=${{ left: px, top: py, '--pc': p.color }} onClick=${() => setPick(p.id)} title=${p.n} aria-label=${p.n}>${i + 1}</button>`;
          })}
        </div>
        <div className="smap-list">
          ${parts.map(
            (p, i) => html`<div key=${p.id} className=${cx('pl', p.id === pick && 'on')}>
            <button type="button" className="pl-h" onClick=${() => setPick(p.id === pick ? '' : p.id)} aria-expanded=${p.id === pick}><span className="pinn sm" style=${{ '--pc': p.color }}>${i + 1}</span><${Ic} n=${p.icon} s=${16} /><span className="col" style=${{ minWidth: 0 }}><b className="ell">${p.n}</b>${p.now && html`<span className="sub ell">${p.now}</span>`}</span><${Ic} n=${p.id === pick ? 'chevUp' : 'chevDown'} s=${15} w=${2} c="#6B7A72" /></button>
            ${
              p.id === pick &&
              html`<div className="pl-b">
              <span className="pl-k">${T('Qué es', 'What it is')}</span><span>${p.what}</span>
              <span className="pl-k">${T('De dónde sale', 'Where it comes from')}</span><span>${p.src.human}${p.src.code && html`<code>${p.src.code}</code>`}</span>
              ${p.colours.length > 0 && html`<span className="pl-k">${T('Colores', 'Colours')}</span><span className="pl-sw">${p.colours.map(([c, l], j) => html`<span key=${j} className="pl-c"><i style=${{ background: c }}></i>${l}</span>`)}</span>`}
              <div className="row" style=${{ justifyContent: 'flex-end' }}><button type="button" className="btn" onClick=${() => onEdit(p.mod, p.flash)}><${Ic} n="pencil" s=${15} />${T('Editar', 'Edit')}</button></div>
            </div>`
            }
          </div>`,
          )}
        </div>
      </div>
    </div>
  </div>`;
}

function AddDevicePanel({ onClose, toast }) {
  const [q, setQ] = useState('');
  const match = n =>
    !q ||
    T(...n)
      .toLowerCase()
      .includes(q.toLowerCase());
  const add = n => {
    toast(
      LANG === 'es'
        ? `«${n[0]}» quedó en el centro del plano: arrastralo a su lugar.`
        : `«${n[1]}» is in the middle of the plan: drag it into place.`,
    );
    onClose();
  };
  const groups = haAddable()
    .map(([r, list]) => [r, list.filter(x => match(x[1]))])
    .filter(([, l]) => l.length);
  const addBtn = n =>
    html`<button type="button" className="ib" onClick=${() => add(n)} title=${T('Agregar al plano', 'Add to the plan')} aria-label=${T('Agregar', 'Add') + ' ' + T(...n)}><${Ic} n="plus" s=${18} w=${2} /></button>`;
  return html`<div className="adp">
    <div className="sheet-head"><span className="sym-icon-btn"><${Ic} n="plus" s=${24} /></span><div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Agregar aparato', 'Add device')}</b><span className="sub">${T('De Home Assistant o sin vincular', 'From Home Assistant or unlinked')}</span></div><button type="button" className="ib" data-hm-back="" onClick=${onClose} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${18} w=${2} /></button></div>
    <div className="panel-body"><div className="v15">
      <label className="v-search"><${Ic} n="search" s=${16} c="#6B7A72" /><input id="add-device-search" value=${q} onInput=${e => setQ(e.target.value)} placeholder=${T('Buscar en Home Assistant', 'Search Home Assistant')} aria-label=${T('Buscar en Home Assistant', 'Search Home Assistant')} /></label>
      ${groups.map(([r, l]) => html`<div key=${r || 'none'} className="v15" style=${{ gap: 6 }}><div className="v-sec">${r || T('Sin espacio', 'No space')}</div><div className="v-list">${l.map(x => html`<div key=${x[0]} className="v-li"><span className="v-ic"><${Ic} n=${x[2]} s=${16} /></span><span className="t"><b>${T(...x[1])}</b><small>${x[3]}</small></span>${x[4] ? html`<span className="v-tag">${T('En el plano', 'On the plan')}</span>` : addBtn(x[1])}</div>`)}</div></div>`)}
      ${!groups.length && html`<span className="sub">${T('Ningún aparato se llama así.', 'No device has that name.')}</span>`}
      <div className="v-sec">${T('Sin vincular', 'Unlinked')}</div>
      <div className="v-list"><div className="v-li"><span className="v-ic"><${Ic} n="shape" s=${16} /></span><span className="t"><b>${T('Un dibujo o recordatorio', 'A drawing or reminder')}</b><small>${T('No necesita aparato', 'Needs no device')}</small></span>${addBtn(['Símbolo nuevo', 'New symbol'])}</div></div>
    </div></div>
  </div>`;
}

function Devices19({ s, set, nRead, toast }) {
  const pick = !!s.devPick,
    setPick = v => set({ devPick: v });
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('all');
  const [ask, setAsk] = useState('');
  const [reads, setReads] = useState('');
  const main = {
    id: 'ha:' + s.device,
    kind: s.kind,
    via: 'ha',
    name: [devName(s.device), devName(s.device)],
    main: true,
  };
  const extra = (s.links || []).filter(l => l.id !== main.id);
  const list = s.standalone ? [] : [main, ...extra.filter(l => !(l.via === 'ha' && l.id === main.id))];
  const remRows = Object.keys(REMOTES).map(k => ({
    id: k,
    kind: REMOTE_KIND[k] || 'fan',
    icon: kindIc(REMOTE_KIND[k] || 'fan'),
    name: REMOTES[k][1],
    area: placeOrNone(homeModel().controlPlace(k)),
    det: [
      `Control · ${REMOTES[k][0].toUpperCase()} · ${REMOTES[k][2].length} botones`,
      `Remote · ${REMOTES[k][0].toUpperCase()} · ${REMOTES[k][2].length} buttons`,
    ],
    via: REMOTES[k][0],
  }));
  const devRows = haDevices19().map(d => ({
    id: 'ha:' + d.id,
    kind: d.kind,
    icon: kindIc(d.kind),
    name: d.name,
    area: placeOrNone(d.area[0]),
    det: readingsText(d.id, KIND_NAME[d.kind]),
    via: 'ha',
  }));
  const rows = (tab === 'rem' ? remRows : tab === 'dev' ? devRows : [...devRows, ...remRows]).filter(
    r => !q || (T(...r.name) + ' ' + T(...r.area) + ' ' + r.id).toLowerCase().includes(q.toLowerCase()),
  );
  const areas = [...new Set(rows.map(r => T(...r.area)))];
  const linked = id => list.some(l => l.id === id);
  const add = r => {
    set(o => ({ links: [...(o.links || []), { id: r.id, kind: r.kind, via: r.via, name: r.name }] }));
    setPick(false);
    setQ('');
    toast(
      T(
        `«${T(...r.name)}» quedó vinculado: sus lecturas y sus botones ya se pueden usar en este símbolo.`,
        `«${T(...r.name)}» is linked: its readings and buttons can now be used in this symbol.`,
      ),
    );
  };
  const badgeOf = l => (l.via === 'ha' ? 'HA' : l.via.toUpperCase());
  const detOf = l =>
    l.via === 'ha'
      ? l.main
        ? `${s.device} · ${nRead} ${T('lecturas', 'readings')}`
        : l.id.replace(/^ha:/, '') + ' · ' + T(...readingsText(l.id.replace(/^ha:/, '')))
      : `${T(...(REMOTES[l.id] || [0, ['', '']])[1])} · ${(REMOTES[l.id] || [0, 0, []])[2].length} ${T('botones', 'buttons')}`;
  return html`<div className="col" style=${{ gap: 8 }}>
    ${
      !s.standalone &&
      html`<div className="card">${list.map(
        l => html`<div key=${l.id} className="li dev19">
      <span className="tile g"><${Ic} n=${KINDS[l.kind] ? KINDS[l.kind].icon : 'link'} s=${17} /></span>
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...l.name)}${l.main ? html` <span className="kchip">${T('principal', 'main')}</span>` : null}</b><span className="sub ell">${detOf(l)}</span></span>
      <span className="row" style=${{ gap: 2 }}><span className=${cx('tbadge', l.via)}>${badgeOf(l)}</span>
        ${l.via === 'ha' && html`<button type="button" className=${cx('ib sm', reads === l.id && 'on')} onClick=${() => setReads(reads === l.id ? '' : l.id)} title=${T('Lecturas que usa', 'Readings it uses')} aria-label=${T('Lecturas que usa', 'Readings it uses')}><${Ic} n="tune" s=${15} /></button>`}
        ${l.main ? html`<button type="button" className="ib sm" onClick=${() => set(o => ({ picking: !o.picking }))} title=${T('Cambiar dispositivo', 'Change device')} aria-label=${T('Cambiar dispositivo', 'Change device')}><${Ic} n="pencil" s=${15} /></button>` : html`<button type="button" className="ib sm danger" onClick=${() => setAsk(l.id)} title=${T('Desvincular', 'Unlink')} aria-label=${T('Desvincular', 'Unlink')}><${Ic} n="linkOff" s=${15} /></button>`}
      </span>
      ${
        reads === l.id &&
        html`<div className="lifull col" style=${{ gap: 2 }}>${Object.keys(READ)
          .slice(0, l.main ? 99 : 3)
          .map(
            k =>
              html`<label key=${k} className="checkrow"><input type="checkbox" checked=${!!s.readings[k]} onChange=${e => set(o => ({ readings: { ...o.readings, [k]: e.target.checked } }))} /><span>${T(...READ[k].n)}</span><span className="sub">${READ[k].kind === 'enum' ? T(...stateName(READ[k].v)) : READ[k].v + ' ' + READ[k].u}</span></label>`,
          )}</div>`
      }
      ${
        ask === l.id &&
        html`<div className="lifull"><${ConfirmBar} text=${T(`¿Desvincular «${T(...l.name)}»? Sus botones en el plano y sus lecturas dejan de usarse.`, `Unlink «${T(...l.name)}»? Its plan buttons and readings stop being used.`)} yes=${T('Desvincular', 'Unlink')} icon="linkOff" onYes=${() => {
          set(o => ({ links: (o.links || []).filter(x => x.id !== l.id) }));
          setAsk('');
        }} onNo=${() => setAsk('')} /></div>`
      }
    </div>`,
      )}</div>`
    }
    ${
      !s.standalone &&
      s.controls.length > 0 &&
      html`<div className="fullrow"><span className="tile g"><${Ic} n="remote" s=${17} /></span><span className="col" style=${{ minWidth: 0 }}><b>${T('Control completo', 'Full control')}</b><span className="sub ell">${s.controls.filter(c => c.panel.on).length} ${T('controles', 'controls')} · ${T('junta los botones de todos', 'joins the buttons of all of them')}</span></span><button type="button" className="btn sm pri" data-nav="1" onClick=${() => {
        set({ dsel: '', dtab: 'ctl' });
        if (typeof go === 'function') go('disenador');
      }}><${Ic} n="design" s=${14} />${T('Editar', 'Edit')}</button>${
        REMOTES[s.remote] &&
        html`<button type="button" className="ib sm" onClick=${() => {
          set({ cpview: 'remote', cpRemote: s.remote, cpLearn: false });
          if (typeof go === 'function') go('controles');
        }} title=${T('Abrir en Controles', 'Open in Controls')} aria-label=${T('Abrir en Controles', 'Open in Controls')}><${Ic} n="chevRight" s=${16} w=${2} /></button>`
      }</div>`
    }
    ${s.picking && html`<div className="card pad col" style=${{ gap: 6 }}>${devOthers(s.kind, s.device).map(([id, n]) => html`<button key=${id} type="button" className=${cx('pickrow', s.device === id && 'on')} onClick=${() => set({ device: id, picking: false })}><span className="radio"><i></i></span><span className="col"><span>${n}</span><span className="sub">${id}</span></span></button>`)}</div>`}
    ${
      pick
        ? html`<div className="dpick2">
      <label className="ep-q box"><${Ic} n="search" s=${15} /><input value=${q} onInput=${e => setQ(e.target.value)} placeholder=${T('Buscar dispositivo, control o espacio', 'Search device, remote or space')} aria-label=${T('Buscar', 'Search')} /></label>
      <${Seg} value=${tab} options=${[
        ['all', T('Todos', 'All')],
        ['dev', T('Dispositivos', 'Devices')],
        ['rem', T('Controles', 'Remotes')],
      ]} onChange=${setTab} label=${T('Mostrar', 'Show')} />
      ${areas.map(a => html`<div key=${a} className="dp-grp"><span className="mini">${a}</span><div className="card">${rows.filter(r => T(...r.area) === a).map(r => html`<button key=${r.id} type="button" className="li dprow" disabled=${linked(r.id)} onClick=${() => add(r)}><span className="tile"><${Ic} n=${r.icon} s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...r.name)}</b><span className="sub ell">${T(...r.det)}</span></span>${linked(r.id) ? html`<span className="cfchip b">${T('Ya está', 'Linked')}</span>` : html`<${Ic} n="plus" s=${16} w=${2.2} />`}</button>`)}</div></div>`)}
      ${!rows.length && html`<span className="sub">${T('No hay nada que coincida.', 'Nothing matches.')}</span>`}
      <div className="foot19"><button type="button" className="lnk" data-nav="" onClick=${() => setQ('.')}>${T('Cualquier entidad', 'Any entity')}</button><button type="button" className="btn" data-nav="" onClick=${() => {
        setPick(false);
        setQ('');
      }}>${T('Cancelar', 'Cancel')}</button></div>
    </div>`
        : html`<button type="button" className="btn w" data-nav="" onClick=${() => setPick(true)} disabled=${s.standalone}><${Ic} n="plus" s=${16} w=${2.2} />${T('Vincular otro dispositivo o control', 'Link another device or remote')}</button>`
    }
    <div className="r2"><${Ic} n="linkOff" s=${17} c="#5F6E66" /><span>${T('No necesita vínculo', 'Needs no link')}</span><${Tog} on=${s.standalone} onChange=${v => set({ standalone: v })} label=${T('No necesita vínculo', 'Needs no link')} /><span></span></div>
  </div>`;
}

const SNAP_MODES = [
  ['guides', ['Guías e imanes', 'Guides and magnets'], 'magnet'],
  ['grid', ['Cuadrícula', 'Grid'], 'grid4'],
  ['free', ['Libre', 'Free'], 'move'],
];

const HIST_KEYS = [
  'controls',
  'data',
  'anim',
  'scale',
  'roomScale',
  'opacity',
  'shape',
  'color',
  'symStyle',
  'alerts',
  'alertLook',
  'links',
  'infra',
  'tap',
  'hold',
  'standalone',
  'name',
];

function PerifStage19({
  s,
  set,
  fx,
  planCtls,
  kOf,
  setVal,
  sayUse,
  previewRef,
  startDrag,
  dragId,
  updList,
  symHalf,
  devOn,
  togglePower,
  tab,
}) {
  const [g, setG] = useState(null);
  const [snap, setSnap] = useState('guides');
  const [rings, setRings] = useState(true);
  const [z, setZ] = useState(1);

  const H = useRef({ list: [], i: -1, applying: false, t: 0, first: null });
  const [, force] = useState(0);
  const snapNow = () => Object.fromEntries(HIST_KEYS.map(k => [k, s[k]]));
  const sig = [
    JSON.stringify(
      HIST_KEYS.map(k => s[k]),
      (k, v) => (k === 'open' ? undefined : v),
    ),
  ];
  useEffect(() => {
    const h = H.current;
    if (h.kind !== s.kind || h.sel !== s.id) {
      h.list = [];
      h.i = -1;
      h.first = null;
      h.kind = s.kind;
      h.sel = s.id;
    }
    if (h.applying) {
      h.applying = false;
      return;
    }
    if (h.first && screen === 'ficha') markDirty19();
    clearTimeout(h.t);
    h.t = setTimeout(() => {
      const snapS = snapNow();
      h.list = h.list
        .slice(0, h.i + 1)
        .concat([snapS])
        .slice(-60);
      h.i = h.list.length - 1;
      if (!h.first) h.first = snapS;
      force(x => x + 1);
    }, 280);
  }, sig);
  const apply = snapS => {
    H.current.applying = true;
    set(snapS);
    force(x => x + 1);
  };
  const h = H.current;
  const canUndo = h.i > 0,
    canRedo = h.i < h.list.length - 1,
    dirty = h.first && h.list.length > 1;
  const undo = () => {
    if (!canUndo) return;
    h.i -= 1;
    apply(h.list[h.i]);
  };
  const redo = () => {
    if (!canRedo) return;
    h.i += 1;
    apply(h.list[h.i]);
  };
  const reset = () => {
    if (!h.first) return;
    h.list = [h.first];
    h.i = 0;
    apply(h.first);
  };

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const f = e => {
      e.preventDefault();
      setZ(v => Math.max(0.5, Math.min(3, Number((v * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(2)))));
    };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, []);
  const half = symHalf();
  const D = half[0] * 2;
  const RINGS = [Math.round(half[0] + 26), Math.round(half[0] + 52), Math.round(half[0] + 78)];
  const others = id => planCtls.filter(o => o.id !== id);
  const pctZ = Math.round(z * 100);
  const zoomAt = c => c.plan.zoomAt || 150;
  const visNow = c => (c.plan.vis === 'zoom' ? pctZ >= zoomAt(c) : c.plan.vis === 'select' ? !!s.symSel : true);
  const live = !!s.use;
  const SIZE_STEPS = [
    [0.6, 'S'],
    [0.8, 'M'],
    [1, '='],
    [1.25, 'L'],
    [1.5, 'XL'],
  ].map(([f, n]) => [Math.round(D * f), n]);
  const drag = (e, c) => {
    if (live) return;
    e.preventDefault();
    e.stopPropagation();
    const k = kOf(c),
      sx = e.clientX,
      sy = e.clientY,
      ox = c.plan.dx,
      oy = c.plan.dy;
    const th = 7 / k;
    let moved = false;
    const move = ev => {
      let dx = (ev.clientX - sx) / k,
        dy = (ev.clientY - sy) / k;
      if (!moved && Math.hypot(dx, dy) < 3) return;
      if (c.plan.locked) return;
      moved = true;
      if (ev.shiftKey) {
        const a = Math.atan2(dy, dx),
          st = Math.round(a / (Math.PI / 4)) * (Math.PI / 4),
          L = Math.hypot(dx, dy);
        dx = Math.cos(st) * L;
        dy = Math.sin(st) * L;
      }
      let x = ox + dx,
        y = oy + dy;
      const guides = [];
      const mode = ev.altKey ? 'free' : snap;
      if (mode === 'grid') {
        x = Math.round(x / 8) * 8;
        y = Math.round(y / 8) * 8;
      }
      if (mode === 'guides') {
        const xs = [0, ...others(c.id).map(o => o.plan.dx)],
          ys = [0, ...others(c.id).map(o => o.plan.dy)];
        const nx = xs.find(t => Math.abs(x - t) < th),
          ny = ys.find(t => Math.abs(y - t) < th);
        if (nx !== undefined) {
          x = nx;
          guides.push({ t: 'v', x: nx });
        }
        if (ny !== undefined) {
          y = ny;
          guides.push({ t: 'h', y: ny });
        }
        const r = Math.hypot(x, y);
        if (nx === undefined && ny === undefined && r > half[0]) {
          const a = Math.atan2(y, x),
            st = Math.round(a / (Math.PI / 8)) * (Math.PI / 8);
          if (Math.abs(a - st) * r < th * 1.4) {
            x = Math.cos(st) * r;
            y = Math.sin(st) * r;
            guides.push({ t: 'a', a: st, deg: Math.round(((st * 180) / Math.PI + 360) % 360) });
          }
        }
        const rs = [...RINGS, ...others(c.id).map(o => Math.round(Math.hypot(o.plan.dx, o.plan.dy)))];
        const r2 = Math.hypot(x, y),
          nr = rs.find(t => Math.abs(r2 - t) < th);
        if (nr && (nx === undefined || ny === undefined) && r2 > 0) {
          x = (x / r2) * nr;
          y = (y / r2) * nr;
          guides.push({ t: 'c', r: nr, same: !RINGS.includes(nr) });
        }
      }
      setG({ id: c.id, guides, mode });
      updList('controls', c.id, xx => ({ plan: { ...xx.plan, at: '', dx: Math.round(x), dy: Math.round(y) } }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setG(null);
      if (!moved)
        set(o => ({
          ptab: 'controls',
          open: { perif: true },
          controls: o.controls.map(xx => ({ ...xx, open: xx.id === c.id })),
          flash: 'ct-' + c.id,
        }));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const resize = (e, c) => {
    e.preventDefault();
    e.stopPropagation();
    const k = kOf(c),
      sx = e.clientX,
      sy = e.clientY,
      [w0, h0] = boxOf(c, 'plan');
    const sizes = [
      ...SIZE_STEPS.map(([v, n]) => [v, n === '=' ? T('el símbolo', 'the symbol') : n]),
      ...others(c.id).map(o => [boxOf(o, 'plan')[0], ctlName(o)]),
    ];
    const move = ev => {
      let w = Math.max(24, Math.min(260, Math.round(w0 + ((ev.clientX - sx) * 2) / k))),
        hh = Math.max(24, Math.min(240, Math.round(h0 + ((ev.clientY - sy) * 2) / k)));
      if (ev.shiftKey) {
        const m = Math.max(w, hh);
        w = m;
        hh = m;
      }
      let match = '';
      if (!ev.altKey && snap !== 'free') {
        const sw = sizes.find(([t]) => Math.abs(w - t) < 5);
        if (sw) {
          w = Math.round(sw[0]);
          if (ev.shiftKey) hh = w;
          match = sw[1];
        }
      }
      setG({ id: c.id, guides: [], size: { w, h: hh, match, square: ev.shiftKey } });
      updList('controls', c.id, xx => ({ plan: { ...xx.plan, fine: true, w, h: hh } }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setG(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const ringsNow = [...RINGS, ...planCtls.map(o => Math.round(Math.hypot(o.plan.dx, o.plan.dy)))].filter(
    (v, i, a) => v > half[0] + 6 && a.indexOf(v) === i,
  );
  const SM = SNAP_MODES.find(m => m[0] === snap);
  const label = q =>
    q.t === 'h'
      ? T('alineado en horizontal', 'aligned horizontally')
      : q.t === 'v'
        ? T('alineado en vertical', 'aligned vertically')
        : q.t === 'a'
          ? q.deg + '°'
          : q.same
            ? T('misma distancia', 'same distance')
            : T('anillo', 'ring');
  return html`<div className="perifstage">
    <div className=${cx('ps-board', live && 'live')} ref=${previewRef} style=${{ backgroundSize: `${Math.round(16 * z)}px ${Math.round(16 * z)}px` }} onClick=${e => {
      if (e.target.closest('.ps-sym') && !g) set(o => ({ symSel: !o.symSel }));
    }}>
      <div className="ps-zoom">
        <svg className="ps-guides" width="2" height="2" aria-hidden="true">
          ${!live && rings && snap === 'guides' && ringsNow.map(r => html`<circle key=${'r' + r} cx="1" cy="1" r=${r} className="gring" />`)}
          ${!live && g && g.mode === 'guides' && [0, 1, 2, 3, 4, 5, 6, 7].map(i => html`<line key=${'s' + i} x1="1" y1="1" x2=${1 + Math.cos((i * Math.PI) / 4) * 260} y2=${1 + Math.sin((i * Math.PI) / 4) * 260} className="gspoke" />`)}
          ${g && g.guides.map((q, i) => (q.t === 'h' ? html`<line key=${i} x1="-400" x2="400" y1=${1 + q.y} y2=${1 + q.y} className="gline" />` : q.t === 'v' ? html`<line key=${i} y1="-400" y2="400" x1=${1 + q.x} x2=${1 + q.x} className="gline" />` : q.t === 'a' ? html`<line key=${i} x1="1" y1="1" x2=${1 + Math.cos(q.a) * 300} y2=${1 + Math.sin(q.a) * 300} className="gline" />` : html`<circle key=${i} cx="1" cy="1" r=${q.r} className="gline c" />`))}
        </svg>
        ${!live && g && g.mode === 'grid' && html`<i className="ps-grid"></i>`}
        <span className="ps-sym"><${Sym} s=${s} size=${46} fx=${fx} drag=${!live && tab === 'indicators' ? startDrag : undefined} dragId=${dragId} showTargets=${!live && tab === 'indicators'} /></span>
        ${planCtls.map(c => {
          const k = kOf(c);
          const hid = !visNow(c);
          return html`<div key=${c.id} className=${cx('pctl', !live && 'edit', g && g.id === c.id && 'drag', c.plan.locked && 'locked', hid && 'zhide', s.flash === 'ct-' + c.id && 'flash')} style=${{ left: `calc(50% + ${c.plan.dx * k}px)`, top: `calc(50% + ${c.plan.dy * k}px)` }} onPointerDown=${e => drag(e, c)} title=${ctlName(c) + (c.plan.vis === 'zoom' ? ' · ' + T('se ve desde', 'shows from') + ' ' + zoomAt(c) + ' %' : c.plan.vis === 'select' ? ' · ' + T('se ve al tocar el símbolo', 'shows when the symbol is tapped') : '')}>
          <div className=${cx('pctl-in', !live && 'inert')} style=${k !== 1 ? { transform: `scale(${k})` } : null}><${Ctl} c=${c} v=${s.ctlVal[c.id]} onV=${setVal(c.id)} place="plan" st=${pickStyle(c.plan.style, s.symStyle)} onSend=${sayUse(c)} /></div>
          ${!live && c.plan.vis !== 'always' && html`<i className="pvis"><${Ic} n=${c.plan.vis === 'zoom' ? 'zoomIn' : 'tap'} s=${11} w=${2.2} /></i>`}
          ${!live && !c.plan.locked && html`<i className="prsz" onPointerDown=${e => resize(e, c)} title=${T('Agrandar · Shift: igual de ancho que de alto', 'Resize · Shift: as wide as tall')}></i>`}
        </div>`;
        })}
      </div>
      ${g && g.size && html`<span className="gsize">${g.size.w} × ${g.size.h}${g.size.square ? ' · 1:1' : ''}${g.size.match ? ' · = ' + g.size.match : ''}</span>`}
      ${g && !g.size && g.guides.length > 0 && html`<span className="gsize">${g.guides.map(label).join(' · ')}</span>`}
      <div className="ps-tl" role="group" aria-label=${T('Cambios', 'Changes')}>
        <button type="button" className="ib sm" disabled=${!canUndo} onClick=${undo} title=${T('Deshacer', 'Undo')} aria-label=${T('Deshacer', 'Undo')}><${Ic} n="undo" s=${15} /></button>
        <button type="button" className="ib sm" disabled=${!canRedo} onClick=${redo} title=${T('Rehacer', 'Redo')} aria-label=${T('Rehacer', 'Redo')}><${Ic} n="redo" s=${15} /></button>
        <button type="button" className="ib sm" disabled=${!dirty} onClick=${reset} title=${T('Volver a como estaba al abrir la ficha', 'Back to how it was when the sheet opened')} aria-label=${T('Cancelar todos los cambios', 'Cancel all changes')}><${Ic} n="reset" s=${15} /></button>
      </div>
      <div className="ps-tr" role="group" aria-label=${T('Vista', 'View')}>
        <button type="button" className=${cx('ib sm', !live && 'on')} onClick=${() => set({ use: false, symSel: false })} title=${T('Editar: mover y agrandar', 'Edit: move and resize')} aria-label=${T('Editar', 'Edit')} aria-pressed=${!live}><${Ic} n="pencil" s=${15} /></button>
        <button type="button" className=${cx('ib sm', live && 'on')} onClick=${() => set({ use: true, symSel: false })} title=${T('Usar: tocá el símbolo y usá la rueda para acercar, como en el plano', 'Use: tap the symbol and use the wheel to zoom, as on the plan')} aria-label=${T('Usar', 'Use')} aria-pressed=${live}><${Ic} n="tap" s=${15} /></button>
        <span className="ps-sep"></span>
        <button type="button" className="ib sm" onClick=${() => setSnap(SNAP_MODES[(SNAP_MODES.findIndex(m => m[0] === snap) + 1) % SNAP_MODES.length][0])} title=${T('Cómo se acomodan', 'How pieces snap') + ': ' + T(...SM[1])} aria-label=${T(...SM[1])}><${Ic} n=${SM[2]} s=${15} /></button>
        <button type="button" className=${cx('ib sm', rings && 'on')} onClick=${() => setRings(!rings)} title=${T('Anillos de guía', 'Guide rings')} aria-label=${T('Anillos de guía', 'Guide rings')} aria-pressed=${rings}><${Ic} n="ring" s=${15} /></button>
      </div>
      <div className="ps-bl" role="group" aria-label=${T('Zoom', 'Zoom')}>
        <button type="button" className="ib sm" onClick=${() => setZ(v => Math.max(0.5, Number((v - 0.25).toFixed(2))))} aria-label=${T('Alejar', 'Zoom out')} title=${T('Alejar', 'Zoom out')}><${Ic} n="minus" s=${14} w=${2.2} /></button>
        <button type="button" className="zpct" onClick=${() => setZ(1)} title=${T('Volver al 100 %', 'Back to 100 %')}>${pctZ} %</button>
        <button type="button" className="ib sm" onClick=${() => setZ(v => Math.min(3, Number((v + 0.25).toFixed(2))))} aria-label=${T('Acercar', 'Zoom in')} title=${T('Acercar', 'Zoom in')}><${Ic} n="plus" s=${14} w=${2.2} /></button>
        ${(() => {
          const hidden = planCtls.filter(c => !visNow(c));
          return (
            hidden.length > 0 &&
            html`<button type="button" className="hidn" onClick=${() => {
              setZ(Math.max(z, ...hidden.filter(c => c.plan.vis === 'zoom').map(c => zoomAt(c) / 100)));
              if (hidden.some(c => c.plan.vis === 'select')) set({ symSel: true });
            }} title=${hidden.map(c => ctlName(c) + ' · ' + (c.plan.vis === 'zoom' ? T('aparece desde', 'shows from') + ' ' + zoomAt(c) + ' %' : T('aparece al tocar el símbolo', 'shows when the symbol is tapped'))).join('\n')}><${Ic} n="eyeOff" s=${14} />${hidden.length}</button>`
          );
        })()}
      </div>
      <div className="ps-br" role="group" aria-label=${T('Probar', 'Try')}>
        <button type="button" className=${cx('ib sm', devOn && 'on')} onClick=${togglePower} title=${devOn ? T('Probar apagado', 'Try off') : T('Probar prendido', 'Try on')} aria-label=${T('Prendido o apagado', 'On or off')} aria-pressed=${devOn}><${Ic} n="power" s=${15} w=${2.2} /></button>
        <button type="button" className=${cx('ib sm', s.simulate && 'on warn')} onClick=${() => set(o => ({ simulate: !o.simulate }))} title=${T('Probar cómo se ve una alerta', 'Try how an alert looks')} aria-label=${T('Probar alerta', 'Try alert')} aria-pressed=${!!s.simulate}><${Ic} n="bellAlert" s=${15} /></button>
      </div>
      ${live && html`<span className="ps-hint">${T('Tocá el símbolo · rueda para acercar', 'Tap the symbol · wheel to zoom')}</span>`}
      <button type="button" className="ib sm tour-btn ps-guide" onClick=${() => tour20('ficha')} title=${T('Guía de la ficha', 'Sheet guide')} aria-label=${T('Guía de la ficha', 'Sheet guide')}><${Ic} n="help" s=${15} /></button>
    </div>
  </div>`;
}

function DurInput({ value, onChange, label }) {
  return html`<${Step19} value=${value} onChange=${onChange} unit="min" steps=${DUR_STEPS} />`;
}

const SINGLE20 = ['ring', 'border', 'fill', 'iconColor'];

const usedBy20 = (s, k, id) => SINGLE20.includes(k) && s.data.some(d => d.show === k && d.id !== id);

function DataSrcPick19({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const mine = Object.keys(READ).filter(k => !k.includes('.'));
  const house = ENT19.filter(e => typeof e[3] === 'number');
  const cur = READ[value];
  const ql = q.toLowerCase();
  const pickHouse = e => {
    if (!READ[e[0]])
      READ[e[0]] = rNum(
        e[1][0],
        e[1][1],
        'Casa › ' + e[1][0],
        'Home › ' + e[1][1],
        e[3],
        e[4],
        0,
        Math.max(100, Math.ceil(e[3] * 1.5)),
        e[5],
      );
    onChange(e[0]);
    setOpen(false);
    setQ('');
  };
  return html`<div className="ep19">
    <button type="button" className=${cx('ep-cur', open && 'on')} onClick=${() => setOpen(!open)} aria-expanded=${open}><span className="ep-ic"><${Ic} n=${cur && cur.ic ? cur.ic : 'gauge'} s=${16} /></span><span className="col ep-tx"><b className="ell">${cur ? T(...cur.n) : value}</b><span className="sub ell">${cur ? T(...cur.src) : ''}</span></span><${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
    ${
      open &&
      html`<div className="ep-list">
      <label className="ep-q"><${Ic} n="search" s=${15} /><input value=${q} onInput=${e => setQ(e.target.value)} placeholder=${T('Buscar en toda la casa', 'Search the whole home')} aria-label=${T('Buscar', 'Search')} /></label>
      <span className="mini ep-g">${T('Este símbolo', 'This symbol')}</span>
      ${mine
        .filter(
          k =>
            !ql ||
            T(...READ[k].n)
              .toLowerCase()
              .includes(ql),
        )
        .map(
          k =>
            html`<button key=${k} type="button" className=${cx('ep-row', k === value && 'on')} onClick=${() => {
              onChange(k);
              setOpen(false);
            }}><span className="ep-ic"><${Ic} n=${READ[k].ic || 'gauge'} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...READ[k].n)}</b><span className="sub ell">${T(...READ[k].src)}</span></span><span className="ep-st">${READ[k].kind === 'num' ? READ[k].v + ' ' + (READ[k].u || '') : ''}</span></button>`,
        )}
      <span className="mini ep-g">${T('Toda la casa', 'The whole home')}</span>
      ${house.filter(e => !ql || (T(...e[1]) + ' ' + e[0]).toLowerCase().includes(ql)).map(e => html`<button key=${e[0]} type="button" className=${cx('ep-row', e[0] === value && 'on')} onClick=${() => pickHouse(e)}><span className="ep-ic"><${Ic} n=${e[5]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...e[1])}</b><span className="sub ell mono">${e[0]}</span></span><span className="ep-st">${fmt19(e[3])} ${e[4]}</span></button>`)}
    </div>`
    }
  </div>`;
}

function ShowPick19({ s, d, onChange }) {
  const opt = k => {
    const used = usedBy20(s, k, d.id);
    return [
      k,
      SHOW[k][2],
      T(SHOW[k][0], SHOW[k][1]),
      used ? T('Ya hay uno en este símbolo', 'There is one already on this symbol') : '',
      used ? T('Ya hay uno en este símbolo', 'There is one already on this symbol') : false,
    ];
  };
  return html`<${Drop22} value=${d.show} groups=${[
    [T('Al lado del símbolo', 'Next to the symbol'), ['text', 'badge', 'led'].map(opt)],
    [T('En el símbolo', 'On the symbol'), ['ring', 'border', 'fill', 'iconColor'].map(opt)],
  ]} onChange=${onChange} label=${T('Se muestra como', 'Shown as')} />`;
}

const STATE_IC22 = {
  cool: 'snow',
  heat: 'fire',
  dry: 'water',
  fan_only: 'fan',
  off: 'power',
  on: 'power',
  standby: 'pause',
  tv: 'tv',
  hdmi1: 'input',
  hdmi2: 'input',
  apps: 'grid4',
  docked: 'home',
  cleaning: 'play',
  returning: 'home',
  paused: 'pause',
  error: 'warn',
  open: 'chevUp',
  closed: 'chevDown',
  opening: 'chevUp',
  closing: 'chevDown',
};

function TryState22({ opts, value, onChange }) {
  return html`<${Drop22} value=${value} groups=${[[null, opts.map(o => [o, STATE_IC22[o] || 'circle', T(...(STATE_NAME[o] || [o, o]))])]]} onChange=${onChange} label=${T('Probar valor', 'Try a value')} />`;
}

function GestureField19({ s, set, gkey, label, icon, G_GROUPS, gFind }) {
  const groups = G_GROUPS.map(([g, opts], i) => [
    i === 3 ? T('Botón de un control', 'A button of a remote') : g,
    opts.map(([ov, oi, ol]) => [ov, oi, ol]),
  ]);
  return html`<div className="gf19">
    <span className="gf-l"><${Ic} n=${icon} s=${16} />${label}</span>
    <${Drop22} value=${s[gkey]} groups=${groups} onChange=${v => set({ [gkey]: v })} label=${label} />
  </div>`;
}
