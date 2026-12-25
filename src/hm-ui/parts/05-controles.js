const designCmds = ctls => [
  ...new Set(
    ctls.flatMap(c => (String(c.src || '').startsWith('ha:') ? [] : cmdsOf(c).filter(cm => cm && cm[0] !== '@'))),
  ),
];

const CONFIRM_DEF = [
  ['none', ['No confirmar', 'Do not confirm'], 'nothing'],
  ['power', ['Por el consumo', 'By power use'], 'flash'],
  ['sound', ['Por el sonido', 'By the sound'], 'ear'],
  ['both', ['Consumo y sonido', 'Power and sound'], 'confirmIc'],
];

const LIB = W('LIB', []);

const LIBS = W('LIBS', []);

const RECOG = W('RECOG', {});

function Wave({ w = 300, h = 40, seed = 3, dense = 1 }) {
  const r = seeded(seed);
  let x = 4,
    d = `M0 ${h - 6}`,
    hi = false;
  while (x < w - 4) {
    const step = (6 + r() * 18) / dense;
    d += ` L${x.toFixed(1)} ${hi ? 6 : h - 6} L${x.toFixed(1)} ${hi ? h - 6 : 6}`;
    hi = !hi;
    x += step;
  }
  return html`<svg width="100%" height=${h} viewBox=${`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"><path d=${d} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>`;
}

const VIA_DEF = { ac: 'ir', tv: 'ir', fan: 'rf', light: 'ha', robot: 'ha', cover: 'rf' };

function Controles() {
  const S = useStore();
  if (!S.s) S.s = makeInit(S.kind);
  const s = S.s,
    set = storeSet;
  const view = s.cpview || '',
    rid = s.cpRemote || firstRemote();
  const rem = REMOTES[rid];
  const rkind = REMOTE_KIND[rid] || 'ac';
  const [L, setL] = useState({
    phase: s.cpLearn ? 'idle' : 'idle',
    rx: 'rx',
    name: '',
    saved: {},
    verdict: '',
    btn: '',
    htab: 'sum',
    q: '',
    obs: '',
    other: false,
  });
  const l = p => setL(o => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
  const [toastMsg, setToast] = useState('');
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToast(''), 2400);
    return () => clearTimeout(t);
  }, [toastMsg]);
  useEffect(() => {
    if (L.phase !== 'listen') return;
    const t = setTimeout(() => l({ phase: 'got' }), 1600);
    return () => clearTimeout(t);
  }, [L.phase]);
  useEffect(() => {
    if (!L.ilearn) return;
    const t = setTimeout(() => {
      const r = REMOTES[s.cpRemote || firstRemote()];
      if (r && !r[2].includes(L.ilearn)) r[2].push(L.ilearn);
      setToast(T('Aprendido: ', 'Learned: ') + cmdLabel(L.ilearn));
      l({ ilearn: null });
    }, 1400);
    return () => clearTimeout(t);
  }, [L.ilearn]);
  const go2 = (v, extra = {}) => set(o => ({ cpview: v, cpStack: [...(o.cpStack || []), o.cpview || ''], ...extra }));
  const back2 = () => {
    const st = s.cpStack || [];
    if (st.length) set({ cpview: st[st.length - 1], cpStack: st.slice(0, -1) });
    else if (NAV.length) navBack();
    else set({ cpview: '' });
  };
  const buttons = rem ? [...rem[2], ...Object.keys(L.saved[rid] || {})] : [];
  const head = (title, sub, back, extra, own) => html`<div className="sheet-head cp-head">
    ${back ? html`<button type="button" className="ib" data-hm-back=${own || (s.cpStack || []).length || !NAV.length ? '' : undefined} onClick=${own || back2} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button>` : html`<span className="sym-icon-btn sm"><${Ic} n="remote" s=${20} /></span>`}
    <div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }} className="ell">${title}</b>${sub && html`<span className="sub ell">${sub}</span>`}</div>
    ${extra || html`<span></span>`}
  </div>`;
  const badge = t => html`<span className=${cx('tbadge', t === 'RF' ? 'rf' : t === 'HA' ? 'ha' : 'ir')}>${t}</span>`;
  const used = cm => {
    const st0 = S.kind === rkind ? s : null;
    return st0 ? st0.controls.filter(c => cmdsOf(c).includes(cm)).length : cm.length % 3;
  };

  const list = () => html`<${ControlesHome20} x=${x19} />`;

  const confirm = () => {
    const isNew = rid === 'new';
    const cf =
      CONFIRM[rid] ||
      (CONFIRM[rid] = {
        method: 'none',
        mic: firstMic(),
        beep: null,
        sens: 'm',
        sensor: '',
        delta: 20,
        wait: 3,
        onFail: 'warn',
        count: false,
      });
    const upc = p => {
      Object.assign(cf, typeof p === 'function' ? p(cf) : p);
      l({});
    };
    const kd = KINDS[rkind] || KINDS.ac;
    const watts = Object.keys(kd.read).filter(k => kd.read[k].kind === 'num' && kd.read[k].u === 'W');
    const useP = cf.method === 'power' || cf.method === 'both',
      useS = cf.method === 'sound' || cf.method === 'both';
    const mic = mics19().find(m => m.id === cf.mic);
    const T0 = L.cft || '';
    const runTest = () => {
      l({ cft: 'send' });
      setTimeout(() => l({ cft: 'wait' }), 450);
      setTimeout(() => l({ cft: cf.method === 'none' ? 'none' : 'ok' }), useS ? 1500 : 2300);
    };
    const learnBeep = () => {
      l({ cfl: true });
      setTimeout(() => {
        upc({ beep: { hz: 2600 + Math.round(Math.random() * 6) * 100, ms: 90 + Math.round(Math.random() * 6) * 10 } });
        l({ cfl: false });
        setToast(T('Pitido aprendido.', 'Beep learned.'));
      }, 1700);
    };
    const chk = (L.cfchk || {})[rid] || {};
    const reviewAll = () => {
      const list = buttons.slice(0, 40);
      list.forEach((b, i) =>
        setTimeout(
          () =>
            l(o => ({
              cfchk: {
                ...(o.cfchk || {}),
                [rid]: {
                  ...((o.cfchk || {})[rid] || {}),
                  [b]:
                    rkind === 'tv'
                      ? b === 'Power'
                        ? 'power'
                        : 'none'
                      : rkind === 'ac'
                        ? b === 'Power'
                          ? 'both'
                          : 'sound'
                        : 'sound',
                },
              },
            })),
          120 * (i + 1),
        ),
      );
      l(o => ({ cfchk: { ...(o.cfchk || {}), [rid]: {} } }));
    };
    const res =
      useS && cf.beep
        ? T(
            `Pitido a 0,4 s · ${String(cf.beep.hz / 1000).replace('.', ',')} kHz`,
            `Beep at 0.4 s · ${cf.beep.hz / 1000} kHz`,
          )
        : useP
          ? T(
              `El consumo subió ${readOf(rkind)[cf.sensor]?.v ?? 600} W a los 2,1 s`,
              `Power rose ${readOf(rkind)[cf.sensor]?.v ?? 600} W after 2.1 s`,
            )
          : '';
    const node = (k, ic, lbl) => {
      const order = ['send', 'wait', 'ok'];
      const at = order.indexOf(T0 === 'none' ? 'send' : T0),
        me = order.indexOf(k);
      return html`<span className=${cx('cfnode', at > me && 'done', at === me && T0 !== 'ok' && 'now', T0 === 'ok' && k === 'ok' && 'done')}><i>${html`<${Ic} n=${ic} s=${16} w=${2.2} />`}</i><span>${lbl}</span></span>`;
    };
    const chipOf = v =>
      v === 'sound'
        ? html`<span className="cfchip s"><${Ic} n="ear" s=${12} />${T('Pita', 'Beeps')}</span>`
        : v === 'power'
          ? html`<span className="cfchip p"><${Ic} n="flash" s=${12} />${T('Consumo', 'Power')}</span>`
          : v === 'both'
            ? html`<span className="cfchip b"><${Ic} n="confirmIc" s=${12} />${T('Los dos', 'Both')}</span>`
            : html`<span className="cfchip n">${T('Nada medible', 'Nothing measurable')}</span>`;
    return html`${head(T('Probar', 'Try'), isNew ? T('Control nuevo', 'New remote') : T(...rem[1]), () => {
      if (s.cpFrom === 'disenador') {
        set({ cpFrom: '' });
        if (typeof go === 'function') go('disenador');
      } else go2('remote');
    })}
      <div className="panel-body">
        <div className="card pad col cftest">
          <div className="cfline">${node('send', 'send', T('Envía', 'Sends'))}<i className="cfbar"></i>${node('wait', useS ? 'ear' : useP ? 'flash' : 'nothing', useS ? T('Escucha', 'Listens') : useP ? T('Mide', 'Measures') : T('Nada', 'Nothing'))}<i className="cfbar"></i>${node('ok', 'check', T('Respondió', 'Answered'))}</div>
          ${T0 === 'wait' && useS && html`<div className="cfwave">${Array.from({ length: 24 }, (_, i) => html`<i key=${i} style=${{ animationDelay: i * 0.05 + 's' }}></i>`)}</div>`}
          ${T0 === 'wait' && !useS && useP && html`<div className="cfpow"><i></i></div>`}
          ${T0 === 'ok' && html`<span className="cfres"><${Ic} n="check" s=${15} w=${2.4} />${res}</span>`}
          ${T0 === 'none' && html`<span className="sub">${T('Enviado, sin confirmar.', 'Sent, not confirmed.')}</span>`}
          <button type="button" className="btn pri w" disabled=${T0 === 'send' || T0 === 'wait'} onClick=${runTest}><${Ic} n="send" s=${15} />${T('Probar con «Encender»', 'Try with «Power»')}</button>
        </div>
        <${Row} icon=${(CONFIRM_DEF.find(x => x[0] === cf.method) || CONFIRM_DEF[0])[2]} label=${T(...(CONFIRM_DEF.find(x => x[0] === cf.method) || CONFIRM_DEF[0])[1])} wide><${Tiles} options=${CONFIRM_DEF.map(([v, l0, i]) => [v, T(...l0), i])} value=${cf.method} onChange=${v => upc({ method: v })} label=${T('Cómo confirmar', 'How to confirm')} /><//>
        ${
          useP &&
          html`<div className="sec"><span>${T('Consumo', 'Power use')}</span></div>
          <div className="card pad col" style=${{ gap: 6 }}>
            <div className="cfchart"><svg viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y=${70 - 10 - Math.min(50, cf.delta / 4)} width="300" height=${Math.min(50, cf.delta / 4)} className="cfband" /><path d="M0 60 L120 60 L132 58 L150 24 L170 20 L300 22" className="cfline2" /><line x1="120" y1="4" x2="120" y2="66" className="cfsend" /><line x1=${120 + cf.wait * 30} y1="4" x2=${120 + cf.wait * 30} y2="66" className="cfwait" /></svg><span className="cfl l">${T('envía', 'sends')}</span><span className="cfl r" style=${{ left: Math.min(84, (120 + cf.wait * 30) / 3) + '%' }}>${cf.wait} s</span></div>
            <${Row} icon="flash" label=${T('Sensor', 'Sensor')} wide><select className="sel" value=${cf.sensor} onChange=${e => upc({ sensor: e.target.value })}>${watts.map(k => html`<option key=${k} value=${k}>${T(...kd.read[k].src)}</option>`)}</select><//>
            <${Row} icon="gauge" label=${T('Cambio mínimo', 'Minimum change')}><input type="range" min="2" max="200" step="2" value=${cf.delta} onChange=${e => upc({ delta: +e.target.value })} aria-label=${T('Cambio mínimo', 'Minimum change')} /><span className="out">${cf.delta} W</span><//>
            <${Row} icon="clock" label=${T('Espera hasta', 'Waits up to')}><input type="range" min="1" max="6" step="1" value=${cf.wait} onChange=${e => upc({ wait: +e.target.value })} aria-label=${T('Espera hasta', 'Waits up to')} /><span className="out">${cf.wait} s</span><//>
          </div>`
        }
        ${
          useS &&
          html`<div className="sec"><span>${T('Sonido', 'Sound')}</span></div>
          <div className="card pad col" style=${{ gap: 6 }}>
            <${Row} icon="mic" label=${T('Micrófono', 'Microphone')} wide><select className="sel" value=${cf.mic} onChange=${e => upc({ mic: e.target.value })}>${mics19().map(m => html`<option key=${m.id} value=${m.id}>${T(...m.name)}${m.on ? '' : ' · ' + T('por instalar', 'to install')}</option>`)}</select><//>
            ${mic && !mic.on && html`<div className="irwarn"><${Ic} n="warn" s=${16} w=${2} /><span>${T('Este micrófono todavía no está instalado.', 'This microphone is not installed yet.')}</span><button type="button" className="btn" onClick=${() => go2('', { cpOpen: 'devices' })}><${Ic} n="router" s=${14} />${T('Equipos', 'Devices')}</button></div>`}
            <div className=${cx('cfbeep', L.cfl && 'on')}>
              <span className="spec">${Array.from({ length: 18 }, (_, i) => {
                const pk = cf.beep ? Math.round(((cf.beep.hz - 500) / 4500) * 17) : -9;
                const h = cf.beep ? Math.max(8, 100 - Math.abs(i - pk) * 26) : 8 + ((i * 37) % 23);
                return html`<i key=${i} className=${cx(cf.beep && Math.abs(i - pk) < 1 && 'pk')} style=${{ height: h + '%', animationDelay: i * 0.06 + 's' }}></i>`;
              })}</span>
              <span className="col" style=${{ minWidth: 0, flex: 1 }}><b>${L.cfl ? T('Escuchando…', 'Listening…') : cf.beep ? `${String(cf.beep.hz / 1000).replace('.', LANG === 'es' ? ',' : '.')} kHz · ${cf.beep.ms} ms` : T('Sin pitido aprendido', 'No beep learned')}</b><span className="sub">${L.cfl ? T('Apretá un botón en el control real', 'Press a button on the real remote') : T('El pitido del aparato', 'The device’s beep')}</span></span>
              <button type="button" className="btn" disabled=${L.cfl} onClick=${learnBeep}><${Ic} n="ear" s=${15} />${cf.beep ? T('Volver a aprender', 'Learn again') : T('Aprender', 'Learn')}</button>
            </div>
            <${Row} icon="gauge" label=${T('Sensibilidad', 'Sensitivity')} wide><${Seg} value=${cf.sens} options=${[
              ['l', T('Baja', 'Low')],
              ['m', T('Media', 'Medium')],
              ['h', T('Alta', 'High')],
            ]} onChange=${v => upc({ sens: v })} label=${T('Sensibilidad', 'Sensitivity')} /><//>
            <${Row} icon="loop" label=${T('Contar pitidos', 'Count beeps')}><span className="sub">3 / 3</span><${Tog} on=${!!cf.count} onChange=${v => upc({ count: v })} label=${T('Contar pitidos cuando aprieta varias veces seguidas', 'Count beeps when it presses several times in a row')} /><//>
            <span className="privacy"><${Ic} n="lock" s=${13} />${T('Escucha sólo 3 segundos después de cada envío. No graba.', 'Listens only 3 seconds after each send. Records nothing.')}</span>
          </div>`
        }
        ${
          cf.method !== 'none' &&
          html`<${Row} icon="warn" label=${T('Si no responde', 'If it does not answer')} wide><${Tiles} options=${[
            ['warn', T('Avisar', 'Warn'), 'bell'],
            ['retry', T('Reintentar una vez', 'Retry once'), 'retry'],
            ['none', T('Nada', 'Nothing'), 'nothing'],
          ]} value=${cf.onFail} onChange=${v => upc({ onFail: v })} label=${T('Si no responde', 'If it does not answer')} /><//>`
        }
        ${
          !isNew &&
          html`<div className="sec"><span>${T('Qué confirma cada botón', 'What confirms each button')}</span><button type="button" className="lnk" onClick=${reviewAll}>${T('Revisar todos', 'Check them all')}</button></div>
          <div className="card">${buttons.slice(0, 40).map(b => html`<div key=${b} className="li bli"><${Ic} n="rf" s=${15} c="#5F6E66" /><span className="ell" style=${{ flex: 1, minWidth: 0 }}>${cmdLabel(b)}</span>${chk[b] ? chipOf(chk[b]) : html`<span className="sub">—</span>`}</div>`)}</div>`
        }
      </div>`;
  };

  const create = () =>
    html`<${CreateWizard} onCancel=${back2} toast=${setToast} sub=${(s.cpStack || []).length > 0 || !NAV.length} />`;
  const x19 = { s, set, rid, rem, rkind, buttons, L, l, go2, back2, setToast, head, badge, used, S };
  const panes = {
    '': list,
    remote: () => html`<${RemotePage19} x=${x19} />`,
    history: () => html`<${History19} x=${x19} />`,
    library: () => html`<${Library19} x=${x19} />`,
    create,
    confirm,
  };
  const stageDev = homeModel()
    .symbols()
    .flatMap(x => {
      const r = (x.controls || []).find(c => /^(ir|rf):/.test(c));
      if (!r || !REMOTES[r] || !x.position) return [];
      const p = planPx(x.position);
      return [[x.id, KINDS[x.type] ? KINDS[x.type].icon : x.icon, p.x, p.y, r]];
    });
  return html`<div className="f2 cp2">
    <div className="stage">
      <${PlanBg} />
      ${rooms3().map(([id, n, , at]) => html`<span key=${id} className="room" style=${{ left: at[0], top: at[1] }}>${T(...n)}</span>`)}
      ${stageDev.map(([id, ic, x, y, r]) => html`<button key=${id} type="button" className=${cx('psym btnsym', (view === 'remote' || view === 'history' || view === 'confirm') && rid === r && 'picked')} style=${{ left: x, top: y }} onClick=${() => go2('remote', { cpRemote: r })} title=${T(...REMOTES[r][1])}><${Ic} n=${ic} s=${20} /></button>`)}
      <span className="stage-hint">${T('Tocá un aparato para abrir su control aprendido', 'Tap a device to open its learned remote')}</span>
      ${toastMsg && html`<div className="toast">${toastMsg}</div>`}
    </div>
    <aside className="panel">${(panes[!rem && rid !== 'new' && ['remote', 'history', 'confirm'].includes(view) ? '' : view] || list)()}</aside>
  </div>`;
}

const haDevices19 = () => {
  const m = homeModel();
  const reg = m.ha().registry || {};
  return Object.keys(m.ha().states || {}).flatMap(id => {
    const kind = Object.keys(DEVICE_DOMAINS).find(k => DEVICE_DOMAINS[k].includes(id.split('.')[0]));
    if (!kind) return [];
    const r = reg[id] || {};
    const name = devName(id);
    const area = m.entityPlace(id);
    return [{ id, kind, name: [name, name], via: r.platform || '', area: [area, area] }];
  });
};

function CreateWizard({ onCancel, toast, sub }) {
  const [w, setW] = useState({
    step: 1,
    kind: '',
    how: 'learn',
    sig: 'ir',
    rxEm: 'a',
    txEm: 'a',
    design: 'modern',
    method: 'learn',
    idx: 0,
    status: {},
    phase: 'idle',
    verdict: '',
    extras: [],
    more: null,
    xname: '',
    xphase: 'idle',
    xha: '',
    name: '',
    lib: null,
    entity: '',
    ha: {},
  });
  const u = p => setW(o => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
  const [last, send, setLast] = useSend19();
  const custom = w.kind === 'custom';
  const kind = custom ? STORE.kind : w.kind || 'ac';
  if (w.kind) READ = readOf(kind);
  const designs = useMemo(
    () => {
      const own = STORE.s.id && STORE.s.cpFor === STORE.s.id ? homeModel().symbol(STORE.s.id) : null;
      const ents = own ? own.entities : undefined;
      return w.kind && !custom
        ? Object.fromEntries(DESIGN_DEF.map(([id]) => [id, buildDesign(w.kind, id, undefined, ents)]))
        : {};
    },
    [w.kind],
  );
  const HA19 = useMemo(haDevices19, []);
  const ctls = custom ? [] : designs[w.design] || [];
  const cmds = designCmds(ctls);
  const cur = cmds[w.idx];
  const learnedN = cmds.filter(cm => w.status[cm] === 'ok').length;
  const skippedN = cmds.filter(cm => w.status[cm] === 'skip').length;
  const haEnt = HA19.find(d => d.id === w.entity) ||
    HA19.find(d => d.kind === kind) ||
    HA19[0] || { id: '', kind, name: ['', ''], via: '', area: ['', ''] };
  const haCmd = cm => (cm in w.ha ? w.ha[cm] : guessHa(haEnt.kind, cm));
  const haN = cmds.filter(cm => haCmd(cm)).length;
  useEffect(() => {
    if (w.phase !== 'listen') return;
    const t = setTimeout(() => u({ phase: 'got' }), 1300);
    return () => clearTimeout(t);
  }, [w.phase, w.idx]);
  useEffect(() => {
    if (w.xphase !== 'listen') return;
    const t = setTimeout(() => u({ xphase: 'got' }), 1300);
    return () => clearTimeout(t);
  }, [w.xphase]);
  const nextBtn = () =>
    u(o => {
      const i = cmds.findIndex((cm, j) => j > o.idx && !o.status[cm]);
      return { idx: i >= 0 ? i : Math.min(cmds.length - 1, o.idx + 1), phase: 'idle', verdict: '' };
    });
  const sigName = w.sig === 'rf' ? T('Radio (RF)', 'Radio (RF)') : T('Infrarrojo (IR)', 'Infrared (IR)');
  const STEPS = [
    [1, T('Aparato y cómo se maneja', 'Device and how it is run')],
    [2, T('Diseño de partida', 'Starting design')],
    [
      3,
      w.how === 'ha'
        ? T('Comandos de Home Assistant', 'Home Assistant commands')
        : T('Aprender los botones', 'Learn the buttons'),
    ],
    [4, T('Botones que faltan', 'Missing buttons')],
    [5, T('Nombre', 'Name')],
  ].filter(([n]) => !(custom && n === 2) && !(w.how === 'none' && n === 3) && !(custom && w.how === 'ha' && n === 3));
  const pos = Math.max(
    0,
    STEPS.findIndex(([n]) => n === w.step),
  );
  const goNext = () => u({ step: STEPS[pos + 1] ? STEPS[pos + 1][0] : w.step });
  const goBack = () => (pos > 0 ? u({ step: STEPS[pos - 1][0] }) : onCancel());
  const fakeS = {
    kind,
    controls: ctls,
    ctlVal: valsFor(ctls),
    canvas: {
      rows: 0,
      radius: 26,
      style: '',
      body: '',
      accent: KIND_COLOR[kind] || '',
      ...designCanvas(kind, w.design),
    },
    symStyle: '',
  };
  const noSignal = c => {
    const cc = (c.cmds || []).filter(cm => cm && cm[0] !== '@');
    if (!cc.length) return false;
    return w.how === 'ha' ? !cc.some(cm => haCmd(cm)) : w.how === 'none' ? true : !cc.some(cm => w.status[cm] === 'ok');
  };
  const extraCtl = x => newCtl('cButton', { name: x.name, cmds: [x.name], panel: { form: 'pill' } });
  const finish = () => {
    const name = w.name || T('Control de ', 'Remote of ') + T(KIND_NAME[kind][0], KIND_NAME[kind][1]).toLowerCase();
    const via = w.how === 'ha' ? 'ha' : w.sig;
    const id = (via === 'ir' || via === 'rf' ? via : 'hm') + ':r' + Date.now().toString(36);
    const learned =
      w.how === 'learn'
        ? [...cmds.filter(cm => w.status[cm] === 'ok'), ...w.extras.filter(x => x.ok).map(x => x.name)]
        : [];
    REMOTES[id] = [via, [name, name], via === 'ha' ? cmds.filter(cm => haCmd(cm)) : learned];
    REMOTE_KIND[id] = kind;
    const all = packGrid([...ctls.map(c => ({ ...c })), ...w.extras.map(extraCtl)]);
    const own = STORE.s.id && STORE.s.cpFor === STORE.s.id ? STORE.s : null;
    const link = { id: via === 'ha' ? 'ha:' + haEnt.id : id, via };
    const links = own
      ? own.links && [{ ...link, kind, name: [name, name] }, ...own.links]
      : kindLinks(kind) && !custom
        ? [{ ...kindLinks(kind)[0], ...link }, ...kindLinks(kind).slice(1)]
        : null;
    if (!own) showState({ ...productInit(kind), id: '' });
    storeSet({
      controls: all,
      ctlVal: valsFor(all),
      via,
      remote: id,
      name: own ? own.name : name,
      tmpl: kind,
      design: custom ? 'custom' : w.design,
      dsel: '',
      dnew: '',
      dstep: '',
      dsnap: null,
      cpview: '',
      cpFor: '',
      cpFrom: '',
      links,
      canvas: {
        rows: 0,
        radius: 26,
        style: '',
        body: '',
        accent: KIND_COLOR[kind] || '',
        ...designCanvas(kind, custom ? 'full' : w.design),
      },
    });
    const miss =
      w.how === 'learn' ? cmds.length - learnedN : w.how === 'none' ? cmds.length + w.extras.length : cmds.length - haN;
    toast(
      miss > 0
        ? T(
            `Control creado. ${miss} botones sin señal: se ven atenuados con «!».`,
            `Remote created. ${miss} buttons without a signal: they look dimmed with «!».`,
          )
        : T('Control creado.', 'Remote created.'),
    );
    if (typeof go === 'function') go('disenador');
  };
  const sameType = LIB.filter(
    x =>
      w.kind &&
      ((w.kind === 'tv' && x[1](T) === T('Tele', 'TV')) ||
        (w.kind === 'ac' && x[1](T) === T('Aire', 'AC')) ||
        (w.kind === 'fan' && x[2] === 'RF')),
  );
  const HOW = [
    [
      'learn',
      'rf',
      T('Aprendiendo las señales de su control', 'Learning its remote’s signals'),
      T('Infrarrojo o radio, con un emisor de la casa', 'Infrared or radio, with an emitter at home'),
    ],
    [
      'ha',
      'cmd',
      T('Con comandos de Home Assistant', 'With Home Assistant commands'),
      T('Zigbee, Wi-Fi o la app de la marca', 'Zigbee, Wi-Fi or the brand’s app'),
    ],
    [
      'none',
      'tune',
      T('Sin señales por ahora', 'No signals for now'),
      T('Armás los botones y les ponés señal después', 'You set up the buttons and give them a signal later'),
    ],
  ];

  const learnCard = (
    label,
    phase,
    onListen,
    onTry,
    onSave,
    onAgain,
    onSkip,
    extra,
  ) => html`<div className="learncard l19">
    ${extra}
    <b className="lc-name">${label}</b>
    <button type="button" className=${cx('listen', phase === 'listen' && 'on', phase !== 'idle' && phase !== 'listen' && 'got')} onClick=${onListen} disabled=${phase !== 'idle' && phase !== 'listen'}>
      <span className="lring"></span><span className="lring r2"></span>
      <span className="lbtn"><${Ic} n=${phase === 'idle' || phase === 'listen' ? 'rf' : 'check'} s=${28} w=${2} /></span>
      <span className="sub">${phase === 'listen' ? T(`Apretá «${label}» en el control real`, `Press «${label}» on the real remote`) : phase === 'idle' ? T('Tocá para escuchar', 'Tap to listen') + ' · ' + T(...em19(w.rxEm).name) : T('Señal recibida', 'Signal received')}</span>
    </button>
    ${phase !== 'idle' && phase !== 'listen' && html`<div className="sigline"><span className="dot y"></span><span className="col" style=${{ minWidth: 0, flex: 1 }}><b className="ell">${W('CreateWizard.proto', '')}</b><span className="sub">${T('Aprendida con', 'Learned with')} ${T(...em19(w.rxEm).name)}</span></span><span className="wavemini"><${Wave} w=${120} h=${22} seed=${(label || 'x').length + 3} /></span></div>`}
    <div className="lc-acts">
      ${
        phase === 'idle' || phase === 'listen'
          ? html`${onSkip && html`<button type="button" className="btn" onClick=${onSkip}>${T('Mi control no lo tiene', 'My remote lacks it')}</button>`}`
          : html`
        <button type="button" className="btn" onClick=${onAgain}><${Ic} n="undo" s=${15} />${T('Repetir', 'Again')}</button>
        <button type="button" className="btn" onClick=${onTry}><${Ic} n="send" s=${15} />${T('Probar', 'Try')}</button>
        <button type="button" className="btn pri" onClick=${onSave}><${Ic} n="check" s=${15} w=${2.4} />${T('Guardar botón', 'Save button')}</button>`
      }
    </div>
  </div>`;
  return html`<div className="sheet-head cp-head"><button type="button" className="ib" data-hm-back=${pos > 0 || sub ? '' : undefined} onClick=${goBack} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><div className="col" style=${{ minWidth: 0 }}><b style=${{ fontSize: 17, fontWeight: 500 }}>${T('Control nuevo', 'New remote')}</b><span className="sub">${T('Paso', 'Step')} ${pos + 1} ${T('de', 'of')} ${STEPS.length} · ${STEPS[pos][1]}</span></div><span></span></div>
    <div className="wzbar">${STEPS.map(([n, l], i) => html`<span key=${n} className=${cx('wz', i < pos && 'done', i === pos && 'on')} title=${l}>${i < pos ? html`<${Ic} n="check" s=${11} w=${3} />` : i + 1}</span>`)}</div>
    <${SendBar19} last=${last} setLast=${setLast} />
    <div className="panel-body">
      ${
        w.step === 1 &&
        html`<div className="col" style=${{ gap: 12 }}>
        <span className="mini">${T('Qué aparato', 'Which device')}</span>
        <div className="gtiles four">${[...KIND_LIST, 'custom'].map(k => html`<button key=${k} type="button" className=${cx('gtile', w.kind === k && 'on')} onClick=${() => u({ kind: k, how: VIA_DEF[k] === 'ha' ? 'ha' : 'learn', sig: VIA_DEF[k] === 'rf' ? 'rf' : 'ir', status: {}, idx: 0, ha: {}, entity: '' })}><${Ic} n=${KIND_NAME[k][2]} s=${20} /><span>${k === 'custom' ? T('Sin plantilla', 'No template') : T(KIND_NAME[k][0], KIND_NAME[k][1])}</span></button>`)}</div>
        ${
          w.kind &&
          html`<span className="mini">${T('Cómo se maneja', 'How it is run')}</span>
        <div className="howlist">${HOW.map(([v, ic, n, d]) => html`<button key=${v} type="button" className=${cx('howcard', w.how === v && 'on')} onClick=${() => u({ how: v })} aria-pressed=${w.how === v}><span className="tile"><${Ic} n=${ic} s=${18} /></span><span className="col" style=${{ minWidth: 0 }}><b>${n}</b><span className="sub">${d}</span></span><span className="radio"><i></i></span></button>`)}</div>`
        }
        ${
          w.kind &&
          w.how === 'learn' &&
          html`<div className="card pad col" style=${{ gap: 10 }}>
          <${Seg} value=${w.sig} options=${[
            ['ir', T('Infrarrojo (IR)', 'Infrared (IR)')],
            ['rf', T('Radio (RF)', 'Radio (RF)')],
          ]} onChange=${v => u({ sig: v })} label=${T('Señal', 'Signal')} />
          <${EmitterPick} value=${w.rxEm} onChange=${v => u({ rxEm: v })} sig=${w.sig.toUpperCase()} mode="rx" icon="ear" label=${T('Aprende con', 'Learns with')} />
          <${EmitterPick} value=${w.txEm} onChange=${v => u({ txEm: v })} sig=${w.sig.toUpperCase()} mode="tx" icon="send" label=${T('Envía con', 'Sends with')} />
          ${w.rxEm !== w.txEm && html`<span className="sub">${T('Aprendés acá con un equipo y el control envía con el otro. Cada botón puede cambiarlo después.', 'You learn here with one device and the remote sends with the other. Each button can change it later.')}</span>`}
        </div>`
        }
        ${
          w.kind &&
          w.how === 'ha' &&
          html`<div className="card pad col" style=${{ gap: 8 }}>
          <span className="mini">${T('Aparato de Home Assistant', 'Home Assistant device')}</span>
          <div className="halist">${HA19.map(d => html`<button key=${d.id} type="button" className=${cx('harow', haEnt.id === d.id && 'on')} onClick=${() => u({ entity: d.id, ha: {} })}><span className="tile"><${Ic} n=${kindIc(d.kind)} s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...d.name)}</b><span className="sub ell">${withPlace(d.via, d.area)}</span></span><span className="radio"><i></i></span></button>`)}</div>
        </div>`
        }
        ${w.kind && w.how === 'none' && html`<div className="note"><${Ic} n="info" s=${15} /><span>${T('Los botones de la plantilla quedan atenuados con «!» hasta que les pongas una señal o un comando.', 'The template’s buttons stay dimmed with «!» until you give them a signal or a command.')}</span><span></span></div>`}
      </div>`
      }
      ${
        w.step === 2 &&
        html`<div className="col" style=${{ gap: 10 }}>
        <span className="mini">${T('Elegí cómo arranca. Después se puede cambiar todo.', 'Choose how it starts. Everything can be changed later.')}</span>
        ${DESIGN_DEF.map(
          ([
            id,
            n,
            d,
            ic,
          ]) => html`<button key=${id} type="button" className=${cx('dcard', w.design === id && 'on')} onClick=${() => u({ design: id, status: {}, idx: 0 })}>
          <span className="dmini"><span className="ctlmini-in"><${ControlBody} s=${{ ...fakeS, controls: designs[id] || [], ctlVal: valsFor(designs[id] || []), canvas: { ...fakeS.canvas, ...designCanvas(kind, id) } }} set=${() => {}} mode="use" /></span></span>
          <span className="col" style=${{ gap: 4, minWidth: 0 }}><b><${Ic} n=${ic} s=${15} /> ${T(...n)}</b><span className="sub">${T(...d)}</span><span className="sub">${(designs[id] || []).length} ${T('botones', 'buttons')}</span></span>
          <span className="radio"><i></i></span>
        </button>`,
        )}
      </div>`
      }
      ${
        w.step === 3 &&
        w.how === 'ha' &&
        html`<div className="col" style=${{ gap: 10 }}>
        <div className="row" style=${{ gap: 10 }}><span className="tile g"><${Ic} n=${kindIc(haEnt.kind)} s=${17} /></span><span className="col" style=${{ minWidth: 0, flex: 1 }}><b className="ell">${T(...haEnt.name)}</b><span className="sub ell">${haEnt.id} · ${haEnt.via}</span></span><span className="kchip on">${haN} / ${cmds.length}</span></div>
        <div className="learnprev"><span className="ctlmini-in"><${ControlBody} s=${fakeS} set=${() => {}} mode="use" dim=${noSignal} /></span></div>
        <${SBox24} cls="card hacmds" max="min(46vh, 380px)">${cmds.map(cm => {
          const a = haCmd(cm);
          return html`<div key=${cm} className=${cx('li hacmd', !a && 'miss')}>
          <i className=${cx('led', a ? 'ha' : 'off')}></i>
          <span className="col" style=${{ minWidth: 0 }}><span className="ell">${cmdLabel(cm)}</span>${!a && html`<span className="sub">${T('Sin comando: queda atenuado', 'No command: it stays dimmed')}</span>`}</span>
          <span className="row" style=${{ gap: 4 }}><select className="sel sm" value=${a} onChange=${e => u(o => ({ ha: { ...o.ha, [cm]: e.target.value } }))} aria-label=${T('Comando de', 'Command of') + ' ' + cmdLabel(cm)}><option value="">${T('Ninguno', 'None')}</option>${(HA_ACT19[haEnt.kind] || []).map(x => html`<option key=${x} value=${x}>${x}</option>`)}</select><button type="button" className="ib sm" disabled=${!a} onClick=${() => send(cmdLabel(cm), '', { ha: DOMAIN19[haEnt.kind] + '.' + a })} title=${T('Probar', 'Try')} aria-label=${T('Probar', 'Try')}><${Ic} n="send" s=${15} /></button></span>
        </div>`;
        })}<//>
      </div>`
      }
      ${
        w.step === 3 &&
        w.how === 'learn' &&
        html`<div className="col" style=${{ gap: 10 }}>
        ${!custom && html`<div className="fntabs two"><button type="button" className=${cx('fntab', w.method === 'learn' && 'on')} onClick=${() => u({ method: 'learn' })}><${Ic} n="rf" s=${17} /><span>${T('Aprender con el control', 'Learn with the remote')}</span></button><button type="button" className=${cx('fntab', w.method === 'lib' && 'on')} onClick=${() => u({ method: 'lib' })}><${Ic} n="db" s=${17} /><span>${T('Traer de la biblioteca', 'Bring from the library')}</span></button></div>`}
        ${
          custom
            ? html`<div className="note"><${Ic} n="info" s=${15} /><span>${T('Sin plantilla no hay lista: en el paso siguiente agregás tus botones.', 'With no template there is no list: add your buttons in the next step.')}</span><span></span></div>`
            : w.method === 'lib'
              ? html`<${SBox24} cls="card" max="min(44vh, 360px)">${(sameType.length ? sameType : LIB).map(x => html`<button key=${x[0]} type="button" className=${cx('li rli', w.lib === x[0] && 'on')} onClick=${() => u({ lib: x[0], status: Object.fromEntries(cmds.map(cm => [cm, 'ok'])) })}><span className="tile"><${Ic} n="db" s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b>${x[0]} · ${x[1](T)}</b><span className="sub">${typeof x[3] === 'function' ? x[3](T) : x[3]} · ${x[4]} ${T('botones', 'buttons')}</span></span>${w.lib === x[0] ? html`<${Ic} n="check" s=${16} w=${2.4} c="#3F8F5F" />` : html`<span></span>`}<span></span></button>`)}<//>`
              : html`
          <div className="learnprev"><span className="ctlmini-in"><${ControlBody} s=${fakeS} set=${() => {}} mode="use" dim=${noSignal} cur=${c => (c.cmds || []).includes(cur)} /></span><span className="lp-count"><b>${learnedN}</b> / ${cmds.length}${skippedN ? ` · ${skippedN} ${T('salteados', 'skipped')}` : ''}</span></div>
          ${
            learnedN >= 1 &&
            learnedN < cmds.length &&
            !w.recNo &&
            LIBS.some(x => x.rec) &&
            html`<div className="recog"><span className="tile g"><${Ic} n="target" s=${17} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${RECOG[kind] ? RECOG[kind][0] : W('CreateWizard.recog', '')}</b><span className="sub ell">${T('Coincide', 'Matches')} ${RECOG[kind] ? RECOG[kind][1] : 94} %</span></span><button type="button" className="btn pri" onClick=${() => {
              u({
                status: Object.fromEntries(cmds.map(cm => [cm, 'ok'])),
                lib: RECOG[kind] ? RECOG[kind][0] : W('CreateWizard.recog', ''),
              });
              toast(T('Se cargaron todos los botones de la biblioteca.', 'All buttons were loaded from the library.'));
            }}>${T('Traer todos', 'Bring them all')}</button><button type="button" className="ib sm" onClick=${() => u({ recNo: true })} title=${T('No es ese', 'Not that one')}><${Ic} n="close" s=${14} w=${2} /></button></div>`
          }
          ${
            cur &&
            learnCard(
              cmdLabel(cur),
              w.status[cur] === 'ok' ? 'saved' : w.phase,
              () => u({ phase: w.phase === 'listen' ? 'idle' : 'listen' }),
              () => send(cmdLabel(cur), w.txEm),
              () => {
                u(o => ({ status: { ...o.status, [cur]: 'ok' } }));
                setTimeout(nextBtn, 250);
              },
              () => u(o => ({ status: { ...o.status, [cur]: undefined }, phase: 'listen' })),
              () => {
                u(o => ({ status: { ...o.status, [cur]: 'skip' } }));
                nextBtn();
              },
              html`<span className="sub">${T('Botón', 'Button')} ${w.idx + 1} ${T('de', 'of')} ${cmds.length}${w.status[cur] === 'ok' ? ' · ' + T('guardado', 'saved') : ''}</span>`,
            )
          }`
        }
        ${!custom && html`<${SBox24} cls="card blist" max="min(40vh, 330px)" sel=".bstat.on" focus=${w.idx}>${cmds.map((cm, i) => html`<button key=${cm} type="button" className=${cx('li bstat', i === w.idx && w.method === 'learn' && 'on')} onClick=${() => u({ idx: i, phase: 'idle', method: w.method === 'lib' ? 'lib' : 'learn' })}><span className=${cx('bs', w.status[cm] || 'todo')}>${w.status[cm] === 'ok' ? html`<${Ic} n="check" s=${11} w=${3} />` : w.status[cm] === 'skip' ? '–' : i + 1}</span><span className="ell">${cmdLabel(cm)}</span><span className="sub">${w.status[cm] === 'ok' ? T('guardado', 'saved') : w.status[cm] === 'skip' ? T('salteado', 'skipped') : ''}</span></button>`)}<//>`}
      </div>`
      }
      ${
        w.step === 4 &&
        html`<div className="col" style=${{ gap: 12 }}>
        ${
          w.more === null
            ? html`<div className="askcard">
          <span className="tile g big"><${Ic} n="plus" s=${22} /></span>
          <b>${custom ? T('¿Agregamos los botones de tu control?', 'Shall we add your remote’s buttons?') : T('¿Tu control tiene botones que la plantilla no tiene?', 'Does your remote have buttons the template lacks?')}</b>
          <div className="grid2"><button type="button" className="btn" onClick=${() => {
            u({ more: false });
            goNext();
          }}>${T('No, seguir', 'No, go on')}</button><button type="button" className="btn pri" onClick=${() => u({ more: true })}>${T('Sí, agregar', 'Yes, add them')}</button></div>
        </div>`
            : html`
          <span className="mini">${T('Botones de tu control que la plantilla no tiene', 'Buttons of your remote the template lacks')}</span>
          <input className="tx" value=${w.xname} placeholder=${T('Nombre del botón, ej.: Luz del display', 'Button name, e.g. Display light')} onInput=${e => u({ xname: e.target.value })} />
          ${
            w.how === 'learn' &&
            w.xname &&
            learnCard(
              w.xname,
              w.xphase,
              () => u({ xphase: w.xphase === 'listen' ? 'idle' : 'listen' }),
              () => send(w.xname, w.txEm),
              () => u(o => ({ extras: [...o.extras, { name: o.xname, ok: true }], xname: '', xphase: 'idle' })),
              () => u({ xphase: 'listen' }),
              null,
              null,
            )
          }
          ${w.how === 'ha' && html`<div className="row" style=${{ gap: 6 }}><select className="sel" value=${w.xha} onChange=${e => u({ xha: e.target.value })} aria-label=${T('Comando', 'Command')}><option value="">${T('Sin comando', 'No command')}</option>${(HA_ACT19[haEnt.kind] || []).map(x => html`<option key=${x} value=${x}>${x}</option>`)}</select><button type="button" className="btn pri" disabled=${!w.xname} onClick=${() => u(o => ({ extras: [...o.extras, { name: o.xname, ha: o.xha }], xname: '', xha: '' }))}><${Ic} n="plus" s=${15} w=${2.2} />${T('Agregar', 'Add')}</button></div>`}
          ${w.how === 'none' && html`<button type="button" className="btn pri" disabled=${!w.xname} onClick=${() => u(o => ({ extras: [...o.extras, { name: o.xname }], xname: '' }))}><${Ic} n="plus" s=${15} w=${2.2} />${T('Agregar botón sin señal', 'Add button with no signal')}</button>`}
          <${SBox24} cls="card" max="min(32vh, 260px)">${w.extras.length ? w.extras.map(x => html`<div key=${x.name} className="li lrow"><i className=${cx('led', x.ok ? 'ok' : x.ha ? 'ha' : 'off')}></i><span className="col" style=${{ minWidth: 0 }}><span className="ell">${x.name}</span><span className="sub ell">${x.ok ? T('Señal guardada', 'Signal saved') : x.ha ? DOMAIN19[haEnt.kind] + '.' + x.ha : T('Sin señal: atenuado con «!»', 'No signal: dimmed with «!»')}</span></span><button type="button" className="ib sm danger" onClick=${() => u(o => ({ extras: o.extras.filter(q => q !== x) }))} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button></div>`) : html`<div className="li"><span></span><span className="sub">${T('Ninguno todavía', 'None yet')}</span><span></span></div>`}<//>`
        }
      </div>`
      }
      ${
        w.step === 5 &&
        html`<div className="col" style=${{ gap: 10 }}>
        <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${w.name} placeholder=${T('Control de ', 'Remote of ') + T(KIND_NAME[kind][0], KIND_NAME[kind][1]).toLowerCase()} onInput=${e => u({ name: e.target.value })} /><//>
        <div className="sumgrid">
          <span><${Ic} n=${KIND_NAME[kind][2]} s=${16} /><b>${custom ? T('Sin plantilla', 'No template') : T(KIND_NAME[kind][0], KIND_NAME[kind][1]) + ' · ' + T(...DESIGN_DEF.find(d => d[0] === w.design)[1])}</b></span>
          <span><${Ic} n=${w.how === 'ha' ? 'cmd' : w.how === 'none' ? 'tune' : w.sig} s=${16} /><b>${w.how === 'ha' ? withPlace(T(...haEnt.name), [haEnt.via, haEnt.via]) : w.how === 'none' ? T('Sin señales', 'No signals') : sigName}</b></span>
          ${w.how === 'learn' && html`<span><${Ic} n="ear" s=${16} /><b>${T(...em19(w.rxEm).name)}</b></span><span><${Ic} n="send" s=${16} /><b>${T(...em19(w.txEm).name)}</b></span>`}
          <span><i className="led ok"></i><b>${w.how === 'learn' ? learnedN + w.extras.filter(x => x.ok).length : w.how === 'ha' ? haN + w.extras.filter(x => x.ha).length : 0} ${T('con señal', 'with a signal')}</b></span>
          <span><i className="led off"></i><b>${w.how === 'learn' ? cmds.length - learnedN + w.extras.filter(x => !x.ok).length : w.how === 'ha' ? cmds.length - haN + w.extras.filter(x => !x.ha).length : cmds.length + w.extras.length} ${T('sin señal', 'without a signal')}</b></span>
        </div>
        <div className="learnprev"><span className="ctlmini-in"><${ControlBody} s=${{ ...fakeS, controls: packGrid([...ctls, ...w.extras.map(extraCtl)]) }} set=${() => {}} mode="use" dim=${c => (w.extras.some(x => x.name === (c.cmds || [])[0]) ? !w.extras.find(x => x.name === c.cmds[0]).ok && !w.extras.find(x => x.name === c.cmds[0]).ha : noSignal(c))} /></span></div>
      </div>`
      }
    </div>
    <div className="wzfoot">
      <button type="button" className="btn" onClick=${goBack}>${pos === 0 ? T('Cancelar', 'Cancel') : T('Atrás', 'Back')}</button>
      ${w.step === 5 ? html`<button type="button" className="btn pri" onClick=${finish}><${Ic} n="check" s=${15} w=${2.4} />${T('Crear el control', 'Create the remote')}</button>` : w.step === 4 && w.more === null ? html`<span></span>` : html`<button type="button" className="btn pri" disabled=${w.step === 1 && !w.kind} onClick=${goNext}>${T('Siguiente', 'Next')}<${Ic} n="chevRight" s=${15} w=${2.2} /></button>`}
    </div>`;
}

function RemotePage19({ x }) {
  const { s, rid, rem, rkind, buttons, go2, setToast, head, badge, S, set } = x;
  const [last, send, setLast] = useSend19();
  const [add, setAdd] = useState(false);
  const R = (x.L.rs || {})[rid] || {};
  const tx = R.tx || (rem[0] === 'ir' ? 'irl' : 'a');
  const design = designOf23(rid, rkind);
  const pieces = design
    ? piecesOf19(design.controls)
    : buttons.map(b => ({ id: b, name: cmdLabel(b), icon: 'push', type: T('Botón', 'Button'), cmds: [b] }));
  const openDesigner = () => {
    openRemote23(rid, rkind);
    storeSet({ dsel: '', dtab: 'ctl' });
    if (typeof go === 'function') go('disenador');
  };
  const ACTS = [
    ['design', T('Editar', 'Edit'), openDesigner, true],
    ['confirmIc', T('Probar', 'Try'), () => go2('confirm', { cpFrom: '' })],
    ['dup', T('Duplicar', 'Duplicate'), () => dupRemote20(x)],
  ];
  return html`${head(T(...rem[1]), `${pieces.length} ${T('botones', 'buttons')} · ${T('envía con', 'sends with')} ${rem[0] === 'ha' ? 'Home Assistant' : T(...em19(tx).name)}`, x.back2, badge(rem[0].toUpperCase()))}
    <${SendBar19} last=${last} setLast=${setLast} />
    <div className="panel-body">
      <div className="acts19">${ACTS.map(([ic, n, fn, pri]) => html`<button key=${n} type="button" className=${cx('act19', pri && 'pri')} onClick=${fn}><${Ic} n=${ic} s=${19} /><span>${n}</span></button>`)}</div>
      <div className="sec"><span>${T('Botones', 'Buttons')} · ${pieces.length}</span></div>
      <${ButtonsList19} pieces=${pieces} learned=${buttons} haOf=${
        rem[0] === 'ha'
          ? cm => {
              const g = guessHa(rkind, cm);
              return g ? DOMAIN19[rkind] + '.' + g : '';
            }
          : null
      } onSend=${(n, ha) => send(n, tx, ha ? { ha } : {})} onHistory=${cm => {
        x.l({ btn: cm, htab: 'sig' });
        go2('history');
      }} onSelect=${
        design
          ? id => {
              openRemote23(rid, rkind);
              storeSet({ dsel: id, dstep: '', dnew: '', dsnap: null, dmode: 'edit' });
              if (typeof go === 'function') go('disenador');
            }
          : null
      } toast=${setToast} view=${true} />
    </div>`;
}

function History19({ x }) {
  const { rid, rem, rkind, go2, setToast, head, L, l } = x;
  const [last, send, setLast] = useSend19();
  const [ask, setAsk] = useState(false);
  const btn = L.btn || 'Power';
  const tab = ['sig', 'sends', 'tests', 'code'].includes(L.htab) ? L.htab : 'sig';
  const proto = W('History19.proto', null);
  const SENDS = W('History19.sends', []);
  return html`${head(cmdLabel(btn), T(...rem[1]), x.back2, html`<button type="button" className="ib danger" onClick=${() => setAsk(true)} title=${T('Borrar botón', 'Delete button')} aria-label=${T('Borrar botón', 'Delete button')}><${Ic} n="trash" s=${17} /></button>`)}
    <${SendBar19} last=${last} setLast=${setLast} />
    <div className="panel-body">
      ${
        ask &&
        html`<${ConfirmBar} text=${T(`¿Borrar «${cmdLabel(btn)}»? Los botones que lo usan quedan sin señal.`, `Delete «${cmdLabel(btn)}»? Buttons using it are left with no signal.`)} yes=${T('Borrar', 'Delete')} onYes=${() => {
          setAsk(false);
          setToast(T('Borrado.', 'Deleted.'));
          x.back2();
        }} onNo=${() => setAsk(false)} />`
      }
      <div className="hsum">
        <span className="hs-led"><i className="led ok"></i></span>
        <span className="col" style=${{ minWidth: 0, flex: 1 }}><b>${proto || cmdLabel(btn)}</b>${homeGiven() ? html`<span className="sub">${T('Sin dato', 'No data')}</span>` : html`<span className="sub">${W('History19.learned', '')} ${T(...em19('b').name)}</span><span className="sub">${T('Envía con', 'Sends with')} ${T(...em19('a').name)} · ${T('lo usa «Encendido»', 'used by «Power»')}</span>`}</span>
        <button type="button" className="btn pri" onClick=${() => send(cmdLabel(btn), 'a')}><${Ic} n="send" s=${15} />${T('Probar', 'Try')}</button>
      </div>
      <${Seg} value=${tab} options=${[
        ['sig', T('Señal', 'Signal')],
        ['sends', T('Envíos', 'Sends')],
        ['tests', T('Respuestas', 'Responses')],
        ['code', T('Código', 'Code')],
      ]} onChange=${v => l({ htab: v })} label=${T('Vista', 'View')} />
      ${
        tab === 'sig' &&
        html`<div className="col" style=${{ gap: 8 }}>
        <div className="scope19">${homeGiven() ? html`<span className="sub" style=${{ display: 'grid', placeItems: 'center', height: 70 }}>${T('Sin dato', 'No data')}</span>` : html`<${Wave} h=${70} seed=${11} /><span className="sc-ax"><span>0 ms</span><span>54 ms</span><span>108 ms</span></span>`}</div>
        <div className="kv19">${[
          [T('Pulsos', 'Pulses'), '67'],
          [T('Duraciones', 'Durations'), '560 · 1690 · 4500 · 9000 µs'],
          [T('Repeticiones vistas', 'Repeats seen'), '2'],
          [T('Portadora', 'Carrier'), '38 kHz'],
        ].map(([a, b]) => html`<div key=${a}><span className="sub">${a}</span><b>${homeGiven() ? '—' : b}</b></div>`)}</div>
      </div>`
      }
      ${tab === 'sends' && html`<div className="tl19">${!SENDS.length && html`<span className="sub">${T('Sin dato', 'No data')}</span>`}${SENDS.map(([t, e, v], i) => html`<div key=${i} className="tl-row"><i className=${cx('led', v === 'yes' ? 'ok' : v === 'no' ? 'bad' : 'off')}></i><span className="col" style=${{ minWidth: 0, flex: 1 }}><b>${t}</b><span className="sub">${T('con', 'with')} ${T(...em19(e).name)}</span></span><span className=${cx('vchip', v || 'none')}>${v === 'yes' ? T('Respondió', 'Answered') : v === 'no' ? T('No respondió', 'No answer') : T('Sin confirmar', 'Not confirmed')}</span></div>`)}</div>`}
      ${
        tab === 'tests' &&
        html`<div className="col" style=${{ gap: 8 }}>
        <div className="kv19">${[
          [T('Respondió', 'Answered'), W('History19.answered', '') || '—'],
          [T('Última prueba', 'Last test'), W('History19.lastTest', '') || '—'],
        ].map(([a, b]) => html`<div key=${a}><span className="sub">${a}</span><b>${b}</b></div>`)}</div>
        <span className="mini">${T('Nota', 'Note')}</span>
        <textarea className="tx ta" value=${L.obs} placeholder=${T('Por ejemplo: hay que apretar dos veces', 'E.g. it needs two presses')} onInput=${e => l({ obs: e.target.value })}></textarea>
        <div className="foot19"><span></span><button type="button" className="btn pri" disabled=${!L.obs} onClick=${() => setToast(T('Nota guardada.', 'Note saved.'))}><${Ic} n="check" s=${15} w=${2.4} />${T('Guardar', 'Save')}</button></div>
      </div>`
      }
      ${
        tab === 'code' &&
        html`<div className="kv19 mono">${[
          [T('Protocolo', 'Protocol'), W('History19.code.protocol', '') || '—'],
          [T('Dirección', 'Address'), W('History19.code.address', '') || '—'],
          [T('Comando', 'Command'), W('History19.code.command', '') || '—'],
          [T('Código completo', 'Full code'), W('History19.code.full', '') || '—'],
        ].map(([a, b]) => html`<div key=${a}><span className="sub">${a}</span><code>${b}</code></div>`)}</div>`
      }
    </div>`;
}

const LIBS19 = W('LIBS19', []);

function Library19({ x }) {
  const { go2, setToast, head, badge, l, L } = x;
  const [st, setSt] = useState({ phase: 'list', pct: 0, open: '', brand: '', q: '', name: '' });
  const u = p => setSt(o => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
  useEffect(() => {
    if (st.phase !== 'scan') return;
    if (st.pct >= 100) {
      u({ phase: 'review' });
      return;
    }
    const t = setTimeout(() => u(o => ({ pct: Math.min(100, o.pct + 9) })), 120);
    return () => clearTimeout(t);
  }, [st.phase, st.pct]);
  const startScan = name => u({ phase: 'scan', pct: 0, name });
  const lib = LIBS19.find(y => y.id === st.open);
  const BRANDS = W('Library19.brands', []);
  if (st.phase === 'scan' || st.phase === 'review')
    return html`${head(
      T('Importar biblioteca', 'Import library'),
      st.name,
      () => u({ phase: 'list' }),
      undefined,
      () => u({ phase: 'list' }),
    )}
    <div className="panel-body">
      ${
        st.phase === 'scan'
          ? html`<div className="card pad col" style=${{ gap: 10 }}>
        <div className="row" style=${{ gap: 10 }}><span className="tile g"><${Ic} n="folder" s=${18} /></span><span className="col" style=${{ minWidth: 0, flex: 1 }}><b>${T('Leyendo archivos…', 'Reading files…')}</b><span className="sub">${Math.round(st.pct * 12.4)} / ${W('Library19.files', '')} · .ir</span></span></div>
        <div className="progress"><i style=${{ width: st.pct + '%' }}></i></div>
      </div>`
          : html`
        <div className="card pad col" style=${{ gap: 10 }}>
          <div className="row" style=${{ gap: 10 }}><span className="tile g"><${Ic} n="check" s=${18} w=${2.4} /></span><span className="col" style=${{ minWidth: 0, flex: 1 }}><b>${T('Listo para agregar', 'Ready to add')}</b><span className="sub">1.240 ${T('archivos leídos', 'files read')}</span></span></div>
          <div className="kv19 three">${[
            [T('Controles', 'Remotes'), '1.186'],
            [T('Botones', 'Buttons'), '18.420'],
            [T('Marcas', 'Brands'), '54'],
          ].map(([a, b]) => html`<div key=${a}><span className="sub">${a}</span><b>${b}</b></div>`)}</div>
          <div className="chipwrap">${[
            ['tv', T('Teles', 'TVs'), 480],
            ['ac', T('Aires', 'ACs'), 210],
            ['fan', T('Ventiladores', 'Fans'), 64],
            ['light', T('Luces', 'Lights'), 41],
            ['tune', T('Otros', 'Other'), 391],
          ].map(
            ([ic, n, c]) =>
              html`<span key=${n} className="kchip"><${Ic} n=${KINDS[ic] ? KINDS[ic].icon : ic} s=${14} />${n} · ${c}</span>`,
          )}</div>
          <div className="r2 tight warnrow"><span><${Ic} n="warn" s=${14} c="#9A5B0C" /> 37 ${T('archivos no se pudieron leer · 12 repetidos', 'files could not be read · 12 repeated')}</span><button type="button" className="lnk" onClick=${() => setToast(T('Lista de archivos con problemas.', 'List of files with problems.'))}>${T('Ver', 'See')}</button></div>
          <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${st.name} onInput=${e => u({ name: e.target.value })} /><//>
          <div className="r2 tight"><span>${T('Usarla para reconocer al aprender', 'Use it to recognise while learning')}</span><${Tog} on=${true} onChange=${() => {}} label=${T('Reconocer', 'Recognise')} /></div>
        </div>`
      }
    </div>
    <div className="wzfoot"><button type="button" className="btn" onClick=${() => u({ phase: 'list' })}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" disabled=${st.phase !== 'review'} onClick=${() => {
      LIBS19.unshift({
        id: 'l' + Date.now(),
        n: st.name,
        fmt: 'Flipper-IRDB',
        remotes: 1186,
        count: 18420,
        rec: true,
        kinds: { tv: 480, ac: 210, fan: 64 },
      });
      u({ phase: 'list' });
      setToast(T('Biblioteca agregada: 1.186 controles.', 'Library added: 1,186 remotes.'));
    }}><${Ic} n="check" s=${15} w=${2.4} />${T('Agregar a la biblioteca', 'Add to the library')}</button></div>`;
  if (lib)
    return html`${head(
      lib.n,
      `${lib.fmt} · ${lib.remotes} ${T('controles', 'remotes')} · ${lib.count} ${T('botones', 'buttons')}`,
      () => u({ open: '', brand: '' }),
      undefined,
      () => u({ open: '', brand: '' }),
    )}
    <div className="panel-body">
      <label className="ep-q box"><${Ic} n="search" s=${15} /><input value=${st.q} onInput=${e => u({ q: e.target.value })} placeholder=${T('Buscar marca o modelo', 'Search brand or model')} aria-label=${T('Buscar', 'Search')} /></label>
      ${
        !st.brand
          ? html`<div className="card">${BRANDS.filter(b => !st.q || b[0].toLowerCase().includes(st.q.toLowerCase())).map(([b, k, c]) => html`<button key=${b} type="button" className="li rli" onClick=${() => u({ brand: b })}><span className="tile"><${Ic} n=${KINDS[k].icon} s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b>${b}</b><span className="sub">${c} ${T('controles', 'remotes')}</span></span><span></span><${Ic} n="chevRight" s=${16} w=${2} c="#8A968F" /></button>`)}</div>`
          : html`
        <button type="button" className="lnk" data-hm-back="" onClick=${() => u({ brand: '' })}>‹ ${T('Marcas', 'Brands')}</button>
        <div className="card">${W('Library19.protocols', '').map(
          (m, i) =>
            html`<div key=${m} className="li lrow"><span className="tile"><${Ic} n="remote" s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b>${st.brand} ${['A', 'B', 'C'][i]}-${120 + i * 7}</b><span className="sub">${m} ${T('botones', 'buttons')}</span></span><button type="button" className="btn sm" onClick=${() => {
              setToast(
                T(
                  'Crea un control nuevo con estos botones ya cargados.',
                  'Creates a new remote with these buttons already loaded.',
                ),
              );
              go2('create', { cpFor: '' });
            }}>${T('Crear control', 'Create remote')}</button></div>`,
        )}</div>`
      }
    </div>`;
  return html`${head(T('Biblioteca IR / RF', 'IR / RF library'), T('Tus bibliotecas y la incluida', 'Your libraries and the built-in one'), x.back2)}
    <div className="panel-body">
      <div className="dropz19" onDragOver=${e => e.preventDefault()} onDrop=${e => {
        e.preventDefault();
        startScan('Flipper-IRDB-main');
      }}>
        <span className="tile g big"><${Ic} n="upload" s=${22} /></span>
        <b>${T('Importar una biblioteca', 'Import a library')}</b>
        <span className="sub">${T('Una carpeta entera, un .zip o archivos sueltos · Flipper-IRDB, SmartIR, IRremoteESP8266, Broadlink', 'A whole folder, a .zip or single files · Flipper-IRDB, SmartIR, IRremoteESP8266, Broadlink')}</span>
        <div className="grid2" style=${{ width: '100%' }}>
          <label className="btn pri"><${Ic} n="folder" s=${16} />${T('Elegir carpeta', 'Choose folder')}<input type="file" hidden webkitdirectory="" directory="" multiple onChange=${() => startScan('Flipper-IRDB-main')} /></label>
          <label className="btn"><${Ic} n="files" s=${16} />${T('Elegir archivos', 'Choose files')}<input type="file" hidden multiple onChange=${() => startScan('Mis archivos')} /></label>
        </div>
        <button type="button" className="lnk" onClick=${() => startScan('Flipper-IRDB-main')}>${T('Probar con una carpeta de ejemplo', 'Try with a sample folder')}</button>
      </div>
      <div className="sec"><span>${T('Mis bibliotecas', 'My libraries')} · ${LIBS19.length}</span></div>
      <div className="card">${LIBS19.map(
        y => html`<div key=${y.id} className="li libr">
        <span className="tile"><${Ic} n=${y.fmt === 'SmartIR' ? 'fileJson' : y.fmt === 'Broadlink' ? 'fileBox' : 'fileIr'} s=${16} /></span>
        <button type="button" className="libr-b" onClick=${() => u({ open: y.id })}><span className="col" style=${{ minWidth: 0 }}><b className="ell">${y.n}</b><span className="sub ell">${y.fmt} · ${y.remotes} ${T('controles', 'remotes')} · ${y.count} ${T('botones', 'buttons')}</span></span></button>
        <span className="row" style=${{ gap: 6 }}><${Tog} on=${!!y.rec} onChange=${v => {
          y.rec = v;
          l({});
        }} label=${T('Usarla para reconocer al aprender', 'Use it to recognise while learning')} /><button type="button" className="ib sm" onClick=${() => u({ open: y.id })} title=${T('Abrir', 'Open')} aria-label=${T('Abrir', 'Open')}><${Ic} n="chevRight" s=${16} w=${2} /></button></span>
      </div>`,
      )}</div>
      <div className="sec"><span>${T('Biblioteca incluida', 'Built-in library')}</span></div>
      <div className="card">${LIB.map(
        y =>
          html`<button key=${y[0] + y[1](T)} type="button" className="li rli" onClick=${() => {
            LIBS19.find(z => z.id === 'l2');
            u({ open: 'l2' });
          }}><span className="tile"><${Ic} n=${y[2] === 'RF' ? 'fan' : y[1](T) === T('Tele', 'TV') ? 'tv' : 'ac'} s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b>${y[0]} · ${y[1](T)}</b><span className="sub">${typeof y[3] === 'function' ? y[3](T) : y[3]} · ${y[4]} ${T('botones', 'buttons')}</span></span>${badge(y[2])}<${Ic} n="chevRight" s=${16} w=${2} c="#8A968F" /></button>`,
      )}</div>
    </div>`;
}

const mics20 = () => mics19().map(m => [m.id, m.name, m.model, m.room, m.on]);

function ControlesHome20({ x }) {
  const { go2, l, head, badge, back2, setToast } = x;
  const [open, setOpen] = useState(x.s.cpOpen || 'learned');
  useEffect(() => {
    if (x.s.cpOpen) x.set({ cpOpen: '' });
  }, []);
  const [devOpen, setDevOpen] = useState('');
  const tog = k => setOpen(o => (o === k ? '' : k));
  const ids = Object.keys(REMOTES);
  const usesOf = e =>
    ids
      .filter(id => (e.id === 'a' && REMOTES[id][0] === 'rf') || (e.id === 'irl' && REMOTES[id][0] === 'ir'))
      .map(id => T(...REMOTES[id][1]));
  return html`${head(T('Controles', 'Remotes'), T('Controles, equipos y bibliotecas', 'Remotes, devices and libraries'), NAV.length ? back2 : null, html`<button type="button" className="ib tour-btn" onClick=${() => tour20('controles')} title=${T('Guía', 'Guide')} aria-label=${T('Guía', 'Guide')}><${Ic} n="help" s=${18} /></button>`)}
    <div className="panel-body">
      <${Mod} id="c-learned" icon="remote" title=${T('Controles', 'Remotes')} sum=${ids.length + ' ' + T('controles', 'remotes')} open=${open === 'learned'} onToggle=${() => tog('learned')}>
        <button type="button" className="btn pri w" onClick=${() => go2('create', { cpFor: '' })}><${Ic} n="plus" s=${17} w=${2.2} />${T('Crear un control nuevo', 'Create a new remote')}</button>
        <div className="card">${ids.map(
          id =>
            html`<button key=${id} type="button" className="li rli" onClick=${() => {
              l({ phase: 'idle', name: '', verdict: '' });
              go2('remote', { cpRemote: id, cpLearn: false });
            }}><span className="tile"><${Ic} n=${KINDS[REMOTE_KIND[id] || 'fan'].icon} s=${17} /></span><span className="col" style=${{ minWidth: 0 }}><b>${T(...REMOTES[id][1])}</b><span className="sub">${REMOTES[id][2].length} ${T('botones', 'buttons')}</span></span>${badge(REMOTES[id][0].toUpperCase())}<${Ic} n="chevRight" s=${16} w=${2} c="#8A968F" /></button>`,
        )}</div>
      <//>
      <${Mod} id="c-devices" icon="router" title=${T('Equipos', 'Devices')} sum=${`${emit19().filter(e => e.on).length} / ${emit19().length} ${T('en línea', 'online')} · ${mics20().length} ${T('micrófonos', 'microphones')}`} open=${open === 'devices'} onToggle=${() => tog('devices')}>
        <div className="card">${emit19().map(
          e => html`<div key=${e.id} className=${cx('eqrow', devOpen === e.id && 'open')}>
          <button type="button" className="eq-h" onClick=${() => setDevOpen(devOpen === e.id ? '' : e.id)} aria-expanded=${devOpen === e.id}>
            <span className="ep-ic"><${Ic} n="router" s=${17} /><i className=${cx('led', e.on ? 'ok' : 'off')}></i></span>
            <span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...e.name)}</b><span className="sub ell">${withPlace(e.model, e.room)}</span></span>
            <span className="row" style=${{ gap: 4 }}>${e.rx.length > 0 && html`<span className="kchip">${T('Aprende', 'Learns')}</span>`}${e.tx.length > 0 && html`<span className="kchip">${T('Envía', 'Sends')}</span>`}</span>
          </button>
          ${devOpen === e.id && html`<div className="eq-b"><div className="kv19"><div><span className="sub">${T('Señales', 'Signals')}</span><b>${[...new Set([...e.tx, ...e.rx])].join(' + ')}</b></div><div><span className="sub">${T('Estado', 'State')}</span><b>${e.on ? T('En línea', 'Online') : T('Sin conexión', 'Offline')}</b></div></div><span className="sub">${T('Lo usan', 'Used by')}: ${usesOf(e).join(' · ') || T('ningún control', 'no remote')}</span><div className="grid2"><button type="button" className="btn" disabled=${!e.tx.length || !e.on} onClick=${() => setToast(T('Envía una señal de prueba con ', 'Sends a test signal with ') + T(...e.name))}><${Ic} n="send" s=${15} />${T('Probar', 'Try')}</button><button type="button" className="btn" onClick=${() => setToast(T('Cambia el nombre del equipo.', 'Renames the device.'))}><${Ic} n="pencil" s=${15} />${T('Renombrar', 'Rename')}</button></div></div>`}
        </div>`,
        )}
        ${mics20().map(([id, n, m, r, on]) => html`<div key=${id} className="eqrow"><div className="eq-h static"><span className="ep-ic"><${Ic} n="mic" s=${17} /><i className=${cx('led', on ? 'ok' : 'off')}></i></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...n)}</b><span className="sub ell">${m} · ${T(...r)}</span></span><span className="kchip">${on ? T('Escucha', 'Listens') : T('Por instalar', 'To install')}</span></div></div>`)}</div>
        <button type="button" className="btn w" onClick=${() => setToast(T('Busca equipos nuevos en la red (ESPHome).', 'Looks for new devices on the network (ESPHome).'))}><${Ic} n="search" s=${16} />${T('Buscar equipos nuevos', 'Look for new devices')}</button>
      <//>
      <${Mod} id="c-libs" icon="db" title=${T('Bibliotecas', 'Libraries')} sum=${LIBS19.length + ' ' + T('tuyas', 'yours') + ' · ' + T('y la incluida', 'and the built-in one')} open=${open === 'libs'} onToggle=${() => tog('libs')}>
        <div className="card">${LIBS19.map(y => html`<button key=${y.id} type="button" className="li rli" onClick=${() => go2('library')}><span className="tile"><${Ic} n=${y.fmt === 'SmartIR' ? 'fileJson' : y.fmt === 'Broadlink' ? 'fileBox' : 'fileIr'} s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${y.n}</b><span className="sub ell">${y.fmt} · ${y.remotes} ${T('controles', 'remotes')}</span></span><span></span><${Ic} n="chevRight" s=${16} w=${2} c="#8A968F" /></button>`)}</div>
        <button type="button" className="btn w" onClick=${() => go2('library')}><${Ic} n="upload" s=${16} />${T('Importar o abrir bibliotecas', 'Import or open libraries')}</button>
      <//>
    </div>`;
}

const RDES23 = {};

const kindLinks = kind => {
  const id = symbolFor(kind);
  return (id && (homeModel().ficha(id) || {}).links) || null;
};

const designOf23 = (rid, rkind) => {
  if (STORE.s && STORE.s.remote === rid) return STORE.s;
  if (RDES23[rid] && !(env.join && RDES23[rid].id)) return RDES23[rid];
  const owner = homeModel()
    .symbols()
    .find(
      x =>
        x.type === rkind &&
        homeModel()
          .controlsOf(x.id)
          .includes(rid),
    );
  if (owner) {
    RDES23[rid] = makeInit(rkind, owner.id);
    return RDES23[rid];
  }
  return null;
};

const remoteState23 = (rid, rkind) => {
  const blank = { ...productInit(rkind), id: '', name: T(...REMOTES[rid][1]), remote: rid };
  const owner = homeModel()
    .symbols()
    .find(x => homeModel().controlsOf(x.id).includes(rid));
  if (!owner) return blank;
  const own = makeInit(owner.type, owner.id);
  if (own.controls.length) return { ...own };
  const { ctlVal, canvas, tmpl } = blank;
  const controls = blank.controls.map(c => ({ ...c, plan: { ...c.plan, on: false } }));
  return { ...own, controls, ctlVal, canvas, tmpl };
};

function showDesign19(rid) {
  const owner = homeModel()
    .symbols()
    .find(x => homeModel().controlsOf(x.id).includes(rid));
  if (!owner) return false;
  homeModel().setFicha(owner.id, { ctl: rid });
  showState(makeInit(owner.type, owner.id));
  return true;
}

function openRemote23(rid, rkind) {
  if (designs19() && showDesign19(rid)) return;
  if (STORE.s && STORE.s.remote && STORE.s.remote !== rid) RDES23[STORE.s.remote] = STORE.s;
  const d = designOf23(rid, rkind);
  if (STORE.s !== d) showState(d ? { ...d } : remoteState23(rid, rkind));
}

function dupRemote20(x) {
  const { rid, rem, rkind, go2, setToast } = x;
  const name = T(...rem[1]);
  hmDialog19({
    icon: 'copy',
    title: T(`¿Duplicar «${name}»?`, `Duplicate «${name}»?`),
    text: T(
      `Se crea «${name} (copia)», igual: los mismos botones en el mismo lugar, con su aspecto y sus señales.`,
      `«${name} (copy)» is created, the same: the same buttons in the same places, with their look and signals.`,
    ),
    buttons: [
      [T('Cancelar', 'Cancel'), '', null],
      [
        T('Duplicar', 'Duplicate'),
        'pri',
        () => {
          const id = rid + '-c' + Date.now().toString(36);
          REMOTES[id] = [rem[0], [rem[1][0] + ' (copia)', rem[1][1] + ' (copy)'], [...rem[2]]];
          REMOTE_KIND[id] = rkind;
          const d = designOf23(rid, rkind);
          if (d)
            RDES23[id] = {
              ...structuredClone({ ...d, cpStack: [] }),
              id: '',
              kind: rkind,
              data: [],
              alerts: [],
              remote: id,
              name: d.name + T(' (copia)', ' (copy)'),
            };
          const rs = (x.L && x.L.rs) || {};
          if (rs[rid] && x.l) x.l({ rs: { ...rs, [id]: { ...rs[rid] } } });
          go2('remote', { cpRemote: id });
          setToast(T('Control duplicado.', 'Remote duplicated.'));
        },
      ],
    ],
  });
}
