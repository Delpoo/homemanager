const TAP_FORMS = ['swipe', 'fader', 'knob'];

const cyclicOf = c => {
  const f = def(c);
  if (f.k === 'options') {
    const cs = c.cmds || f.cmd || [];
    return cs.length > 1 && cs.every(x => x && x === cs[0]);
  }
  return (f.k === 'value' || f.k === 'rel') && c.sendBy === 'advance';
};

const OPT_ANIMS = [
  ['', ['Sin animación', 'No animation'], 'nothing'],
  ['spin', ['Gira', 'Spins'], 'sync'],
  ['spinslow', ['Gira lento', 'Spins slowly'], 'sync'],
  ['flicker', ['Titila', 'Flickers'], 'fire'],
  ['bob', ['Sube y baja', 'Bobs'], 'water'],
  ['pulse', ['Late', 'Pulses'], 'gauge'],
  ['rock', ['Se mece', 'Rocks'], 'moon'],
];

const optsOwn = c => optList(c).map(o => ({ v: o.v, label: T(...o.lb), icon: o.ic, color: o.color, an: o.an }));

const BIND = {
  ac: { sw: ['power', 'eco', 'swing', 'sleep'], lvl: ['temp'], opt: ['acMode', 'acFan', 'vane', 'timer'] },
  light: { sw: ['power'], lvl: ['bright', 'ct'], opt: ['color', 'scene'] },
  robot: { sw: ['clean'], opt: ['rooms', 'suction', 'mopLevel'] },
  fan: { sw: ['lightOn'], lvl: ['bright'] },
  tv: { sw: ['power', 'mute'], lvl: ['volume'], opt: ['source'] },
  cover: { lvl: ['position', 'tilt'] },
};

const FREE_FN = { sw: 'cToggle', lvl: 'cValue', opt: 'cOptions' };

const CMD_ICON = {
  Power: 'power',
  Home: 'home',
  Back: 'back',
  Menu: 'menu',
  Turbo: 'flash',
  Exit: 'exitIc',
  Info: 'tvInfo',
  'TV Guide': 'guide',
  Sources: 'input',
  Ambilight: 'ambi',
  Dock: 'home',
  Spot: 'target',
  Locate: 'bell',
  My: 'star',
  'Smart set': 'star',
  Mute: 'volumeOff',
  Swing: 'swing',
  Eco: 'leaf',
  Sleep: 'moon',
  'Timer stop': 'tmOff',
  'Timer start': 'tmOn',
  Light: 'bulb',
  Stop: 'stopSq',
  Play: 'play',
  Pause: 'pause',
  Settings: 'gear',
  Oscillate: 'swing',
  Direction: 'sync',
  Netflix: 'play',
  YouTube: 'play',
};

function AnimPick({ value, icon, onChange }) {
  const [open, setOpen] = useState(false);
  const cur = OPT_ANIMS.find(a => a[0] === (value || '')) || OPT_ANIMS[0];
  const fit = el => {
    if (!el) return;
    el.style.transform = '';
    let n = el.parentElement;
    while (n && getComputedStyle(n).overflowX === 'visible') n = n.parentElement || n.parentNode?.host;
    const r = el.getBoundingClientRect();
    const b = n ? n.getBoundingClientRect() : { left: 0, right: innerWidth };
    const dx = r.left < b.left + 6 ? b.left + 6 - r.left : r.right > b.right - 6 ? b.right - 6 - r.right : 0;
    if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
  };
  return html`<span className="ipk anpk">
    <button type="button" className="icp" onClick=${() => setOpen(!open)} aria-expanded=${open} title=${T('Animación: ', 'Animation: ') + T(...cur[1])}><span className=${cx('m-ic go', 'an-' + (value || 'none'))}><${Ic} n=${value ? icon || 'sparkle' : 'nothing'} s=${16} /></span></button>
    ${
      open &&
      html`<span className="ipk-pop anpop" ref=${fit}>${OPT_ANIMS.map(
        ([v, n]) =>
          html`<button key=${v || 'none'} type="button" className=${cx('ipk-b', (value || '') === v && 'on')} onClick=${() => {
            onChange(v);
            setOpen(false);
          }} title=${T(...n)}><span className=${cx('m-ic go', 'an-' + (v || 'none'))}><${Ic} n=${v ? icon || 'sparkle' : 'nothing'} s=${16} /></span></button>`,
      )}</span>`
    }
  </span>`;
}

function CmdSelect({ s, value, onChange, label }) {
  const ids = (s.links ? s.links.map(l => l.id) : [s.remote]).filter(id => REMOTES[id]);
  return html`<select className="sel" value=${value || ''} aria-label=${label} onChange=${e => onChange(e.target.value)}>
    <option value="">${T('Elegir…', 'Choose…')}</option>
    ${ids.map(id => html`<optgroup key=${id} label=${T(...REMOTES[id][1])}>${REMOTES[id][2].map(cm => html`<option key=${cm} value=${cm}>${cm}</option>`)}</optgroup>`)}
    <optgroup label="Home Assistant">${HA_ACTIONS.map(cm => html`<option key=${cm} value=${cm}>${cm}</option>`)}</optgroup>
  </select>`;
}

const STEP_DEF = [
  ['what', ['Qué botón es', 'What button it is'], 'shape'],
  ['form', ['Forma y tamaño', 'Form and size'], 'grid4'],
  ['look', ['Aspecto', 'Look'], 'palette'],
  ['does', ['Qué hace', 'What it does'], 'send'],
  ['shows', ['Qué muestra', 'What it shows'], 'eye'],
];

const stepsFor = c => {
  const k = FN[c.fn].k;
  return STEP_DEF.map(x => x[0]).filter(
    id =>
      !(
        (id === 'gest' && (k === 'info' || k === 'pad')) ||
        (id === 'shows' && (k === 'options' || k === 'pad' || k === 'info'))
      ),
  );
};

const sizeKey = (form, o) => form + (ORIENT.includes(form) ? ':' + o : '');

const sizeFor = (c, form, o) =>
  (c.sizes && c.sizes[sizeKey(form, o)]) || (([w, h]) => ({ w, h }))(gridSize(form, o, countOf(c)));

function WeightPick({ value, onChange }) {
  return html`<div className="tiles" role="radiogroup" aria-label=${T('Grosor de letra', 'Text weight')}>${[
    [400, T('Normal', 'Normal')],
    [500, T('Medio', 'Medium')],
    [600, T('Semi negrita', 'Semi-bold')],
    [800, T('Negrita', 'Bold')],
  ].map(
    ([v, l]) =>
      html`<button key=${v} type="button" role="radio" aria-checked=${value === v} className=${cx('tl', value === v && 'on')} onClick=${() => onChange(v)} title=${l}><b style=${{ fontWeight: v, fontSize: 14 }}>Aa</b></button>`,
  )}</div>`;
}

function Disenador() {
  const S = useStore();
  if (!S.s) S.s = makeInit(S.kind);
  const s = S.s,
    set = storeSet;
  READ = KINDS[S.kind].read;
  const cv = canvasOf(s);
  const [toastMsg, setToast] = useState('');
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  const mode = s.dmode || 'edit';
  const sel = s.controls.find(c => c.id === s.dsel);
  const pending = s.dnew === 'pending';
  const commit = fn => set(o => ({ dundo: [...(o.dundo || []).slice(-29), o.controls], dredo: [], ...fn(o) }));
  const up = (id, patch) =>
    commit(o => ({
      controls: o.controls.map(x => (x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)),
    }));
  const upK = (id, key, patch) => up(id, x => ({ [key]: { ...(x[key] || {}), ...patch } }));
  const say = (c, t) =>
    setToast(
      t === '@inactive'
        ? T(
            `«${ctlName(c)}» todavía no tiene su botón aprendido: está inactivo.`,
            `«${ctlName(c)}» has no learned button yet: it is inactive.`,
          )
        : t === '@open'
          ? T('Abre el control completo', 'Opens the full control')
          : t === '@power'
            ? T('Prende o apaga', 'Turns on or off')
            : `${ctlName(c)} · ${T('envía', 'sends')} «${t}»`,
    );

  useEffect(() => {
    if (!s.dlearn || s.dlearn.phase !== 'listen') return;
    const t = setTimeout(() => {
      const r = REMOTES[s.remote];
      const cm = s.dlearn.cm;
      if (r && !r[2].includes(cm)) r[2].push(cm);
      set({ dlearn: null, dlearnName: '', dlearnOpen: false });
      setToast(T('Aprendido: ', 'Learned: ') + cmdLabel(cm));
    }, 1400);
    return () => clearTimeout(t);
  }, [s.dlearn]);
  const ask = (key, text, yes) => set({ dask: { key, text, yes } });

  const STEP_KEYS = {
    what: ['fn'],
    form: ['panel.form', 'panel.o', 'grid', 'sizes', 'g', 'win', 'winSide', 'land', 'time', 'fabric', 'read'],
    look: ['look', 'icon', 'iconOn', 'panel.style', 'keys', 'opts'],
    does: [
      'fn',
      'cmds',
      'vals',
      'sendBy',
      'confirm',
      'presets',
      'src',
      'seq',
      'brand',
      'info',
      'mkeys',
      'more',
      'corners',
      'progs',
      'name',
      'ssOff',
      'ssHow',
      'ssGap',
      'ssTimes',
      'crEmpty',
      'crPasses',
      'again',
      'progMins',
      'lcd',
      'travel',
    ],
    shows: ['disp'],
  };
  const getP = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  const setP = (o, k, v) => {
    const [a, b] = k.split('.');
    return b ? { ...o, [a]: { ...(o[a] || {}), [b]: v } } : { ...o, [a]: v };
  };
  const base0 = s.dsnap && sel && s.dsnap.id === sel.id ? s.dsnap.c : null;
  const stepDirty = id =>
    !!(
      base0 &&
      sel &&
      STEP_KEYS[id] &&
      STEP_KEYS[id].some(k => JSON.stringify(getP(sel, k)) !== JSON.stringify(getP(base0, k)))
    );
  const dirtySteps = sel ? STEP_DEF.map(x => x[0]).filter(stepDirty) : [];
  const dirty = dirtySteps.length > 0;
  const openStep = (c, id) =>
    set(o => ({
      dstep: id,
      dleave: null,
      dsnap:
        c && o.dsnap && o.dsnap.id === c.id
          ? o.dsnap
          : c
            ? { id: c.id, c: structuredClone(o.controls.find(x => x.id === c.id)) }
            : null,
    }));
  const copyStep = (from, to, id) =>
    id === 'what'
      ? structuredClone(from)
      : STEP_KEYS[id].reduce((acc, k) => setP(acc, k, structuredClone(getP(from, k))), to);
  const acceptStep = id =>
    set(o => {
      if (!o.dsnap) return {};
      const cur = o.controls.find(x => x.id === o.dsnap.id);
      return {
        dsnap: { ...o.dsnap, c: cur && cur.fn !== o.dsnap.c.fn ? structuredClone(cur) : copyStep(cur, o.dsnap.c, id) },
      };
    });
  const revertStep = id =>
    set(o =>
      o.dsnap
        ? {
            controls: o.controls.map(x =>
              x.id === o.dsnap.id
                ? x.fn !== o.dsnap.c.fn
                  ? structuredClone(o.dsnap.c)
                  : copyStep(o.dsnap.c, x, id)
                : x,
            ),
          }
        : {},
    );
  const acceptAll = () =>
    set(o =>
      o.dsnap
        ? { dsnap: { ...o.dsnap, c: structuredClone(o.controls.find(x => x.id === o.dsnap.id)) }, dleave: null }
        : { dleave: null },
    );
  const revertAll = () =>
    set(o =>
      o.dsnap
        ? { controls: o.controls.map(x => (x.id === o.dsnap.id ? structuredClone(o.dsnap.c) : x)), dleave: null }
        : { dleave: null },
    );
  const revert = () => revertStep(s.dstep);
  const leave = next => {
    if (dirty) set({ dleave: next });
    else next();
  };
  const select = id =>
    leave(() =>
      set(o => ({
        dsel: id,
        dnew: '',
        dstep: '',
        dask: null,
        dsnap: id ? { id, c: structuredClone(o.controls.find(x => x.id === id)) } : null,
      })),
    );
  useEffect(() => {
    window.hmLeave = dirty
      ? nx => {
          set({
            dleave: () => {
              set({ dsnap: null, dsel: '' });
              nx();
            },
          });
          return true;
        }
      : null;
    return () => {
      window.hmLeave = null;
    };
  });
  const remove = c =>
    ask(
      'del-' + c.id,
      T(
        `¿Quitar «${ctlName(c)}» del control? Se pierde su configuración.`,
        `Remove «${ctlName(c)}» from the control? Its setup is lost.`,
      ),
      () => commit(o => ({ controls: o.controls.filter(x => x.id !== c.id), dsel: '', dnew: '' })),
    );
  const onPick = (what, c) => {
    if (what === 'del') remove(c);
    else if (what === 'dup')
      commit(o => {
        const d = {
          ...structuredClone(c),
          id: c.fn + '_' + Math.random().toString(36).slice(2, 7),
          plan: { ...c.plan, on: false },
          grid: { ...c.grid, y: -1 },
        };
        return {
          controls: packGrid([...o.controls, d], cv.cols),
          ctlVal: { ...o.ctlVal, [d.id]: o.ctlVal[c.id] },
          dsel: d.id,
          dnew: '',
          dstep: '',
        };
      });
    else if (what === 'plan') upK(c.id, 'plan', { on: !c.plan.on });
  };

  const reshape = (id, patch) =>
    commit(o => {
      const x = o.controls.find(q => q.id === id);
      const np = { ...x.panel, ...patch };
      const sizes = { ...(x.sizes || {}), [sizeKey(x.panel.form, x.panel.o)]: { w: x.grid.w, h: x.grid.h } };
      const sz = sizeFor({ ...x, sizes, panel: np }, np.form, np.o);
      const w = Math.min(cv.cols, sz.w),
        h = sz.h;
      let g = { x: Math.min(x.grid.x, cv.cols - w), y: x.grid.y, w, h };
      const clash = o.controls.some(
        q =>
          q.id !== id &&
          q.panel.on &&
          q.grid &&
          q.grid.y >= 0 &&
          q.grid.x < g.x + g.w &&
          g.x < q.grid.x + q.grid.w &&
          q.grid.y < g.y + g.h &&
          g.y < q.grid.y + q.grid.h,
      );
      if (clash) g = { ...g, y: -1 };
      const list = o.controls.map(q => (q.id === id ? { ...q, panel: np, sizes, grid: g } : q));
      return { controls: clash ? packGrid(list, cv.cols) : list };
    });
  const applyDesign = (o, id) => {
    const kind = o.tmpl || S.kind;
    const ctls = buildDesign(kind, id);
    const dc = designCanvas(kind, id);
    return {
      controls: ctls,
      ctlVal: { ...o.ctlVal, ...valsFor(ctls) },
      design: id,
      canvas: { ...canvasOf(o), cols: dc.cols, cell: dc.cell, gap: dc.gap },
      dsel: '',
      dnew: '',
      dstep: '',
    };
  };
  const startNew = plan =>
    leave(() =>
      set({ dsel: '', dnew: 'pending', dstep: 'what', ddone: [], dnewPlan: !!plan, dmode: 'edit', dsnap: null }),
    );

  const pickFn = (fn, extra = {}, keep) => {
    if (pending || !sel) {
      commit(o => {
        const c = newCtl(fn, {
          ...extra,
          ...(o.dnewPlan ? { plan: { on: true, at: 's' } } : {}),
          ...(o.dsrc ? { src: o.dsrc } : {}),
        });
        return {
          controls: packGrid([...o.controls, c], cv.cols),
          ctlVal: { ...o.ctlVal, ...valsFor([c]) },
          dsel: c.id,
          dnew: c.id,
          dstep: 'what',
          ddone: [],
          dsnap: null,
        };
      });
      return;
    }
    commit(o => {
      const c = sel;
      const memo = { ...(c.memo || {}), [c.fn]: (({ memo: _m, ...rest }) => structuredClone(rest))(c) };
      if (fn !== c.fn && memo[fn]) {
        const back = { ...structuredClone(memo[fn]), id: c.id, memo, prevFn: c.fn };
        return {
          controls: packGrid(
            o.controls.map(x => (x.id === c.id ? back : x)),
            cv.cols,
          ),
          ctlVal: { ...o.ctlVal, ...valsFor([back]) },
        };
      }
      const n = newCtl(fn, extra),
        same = baseOf(c) === baseOf(n);
      const ok = fm => formsOf(fn, n).some(x => x[0] === fm);
      const form = same && ok(c.panel.form) ? c.panel.form : n.panel.form;
      const sz = sizeFor({ ...n, sizes: c.sizes }, form, c.panel.o);
      const ownIcon = keep && c.icon && c.icon !== (FN[c.fn].icDef || FN[c.fn].ic);
      const nc = {
        ...c,
        ...extra,
        memo,
        prevFn: c.fn,
        fn,
        src: o.dsrc || c.src,
        icon: ownIcon ? c.icon : n.icon,
        name: keep ? c.name : '',
        cmds: n.cmds,
        vals: undefined,
        opts: undefined,
        keys: undefined,
        info: n.info,
        seq: n.seq,
        brand: n.brand,
        sendBy: n.sendBy,
        presets: n.presets,
        progs: n.progs,
        look: { ...c.look, show: keep ? c.look.show : n.look.show },
        panel: { ...c.panel, form },
        plan: { ...c.plan, form: formsOf(fn).some(x => x[0] === c.plan.form) ? c.plan.form : n.plan.form },
        grid: form === c.panel.form ? c.grid : { ...c.grid, w: Math.min(cv.cols, sz.w), h: sz.h, y: -1 },
      };
      return {
        controls: packGrid(
          o.controls.map(x => (x.id === c.id ? nc : x)),
          cv.cols,
        ),
        ctlVal: { ...o.ctlVal, ...valsFor([nc]) },
      };
    });
  };
  const cancelNew = () => {
    if (sel && s.dnew === sel.id)
      set(o => ({
        controls: o.controls.filter(x => x.id !== o.dnew),
        dsel: '',
        dnew: '',
        dstep: '',
        dsnap: null,
        dleave: null,
      }));
    else set({ dnew: '', dstep: '', dsnap: null, dleave: null });
  };

  const catalogue = c => {
    const bNow = c ? baseOf(c) : '';
    const at =
      s.dcatFor === (c ? c.id : 'new') && CAT_TABS.some(t => t[0] === s.dcat) ? s.dcat : c ? baseDef(bNow)[1] : 'btns';
    const countB = b => s.controls.filter(x => baseOf(x) === b).length;
    const pickBase = b => {
      if (c && bNow === b) return;
      const d = baseDef(b);
      pickFn(d[4], d[5] || {});
    };
    return html`<div className="col" style=${{ gap: 8 }}>
      ${c && html`<div className="nowline"><span className="sub">${T('Ahora es', 'Now it is')}</span><span className="tile g"><${Ic} n=${baseDef(bNow)[3]} s=${15} /></span><b className="ell">${T(...baseDef(bNow)[2])}</b>${!FN[c.fn].custom && !SPEC_FN[c.fn] && bNow !== 'window' ? html`<span className="kchip" title=${T('Lo que hace: se cambia en «Qué hace»', 'What it does: changed in «What it does»')}>${T(...FN[c.fn].n)}</span>` : null}</div>`}
      <div className=${cx('fntabs', CAT_TABS.length > 4 ? 'five' : 'four')}>${CAT_TABS.map(([k, l, i]) => html`<button key=${k} type="button" className=${cx('fntab', at === k && 'on')} onClick=${() => set({ dcat: k, dcatFor: c ? c.id : 'new' })}><${Ic} n=${i} s=${17} /><span>${T(...l)}</span></button>`)}</div>
      <div className="gtiles three">${BASES.filter(b => b[1] === at).map(b => html`<button key=${b[0]} type="button" className=${cx('gtile cat', bNow === b[0] && 'on')} onClick=${() => pickBase(b[0])} title=${T(...b[2])}><${Ic} n=${b[3]} s=${18} /><span>${T(...b[2])}</span>${countB(b[0]) ? html`<i className="cnt" title=${T('Ya hay en este control', 'Already in this control')}>${countB(b[0])}</i>` : null}</button>`)}</div>
    </div>`;
  };

  const symbolRows = c => {
    const f = FN[c.fn],
      b = baseOf(c);
    if (isGroup(c)) {
      const ks = keysOf(c),
        setKeys = nk => up(c.id, { keys: nk });
      const named = k => !!(ICONS[k.ic] || (k.ic && k.ic[0] === '#'));
      return html`<span className="mini">${T('Botones del grupo', 'Keys of the group')}</span><div className="namelist">${ks.map((k, i) => html`<div key=${i} className="keyrow"><span className="stn">${i + 1}</span>${k.ic && k.ic[0] === '#' ? html`<${ColorBtn} value=${k.ic} onChange=${v => setKeys(ks.map((q, j) => (j === i ? { ...q, ic: v || q.ic } : q)))} label=${T('Color', 'Colour')} />` : html`<${IconPick} value=${ICONS[k.ic] ? k.ic : ''} none=${true} onChange=${v => setKeys(ks.map((q, j) => (j === i ? { ...q, ic: v || q.lb || cmdLabel(q.cmd || '') || String(j + 1) } : q)))} />`}<input className="tx" value=${named(k) ? (k.lb ?? cmdLabel(k.cmd || '')) : k.ic} placeholder=${T('Nombre o texto', 'Name or text')} onChange=${e => setKeys(ks.map((q, j) => (j === i ? (named(q) ? { ...q, lb: e.target.value } : { ...q, ic: e.target.value, lb: e.target.value }) : q)))} aria-label=${T('Nombre', 'Name')} /><button type="button" className="ib sm" disabled=${ks.length <= 1} onClick=${() => setKeys(ks.filter((q, j) => j !== i))} title=${T('Quitar', 'Remove')}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}${ks.length < 12 && html`<button type="button" className="lnk" onClick=${() => setKeys([...ks, { ic: 'push', cmd: '' }])}>+ ${T('Agregar botón', 'Add key')}</button>`}</div>`;
    }
    if (f.k === 'options') {
      const OL = optList(c),
        setO = (i, patch) => up(c.id, x => ({ opts: optsOwn(x).map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
      return html`<${Row} icon="eye" label=${T('Qué se ve', 'What shows')} wide><${Tiles} options=${[
        ['', T('Según el espacio', 'As it fits'), 'auto'],
        ['icon', T('Sólo símbolo', 'Symbol only'), 'circle'],
        ['text', T('Sólo texto', 'Text only'), 'text'],
        ['iconText', T('Símbolo y texto', 'Symbol and text'), 'showIv'],
      ]} value=${c.look.show || ''} onChange=${v => upK(c.id, 'look', { show: v })} label=${T('Qué se ve', 'What shows')} /><//><span className="mini">${T('Opciones', 'Options')}</span><div className="namelist">${OL.map((o, i) => html`<div key=${i} className="optlook"><${IconPick} value=${o.ic} none=${true} onChange=${v => setO(i, { icon: v })} /><span className="ell">${T(...o.lb)}</span><${ColorBtn} value=${o.color} allowDefault=${true} defaultLabel=${T('Del estilo', 'From the style')} onChange=${v => setO(i, { color: v })} label=${T('Color al estar elegida', 'Colour while chosen')} align="right" /><${AnimPick} value=${o.an} icon=${o.ic} onChange=${v => setO(i, { an: v })} /></div>`)}</div>`;
    }
    if (b === 'lcd') return html`<${LcdTint24} c=${c} up=${up} />`;
    if (f.k === 'info' || b === 'window') return null;
    const animRow = html`<${Row} icon="sparkle" label=${T('Animación del símbolo', 'Symbol animation')} wide><span className="row" style=${{ gap: 6, alignItems: 'center' }}><${AnimPick} value=${c.look.symAnim} icon=${c.icon || f.ic} onChange=${v => upK(c.id, 'look', { symAnim: v })} />${
      c.look.symAnim && f.k !== 'action'
        ? html`<${Seg} small=${true} value=${c.look.symWhen || 'on'} options=${[
            ['on', T('Al estar prendido', 'While on')],
            ['always', T('Siempre', 'Always')],
          ]} onChange=${v => upK(c.id, 'look', { symWhen: v })} label=${T('Cuándo', 'When')} />`
        : null
    }</span><//>`;
    return html`${animRow}<${Row} icon="shape" label=${T('Símbolo', 'Symbol')} wide><span className="row" style=${{ gap: 6, alignItems: 'center' }}><${IconPick} value=${c.icon || f.ic} onChange=${v => up(c.id, { icon: v })} />${f.k === 'toggle' && html`<span className="sub">${T('prendido', 'on')}</span><${IconPick} value=${c.iconOn || f.icOn || c.icon || f.ic} onChange=${v => up(c.id, { iconOn: v })} />`}</span><//>`;
  };

  const stepBody = (c, id) => {
    if (id === 'what') return catalogue(c);
    const f = def(c),
      P = c.panel,
      isNum = f.k === 'value' || f.k === 'rel';
    const viaHA = s.via === 'ha' && !FN[c.fn].custom;
    const steps = stepsOf(c.fn, c);
    const stateNow = () =>
      Object.fromEntries(
        ['power', 'acMode', 'temp', 'acFan', 'vane', 'eco']
          .map(fn => [fn, s.controls.find(x => x.fn === fn)])
          .filter(([, k]) => k)
          .map(([fn, k]) => [
            fn,
            s.ctlVal[k.id] ?? (FN[fn].k === 'options' ? 0 : FN[fn].k === 'toggle' ? false : FN[fn].def),
          ]),
      );
    if (id === 'form')
      return html`
      <${Row} icon="shape" label=${T('Forma', 'Form')} wide><${Drop23} wide value=${P.form} groups=${[[null, formsOf(c.fn, c).map(([v, l, i]) => [v, i, T(...l), undefined, false, v === 'cycle' && s.via !== 'ha' ? '!' : undefined])]]} onChange=${v => reshape(c.id, { form: v })} label=${T('Forma', 'Form')} /><//>
      ${P.form === 'cycle' && s.via !== 'ha' && html`<div className="irwarn"><${Ic} n="warn" s=${16} w=${2} /><span>${T('Por infrarrojo o radio, un botón que pasa al siguiente esconde las opciones y, si una señal se pierde, muestra otra.', 'Over infrared or radio, a cycling button hides the options and, if a signal is lost, shows the wrong one.')}</span><button type="button" className="btn" onClick=${() => reshape(c.id, { form: 'segment' })}><${Ic} n="segIc" s=${14} />${T('Segmentos', 'Segments')}</button></div>`}
      ${
        ORIENT.includes(P.form) &&
        html`<${Row} icon="sync" label=${T('Orientación', 'Orientation')} wide><${Tiles} options=${[
          ['h', T('Horizontal', 'Horizontal'), 'horiz'],
          ['v', T('Vertical', 'Vertical'), 'vert'],
        ]} value=${P.o} onChange=${v => reshape(c.id, { o: v })} label=${T('Orientación', 'Orientation')} /><//>`
      }
      ${P.form === 'window' && html`<${WinRows24} v=${winOf24(c)} withRead=${true} onChange=${p => up(c.id, p)} />`}
      <${Row} icon="resize" label=${T('Tamaño', 'Size')}><span className="sizeread" title=${T('Se cambia arrastrando la esquina naranja del control', 'Change it by dragging the control’s orange corner')}>${c.grid.w} × ${c.grid.h}</span><button type="button" className="ib sm" onClick=${() =>
        commit(o => ({
          controls: o.controls.map(x => {
            if (x.id !== c.id) return x;
            const [w, h] = gridSize(x.panel.form, x.panel.o, countOf(x));
            return {
              ...x,
              grid: { ...x.grid, w: Math.min(cv.cols, w), h },
              sizes: { ...(x.sizes || {}), [sizeKey(x.panel.form, x.panel.o)]: undefined },
            };
          }),
        }))} title=${T('Volver al tamaño habitual de esta forma', 'Back to this form’s usual size')}><${Ic} n="reset" s=${15} /></button><//>
      ${CAN_SWIPE.includes(P.form) && html`<${Row} icon=${P.o === 'v' && ORIENT.includes(P.form) ? 'swipeV' : 'swipeH'} label=${T('Deslizar para cambiar', 'Swipe to change')}><span className="sub">${P.o === 'v' && ORIENT.includes(P.form) ? '↕' : '↔'}</span><${Tog} on=${ALWAYS_SWIPE.includes(P.form) || c.g.swipe} disabled=${ALWAYS_SWIPE.includes(P.form)} onChange=${v => upK(c.id, 'g', { swipe: v })} label=${ALWAYS_SWIPE.includes(P.form) ? T('Esta forma siempre se desliza', 'This form always swipes') : T('Deslizar para cambiar', 'Swipe to change')} /><//>`}`;
    if (id === 'look')
      return html`
      ${symbolRows(c)}
      <${Row} icon="palette" label=${T('Estilo', 'Style')} wide><${StylePick} value=${P.style || ''} inherit=${true} inheritLabel=${T('Como el control', 'As the control')} onChange=${v => upK(c.id, 'panel', { style: v })} /><//>
      ${
        (f.k === 'toggle' || f.k === 'action') &&
        html`<${Row} icon="eye" label=${T('Qué se ve', 'What shows')} wide><${Tiles} options=${[
          ['', T('Según la forma', 'By form'), 'auto'],
          ['icon', T('Sólo ícono', 'Icon only'), 'circle'],
          ['text', T('Sólo texto', 'Text only'), 'text'],
          ['iconText', T('Ícono y texto', 'Icon and text'), 'showIv'],
        ]} value=${c.look.show || ''} onChange=${v => upK(c.id, 'look', { show: v })} label=${T('Qué se ve', 'What shows')} /><//>`
      }
      <${Row} icon="fill" label=${T('Colores', 'Colours')} wide><div className="colgrid">${[
        ['bg', 'fill', T('Fondo', 'Background')],
        ['fg', 'textColour', T('Letra e ícono', 'Text and icon')],
        ['border', 'borderIc', T('Borde', 'Border')],
        ['active', 'bulb', T('Al estar activo', 'When active')],
      ].map(
        ([k, ic, lb]) =>
          html`<span key=${k} className="cg" title=${lb}><${Ic} n=${ic} s=${14} /><${ColorBtn} value=${c.look[k] || ''} allowDefault=${true} defaultLabel=${T('Del estilo', 'From the style')} onChange=${v => upK(c.id, 'look', { [k]: v })} label=${lb} align=${k === 'active' || k === 'border' ? 'right' : ''} /></span>`,
      )}</div><//>
      <${Row} icon="textSize" label=${T('Letra', 'Text')}><input type="range" min="9" max="26" value=${c.look.fontSize || 14} onChange=${e => upK(c.id, 'look', { fontSize: +e.target.value })} aria-label=${T('Tamaño de letra', 'Text size')} /><span className="out">${c.look.fontSize || 14}</span><//>
      <${Row} icon="bold" label=${T('Grosor', 'Weight')} wide><${WeightPick} value=${c.look.weight || 600} onChange=${v => upK(c.id, 'look', { weight: v })} /><//>
      <${Row} icon="resize" label=${T('Ícono', 'Icon')}><input type="range" min="12" max="34" value=${c.look.iconSize || 20} onChange=${e => upK(c.id, 'look', { iconSize: +e.target.value })} aria-label=${T('Tamaño del ícono', 'Icon size')} /><span className="out">${c.look.iconSize || 20}</span><//>
      <${Row} icon="corners" label=${T('Esquinas', 'Corners')}><input type="range" min="0" max="40" value=${c.look.rad === 999 ? 40 : (c.look.rad ?? 14)} onChange=${e => upK(c.id, 'look', { rad: +e.target.value >= 40 ? 999 : +e.target.value })} aria-label=${T('Esquinas', 'Corners')} /><span className="out">${c.look.rad === 999 ? T('píldora', 'pill') : (c.look.rad ?? T('estilo', 'style'))}</span><//>
      <${Row} icon="layers" label=${T('Relieve', 'Relief')} wide><${Tiles} options=${[
        ['raised', T('Con relieve', 'Raised'), 'relRaised'],
        ['flat', T('Liso', 'Flat'), 'relFlat'],
        ['outline', T('Contorno', 'Outline'), 'relOutline'],
      ]} value=${c.look.relief || 'raised'} onChange=${v => upK(c.id, 'look', { relief: v })} label=${T('Relieve', 'Relief')} /><//>
      <${Row} icon="tap" label=${T('Al tocar', 'On tap')} wide><${Tiles} options=${[
        ['style', T('Como el estilo', 'As the style'), 'auto'],
        ['sink', T('Se hunde', 'Sinks'), 'arrowDown'],
        ['flash', T('Destello', 'Flash'), 'flash'],
        ['bounce', T('Rebote', 'Bounce'), 'sync'],
        ['none', T('Nada', 'Nothing'), 'nothing'],
      ]} value=${c.look.anim || 'style'} onChange=${v => upK(c.id, 'look', { anim: v })} label=${T('Al tocar', 'On tap')} /><//>
      <div className="row" style=${{ justifyContent: 'flex-end' }}><button type="button" className="ib sm" onClick=${() => up(c.id, { look: { show: c.look.show, anim: 'style' } })} title=${T('Volver todo al estilo', 'Back to the style')}><${Ic} n="reset" s=${15} /></button></div>`;
    if (id === 'does' && SPEC24(c))
      return html`<${SpecDoes24} c=${c} s=${s} up=${up} say=${say} viaHA=${viaHA} pickFn=${pickFn} kind=${S.kind} />`;
    if (id === 'does')
      return html`
      ${(() => {
        const b = baseOf(c),
          kd = (c.src && s.links ? (s.links.find(l => l.id === c.src) || {}).kind : null) || S.kind;
        const list = (BIND[kd] || {})[b];
        const stateful =
          s.via === 'ha' || s.remote === W('Disenador.fullStateRemote', null) || String(c.src || '').startsWith('ha:');
        if (!list || !stateful) return null;
        return html`<${Row} icon="link" label=${T('Qué controla', 'What it controls')} wide><div className="chipwrap">${[
          ...list,
          FREE_FN[b],
        ].map(
          fn =>
            html`<button key=${fn} type="button" className=${cx('chip', c.fn === fn && 'on')} onClick=${() => {
              if (c.fn !== fn) pickFn(fn, {}, true);
            }}>${fn === FREE_FN[b] ? T('Nada: sólo envía', 'Nothing: just sends') : T(...FN[fn].n)}</button>`,
        )}</div><//>`;
      })()}
      ${s.links && html`<${Row} icon="remote" label=${T('De qué control', 'From which control')} wide><${Seg} value=${c.src || s.links[0].id} options=${s.links.map(l => [l.id, T(...l.name)])} onChange=${v => up(c.id, { src: v })} label=${T('De qué control', 'From which control')} /><//>`}
      ${
        isNum &&
        html`
        <${Row} icon="number" label=${T('Valores', 'Values')} wide><${Seg} value=${f.k === 'rel' ? 'rel' : c.vals?.mode || 'num'} options=${[
          ['num', T('Números', 'Numbers')],
          ['names', T('Nombres', 'Names')],
          ['rel', T('Sube y baja', 'Up / down')],
        ]} onChange=${v => (v === 'rel' ? f.k !== 'rel' && pickFn('cUpDown', {}, true) : f.k === 'rel' ? pickFn(c.prevFn && FN[c.prevFn] && FN[c.prevFn].k !== 'rel' ? c.prevFn : 'cValue', {}, true) : up(c.id, x => ({ vals: v === 'names' ? { mode: 'names', names: [T('Baja', 'Low'), T('Media', 'Mid'), T('Alta', 'High')], wrap: x.vals?.wrap } : { mode: 'num', min: FN[x.fn].min, max: FN[x.fn].max, step: FN[x.fn].step, unit: FN[x.fn].u, wrap: x.vals?.wrap } })))} label=${T('Valores', 'Values')} /><//>
        ${f.k === 'rel' ? null : (c.vals?.mode || 'num') === 'num' ? html`<${Range22} f=${f} onSet=${p => upK(c.id, 'vals', { mode: 'num', min: f.min, max: f.max, step: f.step, unit: f.u, ...p })} />` : html`<div className="namelist">${c.vals.names.map((nm, i) => html`<div key=${i} className="optrow2"><span className="stn">${i + 1}</span><input className="tx" value=${nm} onChange=${e => up(c.id, x => ({ vals: { ...x.vals, names: x.vals.names.map((q, j) => (j === i ? e.target.value : q)) } }))} /><button type="button" className="ib sm" disabled=${c.vals.names.length <= 2} onClick=${() => up(c.id, x => ({ vals: { ...x.vals, names: x.vals.names.filter((q, j) => j !== i) } }))} title=${T('Quitar', 'Remove')}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}${c.vals.names.length < 24 && html`<button type="button" className="lnk" onClick=${() => up(c.id, x => ({ vals: { ...x.vals, names: [...x.vals.names, T('Nuevo', 'New')] } }))}>+ ${T('Agregar valor', 'Add value')}</button>`}</div>`}
        ${
          f.k !== 'rel' &&
          html`<${Row} icon="loop" label=${T('Al llegar al final', 'At the end')} wide><${Seg} value=${c.vals?.wrap ? 'wrap' : 'stop'} options=${[
            ['stop', T('Se queda', 'Stays')],
            ['wrap', T('Vuelve al inicio', 'Wraps')],
          ]} onChange=${v => up(c.id, x => ({ vals: { ...(x.vals || { mode: 'num', min: FN[x.fn].min, max: FN[x.fn].max, step: FN[x.fn].step, unit: FN[x.fn].u }), wrap: v === 'wrap' } }))} label=${T('Al llegar al final', 'At the end')} /><//>`
        }
        ${
          !viaHA &&
          html`<${Row} icon="remote" label=${T('Botones del control', 'Remote buttons')} wide><${Tiles} options=${[
            ['updown', T('Uno para subir y otro para bajar', 'One up, one down'), 'pm'],
            ['advance', T('Un solo botón que pasa al siguiente', 'One button that cycles'), 'loop', '!'],
            ['level', T('Un botón para cada valor', 'One button per value'), 'stepsIc'],
          ]} value=${c.sendBy || 'updown'} onChange=${v => up(c.id, x => ({ sendBy: v, cmds: v === 'updown' ? (FN[x.fn].cmd || ['', '']).slice(0, 2) : v === 'advance' ? [FN[x.fn].cmd?.[0] || ''] : stepsOf(x.fn, { ...x, sendBy: 'level' }).map(() => '') }))} label=${T('Botones del control', 'Remote buttons')} /><//>`
        }
      `
      }
      ${
        f.k === 'options' &&
        html`<${Row} icon="listSel" label=${T('Se elige', 'Pick')} wide><${Seg} value=${(c.multi ?? f.multi) ? 'many' : 'one'} options=${[
          ['one', T('Una', 'One')],
          ['many', T('Varias a la vez', 'Several at once')],
        ]} onChange=${v => up(c.id, { multi: v === 'many' })} label=${T('Se elige', 'Pick')} /><//>`
      }
      ${f.k === 'options' && html`<span className="mini">${T('Opciones', 'Options')}</span><div className="namelist">${(c.opts || optsOf(f).map(o => ({ label: T(...o[2]), icon: o[1] }))).map((o, i, arr) => html`<div key=${i} className="optrow3"><${IconPick} value=${o.icon} none=${true} onChange=${n => up(c.id, () => ({ opts: arr.map((q, j) => (j === i ? { ...q, icon: n } : q)) }))} /><input className="tx" value=${o.label} onChange=${e => up(c.id, () => ({ opts: arr.map((q, j) => (j === i ? { ...q, label: e.target.value } : q)) }))} />${viaHA ? html`<span></span>` : html`<${CmdSelect} s=${s} value=${(c.cmds || [])[i]} label=${o.label} onChange=${v => up(c.id, x => ({ cmds: arr.map((q, j) => (j === i ? v : (x.cmds || [])[j] || '')) }))} />`}<button type="button" className="ib sm" disabled=${arr.length <= 2} onClick=${() => up(c.id, x => ({ opts: arr.filter((q, j) => j !== i), cmds: (x.cmds || []).filter((q, j) => j !== i) }))} title=${T('Quitar', 'Remove')}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}${(c.opts || optsOf(f)).length < 8 && html`<button type="button" className="lnk" onClick=${() => up(c.id, x => ({ opts: [...(x.opts || optsOf(f).map(o => ({ label: T(...o[2]), icon: o[1] }))), { label: T('Opción', 'Option'), icon: '' }] }))}>+ ${T('Agregar opción', 'Add option')}</button>`}</div>`}
      ${FN[c.fn].sub === 'presets' && html`<span className="mini">${T('Programas', 'Presets')}</span><div className="namelist">${(c.presets || []).map((pg, i, arr) => html`<div key=${i} className="optrow3 pst"><${IconPick} value=${pg.ic} onChange=${n => up(c.id, () => ({ presets: arr.map((q, j) => (j === i ? { ...q, ic: n } : q)) }))} /><span className="col" style=${{ minWidth: 0, gap: 2 }}><input className="tx" value=${Array.isArray(pg.n) ? T(...pg.n) : pg.n} onChange=${e => up(c.id, () => ({ presets: arr.map((q, j) => (j === i ? { ...q, n: e.target.value } : q)) }))} aria-label=${T('Nombre', 'Name')} /><span className="sub ell">${presetSummary(pg)}</span></span><button type="button" className="ib sm" onClick=${() => up(c.id, () => ({ presets: arr.map((q, j) => (j === i ? { ...q, st: stateNow() } : q)) }))} title=${T('Guardar en este programa lo que tiene el control ahora', 'Save what the control has now into this preset')}><${Ic} n="download" s=${15} /></button><button type="button" className="ib sm" disabled=${arr.length <= 1} onClick=${() => up(c.id, () => ({ presets: arr.filter((q, j) => j !== i) }))} title=${T('Quitar', 'Remove')}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}${(c.presets || []).length < 6 && html`<button type="button" className="lnk" onClick=${() => up(c.id, x => ({ presets: [...(x.presets || []), { n: T('Nuevo', 'New'), ic: 'star', st: stateNow() }] }))}>+ ${T('Agregar programa con el estado actual', 'Add a preset with the current state')}</button>`}</div>`}
      ${FN[c.fn].sub === 'seq' && html`<span className="mini">${T('Pasos, en orden', 'Steps, in order')}</span><div className="namelist">${(c.seq || []).map((st0, i) => html`<div key=${i} className="optrow2 seq"><span className="stn">${i + 1}</span>${st0.wait != null ? html`<label className="xy"><${Ic} n="clock" s=${14} /><input className="tx n" type="number" step="100" value=${st0.wait} onChange=${e => up(c.id, x => ({ seq: x.seq.map((q, j) => (j === i ? { wait: +e.target.value } : q)) }))} />ms</label>` : html`<div className="row" style=${{ gap: 4 }}><${CmdSelect} s=${s} value=${st0.cmd} label=${T('Botón', 'Button')} onChange=${v => up(c.id, x => ({ seq: x.seq.map((q, j) => (j === i ? { ...q, cmd: v } : q)) }))} /><input className="tx n" style=${{ width: 50 }} type="number" min="1" max="20" value=${st0.times || 1} title=${T('Veces', 'Times')} onChange=${e => up(c.id, x => ({ seq: x.seq.map((q, j) => (j === i ? { ...q, times: +e.target.value } : q)) }))} /></div>`}<button type="button" className="ib sm" onClick=${() => up(c.id, x => ({ seq: x.seq.filter((q, j) => j !== i) }))}><${Ic} n="close" s=${14} w=${2} /></button></div>`)}<div className="row" style=${{ gap: 12 }}><button type="button" className="lnk" onClick=${() => up(c.id, x => ({ seq: [...(x.seq || []), { cmd: '' }] }))}>+ ${T('Botón', 'Button')}</button><button type="button" className="lnk" onClick=${() => up(c.id, x => ({ seq: [...(x.seq || []), { wait: 500 }] }))}>+ ${T('Pausa', 'Pause')}</button></div></div>`}
      ${FN[c.fn].sub === 'brand' && html`<div className="brandrow">${BRANDS.map(b => html`<button key=${b[0]} type="button" className=${cx('brandb', c.brand === b[0] && 'on')} style=${{ background: b[2] }} onClick=${() => up(c.id, { brand: b[0] })} title=${T(...b[1])}>${b[3]}</button>`)}</div>`}
      ${
        f.k === 'info' &&
        FN[c.fn].sub !== 'sep' &&
        (FN[c.fn].sub === 'title'
          ? html`<${Row} icon="text" label=${T('Texto', 'Text')} wide><input className="tx" value=${c.info?.text || ''} placeholder=${T('Título', 'Title')} onChange=${e => upK(c.id, 'info', { text: e.target.value })} /><//>`
          : html`
        <${Row} icon="db" label=${T('Lectura', 'Reading')} wide><select className="sel" value=${c.info?.src || firstReadKey('num')} onChange=${e => upK(c.id, 'info', { src: e.target.value })}>${Object.keys(READ).map(k => html`<option key=${k} value=${k}>${T(...READ[k].src)}</option>`)}</select><//>
        ${
          FN[c.fn].sub === 'graph' &&
          html`<${Row} icon="clock" label=${T('Período', 'Period')} wide><${Seg} value=${c.info?.period || '24h'} options=${[
            ['1h', '1 h'],
            ['24h', '24 h'],
            ['7d', T('7 días', '7 days')],
            ['30d', T('30 días', '30 days')],
          ]} onChange=${v => upK(c.id, 'info', { period: v })} label=${T('Período', 'Period')} /><//><${Row} icon="gauge" label=${T('Escala', 'Scale')} wide><${Seg} value=${c.info?.scale || 'auto'} options=${[
            ['auto', T('Automática', 'Automatic')],
            ['fixed', T('Fija', 'Fixed')],
            ['log', T('Logarítmica', 'Logarithmic')],
          ]} onChange=${v => upK(c.id, 'info', { scale: v })} label=${T('Escala', 'Scale')} /><//><${Row} icon="number" label=${T('Precisión', 'Precision')} wide><${Seg} value=${c.info?.prec || 'd1'} options=${[
            ['d0', '0'],
            ['d1', '0,0'],
            ['d2', '0,00'],
            ['sig', T('3 cifras', '3 digits')],
          ]} onChange=${v => upK(c.id, 'info', { prec: v })} label=${T('Precisión', 'Precision')} /><//>`
        }`)
      }
      ${
        (f.k === 'toggle' || f.k === 'action') &&
        !FN[c.fn].sub &&
        (viaHA
          ? html`<${HaCmds22} s=${s} c=${c} up=${up} slots=${f.k === 'toggle' ? [T('Para prender', 'To turn on'), T('Para apagar', 'To turn off')] : [T('Envía', 'Sends')]} onTry=${(lb, svc) => say(c, svc)} />`
          : html`<div className="cmdbox">${(f.k === 'toggle'
              ? [T('Para prender', 'To turn on'), T('Para apagar', 'To turn off')]
              : [T('Envía', 'Sends')]
            ).map(
              (lb, i) =>
                html`<div key=${i} className="cmdrow"><span className="stn">${lb}</span><${CmdSelect} s=${s} value=${(c.cmds || [])[i] || ''} label=${lb} onChange=${v =>
                  up(c.id, x => {
                    const a = [...(x.cmds || [])];
                    a[i] = v;
                    const sug = CMD_ICON[v],
                      dIc = FN[x.fn].icDef || FN[x.fn].ic,
                      prev = (x.cmds || [])[0];
                    return {
                      cmds: a,
                      ...(i === 0 && FN[x.fn].k === 'action'
                        ? {
                            name: !x.name || x.name === cmdLabel(prev || '') ? cmdLabel(v) : x.name,
                            icon: sug && (!x.icon || x.icon === dIc || x.icon === CMD_ICON[prev]) ? sug : x.icon,
                          }
                        : {}),
                    };
                  })} /></div>`,
            )}</div>`)
      }
      ${isGroup(c) && !viaHA && html`<div className="cmdbox">${keysOf(c).map((k, i, ks) => html`<div key=${i} className="cmdrow"><span className="stn">${k.ic && ICONS[k.ic] ? html`<${Ic} n=${k.ic} s=${14} />` : k.ic && k.ic[0] === '#' ? html`<i className="swdot" style=${{ background: k.ic, width: 14, height: 14 }}></i>` : k.ic}</span><${CmdSelect} s=${s} value=${k.cmd} label=${k.lb || String(i + 1)} onChange=${v => up(c.id, { keys: ks.map((q, j) => (j === i ? { ...q, cmd: v } : q)) })} /></div>`)}</div>`}
      ${
        (isNum || FN[c.fn].sub === 'brand') &&
        !viaHA &&
        html`<div className="cmdbox">${(isNum ? steps : f.k === 'pad' ? stepsOf(c.fn) : [T('Envía', 'Sends')]).map(
          (lb, i) =>
            html`<div key=${i} className="cmdrow"><span className="stn">${lb}</span><${CmdSelect} s=${s} value=${(c.cmds || [])[i]} label=${lb} onChange=${v =>
              up(c.id, x => {
                const a = [...(x.cmds || [])];
                a[i] = v;
                return { cmds: a };
              })} /></div>`,
        )}</div>`
      }
      ${(isNum || (f.k === 'pad' && FN[c.fn].sub !== 'presets')) && viaHA && html`<${HaCmds22} s=${s} c=${c} up=${up} slots=${isNum ? steps : stepsOf(c.fn)} onTry=${(lb, svc) => say(c, svc)} />`}
      ${!viaHA && cyclicOf(c) && html`<div className="irwarn"><${Ic} n="loop" s=${16} w=${2} /><span>${T('El control real tiene un solo botón para todo: para llegar a una opción lo aprieta varias veces seguidas.', 'The real remote has one button for everything: to reach an option it presses it several times in a row.')}</span>${!['sound', 'both'].includes(confirmOf(s, c, (c.cmds || [])[0])) && html`<button type="button" className="btn" onClick=${() => up(c.id, { confirm: 'sound' })}><${Ic} n="ear" s=${14} />${T('Contar pitidos', 'Count beeps')}</button>`}</div>`}
      ${f.k !== 'info' && html`<${Confirm22} s=${s} c=${c} up=${up} viaHA=${viaHA} />`}`;
    if (id === 'gest')
      return html`
      ${CAN_SWIPE.includes(P.form) && html`<${Row} icon=${P.o === 'v' && ORIENT.includes(P.form) ? 'swipeV' : 'swipeH'} label=${T('Deslizar para cambiar', 'Swipe to change')}><span className="sub">${P.o === 'v' && ORIENT.includes(P.form) ? '↕' : '↔'}</span><${Tog} on=${ALWAYS_SWIPE.includes(P.form) || c.g.swipe} disabled=${ALWAYS_SWIPE.includes(P.form)} onChange=${v => upK(c.id, 'g', { swipe: v })} label=${ALWAYS_SWIPE.includes(P.form) ? T('Esta forma siempre se desliza', 'This form always swipes') : T('Deslizar para cambiar', 'Swipe to change')} /><//>`}
      ${
        CAN_SWIPE.includes(P.form) &&
        (ALWAYS_SWIPE.includes(P.form) || c.g.swipe) &&
        html`<${Row} icon="gauge" label=${T('Sensibilidad', 'Sensitivity')} wide><${Seg} value=${c.g.sens} options=${[
          ['s', T('Suave', 'Gentle')],
          ['m', T('Normal', 'Normal')],
          ['r', T('Rápida', 'Fast')],
        ]} onChange=${v => upK(c.id, 'g', { sens: v })} label=${T('Sensibilidad', 'Sensitivity')} /><//>`
      }
      ${isNum && !c.vals && (FN[c.fn].steps || []).length > 1 && html`<${Row} icon="stepsIc" label=${T('Paso', 'Step')} wide><${Seg} value=${c.g.step} options=${FN[c.fn].steps.map(x => [x, String(x).replace('.', LANG === 'es' ? ',' : '.') + (f.u === '°' ? '°' : f.u === '%' ? ' %' : f.u ? ' ' + f.u : '')])} onChange=${v => upK(c.id, 'g', { step: v })} label=${T('Paso', 'Step')} /><//>`}
      <${Row} icon="hold" label=${T('Mantener apretado', 'Hold')} wide><${Tiles} options=${[
        ['none', T('Nada', 'Nothing'), 'nothing'],
        ['repeat', T('Repite mientras lo mantenés', 'Repeats while held'), 'loop'],
        ['other', T('Envía otro botón', 'Sends another button'), 'send'],
        ['open', T('Abre el control completo', 'Opens the full control'), 'fullControl'],
      ]} value=${c.g.hold} onChange=${v => upK(c.id, 'g', { hold: v })} label=${T('Mantener apretado', 'Hold')} /><//>
      ${c.g.hold === 'other' && html`<${Row} icon="send" label=${T('Botón al mantener', 'Button when held')} wide><${CmdSelect} s=${s} value=${c.g.holdCmd} label=${T('Botón al mantener', 'Button when held')} onChange=${v => upK(c.id, 'g', { holdCmd: v })} /><//>`}
      ${
        TAP_FORMS.includes(P.form) &&
        html`<${Row} icon="tap" label=${T('Tocar', 'Tap')} wide><${Tiles} options=${[
          ['power', T('Prende o apaga', 'Turns on or off'), 'power'],
          ['open', T('Abre el control completo', 'Opens the full control'), 'fullControl'],
          ['none', T('Nada', 'Nothing'), 'nothing'],
        ]} value=${c.g.tap} onChange=${v => upK(c.id, 'g', { tap: v })} label=${T('Tocar', 'Tap')} /><//>`
      }`;
    if (id === 'shows')
      return html`
      <div className="ctlprev mini">${html`<${Ctl} c=${c} v=${s.ctlVal[c.id]} onV=${u => set(o => ({ ctlVal: { ...o.ctlVal, [c.id]: typeof u === 'function' ? u(o.ctlVal[c.id]) : u } }))} place="panel" fit=${[Math.min(300, c.grid.w * 76), Math.min(170, c.grid.h * 76)]} st=${pickStyle(P.style, cv.style, s.symStyle)} ctx=${s} onSend=${t => say(c, t)} />`}</div>
      ${
        isNum &&
        P.form !== 'window' &&
        html`<${Row} icon="number" label=${T('En el medio', 'In the middle')} wide><${Tiles} options=${[
          ['value', T('El valor', 'The value'), 'number'],
          ['dots', T('Puntos', 'Dots'), 'dots'],
          ['text', T('Un texto tuyo', 'Your own text'), 'text'],
        ]} value=${c.disp.middle || 'value'} onChange=${v => upK(c.id, 'disp', { middle: v })} label=${T('En el medio', 'In the middle')} /><//>`
      }
      ${c.disp.middle === 'text' && html`<${Row} label=${T('Texto', 'Text')} wide><input className="tx" value=${c.disp.text || ''} onChange=${e => upK(c.id, 'disp', { text: e.target.value })} /><//>`}
      ${isNum && P.form !== 'window' && html`<${Row} icon="textSize" label=${T('Tamaño del valor', 'Value size')}><input type="range" min="10" max="34" value=${c.disp.valueSize || 18} onChange=${e => upK(c.id, 'disp', { valueSize: +e.target.value })} /><span className="out">${c.disp.valueSize || 18}</span><//>`}
      <${Row} icon="db" label=${T('Estado', 'State')} wide><${Tiles} options=${[
        [
          'sent',
          T('Lo último que se envió (el aparato no confirma)', 'The last thing sent (the device does not confirm)'),
          'send',
        ],
        ['sensor', T('Lo lee de un sensor que lo mide', 'Read from a sensor that measures it'), 'sensor'],
      ]} value=${c.disp.state || 'sent'} onChange=${v => upK(c.id, 'disp', { state: v })} label=${T('De dónde sale el estado', 'Where the state comes from')} /><//>
      ${c.disp.state === 'sensor' && html`<${Row} label=${T('Sensor', 'Sensor')} wide><select className="sel" value=${c.disp.sensor || firstReadKey('num')} onChange=${e => upK(c.id, 'disp', { sensor: e.target.value })}>${Object.keys(READ).map(k => html`<option key=${k} value=${k}>${T(...READ[k].src)}</option>`)}</select><//>`}
      ${P.form === 'window' ? null : html`<${Row} icon="chart" label=${T('Gráfica detrás', 'Chart behind')}><span className="sub">${c.disp.chart?.on ? T(...(READ[c.disp.chart.src]?.n || ['', ''])) : ''}</span><${Tog} on=${!!c.disp.chart?.on} onChange=${v => upK(c.id, 'disp', { chart: { src: c.disp.chart?.src || firstReadKey('num'), period: c.disp.chart?.period || '24h', on: v } })} label=${T('Gráfica detrás', 'Chart behind')} /><//>`}
      ${
        P.form !== 'window' &&
        c.disp.chart?.on &&
        html`<${Row} label=${T('Lectura', 'Reading')} wide><div className="row" style=${{ gap: 6 }}><select className="sel" value=${c.disp.chart.src} onChange=${e => upK(c.id, 'disp', { chart: { ...c.disp.chart, src: e.target.value } })}>${Object.keys(
          READ,
        )
          .filter(k => READ[k].kind === 'num')
          .map(
            k => html`<option key=${k} value=${k}>${T(...READ[k].n)}</option>`,
          )}</select><${Seg} small=${true} value=${c.disp.chart.period} options=${[
          ['1h', '1 h'],
          ['24h', '24 h'],
          ['7d', '7 d'],
        ]} onChange=${v => upK(c.id, 'disp', { chart: { ...c.disp.chart, period: v } })} label=${T('Período', 'Period')} /></div><//>`
      }`;
    if (id === 'plan')
      return html`<div className="r2 planline"><${Ic} n="planIc" s=${17} c="#5F6E66" /><span>${T('También al lado del símbolo', 'Also next to the symbol')}</span><${Tog} on=${c.plan.on} onChange=${v => upK(c.id, 'plan', { on: v })} label=${T('También en el plano', 'Also on the plan')} /><button type="button" className="ib sm" onClick=${() => {
        set(o => ({
          open: { ...o.open, controls: true },
          controls: o.controls.map(x => (x.id === c.id ? { ...x, open: true } : x)),
          flash: 'ct-' + c.id,
        }));
        if (typeof go === 'function') go('ficha');
      }} title=${T('Ubicarlo y darle forma en la ficha', 'Place it and shape it in the sheet')}><${Ic} n="chevRight" s=${15} w=${2} /></button></div>`;
    return null;
  };
  const stepSum = (c, id) => {
    const f = def(c),
      P = c.panel;
    const fm = formsOf(c.fn, c).find(x => x[0] === P.form);
    return {
      what: `${T(...baseDef(baseOf(c))[2])}${FN[c.fn].custom || SPEC_FN[c.fn] || baseOf(c) === 'window' ? '' : ' · ' + T(...FN[c.fn].n)}`,
      form: `${fm ? T(...fm[1]) : ''} · ${c.grid.w} × ${c.grid.h}`,
      look:
        T(...STYLES[pickStyle(P.style, cv.style, s.symStyle)].n) +
        (P.style ? '' : ' · ' + T('como el control', 'as the control')),
      does:
        specSum24(c, s) ||
        (s.via === 'ha' && !FN[c.fn].custom
          ? 'Home Assistant'
          : cmdsOf(c).map(cmdLabel).join(' · ') || T('Sin botones elegidos', 'No buttons chosen')) +
          (f.k !== 'info' && confirmOf(s, c, (c.cmds || [])[0]) !== 'none' ? ' · ✓' : ''),
      gest:
        (ALWAYS_SWIPE.includes(P.form) || (c.g.swipe && CAN_SWIPE.includes(P.form))
          ? T('Se desliza', 'Swipes') + ' · '
          : '') +
        T('mantener', 'hold') +
        ': ' +
        {
          none: T('nada', 'nothing'),
          repeat: T('repite', 'repeats'),
          open: T('control completo', 'full control'),
          other: T('otro botón', 'another button'),
        }[c.g.hold],
      shows:
        (c.disp.chart?.on ? T('con gráfica detrás', 'with a chart behind') + ' · ' : '') +
        (c.disp.state === 'sensor'
          ? T('estado de un sensor', 'state from a sensor')
          : T('estado: lo enviado', 'state: what was sent')),
      plan: c.plan.on ? T('Sí', 'Yes') : T('No', 'No'),
    }[id];
  };
  const stepper = c => {
    const ids = c ? stepsFor(c) : ['what'];
    const guide = pending || (c && s.dnew === c.id);
    const done = guide ? s.ddone || [] : ids;
    const open = s.dstep || '';
    const accept = id => {
      const i = ids.indexOf(id),
        nxt = ids[i + 1];
      acceptStep(id);
      set(o => ({
        ddone: guide ? [...new Set([...(o.ddone || []), id])] : o.ddone,
        dnew: guide && !nxt ? '' : o.dnew,
        dleave: null,
      }));
      if (guide && nxt) openStep(c, nxt);
      else set({ dstep: '' });
      if (!nxt && guide) setToast(T('Botón listo.', 'Button ready.'));
    };
    return html`<div className="steps">
      ${ids.map((id, i) => {
        const def0 = STEP_DEF.find(x => x[0] === id),
          isOpen = open === id,
          isDone = done.includes(id);
        const locked = guide && !isDone && !isOpen && ids.indexOf(id) > ids.findIndex(x => !done.includes(x));
        return html`<section key=${id} className=${cx('step', isOpen && 'open', isDone && 'done', locked && 'locked', stepDirty(id) && 'unsaved')}>
          <button type="button" className="step-h" disabled=${locked || (!c && id !== 'what')} onClick=${() => (isOpen ? set({ dstep: '' }) : c ? openStep(c, id) : set({ dstep: id }))} aria-expanded=${isOpen}>
            <span className="step-n">${isDone && !isOpen ? html`<${Ic} n="check" s=${13} w=${2.6} />` : i + 1}</span>
            <span className="col" style=${{ minWidth: 0 }}><b>${T(...(id === 'does' && c && FN[c.fn].k === 'info' ? ['Qué muestra', 'What it shows'] : def0[1]))}</b>${!isOpen && c && html`<span className="sub ell">${stepSum(c, id)}</span>`}</span>
            <span className="row" style=${{ gap: 6 }}>${stepDirty(id) && html`<i className="dirty" title=${T('Cambios sin aceptar', 'Unaccepted changes')}></i>`}<${Ic} n=${isOpen ? 'chevUp' : 'chevDown'} s=${16} w=${2} c="#6B7A72" /></span>
          </button>
          ${
            isOpen &&
            html`<div className="step-b">
            ${id === 'form' && html`<button type="button" className=${cx('hq', (s.dhelp || {}).form && 'on')} style=${{ alignSelf: 'flex-end' }} onClick=${() => set(o => ({ dhelp: { ...(o.dhelp || {}), form: !(o.dhelp || {}).form } }))} aria-label=${T('Ayuda', 'Help')} title=${T('Ayuda', 'Help')}><${Ic} n="help" s=${16} w=${2} /></button>`}
            ${id === 'form' && (s.dhelp || {}).form && html`<${HelpBox} text=${T('Las formas que aparecen dependen de qué clase de dato maneja el control:\n• Prender / apagar (dos estados): interruptor, botón que se ilumina, botón redondo o píldora.\n• Un número entre un mínimo y un máximo (temperatura, brillo, posición): píldora para deslizar, barras, − valor +, perilla y, si son 8 valores o menos, escalones.\n• Subir / bajar sin saber el número exacto (volumen o canal por infrarrojo): tecla doble, píldora, − valor + o dos botones.\n• Una lista de opciones (modo, entrada, escena): botones, un botón que pasa al siguiente, lista o desplegable.\n• Una sola orden (volver, inicio, turbo): botón redondo, cuadrado, píldora o sólo ícono.\n• Un bloque de teclas (flechas, números, reproducción, colores) o información (valor, gráfica): sus propias formas.\nEso sale de cómo Home Assistant describe el dato, así funciona igual con cualquier aparato.', 'The forms offered depend on what kind of data the control handles:\n• On / off (two states): switch, button that lights up, round button or pill.\n• A number between a minimum and a maximum (temperature, brightness, position): swipe pill, bars, − value +, knob and, with 8 values or fewer, steps.\n• Up / down without knowing the exact number (infrared volume or channel): rocker, pill, − value + or two buttons.\n• A list of options (mode, input, scene): buttons, one button that cycles, list or dropdown.\n• A single order (back, home, turbo): round, square, pill or icon only.\n• A block of keys (arrows, numbers, playback, colours) or information (value, chart): their own forms.\nThis comes from how Home Assistant describes the data, so it works the same with any device.')} onClose=${() => set(o => ({ dhelp: { ...(o.dhelp || {}), form: false } }))} />`}
            ${stepBody(c, id) || (id === 'what' && catalogue(null))}
            ${
              false &&
              html`<div className="leavebar"><${Ic} n="warn" s=${16} w=${2} c="#9A5B0C" /><span>${T('Hay cambios sin aceptar en este paso.', 'This step has unaccepted changes.')}</span><button type="button" className="btn" onClick=${() => set({ dleave: null })}>${T('Seguir', 'Keep editing')}</button><button type="button" className="btn" onClick=${() => {
                const n = s.dleave;
                revert();
                n();
              }}>${T('Descartar', 'Discard')}</button><button type="button" className="btn pri" onClick=${() => {
                const n = s.dleave;
                set({ dsnap: null, dleave: null });
                n();
              }}>${T('Aceptar', 'Accept')}</button></div>`
            }
            ${
              c && base0 && base0.fn !== c.fn && dirtySteps.some(x => x !== id)
                ? html`<div className="casc22"><${Ic} n="link" s=${14} /><span>${T('También cambió', 'Also changed')}: ${dirtySteps
                    .filter(x => x !== id)
                    .map(x => T(...STEP_DEF.find(d => d[0] === x)[1]))
                    .join(' · ')}</span></div>`
                : null
            }
            ${c && html`<div className="step-f">${guide && id === ids[0] ? html`<button type="button" className="btn" onClick=${cancelNew}>${T('Cancelar', 'Cancel')}</button>` : html`<button type="button" className="btn" disabled=${!stepDirty(id)} onClick=${() => revertStep(id)} title=${base0 && base0.fn !== c.fn ? T('Vuelve todo el botón a como estaba', 'Takes the whole button back to how it was') : T('Deja este paso como estaba', 'Leaves this step as it was')}>${base0 && base0.fn !== c.fn ? T('Descartar todo', 'Discard all') : T('Descartar', 'Discard')}</button>`}<button type="button" className="btn pri" onClick=${() => accept(id)}><${Ic} n="check" s=${15} w=${2.4} />${ids.indexOf(id) === ids.length - 1 ? T('Listo', 'Done') : T('Aceptar', 'Accept')}</button></div>`}
            ${!c && html`<div className="step-f"><button type="button" className="btn" onClick=${cancelNew}>${T('Cancelar', 'Cancel')}</button></div>`}
          </div>`
          }
        </section>`;
      })}
      ${c && !guide && dirty && !s.dleave && html`<div className="allbar"><i className="dirty"></i><span>${dirtySteps.length === 1 ? T('1 paso con cambios', '1 step with changes') : dirtySteps.length + ' ' + T('pasos con cambios', 'steps with changes')}</span><button type="button" className="btn" onClick=${revertAll}>${T('Descartar todo', 'Discard all')}</button><button type="button" className="btn pri" onClick=${acceptAll}><${Ic} n="dblCheck" s=${16} w=${2.4} />${T('Aceptar todo', 'Accept all')}</button></div>`}
      ${
        s.dleave &&
        html`<div className="leavebar"><${Ic} n="warn" s=${16} w=${2} c="#9A5B0C" /><span>${T('Este botón tiene cambios sin aceptar.', 'This button has unaccepted changes.')}</span><button type="button" className="btn" onClick=${() => set({ dleave: null })}>${T('Seguir', 'Keep editing')}</button><button type="button" className="btn" onClick=${() => {
          const n = s.dleave;
          revertAll();
          n();
        }}>${T('Descartar todo', 'Discard all')}</button><button type="button" className="btn pri" onClick=${() => {
          const n = s.dleave;
          acceptAll();
          n();
        }}><${Ic} n="dblCheck" s=${15} w=${2.4} />${T('Aceptar todo', 'Accept all')}</button></div>`
      }
    </div>`;
  };

  const elPanel = c => html`<div className="col" style=${{ gap: 10 }}>
    <div className="el-head">
      <button type="button" className="ib" data-hm-back="" onClick=${() => (s.dnew === c.id ? cancelNew() : leave(() => set({ dsel: '', dstep: '', dsnap: null })))} title=${T('Volver a todo el control', 'Back to the whole control')}><${Ic} n="chevLeft" s=${18} w=${2} /></button>
      <span className="col" style=${{ minWidth: 0 }}><b className="ell">${s.dnew === c.id ? T('Botón nuevo', 'New button') + ' · ' : ''}${ctlName(c)}</b><span className="sub ell"><${Ic} n=${baseDef(baseOf(c))[3]} s=${12} /> ${T(...baseDef(baseOf(c))[2])}</span></span>
      <span className="row" style=${{ gap: 2 }}><button type="button" className="ib sm" onClick=${() => onPick('dup', c)} title=${T('Duplicar', 'Duplicate')}><${Ic} n="copy" s=${15} /></button><button type="button" className="ib sm danger" onClick=${() => remove(c)} title=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></span>
    </div>
    ${
      s.dask?.key === 'del-' + c.id &&
      html`<${ConfirmBar} text=${s.dask.text} onYes=${() => {
        s.dask.yes();
        set({ dask: null });
      }} onNo=${() => set({ dask: null })} />`
    }
    ${stepper(c)}
  </div>`;

  const ctlPanel = () => {
    const openC = k => (s.dctl || { learned: true, list: true, design: true })[k];
    const togC = k =>
      set(o => ({
        dctl: {
          ...(o.dctl || { learned: true, list: true, design: true }),
          [k]: !(o.dctl || { learned: true, list: true, design: true })[k],
        },
      }));
    const remote = REMOTES[s.remote];
    const learned = remote ? remote[2] : [];
    const missing = [...new Set(s.controls.flatMap(c => missOf(s, c)))];
    const placeLearned = cm =>
      commit(o => {
        const c = newCtl('cButton', { name: cmdLabel(cm), cmds: [cm], panel: { form: 'pill' } });
        return {
          controls: packGrid([...o.controls, c], cv.cols),
          ctlVal: { ...o.ctlVal, ...valsFor([c]) },
          dsel: c.id,
          dnew: c.id,
          ddone: ['what'],
          dstep: 'form',
          dsnap: null,
        };
      });
    return html`<div className="col" style=${{ gap: 10 }}>
      ${
        s.dask?.key === 'tpl' &&
        html`<${ConfirmBar} text=${s.dask.text} yes=${T('Volver', 'Go back')} onYes=${() => {
          s.dask.yes();
          set({ dask: null });
        }} onNo=${() => set({ dask: null })} />`
      }
      <${ButtonsMod19} s=${s} set=${set} select=${select} startNew=${startNew} placeLearned=${placeLearned} open=${openC('learned')} onToggle=${() => togC('learned')} />
      <${CtlSettings20} s=${s} set=${set} />
      <${Mod} id="d-design" icon="layers" title=${T('Diseño', 'Design')} sum=${T(...(DESIGN_DEF.find(d => d[0] === (s.design || 'full')) || DESIGN_DEF[2])[1])} open=${openC('design')} onToggle=${() => togC('design')}>
        ${
          s.dask?.key === 'design' &&
          html`<${ConfirmBar} text=${s.dask.text} icon="check" tone="pri" yes=${T('Cambiar', 'Change')} onYes=${() => {
            s.dask.yes();
            set({ dask: null });
          }} onNo=${() => set({ dask: null })} />`
        }
        <div className="dpick">${DESIGN_DEF.map(([id, n, d, ic]) => {
          const kind = s.tmpl || S.kind,
            ctls = buildDesign(kind, id),
            dc = designCanvas(kind, id),
            on0 = (s.design || 'full') === id;
          return html`<button key=${id} type="button" className=${cx('dpk', on0 && 'on')} aria-pressed=${on0} title=${T(...d)} onClick=${() => {
            if (!on0)
              ask(
                'design',
                T(
                  `¿Pasar al diseño ${T(...n)}? Los botones aprendidos no cambian; se reemplaza el acomodo (se puede deshacer).`,
                  `Switch to the ${T(...n)} design? Learned buttons stay; the layout is replaced (it can be undone).`,
                ),
                () => commit(o => applyDesign(o, id)),
              );
          }}><span className="dpk-prev"><span className="ctlmini-in"><${ControlBody} s=${{ ...s, controls: ctls, ctlVal: valsFor(ctls), canvas: { ...canvasOf(s), cols: dc.cols, cell: dc.cell, gap: dc.gap } }} set=${() => {}} mode="use" /></span></span><span className="dpk-n"><${Ic} n=${ic} s=${13} />${T(...n)}</span></button>`;
        })}</div>
      <//>
      <${Mod} id="d-canvas" icon="palette" title=${T('Estilo y lienzo', 'Style and canvas')} sum=${`${T(...STYLES[ctlStyle(s)].n)} · ${cv.cols} × ${rowsOf(s)}`} open=${openC('canvas')} onToggle=${() => togC('canvas')}>
        <${Row} icon="palette" label=${T('Estilo', 'Style')} wide><${StylePick} value=${cv.style} inherit=${true} inheritLabel=${T('Como el general', 'As the global one')} onChange=${v => set(o => ({ canvas: { ...canvasOf(o), style: v } }))} /><//>
        <${Row} icon="grid4" label=${T('Columnas', 'Columns')}><div className="stepper"><button type="button" onClick=${() =>
          set(o => ({
            canvas: { ...canvasOf(o), cols: Math.max(2, canvasOf(o).cols - 1) },
            controls: packGrid(
              o.controls.map(c =>
                c.grid && c.grid.x + c.grid.w > canvasOf(o).cols - 1
                  ? { ...c, grid: { ...c.grid, y: -1, w: Math.min(c.grid.w, canvasOf(o).cols - 1) } }
                  : c,
              ),
              canvasOf(o).cols - 1,
            ),
          }))} aria-label="−"><${Ic} n="minus" s=${14} w=${2.4} /></button><b>${cv.cols}</b><button type="button" onClick=${() => set(o => ({ canvas: { ...canvasOf(o), cols: Math.min(8, canvasOf(o).cols + 1) } }))} aria-label="+"><${Ic} n="plus" s=${14} w=${2.4} /></button></div><//>
        <${Row} icon="heightIc" label=${T('Filas', 'Rows')}><div className="stepper"><button type="button" onClick=${() => set(o => ({ canvas: { ...canvasOf(o), rows: Math.max(rowsOf(o) - 1, 1) } }))} aria-label="−"><${Ic} n="minus" s=${14} w=${2.4} /></button><b>${rowsOf(s)}</b><button type="button" onClick=${() => set(o => ({ canvas: { ...canvasOf(o), rows: rowsOf(o) + 1 } }))} aria-label="+"><${Ic} n="plus" s=${14} w=${2.4} /></button></div><//>
        <${Row} icon="gap" label=${T('Separación', 'Gap')}><input type="range" min="0" max="16" value=${cv.gap} onChange=${e => set(o => ({ canvas: { ...canvasOf(o), gap: +e.target.value } }))} /><span className="out">${cv.gap} px</span><//>
        <${Row} icon="corners" label=${T('Esquinas', 'Corners')}><input type="range" min="0" max="40" value=${cv.radius} onChange=${e => set(o => ({ canvas: { ...canvasOf(o), radius: +e.target.value } }))} /><span className="out">${cv.radius} px</span><//>
        <${Row} icon="bulb" label=${T('Color de acento', 'Accent colour')}><span className="sub">${cv.accent ? '' : T('uno por función', 'one per function')}</span><${ColorBtn} value=${cv.accent} allowDefault=${true} defaultLabel=${T('Un color por función', 'One colour per function')} onChange=${v => set(o => ({ canvas: { ...canvasOf(o), accent: v } }))} label=${T('Color de acento', 'Accent colour')} align="right" /><//>
        <${Row} icon="fill" label=${T('Color del cuerpo', 'Body colour')}><span></span><${ColorBtn} value=${cv.body} allowDefault=${true} defaultLabel=${T('Del estilo', 'From the style')} onChange=${v => set(o => ({ canvas: { ...canvasOf(o), body: v } }))} label=${T('Color del cuerpo', 'Body colour')} align="right" /><//>
      <//>
      <${Mod} id="d-more" icon="dots" title=${T('Más', 'More')} sum=${T('copiar, duplicar, volver al inicio', 'copy, duplicate, start over')} open=${openC('more')} onToggle=${() => togC('more')}>
        <div className="actgrid">
          <button type="button" className="gtile" onClick=${() => setToast(T('Trae el diseño de otro control del mismo tipo: cada botón se busca acá por su nombre.', 'Brings the design of another remote of the same kind: each button is looked up here by its name.'))}><${Ic} n="download" s=${18} /><span>${T('Traer diseño de otro control', 'Bring a design from another remote')}</span></button>
          <button type="button" className="gtile" onClick=${() => setToast(T('Copia este diseño a otro control del mismo tipo.', 'Copies this design to another remote of the same kind.'))}><${Ic} n="copy" s=${18} /><span>${T('Copiar este diseño a otro', 'Copy this design to another')}</span></button>
          <button type="button" className="gtile" onClick=${() => setToast(T('Crea el mismo control para otro aparato igual, con su propio emisor.', 'Creates the same remote for another identical device, with its own emitter.'))}><${Ic} n="dup" s=${18} /><span>${T('Duplicar para otro aparato', 'Duplicate for another device')}</span></button>
          <button type="button" className="gtile" onClick=${() => ask('tpl', T('¿Volver al diseño con el que se creó este control? Se pierden los cambios de diseño (podés deshacerlo).', 'Go back to the design this remote was created with? Design changes are lost (you can undo it).'), () => commit(o => applyDesign(o, o.design || 'full')))}><${Ic} n="reset" s=${18} /><span>${T('Volver al diseño inicial', 'Back to the starting design')}</span></button>
        </div>
      <//>
    </div>`;
  };

  return html`<div className="f2 d2">
    <div className="stage dstage" onPointerDown=${e => {
      if (e.target === e.currentTarget && !pending && !s.dnew) leave(() => set({ dsel: '', dstep: '', dsnap: null }));
    }}>
      <div className="modebar">
        <button type="button" className=${cx('sg', mode === 'edit' && 'on')} onClick=${() => set({ dmode: 'edit' })}><${Ic} n="pencil" s=${15} w=${2} />${T('Editar', 'Edit')}</button>
        <button type="button" className=${cx('sg', mode === 'try' && 'on')} onClick=${() => set({ dmode: 'try' })}><${Ic} n="tap" s=${15} w=${2} />${T('Probar', 'Try')}</button>
      </div>
      <div className="dtools">
        <button type="button" className="ib" disabled=${!(s.dundo || []).length} onClick=${() => set(o => ({ controls: o.dundo[o.dundo.length - 1], dundo: o.dundo.slice(0, -1), dredo: [...(o.dredo || []), o.controls] }))} title=${T('Deshacer', 'Undo')}><${Ic} n="undo" s=${17} /></button>
        <button type="button" className="ib" disabled=${!(s.dredo || []).length} onClick=${() => set(o => ({ controls: o.dredo[o.dredo.length - 1], dredo: o.dredo.slice(0, -1), dundo: [...(o.dundo || []), o.controls] }))} title=${T('Rehacer', 'Redo')}><${Ic} n="redo" s=${17} /></button>
        <button type="button" className="ib" onClick=${() => {
          if (typeof go === 'function') navBack(() => go('ficha'));
        }} title=${T('Volver', 'Back')} data-x=${T('Volver a la ficha', 'Back to the sheet')}><${Ic} n="chevLeft" s=${18} w=${2} /></button>
      </div>
      <div className="dcanvas">
        <span className="dtitle">${s.name} · ${T('control completo', 'full control')}</span>
        <${ControlBody} s=${s} set=${set} helpBtn=${mode !== 'edit'} mode=${mode === 'edit' ? 'edit' : 'use'} sel=${s.dsel} isNew=${s.dnew} onSel=${id => (id ? (id !== s.dsel ? select(id) : null) : !pending && !s.dnew && leave(() => set({ dsel: '', dstep: '', dsnap: null })))} onSend=${say} onPick=${onPick} miss=${c => {
          const r = REMOTES[s.remote];
          return r ? (c.cmds || []).filter(cm => cm && !r[2].includes(cm) && !HA_ACTIONS.includes(cm)) : [];
        }} />
      </div>
      <span className="stage-hint">${mode === 'edit' ? T('Arrastrá para mover · la esquina agranda o achica · tocá para editar', 'Drag to move · the corner resizes · tap to edit') : T('Probá el control: tocá, deslizá o mantené apretado', 'Try the control: tap, swipe or hold')}</span>
      ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    </div>
    <aside className="panel">
      <div className="sheet-head">
        <button type="button" className="ib" onClick=${() => navBack(() => go('ficha'))} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>
        <div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Editar control', 'Edit remote')}</b><span className="sub">${s.name} · ${placed(s).length} ${T('controles', 'controls')}</span></div>
        <span></span>
      </div>
      <div className="panel-body">
        ${pending ? html`<div className="col" style=${{ gap: 10 }}><div className="el-head"><button type="button" className="ib" data-hm-back="" onClick=${cancelNew} title=${T('Cancelar', 'Cancel')}><${Ic} n="chevLeft" s=${18} w=${2} /></button><span className="col"><b>${T('Botón nuevo', 'New button')}</b><span className="sub">${T('Paso 1 de varios', 'Step 1 of a few')}</span></span><span></span></div>${stepper(null)}</div>` : sel ? elPanel(sel) : ctlPanel()}
      </div>
    </aside>
  </div>`;
}

function ButtonsMod19({ s, set, select, startNew, placeLearned, open, onToggle }) {
  const remote = REMOTES[s.remote];
  const [last, send, setLast] = useSend19();
  const pieces = piecesOf19(s.controls);
  const ha = s.via === 'ha';
  return html`<${Mod} id="d-buttons" icon="remote" title=${T('Botones', 'Buttons')} sum=${`${pieces.length} · ${ha ? 'Home Assistant' : remote ? remote[0].toUpperCase() : ''}`} open=${open} onToggle=${onToggle}>
    <${SendBar19} last=${last} setLast=${setLast} />
    <${ButtonsList19} pieces=${pieces} learned=${remote ? remote[2] : []} haOf=${ha ? cm => guessHa(s.kind, cm) && DOMAIN19[s.kind] + '.' + guessHa(s.kind, cm) : null} onSend=${(n, h) => send(n, 'a', h ? { ha: h } : {})} onPlace=${placeLearned} onSelect=${select} onHistory=${() => {}} toast=${t => set({ dtoast: t })} compact />
    <div className="grid2"><button type="button" className="btn" onClick=${() => startNew(false)}><${Ic} n="plus" s=${16} w=${2.2} />${T('Botón nuevo', 'New button')}</button><button type="button" className="btn" onClick=${() => set({ dlearnOpen: true })}><${Ic} n="rf" s=${16} />${T('Aprender una señal', 'Learn a signal')}</button></div>
  <//>`;
}

function CtlSettings20({ s, set }) {
  const [open, setOpen] = useState('');
  const tog = k => setOpen(o => (o === k ? '' : k));
  const R = REMOTES[s.remote];
  const sig = R ? R[0].toUpperCase() : 'IR';
  const [last, send, setLast] = useSend19();
  const [st, setSt] = useState({
    rx: W('CtlSettings20.6291.rx', ''),
    tx: W('CtlSettings20.6291.tx', ''),
    fb: true,
    full: true,
    ha: s.kind === 'fan' ? 'fan' : s.kind === 'light' ? 'light' : 'none',
  });
  const u = p => setSt(o => ({ ...o, ...p }));
  const learned = R ? R[2] : [];
  const ROLES =
    s.kind === 'fan'
      ? [
          ['on', ['Prender', 'Turn on']],
          ['off', ['Apagar', 'Turn off']],
          ['s1', ['Velocidad 1', 'Speed 1']],
          ['s2', ['Velocidad 2', 'Speed 2']],
          ['s3', ['Velocidad 3', 'Speed 3']],
          ['dir', ['Dirección', 'Direction']],
        ]
      : [
          ['on', ['Prender', 'Turn on']],
          ['off', ['Apagar', 'Turn off']],
        ];
  return html`<div className="col" style=${{ gap: 10 }}>
    <${SendBar19} last=${last} setLast=${setLast} />
    <${Mod} id="d-emit" icon="router" title=${T('Emisores y señal', 'Emitters and signal')} sum=${s.via === 'ha' ? T('Comandos de Home Assistant', 'Home Assistant commands') : T(...em19(st.rx).name) + ' → ' + T(...em19(st.tx).name)} open=${open === 'emit'} onToggle=${() => tog('emit')}>
      ${
        s.via === 'ha'
          ? html`<span className="sub">${T('Se maneja con comandos de Home Assistant: no usa emisores.', 'It is run with Home Assistant commands: it uses no emitters.')}</span>`
          : html`
        <${EmitterPick} value=${st.rx} onChange=${v => u({ rx: v })} sig=${sig} mode="rx" icon="ear" label=${T('Aprende con', 'Learns with')} />
        <${EmitterPick} value=${st.tx} onChange=${v => u({ tx: v })} sig=${sig} mode="tx" icon="send" label=${T('Envía con', 'Sends with')} />
        <div className="r2 tight"><span>${T('Si no está en línea, enviar con otro', 'If it is offline, send with another')}</span><${Tog} on=${st.fb} onChange=${v => u({ fb: v })} label=${T('Enviar con otro', 'Send with another')} /></div>
        <div className="kv19"><div><span className="sub">${T('Señal', 'Signal')}</span><b>${W('CtlSettings20.signal', '')}</b></div><div><span className="sub">${T('Botones aprendidos', 'Learned buttons')}</span><b>${learned.length}</b></div></div>
        <button type="button" className="btn" onClick=${() => send('Power', st.tx)}><${Ic} n="send" s=${15} />${T('Probar envío', 'Test sending')}</button>`
      }
    <//>
    ${
      s.kind === 'ac' &&
      html`<${Mod} id="d-full" icon="ac" title=${T('Estado completo', 'Full state')} sum=${st.full ? T('Cada envío manda todo', 'Every send carries everything') : T('Botón por botón', 'Button by button')} open=${open === 'full'} onToggle=${() => tog('full')}>
      <div className="r2 tight"><span>${T('Cada envío manda todo el estado (modo, temperatura, ventilación)', 'Every send carries the whole state (mode, temperature, fan)')}</span><${Tog} on=${st.full} onChange=${v => u({ full: v })} label=${T('Estado completo', 'Full state')} /></div>
      ${st.full && html`<div className="grid2"><button type="button" className="btn" onClick=${() => send(T('Estado completo', 'Full state'), st.tx)}><${Ic} n="sendState" s=${15} />${T('Enviar estado', 'Send state')}</button><button type="button" className="btn" onClick=${() => set({ dtoast: T('Guardado como favorito.', 'Saved as favourite.') })}><${Ic} n="star" s=${15} />${T('Guardar favorito', 'Save favourite')}</button></div>`}
    <//>`
    }
    ${
      (s.kind === 'fan' || s.kind === 'light') &&
      s.via !== 'ha' &&
      html`<${Mod} id="d-ha" icon="haInfo" title=${T('En Home Assistant', 'In Home Assistant')} sum=${st.ha === 'none' ? T('No aparece', 'Not shown') : st.ha === 'fan' ? T('Como ventilador', 'As a fan') : T('Como luz', 'As a light')} open=${open === 'ha'} onToggle=${() => tog('ha')}>
      <${Row} icon="haInfo" label=${T('Aparece como', 'Shows as')} wide><${Seg} value=${st.ha} options=${[
        ['none', T('No', 'No')],
        ['fan', T('Ventilador', 'Fan')],
        ['light', T('Luz', 'Light')],
      ]} onChange=${v => u({ ha: v })} label=${T('Aparece como', 'Shows as')} /><//>
      ${st.ha !== 'none' && ROLES.map(([r, n]) => html`<${Row} key=${r} icon="push" label=${T(...n)} wide><select className="sel" value=${(st.roles || {})[r] || ''} onChange=${e => u({ roles: { ...(st.roles || {}), [r]: e.target.value } })} aria-label=${T(...n)}><option value="">—</option>${learned.map(b => html`<option key=${b} value=${b}>${cmdLabel(b)}</option>`)}</select><//>`)}
    <//>`
    }
  </div>`;
}

const CONF22 = [
  ['none', 'nothing', ['No comprobar', 'Do not check']],
  ['power', 'flash', ['Por el consumo', 'By power use']],
  ['sound', 'ear', ['Por el pitido', 'By the beep']],
  ['both', 'confirmIc', ['Consumo y pitido', 'Power and beep']],
  ['state', 'sensor', ['Por un sensor', 'By a sensor']],
];

const powerOpts22 = () =>
  ENT19.filter(e => e[4] === 'W' || e[4] === 'kW').map(e => [
    e[0],
    'flash',
    T(...e[1]),
    `${fmt19(e[3])} ${e[4]} · ${T(...e[2])}`,
  ]);

const micOpts22 = () =>
  MICS.map(m => [
    m.id,
    'mic',
    T(...m.name),
    `${m.model} · ${T(...m.room)}`,
    m.on ? false : T('Sin conexión', 'Offline'),
  ]);

function Confirm22({ s, c, up, viaHA }) {
  const cf = CONFIRM[s.remote] || {
    method: 'none',
    mic: W('Controles.mic', ''),
    sensor: '',
    delta: 40,
    wait: 4,
    onFail: 'warn',
  };
  const m = c.confirm || 'auto';
  const eff = m === 'auto' ? cf.method : m;
  const k = c.cf || {};
  const setK = p => up(c.id, x => ({ cf: { ...(x.cf || {}), ...p } }));
  const [test, setTest] = useState(null);
  const [rec, setRec] = useState(false);
  useEffect(() => {
    if (!test || test.phase === 'done') return;
    const t = setTimeout(
      () => setTest(o => (o.phase === 'send' ? { phase: 'listen' } : { phase: 'done' })),
      test.phase === 'send' ? 600 : 1500,
    );
    return () => clearTimeout(t);
  }, [test]);
  useEffect(() => {
    if (!rec) return;
    const t = setTimeout(() => {
      setRec(false);
      setK({ beep: { hz: 2700, ms: 140 } });
    }, 1800);
    return () => clearTimeout(t);
  }, [rec]);
  if (viaHA)
    return html`<div className="cf22"><${Row} icon="confirmIc" label=${T('¿Respondió?', 'Did it answer?')} wide><span className="cf-ha"><i className="led ha"></i>${T('Lo confirma Home Assistant', 'Home Assistant confirms it')}</span><//></div>`;
  const autoName = T(...(CONF22.find(x => x[0] === cf.method) || CONF22[0])[2]);
  const meter = k.meter || W('Confirm22.meter', '');
  const mic = k.mic || cf.mic || W('Controles.mic', '');
  const beep = k.beep !== undefined ? k.beep : cf.beep;
  const usesPower = eff === 'power' || eff === 'both',
    usesSound = eff === 'sound' || eff === 'both';
  const own = m !== 'auto';
  const result =
    eff === 'power'
      ? W('Confirm22.rose', '')
      : eff === 'sound'
        ? T('Pitó', 'It beeped')
        : eff === 'both'
          ? W('Confirm22.roseAndBeeped', '')
          : T('El sensor cambió', 'The sensor changed');
  return html`<div className="cf22">
    <${Row} icon="confirmIc" label=${T('¿Respondió?', 'Did it answer?')} wide><${Drop22} value=${m} groups=${[
      [null, [['auto', 'auto', T('Como el control', 'As the remote'), autoName]]],
      [T('Sólo este botón', 'This button only'), CONF22.map(([v, ic, n]) => [v, ic, T(...n)])],
    ]} onChange=${v => up(c.id, { confirm: v })} label=${T('Cómo saber si respondió', 'How to know it answered')} /><//>
    ${!own && eff !== 'none' && html`<div className="cf-auto"><span className="sub">${[usesPower && T(...(ENT19.find(e => e[0] === meter) || ['', ['Medidor', 'Meter']])[1]), usesSound && T(...(MICS.find(x => x.id === mic) || { name: ['Micrófono', 'Microphone'] }).name)].filter(Boolean).join(' · ')}</span><button type="button" className="lnk" onClick=${() => up(c.id, { confirm: cf.method })}>${T('Cambiar sólo para este botón', 'Change for this button only')}</button></div>`}
    ${own && usesPower && html`<${Row} icon="flash" label=${T('Medidor', 'Meter')} wide><${Drop22} value=${meter} groups=${[[T('Medidores de consumo', 'Power meters'), powerOpts22()]]} onChange=${v => setK({ meter: v })} label=${T('Medidor', 'Meter')} /><//><${Row} icon="gauge" label=${T('Sube al menos', 'Rises at least')}><${Step19} value=${k.delta ?? cf.delta ?? 40} onChange=${v => setK({ delta: v })} unit="W" steps=${[5, 10, 20, 40, 80, 150, 300, 600]} /><//>`}
    ${own && usesSound && html`<${Row} icon="mic" label=${T('Micrófono', 'Microphone')} wide><${Drop22} value=${mic} groups=${[[T('Micrófonos', 'Microphones'), micOpts22()]]} onChange=${v => setK({ mic: v })} label=${T('Micrófono', 'Microphone')} /><//><${Row} icon="beep22" label=${T('Su pitido', 'Its beep')} wide><span className="cf-beep">${rec ? html`<span className="cf-rec"><i></i>${T('Apretá el botón real…', 'Press the real button…')}</span>` : html`<b>${beep ? `${fmt19(Math.round(beep.hz / 100) / 10)} kHz · ${beep.ms} ms` : T('Sin grabar', 'Not recorded')}</b>`}${beep ? html`<button type="button" className="ib sm" disabled=${rec} onClick=${() => setRec(true)} title=${T('Grabar de nuevo', 'Record again')} aria-label=${T('Grabar de nuevo', 'Record again')}><${Ic} n="mic" s=${15} /></button>` : html`<button type="button" className="btn sm" disabled=${rec} onClick=${() => setRec(true)}><${Ic} n="mic" s=${14} />${T('Grabar', 'Record')}</button>`}</span><//>`}
    ${own && eff === 'state' && html`<div className="cf-ent"><${EntPick19} value=${k.ent || W('Confirm22.stateSensor', '')} onChange=${v => setK({ ent: v })} label=${T('Sensor que cambia', 'Sensor that changes')} /></div>`}
    ${
      own &&
      eff !== 'none' &&
      html`<${Row} icon="clock" label=${T('Espera hasta', 'Waits up to')}><${Step19} value=${k.wait ?? cf.wait ?? 4} onChange=${v => setK({ wait: v })} unit="s" steps=${[1, 2, 3, 4, 5, 8, 10, 15, 30]} /><//><${Row} icon="retry" label=${T('Si no respondió', 'If it did not answer')} wide><${Seg} value=${k.onFail ?? cf.onFail ?? 'warn'} options=${[
        ['retry', T('Repetir', 'Repeat')],
        ['warn', T('Avisar', 'Warn')],
        ['none', T('Nada', 'Nothing')],
      ]} onChange=${v => setK({ onFail: v })} label=${T('Si no respondió', 'If it did not answer')} /><//>`
    }
    ${eff !== 'none' && html`<div className="cf-test"><button type="button" className="btn sm" disabled=${test && test.phase !== 'done'} onClick=${() => setTest({ phase: 'send' })}><${Ic} n="send" s=${14} />${T('Probar', 'Try')}</button>${test && html`<span className=${cx('cf-st', test.phase)}><i className=${cx('led', test.phase === 'done' ? 'ok' : 'warn')}></i>${test.phase === 'send' ? T('Enviando…', 'Sending…') : test.phase === 'listen' ? (usesSound ? T('Escuchando…', 'Listening…') : T('Midiendo…', 'Measuring…')) : result + ' ✓'}</span>`}</div>`}
  </div>`;
}

function HaCmds22({ s, c, up, slots, onTry }) {
  const kind = s.tmpl || STORE.kind;
  const acts = HA_ACT19[kind] || HA_ACT19.light || [];
  const dom = DOMAIN19[kind] || 'homeassistant';
  const cur = i => {
    const own = (c.haCmds || [])[i];
    return own !== undefined ? own : guessHa(kind, (c.cmds || [])[i] || slots[i]) || '';
  };
  return html`<div className="hac22">${slots.map((lb, i) => {
    const v = cur(i);
    return html`<div key=${i} className="hac-row"><span className="hac-l">${lb}</span><${Drop22} compact value=${v} groups=${[
      [null, [['', 'nothing', T('Sin comando', 'No command')]]],
      [dom, acts.map(a => [a, 'cmd', a, dom + '.' + a])],
    ]} onChange=${nv =>
      up(c.id, x => {
        const a = slots.map((q, j) => cur(j));
        a[i] = nv;
        return { haCmds: a };
      })} label=${lb} /><button type="button" className="ib sm" disabled=${!v} onClick=${() => onTry(lb, dom + '.' + v)} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button></div>`;
  })}</div>`;
}

function Range22({ f, onSet }) {
  return html`<${Row} icon="range22" label=${T('Rango', 'Range')} wide><span className="rng22"><input className="tx n" type="number" value=${f.min} onChange=${e => onSet({ min: +e.target.value })} aria-label=${T('Desde', 'From')} title=${T('Desde', 'From')} /><span className="rng-d">–</span><input className="tx n" type="number" value=${f.max} onChange=${e => onSet({ max: +e.target.value })} aria-label=${T('Hasta', 'To')} title=${T('Hasta', 'To')} /><input className="tx rng-u" value=${f.u || ''} placeholder=${T('unidad', 'unit')} onChange=${e => onSet({ unit: e.target.value })} aria-label=${T('Unidad', 'Unit')} title=${T('Unidad', 'Unit')} /></span><//>
    <${Row} icon="stepsIc" label=${T('Paso', 'Step')}><${Step19} value=${f.step} onChange=${v => onSet({ step: Math.max(0.1, v) })} unit=${f.u || ''} steps=${[0.1, 0.5, 1, 2, 5, 10, 25, 50, 100]} /><//>`;
}

const LCD_PARTS24 = [
  ['mode', 'snow', ['Modo', 'Mode']],
  ['fan', 'fan', ['Ventilación', 'Fan']],
  ['vane', 'swing', ['Lamas', 'Vane']],
  ['temp', 'thermo', ['Temperatura', 'Temperature']],
  ['clock', 'clock', ['Hora', 'Clock']],
];

const SPEC24 = c =>
  c.fn === 'sendState' ||
  c.fn === 'cleanRooms' ||
  FN[c.fn].sub === 'programs' ||
  FN[c.fn].sub === 'lcd' ||
  (c.panel && c.panel.form === 'window');

const chipRow24 = (icon, label, chips) =>
  html`<div className="cb24"><span className="ic"><${Ic} n=${icon} s=${17} /></span><span className="lb">${label}</span><span></span><div className="chips24">${chips}</div></div>`;

const chipT24 = (on, ic, lb, onClick, extra) =>
  html`<button type="button" className=${cx('chip24', on && 'on', extra)} onClick=${onClick} aria-pressed=${!!on} title=${lb}><${Ic} n=${ic} s=${14} /><span>${lb}</span></button>`;

function SpecDoes24({ c, s, up, say, viaHA, pickFn, kind }) {
  const ctx = s;
  const linkRow =
    s.links &&
    html`<${Row} icon="remote" label=${T('De qué control', 'From which control')} wide><${Seg} value=${c.src || s.links[0].id} options=${s.links.map(l => [l.id, T(...l.name)])} onChange=${v => up(c.id, { src: v })} label=${T('De qué control', 'From which control')} /><//>`;
  const prev = (txt, sub) =>
    html`<div className="prev24"><span className="col" style=${{ minWidth: 0, flex: 1 }}><b className="ell" title=${txt || ''}>${txt || '—'}</b>${sub && html`<span className="sub ell">${sub}</span>`}</span><button type="button" className="ib sm" disabled=${!txt} onClick=${() => say(c, txt)} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button></div>`;

  if (c.fn === 'sendState') {
    const av = ssAvail24(ctx),
      txt = ssText24(c, ctx);
    const svc = [
      'climate.turn_on',
      ssOn24(c, 'acMode') && 'climate.set_hvac_mode',
      ssOn24(c, 'temp') && 'climate.set_temperature',
      ssOn24(c, 'acFan') && 'climate.set_fan_mode',
      (ssOn24(c, 'vane') || ssOn24(c, 'swing')) && 'climate.set_swing_mode',
    ].filter(Boolean);
    return html`
      ${chipRow24(
        'sendState',
        T('Manda', 'Sends'),
        av.map(([fn, ic]) =>
          chipT24(ssOn24(c, fn), ic, T(...FN[fn].n), () =>
            up(c.id, x => {
              const off = x.ssOff || [];
              return { ssOff: off.includes(fn) ? off.filter(q => q !== fn) : [...off, fn] };
            }),
          ),
        ),
      )}
      ${prev(txt, viaHA ? svc.join(' · ') : (c.ssHow || 'full') === 'full' ? T('Una sola señal con todo', 'One signal with everything') : T('Botón por botón, en orden', 'Button by button, in order'))}
      ${
        !viaHA &&
        html`<${Row} icon="remote" label=${T('Cómo', 'How')} wide><${Tiles} options=${[
          ['full', T('Todo en una señal', 'All in one signal'), 'sendState'],
          ['each', T('Botón por botón', 'Button by button'), 'playlist'],
        ]} value=${c.ssHow || 'full'} onChange=${v => up(c.id, { ssHow: v })} label=${T('Cómo lo manda', 'How it sends')} /><//>`
      }
      ${!viaHA && (c.ssHow || 'full') === 'each' && html`<${Row} icon="clock" label=${T('Pausa', 'Pause')}><${Step19} value=${c.ssGap ?? 500} onChange=${v => up(c.id, { ssGap: v })} unit="ms" steps=${[200, 300, 500, 800, 1000, 1500, 2000]} /><//>`}
      <${Row} icon="loop" label=${T('Veces', 'Times')} wide><${Seg} value=${c.ssTimes || 1} options=${[
        [1, '1×'],
        [2, '2×'],
        [3, '3×'],
      ]} onChange=${v => up(c.id, { ssTimes: v })} label=${T('Cuántas veces lo manda', 'How many times it sends')} /><//>
      ${linkRow}
      <${Confirm22} s=${s} c=${c} up=${up} viaHA=${viaHA} />`;
  }

  if (c.fn === 'cleanRooms') {
    const parts = [
      ['rooms', 'rooms'],
      ['suction', 'fan'],
      ['mopLevel', 'mop'],
    ];
    const txt = crText24(c, ctx);
    return html`
      ${chipRow24(
        'link',
        T('Usa', 'Uses'),
        parts.map(([fn, ic]) => {
          const k = ctl24(ctx, fn);
          return html`<span key=${fn} className=${cx('chip24 ro', k ? 'on' : 'miss')} title=${k ? T(...FN[fn].n) + ' · ' + ctlName(k) : T(...FN[fn].n) + ' · ' + T('no está en este control: usa lo del robot', 'not in this remote: uses the robot’s')}><${Ic} n=${ic} s=${14} /><span>${T(...FN[fn].n)}</span>${k ? null : html`<i className="mk warn">!</i>`}</span>`;
        }),
      )}
      <${Row} icon="rooms" label=${T('Sin elegir', 'None picked')} wide><${Seg} value=${c.crEmpty || 'all'} options=${[
        ['all', T('Limpia toda la casa', 'Cleans the whole house'), 'home'],
        ['none', T('No hace nada', 'Does nothing'), 'nothing'],
      ]} onChange=${v => up(c.id, { crEmpty: v })} label=${T('Si no hay ambientes elegidos', 'If no room is picked')} /><//>
      <${Row} icon="loop" label=${T('Pasadas', 'Passes')} wide><${Seg} value=${c.crPasses || 1} options=${[
        [1, '1×'],
        [2, '2×'],
        [3, '3×'],
      ]} onChange=${v => up(c.id, { crPasses: v })} label=${T('Pasadas', 'Passes')} /><//>
      ${prev(txt || T('No hace nada: no hay ambientes elegidos', 'Does nothing: no room picked'), 'vacuum.send_command · app_segment_clean')}
      <${Confirm22} s=${s} c=${c} up=${up} viaHA=${true} />`;
  }

  if (FN[c.fn].sub === 'programs') {
    const ps = c.progs || [];
    const setP = (i, patch) =>
      up(c.id, x => ({ progs: (x.progs || []).map((q, j) => (j === i ? { ...q, ...patch } : q)) }));
    const move = (i, d) =>
      up(c.id, x => {
        const a = [...(x.progs || [])];
        const j = i + d;
        if (j < 0 || j >= a.length) return {};
        [a[i], a[j]] = [a[j], a[i]];
        return { progs: a };
      });
    const missing = PROGS.filter(p0 => !ps.some(q => q.n === p0.n));
    return html`
      <span className="mini">${T('Rutinas', 'Routines')} · ${ps.filter(q => !q.hide).length} / ${ps.length}</span>
      <div className="namelist">${ps.map(
        (pg, i) => html`<div key=${pg.n + i} className=${cx('rout24', pg.hide && 'off')}>
        <${IconPick} value=${pg.ic} onChange=${n => setP(i, { ic: n })} />
        <span className="col" style=${{ minWidth: 0, gap: 2 }}><input className="tx" value=${pg.label ?? pg.n} onInput=${e => setP(i, { label: e.target.value })} aria-label=${T('Nombre', 'Name')} /><span className="sub ell">${pg.mins} min · ${pg.sub}</span></span>
        <span className="row" style=${{ gap: 0 }}><button type="button" className="ib sm" disabled=${i === 0} onClick=${() => move(i, -1)} title=${T('Subir', 'Up')} aria-label=${T('Subir', 'Up')}><${Ic} n="chevUp" s=${14} w=${2.2} /></button><button type="button" className="ib sm" disabled=${i === ps.length - 1} onClick=${() => move(i, 1)} title=${T('Bajar', 'Down')} aria-label=${T('Bajar', 'Down')}><${Ic} n="chevDown" s=${14} w=${2.2} /></button></span>
        <${Tog} on=${!pg.hide} onChange=${v => setP(i, { hide: !v })} label=${T('Se ve en el control', 'Shown in the remote')} />
      </div>`,
      )}</div>
      ${missing.length > 0 && html`<button type="button" className="lnk" onClick=${() => up(c.id, x => ({ progs: [...(x.progs || []), ...missing.map(m => ({ ...m }))] }))}>+ ${T('Traer las rutinas nuevas de Roborock', 'Bring the new routines from Roborock')} · ${missing.length}</button>`}
      <${Row} icon="tap" label=${T('Tocar otra vez', 'Tap again')} wide><${Seg} value=${c.again || 'pause'} options=${[
        ['pause', T('Pausa', 'Pause'), 'pause'],
        ['dock', T('Termina y vuelve a la base', 'Stops and docks'), 'home'],
        ['none', T('Nada', 'Nothing'), 'nothing'],
      ]} onChange=${v => up(c.id, { again: v })} label=${T('Tocar otra vez', 'Tap again')} /><//>
      <${Row} icon="clock" label=${T('Duración', 'Duration')}><${Tog} on=${c.progMins !== false} onChange=${v => up(c.id, { progMins: v })} label=${T('Muestra cuánto tarda', 'Shows how long it takes')} /><//>
      ${prev(ps[0] ? T('Rutina', 'Routine') + ' «' + (q => q.label || q.n)(ps.find(q => !q.hide) || ps[0]) + '»' : '', 'button.press · ' + T('rutina de Roborock', 'Roborock routine'))}
      <${Confirm22} s=${s} c=${c} up=${up} viaHA=${true} />`;
  }

  if (FN[c.fn].sub === 'lcd') {
    const L = c.lcd || {},
      setL = p => up(c.id, x => ({ lcd: { ...(x.lcd || {}), ...p } }));
    const hide = L.hide || [];
    return html`
      ${chipRow24(
        'eye',
        T('Partes', 'Parts'),
        LCD_PARTS24.map(([k, ic, n]) =>
          chipT24(!hide.includes(k), ic, T(...n), () =>
            setL({ hide: hide.includes(k) ? hide.filter(q => q !== k) : [...hide, k] }),
          ),
        ),
      )}
      ${
        !hide.includes('temp') &&
        html`<${Row} icon="thermo" label=${T('Temperatura', 'Temperature')} wide><${Seg} value=${L.temp || 'set'} options=${[
          ['set', T('La elegida', 'The set one'), 'thermo'],
          ['room', T('La del ambiente', 'The room’s'), 'sensor'],
        ]} onChange=${v => setL({ temp: v })} label=${T('Qué temperatura', 'Which temperature')} /><//>`
      }
      ${
        !hide.includes('temp') &&
        L.temp === 'room' &&
        html`<${Row} icon="sensor" label=${T('Sensor', 'Sensor')} wide><select className="sel" value=${L.src || 'temp'} onChange=${e => setL({ src: e.target.value })}>${Object.keys(
          READ,
        )
          .filter(k => READ[k].kind === 'num')
          .map(k => html`<option key=${k} value=${k}>${T(...READ[k].src)}</option>`)}</select><//>`
      }
      ${
        !hide.includes('clock') &&
        html`<${Row} icon="clock" label=${T('Hora', 'Clock')} wide><${Seg} value=${L.h12 ? '12' : '24'} options=${[
          ['24', '24 h'],
          ['12', '12 h'],
        ]} onChange=${v => setL({ h12: v === '12' })} label=${T('Hora', 'Clock')} /><//>`
      }
      ${linkRow}`;
  }

  if (c.panel && c.panel.form === 'window') {
    const kd = (c.src && s.links ? (s.links.find(l => l.id === c.src) || {}).kind : null) || kind;
    const list = (BIND[kd] || {}).lvl;
    const stateful = s.via === 'ha' || String(c.src || '').startsWith('ha:');
    const slots = [T('Abrir', 'Open'), T('Cerrar', 'Close'), T('Parar', 'Stop')];
    return html`
      ${
        list &&
        stateful &&
        html`<${Row} icon="link" label=${T('Qué controla', 'What it controls')} wide><div className="chipwrap">${list.map(
          fn =>
            html`<button key=${fn} type="button" className=${cx('chip', c.fn === fn && 'on')} onClick=${() => {
              if (c.fn !== fn) pickFn(fn, {}, true);
            }}>${T(...FN[fn].n)}</button>`,
        )}</div><//>`
      }
      ${linkRow}
      ${
        viaHA
          ? html`<${HaCmds22} s=${s} c=${c} up=${up} slots=${slots} onTry=${(lb, svc) => say(c, svc)} />`
          : html`<div className="cmdbox">${slots.map(
              (lb, i) =>
                html`<div key=${i} className="cmdrow"><span className="stn">${lb}</span><${CmdSelect} s=${s} value=${(c.cmds || [])[i] || ''} label=${lb} onChange=${v =>
                  up(c.id, x => {
                    const a = [...(x.cmds || [])];
                    a[i] = v;
                    return { cmds: a };
                  })} /></div>`,
            )}</div>
        <${Row} icon="clock" label=${T('Abre entera en', 'Opens whole in')}><${Step19} value=${c.travel ?? 18} onChange=${v => up(c.id, { travel: Math.max(1, v) })} unit="s" steps=${[5, 8, 10, 12, 15, 18, 20, 25, 30, 40, 60]} /><//>
        ${prev(`${(c.cmds || [])[0] || slots[0]} → ${(c.cmds || [])[2] || slots[2]} ${String(((c.travel ?? 18) / 2).toFixed(1)).replace('.', LANG === 'es' ? ',' : '.')} s`, T('Ejemplo: de cerrada a la mitad', 'Example: from closed to half'))}`
      }
      <${Confirm22} s=${s} c=${c} up=${up} viaHA=${viaHA} />`;
  }
  return null;
}

const specSum24 = (c, s) => {
  if (c.fn === 'sendState') {
    const n = ssAvail24(s).filter(([fn]) => ssOn24(c, fn)).length;
    return `${n} ${T('partes', 'parts')} · ${c.ssTimes || 1}×`;
  }
  if (c.fn === 'cleanRooms')
    return (
      (c.crEmpty === 'none'
        ? T('sólo lo elegido', 'only the picked')
        : T('sin elegir: toda la casa', 'none picked: whole house')) + ` · ${c.crPasses || 1}×`
    );
  if (FN[c.fn].sub === 'programs') {
    const ps = c.progs || [];
    return `${ps.filter(q => !q.hide).length} ${T('rutinas', 'routines')}`;
  }
  if (FN[c.fn].sub === 'lcd') {
    const n = LCD_PARTS24.filter(([k]) => lcdHas24(c, k)).length;
    return (
      `${n} ${T('partes', 'parts')}` +
      ((c.lcd || {}).temp === 'room' ? ' · ' + T('temp. del ambiente', 'room temp.') : '')
    );
  }
  if (c.panel && c.panel.form === 'window' && s.via !== 'ha')
    return `${(c.cmds || [])[0] || T('Abrir', 'Open')} · ${(c.cmds || [])[1] || T('Cerrar', 'Close')} · ${c.travel ?? 18} s`;
  return null;
};

function LcdTint24({ c, up }) {
  const cur = (c.lcd || {}).tint || 'green';
  const N = {
    green: ['Verde', 'Green'],
    blue: ['Azul', 'Blue'],
    amber: ['Ámbar', 'Amber'],
    white: ['Blanca', 'White'],
    dark: ['Oscura', 'Dark'],
  };
  return html`<${Row} icon="dispIc" label=${T('Pantalla', 'Display')} wide><div className="tint24" role="radiogroup" aria-label=${T('Color de la pantalla', 'Display colour')}>${Object.keys(
    LCD_TINT24,
  ).map(k => {
    const t = LCD_TINT24[k];
    return html`<button key=${k} type="button" role="radio" aria-checked=${cur === k} className=${cx('tn24', cur === k && 'on')} style=${{ background: `linear-gradient(${t[0]}, ${t[1]})`, color: t[2] }} onClick=${() => up(c.id, x => ({ lcd: { ...(x.lcd || {}), tint: k } }))} title=${T(...N[k])} aria-label=${T(...N[k])}>24</button>`;
  })}</div><//>`;
}
