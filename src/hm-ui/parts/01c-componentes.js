function ptoast(text) {
  const el = $('#ptoast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(ptimer);
  ptimer = setTimeout(() => el.classList.remove('on'), 1800);
}

function Tog({ on, onChange, label, disabled }) {
  return html`<button type="button" className=${cx('tog', on && 'y')} role="switch" aria-checked=${!!on} aria-label=${label} title=${label} disabled=${disabled} onClick=${() => onChange(!on)}><i></i></button>`;
}

function Seg({ value, options, onChange, label, small }) {
  return html`<div className=${cx('seg', small && 'small')} role="radiogroup" aria-label=${label} style=${{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    ${options.map(([v, l, icon]) => html`<button key=${String(v)} type="button" role="radio" aria-checked=${value === v} className=${cx('sg', value === v && 'on')} title=${l} aria-label=${l} onClick=${() => onChange(v)}>${icon ? html`<${Ic} n=${icon} s=${17} />` : l}</button>`)}
  </div>`;
}

function HelpBtn({ open, onClick }) {
  return html`<button type="button" className=${cx('hq', open && 'on')} onClick=${onClick} aria-label=${T('Ayuda', 'Help')} title=${T('Ayuda', 'Help')} aria-expanded=${!!open}><${Ic} n="help" s=${16} w=${2} /></button>`;
}

function HelpBox({ text, onClose }) {
  return html`<div className="help"><${Ic} n="info" s=${16} w=${2} /><span>${text}</span><button type="button" className="ib sm" onClick=${onClose} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${14} w=${2} /></button></div>`;
}

function Swatches({ value, onChange, allowDefault, defaultLabel }) {
  const opts = allowDefault ? ['', ...SWATCHES] : SWATCHES;
  return html`<div className="swrow">
    ${opts.map(c => html`<button key=${c || 'def'} type="button" className=${cx('sw', (value || '') === c && 'on', !c && 'def')} style=${c ? { background: c } : null} title=${c || defaultLabel} aria-label=${c || defaultLabel} onClick=${() => onChange(c)}></button>`)}
    <label className="swb" title=${T('Otro color', 'Other colour')}><${Ic} n="dropper" s=${12} w=${2} /><input type="color" value=${/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#4F7A5A'} onChange=${e => onChange(e.target.value.toUpperCase())} aria-label=${T('Otro color', 'Other colour')} /></label>
  </div>`;
}

function clipBox19(el) {
  let top = 0,
    bottom = innerHeight;
  for (let n = el.parentElement || el.parentNode?.host; n; n = n.parentElement || n.parentNode?.host) {
    const cs = getComputedStyle(n);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const b = n.getBoundingClientRect();
      top = Math.max(top, b.top);
      bottom = Math.min(bottom, b.bottom);
    }
  }
  return { top, bottom };
}

function fitPop19(el) {
  if (!el) return;
  el.style.transform = '';
  let n = el.parentElement;
  while (n && getComputedStyle(n).overflowX === 'visible') n = n.parentElement || n.parentNode?.host;
  const r = el.getBoundingClientRect();
  const b = n ? n.getBoundingClientRect() : { left: 0, right: innerWidth };
  const lo = Math.max(b.left, 0) + 6,
    hi = Math.min(b.right, innerWidth) - 6;
  const dx = r.left < lo ? lo - r.left : r.right > hi ? Math.max(hi - r.right, lo - r.left) : 0;
  const v = clipBox19(el),
    top = v.top + 6,
    bot = v.bottom - 6;
  const a = el.offsetParent && el.offsetParent.getBoundingClientRect();
  const flip = a && r.top >= a.top && r.top - a.top <= 80 && a.top - 4 - r.height >= top;
  const dy = r.bottom <= bot ? 0 : flip ? a.top - 4 - r.height - r.top : Math.max(bot - r.bottom, top - r.top);
  if (dx || dy) el.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
}

function fitDrop19(el) {
  if (!el) return;
  const st = el.style;
  st.top = st.bottom = st.maxHeight = '';
  const r = el.getBoundingClientRect(),
    a = el.parentElement.getBoundingClientRect(),
    v = clipBox19(el);
  if (r.top >= v.top + 4 && r.bottom <= v.bottom - 4) return;
  const below = v.bottom - a.bottom - 10,
    above = a.top - v.top - 10;
  const down = r.height <= below || (r.height > above && below >= above);
  st.top = down ? 'calc(100% + 4px)' : 'auto';
  st.bottom = down ? 'auto' : 'calc(100% + 4px)';
  if (r.height > (down ? below : above)) st.maxHeight = Math.max(120, down ? below : above) + 'px';
}

function askInView19(el) {
  if (el) el.scrollIntoView({ block: 'nearest' });
}

function leaveInView19(el) {
  leaveInView19.el = el;
  if (el) el.scrollIntoView({ block: 'nearest' });
}

function leaveAgain19() {
  const el = leaveInView19.el;
  if (el && el.isConnected) el.scrollIntoView({ block: 'nearest' });
}

const NEW19 = {
  was: true,

  ed: new Set([
    'ctlVal',
    'dask',
    'dcat',
    'dcatFor',
    'dctl',
    'ddone',
    'dhelp',
    'dlearn',
    'dlearnName',
    'dlearnOpen',
    'dleave',
    'dmode',
    'dnew',
    'dnewPlan',
    'dredo',
    'dsel',
    'dsnap',
    'dsrc',
    'dstep',
    'dtab',
    'dtoast',
    'dundo',
  ]),
  key: o =>
    JSON.stringify(
      Object.keys(o)
        .sort()
        .filter(k => !NEW19.ed.has(k))
        .map(k => [k, k === 'controls' ? o.controls.filter(x => x.id !== o.dnew) : o[k]]),
    ),
};

function dirtyHere19() {
  const c = ctxNow();
  return !c || DIRTY[c].has(placeName19());
}

function undirtyHere19() {
  const c = ctxNow();
  if (c && DIRTY[c].delete(placeName19())) paintEdit19();
}

function ColorBtn({ value, onChange, label, allowDefault, defaultLabel, align }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const off = e => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);
  return html`<span className="cbtn-w" ref=${ref}>
    <button type="button" className=${cx('cbtn', open && 'on')} onClick=${() => setOpen(!open)} title=${label} aria-label=${label} aria-expanded=${open}><span className=${cx('cdot2', !value && 'auto')} style=${value ? { background: value } : null}></span><${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${13} w=${2} c="#6B7A72" /></button>
    ${
      open &&
      html`<span className=${cx('cbtn-pop', align === 'right' && 'r')} ref=${fitPop19}><${Swatches} value=${value} allowDefault=${allowDefault} defaultLabel=${defaultLabel} onChange=${c => {
        onChange(c);
        setOpen(false);
      }} /></span>`
    }
  </span>`;
}

function IconPick({ value, onChange, none }) {
  const [open, setOpen] = useState(false);
  return html`<span className="ipk">
    <button type="button" className="icp" onClick=${() => setOpen(!open)} aria-expanded=${open} title=${T('Elegir ícono', 'Choose icon')} aria-label=${T('Elegir ícono', 'Choose icon')}>${value ? html`<${Ic} n=${value} s=${17} />` : html`<span className="sub">—</span>`}</button>
    ${
      open &&
      html`<span className="ipk-pop" ref=${fitPop19}>
      ${
        none &&
        html`<button type="button" className=${cx('ipk-b', !value && 'on')} onClick=${() => {
          onChange('');
          setOpen(false);
        }} title=${T('Sin ícono', 'No icon')}><span className="sub">—</span></button>`
      }
      ${PICK_ICONS.map(
        n =>
          html`<button key=${n} type="button" className=${cx('ipk-b', value === n && 'on')} onClick=${() => {
            onChange(n);
            setOpen(false);
          }} title=${n}><${Ic} n=${n} s=${17} /></button>`,
      )}
    </span>`
    }
  </span>`;
}

function seeded(seed) {
  let x = seed;
  return () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
}

function useStore() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(x => x + 1);
    STORE.subs.add(f);
    return () => STORE.subs.delete(f);
  }, []);
  return STORE;
}

function storeSet(p) {
  STORE.s = { ...STORE.s, ...(typeof p === 'function' ? p(STORE.s) : p) };
  fichaToHome();
  STORE.subs.forEach(f => f());
}

let HM_MODEL = null;
let HM_JOINED = null;
let HOME_GEN = 0;
function homeModel() {
  if (!HM_MODEL) {
    const options = {
      product: {
        kinds: Object.fromEntries(
          Object.entries(KINDS).map(([k, K]) => [
            k,
            {
              icon: K.icon,
              read: Object.fromEntries(
                Object.entries(K.read).map(([r, R]) => [
                  r,
                  { n: R.n, u: R.u, kind: R.kind, min: R.min, max: R.max, opts: R.opts, icon: R.icon },
                ]),
              ),
              data: K.data,
            },
          ]),
        ),
        showDefault: SHOW_DEFAULT,
        stateColors: STATE_COLORS,
        animDefault: ANIM_DEF,
        kindColor: KIND_COLOR,
        fromTemplate,
        valsFor,
      },
    };
    if (env.join) HM_JOINED = env.join(options);
    HM_MODEL = HM_JOINED ? HM_JOINED.model : env.createModel(env.world, options);
    loadRemotes(HM_MODEL);
    if (HM_JOINED) {
      HM_MODEL.subscribe('replaced:home', homeReplaced);
      HM_MODEL.subscribe('states', statesCame);
      HM_MODEL.subscribe('alerts', statesCame);
      HM_MODEL.subscribe('assumed', statesCame);
    }
    if (HM_JOINED && HM_JOINED.designs) {
      HM_MODEL.subscribe('designs', designsReplaced);
      HM_JOINED.designs.subscribe(paintSoon19);
    }
    if (HM_JOINED && HM_JOINED.automationEdits) HM_JOINED.automationEdits.subscribe(paintSoon19);
  }
  return HM_MODEL;
}

let HOME_HEARD = null;
const homeSession = () => {
  if (!env.join) return null;
  homeModel();
  const session = HM_JOINED.session();
  if (session && session !== HOME_HEARD) {
    HOME_HEARD = session;
    session.subscribe(paintSoon19);
    hmRecover20();
  }
  return session;
};

const designs19 = () => (env.join && homeModel() && HM_JOINED.designs) || null;

const records19 = () => (env.join && homeModel() && HM_JOINED.records) || null;

const online19 = () => !!(env.join && homeModel() && HM_JOINED.online());

const alertSilencer = () => (env.join && homeModel() && HM_JOINED.silence) || null;

const orders19 = () => (env.join && homeModel() && HM_JOINED.orders) || null;

const timers19 = () => (env.join && homeModel() && HM_JOINED.timers) || null;

const automations19 = () => (env.join && homeModel() && HM_JOINED.automations) || null;

const edits19 = () => (env.join && homeModel() && HM_JOINED.automationEdits) || null;

const orderOf = id => (orders19() ? orders19().of(id) : null);

const unsavedDesigns19 = () => (designs19() ? designs19().unsaved() : []);

const designName19 = id => L19('Control · ', 'Remote · ') + homeModel().nameOf(id);

function designSession19() {
  const s = STORE.s;
  return designs19() && s && homeModel().symbol(s.id) ? designs19().of(homeModel().designKey(s.id)) : null;
}

const unsavedAutos19 = () => (edits19() ? edits19().unsaved() : []);

const autoName19 = id => {
  const { config, saved } = edits19().of(id) || {};
  return String((config && config.alias) || (saved && saved.alias) || '');
};

const autoPlace19 = id => {
  const name = autoName19(id);
  return L19('Automatización', 'Automation') + (name && ' · ' + name);
};

const sessions19 = () =>
  [
    ...unsavedDesigns19().map(id => designs19().of(id)),
    ...unsavedAutos19().map(id => edits19().session(id)),
    homeSession(),
  ].filter(Boolean);

const homePut = patch => homeModel().replaceHome({ ...homeModel().home(), ...patch }, true);

function fichaTake(field) {
  const f = STORE.s && homeModel().ficha(STORE.s.id);
  if (!f) return;
  STORE.s = { ...STORE.s, [field]: f[field] };
  STORE.subs.forEach(fn => fn());
}

function fichaToHome() {
  const s = STORE.s;
  if (!env.join || !s || !homeModel().symbol(s.id)) return;
  homeModel().setFicha(s.id, s);
  if (!s.controls.some(c => c.plan.on && !c.plan.id)) return;
  const ids = new Map(
    homeModel()
      .ficha(s.id)
      .controls.map(c => [c.id, c.plan.id]),
  );
  const controls = s.controls.map(c =>
    c.plan.on && !c.plan.id && ids.get(c.id) ? { ...c, plan: { ...c.plan, id: ids.get(c.id) } } : c,
  );
  STORE.s = { ...s, controls };
}

const homeGiven = () => (env.join ? !!homeSession() : !!(env.world && env.world.home));

function homeReplaced() {
  HOME_GEN++;
  for (const kept of [USO_S, RDES23]) for (const id of Object.keys(kept)) delete kept[id];
  for (const k of ['panels', 'uses', 'put']) delete PANS23[k];
  if (homeModel().symbol(STORE.sel)) storeSymbol(STORE.sel);
  else storeKind(STORE.kind);
  draw();
}

function designsReplaced(changed) {
  const keys = [...changed].filter(k => k.startsWith('replaced:') && k !== 'replaced:home').map(k => k.slice(9));
  if (!keys.length) return;
  const m = homeModel();
  for (const id of Object.keys(USO_S)) delete USO_S[id];
  for (const id of Object.keys(RDES23)) if (RDES23[id].id) delete RDES23[id];
  for (const x of m.symbols())
    if (keys.includes(m.designKey(x.id)))
      m.setFicha(x.id, { dundo: [], dredo: [], dsel: '', dnew: '', dstep: '', dsnap: null, dleave: null, dask: null });
  if (m.symbol(STORE.sel) && keys.includes(m.designKey(STORE.sel))) {
    storeSymbol(STORE.sel);
    stepsSettled19();
  }
  draw();
}

const cmdPart = c =>
  String(c)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

function fnCmd(fn) {
  const [f, part] = String(fn || '').split('.');
  const F = FN[f];
  const cmds = (F && F.cmd) || [];
  if (!F) return '';
  if (part === undefined) return cmds.length === 1 ? cmds[0] : '';
  if (F.k === 'options') {
    const i = (F.opts || []).findIndex(o => (Array.isArray(o) ? o[0] : o.id) === part);
    return i < 0 ? '' : cmds[i] || '';
  }
  if (F.k === 'pad') return cmds.find(c => cmdPart(c) === part) || '';
  const i = { up: 0, down: 1, on: 0, off: 1, start: 0, pause: 1 }[part];
  return i === undefined ? '' : cmds[i] || '';
}

const buttonCmd = b => (typeof b.label === 'string' && b.label ? b.label : fnCmd(b.fn));

const kindOfButtons = buttons => {
  const fns = buttons.map(b => String(b.fn || '').split('.')[0]);
  const score = k => fns.filter(f => f !== 'power' && f !== 'timer' && (FN_CAT[k] || []).includes(f)).length;
  return KIND_LIST.reduce((best, k) => (score(k) > score(best) ? k : best), KIND_LIST[0]);
};

function loadRemotes(m) {
  for (const [cid, c] of Object.entries(m.ha().controls || {})) {
    const via = cid.slice(0, cid.indexOf(':'));
    if (via !== 'ir' && via !== 'rf') continue;
    const buttons = c.buttons || [];
    const name = c.name || cid.slice(via.length + 1);
    REMOTES[cid] = [via, [name, name], buttons.filter(b => b.hasSignal === true).map(buttonCmd)];
    const user = m.symbols().find(s => (s.controls || []).includes(cid));
    const tmpl = c.design && c.design.tmpl;
    REMOTE_KIND[cid] = user && KINDS[user.type] ? user.type : KINDS[tmpl] ? tmpl : kindOfButtons(buttons);
  }
}

const firstRemote = () => Object.keys(REMOTES)[0] || '';

const firstMic = () => (homeModel().microphones()[0] || {}).id || '';

function symbolOfType(type) {
  const s = homeModel().firstOfType(type);
  return s ? s.id : '';
}

function storeSymbol(id) {
  const sym = id ? homeModel().symbol(id) : null;
  if (sym) homeModel().select(sym.id);
  STORE.sel = sym ? sym.id : '';
  if (sym && KINDS[sym.type]) STORE.kind = sym.type;
  STORE.s = makeInit(STORE.kind);
  STORE.subs.forEach(f => f());
}

function storeKind(kind) {
  const id = symbolOfType(kind);
  if (id) return storeSymbol(id);
  STORE.kind = kind;
  STORE.sel = '';
  STORE.s = makeInit(kind);
  STORE.subs.forEach(f => f());
}

function StylePick({ value, onChange, inherit, inheritLabel }) {
  const opts = inherit ? ['', ...STYLE_IDS] : STYLE_IDS;
  const name = value ? T(...STYLES[value].n) : `${inheritLabel} · ${T(...STYLES[GS.style].n)}`;
  return html`<div className="stpick2" role="radiogroup" aria-label=${T('Estilo', 'Style')}>
    ${opts.map(id => {
      const real = id || GS.style,
        sw = STYLES[real].sw;
      return html`<button key=${id || 'inh'} type="button" role="radio" aria-checked=${value === id} className=${cx('stp2', value === id && 'on', !id && 'inh')} onClick=${() => onChange(id)} title=${id ? T(...STYLES[id].n) + ' — ' + T(...STYLES[id].tip) : inheritLabel}>
        <span className=${cx('stp-sw', 'st-' + real)}><i style=${{ background: sw[1] }}></i><i style=${{ background: sw[2] }}></i></span>${!id && html`<i className="inh-mark"><${Ic} n="link" s=${9} w=${2.6} /></i>`}
      </button>`;
    })}
    <span className="stp2-n">${name}</span>
  </div>`;
}

function Tiles({ options, value, onChange, label, max, wrap }) {
  const [more, setMore] = useState(false);
  const shown = max && !more && options.length > max ? options.slice(0, max - 1) : options;
  const cur = options.find(o => o[0] === value);
  return html`<div className=${cx('tiles', wrap && 'wrap')} role="radiogroup" aria-label=${label}>
    ${shown.map(([v, l, i, badge]) => html`<button key=${String(v)} type="button" role="radio" aria-checked=${value === v} className=${cx('tl', value === v && 'on')} onClick=${() => onChange(v)} title=${l} aria-label=${l}><${Ic} n=${i} s=${17} />${badge ? html`<i className="tl-b">${badge}</i>` : null}</button>`)}
    ${max && options.length > max && html`<button type="button" className=${cx('tl more', more && 'on')} onClick=${() => setMore(!more)} title=${more ? T('Menos', 'Fewer') : T('Ver todas', 'See all')} aria-expanded=${more}><${Ic} n=${more ? 'minus' : 'plus'} s=${15} w=${2.2} /></button>`}
    ${cur && !wrap && options.length <= 3 && html`<span className="tl-n">${cur[1]}</span>`}
  </div>`;
}

function ConfirmBar({ text, yes, onYes, onNo, icon = 'trash', tone = 'danger' }) {
  return html`<div className="confirm" role="alertdialog" aria-label=${text} ref=${askInView19}>
    <${Ic} n="warn" s=${17} w=${2} c="#B23B32" />
    <span>${text}</span>
    <button type="button" className="btn" data-nav="1" onClick=${onNo}>${T('Cancelar', 'Cancel')}</button>
    <button type="button" className=${'btn ' + tone} onClick=${onYes}><${Ic} n=${icon} s=${15} />${yes || T('Quitar', 'Remove')}</button>
  </div>`;
}

function def(c) {
  const f = FN[c.fn];
  if (!c.vals || (f.k !== 'value' && f.k !== 'rel')) return f;
  if (c.vals.mode === 'names') {
    const names = c.vals.names.filter(Boolean);
    return { ...f, min: 0, max: Math.max(1, names.length - 1), step: 1, u: '', names, steps: [1], def: 0 };
  }
  return { ...f, min: c.vals.min, max: c.vals.max, step: c.vals.step, u: c.vals.unit ?? f.u, steps: [c.vals.step] };
}

function fmtV(f, v) {
  if (v == null || isNaN(v)) return '–';
  if (f.names) return f.names[Math.max(0, Math.min(f.names.length - 1, Math.round(v - f.min)))] || '–';
  if (f.u === 'K') return Math.round(v) + 'K';
  const d = (f.step || 1) < 1 && Number(v) % 1 !== 0 ? 1 : 0;
  const t = Number(v)
    .toFixed(d)
    .replace('.', LANG === 'es' ? ',' : '.');
  return t + (f.u === '°' ? '°' : f.u === '%' ? '%' : f.u ? ' ' + f.u : '');
}

function baseBox(form, o, n) {
  const V = o === 'v';
  switch (form) {
    case 'swipe':
      return V ? [50, 128] : [128, 46];
    case 'stepper':
      return V ? [62, 148] : [152, 50];
    case 'fader':
      return V ? [66, 172] : [184, 56];
    case 'slider':
      return V ? [44, 172] : [196, 44];
    case 'knob':
      return [96, 96];
    case 'steps':
      return V ? [66, n * 38] : [n * 46, 42];
    case 'rocker':
      return V ? [56, 128] : [128, 50];
    case 'split':
      return V ? [58, 132] : [138, 52];
    case 'switch':
      return [98, 46];
    case 'lamp':
    case 'round':
    case 'play':
      return [58, 58];
    case 'square':
      return [68, 58];
    case 'pill':
      return [142, 46];
    case 'icon':
      return [46, 46];
    case 'buttons':
      return V ? [136, n * 40] : [n * 64, 46];
    case 'cycle':
      return [108, 60];
    case 'list':
      return [160, n * 36];
    case 'dropdown':
      return [168, 38];
    case 'cross':
    case 'touch':
      return [158, 158];
    case 'row':
      return V ? [56, Math.max(2, n) * 46] : [Math.max(2, n) * 50, 50];
    case 'quad':
      return [96, 96];
    case 'pop':
      return [58, 58];
    case 'full':
      return [260, 50];
    case 'grid':
      return [158, 200];
    case 'trio':
      return V ? [58, 152] : [158, 50];
    case 'card':
      return [140, 60];
    case 'big':
      return [140, 120];
    case 'gauge':
      return [120, 120];
    case 'area':
    case 'line':
      return [280, 130];
    case 'title':
      return [280, 30];
    case 'thermo':
    case 'window':
      return [280, 210];
    case 'segment':
      return [Math.max(4, n) * 56, 46];
    case 'bars':
      return [200, 56];
    case 'display':
      return [208, 64];
    case 'cards':
      return [280, 136];
    case 'lcd':
      return [208, 120];
    case 'chips':
      return [240, 56];
    default:
      return [60, 60];
  }
}

function gridSize(form, o, n) {
  const V = o === 'v';
  const t = {
    swipe: V ? [1, 2] : [2, 1],
    stepper: V ? [1, 3] : [3, 1],
    fader: V ? [1, 3] : [4, 1],
    slider: V ? [1, 3] : [4, 1],
    knob: [2, 2],
    steps: V ? [1, Math.min(4, n)] : [4, 1],
    rocker: V ? [1, 2] : [2, 1],
    split: V ? [1, 3] : [3, 1],
    switch: [2, 1],
    lamp: [1, 1],
    round: [1, 1],
    square: [1, 1],
    icon: [1, 1],
    play: [1, 1],
    pill: [2, 1],
    buttons: V ? [2, Math.min(5, n)] : [4, 1],
    cycle: [2, 1],
    list: [2, Math.min(5, n)],
    dropdown: [2, 1],
    cross: [3, 3],
    touch: [3, 3],
    row: V ? [1, Math.min(6, n)] : [Math.min(4, Math.max(2, n)), 1],
    quad: [2, 2],
    pop: [1, 1],
    full: [4, 1],
    grid: [3, 4],
    trio: V ? [1, 3] : [3, 1],
    card: [2, 1],
    big: [2, 2],
    gauge: [2, 2],
    area: [4, 2],
    line: [4, 2],
    title: [4, 1],
    thermo: [4, 3],
    window: [4, 3],
    segment: [4, 1],
    bars: [2, 1],
    display: [3, 1],
    cards: [4, 2],
    lcd: [3, 2],
    chips: [4, 1],
  };
  return t[form] || [1, 1];
}

function boxOf(c, place) {
  const p = c[place];
  const [w, h] = baseBox(p.form, p.o, countOf(c));
  if (place === 'plan' && p.fine) return [p.w, p.h, Math.min(p.w / w, p.h / h)];
  const z = ZP[place][p.size] || 1;
  return [Math.round(w * z), Math.round(h * z), z];
}

function pressOn(el) {
  if (!el) return;
  el.classList.add('down');
}

function pressOff(el) {
  if (!el) return;
  el.classList.remove('down');
  el.classList.remove('hit');
  void el.offsetWidth;
  el.classList.add('hit');
  setTimeout(() => el.classList.remove('hit'), 450);
}

function bindGesture(e, o) {
  if (e.button !== undefined && e.button !== 0) return;
  e.stopPropagation();
  const el = e.currentTarget,
    r = el.getBoundingClientRect();
  const frac = o.axis === 'v' ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  try {
    el.setPointerCapture(e.pointerId);
  } catch (x) {}
  pressOn(el);
  const px = { s: 28, m: 16, r: 9 }[o.sens || 'm'];
  const st = { x: e.clientX, y: e.clientY, acc: 0, moved: false, held: false };
  let rep = null;
  const holdT = setTimeout(() => {
    if (st.moved) return;
    st.held = true;
    if (o.onHold) rep = o.onHold(frac);
  }, 480);
  const move = ev => {
    const d = o.axis === 'v' ? st.y - ev.clientY : ev.clientX - st.x;
    if (!st.moved && Math.abs(d) > 5 && o.swipe) {
      st.moved = true;
      clearTimeout(holdT);
      if (rep) {
        clearInterval(rep);
        rep = null;
      }
    }
    if (st.moved && o.onStep) {
      const n = Math.trunc(d / px);
      if (n !== st.acc) {
        o.onStep(n - st.acc);
        st.acc = n;
      }
    }
  };
  const end = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
    clearTimeout(holdT);
    if (rep) clearInterval(rep);
    pressOff(el);
    if (!st.moved && !st.held && o.onTap) o.onTap(frac);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

const knownRuns = data =>
  data.reduce(
    (l, v, i) =>
      v == null ? l : i && data[i - 1] != null ? [...l.slice(0, -1), [...l[l.length - 1], i]] : [...l, [i]],
    [],
  );

function Spark({ data, w, h, color, area = true, sw = 2 }) {
  const known = data.filter(v => v != null);
  const lo = Math.min(...known),
    span = Math.max(...known) - lo || 1;
  const at = i =>
    ((i / (data.length - 1)) * w).toFixed(1) + ' ' + (h - 3 - ((data[i] - lo) / span) * (h - 6)).toFixed(1);
  const runs = knownRuns(data);
  const line = run => run.map((i, k) => (k ? 'L' : 'M') + at(i)).join(' ') + (run.length > 1 ? '' : 'h0.01');
  const x = i => ((i / (data.length - 1)) * w).toFixed(1);
  return html`<svg width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true" style=${{ display: 'block' }}>${area && runs.map(run => html`<path key=${run[0]} d=${line(run) + ` L${x(run[run.length - 1])} ${h} L${x(run[0])} ${h} Z`} fill=${color} opacity=".18"></path>`)}<path d=${runs.map(line).join(' ')} fill="none" stroke=${color} strokeWidth=${sw} strokeLinejoin="round" strokeLinecap="round"></path></svg>`;
}

const SPARK_PER = { '1h': 3, '24h': 2, '7d': 6, '30d': 1 };

const asNumber = v => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

function useSpark19(of, period) {
  const box = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const seen = new ResizeObserver(([e]) => setShown(e.target.getClientRects().length > 0));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  const read = useRecords19(() => shown);
  const source = of && of.entity && of.kind !== 'enum' ? { read: asNumber, ...of } : null;
  return [box, read(source, period, SPARK_PER[period])];
}

function SparkOf({ of, period = '24h', none, ...look }) {
  const [box, r] = useSpark19(of, period);
  return html`<span ref=${box} className="sparkof" style=${{ display: 'grid', placeItems: 'center', width: look.w, height: look.h }}>${r.known ? html`<${Spark} data=${r.values} ...${look} />` : none ? html`<small className="sub">${r.empty}</small>` : null}</span>`;
}

function SparkMax({ of, period = '24h' }) {
  const [box, r] = useSpark19(of, period);
  return html`<span ref=${box} style=${{ display: 'inline-block' }}>${T('máx.', 'max')} ${r.known ? fmtNum(r.whole.max, Math.abs(r.whole.max) < 10 ? 1 : 0) : '—'}</span>`;
}

function Ctl({ c, v: vIn, onV: onVIn, place, onSend, fit, st = 'normal', acc: accIn, inactive, ctx, live: liveIn }) {
  const [held, setHeld] = useState(undefined);
  const sends = !onVIn,
    v = sends && held !== undefined ? held : vIn;
  const onV = onVIn || (u => setHeld(x => (typeof u === 'function' ? u(x === undefined ? vIn : x) : u)));
  useEffect(() => {
    if (held === undefined) return undefined;
    const drop = () => setHeld(undefined);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
    return () => {
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', drop);
    };
  }, [held]);
  const live = !!(liveIn || (ctx && ctx.live)),
    nd = live && v == null;
  const pickedAt = x => (live && x == null ? -1 : x || 0);
  const [pop, setPop] = useState(false);
  const popRef = useRef(null);
  useEffect(() => {
    if (!pop) return undefined;
    const h = e => {
      if (popRef.current && !popRef.current.contains(e.target)) setPop(false);
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, [pop]);
  const f = def(c),
    p = c[place] || c.panel,
    plan = place === 'plan';
  const n = countOf(c);
  const [bw, bh] = baseBox(p.form, p.o, n);
  let W, H, z;
  if (fit) {
    [W, H] = fit;
    if (SQUARE.includes(p.form)) W = H = Math.min(W, H);
    z = Math.max(0.55, Math.min(1.7, Math.min(W / bw, H / bh)));
  } else [W, H, z] = boxOf(c, place);
  const V = p.o === 'v' && ORIENT.includes(p.form);
  const acc = (c.look && c.look.accent) || (st !== 'color' && accIn) || f.acc || KACC[f.k] || '#4F7A5A';
  const lk = plan
    ? {
        bg: p.bg,
        fg: p.fg,
        relief: p.relief,
        rad: p.corners ? { square: 6, round: 12, pill: 999 }[p.corners] : undefined,
        op: p.op,
      }
    : c.look || {};
  const vars = { '--fa': acc };
  if (lk.bg) vars['--k-bg'] = lk.bg;
  if (lk.fg) vars['--k-fg'] = lk.fg;
  if (lk.border) vars['--k-bd'] = `1.5px solid ${lk.border}`;
  if (lk.active) vars['--k-on-bg'] = lk.active;
  if (lk.relief === 'flat') vars['--k-sh'] = 'none';
  if (lk.relief === 'outline') {
    vars['--k-sh'] = 'none';
    vars['--k-bg'] = 'transparent';
    vars['--k-bd'] = '1.5px solid currentColor';
  }
  const R = dflt =>
    lk.rad !== undefined && lk.rad !== ''
      ? lk.rad
      : dflt === 'pill'
        ? 'var(--k-pill)'
        : dflt === undefined
          ? 'var(--k-rad)'
          : dflt;
  const fs = lk.fontSize ? lk.fontSize * Math.min(1.3, z) : Math.max(10.5, 14 * z);
  const fw = lk.weight || 600;
  const autoShow = !lk.show;
  const showIc = autoShow || lk.show !== 'text',
    showTx = autoShow ? p.form === 'pill' || f.k === 'options' : lk.show !== 'icon';
  const isz = s0 => Math.max(10, Math.round((lk.iconSize ? lk.iconSize : s0) * z));
  const root = (...cls) =>
    cx(
      'ctl',
      'st-' + st,
      plan ? 'pl' : 'pn',
      'fx-' + ((c.look && c.look.anim) || 'style'),
      inactive && 'inactive',
      ...cls,
    );
  const shell = (rad, extra) => ({
    width: W,
    height: H,
    borderRadius: R(rad),
    opacity: (lk.op ?? 100) / 100,
    fontSize: fs,
    fontWeight: fw,
    ...vars,
    ...extra,
  });
  const send = (t, how) => {
    if (sends) setHeld(undefined);
    if (onSend) onSend(inactive && !sends && t !== '@open' && t !== '@power' ? '@inactive' : t, how);
  };
  const haSrc = String(c.src || '').startsWith('ha:');
  const cmd = i =>
    haSrc
      ? (FN[c.fn].ha || 'homeassistant').split(' · ')[0] + ' · ' + c.src.slice(3)
      : (c.cmds && c.cmds[i]) || (f.cmd && f.cmd[i]) || stepsOf(c.fn, c)[i];
  const isNum = f.k === 'value' || f.k === 'rel';
  const val = isNum ? (v ?? f.def ?? f.min) : v;
  const pctNow = () => (nd ? 0 : pctOf(f, val));
  const step = (c.vals ? f.step : c.g.step) || f.step || 1;
  const wrap = c.vals?.wrap;
  const fix = x => Number((Math.round(x / step) * step).toFixed(2));
  const clampV = x => {
    const y = fix(x);
    if (wrap) {
      if (y > f.max) return f.min;
      if (y < f.min) return f.max;
    }
    return Math.max(f.min, Math.min(f.max, y));
  };
  const I = (ic, s = 18, w = 2) => html`<${Ic} n=${ic} s=${isz(s)} w=${w} />`;
  const bump = (k, hold) => {
    if (!k) return;
    if (isNum) {
      onV(x => clampV((x ?? f.def ?? f.min) + k * step));
      const by = c.sendBy || 'updown';
      send(
        by === 'advance' ? cmd(0) : by === 'level' ? fmtV(f, clampV((val ?? f.min) + k * step)) : cmd(k > 0 ? 0 : 1),
        by === 'level' && !nd ? { to: clampV(val + k * step) } : { by: k, step, held: !!hold },
      );
    } else if (f.k === 'options') {
      const L = (c.opts || optsOf(f)).length;
      onV(x => ((((x || 0) + k) % L) + L) % L);
      if (sends) sendOpt(pickedAt(val), (((pickedAt(val) + k) % L) + L) % L, L);
    }
  };
  const every = (go, ms) => {
    let n = 0;
    const t = setInterval(() => (sends && ++n > 40 ? clearInterval(t) : go()), ms);
    return t;
  };
  const repeat = k => {
    if (c.g.hold !== 'repeat') {
      if (c.g.hold === 'open') send('@open');
      return null;
    }
    bump(k);
    return every(() => bump(k, true), 130);
  };
  const tapAct = () => {
    if (c.g.tap === 'power') send('@power');
    else if (c.g.tap === 'open') send('@open');
  };
  const swipeOn = ALWAYS_SWIPE.includes(p.form) || (c.g.swipe && CAN_SWIPE.includes(p.form));
  const g = extra => ({
    onPointerDown: e => bindGesture(e, { axis: V ? 'v' : 'h', sens: c.g.sens, swipe: swipeOn, ...extra }),
  });
  const middle = c.disp?.middle || 'value';
  const valText =
    middle === 'dots' && isNum && !nd
      ? Array.from({ length: Math.min(8, nSteps(f)) }, (_, i) =>
          i <= Math.round(pctNow() * (Math.min(8, nSteps(f)) - 1)) ? '●' : '○',
        ).join('')
      : middle === 'text' && c.disp?.text
        ? c.disp.text
        : nd
          ? (f.k === 'rel' && plan && p.show === 'value' && f.short) || '—'
          : f.k === 'rel' && plan && p.show === 'value'
            ? f.short || fmtV(f, val)
            : fmtV(f, val);
  const show = plan ? p.show : 'iconValue';
  const label = () =>
    show === 'icon'
      ? I(c.icon || f.ic)
      : show === 'value'
        ? html`<b>${valText}</b>`
        : show === 'name'
          ? html`<b>${ctlName(c)}</b>`
          : html`${I(c.icon || f.ic, 16)}<b className="val" style=${c.disp?.valueSize ? { fontSize: c.disp.valueSize * z } : null}>${valText}</b>`;
  const hints = (a, b) =>
    html`<i className="hint" style=${V ? { top: 3 * z, left: '50%', transform: 'translateX(-50%)' } : { left: 4 * z, top: '50%', transform: 'translateY(-50%)' }}>${I(a, 13, 2.2)}</i><i className="hint" style=${V ? { bottom: 3 * z, left: '50%', transform: 'translateX(-50%)' } : { right: 4 * z, top: '50%', transform: 'translateY(-50%)' }}>${I(b, 13, 2.2)}</i>`;
  const ends = fr => (V ? (fr < 0.34 ? 1 : fr > 0.66 ? -1 : 0) : fr < 0.34 ? -1 : fr > 0.66 ? 1 : 0);
  const behind = c.disp?.chart?.on
    ? html`<span className="behind"><${SparkOf} of=${READ[c.disp.chart.src]} period=${c.disp.chart.period} w=${Math.max(20, W - 12)} h=${Math.max(14, H * 0.42)} color="currentColor" sw=${1.5} /></span>`
    : null;

  const sendOpt = (from, to, L) => {
    const cs = Array.from({ length: L }, (_, i) => cmd(i));
    if (!cs.every(x => x && x === cs[0])) {
      send(cmd(to), { to });
      return;
    }
    const k = (((to - from) % L) + L) % L;
    if (k) send(cs[0] + (k > 1 ? ' ×' + k : ''), { to, times: k, blind: from < 0 });
  };
  const sendNum = (from, to) => {
    const by = c.sendBy || 'updown';
    if (by === 'level') {
      send(fmtV(f, to), { to });
      return;
    }
    const k = Math.round((to - from) / step);
    if (!k) return;
    const how = { to, by: k, step };
    if (by === 'advance') {
      const L = nSteps(f) || 1,
        kk = ((k % L) + L) % L;
      send(cmd(0) + (kk > 1 ? ' ×' + kk : ''), { ...how, times: kk });
      return;
    }
    send(cmd(k > 0 ? 0 : 1) + (Math.abs(k) > 1 ? ' ×' + Math.abs(k) : ''), how);
  };
  const setTo = x => {
    onV(() => x);
    if (sends) sendNum(val, x);
  };
  const ctxCtl = fn => ctx && ctx.controls && ctx.controls.find(x => x.fn === fn);
  const pwC = ctxCtl('power') || ctxCtl('clean');
  const devOff = !!(
    pwC &&
    pwC.fn === 'power' &&
    ctx.ctlVal &&
    (live ? ctx.ctlVal[pwC.id] === false : !ctx.ctlVal[pwC.id])
  );
  const still = typeof GS !== 'undefined' && GS.anim !== 'all';
  const modeC = ctxCtl('acMode');
  const modeO = modeC ? optsOf(FN.acMode)[pickedAt(ctx.ctlVal && ctx.ctlVal[modeC.id])] : null;
  const MODE_C = FN.acMode.colors;

  if (isNum && p.form === 'thermo') {
    const pct = pctNow(),
      cxm = W / 2,
      cym = H * 0.54,
      r = Math.max(30, Math.min(W * 0.34, H * 0.42));
    const a0 = 150,
      span = 240,
      ang = a0 + pct * span;
    const P2 = (a, rr) => [cxm + rr * Math.cos((a * Math.PI) / 180), cym + rr * Math.sin((a * Math.PI) / 180)];
    const arc = (rr, from, to) => {
      const [x1, y1] = P2(from, rr),
        [x2, y2] = P2(to, rr);
      return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${rr} ${rr} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };
    const roomKey = c.disp?.sensor || (f.u === '°' && READ.temp ? 'temp' : '');
    const room = roomKey && READ[roomKey] && READ[roomKey].kind === 'num' ? READ[roomKey].v : null;
    const tone = devOff
      ? 'var(--k-track)'
      : modeO
        ? (optList(modeC)[(ctx.ctlVal && ctx.ctlVal[modeC.id]) || 0] || {}).color || 'var(--k-fill)'
        : 'var(--k-fill)';
    const angOf = (ev, el) => {
      const rc = el.getBoundingClientRect();
      let a = (Math.atan2(ev.clientY - rc.top - cym, ev.clientX - rc.left - cxm) * 180) / Math.PI;
      if (a < 0) a += 360;
      let rel = a - a0;
      if (rel < 0) rel += 360;
      if (rel > span) rel = rel > span + (360 - span) / 2 ? 0 : span;
      return clampV(f.min + (rel / span) * (f.max - f.min));
    };
    const drag = e => {
      if (e.button !== undefined && e.button !== 0) return;
      const el = e.currentTarget,
        rc = el.getBoundingClientRect();
      const d = Math.hypot(e.clientX - rc.left - cxm, e.clientY - rc.top - cym);
      if (d < r * 0.62 || d > r + 26 * z) return;
      e.stopPropagation();
      try {
        el.setPointerCapture(e.pointerId);
      } catch (x) {}
      const v0 = val;
      let last = angOf(e, el);
      onV(() => last);
      const mv = ev => {
        last = angOf(ev, el);
        onV(() => last);
      };
      const end = () => {
        el.removeEventListener('pointermove', mv);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
        sendNum(v0, last);
      };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };
    const [kx, ky] = P2(ang, r);
    const ticks = Array.from({ length: 25 }, (_, i) => {
      const a = a0 + (i * span) / 24,
        [x1, y1] = P2(a, r + 10 * z),
        [x2, y2] = P2(a, r + (i % 4 ? 13 : 17) * z);
      return html`<line key=${i} x1=${x1} y1=${y1} x2=${x2} y2=${y2} className=${cx('tick', a <= ang && !devOff && !nd && 'lit')} />`;
    });
    const pm = (ic, dd, side) =>
      html`<span className=${cx('th-b key', side)} style=${{ width: 38 * z, height: 38 * z, bottom: 6 * z, [side === 'l' ? 'left' : 'right']: 8 * z }} onPointerDown=${e => bindGesture(e, { swipe: false, onTap: () => bump(dd), onHold: () => repeat(dd) })} title=${dd > 0 ? T('Subir', 'Up') : T('Bajar', 'Down')}>${I(ic, 17, 2.6)}</span>`;
    const roomPt = room != null ? P2(a0 + pctOf(f, room) * span, r) : null;
    return html`<div className=${root('bare thermo', devOff && 'off', still && 'still')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars, '--tone': tone }} title=${ctlName(c)}>
      <svg className="th-svg" width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} onPointerDown=${drag} aria-label=${ctlName(c)}>
        <circle cx=${cxm} cy=${cym} r=${r - 16 * z} className="th-glow" />
        ${ticks}
        <path d=${arc(r, a0, a0 + span)} className="k-track" strokeWidth=${10 * z} fill="none" strokeLinecap="round" />
        ${pct > 0.005 && html`<path d=${arc(r, a0, ang)} className="th-fill" strokeWidth=${10 * z} fill="none" strokeLinecap="round" />`}
        ${
          room != null &&
          (() => {
            const ar = a0 + pctOf(f, room) * span,
              w0 = 4;
            const [tx, ty] = P2(ar, r - 9 * z),
              [b1x, b1y] = P2(ar - w0, r - 19 * z),
              [b2x, b2y] = P2(ar + w0, r - 19 * z);
            return html`<path d=${`M${tx.toFixed(1)} ${ty.toFixed(1)}L${b1x.toFixed(1)} ${b1y.toFixed(1)}L${b2x.toFixed(1)} ${b2y.toFixed(1)}Z`} className="th-room"><title>${T('Temperatura de la habitación', 'Room temperature')}</title></path>`;
          })()
        }
        ${!nd && html`<circle cx=${kx} cy=${ky} r=${11 * z} className="th-knob" />`}
      </svg>
      <div className="th-mid" style=${{ top: cym - 38 * z }}>
        <span className="th-mode" style=${{ fontSize: Math.max(10, 11.5 * z) }}>${devOff ? html`${I('power', 12, 2.4)} ${T('Apagado', 'Off')}` : modeO ? html`<span className=${'m-ic m-' + modeO[0]}>${I(modeO[1], 13, 2.2)}</span>${T(...modeO[2])}` : T('Objetivo', 'Target')}</span>
        ${(() => {
          if (nd) return html`<b className="th-val" style=${{ fontSize: 46 * z }}>—</b>`;
          const parts = fmtV(f, val)
            .replace('°', '')
            .split(LANG === 'es' ? ',' : '.');
          return html`<b className="th-val" style=${{ fontSize: 46 * z }}>${parts[0]}${parts[1] ? html`<small className="th-dec">${(LANG === 'es' ? ',' : '.') + parts[1]}</small>` : null}<sup className="th-deg">°</sup></b>`;
        })()}
        ${room != null && html`<span className="th-now" style=${{ fontSize: Math.max(10, 11.5 * z) }}><i></i>${T('Adentro', 'Inside')} ${fmtV(f, room)}</span>`}
      </div>
      ${pm('minus', -1, 'l')}${pm('plus', 1, 'r')}
    </div>`;
  }

  if (f.k === 'options' && (c.multi ?? f.multi) && (p.form === 'segment' || p.form === 'buttons')) {
    const opts = optsOf(f),
      mask = typeof val === 'number' ? val : 0;
    const icons = opts.every(o => o[1]) && lk.show !== 'text';
    return html`<div className=${root('bare segw multi')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)}>
      <div className="seg-track key" style=${{ borderRadius: R('pill'), padding: 4 * z }}>
        <div className="seg-in" style=${{ gap: 4 * z }}>${opts.map((o, i) => html`<button key=${o[0]} type="button" className=${cx('seg-b', mask & (1 << i) && 'sel')} style=${{ borderRadius: R('pill'), fontSize: Math.max(10, 12 * Math.min(1.15, z)), gap: 4 * z }} onPointerDown=${e => e.stopPropagation()} onClick=${() => (sends ? send('', { to: i }) : onV(() => mask ^ (1 << i)))} title=${T(...o[2])} aria-pressed=${!!(mask & (1 << i))}>${icons ? I(o[1], 16) : html`<span className="seg-t">${T(...o[2])}</span>`}${mask & (1 << i) ? html`<i className="selck">${I('check', 9, 3)}</i>` : null}</button>`)}</div>
      </div>
    </div>`;
  }
  if (f.k === 'options' && p.form === 'segment') {
    const opts = c.opts ? c.opts.map((o, i) => [o.v || String(i), o.icon || '', [o.label, o.label]]) : optsOf(f);
    const idx = Math.min(opts.length - 1, pickedAt(val)),
      n = opts.length;
    const lead = lk.show !== 'text' && !f.sw && !opts.some(o => o[1]);
    const inner = W - (lead ? 36 * z : 0) - 8 * z,
      slot = inner / n;
    const fz0 = Math.max(10, 12 * Math.min(1.15, z));
    const need = o => T(...o[2]).length * fz0 * 0.58 + (o[1] && lk.show !== 'text' ? 20 * z : 0) + 10;
    const fits = opts.every(o => need(o) <= slot);
    const icons = !f.sw && lk.show !== 'text' && opts.every(o => o[1]) && new Set(opts.map(o => o[1])).size === n;
    const maxCh = Math.max(...opts.map(o => T(...o[2]).length));
    const fz = icons ? fz0 : Math.max(9.5, Math.min(fz0, (slot - 8) / (maxCh * 0.58)));
    const showIc = icons && lk.show !== 'text',
      showTx =
        !f.sw && (lk.show === 'icon' && icons ? false : lk.show === 'text' || lk.show === 'iconText' || !icons || fits);
    const OL = optList(c);
    const colOf = (o, i) => (st !== 'color' && OL[i] && OL[i].color) || 'var(--k-on-bg)';
    const pick = i => {
      if (i === idx) return;
      onV(() => i);
      sendOpt(idx, i, n);
    };
    return html`<div className=${root('bare segw', still && 'still', OL.some(o => o.color) && st !== 'color' && 'tinted')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)}>
      <div className="seg-track key" style=${{ borderRadius: R('pill'), padding: 4 * z }}>
        ${lead && html`<span className="seg-lead" style=${{ width: 32 * z }} title=${ctlName(c)}>${I(c.icon || f.ic, 16)}</span>`}
        <div className="seg-in">
          ${idx >= 0 && html`<i className="seg-ind" style=${{ left: `${(idx * 100) / n}%`, width: `${100 / n}%`, background: colOf(opts[idx], idx), borderRadius: R('pill') }}></i>`}
          ${opts.map((o, i) => html`<button key=${o[0] + i} type="button" className=${cx('seg-b', i === idx && 'on')} onPointerDown=${e => e.stopPropagation()} onClick=${() => pick(i)} title=${T(...o[2])} aria-pressed=${i === idx} style=${{ fontSize: fz, gap: 4 * z }}>${f.sw ? html`<i className="swdot" style=${{ background: o[0], width: 18 * z, height: 18 * z }}></i>` : null}${showIc && html`<span className=${'m-ic an-' + ((OL[i] || {}).an || 'none')}>${I(o[1], 16)}</span>`}${showTx && html`<span className="seg-t">${T(...o[2])}</span>`}</button>`)}
        </div>
      </div>
    </div>`;
  }

  if ((f.k === 'options' || isNum) && p.form === 'bars') {
    const lv =
      f.k === 'options'
        ? c.opts
          ? c.opts.map((o, i) => [o.v || String(i), o.icon || '', [o.label, o.label]])
          : optsOf(f)
        : Array.from({ length: nSteps(f) }, (_, i) => [
            String(i),
            '',
            [fmtV(f, f.min + i * f.step), fmtV(f, f.min + i * f.step)],
          ]);
    const idx =
      f.k === 'options' ? Math.min(lv.length - 1, pickedAt(val)) : Math.round(((val ?? f.min) - f.min) / f.step);
    const auto = f.k === 'options' && lv[0] && (lv[0][0] === 'auto' || lv[0][0] === '0'),
      isAuto = auto && lv[0][0] === 'auto';
    const tailSw = f.k === 'options' && lv[lv.length - 1][0] === 'swing';
    const bars = lv.slice(auto ? 1 : 0, tailSw ? -1 : undefined),
      bi = nd ? -3 : tailSw && idx === lv.length - 1 ? -2 : auto ? idx - 1 : idx;
    const valOf = i => (f.k === 'options' ? i : clampV(f.min + i * f.step));
    const commitTo = (from, i) => {
      if (f.k === 'options') sendOpt(from, i, lv.length);
      else sendNum(f.min + from * f.step, f.min + i * f.step);
    };
    const at = (ev, el) => {
      const rc = el.getBoundingClientRect();
      const k = Math.max(0, Math.min(bars.length - 1, Math.floor(((ev.clientX - rc.left) / rc.width) * bars.length)));
      return auto ? k + 1 : k;
    };
    const slide = e => {
      if (e.button !== undefined && e.button !== 0) return;
      e.stopPropagation();
      const el = e.currentTarget,
        from = idx;
      let last = at(e, el);
      try {
        el.setPointerCapture(e.pointerId);
      } catch (x) {}
      onV(() => valOf(last));
      const mv = ev => {
        const k = at(ev, el);
        if (k !== last) {
          last = k;
          onV(() => valOf(k));
        }
      };
      const end = () => {
        el.removeEventListener('pointermove', mv);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
        commitTo(from, last);
      };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };
    const spin = bi < 0 ? 2.2 : Math.max(0.28, 1.5 / (bi + 1));
    const cap = nd
      ? '—'
      : f.capShort
        ? bi >= 0
          ? bars[bi][0]
          : ''
        : bi === -2
          ? T(...lv[lv.length - 1][2])
          : bi < 0
            ? isAuto
              ? T('Auto', 'Auto')
              : T(...lv[0][2])
            : f.capShort
              ? bars[bi][0]
              : T(...bars[Math.max(0, bi)][2]);
    return html`<div className=${root('bare barsw', bi === -1 && isAuto && 'isauto', bi === -1 && !isAuto && 'iszero', devOff && 'off', still && 'still')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)}>
      <div className="bars-box key" style=${{ padding: `${6 * z}px ${10 * z}px`, gap: 8 * z }}>
        <span className=${cx('bars-fan', ['fan', 'wind'].includes(c.icon || f.ic) && 'spin')} style=${{ '--spin': spin + 's' }}>${lk.symAnim ? html`<span className=${cx('m-ic', 'an-' + lk.symAnim, (lk.symWhen === 'always' || (!devOff && !nd && bi !== -1 && !(bi === -1 && !isAuto))) && 'go')}>${I(c.icon || f.ic, 20)}</span>` : I(c.icon || f.ic, 20)}</span>
        ${
          auto &&
          html`<button type="button" className=${cx('bar-auto', idx === 0 && 'on')} onPointerDown=${e => e.stopPropagation()} onClick=${() => {
            if (idx) {
              onV(() => 0);
              sendOpt(idx, 0, lv.length);
            }
          }} title=${T(...lv[0][2])} style=${{ fontSize: Math.max(10, 11 * z) }}>${isAuto ? 'A' : I('close', 12, 2.6)}</button>`
        }
        <div className="bars" onPointerDown=${slide} role="slider" aria-label=${ctlName(c)} aria-valuetext=${cap} style=${{ gap: Math.max(3, 5 * z) }}>${bars.map((o, i) => html`<i key=${i} className=${cx('bar', i <= bi && 'on', i === bi && 'cur')} style=${{ height: `${30 + ((i + 1) / bars.length) * 70}%`, '--i': i }} title=${T(...o[2])}></i>`)}</div>
        ${
          tailSw &&
          html`<button type="button" className=${cx('bar-auto', bi === -2 && 'on')} onPointerDown=${e => e.stopPropagation()} onClick=${() => {
            if (bi !== -2) {
              onV(() => lv.length - 1);
              sendOpt(idx, lv.length - 1, lv.length);
            }
          }} title=${T(...lv[lv.length - 1][2])}>${I('swing', 13, 2.2)}</button>`
        }
        <b className="bars-v" style=${{ fontSize: Math.max(10, 12 * z), minWidth: (f.capShort ? 10 : 34) * z }}>${cap}</b>
      </div>
    </div>`;
  }

  if (isNum && p.form === 'window') {
    const pct = pctNow();
    const wv = winOf24(c),
      horiz = winLat24(wv.win) || wv.win === 'curtains';
    const tiltC = ctxCtl('tilt');
    const tilt = tiltC && ctx.ctlVal ? pctOf(FN.tilt, ctx.ctlVal[tiltC.id] ?? FN.tilt.def) : 0.5;
    const openAt = (ev, el) => {
      const rc = el.getBoundingClientRect(),
        fx = Math.max(0, Math.min(1, (ev.clientX - rc.left) / rc.width)),
        fy = Math.max(0, Math.min(1, (ev.clientY - rc.top) / rc.height));
      const open = wv.win === 'curtains' ? Math.abs(fx - 0.5) * 2 : horiz ? (wv.side === 'r' ? fx : 1 - fx) : 1 - fy;
      return clampV(f.min + open * (f.max - f.min));
    };
    const drag = e => {
      if (e.button !== undefined && e.button !== 0) return;
      e.stopPropagation();
      const el = e.currentTarget,
        v0 = val;
      let last = openAt(e, el);
      try {
        el.setPointerCapture(e.pointerId);
      } catch (x) {}
      onV(() => last);
      const mv = ev => {
        last = openAt(ev, el);
        onV(() => last);
      };
      const end = () => {
        el.removeEventListener('pointermove', mv);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
        if (last === v0) return;
        if (c.sendBy === 'level' || (ctx && ctx.via === 'ha') || sends) send(fmtV(f, last), { to: last });
        else {
          const secs = (Math.abs(last - v0) / (f.max - f.min || 1)) * (c.travel ?? 18);
          send(
            `${cmd(last > v0 ? 0 : 1)} → ${(c.cmds && c.cmds[2]) || 'Stop'} ${secs.toFixed(1).replace('.', LANG === 'es' ? ',' : '.')} s`,
          );
        }
      };
      el.addEventListener('pointermove', mv);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    };
    const rd = wv.read ? ent19(wv.read) : null;
    const badge = html`${valText}${rd ? html`<span className="w24-rd"> · ${fmt19(rd[3])}${rd[4] ? ' ' + rd[4] : ''}</span>` : null}`;
    return html`<div className=${root('bare windoww24', still && 'still', nd && 'nd')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)}><${Window24} pos=${pct * 100} win=${wv.win} side=${wv.side} land=${wv.land} time=${wv.time} tilt=${tilt} fabric=${wv.fabric} frame=${lk.bg} badge=${badge} onDown=${drag} still=${still} rad=${R(undefined)} /></div>`;
  }

  if (f.sub === 'reading' && p.form === 'display') {
    const src = c.info?.src || firstReadKey('num');
    const r = READ[src] || { n: ['—', '—'], v: '—', u: '' };
    const stK = Object.keys(READ).find(k => READ[k].kind === 'enum' && k !== src);
    const MODE_ST = { cool: 'cool', heat: 'heat', dry: 'dry', fan: 'fan_only', auto: 'auto' };
    const stV = devOff ? 'off' : modeO ? MODE_ST[modeO[0]] : stK ? READ[stK].v : '';
    const compact = W < 180;
    const others = (
      c.info?.chips
        ? c.info.chips.filter(k => READ[k])
        : Object.keys(READ).filter(k => READ[k].kind === 'num' && k !== src)
    ).slice(0, compact ? 1 : 2);
    const num = x =>
      x === null || x === undefined || x === '' ? '—' : String(x).replace('.', LANG === 'es' ? ',' : '.');
    const big = r.kind === 'num' ? num(r.v) : T(...(STATE_NAME[r.v] || ['—', '—']));
    const lbl = src === 'temp' ? T('Adentro', 'Inside') : T(...(r.n || ['', '']));
    const stName = stV ? T(...(STATE_ACT[stV] || STATE_NAME[stV] || ['—', '—'])) : '';
    return html`<div className=${root('key info disp', 'hv-' + stV, compact && 'compact', still && 'still')} style=${shell(undefined, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${(compact ? 10 : 12) * z}px`, gap: 8 * z })} title=${stName ? ctlName(c) + ' · ' + stName : ctlName(c)}>
      <span className="col" style=${{ minWidth: 0 }}><span className="inf-l" style=${{ fontSize: Math.max(9.5, 10.5 * z) }}>${compact && stV ? html`<i className="hvdot"></i>` : null}${lbl}</span><b className="disp-big" style=${{ fontSize: (compact ? 23 : 26) * z }}>${big}<small>${r.u ? (r.u === '%' ? '%' : ' ' + r.u) : ''}</small></b></span>
      <span className="col disp-r" style=${{ gap: 4 * z }}>
        ${!compact && stV && html`<span className="disp-state" style=${{ fontSize: Math.max(10, 11.5 * z) }}><i></i>${stName}</span>`}
        <span className=${cx('disp-chips', compact && 'v')}>${others.map(k => html`<span key=${k} style=${{ fontSize: Math.max(9.5, 10.5 * z) }} title=${T(...READ[k].n)}>${I(READ[k].icon || 'gauge', 11)}${num(READ[k].v)}${READ[k].u === '%' ? '%' : ' ' + (READ[k].u || '')}</span>`)}</span>
      </span>
    </div>`;
  }

  if (isNum && (p.form === 'swipe' || p.form === 'fader')) {
    const pct = f.k === 'value' ? pctNow() : null;
    const fill =
      pct == null || nd
        ? null
        : html`<i className="fillbar" style=${V ? { left: 0, right: 0, bottom: 0, height: `${pct * 100}%`, background: f.grad || undefined } : { left: 0, top: 0, bottom: 0, width: `${pct * 100}%`, background: f.grad || undefined }}></i>`;
    return html`<div className=${root('key', V && 'v')} style=${shell(p.form === 'fader' ? undefined : 'pill')} title=${ctlName(c)} ...${g({ onStep: bump, onTap: tapAct, onHold: () => (c.g.hold === 'open' ? (send('@open'), null) : null) })}>
      ${behind}${fill}
      ${p.form === 'swipe' && hints(V ? 'chevUp' : 'chevLeft', V ? 'chevDown' : 'chevRight')}
      <span className="ctl-in" style=${{ flexDirection: V ? 'column' : 'row' }}>${label()}</span>
    </div>`;
  }
  if (isNum && p.form === 'stepper') {
    return html`<div className=${root('key', V && 'v')} style=${shell(undefined, { justifyContent: 'space-between', padding: V ? `${6 * z}px 0` : `0 ${6 * z}px` })} title=${ctlName(c)} ...${g(
      {
        onStep: bump,
        onTap: fr => {
          const d = ends(fr);
          if (d) bump(d);
          else tapAct();
        },
        onHold: fr => {
          const d = ends(fr);
          return d ? repeat(d) : null;
        },
      },
    )}>
      ${behind}<span className="ctl-k">${I(V ? 'plus' : 'minus', 20, 2.4)}</span>
      <span className="ctl-in" style=${{ fontSize: (c.disp?.valueSize || 20) * z }}><b>${valText}</b></span>
      <span className="ctl-k">${I(V ? 'minus' : 'plus', 20, 2.4)}</span>
    </div>`;
  }
  if (isNum && p.form === 'slider') {
    const pct = pctNow();
    return html`<div className=${root('bare', V && 'v')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)} ...${g({ onStep: bump, onTap: fr => setTo(clampV(f.min + (V ? 1 - fr : fr) * (f.max - f.min))) })}>
      <i className="track" style=${V ? { left: '50%', top: 6, bottom: 6, width: 6, marginLeft: -3, background: f.grad || undefined } : { top: '50%', left: 6, right: 6, height: 6, marginTop: -3, background: f.grad || undefined }}></i>
      ${!f.grad && !nd && html`<i className="track on" style=${V ? { left: '50%', bottom: 6, width: 6, marginLeft: -3, height: `calc(${pct * 100}% - ${pct * 12}px)` } : { top: '50%', left: 6, height: 6, marginTop: -3, width: `calc(${pct * 100}% - ${pct * 12}px)` }}></i>`}
      ${!nd && html`<i className="thumb" style=${V ? { left: '50%', bottom: `calc(${pct * 100}% - ${pct * 12}px)`, transform: 'translate(-50%, 50%)', width: 20 * z, height: 20 * z } : { top: '50%', left: `calc(${pct * 100}% - ${pct * 12}px + 6px)`, transform: 'translate(-50%, -50%)', width: 20 * z, height: 20 * z }}></i>`}
      <b className="tval" style=${{ fontSize: Math.max(10, 11.5 * z) }}>${valText}</b>
    </div>`;
  }
  if (isNum && p.form === 'knob') {
    const pct = pctNow(),
      S = W,
      r0 = S / 2,
      a0 = 135,
      ang = a0 + pct * 270;
    const pt = (a, r) => [r0 + r * Math.cos((a * Math.PI) / 180), r0 + r * Math.sin((a * Math.PI) / 180)];
    const arc = (r, from, to) => {
      const [x1, y1] = pt(from, r),
        [x2, y2] = pt(to, r);
      return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };
    const ticks = Array.from({ length: 11 }, (_, i) => {
      const a = a0 + i * 27,
        [x1, y1] = pt(a, r0 - 3),
        [x2, y2] = pt(a, r0 - (i % 5 ? 7 : 10));
      return html`<line key=${i} x1=${x1} y1=${y1} x2=${x2} y2=${y2} className="tick" />`;
    });
    const [nx, ny] = pt(ang, r0 * 0.42),
      [mx, my] = pt(ang, r0 * 0.2);
    return html`<div className=${root('bare knobw')} style=${{ width: S, height: S, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)} ...${g({ axis: 'v', onStep: bump, onTap: tapAct })}>
      <svg width=${S} height=${S} viewBox=${`0 0 ${S} ${S}`} aria-hidden="true">
        ${ticks}
        <path d=${arc(r0 - 14 * z, a0, a0 + 270)} className="k-track" strokeWidth=${6 * z} fill="none" strokeLinecap="round" />
        ${pct > 0.004 && html`<path d=${arc(r0 - 14 * z, a0, ang)} className="k-fill" strokeWidth=${6 * z} fill="none" strokeLinecap="round" />`}
      </svg>
      <span className="k-cap key" style=${{ width: S * 0.56, height: S * 0.56, left: S * 0.22, top: S * 0.22 }}></span>
      <svg className="k-notch" width=${S} height=${S} viewBox=${`0 0 ${S} ${S}`} aria-hidden="true">${!nd && html`<line x1=${mx} y1=${my} x2=${nx} y2=${ny} strokeWidth=${3 * z} strokeLinecap="round" />`}</svg>
      <b className="k-val" style=${{ fontSize: Math.max(10, 13 * z) }}>${valText}</b>
    </div>`;
  }
  if (isNum && p.form === 'steps') {
    const k = nSteps(f),
      idx = nd ? -1 : Math.round((val - f.min) / f.step);
    return html`<div className=${root('bare gap', V && 'v')} style=${{ width: W, height: H, opacity: (lk.op ?? 100) / 100, gap: 4 * z, ...vars }} title=${ctlName(c)} ...${g({ onStep: bump, onTap: fr => setTo(clampV(f.min + Math.min(k - 1, Math.floor((V ? 1 - fr : fr) * k)) * f.step)) })}>
      ${Array.from({ length: k }, (_, i) => html`<i key=${i} className=${cx('stp key', i <= idx && 'on')} style=${{ borderRadius: R(8 * z), fontSize: Math.max(10, 12 * z), alignSelf: 'stretch' }}>${fmtV(f, f.min + i * f.step)}</i>`)}
    </div>`;
  }
  if (f.k === 'rel' && p.form === 'rocker') {
    return html`<div className=${root('key', V && 'v')} style=${shell('pill', { justifyContent: 'space-between', padding: V ? `${8 * z}px 0` : `0 ${10 * z}px` })} title=${ctlName(c)} ...${g(
      {
        onStep: bump,
        onTap: fr => {
          const d = ends(fr);
          if (d) bump(d);
        },
        onHold: fr => {
          const d = ends(fr);
          return d ? repeat(d) : null;
        },
      },
    )}>
      <span className="ctl-k">${I(V ? 'plus' : 'minus', 18, 2.4)}</span>
      <span className="ctl-in sub2" style=${{ fontSize: Math.max(9, 11.5 * z), letterSpacing: '.06em' }}>${plan && show === 'icon' ? I(c.icon || f.ic, 15) : f.short || I(c.icon || f.ic, 15)}</span>
      <span className="ctl-k">${I(V ? 'minus' : 'plus', 18, 2.4)}</span>
    </div>`;
  }
  if (isNum && p.form === 'split') {
    const b = (ic, d) =>
      html`<span className=${root('key')} style=${shell(undefined, { width: V ? W : 50 * z, height: V ? 48 * z : H })} onPointerDown=${e => bindGesture(e, { swipe: false, onTap: () => bump(d), onHold: () => repeat(d) })}>${I(ic, 20, 2.4)}</span>`;
    return html`<div className=${root('bare', V && 'v')} style=${{ width: W, height: H, justifyContent: 'space-between', ...vars }} title=${ctlName(c)}>
      ${b(V ? 'chevUp' : 'minus', V ? 1 : -1)}<b className="sval" style=${{ fontSize: 15 * z }}>${valText}</b>${b(V ? 'chevDown' : 'plus', V ? -1 : 1)}
    </div>`;
  }
  if (isNum && p.form === 'pair') {
    const b = (ic, d) =>
      html`<span className="key pairk" style=${{ flex: 1, alignSelf: 'stretch', borderRadius: R(999) }} onPointerDown=${e => bindGesture(e, { swipe: false, onTap: () => bump(d), onHold: () => repeat(d) })} title=${d > 0 ? T('Subir', 'Up') : T('Bajar', 'Down')}>${I(ic, 20, 2.6)}</span>`;
    return html`<div className=${root('bare gap')} style=${{ width: W, height: H, gap: 8 * z, ...vars }} title=${ctlName(c)}>${b('chevDown', -1)}${b('chevUp', 1)}</div>`;
  }

  if (f.k === 'toggle' || f.k === 'action') {
    const on = f.k === 'toggle' && !!val;
    const runSeq = () => {
      const sq = c.seq || [];
      if (sends) return send('', { no: true });
      sq.forEach((s0, i) =>
        setTimeout(
          () =>
            send(
              s0.wait
                ? `${T('pausa', 'pause')} ${s0.wait} ms`
                : `${s0.cmd || '—'}${s0.times > 1 ? ' ×' + s0.times : ''}`,
            ),
          i * 420,
        ),
      );
    };
    const roomsSel = () => {
      const rc = ctxCtl('rooms');
      const mask = rc && ctx.ctlVal ? ctx.ctlVal[rc.id] || 0 : 0;
      return optsOf(FN.rooms).filter((o, i) => mask & (1 << i));
    };
    const press = () => {
      if (c.fn === 'sendState') {
        send(ssText24(c, ctx), { no: true });
        return;
      }
      if (c.fn === 'cleanRooms') {
        send(crText24(c, ctx) || T('Elegí al menos un ambiente', 'Pick at least one room'), { no: true });
        return;
      }
      if (f.k === 'toggle') {
        onV(x => !x);
        send(cmd(on ? (c.cmds?.[1] ? 1 : 0) : 0), nd ? {} : { to: !on });
      } else if (f.sub === 'seq') runSeq();
      else send(cmd(0), {});
    };
    const hold = () =>
      c.g.hold === 'open'
        ? (send('@open'), null)
        : c.g.hold === 'repeat'
          ? every(() => send(cmd(0), { held: true }), 300)
          : c.g.hold === 'other'
            ? (send(c.g.holdCmd || '—', { only: true }), null)
            : null;
    const ic = on && (c.iconOn || f.icOn) ? c.iconOn || f.icOn : c.icon || f.ic;
    const symA = el =>
      lk.symAnim
        ? html`<span className=${cx('m-ic', 'an-' + lk.symAnim, (lk.symWhen === 'always' || on || f.k === 'action') && 'go')}>${el}</span>`
        : el;
    const gp = { onPointerDown: e => bindGesture(e, { swipe: false, onTap: press, onHold: hold }) };
    const nm =
      c.fn === 'cleanRooms' && ctx
        ? roomsSel().length
          ? T('Limpiar ', 'Clean ') + roomsSel().length
          : c.crEmpty === 'none'
            ? T('Limpiar', 'Clean')
            : T('Limpiar todo', 'Clean all')
        : !c.name && f.k === 'toggle' && f.labOn
          ? T(...(on ? f.labOn : f.labOff))
          : ctlName(c);
    if (f.sub === 'brand' && (BRANDS.find(x => x[0] === c.brand) || [])[4]) {
      const b = BRANDS.find(x => x[0] === c.brand);
      const wz = Math.min(z, W / 88);
      return html`<div className=${root('key brand wm', 'b-' + b[0])} style=${shell(undefined, { '--k-fg': b[2] })} title=${T(...b[1])} ...${gp}>${b[4] === 'yt' ? html`<span className="wm-yt"><i style=${{ width: 17 * wz, height: 12 * wz }}></i><b style=${{ fontSize: 13 * wz }}>YouTube</b></span>` : b[4] === 'grid' ? I('dialpad', 17) : html`<b className=${'wm-' + b[4]} style=${{ fontSize: (b[4] === 'nf' ? 13.5 : 12.5) * wz }}>${b[3]}</b>`}</div>`;
    }
    if (f.sub === 'brand') {
      const b = BRANDS.find(x => x[0] === c.brand) || BRANDS[0];
      return html`<div className=${root('key brand')} style=${shell(undefined, { '--k-bg': b[2], '--k-fg': '#FFFFFF' })} title=${T(...b[1])} ...${gp}><b style=${{ fontSize: 22 * z, fontWeight: 800 }}>${b[3]}</b>${H > 50 && html`<span style=${{ fontSize: 11 * z }}>${T(...b[1])}</span>`}</div>`;
    }
    if (p.form === 'switch')
      return html`<div className=${root('key')} style=${shell('pill', { justifyContent: 'space-between', padding: `0 ${6 * z}px 0 ${12 * z}px` })} title=${ctlName(c)} ...${gp}>${symA(I(ic, 18))}<i className=${cx('sw-track', on && 'on')} style=${{ width: 44 * z, height: 26 * z }}><i style=${{ width: 20 * z, height: 20 * z, left: on ? `calc(100% - ${23 * z}px)` : 3 * z }}></i></i></div>`;
    const capt = lk.show === 'text' || lk.show === 'iconText';
    if (p.form === 'lamp')
      return html`<div className=${root('key', on && 'on lit', capt && 'withcap')} style=${shell(999, { flexDirection: 'column', gap: 2 * z })} title=${ctlName(c)} ...${gp}>${symA(I(ic, capt ? 19 : 22))}${capt && html`<span className="kcap" style=${{ fontSize: Math.max(9, 10.5 * z) }}>${nm}</span>`}</div>`;
    if (p.form === 'pill') {
      const pfs = Math.max(10.5, 13.5 * z),
        pTx = showTx && (!showIc || tw24(String(nm), pfs) <= W - 32 * z - 30);
      return html`<div className=${root('key', on && 'on', c.fn === 'sendState' && 'ss')} style=${shell('pill', { gap: 8 * z, padding: `0 ${12 * z}px`, justifyContent: pTx ? 'flex-start' : 'center' })} title=${ctlName(c)} ...${gp}>${behind}${showIc && html`<span className=${cx('dotst', (f.k !== 'toggle' || on) && 'y')}>${symA(I(ic, 15, 2.2))}</span>`}${pTx && html`<b className="ell" style=${{ fontSize: pfs }}>${nm}</b>`}</div>`;
    }
    if (p.form === 'icon')
      return html`<div className=${root('bare iconly', on && 'on')} style=${{ width: W, height: H, ...vars }} title=${ctlName(c)} ...${gp}>${I(ic, 24)}</div>`;
    return html`<div className=${root('key', on && 'on', c.fn === 'power' && 'pw', c.fn === 'sendState' && 'ss', capt && 'withcap')} style=${shell(p.form === 'square' ? undefined : 999, { flexDirection: 'column', gap: 2 * z })} title=${ctlName(c)} ...${gp}>${behind}${showIc && symA(I(ic, capt ? 19 : 22))}${capt && html`<span className="kcap" style=${{ fontSize: Math.max(9, 10.5 * z) }}>${nm}</span>`}</div>`;
  }

  if (f.k === 'options') {
    const opts = c.opts ? c.opts.map((o, i) => [o.v || String(i), o.icon || '', [o.label, o.label]]) : optsOf(f);
    const idx = pickedAt(val),
      cur = nd ? ['', '', ['—', '—']] : opts[idx] || opts[0];
    const pick = i => {
      onV(() => i);
      send(cmd(i), { to: i });
    };
    const oLabel = (o, sz) =>
      f.sw
        ? html`<i className="swdot" style=${{ background: o[0], width: sz, height: sz }}></i>`
        : html`${o[1] && showIc && I(o[1], 15)}${showTx && html`<span>${T(...o[2])}</span>`}`;
    if (p.form === 'cycle' && lk.show === 'name')
      return html`<div className=${root('key namek')} style=${shell(undefined, { flexDirection: 'column', gap: 2 * z })} title=${ctlName(c) + ' · ' + T(...cur[2])} ...${g({ axis: 'h', onStep: k => bump(k), onTap: () => pick((idx + 1) % opts.length) })}>${I(c.icon || f.ic, 17)}<span className="kcap" style=${{ fontSize: Math.max(9, 10.5 * z) }}>${ctlName(c)}</span></div>`;
    if (p.form === 'cycle')
      return html`<div className=${root('key')} style=${shell(undefined, { flexDirection: 'column', gap: 2 * z })} title=${ctlName(c)} ...${g({ axis: 'h', onStep: k => bump(k), onTap: () => pick((idx + 1) % opts.length), onHold: () => (c.g.hold === 'open' ? (send('@open'), null) : null) })}>${f.sw ? html`<i className="swdot" style=${{ background: cur[0], width: 22 * z, height: 22 * z }}></i>` : cur[1] ? I(cur[1], 20) : I(c.icon || f.ic, 20)}<b style=${{ fontSize: Math.max(10, 12.5 * z) }}>${T(...cur[2])}</b>${H >= 56 && html`<span className="cyc-n" style=${{ fontSize: Math.max(9, 10 * z) }}>${ctlName(c)}</span>`}</div>`;
    if (p.form === 'dropdown')
      return html`<select className=${root('sel2 key')} style=${shell(undefined, { fontSize: Math.max(11, 13 * z), padding: '0 8px' })} value=${idx} onChange=${e => pick(Number(e.target.value))} aria-label=${ctlName(c)}>${nd && html`<option value=${-1}>—</option>`}${opts.map((o, i) => html`<option key=${i} value=${i}>${T(...o[2])}</option>`)}</select>`;
    const list = p.form === 'list';
    return html`<div className=${root('bare gap', (V || list) && 'v')} style=${{ width: W, height: H, gap: 4 * z, opacity: (lk.op ?? 100) / 100, ...vars }} title=${ctlName(c)}>
      ${opts.map((o, i) => html`<button key=${o[0] + i} type="button" className=${cx('optb key', i === idx && 'on')} ...${pfx} onClick=${() => pick(i)} title=${T(...o[2])} style=${{ flex: 1, minWidth: 0, borderRadius: R(undefined), fontSize: Math.max(10, 12 * z), gap: 4 * z, justifyContent: list ? 'flex-start' : 'center' }}>${oLabel(o, 18 * z)}</button>`)}
    </div>`;
  }

  if (f.k === 'info' && f.sub === 'lcd') {
    const vOf = fn => {
      const k = ctxCtl(fn);
      return k && ctx.ctlVal ? ctx.ctlVal[k.id] : undefined;
    };
    const L = c.lcd || {},
      has = k => lcdHas24(c, k),
      tint = LCD_TINT24[L.tint || 'green'] || LCD_TINT24.green;
    const pw = vOf('power') !== false,
      modes = optsOf(FN.acMode),
      mo = modes[pickedAt(vOf('acMode'))],
      fanI = pickedAt(vOf('acFan')),
      vaneI = pickedAt(vOf('vane'));
    const room = L.temp === 'room',
      rr = room ? READ[L.src || 'temp'] : null;
    const tNum = room ? (rr && typeof rr.v === 'number' ? rr.v : null) : (vOf('temp') ?? (live ? null : FN.temp.def));
    const tStr =
      tNum == null || (!pw && !room)
        ? '--'
        : room
          ? String(Math.round(tNum * 10) / 10).replace('.', LANG === 'es' ? ',' : '.')
          : fmtV(FN.temp, tNum).replace('°', '').trim();
    const d0 = new Date(),
      hh = d0.getHours(),
      mi = String(d0.getMinutes()).padStart(2, '0');
    const clk = L.h12
      ? `${((hh + 11) % 12) + 1}:${mi} ${hh < 12 ? 'AM' : 'PM'}`
      : `${String(hh).padStart(2, '0')}:${mi}`;
    const pad = Math.round(Math.max(3, Math.min(8, Math.min(W, H) * 0.06)));
    const ip = Math.round(Math.max(3, Math.min(8, Math.min(W, H) * 0.05)));
    const iw = W - 2 * pad - 2 * ip,
      ih = H - 2 * pad - 2 * ip;
    const lay =
      iw < 84
        ? ih >= 110
          ? 'col'
          : 'tiny'
        : ih < 38
          ? 'tiny'
          : iw / ih >= 2.3 && ih < 100
            ? 'wide'
            : iw / ih <= 0.95
              ? 'tall'
              : 'full';
    const em = s0 => s0.length * 0.6 + 0.62;
    const I24 = (ic, s0) => html`<${Ic} n=${ic} s=${Math.max(8, Math.round(s0))} w=${2} />`;
    const bars = s0 =>
      html`<span className="l24-bars" style=${{ height: Math.round(s0) }}>${[1, 2, 3].map(i => html`<i key=${i} className=${cx(pw && fanI >= i && 'on')} style=${{ height: 22 + i * 26 + '%', width: Math.max(2, Math.round(s0 * 0.2)) }}></i>`)}</span>`;
    const fanEl = (s0, short) =>
      has('fan')
        ? html`<span className="l24-it">${I24('fan', s0)}${bars(s0)}${pw && fanI === 0 && !short && s0 >= 11 ? html`<small style=${{ fontSize: Math.max(7, s0 * 0.55) }}>AUTO</small>` : null}</span>`
        : null;
    const vaneEl = (s0, short) =>
      has('vane')
        ? html`<span className="l24-it">${I24('swing', s0)}<small style=${{ fontSize: Math.max(7, s0 * 0.6) }}>${!pw || vaneI < 0 ? '' : vaneI === 0 ? (short ? 'A' : 'AUTO') : vaneI === 6 ? '⇅' : vaneI}</small></span>`
        : null;
    const tempEl = fz =>
      has('temp')
        ? html`<b className="l24-t" style=${{ fontSize: Math.max(10, Math.floor(fz)) }}>${tStr}<small>°C</small></b>`
        : null;
    const clkEl = fz =>
      has('clock')
        ? html`<span className="l24-clk" style=${{ fontSize: Math.max(8, Math.floor(fz)) }}>${clk}</span>`
        : null;
    const modeAll = (s0, row) =>
      has('mode')
        ? html`<span className=${cx('l24-modes', row && 'row')}>${modes.map(o => html`<i key=${o[0]} className=${cx(pw && mo && mo[0] === o[0] && 'on')} title=${T(...o[2])}>${I24(o[1], s0)}</i>`)}</span>`
        : null;
    const modeOne = s0 =>
      has('mode') && pw && mo ? html`<i className="l24-m1" title=${T(...mo[2])}>${I24(mo[1], s0)}</i>` : null;
    const sideOn = has('fan') || has('vane');
    let body;
    if (lay === 'tiny') {
      const col = ih > iw * 1.1;
      const s1 = col ? Math.min(iw * 0.34, 16) : Math.min(ih * 0.5, 16);
      const tf = col
        ? Math.min(iw / em(tStr), ih * 0.42)
        : Math.min(ih * 0.74, (iw - (has('mode') ? s1 + 6 : 0)) / em(tStr));
      body = html`<div className=${cx('l24-in tiny', col && 'col')} style=${{ padding: ip, gap: 4 }}>${modeOne(s1)}${tempEl(tf)}</div>`;
    } else if (lay === 'wide') {
      const s1 = Math.max(9, Math.min(ih * 0.38, 20));
      const showClk = has('clock') && iw >= 230;
      const clkF = Math.min(ih * 0.3, 14);
      let rest =
        iw - (has('mode') ? s1 * 1.15 + 10 : 0) - (sideOn ? s1 * 3.4 : 0) - (showClk ? clkF * 3.2 + 8 : 0) - 12;
      let side = sideOn;
      if (side && rest / em(tStr) < ih * 0.6) {
        side = false;
        rest += s1 * 3.4;
      }
      const tf = Math.min(ih * 0.86, rest / em(tStr));
      body = html`<div className="l24-in wide" style=${{ padding: ip, gap: Math.round(Math.min(10, ih * 0.15)) }}>${modeOne(s1 * 1.15)}${tempEl(tf)}${side ? html`<span className="l24-side">${fanEl(ih >= 46 ? s1 * 0.75 : s1 * 0.85)}${ih >= 46 ? vaneEl(s1 * 0.75) : null}</span>` : null}${showClk ? clkEl(clkF) : null}</div>`;
    } else if (lay === 'col') {
      const many = ih >= 200 && has('mode');
      const ms = Math.max(8, Math.min(iw * 0.3, 16));
      const ts = Math.max(8, Math.min(iw / 4.2, 13));
      const showFan = has('fan') && ih >= 110,
        showVane = has('vane') && ih >= 160,
        showClk = has('clock') && ih >= 250;
      const used =
        (has('mode') ? (many ? 5 * (ms + 4) : ms + 6) : 0) +
        (showFan ? ts + 8 : 0) +
        (showVane ? ts + 8 : 0) +
        (showClk ? 20 : 0);
      const tf = Math.min(iw / em(tStr), (ih - used) * 0.7);
      body = html`<div className="l24-in col" style=${{ padding: ip, gap: 6 }}>${many ? modeAll(ms) : modeOne(ms)}${tempEl(tf)}${showFan ? fanEl(ts, true) : null}${showVane ? vaneEl(ts, true) : null}${showClk ? clkEl(Math.min(iw * 0.2, 12)) : null}</div>`;
    } else if (lay === 'tall') {
      const ms = Math.max(8, Math.min((iw - 8) / 5.4, 16));
      const ts = Math.max(9, Math.min(iw / 5.5, 14));
      const showClk = has('clock') && ih >= 150;
      const used = (has('mode') ? ms + 8 : 0) + (sideOn ? ts + 8 : 0) + (showClk ? 20 : 0);
      const tf = Math.min(iw / em(tStr), (ih - used) * 0.8);
      body = html`<div className="l24-in tall" style=${{ padding: ip, gap: 4 }}>${modeAll(ms, true)}${tempEl(tf)}${sideOn ? html`<span className="l24-top">${fanEl(ts, iw < 150)}${vaneEl(ts, iw < 150)}</span>` : null}${showClk ? clkEl(Math.min(iw * 0.16, 13)) : null}</div>`;
    } else {
      const ms = Math.max(9, Math.min((ih - 6) / 5.6, 18));
      const showClk = has('clock') && ih >= 70;
      const cf = Math.max(8, Math.min(ih * 0.1, 13));
      const mw = iw - (has('mode') ? ms + 14 : 0);
      const ts = Math.max(8, Math.min(ih * 0.13, 16, mw / 6.9));
      const sh = mw / Math.max(ts, 1) < 8.4;
      const tf = Math.min(ih - (sideOn ? ts + 6 : 0) - (showClk ? cf + 8 : 0) - 4, mw / em(tStr));
      body = html`<div className="l24-in full" style=${{ padding: ip, gap: 6 }}>${has('mode') ? html`${modeAll(ms)}<i className="l24-sep"></i>` : null}<span className="l24-main">${sideOn ? html`<span className="l24-top">${fanEl(ts, sh)}${vaneEl(ts, sh)}</span>` : html`<span></span>`}${tempEl(tf)}${showClk ? clkEl(cf) : null}</span></div>`;
    }
    return html`<div className=${root('key lcd24', !pw && 'off')} style=${shell(undefined, { padding: pad, '--l1': tint[0], '--l2': tint[1], '--lf': tint[2] })} title=${ctlName(c)}>${body}</div>`;
  }
  if (f.k === 'info') {
    const src = c.info?.src || firstReadKey('num');
    const r = READ[src] || { n: ['—', '—'], v: '—', u: '' };
    const txt =
      r.kind === 'enum'
        ? T(...(STATE_NAME[r.v] || ['—', '—']))
        : typeof r.v === 'number'
          ? fmtNum(r.v, r.v % 1 ? 1 : 0).replace('.', LANG === 'es' ? ',' : '.')
          : '—';
    if (f.sub === 'title')
      return html`<div className=${root('bare titlee')} style=${{ width: W, height: H, ...vars }}><b style=${{ fontSize: (lk.fontSize || 15) * Math.min(1.2, z) }}>${c.info?.text || ctlName(c)}</b></div>`;
    if (f.sub === 'sep')
      return html`<div className=${root('bare sepe')} style=${{ width: W, height: H, ...vars }}><i></i></div>`;
    if (f.sub === 'graph') {
      return html`<div className=${root('key info')} style=${shell(undefined, { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between', padding: `${6 * z}px ${8 * z}px` })} title=${ctlName(c)}>
        <span className="inf-h"><span>${c.name || T(...r.n)}</span><b>${txt}<small>${r.u ? ' ' + r.u : ''}</small></b></span>
        <${SparkOf} of=${READ[src]} period=${c.info?.period} none w=${Math.max(40, W - 16 * z)} h=${Math.max(24, H - 34 * z)} color="var(--k-fill, var(--fa))" area=${p.form !== 'line'} />
        <span className="inf-f"><span>${c.info?.period === '1h' ? '1 h' : c.info?.period === '7d' ? T('7 días', '7 days') : c.info?.period === '30d' ? T('30 días', '30 days') : '24 h'}</span><${SparkMax} of=${READ[src]} period=${c.info?.period} /></span>
      </div>`;
    }
    if (p.form === 'gauge' && r.kind === 'num') {
      const pct = r.v == null ? 0 : Math.max(0, Math.min(1, (r.v - r.min) / (r.max - r.min || 1))),
        S = W;
      return html`<div className=${root('bare gaugee')} style=${{ width: S, height: S, ...vars, '--p': pct * 75 }} title=${ctlName(c)}><span className="g-ring"></span><span className="g-in key"><b style=${{ fontSize: 18 * z }}>${txt}</b><small style=${{ fontSize: 10.5 * z }}>${r.u || ''}</small><span style=${{ fontSize: 10 * z }}>${c.name || T(...r.n)}</span></span></div>`;
    }
    return html`<div className=${root('key info', p.form === 'big' && 'big')} style=${shell(undefined, { flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', padding: `0 ${10 * z}px` })} title=${ctlName(c)}>${behind}<span className="inf-l" style=${{ fontSize: Math.max(9.5, 11 * z) }}>${c.name || T(...r.n)}</span><b style=${{ fontSize: (p.form === 'big' ? 30 : 18) * z }}>${txt}<small>${r.u ? ' ' + r.u : ''}</small></b></div>`;
  }

  const key = (ic, i, style) =>
    html`<button key=${i} type="button" className="padb key" ...${pfx} onClick=${() => send(cmd(i), { key: cmd(i) })} style=${{ borderRadius: R(undefined), ...style }}>${typeof ic === 'string' && ICONS[ic] ? I(ic, 18, 2.2) : html`<b style=${{ fontSize: 14 * z }}>${ic}</b>`}</button>`;

  const PS = Math.round(Math.min(W, H));
  const popSide = (() => {
    const g0 = c.grid,
      cols = ctx && typeof canvasOf === 'function' ? canvasOf(ctx).cols : 4;
    return !g0 ? '' : g0.x === 0 ? 'al' : g0.x + g0.w >= cols ? 'ar' : '';
  })();
  const popPanel = (cls, items) =>
    html`<div className=${cx('popover', cls, popSide)} onPointerDown=${e => e.stopPropagation()}>${items}</div>`;
  if (FN[c.fn].sub === 'presets') {
    const ps = c.presets || [];
    const vOf = fn => {
      const k = ctxCtl(fn);
      return k && ctx.ctlVal ? ctx.ctlVal[k.id] : undefined;
    };
    const match = pg =>
      !!ctx &&
      Object.entries(pg.st || {}).every(([fn, v]) => {
        const k = ctxCtl(fn);
        if (!k) return true;
        const cur0 = vOf(fn);
        if (live && cur0 == null) return false;
        return (cur0 ?? (FN[fn].k === 'toggle' ? false : FN[fn].k === 'options' ? 0 : FN[fn].def)) === v;
      });
    const apply = pg => {
      if (ctx && ctx.setVals) {
        const patch = {};
        Object.entries(pg.st || {}).forEach(([fn, v]) => {
          const k = ctxCtl(fn);
          if (k) patch[k.id] = v;
        });
        ctx.setVals(patch);
      }
      send(T('Programa', 'Preset') + ' «' + (Array.isArray(pg.n) ? T(...pg.n) : pg.n) + '» · ' + presetSummary(pg), {
        no: true,
      });
    };
    if (!ps.length)
      return html`<div className=${root('bare emptyp')} style=${{ width: W, height: H, ...vars }}>${I('presetIc', 18)}<span>${T('Sin programas · se agregan en «Qué hace»', 'No presets · add them in «What it does»')}</span></div>`;
    const vert = H > W * 1.25;
    const per = (vert ? H : W) / ps.length,
      cross = vert ? W : H;
    if (per < 30 || cross < 26) {
      const cur0 = ps.find(match),
        kp = Math.min(PS, 48, W, H);
      return html`<div className=${root('bare popw')} ref=${popRef} style=${{ width: W, height: H, ...vars }}>
        <button type="button" className=${cx('key popk pk24', (pop || cur0) && 'on')} style=${{ width: kp, height: kp, borderRadius: R(999) }} onClick=${() => setPop(!pop)} title=${ctlName(c)} aria-expanded=${pop}><${Ic} n=${cur0 ? cur0.ic : 'presetIc'} s=${Math.round(kp * 0.46)} /><i className="pk-n">${ps.length}</i></button>
        ${
          pop &&
          popPanel(
            'progpop',
            ps.map(
              (pg, i) =>
                html`<button key=${i} type="button" className=${cx('pset key', match(pg) && 'on')} ...${pfx} onClick=${() => {
                  apply(pg);
                  setPop(false);
                }} title=${(Array.isArray(pg.n) ? T(...pg.n) : pg.n) + ' · ' + presetSummary(pg)}>${I(pg.ic, 18)}<span className="kcap ell">${Array.isArray(pg.n) ? T(...pg.n) : pg.n}</span></button>`,
            ),
          )
        }
      </div>`;
    }
    const capt = (vert ? per : H) >= 46 && (vert ? W : per) >= 50;
    return html`<div className=${root('bare gap presets', vert && 'v')} style=${{ width: W, height: H, gap: 6 * z, ...vars }}>${ps.map((pg, i) => html`<button key=${i} type="button" className=${cx('pset key', match(pg) && 'on')} ...${pfx} onClick=${() => apply(pg)} title=${(Array.isArray(pg.n) ? T(...pg.n) : pg.n) + ' · ' + presetSummary(pg)} style=${{ flex: 1, minWidth: 0, minHeight: 0, alignSelf: 'stretch', borderRadius: R(undefined), gap: 3 * z }}>${I(pg.ic, 18)}${capt ? html`<span className="kcap" style=${{ fontSize: Math.max(9.5, 10.5 * z) }}>${Array.isArray(pg.n) ? T(...pg.n) : pg.n}</span>` : null}</button>`)}</div>`;
  }
  if (isGroup(c) && !(c.fn === 'coverPad' && p.form === 'swipe')) {
    const ks = keysOf(c),
      gf = GF_ALIAS[p.form] || p.form;
    const isCol = k => k.ic && k.ic[0] === '#';
    const face = (k, sz = 18) =>
      isCol(k)
        ? null
        : k.ic && ICONS[k.ic]
          ? I(k.ic, sz, 2.2)
          : html`<b style=${{ fontSize: (String(k.ic || '').length > 2 ? 11 : 15) * Math.min(1.2, z) }}>${k.ic || '·'}</b>`;
    const keyB = (k, i, st0) =>
      html`<button key=${i} type="button" className=${cx('padb key', isCol(k) && 'colk')} ...${pfx} onClick=${() => send(k.cmd || '—', { key: k.cmd })} title=${k.lb || cmdLabel(k.cmd || '')} style=${{ borderRadius: R(undefined), ...(isCol(k) ? { '--k-bg': k.ic } : {}), ...st0 }}>${face(k)}</button>`;
    if (gf === 'pop')
      return html`<div className=${root('bare popw')} ref=${popRef} style=${{ width: W, height: H, ...vars }}>
      <button type="button" className=${cx('key popk', pop && 'on')} style=${{ width: PS, height: PS, borderRadius: R(999) }} onClick=${() => setPop(!pop)} title=${ctlName(c)} aria-expanded=${pop}>${c.fn === 'numpad' && (!c.icon || c.icon === f.ic) ? html`<b style=${{ fontSize: 14 * z, letterSpacing: '.04em' }}>123</b>` : I(c.icon || f.ic || 'dots', 20)}</button>
      ${
        pop &&
        popPanel(
          c.fn === 'numpad' ? 'nums' : ks.length > 6 ? 'more' : 'nums',
          ks.map((k, i) => keyB(k, i)),
        )
      }
    </div>`;
    if (gf === 'touch') {
      const down = e => {
        e.stopPropagation();
        const el = e.currentTarget;
        pressOn(el);
        const sx = e.clientX,
          sy = e.clientY;
        const upF = ev => {
          window.removeEventListener('pointerup', upF);
          pressOff(el);
          const dx = ev.clientX - sx,
            dy = ev.clientY - sy;
          const k =
            Math.hypot(dx, dy) < 14 ? ks[4] : Math.abs(dx) > Math.abs(dy) ? ks[dx > 0 ? 3 : 2] : ks[dy > 0 ? 1 : 0];
          send((k && k.cmd) || '—', { key: k && k.cmd });
        };
        window.addEventListener('pointerup', upF);
      };
      return html`<div className=${root('key touch')} style=${shell(22)} onPointerDown=${down} title=${ctlName(c)}><span className="tp-dot" style=${{ width: 30 * z, height: 30 * z }}></span>${[0, 1, 2, 3].map(i => html`<i key=${i} className=${'tp-a a' + i}>${ks[i] && ICONS[ks[i].ic] ? I(ks[i].ic, 14, 2) : null}</i>`)}</div>`;
    }
    if (gf === 'cross') {
      const sq = Math.round(Math.min(W, H) * 0.3),
        cx0 = (W - sq) / 2,
        cy0 = (H - sq) / 2,
        d0 = Math.min(W, H) / 2 - sq / 2;
      const at0 = [
        [cx0, cy0 - d0],
        [cx0, cy0 + d0],
        [cx0 - d0, cy0],
        [cx0 + d0, cy0],
        [cx0, cy0],
      ];
      return html`<div className=${root('bare')} style=${{ width: W, height: H, position: 'relative', ...vars }} title=${ctlName(c)}>${ks.slice(0, 5).map((k, i) => keyB(k, i, { position: 'absolute', left: at0[i][0], top: at0[i][1], width: sq, height: sq, ...(i === 4 ? { borderRadius: 999, '--k-bg': 'var(--k-on-bg)', '--k-fg': 'var(--k-on-fg)' } : {}) }))}</div>`;
    }
    if (gf === 'grid' || gf === 'quad')
      return html`<div className=${root('bare grpgrid')} style=${{ width: W, height: H, gap: 4 * z, gridTemplateColumns: `repeat(${gf === 'grid' ? 3 : 2}, minmax(0, 1fr))`, ...vars }} title=${ctlName(c)}>${ks.map((k, i) => keyB(k, i, { minWidth: 0, minHeight: 0 }))}</div>`;
    return html`<div className=${root('bare gap', V && 'v')} style=${{ width: W, height: H, gap: 4 * z, ...vars }} title=${ctlName(c)}>${ks.map((k, i) => keyB(k, i, { flex: 1, alignSelf: 'stretch', minWidth: 0 }))}</div>`;
  }
  if (c.fn === 'numpad') {
    const cn = c.corners || ['-/--', '↵'];
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', cn[0], '0', cn[1]];
    const face = d =>
      d === 'Settings' ? I('gear', 17) : html`<b style=${{ fontSize: d.length > 2 ? 11 : 15 }}>${d}</b>`;
    const digit = (d, i, st0) =>
      html`<button key=${i} type="button" className="padb key" ...${pfx} onClick=${() => send(d)} title=${d === 'Settings' ? cmdLabel(d) : d} style=${{ borderRadius: R(undefined), ...st0 }}>${face(d)}</button>`;
    if (p.form === 'pop')
      return html`<div className=${root('bare popw')} ref=${popRef} style=${{ width: W, height: H, ...vars }}>
      <button type="button" className=${cx('key popk', pop && 'on')} style=${{ width: PS, height: PS, borderRadius: R(999) }} onClick=${() => setPop(!pop)} title=${T('Números', 'Numbers')} aria-expanded=${pop}><b style=${{ fontSize: 14 * z, letterSpacing: '.04em' }}>123</b></button>
      ${
        pop &&
        popPanel(
          'nums',
          keys.map((d, i) => digit(d, i)),
        )
      }
    </div>`;
    return html`<div className=${root('bare numgrid')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${keys.map((d, i) => digit(d, i, { fontSize: 15 * z }))}</div>`;
  }
  if (FN[c.fn].sub === 'more') {
    const items = c.more || [];
    return html`<div className=${root('bare popw')} ref=${popRef} style=${{ width: W, height: H, ...vars }}>
      <button type="button" className=${cx('key popk', pop && 'on')} style=${{ width: PS, height: PS, borderRadius: R(999) }} onClick=${() => setPop(!pop)} title=${ctlName(c)} aria-expanded=${pop}>${I('dots', 20)}</button>
      ${
        pop &&
        popPanel(
          'more',
          items.map(
            ([ic, cm]) =>
              html`<button key=${cm} type="button" className=${cx('padb key', ic[0] === '#' && 'colk')} ...${pfx} onClick=${() => send(cm)} title=${cmdLabel(cm)} style=${ic[0] === '#' ? { '--k-bg': ic } : null}>${ic[0] === '#' ? null : ICONS[ic] ? I(ic, 17, 2.2) : html`<b style=${{ fontSize: 11.5 }}>${ic}</b>`}</button>`,
          ),
        )
      }
    </div>`;
  }
  if (FN[c.fn].sub === 'programs') {
    const all = c.progs || [],
      ps = all.map((pg, i) => [pg, i]).filter(([pg]) => !pg.hide);
    const on = typeof val === 'number' ? val : -1;
    const list = p.form === 'list';
    const nmP = pg => pg.label || pg.n;
    const mins = c.progMins !== false;
    const tap = i => {
      if (on === i) {
        if ((c.again || 'pause') === 'none') return;
        onV(() => -1);
        send(c.again === 'dock' ? T('Termina y vuelve a la base', 'Stops and docks') : T('Pausa', 'Pause'));
        return;
      }
      onV(() => i);
      send(T('Rutina', 'Routine') + ' «' + nmP(all[i]) + '»');
    };
    if (!ps.length)
      return html`<div className=${root('bare emptyp')} style=${{ width: W, height: H, ...vars }}>${I('routine', 18)}<span>${T('Sin rutinas · vienen de la app de Roborock', 'No routines · they come from the Roborock app')}</span></div>`;
    const gap = 6 * Math.min(z, 1.2);
    const fitRows = Math.max(1, Math.floor((H + gap) / (36 + gap)));
    const maxC = list ? 1 : Math.max(1, Math.min(3, ps.length, Math.floor((W + gap) / (80 + gap))));
    const cols = [1, 2, 3].find(k => k <= maxC && k * fitRows >= ps.length) || maxC;
    const cw = (W - gap * (cols - 1)) / cols,
      cmp = cw < 112,
      stk = cw < 92 && !list;
    const fit = cols * fitRows;
    const card = (
      [pg, i],
      inPop,
    ) => html`<button key=${i} type="button" className=${cx('prog key', on === i && 'on', !inPop && cmp && 'cmp', !inPop && stk && 'stk')} ...${pfx} onClick=${() => {
      tap(i);
      setPop(false);
    }} title=${nmP(pg) + ' · ' + pg.sub}>
        <span className="prog-ic">${I(pg.ic, 17)}</span>
        <span className="col" style=${{ minWidth: 0, alignItems: 'flex-start', gap: 1 }}><b className="ell" style=${{ fontSize: Math.max(11, 12.5 * Math.min(z, 1.15)) }}>${nmP(pg)}</b>${mins && (inPop || !cmp) ? html`<span className="ell prog-s" style=${{ fontSize: Math.max(9.5, 10.5 * Math.min(z, 1.15)) }}>${pg.mins} min</span>` : null}</span>
        ${on === i ? html`<span className="prog-t">${I(c.again === 'dock' ? 'home' : c.again === 'none' ? 'play' : 'pause', 14, 2.4)}</span>` : null}
      </button>`;
    if (W < 72 || H < 30 || (ps.length > fit && fit < 2)) {
      const cur0 = all[on],
        kp = Math.min(PS, 48, W, H);
      return html`<div className=${root('bare popw')} ref=${popRef} style=${{ width: W, height: H, ...vars }}>
        <button type="button" className=${cx('key popk pk24', (pop || cur0) && 'on')} style=${{ width: kp, height: kp, borderRadius: R(999) }} onClick=${() => setPop(!pop)} title=${ctlName(c)} aria-expanded=${pop}><${Ic} n=${cur0 ? cur0.ic : 'routine'} s=${Math.round(kp * 0.46)} /><i className="pk-n">${ps.length}</i></button>
        ${
          pop &&
          popPanel(
            'progpop',
            ps.map(x => card(x, true)),
          )
        }
      </div>`;
    }
    const shown = ps.length > fit ? ps.slice(0, Math.max(1, fit - 1)) : ps;
    const rest = ps.length > fit ? ps.slice(Math.max(1, fit - 1)) : [];
    return html`<div className=${root('bare progs progs24', list && 'v')} ref=${popRef} style=${{ width: W, height: H, gap, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)', ...vars }}>
      ${shown.map(x => card(x))}
      ${rest.length > 0 && html`<button type="button" className=${cx('prog key more24', pop && 'on')} onClick=${() => setPop(!pop)} title=${T('Más rutinas', 'More routines')} aria-expanded=${pop}><b>+${rest.length}</b></button>`}
      ${
        pop &&
        rest.length > 0 &&
        popPanel(
          'progpop',
          rest.map(x => card(x, true)),
        )
      }
    </div>`;
  }
  if (c.fn === 'media' && c.mkeys) {
    return html`<div className=${root('bare gap', V && 'v')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${c.mkeys.map(([nn, cm]) => html`<button key=${cm} type="button" className="padb key" ...${pfx} onClick=${() => send(cm)} title=${cmdLabel(cm)} style=${{ flex: 1, alignSelf: 'stretch', borderRadius: R(undefined) }}>${I(nn, 18, 2.2)}</button>`)}</div>`;
  }

  if (c.fn === 'dpad' && p.form === 'touch') {
    const down = e => {
      e.stopPropagation();
      const el = e.currentTarget;
      pressOn(el);
      const sx = e.clientX,
        sy = e.clientY;
      const up = ev => {
        window.removeEventListener('pointerup', up);
        pressOff(el);
        const dx = ev.clientX - sx,
          dy = ev.clientY - sy;
        if (Math.hypot(dx, dy) < 14) send('OK');
        else if (Math.abs(dx) > Math.abs(dy)) send(cmd(dx > 0 ? 3 : 2));
        else send(cmd(dy > 0 ? 1 : 0));
      };
      window.addEventListener('pointerup', up);
    };
    return html`<div className=${root('key touch')} style=${shell(22)} onPointerDown=${down} title=${ctlName(c)}><span className="tp-dot" style=${{ width: 30 * z, height: 30 * z }}></span>${['chevUp', 'chevDown', 'chevLeft', 'chevRight'].map((nn, i) => html`<i key=${nn} className=${'tp-a a' + i}>${I(nn, 14, 2)}</i>`)}</div>`;
  }
  if (c.fn === 'dpad') {
    const s = Math.round(W * 0.3);
    return html`<div className=${root('bare')} style=${{ width: W, height: H, position: 'relative', ...vars }} title=${ctlName(c)}>
      ${key('chevUp', 0, { position: 'absolute', left: (W - s) / 2, top: 0, width: s, height: s })}
      ${key('chevLeft', 2, { position: 'absolute', left: 0, top: (H - s) / 2, width: s, height: s })}
      ${key('OK', 4, { position: 'absolute', left: (W - s) / 2, top: (H - s) / 2, width: s, height: s, borderRadius: 999, '--k-bg': 'var(--k-on-bg)', '--k-fg': 'var(--k-on-fg)' })}
      ${key('chevRight', 3, { position: 'absolute', right: 0, top: (H - s) / 2, width: s, height: s })}
      ${key('chevDown', 1, { position: 'absolute', left: (W - s) / 2, bottom: 0, width: s, height: s })}
    </div>`;
  }
  if (c.fn === 'media') {
    if (p.form === 'play')
      return html`<div className=${root('bare')} style=${{ width: W, height: H, ...vars }}>${key('play', 2, { width: W, height: H, borderRadius: 999 })}</div>`;
    const keys =
      p.form === 'full'
        ? [
            ['prev', 0],
            ['rew', 1],
            ['play', 2],
            ['ff', 3],
            ['next', 4],
          ]
        : [
            ['prev', 0],
            ['play', 2],
            ['next', 4],
          ];
    return html`<div className=${root('bare gap', V && 'v')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${keys.map(([nn, i]) => key(nn, i, { flex: 1, alignSelf: 'stretch' }))}</div>`;
  }
  if (c.fn === 'colors') {
    const cols = ['#E5534B', '#3FA34D', '#E8B623', '#3D7BE0'];
    const sq = p.form === 'square';
    return html`<div className=${root('bare', sq ? 'quad' : 'gap')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${cols.map((col, i) => html`<button key=${i} type="button" className="padb key colk" ...${pfx} onClick=${() => send(cmd(i), { key: cmd(i) })} style=${{ borderRadius: R(undefined), flex: sq ? undefined : 1, alignSelf: 'stretch', '--k-bg': col, '--k-fg': '#FFFFFF' }} aria-label=${stepsOf('colors')[i]}></button>`)}</div>`;
  }
  if (c.fn === 'numpad') {
    return html`<div className=${root('bare numgrid')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${['1', '2', '3', '4', '5', '6', '7', '8', '9', '-/--', '0', '↵'].map((d, i) => html`<button key=${i} type="button" className="padb key" ...${pfx} onClick=${() => send(d)} style=${{ borderRadius: R(undefined), fontSize: 15 * z }}><b>${d}</b></button>`)}</div>`;
  }
  if (c.fn === 'coverPad' && p.form === 'swipe') {
    return html`<div className=${root('key', V && 'v')} style=${shell('pill')} title=${ctlName(c)} onPointerDown=${e => bindGesture(e, { axis: V ? 'v' : 'h', sens: c.g.sens, swipe: true, onStep: k => send(cmd(k > 0 ? 0 : 2)), onTap: () => send(cmd(1)) })}>
      ${hints(V ? 'chevUp' : 'chevLeft', V ? 'chevDown' : 'chevRight')}<span className="ctl-in">${I('stop', 15)}</span>
    </div>`;
  }

  return html`<div className=${root('bare gap', V && 'v')} style=${{ width: W, height: H, gap: 4 * z, ...vars }}>${['chevUp', 'stop', 'chevDown'].map((nn, i) => key(nn, i, { flex: 1, alignSelf: 'stretch' }))}</div>`;
}

function pieceId19(fn) {
  return fn.replace(/[A-Z]/g, x => '-' + x.toLowerCase()) + '-' + Math.random().toString(36).slice(2, 7);
}

function newCtl(fnId, extra = {}, half) {
  const f = FN[fnId],
    forms = formsOf(fnId);
  const planForm = f.k === 'value' ? 'swipe' : f.k === 'rel' ? 'rocker' : f.k === 'options' ? 'cycle' : forms[0][0];
  const base = {
    id: pieceId19(fnId),
    fn: fnId,
    name: '',
    icon: f.icDef || f.ic,
    open: false,
    g: {
      swipe: f.k === 'value' || f.k === 'rel',
      sens: 'm',
      step: f.step || 1,
      hold: f.k === 'value' || f.k === 'rel' ? 'repeat' : 'none',
      holdCmd: '',
      tap: f.k === 'value' ? 'power' : 'open',
    },
    panel: { on: true, form: forms[0][0], o: f.k === 'rel' ? 'v' : 'h', size: 'm', style: '' },
    plan: {
      on: false,
      at: '',
      form: planForm,
      o: f.k === 'rel' || fnId === 'position' ? 'v' : 'h',
      size: 'm',
      fine: false,
      w: 100,
      h: 40,
      dx: 0,
      dy: 62,
      show: f.k === 'toggle' || f.k === 'action' ? 'icon' : 'iconValue',
      vis: 'always',
      corners: '',
      relief: 'raised',
      bg: '',
      fg: '',
      op: 100,
      grow: true,
      locked: false,
      style: '',
    },
    look: { show: '', anim: 'style' },
    disp: { middle: 'value', state: 'sent' },
    sendBy: f.k === 'value' || f.k === 'rel' ? 'updown' : undefined,
    cmds: (f.cmd || []).slice(),
    info: f.k === 'info' ? { src: '', period: '24h', text: '' } : undefined,
    seq: f.sub === 'seq' ? [{ cmd: 'Power' }, { wait: 800 }, { cmd: 'HDMI 1' }] : undefined,
    brand: f.sub === 'brand' ? 'films' : undefined,
    grid: null,
  };
  const c = {
    ...base,
    ...extra,
    g: { ...base.g, ...(extra.g || {}) },
    panel: { ...base.panel, ...(extra.panel || {}) },
    plan: { ...base.plan, ...(extra.plan || {}) },
    look: { ...base.look, ...(extra.look || {}) },
    disp: { ...base.disp, ...(extra.disp || {}) },
    info: extra.info ? { ...base.info, ...extra.info } : base.info,
  };
  if (typeof SEED !== 'undefined' && SEED[fnId] && !extra.presets && !extra.progs) Object.assign(c, SEED[fnId]());
  if (f.k === 'pad' && typeof GF_ALIAS !== 'undefined' && GF_ALIAS[c.panel.form])
    c.panel = { ...c.panel, form: GF_ALIAS[c.panel.form] };
  if (c.plan.at) Object.assign(c.plan, placeAt(c, c.plan.at, half));
  if (!c.grid) {
    const [w, h] = gridSize(c.panel.form, c.panel.o, countOf(c));
    c.grid = { x: 0, y: -1, w, h };
  }
  return c;
}

function placeAt(c, p, half = [29, 29]) {
  if (!UNIT8[p]) return {};
  const [W, H] = boxOf(c, 'plan');
  const [ux, uy] = UNIT8[p];
  return { dx: Math.round(ux * (half[0] + W / 2 + 8)), dy: Math.round(uy * (half[1] + H / 2 + 8)) };
}

function packGrid(ctls, cols = 4) {
  const used = new Set();
  const mark = (g, on) => {
    for (let x = g.x; x < g.x + g.w; x++) for (let y = g.y; y < g.y + g.h; y++) on ? used.add(x + ',' + y) : 0;
  };
  const free = g => {
    for (let x = g.x; x < g.x + g.w; x++)
      for (let y = g.y; y < g.y + g.h; y++) if (x >= cols || used.has(x + ',' + y)) return false;
    return true;
  };
  const out = ctls.map(c => ({ ...c, grid: c.grid ? { ...c.grid, w: Math.min(cols, c.grid.w) } : null }));
  out.forEach(c => {
    if (c.grid && c.grid.y >= 0 && c.panel.on) mark(c.grid, true);
  });
  out.forEach(c => {
    if (!c.panel.on || (c.grid && c.grid.y >= 0)) return;
    const g = c.grid || { w: 1, h: 1 };
    for (let y = 0; y < 60; y++) {
      let done = false;
      for (let x = 0; x + g.w <= cols; x++) {
        const t = { x, y, w: g.w, h: g.h };
        if (free(t)) {
          c.grid = t;
          mark(t, true);
          done = true;
          break;
        }
      }
      if (done) break;
    }
  });
  return out;
}

function classicize(fn, extra) {
  const f = FN[fn];
  const form =
    f.k === 'toggle' || f.k === 'action'
      ? fn === 'power' || fn === 'clean'
        ? 'round'
        : 'square'
      : f.k === 'value'
        ? 'stepper'
        : f.k === 'rel'
          ? 'split'
          : f.k === 'options'
            ? 'buttons'
            : undefined;
  const ex = { ...extra, panel: { ...(extra.panel || {}), ...(form ? { form, o: 'h' } : {}) } };
  delete ex.grid;
  return ex;
}

function buildDesign(kind, id, half, entities) {
  const ents = entities || (homeModel().symbol(symbolFor(kind)) || {}).entities || [];
  return withOwnLight(kind, templateOf(kind, id, half), ents);
}

const withOwnLight = (kind, ctls, entities) => {
  const light = kind !== 'light' && entities.find(e => e.startsWith('light.'));
  if (!light) return ctls;
  return ctls.map(c =>
    !c.src && String((FN[c.fn] || {}).ha || '').startsWith('light.') ? { ...c, src: 'ha:' + light } : c,
  );
};

function templateOf(kind, id, half) {
  const cols0 = (((typeof DESIGN_CANVAS !== 'undefined' && DESIGN_CANVAS[kind]) || {})[id] || {}).cols || 4;
  if (id === 'classic' && TEMPLATE_D[kind].classic)
    return packGrid(
      TEMPLATE_D[kind].classic.map(([fn, extra]) => newCtl(fn, extra, half)),
      cols0,
    );
  if (id === 'classic') {
    const list = TEMPLATE_D[kind].modern.filter(([fn]) => FN[fn].k !== 'info');
    let ctls = list.map(([fn, extra]) => newCtl(fn, classicize(fn, extra), half));
    if (kind === 'tv') ctls.push(newCtl('numpad', {}, half));
    ctls = ctls.map(c => {
      const [w, h] = gridSize(c.panel.form, c.panel.o, countOf(c));
      return { ...c, grid: { x: 0, y: -1, w: Math.min(4, w), h } };
    });
    return packGrid(ctls);
  }
  return packGrid(TEMPLATE_D[kind][id === 'full' ? 'full' : 'modern'].map(([fn, extra]) => newCtl(fn, extra, half)));
}

function confirmOf(s, c, t) {
  if (String(c.src || '').startsWith('ha:') || (s.via === 'ha' && !FN[c.fn].custom)) return 'state';
  const own = c.confirm || 'auto';
  if (own !== 'auto') return own;
  const cf = CONFIRM[s.remote];
  if (!cf) return 'none';
  const base = String(t || '')
    .split(' ×')[0]
    .split(' → ')[0];
  if (cf.only && !cf.only.includes(base)) return 'none';
  return cf.method;
}

function keysOf(c) {
  if (c.keys) return c.keys;
  if (c.fn === 'media' && c.mkeys) return c.mkeys.map(([ic, cmd]) => ({ ic, cmd }));
  if (c.fn === 'cMore') return (c.more || []).map(([ic, cmd]) => ({ ic, cmd }));
  if (c.fn === 'numpad') {
    const cn = c.corners || ['-/--', '↵'];
    const k = x => ({ ic: x === 'Settings' ? 'gear' : x, cmd: x });
    return [...'123456789'].map(d => ({ ic: d, cmd: d })).concat([k(cn[0]), { ic: '0', cmd: '0' }, k(cn[1])]);
  }
  const d = KEYS_DEF[c.fn] || KEYS_DEF.cGroup;
  return d.map(([ic, cmd], i) => ({ ic, cmd: (c.cmds && c.cmds[i]) || cmd }));
}

function optList(c) {
  const f = FN[c.fn],
    base = optsOf(f),
    own = c.opts;
  const n = own ? own.length : base.length;
  return Array.from({ length: n }, (_, i) => {
    const b = base[i],
      o = own && own[i];
    const v = (o && o.v) || (b ? b[0] : String(i));
    return {
      v,
      ic: o ? o.icon || '' : b ? b[1] : '',
      lb: o ? [o.label, o.label] : b ? b[2] : [String(i + 1), String(i + 1)],
      color: (o && o.color) || (f.colors || {})[v] || '',
      an: o && o.an != null ? o.an : ANIM_DEF_OPT[v] || '',
    };
  });
}

function baseOf(c) {
  if (c.panel && c.panel.form === 'window') return 'window';
  if (SPEC_FN[c.fn]) return SPEC_FN[c.fn];
  const f = FN[c.fn];
  if (f.k === 'info') return { reading: 'read', graph: 'graph', title: 'title', sep: 'sep' }[f.sub] || 'read';
  return { action: 'btn', toggle: 'sw', pad: 'grp', value: 'lvl', rel: 'rel', options: 'opt' }[f.k];
}

baseOf = function (c) {
  if (c.panel && c.panel.form === 'window') return 'window';
  if (SPEC_FN[c.fn]) return SPEC_FN[c.fn];
  if (GROUP_BASE[c.fn]) return GROUP_BASE[c.fn];
  const f = FN[c.fn];
  if (f.sub === 'seq') return 'seq';
  if (f.sub === 'brand') return 'app';
  if (f.k === 'info') return { reading: 'read', graph: 'graph', title: 'title', sep: 'sep' }[f.sub] || 'read';
  return { action: 'btn', toggle: 'sw', value: 'lvl', rel: 'lvl', options: 'opt' }[f.k];
};

function symbolFor(kind) {
  const cur = STORE.sel ? homeModel().symbol(STORE.sel) : null;
  return cur && cur.type === kind ? cur.id : symbolOfType(kind);
}

function readOf(kind, id) {
  const sid = id || symbolFor(kind);
  const K = KINDS[kind] || KINDS.ac;
  const empty = Object.fromEntries(Object.entries(K.read).map(([r, R]) => [r, { ...R, src: ['', ''], v: null }]));
  if (!sid) return empty;
  const table = Object.fromEntries(
    Object.entries(homeModel().readTable(sid)).map(([r, R]) => {
      const where = R.entity ? homeModel().nameOf(R.entity) : '';
      const src = R.attribute
        ? [`${where} › ${R.n[0].toLowerCase()}`, `${where} › ${R.n[1].toLowerCase()}`]
        : [where, where];
      const code = R.entity ? R.entity + (R.attribute ? ' · ' + R.attribute : '') : '';
      const v = R.kind === 'num' && typeof R.v !== 'number' ? null : R.v;
      const { entity, attribute } = R;
      return [r, { n: R.n, src, code, v, u: R.u, kind: R.kind, min: R.min, max: R.max, opts: R.opts, icon: R.icon, entity, attribute }];
    }),
  );
  const st = homeModel().ficha(sid);
  const items = st ? [...(st.data || []), ...(st.alerts || [])] : [];
  const ents = {};
  for (const it of items) {
    const src = String(it.src || '');
    if (src.includes('.') && !(src in table)) ents[src] = [...(ents[src] || []), ...Object.keys(it.states || {})];
  }
  return {
    ...table,
    ...Object.fromEntries(Object.entries(empty).filter(([r]) => !(r in table))),
    ...Object.fromEntries(Object.entries(ents).map(([src, opts]) => [src, entityRead(src, opts)])),
  };
}

function entityRead(src, more = []) {
  const i = src.indexOf('#');
  const ent = i < 0 ? src : src.slice(0, i);
  const attr = i < 0 ? '' : src.slice(i + 1);
  const s = homeModel().ha().states[ent];
  const raw = s ? (attr ? s.attributes[attr] : s.state) : null;
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== '' && Number.isFinite(Number(raw))
        ? Number(raw)
        : null;
  const where = s ? homeModel().nameOf(ent) : ent;
  const name = attr ? `${where} › ${attr}` : where;
  const list = s && !attr ? s.attributes.hvac_modes || s.attributes.options || [] : [];
  const opts = [
    ...new Set([...(Array.isArray(list) ? list : []), ...more, ...(num === null && raw !== null ? [String(raw)] : [])]),
  ];
  const u = s && !attr && typeof s.attributes.unit_of_measurement === 'string' ? s.attributes.unit_of_measurement : '';
  const text = num === null && raw !== null && !u;
  return {
    n: [name, name],
    src: [name, name],
    v: text ? raw : num,
    u,
    kind: text ? 'enum' : 'num',
    min: 0,
    max: 100,
    opts,
    icon: 'gauge',
    entity: s ? ent : '',
    attribute: attr,
  };
}

const stateName = v => STATE_NAME[v] || [String(v ?? '—'), String(v ?? '—')];

const devName = id => (id && homeModel().nameOf(id)) || id;

function devOthers(kind, current) {
  const doms = DEVICE_DOMAINS[kind] || [];
  const dom = e => doms.indexOf(e.split('.')[0]);
  const ids = Object.keys(homeModel().ha().states || {})
    .filter(e => dom(e) >= 0)
    .sort((a, b) => dom(a) - dom(b));
  const list = current && ids.includes(current) ? [current, ...ids.filter(e => e !== current)] : ids;
  return list.map(e => [e, devName(e)]);
}

function makeInit(kind, id) {
  const sid = id || symbolFor(kind);
  return (sid && homeModel().ficha(sid)) || productInit(kind);
}

function productInit(kind) {
  const K = KINDS[kind];
  const item = d => {
    const r = K.read[d.src];
    return {
      visible: true,
      open: false,
      pos: 'ne',
      icon: '',
      label: '',
      decimals: '0',
      unit: true,
      size: 'm',
      colorMode: r.kind === 'enum' ? 'state' : 'fixed',
      color: SHOW_DEFAULT[d.show],
      empty: '#E3E7E1',
      min: r.min ?? 0,
      max: r.max ?? 100,
      width: 'm',
      ranges: [],
      states: Object.fromEntries((r.opts || []).map((o, i) => [o, STATE_COLORS[i % STATE_COLORS.length]])),
      from: 'b',
      invert: false,
      ...d,
    };
  };
  const ringD = K.data.find(d => d.show === 'ring');
  const half = 23 + (ringD ? { s: 3, m: 5, l: 8 }[ringD.width || 'm'] + 2 : 0);
  const controls = fromTemplate(kind, [half, half]);
  const opts = [
    { label: T('Control completo', 'Full control'), do: '', path: '', url: '' },
    { label: T('Ficha de HA', 'HA info'), do: '@more-info', path: '', url: '' },
  ];
  return {
    kind,
    use: false,
    symSel: false,
    toast: '',
    help: {},
    flash: '',
    open: { perif: true },
    name: '',
    room: '',
    infra: false,
    scale: 100,
    roomScale: 160,
    opacity: 100,
    shape: '',
    color: '',
    palette: 'home',
    mine: ['#2F6F8F'],
    colOpen: false,
    mods: ['device', 'indicators', 'rules', 'gestures', 'anim', 'controls'],
    undo: null,
    device: '',
    standalone: false,
    picking: false,
    readings: Object.fromEntries(Object.keys(K.read).map(k => [k, true])),
    data: K.data.map(item),
    addingData: false,
    test: {},
    alertLook: { halo: true, anim: 'halo', border: false, mark: 'number', pos: 'nw' },
    sevColors: { info: '#4F8FBF', warn: '#D98B1F', crit: '#D0453A' },
    simulate: false,
    alerts: [],
    tap: '',
    hold: '',
    gPick: '',
    tapX: {
      path: '/config/devices/dashboard',
      url: 'https://www.home-assistant.io',
      mobile: '',
      fallback: 'more-info',
      fbPath: '',
      options: opts,
    },
    holdX: {
      path: '/config/devices/dashboard',
      url: 'https://www.home-assistant.io',
      mobile: '',
      fallback: 'more-info',
      fbPath: '',
      options: opts,
    },
    via: '',
    remote: '',
    links: null,
    tmpl: kind,
    ctlUndo: null,
    adding: false,
    ask: null,
    symStyle: '',
    devOn: true,
    useView: '',
    anim: { speed: 'n', change: 'pulse', ...ANIM_DEF[kind] },
    canvas: { cols: 4, rows: 0, gap: 8, radius: 26, style: '', body: '', accent: KIND_COLOR[kind] || '' },
    dsel: '',
    dtab: '',
    dmode: 'edit',
    dundo: [],
    dredo: [],
    cpview: '',
    cpRemote: '',
    controls,
    ctlVal: valsFor(controls),
    mobility: 'fixed',
    fixedOk: false,
    posX: 0.31,
    posY: 0.22,
    stateEntity: '',
    stateAttr: '',
    feedback: 'optimistic',
  };
}

function Mod({ id, icon, title, sum, open, onToggle, helpOpen, onHelp, helpText, onRemove, children, flash }) {
  return html`<section id=${'mod-' + id} className=${cx('mod', open && 'open', flash === 'mod-' + id && 'flash')}>
    <div className="mh">
      <button type="button" className="mhb" onClick=${onToggle} aria-expanded=${!!open}>
        <span className="mt"><${Ic} n=${icon} s=${17} w=${2} /></span>
        <span className="mx"><b>${title}</b><span>${sum}</span></span>
        <${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${18} w=${2} c="#6B7A72" />
      </button>
      ${open && onHelp && html`<${HelpBtn} open=${helpOpen} onClick=${onHelp} />`}
    </div>
    ${
      open &&
      html`<div className="mb">
      ${helpOpen && html`<${HelpBox} text=${helpText} onClose=${onHelp} />`}
      ${children}
      ${onRemove && html`<div className="mf"><button type="button" className="ib danger" onClick=${onRemove} title=${T('Quitar módulo', 'Remove module')} aria-label=${T('Quitar módulo', 'Remove module')}><${Ic} n="trash" s=${17} /></button></div>`}
    </div>`
    }
  </section>`;
}

function ControlBody({
  s,
  set,
  mode = 'use',
  onSend,
  sel,
  onSel,
  cell = CELL,
  onPick,
  isNew,
  dim,
  cur,
  miss,
  helpBtn,
}) {
  const cv = canvasOf(s),
    st = ctlStyle(s);
  if (cv.cell) cell = cv.cell;
  const edit = mode === 'edit';

  const [fb, setFb] = useState({});
  const sent = (c, t, how) => {
    if (onSend) onSend(c, t, how);
    if (edit || s.live || !t || String(t)[0] === '@') return;
    const m = confirmOf(s, c, t),
      id = c.id,
      stamp = Date.now();
    const times = Number((String(t).match(/×(\d+)/) || [])[1] || 1);
    const cf = CONFIRM[s.remote] || {};
    const put = v =>
      setFb(o =>
        v
          ? { ...o, [id]: { ...v, stamp } }
          : (() => {
              const n = { ...o };
              if (n[id] && n[id].stamp === stamp) delete n[id];
              return n;
            })(),
      );
    if (m === 'none') {
      put({ st: 'sent', m });
      setTimeout(() => put(null), 900);
      return;
    }
    put({ st: 'wait', m, n: (m === 'sound' || m === 'both') && cf.count && times > 1 ? '0/' + times : '' });
    if ((m === 'sound' || m === 'both') && cf.count && times > 1)
      for (let i = 1; i < times; i++)
        setTimeout(
          () => setFb(o => (o[id] && o[id].stamp === stamp ? { ...o, [id]: { ...o[id], n: i + '/' + times } } : o)),
          260 * i,
        );
    setTimeout(
      () =>
        put({ st: 'ok', m, n: (m === 'sound' || m === 'both') && cf.count && times > 1 ? times + '/' + times : '' }),
      m === 'state' ? 350 : m === 'sound' ? 260 * times + 500 : 1500,
    );
    setTimeout(() => put(null), (m === 'state' ? 350 : m === 'sound' ? 260 * times + 500 : 1500) + 1500);
  };
  const fbTip = x =>
    x.st === 'sent'
      ? T('Enviado · sin confirmar', 'Sent · not confirmed')
      : x.st === 'wait'
        ? x.m === 'power'
          ? T('Mirando el consumo…', 'Watching the power use…')
          : x.m === 'state'
            ? T('Esperando a Home Assistant…', 'Waiting for Home Assistant…')
            : T('Escuchando si respondió…', 'Listening for an answer…')
        : x.m === 'power'
          ? T('Respondió: el consumo cambió', 'It answered: the power use changed')
          : x.m === 'state'
            ? T('Home Assistant lo confirma', 'Home Assistant confirms it')
            : T('Respondió: se escuchó el pitido', 'It answered: the beep was heard');
  const [helpOn, setHelpOn] = useState(false);
  useEffect(() => setHelpOn(false), [s.kind]);
  const order = placed(s)
    .slice()
    .sort((a, b) => a.grid.y - b.grid.y || a.grid.x - b.grid.x);
  const ctxV = { ...s, setVals: p => set(o => ({ ctlVal: { ...o.ctlVal, ...p } })) };
  const fbIc = x =>
    x.st === 'sent' ? 'send' : x.st === 'ok' ? 'check' : x.m === 'power' ? 'flash' : x.m === 'state' ? 'home' : 'ear';
  const rows = rowsOf(s, edit ? 1 : 0),
    pad = 14;
  const W = pad * 2 + cv.cols * cell + (cv.cols - 1) * cv.gap,
    H = pad * 2 + rows * cell + (rows - 1) * cv.gap;
  const at = (x, w) => x * (cell + cv.gap);
  const setVal = id => u =>
    set(o => ({ ctlVal: { ...o.ctlVal, [id]: typeof u === 'function' ? u(o.ctlVal[id]) : u } }));
  const occ = {};
  placed(s).forEach(c => {
    for (let x = c.grid.x; x < c.grid.x + c.grid.w; x++)
      for (let y = c.grid.y; y < c.grid.y + c.grid.h; y++) (occ[x + ',' + y] = occ[x + ',' + y] || []).push(c.id);
  });
  const clash = id => Object.values(occ).some(a => a.length > 1 && a.includes(id));
  const drag = (e, c, kind) => {
    if (!edit) return;
    e.preventDefault();
    e.stopPropagation();
    const sx = e.clientX,
      sy = e.clientY,
      g0 = { ...c.grid };
    let moved = false,
      pushed = false;
    const move = ev => {
      const dx = Math.round((ev.clientX - sx) / (cell + cv.gap)),
        dy = Math.round((ev.clientY - sy) / (cell + cv.gap));
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      if (!moved) markDirty19();
      moved = true;
      set(o => {
        const g =
          kind === 'size'
            ? { ...g0, w: Math.max(1, Math.min(cv.cols - g0.x, g0.w + dx)), h: Math.max(1, Math.min(12, g0.h + dy)) }
            : { ...g0, x: Math.max(0, Math.min(cv.cols - g0.w, g0.x + dx)), y: Math.max(0, g0.y + dy) };
        const undo = pushed ? {} : { dundo: [...(o.dundo || []).slice(-29), o.controls], dredo: [] };
        pushed = true;
        return { ...undo, controls: o.controls.map(x => (x.id === c.id ? { ...x, grid: g } : x)) };
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!moved && onSel) onSel(c.id);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const body = html`<div className=${cx('cbody', 'st-' + st, edit && 'editing')} style=${{ width: W, height: H, borderRadius: cv.radius, ...(cv.body ? { '--b-bg': cv.body } : {}) }} onPointerDown=${
    edit
      ? e => {
          if (e.target === e.currentTarget && onSel) onSel('');
        }
      : undefined
  }>
    ${
      edit &&
      Array.from({ length: rows * cv.cols }, (_, i) => i)
        .filter(i => !occ[(i % cv.cols) + ',' + Math.floor(i / cv.cols)])
        .map(
          i =>
            html`<i key=${'g' + i} className="gcell" style=${{ left: pad + at(i % cv.cols), top: pad + at(Math.floor(i / cv.cols)), width: cell, height: cell }}></i>`,
        )
    }
    ${placed(s).map(c => {
      const w = c.grid.w * cell + (c.grid.w - 1) * cv.gap,
        h = c.grid.h * cell + (c.grid.h - 1) * cv.gap;
      return html`<div key=${c.id} className=${cx('cel', edit && 'edit', sel === c.id && 'chosen', edit && isNew === c.id && 'isnew', edit && clash(c.id) && 'clash', dim && dim(c) && 'dim', cur && cur(c) && 'cur')} style=${{ left: pad + at(c.grid.x), top: pad + at(c.grid.y), width: w, height: h }} onPointerDown=${edit ? e => drag(e, c, 'move') : undefined} title=${edit ? ctlName(c) : undefined}>
        <div className=${cx('cel-in', edit && 'inert')}><${Ctl} c=${c} v=${s.ctlVal[c.id]} onV=${s.sends ? undefined : setVal(c.id)} place="panel" fit=${[w, h]} st=${pickStyle(c.panel.style, cv.style, s.symStyle)} acc=${cv.accent} inactive=${missOf(s, c).length > 0} ctx=${ctxV} onSend=${(t, how) => sent(c, t, how)} /></div>
        ${helpOn && !edit && html`<i className="hnum">${order.findIndex(x => x.id === c.id) + 1}</i>`}
        ${fb[c.id] && html`<i className=${cx('fb', 'fb-' + fb[c.id].st)} title=${fbTip(fb[c.id])}><${Ic} n=${fbIc(fb[c.id])} s=${12} w=${2.6} />${fb[c.id].n ? html`<b>${fb[c.id].n}</b>` : null}</i>`}
        ${s.order && s.order.from === c.id && html`<${OrderMark} o=${s.order} />`}
        ${edit && missOf(s, c).length > 0 && html`<i className="missb" title=${T('Sin botón aprendido: ', 'No learned button: ') + missOf(s, c).map(cmdLabel).join(', ')}>!</i>`}
        ${edit && sel === c.id && html`<i className="rsz" onPointerDown=${e => drag(e, c, 'size')} title=${T('Arrastrá para agrandar o achicar', 'Drag to resize')}><${Ic} n="resizeC" s=${12} w=${2.4} /></i>`}
        ${edit && sel === c.id && onPick && html`<span className="ctb" onPointerDown=${e => e.stopPropagation()}><button type="button" onClick=${() => onPick('dup', c)} title=${T('Duplicar', 'Duplicate')}><${Ic} n="copy" s=${14} /></button><button type="button" className=${c.plan.on ? 'on' : ''} onClick=${() => onPick('plan', c)} title=${c.plan.on ? T('Está en el plano', 'On the plan') : T('Ponerlo en el plano', 'Put it on the plan')}><${Ic} n="planIc" s=${14} /></button><button type="button" className="del" onClick=${() => onPick('del', c)} title=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${14} /></button></span>`}
      </div>`;
    })}
  </div>`;
  if (!helpBtn) return body;
  return html`<div className="cbwrap">${body}<button type="button" className=${cx('cbhelp', helpOn && 'on')} onClick=${() => setHelpOn(!helpOn)} title=${T('Qué hace cada botón', 'What each button does')} aria-expanded=${helpOn}><${Ic} n=${helpOn ? 'close' : 'help'} s=${15} w=${2.2} /></button>${helpOn && html`<div className="cblegend" style=${{ width: W }}>${order.map((c, i) => html`<div key=${c.id} className="cbl-row"><i className="hnum">${i + 1}</i><span className="col" style=${{ minWidth: 0 }}><b>${ctlName(c)}</b><span>${helpOf(c)}</span></span></div>`)}</div>`}</div>`;
}

function useNow() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(x => x + 1);
    NOWS.subs.add(f);
    return () => NOWS.subs.delete(f);
  }, []);
  return NOWS;
}

function NSpark({ data, color = '#4F7A5A' }) {
  const known = (data || []).filter(y => y != null);
  const lo = Math.min(...known),
    sp = Math.max(...known) - lo || 1;
  const at = i => [((i / (data.length - 1)) * 100).toFixed(2), (28 - ((data[i] - lo) / sp) * 24).toFixed(2)];
  const line = run => run.map((i, k) => (k ? 'L' : 'M') + at(i).join(' ')).join(' ') + (run.length > 1 ? '' : 'h0.01');
  const runs = data ? knownRuns(data) : [];
  return html`<svg className="nspark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">${runs.map(run => html`<path key=${run[0]} d=${line(run) + ` L${at(run[run.length - 1])[0]} 30 L${at(run[0])[0]} 30 Z`} fill=${color} opacity=".14"></path>`)}${runs.length > 0 && html`<path d=${runs.map(line).join(' ')} fill="none" stroke=${color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"></path>`}</svg>`;
}

function NowSpark({ id, period }) {
  const [box, r] = useSpark19(id && homeModel().recorded(id, 'power'), period);
  return html`<span ref=${box} style=${{ display: 'block' }}><${NSpark} data=${r.known ? r.values : null} /></span>`;
}

function NowBody({ b, room, onOpen, toast }) {
  const inRoom = id => !room || uRoom()[id] === room;
  const go = id => onOpen && onOpen(id);
  const say = t => toast && toast(t);
  const row = (id, v, tip) =>
    html`<button key=${id} type="button" className="nrow" title=${tip} onClick=${() => go(id)}><${Ic} n=${udev(id).icon} s=${16} c="#5F6E66" /><span className="ell">${T(...udev(id).name)}</span><span className="v">${v}</span></button>`;
  const empty = t => html`<span className="nempty">${t}</span>`;
  if (b.type === 'alerts') {
    const list = alertList(room);
    if (!list) return empty('—');
    const at = a => [a.what, uWhen(a.since)].filter(Boolean).join(' · ');
    const line = a =>
      html`<i className="nsev" style=${{ background: SEVC[a.sev] }} title=${T(...SEVN[a.sev])}></i><span className="ell">${a.name}</span><span className="v sub" title=${at(a)}>${a.what}${a.silenced && html` <span title=${T('Silenciada hasta', 'Muted until') + ' ' + uWhen(a.silenced)}><${Ic} n="volumeOff" s=${13} /></span>`}</span>`;
    return list.length
      ? list.map(a =>
          a.id
            ? html`<button key=${a.key} type="button" className="nrow al" onClick=${() => go(a.id)}>${line(a)}</button>`
            : html`<div key=${a.key} className="nrow al">${line(a)}</div>`,
        )
      : empty(T('Nada para revisar', 'Nothing to check'));
  }
  const syms = homeModel()
    .symbols()
    .filter(s => inRoom(s.id));
  if (b.type === 'climate') {
    const has = type => syms.filter(s => s.type === type && liveOf(s.id).temp != null);
    const own = has('climate');
    const tiles = [...own, ...has('ac').filter(s => s.space && !own.some(o => o.space === s.space))].filter(
      s => !b.rooms || b.rooms.includes(s.space),
    );
    return tiles.length
      ? html`<div className="nclim">${tiles.map(s => html`<button key=${s.id} type="button" onClick=${() => go(s.id)}><small>${homeModel().placeOf(s.id) || s.name}</small><b>${uNum(liveOf(s.id).temp)}°</b><small><${Ic} n="water" s=${12} /> ${uWith(liveOf(s.id).humidity, ' %', 0)}</small></button>`)}</div>`
      : empty(syms.some(s => s.type === 'climate') ? '—' : T('Sin sensores en este espacio', 'No sensors in this space'));
  }
  if (b.type === 'energy') {
    const known = syms
      .filter(s => s.type !== 'energy')
      .map(s => [s.id, liveOf(s.id).power])
      .filter(([, w]) => w != null);
    const use = known.filter(([, w]) => w > 0).sort((a, c) => c[1] - a[1]);
    if (room && known.length && !use.length)
      return empty(T('Nada consume en este espacio', 'Nothing uses power in this space'));
    const meter = symbolOfType('energy');
    const total = !room ? (meter ? liveOf(meter).power : null) : known.length ? use.reduce((a, [, w]) => a + w, 0) : null;
    const top = b.top === 'all' ? use : use.slice(0, b.top || 3);
    const big = uWatts(total).split(' ');
    return html`<button type="button" className="nbig" onClick=${() => go(meter)}><b>${big[0]}</b><span className="sub">${big[1] ? `${big[1]} ${T('ahora', 'now')}` : ''}</span></button>
      <${NowSpark} id=${room ? '' : meter} period=${b.period || '24h'} />
      ${top.map(([id, w]) => row(id, uWatts(w)))}`;
  }
  if (b.type === 'active') {
    const all = syms.filter(s => NOW_ON.includes(s.type)).map(s => [s, liveOf(s.id)]);
    const on = all.filter(([, L]) => L.on || (L.assumed && L.assumed.on));
    return on.length
      ? on.map(([s, L]) => row(s.id, s.type === 'robot' ? uState(L.state) : liveText(s.id), assumedTip(L)))
      : empty(all.some(([, L]) => L.on == null) ? '—' : T('Todo apagado', 'Everything is off'));
  }
  if (b.type === 'shortcut') {
    const sc = NOW_SCENES.filter(([id]) => (b.scenes || []).includes(id));
    return sc.length
      ? html`<div className="nsc">${sc.map(([id, n, ic]) => html`<button key=${id} type="button" onClick=${() => say(T('Ejecuta', 'Runs') + ' «' + T(...n) + '»')}><span><${Ic} n=${ic} s=${20} /></span>${T(...n)}</button>`)}</div>`
      : empty(T('Elegí qué accesos mostrar', 'Choose which shortcuts to show'));
  }
  if (b.type === 'reading') {
    const r = NOW_READS.find(x => x[0] === b.src) || NOW_READS[0] || ['', ['', ''], '', '', ''];
    return html`<button type="button" className="nbig" onClick=${() => go(r[2])}><b>${dec(r[3]) || '—'}</b><span className="sub">${r[4]} · ${T(...r[1])}</span></button><${NSpark} data=${null} />`;
  }
  if (b.type === 'readings') {
    const rs = NOW_READS.filter(x => (b.srcs || []).includes(x[0]));
    return rs.length
      ? rs.map(
          r =>
            html`<button key=${r[0]} type="button" className="nrow" onClick=${() => go(r[2])}><${Ic} n=${udev(r[2]).icon} s=${16} c="#5F6E66" /><span className="ell">${T(...r[1])}</span><span className="v">${dec(r[3])} ${r[4]}</span></button>`,
        )
      : empty(T('Elegí qué lecturas mostrar', 'Choose which readings to show'));
  }
  if (b.type === 'control') {
    const d = udev(b.dev || symbolOfType('ac'));
    if (!d) return null;
    return html`<div className="nctl">${row(d.id, html`${orderOf(d.id) && html`<${OrderMark} o=${orderOf(d.id)} />`}${d.kind === 'robot' ? uState(liveOf(d.id).state) : liveText(d.id)}`)}<button type="button" className="ib" title=${T('Prender / apagar', 'Turn on / off')} aria-label=${T('Prender / apagar', 'Turn on / off')} onClick=${() => uSend(d.id, { fn: 'power', to: flipOf(liveOf(d.id)) }, say, flipSays(d.id))}><${Ic} n="power" s=${17} /></button></div>`;
  }
  return null;
}

function EmitterPick({ value, onChange, sig, mode, label, icon }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = emit19().filter(e => (mode === 'rx' ? e.rx : e.tx).includes(sig));
  const cur = list.find(e => e.id === value) || list[0];
  const rows = list.filter(
    e => !q || (T(...e.name) + ' ' + e.model + ' ' + T(...e.room)).toLowerCase().includes(q.toLowerCase()),
  );
  if (!cur)
    return html`<div className="ep19"><span className="ep-lab"><${Ic} n=${icon} s=${15} />${label}</span><span className="sub">${T('Ningún equipo puede hacerlo.', 'No device can do it.')}</span></div>`;
  return html`<div className="ep19">
    <span className="ep-lab"><${Ic} n=${icon} s=${15} />${label}</span>
    <button type="button" className=${cx('ep-cur', open && 'on')} onClick=${() => setOpen(!open)} aria-expanded=${open}>
      <span className="ep-ic"><${Ic} n="router" s=${18} /><i className=${cx('led', cur.on ? 'ok' : 'off')}></i></span>
      <span className="col ep-tx"><b className="ell">${T(...cur.name)}</b><span className="sub ell">${withPlace(cur.model, cur.room)}</span></span>
      <${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${16} w=${2} />
    </button>
    ${
      open &&
      html`<div className="ep-list">
      ${list.length > 3 && html`<label className="ep-q"><${Ic} n="search" s=${15} /><input value=${q} onInput=${e => setQ(e.target.value)} placeholder=${T('Buscar equipo o espacio', 'Search device or space')} aria-label=${T('Buscar', 'Search')} /></label>`}
      ${rows.map(
        e => html`<button key=${e.id} type="button" className=${cx('ep-row', e.id === cur.id && 'on', !e.on && 'off')} onClick=${() => {
          onChange(e.id);
          setOpen(false);
          setQ('');
        }}>
        <span className="ep-ic"><${Ic} n="router" s=${17} /><i className=${cx('led', e.on ? 'ok' : 'off')}></i></span>
        <span className="col ep-tx"><b className="ell">${T(...e.name)}</b><span className="sub ell">${withPlace(e.model, e.room)}</span></span>
        <span className=${cx('ep-st', !e.on && 'off')}>${e.on ? T('En línea', 'Online') : T('Sin conexión', 'Offline')}</span>
      </button>`,
      )}
      ${!rows.length && html`<span className="sub" style=${{ padding: '8px 10px' }}>${T('No hay equipos que coincidan.', 'No matching devices.')}</span>`}
    </div>`
    }
  </div>`;
}

function useSend19() {
  const [last, setLast] = useState(null);
  useEffect(() => {
    if (!last || last.phase !== 'sending') return;
    const t = setTimeout(() => setLast(o => o && { ...o, phase: o.fail ? 'fail' : 'sent' }), 650);
    return () => clearTimeout(t);
  }, [last && last.t]);
  const send = (name, em, opts = {}) =>
    setLast({ name, em: em || 'a', t: Date.now(), phase: 'sending', verdict: '', ...opts });
  return [last, send, setLast];
}

function SendBar19({ last, setLast }) {
  if (!last) return null;
  const e = last.ha ? null : em19(last.em);
  const now = new Date(last.t);
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  return html`<div className=${cx('sendbar', last.phase)} role="status" aria-live="polite">
    <span className="sb-led"></span>
    <span className="col" style=${{ minWidth: 0, flex: 1 }}>
      <b className="ell">${last.phase === 'sending' ? T('Enviando', 'Sending') : last.phase === 'fail' ? T('No salió', 'Did not go out') : T('Enviado', 'Sent')} · «${last.name}»</b>
      <span className="sub ell">${last.ha ? T('Comando de Home Assistant', 'Home Assistant command') + ' · ' + last.ha : T('con', 'with') + ' ' + T(...e.name)} · ${hm}</span>
    </span>
    ${
      last.phase === 'sent' &&
      html`<span className="sb-ask" title=${T('Opcional: queda en el historial del botón', 'Optional: it goes into the button history')}>
      <span className="sub">${T('¿Respondió?', 'Answered?')}</span>
      ${[
        ['yes', 'check', T('Sí', 'Yes')],
        ['no', 'close', T('No', 'No')],
      ].map(
        ([v, ic, n]) =>
          html`<button key=${v} type="button" className=${cx('sb-v', last.verdict === v && 'on', v)} onClick=${() => setLast({ ...last, verdict: last.verdict === v ? '' : v })} title=${n} aria-label=${n} aria-pressed=${last.verdict === v}><${Ic} n=${ic} s=${13} w=${2.6} /></button>`,
      )}
    </span>`
    }
    <button type="button" className="ib sm" onClick=${() => setLast(null)} title=${T('Cerrar', 'Close')} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${14} w=${2} /></button>
  </div>`;
}

function guessHa(kind, cm) {
  const n = String(cmdLabel(cm) + ' ' + cm).toLowerCase();
  const pick = list => list.find(a => (HA_ACT19[kind] || []).includes(a)) || '';
  if (/abrir|open/.test(n)) return pick(['open_cover', 'turn_on']);
  if (/cerrar|close/.test(n)) return pick(['close_cover', 'turn_off']);
  if (/parar|stop/.test(n)) return pick(['stop_cover', 'pause']);
  if (/apagar|off/.test(n)) return pick(['turn_off', 'return_to_base']);
  if (/encend|power|prend|on\b/.test(n)) return pick(['toggle', 'turn_on', 'start']);
  if (/limpi|clean|start/.test(n)) return pick(['start']);
  if (/base|dock/.test(n)) return pick(['return_to_base']);
  if (/vol.*\+|vol.*up|volumen \+/.test(n)) return pick(['volume_up']);
  if (/vol.*[−-]|vol.*down/.test(n)) return pick(['volume_down']);
  if (/silen|mute/.test(n)) return pick(['volume_mute']);
  if (/temp/.test(n)) return pick(['set_temperature']);
  if (/fr[ií]o|cool|calor|heat|modo|mode|seco|dry/.test(n)) return pick(['set_hvac_mode']);
  if (/vel|speed|fan/.test(n)) return pick(['set_percentage', 'set_fan_mode', 'set_fan_speed']);
  if (/incl|tilt/.test(n)) return pick(['set_cover_tilt_position']);
  if (/fav|posic|position/.test(n)) return pick(['set_cover_position']);
  if (/brillo|bright/.test(n)) return pick(['turn_on · brightness']);
  if (/entrada|source|input/.test(n)) return pick(['select_source']);
  return '';
}

function ButtonsList19({ pieces, learned, haOf, onSend, onPlace, onSelect, onHistory, toast, compact, view }) {
  const [open, setOpen] = useState('');
  const [learn, setLearn] = useState(null);
  const [extra, setExtra] = useState([]);
  useEffect(() => {
    if (!learn || learn.phase !== 'listen') return;
    const t = setTimeout(() => setLearn(o => o && { ...o, phase: 'got' }), 1300);
    return () => clearTimeout(t);
  }, [learn && learn.phase]);
  const has = cm => learned.includes(cm) || extra.includes(cm);
  const stOf = p => {
    if (p.cmds.length && p.cmds.every(cm => String(cm)[0] === '@')) return 'auto';
    const c = p.cmds.filter(cm => String(cm)[0] !== '@');
    if (!c.length) return 'info';
    if (c.some(cm => haOf && haOf(cm))) return 'ha';
    const n = c.filter(has).length;
    return n === c.length ? 'ok' : n ? 'part' : 'miss';
  };
  const usedCmds = new Set(pieces.flatMap(p => p.cmds));
  const unused = view ? [] : learned.filter(cm => !usedCmds.has(cm));
  const missN = pieces.filter(p => ['miss', 'part'].includes(stOf(p))).length;
  const learnRow = cm => html`<div className="lline">
    <span className=${cx('minilisten', learn.phase !== 'listen' && 'got')}></span>
    <span className="col" style=${{ minWidth: 0, flex: 1 }}><b className="ell">${learn.phase === 'listen' ? T(`Apretá «${cmdLabel(cm)}» en el control real…`, `Press «${cmdLabel(cm)}» on the real remote…`) : T('Señal recibida', 'Signal received')}</b>${learn.phase !== 'listen' && html`<span className="sub">${W('ButtonsList19.proto', '')}</span>`}</span>
    ${
      learn.phase !== 'listen' &&
      html`<button type="button" className="btn sm" onClick=${() => onSend(cmdLabel(cm))}><${Ic} n="send" s=${14} />${T('Probar', 'Try')}</button><button type="button" className="btn sm pri" onClick=${() => {
        setExtra(x => [...x, cm]);
        setLearn(null);
        toast(T('Guardado: ', 'Saved: ') + cmdLabel(cm));
      }}>${T('Guardar', 'Save')}</button>`
    }
    <button type="button" className="ib sm" onClick=${() => setLearn(null)} title=${T('Cancelar', 'Cancel')} aria-label=${T('Cancelar', 'Cancel')}><${Ic} n="close" s=${14} w=${2} /></button>
  </div>`;
  return html`<div className="bl19">
    <div className="bl-sum"><span><i className="led ok"></i>${pieces.filter(p => ['ok', 'ha', 'auto'].includes(stOf(p))).length} ${T('listos', 'ready')}</span>${missN > 0 && html`<span><i className="led off"></i>${missN} ${T('sin señal', 'without signal')}</span>`}${unused.length > 0 && html`<span><i className="led free"></i>${unused.length} ${T('señales sin usar', 'unused signals')}</span>`}</div>
    <${SBox24} cls="card" max="min(52vh, 440px)" sel=".blrow.open" focus=${open}>${pieces.map(p => {
      const st = stOf(p);
      const isOpen = open === p.id;
      return html`<div key=${p.id} className=${cx('blrow', 'st-' + st, isOpen && 'open')}>
      <div className="bl-h">
        <button type="button" className="bl-main" onClick=${() => setOpen(isOpen ? '' : p.id)} aria-expanded=${isOpen}>
          <span className="bl-ic"><${Ic} n=${p.icon} s=${16} />${(st === 'miss' || st === 'part') && html`<i className="mk warn">!</i>`}${st === 'auto' && html`<i className="mk info22" title=${T('Repite el estado del control', 'Repeats the remote’s state')}>i</i>`}</span>
          <span className="col" style=${{ minWidth: 0 }}><span className="ell bl-n">${p.name}</span><span className="sub ell">${p.type}${st === 'ha' ? ' · ' + T('comando de HA', 'HA command') : st === 'miss' ? ' · ' + T('sin señal', 'no signal') : st === 'part' ? ' · ' + T('le falta una señal', 'one signal missing') : st === 'info' ? ' · ' + T('muestra datos', 'shows data') : st === 'auto' ? ' · ' + T('repite el estado', 'repeats the state') : ''}</span></span>
        </button>
        <span className="row" style=${{ gap: 2 }}>
          ${
            st === 'ok' || st === 'ha' || st === 'auto'
              ? html`<button type="button" className="ib sm" onClick=${() => onSend(p.name, st === 'ha' ? haOf(p.cmds[0]) : '')} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button>`
              : st !== 'info'
                ? html`<button type="button" className="ib sm on" onClick=${() => {
                    setOpen(p.id);
                    setLearn({ cm: p.cmds.find(cm => !has(cm)), phase: 'listen' });
                  }} title=${T('Aprender', 'Learn')} aria-label=${T('Aprender', 'Learn')}><${Ic} n="rf" s=${15} /></button>`
                : html`<span className="ib sm"></span>`
          }
          ${onSelect && html`<button type="button" className="ib sm" onClick=${() => onSelect(p.id)} title=${T('Editar el botón', 'Edit the button')} aria-label=${T('Editar el botón', 'Edit the button')}><${Ic} n="pencil" s=${15} /></button>`}
        </span>
      </div>
      ${
        isOpen &&
        html`<div className="bl-b">${
          p.cmds.length
            ? p.cmds.map(cm =>
                String(cm)[0] === '@'
                  ? html`<div key=${cm} className="bl-cmd"><i className="led ha"></i><span className="col" style=${{ minWidth: 0, flex: '1 1 0' }}><span className="ell">${T('Estado completo', 'Full state')}</span><span className="sub ell">${T('Arma la señal con el estado de ahora', 'Builds the signal from the current state')}</span></span><button type="button" className="ib sm" onClick=${() => onSend(p.name)} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button></div>`
                  : html`<div key=${cm} className="bl-cmd">
        <i className=${cx('led', haOf && haOf(cm) ? 'ha' : has(cm) ? 'ok' : 'off')}></i>
        <span className="col" style=${{ minWidth: 0, flex: 1 }}><span className="ell">${cmdLabel(cm)}</span><span className="sub ell">${haOf && haOf(cm) ? haOf(cm) : has(cm) ? T('Señal aprendida · IR', 'Learned signal · IR') : T('Sin señal', 'No signal')}</span></span>
        ${has(cm) ? html`<button type="button" className="ib sm" onClick=${() => onSend(cmdLabel(cm))} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button><button type="button" className="ib sm" onClick=${() => onHistory && onHistory(cm)} title=${T('Historial y señal', 'History and signal')} aria-label=${T('Historial y señal', 'History and signal')}><${Ic} n="clock" s=${15} /></button><button type="button" className="ib sm" onClick=${() => setLearn({ cm, phase: 'listen' })} title=${T('Aprender de nuevo', 'Learn again')} aria-label=${T('Aprender de nuevo', 'Learn again')}><${Ic} n="rf" s=${15} /></button>` : !(haOf && haOf(cm)) && html`<button type="button" className="btn sm" onClick=${() => setLearn({ cm, phase: 'listen' })}><${Ic} n="rf" s=${14} />${T('Aprender', 'Learn')}</button>`}
        ${learn && learn.cm === cm && learnRow(cm)}
      </div>`,
              )
            : html`<span className="sub">${T('No envía nada: muestra un dato del aparato.', 'It sends nothing: it shows a reading.')}</span>`
        }</div>`
      }
    </div>`;
    })}<//>
    ${
      unused.length > 0 &&
      html`<div className="sec"><span>${T('Señales sin usar', 'Unused signals')} · ${unused.length}</span></div>
    <${SBox24} cls="card" max="min(32vh, 260px)">${unused.map(cm => html`<div key=${cm} className="li lrow"><i className="led free"></i><span className="col" style=${{ minWidth: 0 }}><span className="ell">${cmdLabel(cm)}</span><span className="sub">${T('Aprendida, sin botón en el control', 'Learned, no button in the remote')}</span></span><span className="row" style=${{ gap: 2 }}><button type="button" className="ib sm" onClick=${() => onSend(cmdLabel(cm))} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button>${onPlace && html`<button type="button" className="ib sm on" data-nav="1" onClick=${() => onPlace(cm)} title=${T('Ponerla en el control', 'Put it in the remote')} aria-label=${T('Ponerla en el control', 'Put it in the remote')}><${Ic} n="plus" s=${15} w=${2.2} /></button>`}</span></div>`)}<//>`
    }
  </div>`;
}

function EntPick19({ value, onChange, label }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const e = ent19(value);
  const rows = ENT19.filter(
    x => !q || (T(...x[1]) + ' ' + x[0] + ' ' + T(...x[2])).toLowerCase().includes(q.toLowerCase()),
  );
  const areas = [...new Set(rows.map(x => T(...x[2])))];
  return html`<div className="ep19">
    ${label && html`<span className="ep-lab">${label}</span>`}
    <button type="button" className=${cx('ep-cur', open && 'on')} onClick=${() => setOpen(!open)} aria-expanded=${open}><span className="ep-ic"><${Ic} n=${e[5]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...e[1])}</b><span className="sub ell mono">${e[0]} · ${fmt19(e[3])} ${e[4]}</span></span><${Ic} n=${open ? 'chevUp' : 'chevDown'} s=${16} w=${2} /></button>
    ${
      open &&
      html`<div className="ep-list">
      <label className="ep-q"><${Ic} n="search" s=${15} /><input value=${q} onInput=${ev => setQ(ev.target.value)} placeholder=${T('Buscar en toda la casa', 'Search the whole home')} aria-label=${T('Buscar', 'Search')} /></label>
      ${areas.map(
        a =>
          html`<div key=${a}><span className="mini ep-g">${a}</span>${rows
            .filter(x => T(...x[2]) === a)
            .map(
              x =>
                html`<button key=${x[0]} type="button" className=${cx('ep-row', x[0] === value && 'on')} onClick=${() => {
                  onChange(x[0]);
                  setOpen(false);
                  setQ('');
                }}><span className="ep-ic"><${Ic} n=${x[5]} s=${16} /></span><span className="col ep-tx"><b className="ell">${T(...x[1])}</b><span className="sub ell mono">${x[0]}</span></span><span className="ep-st">${fmt19(x[3])} ${x[4]}</span></button>`,
            )}</div>`,
      )}
    </div>`
    }
  </div>`;
}

function Step19({ value, onChange, unit, steps, low = 0, start }) {
  const [typed, setTyped] = useState(null);
  const v = Number(value) || 0;
  const nx = d => {
    if (value === '' && start !== undefined) return start;
    if (!steps) return Math.max(low, v + d);
    if (d > 0) return steps.find(x => x > v) ?? v + 60;
    const lo = steps.filter(x => x < v);
    return lo.length ? lo[lo.length - 1] : 0;
  };
  return html`<span className="step19"><button type="button" onClick=${() => onChange(nx(-1))} aria-label=${T('Menos', 'Less')} title=${T('Menos', 'Less')}><${Ic} n="minus" s=${14} w=${2.4} /></button><input type="text" inputMode=${low < 0 ? undefined : 'numeric'} value=${typed ?? value} onBlur=${() => setTyped(null)} onInput=${e => {
    const n = e.target.value.replace(low < 0 ? /(?!^-)[^0-9.,]/g : /[^0-9.,]/g, '').replace(',', '.');
    setTyped(n);
    if (Number.isFinite(Number(n))) onChange(Number(n));
  }} onKeyDown=${e => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      setTyped(null);
      onChange(nx(e.key === 'ArrowUp' ? 1 : -1));
    }
  }} aria-label=${unit} /><span className="u">${unit}</span><button type="button" onClick=${() => onChange(nx(1))} aria-label=${T('Más', 'More')} title=${T('Más', 'More')}><${Ic} n="plus" s=${14} w=${2.4} /></button></span>`;
}

function hmDialog19({ icon = 'warn', title, text, list, buttons }) {
  const old = document.querySelector('.dlg19-back');
  if (old) old.remove();
  const back = document.createElement('div');
  back.className = 'dlg19-back';
  back.setAttribute('role', 'presentation');
  const close = () => {
    back.remove();
    document.removeEventListener('keydown', key);
  };
  const dismiss = () => {
    close();
    if (!/danger/.test(buttons[0][1]) && buttons[0][2]) buttons[0][2]();
  };
  back.hmDismiss = dismiss;
  const key = e => {
    if (e.key === 'Escape') dismiss();
  };
  back.innerHTML = `<div class="dlg19" role="alertdialog" aria-modal="true" aria-labelledby="dlg19-t"><span class="dlg-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[icon]}"></path></svg></span><b id="dlg19-t">${esc(title)}</b>${text === null ? '' : `<p>${esc(text)}</p>`}${list && list.length ? `<ul class="dlg-list">${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<div class="dlg-btns">${buttons.map(([l, k], i) => `<button type="button" class="dbtn ${k}" data-i="${i}">${esc(l)}</button>`).join('')}</div></div>`;
  back.addEventListener('pointerdown', e => {
    if (e.target === back) dismiss();
  });
  back.querySelectorAll('[data-i]').forEach(b =>
    b.addEventListener('click', () => {
      close();
      const f = buttons[+b.dataset.i][2];
      if (f) f();
    }),
  );
  document.addEventListener('keydown', key);
  document.body.appendChild(back);
  setTimeout(() => {
    const p = back.querySelector('.dbtn.pri') || back.querySelector('.dbtn');
    if (p) p.focus();
  }, 30);
}

function clearDirty19(c = ctxNow()) {
  if (c) DIRTY[c] = new Set();
  NEW19.was = true;
  paintEdit19();
}

const notStored19 = () => L19('Todavía sin guardar en el servidor · ', 'Not stored on the server yet · ');

function saveCtx19(c = ctxNow(), then) {
  if (homeCtx19(c)) {
    saveHome19(c, then);
    return;
  }
  clearDirty19(c);
  ptoast((env.join ? notStored19() : L19('Guardado ✓ · ', 'Saved ✓ · ')) + ctxWhat(c));
  if (then) then();
}

async function saveHome19(c, then, anyway) {
  if (!homeSession()) ptoast(notStored19() + ctxWhat(c));
  if (!homeSession() || sessions19().some(s => s.state().saving)) return;
  const at = screen;
  panelsToHome22();
  const what = ctxWhat(c);
  let failed = null;
  for (const s of sessions19()) if (!failed && !(await (s === anyway ? s.keepMine() : s.save()))) failed = s;
  if (!document.querySelector('.top')) return;
  paintEdit19();
  if (failed) {
    cannotSave19(c, then, failed);
    return;
  }
  ptoast(L19('Guardado ✓ · ', 'Saved ✓ · ') + what);
  if (homeDirty19()) return;
  if (designSession19()) stepsSettled19({ dsel: '', dnew: '', dstep: '' });
  if (then && screen === at) then();
}

const placeOf19 = path => {
  const home = homeModel().home();
  const [, list, i] = /^(symbols|spaces|alerts\.rules|panels\.own)\[(\d+)\]/.exec(path) || [];
  const item = list && list.split('.').reduce((o, k) => o[k], home)[+i];
  const part = { symbols: 'symbol', spaces: 'space', 'alerts.rules': 'alert', 'panels.own': 'panel' }[list];
  if (item) return changeName19({ part, id: item.id, name: item.name });
  const top = path.split(/[.[]/)[0];
  const id = (/^panels\.types\.([a-z_]+)/.exec(path) || [])[1] || 'now';
  return changeName19({ part: { plan: 'plan', panels: 'panel', alerts: 'alert' }[top] || 'settings', id, name: '' });
};

const refused19 = code =>
  ({
    unauthorized: L19('Sólo un administrador puede guardar', 'Only an administrator can save'),
    configuration_too_large: L19('El hogar es demasiado grande', 'The home is too big'),
    invalid_automation: L19('Home Assistant no aceptó la automatización', 'Home Assistant did not accept the automation'),
    storage_quota: L19('No queda lugar para guardar', 'There is no room left to save'),
  })[code] || L19('Home Assistant no lo guardó', 'Home Assistant did not save it');

function cannotSave19(c, then, session) {
  const problem = session.state().problem;
  if (!problem) return;
  const keep = [L19('Seguir editando', 'Keep editing'), '', null];
  const anyway = [L19('Guardar igual', 'Save anyway'), 'pri', () => saveHome19(c, then, session)];
  const remote = !!session.controlId;
  const auto = session.automationId;
  const [icon, title, buttons] = {
    conflict: () =>
      auto && !problem.theirs
        ? [
            'trash',
            L19('Esta automatización se borró en Home Assistant', 'This automation was deleted in Home Assistant'),
            [[L19('Descartar', 'Discard'), 'danger', () => session.takeTheirs()], anyway],
          ]
        : [
            'warn',
            remote
              ? L19('Otro equipo guardó antes este control', 'Another device saved this remote first')
              : auto
                ? L19('Esta automatización cambió en Home Assistant', 'This automation changed in Home Assistant')
                : L19('Otro equipo guardó antes', 'Another device saved first'),
            [[L19('Ver lo nuevo', 'See the new one'), 'danger', () => session.takeTheirs()], anyway],
          ],
    deleted: () => [
      'trash',
      remote
        ? L19('Otro equipo borró este control', 'Another device deleted this remote')
        : L19('Otro equipo borró este hogar', 'Another device deleted this home'),
      [keep, remote ? [L19('Descartar', 'Discard'), 'danger', () => session.discard()] : anyway],
    ],
    reload: () => ['reset', L19('Recargá la página', 'Reload the page'), [keep]],
    invalid: () => [
      'warn',
      L19('Falta revisar: ', 'Needs a look: ') + (auto ? autoPlace19(auto) : placeOf19(problem.problems[0].path)),
      [keep],
    ],
    refused: () => ['warn', refused19(problem.code), [keep]],
    offline: () => ['wifi', L19('Sin conexión', 'No connection'), [keep]],
  }[problem.kind]();
  hmDialog19({ icon, title, text: null, buttons });
}

let LEAVING = false;
function leaveNow19(leave) {
  LEAVING = true;
  try {
    leave();
  } finally {
    LEAVING = false;
  }
}

function discardCtx19(c = ctxNow()) {
  if (homeCtx19(c)) sessions19().forEach(s => s.discard());
  else clearDirty19(c);
}

function askLeave19(c, then) {
  hmDialog19({
    icon: 'warn',
    title: L19('¿Guardar ', 'Save ') + ctxWhat(c) + '?',
    text: L19('Tiene cambios sin guardar en:', 'It has unsaved changes in:'),
    list: dirtyList19(c),
    buttons: [
      [L19('Seguir editando', 'Keep editing'), '', null],
      [
        L19('Descartar', 'Discard'),
        'danger',
        () => {
          discardCtx19(c);
          ptoast(L19('Cambios descartados', 'Changes discarded'));
          then();
        },
      ],
      [
        L19('Guardar', 'Save'),
        'pri',
        () => saveCtx19(c, then),
      ],
    ],
  });
}

function leaveEdit19(then) {
  const c = 'plan';
  const done = then || (() => go('uso', true));
  if (!isDirty(c)) {
    done();
    return;
  }
  askLeave19(c, done);
}

const undoes19 = () => (screen === 'ajustes' && AUTO20.shown ? edits19() : null);

function undo19(k) {
  const edits = undoes19();
  if (!edits) {
    ptoast(
      k === 'undo'
        ? L19('Deshace el último cambio.', 'Undoes the last change.')
        : L19('Rehace lo último que deshiciste.', 'Redoes what you undid.'),
    );
    return;
  }
  const was = new Map(edits.list().map(x => [x.id, autoName19(x.id)]));
  const id = edits[k]();
  if (!id) return;
  const name = autoName19(id) || was.get(id);
  ptoast((k === 'undo' ? L19('Deshecho', 'Undone') : L19('Rehecho', 'Redone')) + (name ? ' · ' + name : ''));
}

let PAINT_SOON = 0;
function paintSoon19() {
  if (PAINT_SOON) return;
  PAINT_SOON = setTimeout(() => {
    PAINT_SOON = 0;
    paintEdit19();
  }, 0);
}

function paintEdit19() {
  const top = document.querySelector('.top');
  if (!top) return;
  const c = ctxNow();
  top.classList.toggle('editing', !!c);
  top.classList.toggle('ctx-control', c === 'control');
  top.classList.toggle('ctx-panel', c === 'panel');
  for (const [k, es, en, keys] of [
    ['undo', 'Deshacer', 'Undo', ' · Ctrl+Z'],
    ['redo', 'Rehacer', 'Redo', ' · Ctrl+Y'],
  ]) {
    const b = top.querySelector(`[data-te="${k}"]`);
    if (b) {
      b.setAttribute('aria-label', L19(es, en));
      b.title = L19(es, en) + keys;
      b.disabled = !!undoes19() && !undoes19().can()[k];
    }
  }
  const discard = top.querySelector('[data-te="discard"]');
  if (discard) discard.textContent = L19('Descartar', 'Discard');
  const t = document.getElementById('tedit-text');
  if (typeof paintTitle22 === 'function') paintTitle22(c);
  else if (t) t.textContent = c ? ctxTitle(c) : '';
  const sv = document.getElementById('tedit-save');
  if (sv) {
    sv.classList.toggle('dirty', isDirty(c));
    sv.textContent = c ? ctxSave(c) : '';
    if (env.join) {
      const saving = homeCtx19(c) && sessions19().some(s => s.state().saving);
      for (const b of [sv, discard]) if (b) b.disabled = saving;
      sv.classList.toggle('saving', saving);
      sv.title = saving ? L19('Guardando…', 'Saving…') : '';
    }
  }
  const ch = document.getElementById('tedit-chg');
  if (ch) {
    const n = c ? dirtyList19(c).length : 0;
    ch.hidden = !n;
    ch.querySelector('b').textContent = n;
    ch.querySelector('span').textContent =
      n === 1 ? L19('cambio sin guardar', 'unsaved change') : L19('lugares con cambios', 'places with changes');
  }
}

const asks19 = (from, to) =>
  !LEAVING &&
  from !== to &&
  isDirty(from) &&
  (from !== 'plan' || !to) &&
  !(homeCtx19(from) && homeCtx19(to) && !homeCtxHas19(from));

go = function (id, force) {
  const from = CTX_OF[screen] || '',
    to = CTX_OF[id] || '';
  if (id !== screen && from && asks19(from, to)) {
    askLeave19(from, () => goPlain20(id, force));
    return;
  }
  return goPlain20(id, force);
};

function navBack(fallback) {
  const prev = NAV[NAV.length - 1];
  const from = CTX_OF[screen] || '',
    to = prev ? CTX_OF[prev] || '' : '';
  const run = () => {
    const p = NAV.pop();
    if (p) goBase(p, true);
    else if (fallback) fallback();
  };
  if (prev && from && asks19(from, to)) {
    askLeave19(from, run);
    return;
  }
  run();
}

function tour20(key) {
  const q = sel =>
    sel.startsWith('#tedit') ? document.querySelector(sel) : document.querySelector('.screen[style*="flex"] ' + sel);
  const steps = (TOURS[key] || []).filter(([sel]) => q(sel));
  if (!steps.length) return;
  let i = 0;
  const ring = document.createElement('div');
  ring.className = 'tour-ring';
  const card = document.createElement('div');
  card.className = 'tour-card';
  card.setAttribute('role', 'dialog');
  document.body.append(ring, card);
  const close = () => {
    ring.remove();
    card.remove();
    document.removeEventListener('keydown', key2);
  };
  const key2 = e => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(i + 1);
    if (e.key === 'ArrowLeft') show(i - 1);
  };
  document.addEventListener('keydown', key2);
  const place = () => {
    const el = q(steps[i][0]);
    if (!el) return;
    const r = el.getBoundingClientRect(),
      pad = 6;
    const d = document.documentElement,
      p =
        d.tagName === 'HTML' ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : d.getBoundingClientRect();
    const B = {
      left: Math.max(0, p.left),
      top: Math.max(0, p.top),
      right: Math.min(innerWidth, p.right),
      bottom: Math.min(innerHeight, p.bottom),
    };
    Object.assign(ring.style, {
      left: r.left - pad + 'px',
      top: r.top - pad + 'px',
      width: r.width + pad * 2 + 'px',
      height: Math.min(r.height, B.bottom - B.top - 40) + pad * 2 + 'px',
    });
    const cw = Math.min(340, B.right - B.left - 24),
      below = r.bottom + 14 + 190 < B.bottom;
    card.style.width = cw + 'px';
    card.style.left = Math.max(B.left + 12, Math.min(B.right - cw - 12, r.left + r.width / 2 - cw / 2)) + 'px';
    card.style.top =
      (below ? Math.min(r.bottom + 14, B.bottom - 200) : Math.max(B.top + 12, r.top - card.offsetHeight - 14)) + 'px';
  };
  const show = n => {
    if (n < 0 || n >= steps.length) {
      if (n >= steps.length) close();
      return;
    }
    i = n;
    const [sel, t, x] = steps[i];
    const el = q(sel);
    if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    card.innerHTML = `<div class="tc-h"><span class="tc-n">${i + 1} / ${steps.length}</span><b>${esc(L19(...t))}</b><button type="button" class="tc-x" aria-label="${L19('Cerrar la guía', 'Close the guide')}">×</button></div><p>${esc(L19(...x))}</p><div class="tc-f"><button type="button" class="tc-b" ${i === 0 ? 'disabled' : ''} data-d="-1">${L19('Anterior', 'Previous')}</button><button type="button" class="tc-b pri" data-d="1">${i === steps.length - 1 ? L19('Listo', 'Done') : L19('Siguiente', 'Next')}</button></div>`;
    card.querySelector('.tc-x').onclick = close;
    card.querySelectorAll('[data-d]').forEach(b => (b.onclick = () => show(i + Number(b.dataset.d))));
    setTimeout(place, 220);
    place();
  };
  show(0);
}

function Drop22({ value, groups, onChange, label, icon, compact, placeholder, wide }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [rt, setRt] = useState(false);
  const ref = useRef(null);
  const all = groups.flatMap(g => g[1]);
  const cur = all.find(o => o[0] === value);
  useEffect(() => {
    if (!open) return;
    const off = e => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const below = window.innerHeight - r.bottom;
      setUp(below < 320 && r.top > below);
      setRt(r.left + 280 > window.innerWidth - 8);
    }
    setOpen(!open);
  };
  return html`<div className=${cx('dd22', open && 'open', compact && 'compact', wide && 'wide')} ref=${ref}>
    <button type="button" className="dd-cur" onClick=${toggle} aria-expanded=${open} aria-haspopup="listbox" aria-label=${label} title=${label}>
      <span className="dd-ic"><${Ic} n=${cur ? cur[1] : icon || 'listSel'} s=${16} /></span>
      <span className="dd-tx"><b className="ell">${cur ? cur[2] : placeholder || ''}</b>${cur && cur[3] && !compact ? html`<small className="ell">${cur[3]}</small>` : null}</span>
      <${Ic} n="chevDown" s=${15} w=${2} />
    </button>
    ${
      open &&
      html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} ref=${fitDrop19} role="listbox" aria-label=${label}>${groups.map(
        ([g, opts], gi) =>
          opts.length
            ? html`<div key=${gi} className="dd-g">${g ? html`<span className="dd-gt">${g}</span>` : null}${opts.map(
                o =>
                  html`<button key=${String(o[0])} type="button" role="option" aria-selected=${o[0] === value} className=${cx('dd-row', o[0] === value && 'on')} disabled=${!!o[4]} title=${typeof o[4] === 'string' ? o[4] : o[2]} onClick=${() => {
                    onChange(o[0], o);
                    setOpen(false);
                  }}><span className="dd-ic"><${Ic} n=${o[1]} s=${16} /></span><span className="dd-tx"><b className="ell">${o[2]}</b>${o[3] ? html`<small className="ell">${o[3]}</small>` : null}</span>${o[5] != null ? html`<span className="dd-r">${o[5]}</span>` : o[0] === value ? html`<${Ic} n="check" s=${15} w=${2.4} />` : html`<span></span>`}</button>`,
              )}</div>`
            : null,
      )}</div>`
    }
  </div>`;
}

function paintTitle22(c) {
  const t = document.getElementById('tedit-text'),
    k = document.getElementById('tedit-kind'),
    ic = document.getElementById('tedit-ic');
  const name =
    c === 'control'
      ? L19('Control «', 'Remote «') + (STORE.s ? STORE.s.name : '') + '»'
      : c === 'panel'
        ? L19('Paneles', 'Panels')
        : screen === 'ajustes'
          ? L19('Plano · Ajustes', 'Plan · Settings')
          : L19('Plano', 'Plan');
  if (t) t.textContent = c ? name : '';
  if (k)
    k.textContent = c === 'control' ? L19('Editando un control', 'Editing a remote') : L19('Modo edición', 'Edit mode');
  const n = { plan: 'planIc', control: 'remote', panel: 'grid4' }[c];
  if (ic && n && ic.dataset.ic !== c) {
    ic.dataset.ic = c;
    ic.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n]}"></path></svg>`;
  }
}

function scrollBox23(el) {
  for (let n = el.parentElement; n; n = n.parentElement || n.parentNode?.host) {
    const o = getComputedStyle(n).overflowY;
    if (o === 'auto' || o === 'scroll') return n.getBoundingClientRect();
  }
  return { top: 0, bottom: window.innerHeight };
}

function Drop23({ value, groups, onChange, label, icon, placeholder, wide, compact, search, add }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [rt, setRt] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  const cur = groups.flatMap(g => g[1]).find(o => o[0] === value);
  useEffect(() => {
    if (!open) return;
    const off = e => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = e => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const toggle = () => {
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const box = scrollBox23(ref.current);
      const below = Math.min(window.innerHeight, box.bottom) - r.bottom;
      const above = r.top - Math.max(0, box.top);
      setUp(below < 340 && above >= 340);
      setRt(r.left + 300 > window.innerWidth - 8);
    }
    setOpen(!open);
    setQ('');
  };
  const ql = q.trim().toLowerCase();
  const gs = groups.map(([g, opts]) => [
    g,
    ql ? opts.filter(o => (o[2] + ' ' + (o[3] || '') + ' ' + o[0]).toLowerCase().includes(ql)) : opts,
  ]);
  return html`<div className=${cx('dd22', open && 'open', wide && 'wide', compact && 'compact', add && 'add23')} ref=${ref}>
    <button type="button" className="dd-cur" onClick=${toggle} aria-expanded=${open} aria-haspopup="listbox" aria-label=${label} title=${label}>
      <span className="dd-ic"><${Ic} n=${cur ? cur[1] : icon || 'listSel'} s=${16} w=${add ? 2.2 : undefined} /></span>
      <span className="dd-tx"><b className="ell">${cur ? cur[2] : placeholder || ''}</b>${cur && cur[3] && !compact ? html`<small className="ell">${cur[3]}</small>` : null}</span>
      ${add ? null : html`<${Ic} n="chevDown" s=${15} w=${2} />`}
    </button>
    ${
      open &&
      html`<div className=${cx('dd-list', up && 'up', rt && 'rt')} ref=${fitDrop19} role="listbox" aria-label=${label}>
      ${search && html`<label className="dd-q"><${Ic} n="search" s=${14} /><input value=${q} onInput=${e => setQ(e.target.value)} placeholder=${T('Buscar', 'Search')} aria-label=${T('Buscar', 'Search')} autoFocus /></label>`}
      ${gs.map(([g, opts], gi) =>
        opts.length
          ? html`<div key=${gi} className="dd-g">${g ? html`<span className="dd-gt">${g}</span>` : null}${opts.map(
              o =>
                html`<button key=${String(o[0])} type="button" role="option" aria-selected=${o[0] === value} className=${cx('dd-row', o[0] === value && 'on')} disabled=${!!o[4]} title=${typeof o[4] === 'string' ? o[4] : o[2]} onClick=${() => {
                  onChange(o[0], o);
                  setOpen(false);
                }}><span className="dd-ic"><${Ic} n=${o[1]} s=${16} /></span><span className="dd-tx"><b className="ell">${o[2]}</b>${o[3] ? html`<small className="ell">${o[3]}</small>` : null}</span>${o[5] != null && o[5] !== '' ? html`<span className="dd-r">${o[5]}</span>` : o[0] === value ? html`<${Ic} n="check" s=${15} w=${2.4} />` : html`<span></span>`}</button>`,
            )}</div>`
          : null,
      )}
      ${gs.every(g => !g[1].length) && html`<span className="dd-none">${T('Nada con ese nombre', 'Nothing by that name')}</span>`}
    </div>`
    }
  </div>`;
}

function condNow23(c) {
  if (c.k === 'group' || c.items) {
    const r = (c.items || []).map(condNow23);
    if (!r.length) return true;
    const ends = c.op === 'and' ? false : true;
    if (r.includes(ends)) return c.op === 'or';
    return r.includes(null) ? null : c.op !== 'or';
  }
  const { st } = (c.k === 'state' || c.k === 'num') && ent23(c.e) || { st: null };
  if (c.k === 'state') return st == null ? null : st !== c.is ? false : c.for ? null : true;
  if (c.k === 'num') return typeof st !== 'number' ? null : c.op === 'above' ? st > c.v : st < c.v;
  if (c.k === 'time') {
    const d = new Date(),
      n = d.getHours() * 60 + d.getMinutes(),
      a = hm23(c.after),
      b = hm23(c.before);
    return (a <= b ? n >= a && n < b : n >= a || n < b) && c.days.includes(d.getDay());
  }
  const sun = c.k === 'sun' ? sunNow23() : null;
  return sun && sun === (c.is === 'day' ? 'above_horizon' : 'below_horizon');
}

function trigText20(w) {
  if (w.k === 'time') return w.at + ' · ' + daysText23(w.days);
  if (w.k === 'sun')
    return (
      (w.min
        ? w.min +
          ' min ' +
          (w.dir === 'before' ? T('antes de que', 'before the sun') : T('después de que', 'after the sun')) +
          ' '
        : '') + (w.ev === 'sunrise' ? T('sale el sol', 'rises') : T('se pone el sol', 'sets'))
    );
  if (w.k === 'state') return entName23(w.e) + ' › ' + stName23(w.e, w.to) + (w.for ? ' · ' + w.for + ' min' : '');
  if (w.k === 'num')
    return (
      entName23(w.e) +
      ' ' +
      (w.op === 'above' ? T('más de', 'above') : T('menos de', 'below')) +
      ' ' +
      fmt19(w.v) +
      unit23(w.e) +
      (w.for ? ' · ' + w.for + ' min' : '')
    );
  return T('Botón en Ahora', 'Button in Now');
}

function condText23(c) {
  if (c.items) return c.items.length ? c.items.map(condText23).join(' ' + JOIN23(c.op) + ' ') : T('siempre', 'always');
  if (c.k === 'state') return entName23(c.e) + ' ' + T('está', 'is') + ' ' + stName23(c.e, c.is);
  if (c.k === 'num')
    return (
      entName23(c.e) +
      ' ' +
      (c.op === 'above' ? T('más de', 'above') : T('menos de', 'below')) +
      ' ' +
      fmt19(c.v) +
      unit23(c.e)
    );
  if (c.k === 'time') return T('entre', 'between') + ' ' + c.after + ' ' + T('y', 'and') + ' ' + c.before;
  if (c.k === 'sun') return c.is === 'day' ? T('de día', 'daytime') : T('de noche', 'night-time');
  return '';
}

function actText20(a) {
  if (!a) return '';
  if (a.k === 'key') return remName23(a.rid) + ' › ' + keyName23(a.key);
  if (a.k === 'svc') {
    const s = svcOf23(a.e, a.svc);
    return (
      entName23(a.e) +
      ' › ' +
      (s ? T(...s[1]) : a.svc) +
      (s && s[3] ? ' ' + (s[3][1] === 'mode' ? stName23(a.e, a.val) : a.val + (s[3][1] === '%' ? ' %' : s[3][1])) : '')
    );
  }
  if (a.k === 'notify') return T('Avisar', 'Notify') + ' · ' + notifyName23(a.to) + (a.msg ? ' · «' + a.msg + '»' : '');
  if (a.k === 'wait') return T('Esperar', 'Wait') + ' ' + a.min + ' min';
  if (a.k === 'if') return T('Si', 'If') + ' ' + condText23(a.cond);
  return '';
}

function useAuto20() {
  const [, f] = useState(0);
  useEffect(() => {
    const g = () => f(x => x + 1);
    AUTO20.subs.add(g);
    return () => AUTO20.subs.delete(g);
  }, []);
  if (!AUTO20.list || !AUTO20.v23) {
    AUTO20.v23 = true;
    AUTO20.list = W('useAuto20.list', []);
  }
  return AUTO20;
}

function SBox24({ cls, max, sel, focus, children }) {
  const ref = useRef(null);
  const [edge, setEdge] = useState('');
  const look = () => {
    const el = ref.current;
    if (!el) return;
    const e = (el.scrollTop > 2 ? 't' : '') + (el.scrollTop + el.clientHeight < el.scrollHeight - 2 ? 'b' : '');
    setEdge(o => (o === e ? o : e));
  };
  React.useLayoutEffect(look);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !sel) return;
    const on = el.querySelector(sel);
    if (!on) return;
    const r = on.getBoundingClientRect(),
      b = el.getBoundingClientRect();
    if (r.height > b.height - 16 || r.top < b.top + 4) el.scrollTop += r.top - b.top - 8;
    else if (r.bottom > b.bottom - 4) el.scrollTop += r.bottom - b.bottom + 8;
  }, [focus]);
  return html`<div className=${cx('sbox24', edge.includes('t') && 'et', edge.includes('b') && 'eb')}><div ref=${ref} className=${cx(cls, 'sb-in')} style=${max ? { maxHeight: max } : null} onScroll=${look}>${children}</div></div>`;
}

function Window24({
  pos,
  win = 'roller',
  side = 'l',
  land = 'garden',
  time = 'auto',
  tilt = 0.5,
  fabric,
  frame,
  badge,
  onDown,
  still,
  rad,
}) {
  const tm = !time || time === 'auto' ? skyNow23() : time;
  const cov = Math.max(0, Math.min(1, 1 - (pos ?? 0) / 100));
  const horiz = winLat24(win) || win === 'curtains';
  const pc = v => v.toFixed(1) + '%';
  const cover =
    win === 'roller'
      ? html`<span className="w24-roll" style=${{ height: pc(cov * 100) }}><i className="w24-rail"></i></span>`
      : win === 'venetian'
        ? html`<span className="w24-slats" style=${{ height: pc(cov * 100), '--k': (0.34 + (1 - tilt) * 0.62).toFixed(2) }}><i className="w24-cord l"></i><i className="w24-cord r"></i><i className="w24-rail"></i></span>`
        : win === 'vertical'
          ? html`<span className=${cx('w24-vert', side === 'r' && 'r')} style=${{ width: pc(Math.max(6, cov * 100)) }}></span>`
          : win === 'curtains'
            ? html`<span className="w24-pan l" style=${{ width: pc(Math.max(5, cov * 50)) }}></span><span className="w24-pan r" style=${{ width: pc(Math.max(5, cov * 50)) }}></span>`
            : html`<span className=${cx('w24-pan one', side === 'r' ? 'r' : 'l')} style=${{ width: pc(Math.max(7, cov * 100)) }}></span>`;
  return html`<div className=${cx('w24', 't-' + tm, 'l-' + land, 'wt-' + win, horiz ? 'h' : 'v', still && 'still', onDown && 'w24-mv')} style=${{ '--fab': fabric || FAB24, ...(frame ? { '--wfr': frame } : {}), ...(rad != null ? { borderRadius: rad } : {}) }} onPointerDown=${onDown}>
    <div className="w24-glass">
      <i className="w24-sky"></i><i className="w24-sun"></i>
      <i className="w24-cl c1"></i><i className="w24-cl c2"></i><i className="w24-cl c3"></i>
      <i className="w24-bird b1"></i><i className="w24-bird b2"></i>
      ${land === 'garden' ? garden24() : land === 'city' ? city24() : null}
      <i className="w24-mull"></i>
      ${!horiz && cover}
    </div>
    <i className="w24-frame"></i>
    ${horiz && html`<div className="w24-drape"><i className="w24-rod"></i>${cover}</div>`}
    ${badge ? html`<b className="w24-val">${badge}</b>` : null}
  </div>`;
}

function WinRows24({ v, onChange, withRead }) {
  const lat = winLat24(v.win);
  const WT = WIN_TYPES24().map(([k, n, i]) => [k, n, i, k === v.win && lat ? (v.side === 'r' ? '←' : '→') : undefined]);
  return html`
    <${Row} icon="curtain" label=${T('Ventana', 'Window')} wide><${Tiles} options=${WT} value=${v.win} onChange=${k => onChange(k === v.win && winLat24(k) ? { winSide: v.side === 'r' ? 'l' : 'r' } : { win: k })} label=${T('Tipo de ventana', 'Window type')} /><//>
    ${
      lat &&
      html`<${Row} icon="winCurtains" label=${T('Cierra', 'Closes')} wide><${Seg} value=${v.side} options=${[
        ['l', T('Desde la izquierda', 'From the left'), 'chevRight'],
        ['r', T('Desde la derecha', 'From the right'), 'chevLeft'],
      ]} onChange=${k => onChange({ winSide: k })} label=${T('Cierra', 'Closes')} /><//>`
    }
    <${Row} icon="leaf" label=${T('Afuera', 'Outside')} wide><${Seg} value=${v.land} options=${[
      ['garden', T('Jardín', 'Garden')],
      ['sky', T('Cielo', 'Sky')],
      ['city', T('Ciudad', 'City')],
    ]} onChange=${k => onChange({ land: k })} label=${T('Afuera', 'Outside')} /><//>
    <${Row} icon="sun" label=${T('Cielo', 'Sky')} wide><${Drop23} wide value=${v.time || 'auto'} groups=${SKY23()} onChange=${k => onChange({ time: k })} label=${T('Cielo', 'Sky')} /><//>
    <${Row} icon="fill" label=${T('Tela', 'Fabric')}><span className="tela24"><${ColorBtn} value=${v.fabric} allowDefault=${true} defaultLabel=${T('Beige', 'Beige')} onChange=${k => onChange({ fabric: k })} label=${T('Color de la tela', 'Fabric colour')} align="right" /></span><//>
    ${withRead && html`<${Row} icon="sensor" label=${T('Dato', 'Reading')} wide><${Drop23} wide value=${v.read || ''} groups=${readGroups23()} onChange=${k => onChange({ read: k })} label=${T('Dato', 'Reading')} /><//>`}`;
}

function tw24(t, px) {
  const cv = tw24.c || (tw24.c = document.createElement('canvas').getContext('2d'));
  cv.font = '600 ' + px + 'px Roboto, system-ui, sans-serif';
  return cv.measureText(t).width;
}

function alertList(room) {
  const all = homeModel().alerts();
  if (!all) return null;
  const list = all.map(a => {
    const d = udev(a.symbol);
    return {
      key: a.id,
      id: d ? d.id : '',
      name: d ? T(...d.name) : a.name,
      icon: d ? d.icon : a.kind === 'offline' ? 'lan' : 'bell',
      what:
        a.kind === 'offline'
          ? T('Sin conexión', 'Offline')
          : a.kind === 'battery'
            ? T('Batería baja', 'Low battery')
            : d
              ? a.name
              : '',
      sev: a.severity,
      room: d ? uRoom()[d.id] || '' : '',
      since: a.since,
      silenced: a.silencedUntil,
    };
  });
  return room ? list.filter(a => a.room === room) : list;
}

function alertsCame() {
  if (!root || !$('#top-alerts')) return;
  paintAlerts();
  if (!document.querySelector('.apop20')) return;
  alertsPop20();
  if (!$('#top-alerts').hidden) alertsPop20();
}

function paintAlerts() {
  const said = alertList(),
    list = said || [],
    unknown = !said && !!HM_JOINED && !!HM_JOINED.session(),
    a = { n: list.length, crit: list.some(x => x.sev === 'crit') },
    b = $('#top-alerts');
  if (!b) return;
  b.hidden = !a.n && !unknown;
  b.classList.toggle('crit', !!a.crit);
  b.querySelector('b').textContent = unknown ? '—' : a.n;
  const lab = unknown
    ? T('Alertas: sin datos', 'Alerts: no data')
    : lang === 'es'
      ? a.n === 1
        ? '1 alerta activa'
        : a.n + ' alertas activas'
      : a.n === 1
        ? '1 active alert'
        : a.n + ' active alerts';
  b.title = lab;
  b.setAttribute('aria-label', lab);
}

class ScreenBoundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    env.onError?.(this.props.id, error);
  }
  render() {
    return this.state.error
      ? h(
          'p',
          { className: 'boot', role: 'alert' },
          T('No se pudo abrir esta pantalla.', 'This screen could not open.'),
        )
      : this.props.children;
  }
}
function draw() {
  LANG = lang;
  $('#top-edit').setAttribute('aria-pressed', String(screen === 'ficha' || screen === 'disenador'));
  $('#top-gear').setAttribute('aria-pressed', String(screen === 'ajustes'));
  for (const [id, es, en] of [
    ['#top-edit', 'Editar el plano', 'Edit the plan'],
    ['#top-gear', 'Ajustes', 'Settings'],
  ]) {
    $(id).title = lang === 'es' ? es : en;
    $(id).setAttribute('aria-label', $(id).title);
  }
  $('#home-name').textContent = env.world || env.join ? homeModel().home().name : '';
  drawScreens();
  paintAlerts();
  paintEdit19();
}

const DRAWN = {};
function drawScreens(onlyShown) {
  for (const [id, , cls, tpl] of SCREENS)
    if (!onlyShown || id === screen)
      DRAWN[id] = h(
        'div',
        { key: id, className: 'screen ' + cls, style: { display: id === screen ? 'flex' : 'none' } },
        h(ScreenBoundary, { id }, h(COMPONENTS[tpl], { key: id === 'paneles' ? HOME_GEN : 0, lang })),
      );
  root.render(h(React.Fragment, null, ...SCREENS.map(([id]) => DRAWN[id])));
}

const STATES_MS = 250;
let STATES_SOON = 0;
function statesCame(changed) {
  if (changed.has('alerts')) alertsCame();
  if (STATES_SOON || ![...changed].some(k => k === 'alerts' || k.startsWith('symbol:'))) return;
  STATES_SOON = setTimeout(() => {
    STATES_SOON = 0;
    if (root && $('#root')) drawScreens(true);
  }, STATES_MS);
}

function go(id, force) {
  if (
    !force &&
    screen === 'disenador' &&
    id !== screen &&
    typeof window.hmLeave === 'function' &&
    window.hmLeave(() => go(id, true))
  )
    return;
  screen = id;
  try {
    history.replaceState(null, '', '#' + id);
  } catch (e) {
    location.hash = id;
  }
  draw();
}
