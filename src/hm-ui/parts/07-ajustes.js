function setGlobal(patch) {
  Object.assign(GS, patch);
  STORE.subs.forEach(f => f());
  if (typeof draw === 'function') draw();
}

const vv = v => (Array.isArray(v) ? T(...v) : v);

const AL_READS = {
  ac: [
    ['temp', ['Temperatura', 'Temperature'], '°C'],
    ['hum', ['Humedad', 'Humidity'], '%'],
    ['power', ['Consumo', 'Power'], 'W'],
    ['state', ['Estado', 'State'], ''],
  ],
  lamp: [
    ['state', ['Estado', 'State'], ''],
    ['power', ['Consumo', 'Power'], 'W'],
  ],
  tv: [
    ['state', ['Estado', 'State'], ''],
    ['power', ['Consumo', 'Power'], 'W'],
  ],
  meter: [['power', ['Consumo', 'Power'], 'W']],
  fridge: [
    ['temp', ['Temperatura', 'Temperature'], '°C'],
    ['power', ['Consumo', 'Power'], 'W'],
  ],
  door: [
    ['state', ['Estado', 'State'], ''],
    ['battery', ['Batería', 'Battery'], '%'],
  ],
  sensor: [
    ['temp', ['Temperatura', 'Temperature'], '°C'],
    ['hum', ['Humedad', 'Humidity'], '%'],
    ['battery', ['Batería', 'Battery'], '%'],
  ],
  curtain: [
    ['state', ['Estado', 'State'], ''],
    ['battery', ['Batería', 'Battery'], '%'],
  ],
  robot: [
    ['state', ['Estado', 'State'], ''],
    ['battery', ['Batería', 'Battery'], '%'],
  ],
};

const AL_KEY19 = { temperature: 'temp', humidity: 'hum' };

const AL_ID19 = { temp: 'temperature', hum: 'humidity' };

const als19 = () =>
  homeModel()
    .home()
    .alerts.rules.map(r => ({
      id: r.id,
      dev: r.symbol,
      name: r.name,
      read: AL_KEY19[r.source.reading] || r.source.reading,
      op: r.op === '!=' ? '≠' : r.op,
      val: r.value,
      dur: r.minutes,
      sev: r.severity,
      phone: r.notify,
      on: r.on,
    }));

const alGen19 = () => {
  const g = homeModel().home().alerts.general;
  return { off: g.offline.on, offMin: g.offline.minutes, bat: g.battery.on, batPct: g.battery.below };
};

const withSave19 = () => T('Listo: se guarda con «Guardar» arriba.', 'Done: it is saved with «Save» on top.');

const notYet19 = () => T('Todavía no funciona', 'Does not work yet');

const timerWhy = code =>
  code === 'off'
    ? notSent()
    : code === 'unknown_timer'
      ? T('Ya no estaba en marcha', 'It was no longer running')
      : code === 'too_many_timers'
        ? T('Ya hay demasiados en marcha', 'Too many are running already')
        : code === 'timers_unavailable'
          ? T('El servidor no pudo guardarlo', 'The server could not save it')
          : code === 'invalid_timer'
            ? T('El servidor no lo aceptó', 'The server did not take it')
            : orderWhy(code);

const symName19 = id => T(...dev20(id)[2]) || id;

const timerLook19 = t => {
  const { symbol, key } = timers19().look(t);
  const icon = (symbol && dev20(symbol)[1]) || 'clock';
  if (key) return [icon, symName19(symbol), keyName20(symbol, key)];
  if (t.control) {
    const { buttons } = (homeModel().ha().controls || {})[t.control] || {};
    const b = (buttons || []).find(x => x.id === t.button);
    return [icon, symbol ? symName19(symbol) : homeModel().nameOf(t.control), (b && b.label) || t.button];
  }
  const domain = t.entity.split('.')[0];
  const s = (SVC23[domain === 'media_player' ? 'media' : domain] || []).find(x => x[0] === t.service);
  return [icon, symbol ? symName19(symbol) : homeModel().nameOf(t.entity), s ? T(...s[1]) : t.service];
};

const TIMER_OVER = {
  running: ['send', 'go', () => T('Enviando…', 'Sending…')],
  sent: ['send', 'got', () => T('Se envió', 'It was sent')],
  other_state: ['clock', 'late', () => T('No se envió, ya estaba así', 'Not sent, it already was')],
  unknown_state: ['help', 'late', () => T('No se envió, no se sabe cómo estaba', 'Not sent, what it was at is not known')],
  gone: ['help', 'late', () => T('No se envió, ya no está en la casa', 'Not sent, it is no longer in the home')],
  late: ['clock', 'late', () => T('No se envió, pasó su hora', 'Not sent, its time had passed')],
};

const timerOver19 = o =>
  TIMER_OVER[o.result === 'skipped' ? o.code : o.result] || ['warn', 'bad', () => timerWhy(o.code)];

const timerSays = a => {
  const what = a.symbol ? symName19(a.symbol) + ' › ' + keyName20(a.symbol, a.key) + ' · ' : '';
  return (
    what +
    (a.phase === 'failed'
      ? timerWhy(a.code)
      : a.doing === 'start'
        ? T('En marcha en el servidor', 'Running on the server')
        : T('Cancelado', 'Cancelled'))
  );
};

const timerLeft19 = t => {
  const sec = Math.max(0, Math.ceil((t.end - Date.now()) / 1000)),
    m = Math.floor(sec / 60);
  return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ':' + String(sec % 60).padStart(2, '0');
};

function useTimers19(at, say) {
  const [, setBeat] = useState(0);
  const told = useRef(say);
  told.current = say;
  useEffect(() => {
    const beat = () => setBeat(n => n + 1);
    const timers = timers19();
    const off =
      timers &&
      timers.subscribe(a => {
        beat();
        if (a && a.phase !== 'sending' && screen === at) told.current(a);
      });
    const t = setInterval(beat, 1000);
    return () => {
      if (off) off();
      clearInterval(t);
    };
  }, []);
  const timers = timers19();
  const asked = timers ? timers.asked().filter(a => a.phase === 'sending') : [];
  return {
    running: timers ? timers.running() : null,
    over: timers ? timers.over() : [],
    starts: from => asked.some(a => a.doing === 'start' && a.from === from),
    ends: id => asked.some(a => a.doing === 'cancel' && a.id === id),
  };
}

const timerStart19 = (dev, key, min, from, toast) => {
  const no = timers19() ? timers19().start(dev, key, min, from) : 'off';
  if (no) toast(timerWhy(no));
};

const timerCancel19 = (id, toast) => {
  const no = timers19().cancel(id);
  if (no) toast(timerWhy(no));
};

const timerRows19 = (A, toast) => [
  ...A.over.map(o => {
    const [icon, name, what] = timerLook19(o),
      [ic, look, says] = timerOver19(o);
    return html`<div key=${o.id} className="li tmr over"><span className="tile"><${Ic} n=${icon} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${name} › ${what}</b><span className="sub">${says()}</span></span><i className=${'omark om-' + look} aria-hidden="true"><${Ic} n=${ic} s=${12} w=${2.6} /></i></div>`;
  }),
  ...(A.running || []).map(t => {
    const [icon, name, what] = timerLook19(t),
      ends = A.ends(t.id);
    return html`<div key=${t.id} className="li tmr"><span className="tile"><${Ic} n=${icon} s=${15} /></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${name} › ${what}</b><span className="sub tnum">${ends ? T('Cancelando…', 'Cancelling…') : T('en', 'in') + ' ' + timerLeft19(t)}</span></span><button type="button" className="ib sm" data-nav="1" disabled=${ends} onClick=${() => timerCancel19(t.id, toast)} title=${T('Cancelar temporizador', 'Cancel timer')} aria-label=${T('Cancelar temporizador', 'Cancel timer') + ' · ' + name + ' › ' + what}><${Ic} n="close" s=${15} w=${2} /></button></div>`;
  }),
];

const noAutos19 = () =>
  T('Todavía no se crean ni se editan automatizaciones acá', 'Automations are not created or edited here yet');

const autoUnread = code =>
  code === 'connection_lost' || code === 'closed'
    ? T('Sin conexión', 'No connection')
    : code === 'unauthorized'
      ? T('Sin permiso', 'Not allowed')
      : T('Home Assistant no la pudo leer', 'Home Assistant could not read it');

const autoElsewhere = () => T('Se edita en Home Assistant', 'It is edited in Home Assistant');

const autoNotShown = () => T('Guardada, Home Assistant todavía no la muestra', 'Saved, Home Assistant does not show it yet');

const autoSaveFirst = () => T('Primero guardala', 'Save it first');

const autoWhy = code =>
  code === 'off'
    ? notSent()
    : code === 'gone' || code === 'unknown_automation'
      ? T('Home Assistant no la tiene disponible', 'Home Assistant does not have it available')
      : code === 'not_running'
        ? T('Ya no estaba corriendo', 'It was no longer running')
        : code === 'left_paused'
          ? T('Se detuvo, pero quedó en pausa', 'It stopped, but it was left paused')
          : orderWhy(code);

const AUTO_END = {
  finished: ['check', 'ok', () => T('Terminó', 'It finished')],
  cancelled: ['stop', 'late', () => T('Cancelada', 'Cancelled')],
  aborted: ['help', 'late', () => T('Paró antes del final', 'It stopped before the end')],
  error: ['warn', 'bad', () => T('Falló un paso', 'A step failed')],
  busy: ['clock', 'late', () => T('No corrió, ya estaba corriendo', 'It did not run, it already was running')],
  unknown: ['help', 'got', () => T('Recibida, no se sabe cómo terminó', 'Received, how it ended is not known')],
  unconfirmed: ['help', 'late', () => T('Recibida, pero nada la confirmó', 'Received, but nothing confirmed it')],
};

const autoLook = a =>
  a.phase === 'sending'
    ? ['send', 'go', () => T('Enviando…', 'Sending…')]
    : a.phase === 'running'
      ? ['play', 'go', () => T('Corriendo', 'Running')]
      : a.phase === 'failed'
        ? ['warn', 'bad', () => autoWhy(a.code)]
        : a.end === 'ok'
          ? ['check', 'ok', () => (a.doing === 'on' ? T('Activa', 'Active') : T('En pausa', 'Paused'))]
          : AUTO_END[a.end];

const autoSaid = a => (a.what || automations19().of(a.entity).name) + ' · ' + autoLook(a)[2]();

function AutoMark({ entity, from }) {
  const a = automations19() && automations19().asked(entity);
  if (!a || (from !== undefined && a.from !== from)) return null;
  const [ic, look, says] = autoLook(a);
  return html`<i className=${'omark om-' + look} role="img" title=${says()} aria-label=${says()}><${Ic} n=${ic} s=${12} w=${2.6} /></i>`;
}

function useAutos19(at, say) {
  const [, setBeat] = useState(0);
  const told = useRef(say);
  told.current = say;
  useEffect(() => {
    const beat = () => setBeat(n => n + 1);
    const seen = () => JSON.stringify(automations19() ? automations19().list() : []);
    let was = seen();
    const offs = [
      homeModel().subscribe('states', () => {
        const now = seen();
        if (now !== was) beat();
        was = now;
      }),
      ...(automations19()
        ? [
            automations19().subscribe(a => {
              beat();
              if (a && a.phase !== 'sending' && screen === at) told.current(a);
            }),
          ]
        : []),
    ];
    return () => offs.forEach(off => off());
  }, []);
  return automations19() ? automations19().list() : [];
}

const autoAsk19 = (doing, entity, toast, ...more) => {
  const autos = automations19();
  const no = autos ? autos[doing](entity, ...more) : 'off';
  if (no) toast(autoWhy(no));
};

const autoSub19 = a =>
  a.on == null
    ? T('Sin dato', 'No data')
    : a.running
      ? T('Corriendo', 'Running')
      : a.last === 0
        ? T('Todavía no corrió', 'It has not run yet')
        : a.last == null
          ? T('Sin dato de cuándo corrió', 'When it ran is not known')
          : T('Corrió', 'Ran') + ' ' + uWhen(a.last);

const autoOf19 = entity =>
  automations19()
    ? automations19().of(entity)
    : { entity, name: homeModel().nameOf(entity), on: null, running: null, last: null };

const starred19 = () => homeModel().home().automationsInNow;

const star19 = (entity, on) => {
  const rest = starred19().filter(x => x !== entity);
  homePut({ automationsInNow: on ? [...rest, entity] : rest });
};

function AutoRun19({ a, from, toast, look = 'aurun', use = true }) {
  const asked = automations19() && automations19().asked(a.entity);
  const wait = !!asked && asked.phase === 'sending';
  const [ic, says] = a.running ? ['stop', T('Cancelar', 'Cancel')] : ['play', T('Correr ahora', 'Run now')];
  return html`<button type="button" className=${look} data-nav="1" disabled=${a.on == null || wait} onClick=${() => use && autoAsk19(a.running ? 'cancel' : 'run', a.entity, toast, from)} title=${says} aria-label=${says + ' · ' + a.name}><${Ic} n=${ic} s=${15} w=${2} />${look === 'btn' && says}</button>`;
}

const AutoTog19 = ({ a, from, toast, use = true }) =>
  html`<${Tog} on=${a.on === true} onChange=${v => use && autoAsk19('setOn', a.entity, toast, v, from)} label=${(a.on ? T('Activa · tocá para pausarla', 'Active · tap to pause it') : T('En pausa · tocá para activarla', 'Paused · tap to resume it')) + ' · ' + a.name} />`;

function AutoRuns19({ entity }) {
  const [runs, setRuns] = useState(undefined);
  const { running, last } = automations19().of(entity);
  useEffect(() => {
    let on = true;
    automations19()
      .history(entity)
      .then(list => on && setRuns(list));
    return () => {
      on = false;
    };
  }, [entity, running, last]);
  const line = text =>
    html`<div className="tl-row"><i className="led off"></i><span className="sub">${text}</span><span></span></div>`;
  return html`<div className="tl19">${
    runs === undefined
      ? line('…')
      : !runs
        ? line(T('Sin dato', 'No data'))
        : !runs.length
          ? line(T('Sin corridas guardadas', 'No runs kept'))
          : runs.map(({ at, end }) => {
              const [, look, says] = end ? AUTO_END[end] : ['', 'go', () => T('Corriendo', 'Running')];
              return html`<div key=${at} className="tl-row"><i className=${cx('led', look === 'ok' ? 'ok' : look === 'bad' ? 'bad' : 'off')}></i><b>${uWhen(at)}</b><span className=${cx('vchip', look === 'ok' ? 'yes' : look === 'bad' ? 'no' : 'none')}>${says()}</span></div>`;
            })
  }</div>`;
}

function AutoCode19({ entity }) {
  const [config, setConfig] = useState(undefined);
  useEffect(() => {
    let on = true;
    automations19()
      .config(entity)
      .then(c => on && setConfig(c));
    return () => {
      on = false;
    };
  }, [entity]);
  return html`<pre className="yaml23" aria-label=${T('Cómo está en Home Assistant', 'How it is in Home Assistant')}>${config === undefined ? '…' : config ? yaml23(config) : T('Sin dato', 'No data')}</pre>`;
}

const homeAlerts19 = list => {
  const { alerts } = homeModel().home();
  const mine = new Map(list.filter(a => !a.nw).map(a => [a.id, a]));
  const ruleOf = (a, r) => ({
    id: a.id,
    symbol: a.dev,
    name: nmOf(a),
    source: r ? r.source : { reading: AL_ID19[a.read] || a.read },
    op: a.op === '≠' ? '!=' : a.op,
    value: vv(a.val),
    minutes: a.dur,
    severity: a.sev,
    notify: a.phone,
    on: a.on,
  });
  const had = new Set(alerts.rules.map(r => r.id));
  const rules = [
    ...alerts.rules.filter(r => mine.has(r.id)).map(r => ruleOf(mine.get(r.id), r)),
    ...[...mine.values()].filter(a => !had.has(a.id)).map(a => ruleOf(a)),
  ];
  homePut({ alerts: { ...alerts, rules } });
  fichaTake('alerts');
};

const homeGeneral19 = g => {
  const { alerts } = homeModel().home();
  const general = { offline: { on: g.off, minutes: g.offMin }, battery: { on: g.bat, below: g.batPct } };
  homePut({ alerts: { ...alerts, general } });
};

const homeSizes19 = () => {
  const { size, initialView: view } = homeModel().home().settings;
  return {
    sizesOn: size.grow,
    house: size.whole,
    roomV: size.space,
    min: size.min,
    max: size.max,
    initial: view && (view.space ? 'living' : 'house'),
  };
};

const putSettings19 = patch => homePut({ settings: { ...homeModel().home().settings, ...patch } });

const alHas19 = (s, r) => !!s && s.readings.some(y => y.id === (AL_ID19[r] || r));

const alDev19 = r => {
  const s = homeModel()
    .symbols()
    .find(x => alHas19(x, r));
  return s ? s.id : '';
};

const addAlert19 = a => {
  const m = homeModel();
  const rule = {
    id: a.id,
    name: nmOf(a),
    src: AL_ID19[a.read] || a.read,
    op: a.op,
    value: vv(a.val),
    dur: a.dur,
    sev: a.sev,
    notify: a.phone,
    on: a.on,
  };
  m.setFicha(a.dev, f => ({ alerts: [...f.alerts, rule] }));
  if (!STORE.s || STORE.s.id !== a.dev) return;
  STORE.s = { ...STORE.s, alerts: [...STORE.s.alerts, m.ficha(a.dev).alerts.find(x => x.id === a.id)] };
  STORE.subs.forEach(f => f());
};

function PlanThumb19({ dark, furn, w = 96, h = 64, accent }) {
  const bg = dark ? '#1B221E' : '#FBFAF6',
    wall = dark ? '#8FA596' : '#55665B',
    f = dark ? '#2C3530' : '#E9E3D6';
  return html`<svg width=${w} height=${h} viewBox="0 0 96 64" aria-hidden="true" className="pthumb"><rect x="0" y="0" width="96" height="64" fill=${bg} /><rect x="6" y="6" width="84" height="52" fill="none" stroke=${wall} strokeWidth="3" /><path d=${'M52 6v52M52 34h38'} stroke=${wall} strokeWidth="2.4" />${furn && html`<rect x="12" y="12" width="16" height="9" rx="2" fill=${f} /><rect x="12" y="40" width="22" height="12" rx="2" fill=${f} /><rect x="60" y="40" width="22" height="12" rx="2" fill=${f} /><circle cx="70" cy="18" r="6" fill=${f} />`}${accent && html`<circle cx="30" cy="30" r="3" fill=${accent} /><circle cx="70" cy="24" r="3" fill=${accent} /><circle cx="66" cy="48" r="3" fill=${accent} />`}</svg>`;
}

const imgUrl19 = ref => (ref && homeModel().images()[ref.sha256]) || '';

const sets19 = () =>
  homeModel()
    .home()
    .plan.backgrounds.map(b => ({
      id: b.id,
      name: [b.name, b.name],
      light: !!b.light,
      dark: !!b.dark,
      lightUrl: imgUrl19(b.light),
      darkUrl: imgUrl19(b.dark),
      furn: false,
      bg: b.color,
      fit: { k: b.fit.scale, x: Math.round(b.fit.x * 300), y: Math.round(b.fit.y * 200), r: b.fit.rotate },
    }));

const spaces19 = () =>
  homeModel()
    .home()
    .spaces.map(s => ({ id: s.id, name: [s.name, s.name], icon: s.icon, zone: !!s.zone, area: s.area }));

const haAreas19 = () =>
  Object.entries(homeModel().ha().areas || {}).map(([id, a]) => [id, [a.name || id, a.name || id]]);

function BgThumb19({ x, dark, w, h }) {
  const url = dark ? x.darkUrl : x.lightUrl;
  return url
    ? html`<img className="pthumb" src=${url} alt="" width=${w} height=${h} style=${{ objectFit: 'cover', background: x.bg }} />`
    : html`<${PlanThumb19} dark=${dark} furn=${x.furn} w=${w} h=${h} />`;
}

const homeBg19 = (e, sets) => {
  const { plan } = homeModel().home();
  const was = sets.find(x => x.id === e.id);
  const bg = plan.backgrounds.find(b => b.id === e.id);
  if (!bg || (e.light && !was.light) || (e.dark && !was.dark)) return false;
  const fit = Object.keys(e.fit).some(k => e.fit[k] !== was.fit[k])
    ? { scale: e.fit.k, x: e.fit.x / 300, y: e.fit.y / 200, rotate: e.fit.r }
    : bg.fit;
  const next = {
    ...bg,
    name: tname(e.name),
    color: e.bg,
    fit,
    light: e.light ? bg.light : null,
    dark: e.dark ? bg.dark : null,
  };
  homePut({ plan: { ...plan, backgrounds: plan.backgrounds.map(b => (b.id === e.id ? next : b)) } });
  return true;
};

const homeBgGone19 = id => {
  const { plan } = homeModel().home();
  const backgrounds = plan.backgrounds.filter(b => b.id !== id);
  const active = plan.active === id ? (backgrounds[0] ? backgrounds[0].id : '') : plan.active;
  homePut({ plan: { ...plan, backgrounds, active } });
  return active;
};

function AjFondo19({ toast }) {
  const [sets, setSets] = useState(sets19);
  const [active, setActive0] = useState(() => homeModel().home().plan.active);
  const setActive = id => {
    setActive0(id);
    const { plan } = homeModel().home();
    if (env.join && plan.backgrounds.some(b => b.id === id)) homePut({ plan: { ...plan, active: id } });
  };
  const [edit, setEdit] = useState(null);
  const [mode, setMode] = useState('light');
  const [spaces, setSpaces] = useState(spaces19);
  const [review, setReview] = useState(false);
  const [moveTo, setMoveTo] = useState(W('AjFondo19.5804', {}));
  const [ask, setAsk] = useState('');
  const [help, setHelp] = useState('');
  const outside = W('AjFondo19.outside', []);
  const E = edit && (sets.find(x => x.id === edit.id) || edit);
  const updE = p => setEdit(o => ({ ...o, ...(typeof p === 'function' ? p(o) : p) }));
  const missing = spaces.filter(r => !r.area);
  const drag = e => {
    const sx = e.clientX,
      sy = e.clientY,
      f0 = { ...edit.fit };
    const move = ev =>
      updE(o => ({
        fit: { ...o.fit, x: Math.round(f0.x + (ev.clientX - sx) / 2), y: Math.round(f0.y + (ev.clientY - sy) / 2) },
      }));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const hq = id => html`<${HelpBtn} open=${help === id} onClick=${() => setHelp(help === id ? '' : id)} />`;
  if (edit)
    return html`<div className="aj19 v15">
    <div className="ajhead"><button type="button" className="ib" data-hm-back="" onClick=${() => setEdit(null)} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><b>${edit.isNew ? T('Fondo nuevo', 'New background') : T('Editar fondo', 'Edit background')}</b>${!edit.isNew && html`<button type="button" className="ib danger" onClick=${() => setAsk('del')} title=${T('Borrar fondo', 'Delete background')} aria-label=${T('Borrar fondo', 'Delete background')}><${Ic} n="trash" s=${17} /></button>`}</div>
    ${
      ask === 'del' &&
      html`<${ConfirmBar} text=${T(`¿Borrar «${tname(edit.name)}»? Se pierden sus dos imágenes y su alineación.`, `Delete «${tname(edit.name)}»? Its two images and alignment are lost.`)} yes=${T('Borrar', 'Delete')} onYes=${() => {
        setSets(l => l.filter(x => x.id !== edit.id));
        if (env.join) setActive0(homeBgGone19(edit.id));
        else if (active === edit.id) setActive('orig');
        setEdit(null);
        setAsk('');
      }} onNo=${() => setAsk('')} />`
    }
    <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${tname(edit.name)} onInput=${e => updE({ name: e.target.value })} /><//>
    <div className="sec"><span>${T('Imágenes', 'Images')}</span>${hq('img')}</div>
    ${help === 'img' && html`<${HelpBox} text=${T('Cada fondo tiene una imagen para el tema claro y otra para el oscuro. Si falta una, se usa la otra. Se alinean una sola vez: las dos comparten el mismo encuadre.', 'Each background has an image for the light theme and another for the dark one. If one is missing, the other is used. They are aligned once: both share the same framing.')} onClose=${() => setHelp('')} />`}
    <div className="slots19">${[
      ['light', T('Claro', 'Light'), 'sun'],
      ['dark', T('Oscuro', 'Dark'), 'moon'],
    ].map(
      ([k, n, ic]) => html`<div key=${k} className=${cx('slot19', mode === k && 'on')} onClick=${() => setMode(k)}>
      <span className="slot-h"><${Ic} n=${ic} s=${14} />${n}</span>
      ${edit[k] ? html`<${BgThumb19} x=${edit} dark=${k === 'dark'} w=${120} h=${78} />` : html`<span className="slot-empty"><${Ic} n="imageIc" s=${22} /></span>`}
      <span className="row" style=${{ gap: 4 }}><label className="btn sm"><${Ic} n="upload" s=${14} />${edit[k] ? T('Cambiar', 'Change') : T('Subir', 'Upload')}<input type="file" hidden accept="image/*,.svg" onChange=${() => updE({ [k]: true })} /></label>${
        edit[k] &&
        html`<button type="button" className="ib sm danger" onClick=${e => {
          e.stopPropagation();
          updE({ [k]: false });
        }} title=${T('Quitar', 'Remove')} aria-label=${T('Quitar', 'Remove')}><${Ic} n="trash" s=${14} /></button>`
      }</span>
    </div>`,
    )}</div>
    <div className="sec"><span>${T('Alinear con el plano', 'Align with the plan')}</span>${hq('fit')}</div>
    ${help === 'fit' && html`<${HelpBox} text=${T('Arrastrá la imagen hasta que sus paredes coincidan con las líneas verdes del plano. La rueda o el deslizador agrandan; las flechas giran de a 90°.', 'Drag the image until its walls match the plan’s green lines. The wheel or the slider resize it; the arrows turn it by 90°.')} onClose=${() => setHelp('')} />`}
    <div className="align19" onPointerDown=${drag} onWheel=${e => {
      e.preventDefault();
      updE(o => ({ fit: { ...o.fit, k: Math.max(50, Math.min(200, o.fit.k + (e.deltaY < 0 ? 2 : -2))) } }));
    }}>
      <div className="al-img" style=${{ transform: `translate(${edit.fit.x}px, ${edit.fit.y}px) scale(${edit.fit.k / 100}) rotate(${edit.fit.r}deg)`, background: edit.bg }}><${BgThumb19} x=${edit} dark=${mode === 'dark'} w=${300} h=${200} /></div>
      <div className="al-box"><svg className="al-walls" viewBox="0 0 96 64" preserveAspectRatio="none" aria-hidden="true"><rect x="6" y="6" width="84" height="52" fill="none" /><path d="M52 6v52M52 34h38" /></svg>
      ${[
        [30, 30],
        [70, 24],
        [66, 48],
      ].map(
        ([x, y], i) =>
          html`<i key=${i} className="al-sym" style=${{ left: (x / 96) * 100 + '%', top: (y / 64) * 100 + '%' }}></i>`,
      )}</div>
    </div>
    <${Row} icon="resize" label=${T('Tamaño', 'Size')}><input type="range" min="50" max="200" value=${edit.fit.k} onInput=${e => updE(o => ({ fit: { ...o.fit, k: +e.target.value } }))} aria-label=${T('Tamaño', 'Size')} /><span className="out">${edit.fit.k} %</span><//>
    <${Row} icon="rotate" label=${T('Girar', 'Rotate')}><span className="row" style=${{ gap: 4 }}><button type="button" className="btn sm" onClick=${() => updE(o => ({ fit: { ...o.fit, r: (o.fit.r + 270) % 360 } }))} aria-label=${T('Girar a la izquierda', 'Turn left')}><${Ic} n="undo" s=${14} /></button><button type="button" className="btn sm" onClick=${() => updE(o => ({ fit: { ...o.fit, r: (o.fit.r + 90) % 360 } }))} aria-label=${T('Girar a la derecha', 'Turn right')}><${Ic} n="rotate" s=${14} /></button><span className="sub">${edit.fit.r}°</span></span><//>
    <${Row} icon="move" label=${T('Posición', 'Position')}><span className="sub">${edit.fit.x}, ${edit.fit.y}</span><button type="button" className="lnk" onClick=${() => updE({ fit: { k: 100, x: 0, y: 0, r: 0 } })}>${T('Centrar', 'Centre')}</button><//>
    <${Row} icon="palette" label=${T('Color de fondo', 'Background colour')}><${ColorBtn} value=${edit.bg} onChange=${v => updE({ bg: v })} label=${T('Color de fondo', 'Background colour')} align="right" /><//>
    <div className="foot19 sticky"><button type="button" className="btn" data-nav="" onClick=${() => setEdit(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" onClick=${() => {
      setSets(l => (edit.isNew ? [...l, { ...edit, isNew: false }] : l.map(x => (x.id === edit.id ? { ...edit } : x))));
      setEdit(null);
      toast(
        env.join && !homeBg19(edit, sets)
          ? T('Todavía sin guardar en el servidor.', 'Not stored on the server yet.')
          : withSave19(),
      );
    }}><${Ic} n="check" s=${15} w=${2.4} />${T('Listo', 'Done')}</button></div>
  </div>`;
  if (review)
    return html`<div className="aj19 v15">
    <div className="ajhead"><button type="button" className="ib" data-hm-back="" onClick=${() => setReview(false)} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><b>${T('Revisar espacios', 'Review spaces')}</b><span></span></div>
    <div className="revhero"><${PlanThumb19} w=${150} h=${100} />${W('AjFondo19.outsideMarks', null)}</div>
    ${outside.length > 0 && html`<div className="note warn"><${Ic} n="warn" s=${15} /><span>${T('Hay símbolos fuera de los espacios dibujados. Elegí en qué espacio va cada uno.', 'There are symbols outside the drawn spaces. Choose the space for each one.')}</span><span></span></div>`}
    <div className="card">${!outside.length && html`<div className="li"><i className="led off"></i><span className="sub">${T('Sin dato', 'No data')}</span><span></span></div>`}${outside.map(([id, ic, n]) => html`<div key=${id} className="li rvrow"><i className="led warn"></i><span className="col" style=${{ minWidth: 0 }}><b className="ell"><${Ic} n=${ic} s=${14} /> ${T(...n)}</b><span className="sub">${T('Fuera de todos los espacios', 'Outside every space')}</span></span><select className="sel sm" value=${moveTo[id]} onChange=${e => setMoveTo(o => ({ ...o, [id]: e.target.value }))} aria-label=${T('Espacio', 'Space')}>${spaces.map(r => html`<option key=${r.id} value=${r.id}>${T(...r.name)}</option>`)}<option value="">${T('Sin espacio', 'No space')}</option></select></div>`)}</div>
    <div className="foot19 sticky"><button type="button" className="btn" data-nav="" onClick=${() => setReview(false)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" data-nav="1" onClick=${() => toast(notYet19())}><${Ic} n="check" s=${15} w=${2.4} />${T('Aplicar', 'Apply')}</button></div>
  </div>`;
  return html`<div className="aj19 v15">
    <div className="sec"><span>${T('Fondo del plano', 'Plan background')}</span>${hq('bg')}</div>
    ${help === 'bg' && html`<${HelpBox} text=${T('El fondo es la imagen de la casa. Se usa uno a la vez; cada uno tiene su versión clara y oscura. Tocá uno para usarlo y el lápiz para cambiar sus imágenes o alinearlo.', 'The background is the image of the home. One is used at a time; each has a light and a dark version. Tap one to use it and the pencil to change its images or align it.')} onClose=${() => setHelp('')} />`}
    <div className="sets19">${sets.map(
      x => html`<div key=${x.id} className=${cx('set19', active === x.id && 'on')}>
      <button type="button" className="set-b" onClick=${() => {
        if (env.join && !homeModel().home().plan.backgrounds.some(b => b.id === x.id))
          return toast(T('Todavía sin guardar en el servidor.', 'Not stored on the server yet.'));
        setActive(x.id);
        toast(T(`Fondo «${tname(x.name)}» en el plano.`, `Background «${tname(x.name)}» on the plan.`));
      }} aria-pressed=${active === x.id}>
        <span className="set-th"><span className=${cx('half', !x.light && 'none')}>${x.light ? html`<${BgThumb19} x=${x} w=${58} h=${46} />` : html`<${Ic} n="sun" s=${14} />`}</span><span className=${cx('half', !x.dark && 'none')}>${x.dark ? html`<${BgThumb19} x=${x} dark=${true} w=${58} h=${46} />` : html`<${Ic} n="moon" s=${14} />`}</span></span>
        <span className="set-n"><b className="ell">${tname(x.name)}</b><span className="sub">${x.light && x.dark ? T('Claro y oscuro', 'Light and dark') : x.light ? T('Sólo claro', 'Light only') : T('Sólo oscuro', 'Dark only')}</span></span>
        <span className="radio"><i></i></span>
      </button>
      <button type="button" className="ib sm set-e" onClick=${() => {
        setEdit({ ...x, fit: { ...x.fit } });
        setMode(x.light ? 'light' : 'dark');
      }} title=${T('Editar', 'Edit')} aria-label=${T('Editar', 'Edit') + ' ' + tname(x.name)}><${Ic} n="pencil" s=${15} /></button>
    </div>`,
    )}
      <button type="button" className="set19 add" data-nav="" onClick=${() => setEdit({ id: 'set' + Date.now(), isNew: true, name: T('Fondo nuevo', 'New background'), light: false, dark: false, furn: false, bg: '#FFFFFF', fit: { k: 100, x: 0, y: 0, r: 0 } })}><${Ic} n="plus" s=${20} w=${2.2} /><span>${T('Fondo nuevo', 'New background')}</span></button>
    </div>
    <div className="sec"><span>${T('Espacios', 'Spaces')} · ${spaces.length}</span>${hq('sp')}</div>
    ${help === 'sp' && html`<${HelpBox} text=${T('Cada espacio es una zona dibujada sobre el plano. Los símbolos que caen adentro pertenecen a ese espacio.', 'Each space is an area drawn on the plan. Symbols inside it belong to that space.')} onClose=${() => setHelp('')} />`}
    <div className="card">${spaces.map(r => html`<div key=${r.id} className="li sprow"><i className=${cx('led', r.zone ? 'ok' : 'warn')} title=${r.zone ? T('Dibujado en el plano', 'Drawn on the plan') : T('Sin zona dibujada', 'No area drawn')}></i><span className="col" style=${{ minWidth: 0 }}><b className="ell"><${Ic} n=${r.icon} s=${14} /> ${T(...r.name)}</b><span className="sub">${r.zone ? T('Dibujado en el plano', 'Drawn on the plan') : T('Falta dibujar su zona', 'Its area is not drawn')}</span></span><button type="button" className="ib sm" data-nav="1" onClick=${() => toast(T('Abre el editor de zonas en este espacio.', 'Opens the area editor on this space.'))} title=${T('Dibujar o mover', 'Draw or move')} aria-label=${T('Dibujar o mover', 'Draw or move')}><${Ic} n="pencil" s=${15} /></button></div>`)}</div>
    <div className="grid2"><button type="button" className="btn" data-nav="1" onClick=${() => toast(notYet19())}><${Ic} n="planIc" s=${15} />${T('Editar zonas', 'Edit areas')}</button><button type="button" className="btn" data-nav="1" onClick=${() => setReview(true)}><${Ic} n="eye" s=${15} />${T('Revisar espacios', 'Review spaces')}<i className="cnt">${W('AjFondo19.toReview', '')}</i></button></div>
    <div className="sec"><span>${T('Áreas de Home Assistant', 'Home Assistant areas')}</span>${hq('ha')}</div>
    ${help === 'ha' && html`<${HelpBox} text=${T('Cada espacio del plano se corresponde con un área de Home Assistant. Así los aparatos nuevos aparecen en su espacio y las automatizaciones usan los mismos nombres. Un espacio sin área no se pierde: sólo no se comparte con Home Assistant.', 'Each space on the plan matches a Home Assistant area. New devices then show up in their space and automations use the same names. A space with no area is not lost: it is just not shared with Home Assistant.')} onClose=${() => setHelp('')} />`}
    <div className="card">${spaces.map(r => html`<div key=${r.id} className="li harea"><i className=${cx('led', r.area ? 'ok' : 'off')}></i><span className="ell">${T(...r.name)}</span><select className="sel sm" value=${r.area || ''} onChange=${e => {
      const area = e.target.value;
      if (area === '@new') {
        e.target.value = r.area || '';
        return toast(notYet19());
      }
      setSpaces(l => l.map(x => (x.id === r.id ? { ...x, area } : x)));
      if (env.join)
        homePut({
          spaces: homeModel()
            .home()
            .spaces.map(x => (x.id === r.id ? { ...x, area } : x)),
        });
    }} aria-label=${T('Área de', 'Area of') + ' ' + T(...r.name)}><option value="">${T('Sin área', 'No area')}</option>${haAreas19().map(([v, n]) => html`<option key=${v} value=${v}>${T(...n)}</option>`)}<option value="@new">+ ${T('Crear', 'Create')} «${T(...r.name)}»</option></select></div>`)}</div>
    ${
      missing.length > 0 &&
      html`<button type="button" className="btn w" data-nav="1" onClick=${() => toast(notYet19())}><${Ic} n="plus" s=${16} w=${2.2} />${T('Crear en Home Assistant las áreas que faltan', 'Create the missing areas in Home Assistant')}</button>`
    }
    <div className="sec"><span>${T('Copia del plano', 'Plan copy')}</span></div>
    <div className="grid2"><button type="button" className="btn" data-nav="1" onClick=${() => toast(notYet19())}><${Ic} n="download" s=${15} />${T('Exportar', 'Export')}</button><button type="button" className="btn" data-nav="1" onClick=${() => toast(notYet19())}><${Ic} n="upload" s=${15} />${T('Importar', 'Import')}</button></div>
  </div>`;
}

const HOMES19 = W('HOMES19', []);

function AjHomes19({ toast }) {
  const [homes, setHomes] = useState(() => HOMES19.map(x => ({ ...x })));
  const [edit, setEdit] = useState('');
  const [ask, setAsk] = useState('');
  const [nw, setNw] = useState(null);
  if (nw)
    return html`<div className="aj19 v15">
    <div className="ajhead"><button type="button" className="ib" data-hm-back="" onClick=${() => (nw.step > 1 ? setNw({ ...nw, step: nw.step - 1 }) : setNw(null))} title=${T('Volver', 'Back')} aria-label=${T('Volver', 'Back')}><${Ic} n="chevLeft" s=${20} w=${2} /></button><b>${T('Hogar nuevo', 'New home')}</b><span className="sub">${nw.step} / 3</span></div>
    ${nw.step === 1 && html`<${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${nw.name} onInput=${e => setNw({ ...nw, name: e.target.value })} placeholder=${T('Ej.: Departamento', 'E.g. Flat')} /><//>`}
    ${
      nw.step === 2 &&
      html`<div className="gtiles three">${[
        ['upload', T('Subir el plano', 'Upload the plan')],
        ['planIc', T('Dibujarlo', 'Draw it')],
        ['copy', T('Copiar de otro hogar', 'Copy from another home')],
      ].map(
        ([ic, n]) =>
          html`<button key=${n} type="button" className=${cx('gtile', nw.plan === n && 'on')} onClick=${() => setNw({ ...nw, plan: n })}><${Ic} n=${ic} s=${20} /><span>${n}</span></button>`,
      )}</div>`
    }
    ${nw.step === 3 && html`<div className="card pad col" style=${{ gap: 6 }}><b>${nw.name || T('Hogar nuevo', 'New home')}</b><span className="sub">${nw.plan || T('Sin plano todavía', 'No plan yet')}</span><span className="sub">${T('Las áreas de Home Assistant se vinculan en Plano y espacios.', 'Home Assistant areas are linked in Plan and spaces.')}</span></div>`}
    <div className="foot19 sticky"><button type="button" className="btn" data-nav="" onClick=${() => setNw(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" data-nav="1" disabled=${nw.step === 1 && !nw.name} onClick=${() => {
      if (nw.step < 3) setNw({ ...nw, step: nw.step + 1 });
      else toast(notYet19());
    }}>${nw.step < 3 ? T('Siguiente', 'Next') : T('Crear', 'Create')}</button></div>
  </div>`;
  return html`<div className="aj19 v15">
    <div className="homes19">${homes.map(
      x => html`<div key=${x.id} className=${cx('home19', x.active && 'on')}>
      <${PlanThumb19} furn=${x.furn} w=${140} h=${92} accent=${x.active ? '#4F7A5A' : '#9AA59F'} />
      <div className="home-tx">${edit === x.id ? html`<input className="tx" value=${x.name} onInput=${e => setHomes(l => l.map(y => (y.id === x.id ? { ...y, name: e.target.value } : y)))} aria-label=${T('Nombre', 'Name')} />` : html`<b className="ell">${x.name}</b>`}<span className="sub">${x.spaces} ${T('espacios', 'spaces')} · ${x.syms} ${T('símbolos', 'symbols')}</span></div>
      <div className="home-acts">
        ${
          x.active
            ? html`<span className="kchip on"><${Ic} n="check" s=${12} w=${2.6} />${T('En uso', 'In use')}</span>`
            : html`<button type="button" className="btn sm pri" data-nav="1" onClick=${() => toast(notYet19())}>${T('Usar', 'Use')}</button>`
        }
        <button type="button" className=${cx('ib sm', edit === x.id && 'on')} data-nav="1" onClick=${() => setEdit(edit === x.id ? '' : x.id)} title=${edit === x.id ? T('Listo', 'Done') : T('Renombrar', 'Rename')} aria-label=${T('Renombrar', 'Rename')}><${Ic} n=${edit === x.id ? 'check' : 'pencil'} s=${15} /></button>
        <button type="button" className="ib sm" data-nav="1" onClick=${() => toast(notYet19())} title=${T('Duplicar', 'Duplicate')} aria-label=${T('Duplicar', 'Duplicate')}><${Ic} n="copy" s=${15} /></button>
        <button type="button" className="ib sm danger" disabled=${x.active} onClick=${() => setAsk(x.id)} title=${x.active ? T('No se puede borrar el hogar en uso', 'The home in use cannot be deleted') : T('Borrar', 'Delete')} aria-label=${T('Borrar', 'Delete')}><${Ic} n="trash" s=${15} /></button>
      </div>
      ${
        ask === x.id &&
        html`<div className="home-ask"><${ConfirmBar} text=${T(`¿Borrar «${x.name}» con su plano y sus símbolos?`, `Delete «${x.name}» with its plan and symbols?`)} yes=${T('Borrar', 'Delete')} onYes=${() => {
          setAsk('');
          toast(notYet19());
        }} onNo=${() => setAsk('')} /></div>`
      }
    </div>`,
    )}
      <button type="button" className="home19 add" data-nav="" onClick=${() => setNw({ step: 1, name: '', plan: '' })}><${Ic} n="plus" s=${24} w=${2} /><b>${T('Hogar nuevo', 'New home')}</b></button>
    </div>
  </div>`;
}

const HEALTH19 = W('HEALTH19', []);

const health19 = () => {
  if (!env.join) return HEALTH19;
  const m = homeModel();
  const { states } = m.ha();
  if (!online19() || !Object.keys(states).length) return [];
  const all = m.symbols();
  const has = e => Object.hasOwn(states, e);
  const below = alGen19().batPct;
  const row = (s, text) => [s.icon || kindIc(s.type), [s.name, s.name], [text, text], ['Ver', 'See'], s.id];
  const some = test => all.map(s => [s, m.entitiesOf(s.id).filter(test)]).filter(([, l]) => l.length);
  return [
    ['away', ['Caídos', 'Offline'], 'wifi', 'bad', some(e => has(e) && states[e].state === 'unavailable').map(([s, l]) => row(s, l.map(e => m.nameOf(e)).join(' · ')))],
    ['gone', ['Faltan', 'Missing'], 'haInfo', 'bad', some(e => !has(e)).map(([s, l]) => row(s, l.join(' · ')))],
    ['battery', ['Batería', 'Battery'], 'battery', 'warn', all
      .map(s => [s, (m.liveValues(s.id) || {}).battery])
      .filter(([, b]) => b != null && b < below)
      .sort((a, b) => a[1] - b[1])
      .map(([s, b]) => row(s, uWith(b, ' %', 0)))],
  ];
};

function AjHealth19({ toast }) {
  const [, setBeat] = useState(0);
  useEffect(() => {
    const beat = () => setBeat(n => n + 1);
    const records = records19();
    const offs = [homeModel().subscribe('states', beat), records && records.subscribe(beat)];
    return () => offs.forEach(off => off && off());
  }, []);
  const [f, setF] = useState('all');
  const groups = health19();
  const known = groups.length > 0;
  const total = groups.reduce((a, g) => a + g[4].length, 0);
  return html`<div className="aj19 v15">
    <div className="hlhero"><span className=${cx('hl-ring', !known ? 'none' : total ? 'warn' : 'ok')}><b>${known ? total : '—'}</b></span><span className="col" style=${{ minWidth: 0 }}><b>${!known ? T('Sin dato', 'No data') : total ? T('Cosas para revisar', 'Things to check') : T('Todo en orden', 'All good')}</b><span className="sub">${env.join ? (known ? homeModel().symbols().length + ' ' + T('aparatos', 'devices') : '') : W('AjHealth19.checked', '')}</span></span><button type="button" className="ib" data-nav="1" onClick=${() => {
      setBeat(n => n + 1);
      toast(!env.join ? notYet19() : known ? T('Revisado recién', 'Just checked') : T('Sin conexión', 'No connection'));
    }} title=${T('Revisar de nuevo', 'Check again')} aria-label=${T('Revisar de nuevo', 'Check again')}><${Ic} n="sync" s=${17} /></button></div>
    <div className="hlfilter" style=${env.join && known ? { gridTemplateColumns: `repeat(${groups.length + 1}, minmax(0, 1fr))` } : null} role="radiogroup" aria-label=${T('Mostrar', 'Show')}>${[['all', T('Todo', 'All'), 'listSel', known ? total : '—'], ...groups.map(([k, n, ic, , rows]) => [k, T(...n), ic, rows.length])].map(([k, n, ic, c]) => html`<button key=${k} type="button" role="radio" aria-checked=${f === k} className=${cx('hlf', f === k && 'on')} onClick=${() => setF(k)} title=${n}><${Ic} n=${ic} s=${16} /><b>${c}</b><span className="ell">${n}</span></button>`)}</div>
    ${groups
      .filter(g => (f === 'all' || f === g[0]) && g[4].length)
      .map(
        ([k, n, ic, lv, rows]) => html`<div key=${k} className="hlgrp">
      <div className="sec hlsec"><span>${T(...n)} · ${rows.length}</span></div>
      <div className="card">${rows.map(r => {
        return html`<div key=${r[4] || r[1][0]} className="li hlrow"><span className="hl-ic"><${Ic} n=${r[0]} s=${16} /><i className=${cx('led', lv)}></i></span><span className="col" style=${{ minWidth: 0 }}><b className="ell">${T(...r[1])}</b><span className="sub ell">${T(...r[2])}</span></span><button type="button" className="btn sm" data-nav="1" onClick=${() => {
          if (!r[4]) return toast(notYet19());
          showSymbol(r[4]);
          go('ficha');
        }}>${T(...r[3])}</button></div>`;
      })}</div>
    </div>`,
      )}
  </div>`;
}

const AL_TYPE19 = r =>
  ({
    state: ['door', ['Puertas y ventanas', 'Doors and windows']],
    temp: ['thermo', ['Temperatura', 'Temperature']],
    hum: ['water', ['Humedad', 'Humidity']],
    power: ['flash', ['Consumo', 'Power use']],
    battery: ['battery', ['Batería', 'Battery']],
    leak: ['water', ['Fugas de agua', 'Water leaks']],
  })[r] || ['bell', ['Otras', 'Other']];

function AjAlerts19({ toast }) {
  const [al0, setAl0] = useState(als19);
  const [gen0, setGen0] = useState(alGen19);
  const al = env.join ? [...als19(), ...al0.filter(a => a.nw)] : al0;
  const gen = env.join ? alGen19() : gen0;
  const [open, setOpen] = useState('');
  const [ask, setAsk] = useState('');
  const [pick, setPick] = useState(false);
  const setAl = f => {
    markDirty19();
    if (!env.join) return setAl0(f);
    const next = f(al);
    homeAlerts19(next);
    setAl0(next);
  };
  const setGen = f => {
    if (!env.join) return setGen0(f);
    const next = f(gen);
    homeGeneral19(next);
    setGen0(next);
  };
  const upd = (id, p) => setAl(l => l.map(a => (a.id === id ? { ...a, ...p } : a)));
  const types = [...new Set(al.map(a => a.read))];
  const devName = a => {
    const d = udev(a.dev);
    return d ? T(...d.name) : '—';
  };
  return html`<div className="aj19 v15">
    <div className="sec"><span>${T('Para toda la casa', 'For the whole home')}</span></div>
    <div className="card">
      <div className="li alg"><span className="tile"><${Ic} n="wifi" s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b>${T('Un aparato deja de responder', 'A device stops answering')}</b>${gen.off && html`<span className="row" style=${{ gap: 6, marginTop: 4 }}><span className="sub">${T('Después de', 'After')}</span><${Step19} value=${gen.offMin} onChange=${v => setGen(g => ({ ...g, offMin: v }))} unit="min" steps=${DUR_STEPS} /></span>`}</span><${Tog} on=${gen.off} onChange=${v => setGen(g => ({ ...g, off: v }))} label=${T('Avisar si un aparato deja de responder', 'Warn when a device stops answering')} /></div>
      <div className="li alg"><span className="tile"><${Ic} n="battery" s=${16} /></span><span className="col" style=${{ minWidth: 0 }}><b>${T('Batería baja', 'Low battery')}</b>${gen.bat && html`<span className="row" style=${{ gap: 6, marginTop: 4 }}><span className="sub">${T('Menos de', 'Below')}</span><${Step19} value=${gen.batPct} onChange=${v => setGen(g => ({ ...g, batPct: v }))} unit="%" steps=${[5, 10, 15, 20, 25, 30, 40, 50]} /></span>`}</span><${Tog} on=${gen.bat} onChange=${v => setGen(g => ({ ...g, bat: v }))} label=${T('Avisar con batería baja', 'Warn on low battery')} /></div>
    </div>
    ${types.map(r => {
      const [ic, n] = AL_TYPE19(r);
      const list = al.filter(a => a.read === r);
      return html`<div key=${r}>
      <div className="sec"><span><${Ic} n=${ic} s=${14} /> ${T(...n)} · ${list.length}</span></div>
      <div className="card">${list.map(
        a => html`<div key=${a.id} className=${cx('alrow', open === a.id && 'open')}>
        <div className="li alr"><i className="v-sevdot" style=${{ background: SEVC[a.sev] }} title=${T(...SEVN[a.sev])}></i><button type="button" className="t tbtn" onClick=${() => setOpen(open === a.id ? '' : a.id)} aria-expanded=${open === a.id}><b className="ell">${nmOf(a)}</b><small className="ell">${devName(a)} · ${a.op} ${vv(a.val)}${a.dur ? ' · ' + a.dur + ' min' : ''}${a.phone ? ' · ' + T('al teléfono', 'to the phone') : ''}</small></button><${Tog} on=${a.on} onChange=${v => upd(a.id, { on: v })} label=${T('Activar', 'Turn on') + ' ' + nmOf(a)} /></div>
        ${
          open === a.id &&
          html`<div className="albody">
          <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${nmOf(a)} onInput=${e => upd(a.id, { name: e.target.value })} /><//>
          <${Row} icon="link" label=${T('Aparato', 'Device')} wide><select className="sel" value=${a.dev} onChange=${e => upd(a.id, { dev: e.target.value })}>${!a.dev && html`<option value="">${T('Elegir…', 'Choose…')}</option>`}${uDev().map(d => html`<option key=${d.id} value=${d.id} disabled=${!alHas19(homeModel().symbol(d.id), a.read)}>${T(...d.name)}</option>`)}</select><//>
          ${typeof a.val === 'number' && html`<${Row} icon="gauge" label=${T('Cuando', 'When')} wide><span className="row" style=${{ gap: 6 }}><button type="button" className="opbtn" onClick=${() => upd(a.id, { op: a.op === '>' ? '<' : '>' })} title=${T('Tocá para cambiar', 'Tap to change')}>${a.op === '>' ? T('más de', 'above') : T('menos de', 'below')}</button><${Step19} value=${a.val} onChange=${v => upd(a.id, { val: v })} unit=${(AL_READS[a.dev] || []).find(x => x[0] === a.read)?.[2] || ''} steps=${null} /></span><//>`}
          <${Row} icon="clock" label=${T('Durante', 'For')}><${Step19} value=${a.dur} onChange=${v => upd(a.id, { dur: v })} unit="min" steps=${DUR_STEPS} /><//>
          <${Row} icon="sevIc" label=${T('Gravedad', 'Severity')} wide><${Seg} small value=${a.sev} options=${['info', 'warn', 'crit'].map(k => [k, T(...SEVN[k])])} onChange=${v => upd(a.id, { sev: v })} label=${T('Gravedad', 'Severity')} /><//>
          <${Row} icon="bell" label=${T('Al teléfono', 'To the phone')}><span></span><${Tog} on=${a.phone} onChange=${v => upd(a.id, { phone: v })} label=${T('Avisar al teléfono', 'Notify the phone')} /><//>
          ${
            ask === a.id &&
            html`<${ConfirmBar} text=${(LANG === 'es' ? '¿Borrar «' : 'Delete «') + nmOf(a) + '»?'} yes=${T('Borrar', 'Delete')} onYes=${() => {
              setAl(l => l.filter(x => x.id !== a.id));
              setAsk('');
              setOpen('');
            }} onNo=${() => setAsk('')} />`
          }
          <div className="foot19"><button type="button" className="btn ghost danger" onClick=${() => setAsk(a.id)}><${Ic} n="trash" s=${15} />${T('Borrar', 'Delete')}</button><button type="button" className="btn pri" data-nav="1" disabled=${!a.dev} title=${a.dev ? null : T('Elegí un aparato', 'Choose a device')} onClick=${() => {
            if (a.nw) {
              addAlert19(a);
              upd(a.id, { nw: false });
            }
            setOpen('');
            toast(withSave19());
          }}><${Ic} n="check" s=${15} w=${2.4} />${T('Listo', 'Done')}</button></div>
        </div>`
        }
      </div>`,
      )}</div>
    </div>`;
    })}
    ${
      pick
        ? html`<div className="card pad col" style=${{ gap: 8 }}><div className="row" style=${{ justifyContent: 'space-between' }}><b>${T('¿Qué querés vigilar?', 'What do you want to watch?')}</b><button type="button" className="ib sm" data-hm-back="" onClick=${() => setPick(false)} aria-label=${T('Cerrar', 'Close')}><${Ic} n="close" s=${15} w=${2} /></button></div><div className="gtiles three">${[
            'state',
            'temp',
            'hum',
            'power',
            'battery',
            'leak',
          ].map(r => {
            const [ic, n] = AL_TYPE19(r);
            const dev = alDev19(r);
            return html`<button key=${r} type="button" className="gtile" disabled=${!dev} title=${dev ? null : T('Ningún aparato informa esto', 'No device reports this')} style=${dev ? null : { opacity: 0.45, cursor: 'default' }} onClick=${() => {
              const id = 'a' + Date.now();
              setAl(l => [
                ...l,
                {
                  id,
                  dev,
                  name: T('Alerta nueva', 'New alert'),
                  read: r,
                  op: r === 'state' || r === 'leak' ? '=' : '>',
                  val: r === 'state' || r === 'leak' ? ['Abierta', 'Open'] : 0,
                  dur: 10,
                  sev: 'warn',
                  phone: false,
                  on: true,
                  nw: true,
                },
              ]);
              setOpen(id);
              setPick(false);
            }}><${Ic} n=${ic} s=${19} /><span>${T(...n)}</span></button>`;
          })}</div></div>`
        : html`<button type="button" className="btn w" data-nav="1" onClick=${() => setPick(true)}><${Ic} n="plus" s=${16} w=${2.2} />${T('Nueva alerta', 'New alert')}</button>`
    }
  </div>`;
}

function StyleLook22() {
  const [, force] = useState(0);
  const demo = useMemo(() => makeInit('ac'), []);
  const pieces = demo.controls.filter(c => FN[c.fn].k !== 'info' && c.grid.w <= 2 && c.grid.h <= 1).slice(0, 3);
  const st = GS.style;
  const sk = SYM_SKIN[st]('ac');
  const pick = id => {
    setGlobal({ style: id });
    force(x => x + 1);
  };
  return html`<div className="sl22">
    <div className="r sl-h"><span className="ic"><${Ic} n="grid4" s=${18} /></span><span className="lb">${T('Estilo de símbolos y controles', 'Style of symbols and controls')}</span><span></span><span></span></div>
    <div className="sl-tiles" role="radiogroup" aria-label=${T('Estilo', 'Style')}>${STYLE_IDS.map(id => {
      const k = SYM_SKIN[id]('ac');
      return html`<button key=${id} type="button" role="radio" aria-checked=${st === id} className=${cx('sl-t', st === id && 'on')} onClick=${() => pick(id)} title=${T(...STYLES[id].tip)}><span className="sl-sw" style=${{ background: k.bg, color: k.fg, boxShadow: k.sh, border: k.bd, borderRadius: k.rad, fontFamily: k.font }}><${Ic} n="ac" s=${15} /></span><span>${T(...STYLES[id].n)}</span></button>`;
    })}</div>
    <div className=${cx('sl-prev v15', 'st-' + st)} aria-label=${T('Vista previa', 'Preview')}>
      <span className="sl-sym" style=${{ background: sk.bg, color: sk.fg, boxShadow: sk.sh, border: sk.bd, borderRadius: sk.rad, fontFamily: sk.font, backdropFilter: sk.blur ? 'blur(6px)' : null }}><${Ic} n="ac" s=${20} /><b>24 °C</b></span>
      <span className="sl-pcs">${pieces.map(c => html`<span key=${c.id} className="sl-pc"><${Ctl} c=${c} v=${demo.ctlVal[c.id]} onV=${() => {}} place="panel" fit=${[Math.min(150, c.grid.w * 66), Math.min(62, c.grid.h * 62)]} st=${st} onSend=${() => {}} /></span>`)}</span>
    </div>
  </div>`;
}

const entOpt23 = e => [
  e.id,
  e.ic,
  T(...e.n),
  e.id,
  false,
  e.st == null ? '' : e.k === 'num' ? fmt19(e.st) + (e.unit ? ' ' + e.unit : '') : stName23(e.id, e.st),
];

const entGroups23 = f => {
  const list = things23().filter(f);
  const areas = [...new Set(list.map(e => e.area))].sort((a, b) => !a - !b || a.localeCompare(b));
  return areas.map(a => [T(...placeOrNone(a)), list.filter(e => e.area === a).map(entOpt23)]);
};

const stGroups23 = id => {
  const e = ent23(id);
  return [[null, (e && e.opts ? e.opts : []).map(([v, n, ic]) => [v, ic, T(...n)])]];
};

const KIND_IC23 = { ac: 'ac', tv: 'tv', fan: 'fan', light: 'bulb', cover: 'curtain', purifier: 'wind', robot: 'robot' };

const KEYIC23 = [
  [/^power/i, 'power'],
  [/\+/, 'plus'],
  [/−|-$/, 'minus'],
  [/cool/i, 'snow'],
  [/heat/i, 'fire'],
  [/dry/i, 'water'],
  [/swing|oscil/i, 'swing'],
  [/eco/i, 'leaf'],
  [/turbo/i, 'flash'],
  [/sleep/i, 'moon'],
  [/timer/i, 'timer'],
  [/mute/i, 'volumeOff'],
  [/light/i, 'bulb'],
  [/direction/i, 'sync'],
  [/fan|speed/i, 'fan'],
  [/^home/i, 'home'],
  [/^back/i, 'back'],
  [/^ok$/i, 'check'],
  [/play|pause/i, 'play'],
  [/^up$/i, 'arrowUp'],
  [/^down$/i, 'arrowDown'],
  [/hdmi|^tv$/i, 'input'],
  [/apps/i, 'apps'],
  [/menu/i, 'menu'],
  [/mode|auto/i, 'listSel'],
];

const keyIc23 = k => (KEYIC23.find(([r]) => r.test(k)) || [0, 'push'])[1];

const remotes23 = () => {
  const kept = fresh23();
  if (!kept.remotes) kept.remotes = env.automations.remotesOf(homeModel());
  return kept.remotes;
};

const keysOf23 = rid => (remotes23().find(r => r.id === rid) || { keys: [] }).keys;

const ctlGroups23 = () => [
  [
    T('Aprendidos', 'Learned'),
    remotes23().map(({ id, keys }) => [
      id,
      KIND_IC23[REMOTE_KIND[id]] || 'remote',
      remName23(id),
      (id.startsWith('hm:') ? 'Home Assistant' : id.slice(0, 2).toUpperCase()) +
        ' · ' +
        keys.length +
        ' ' +
        (keys.length === 1 ? T('botón', 'button') : T('botones', 'buttons')),
    ]),
  ],
];

const keyGroups23 = rid => [[null, keysOf23(rid).map(([k, name]) => [k, keyIc23(name), name])]];

const C23 = {
  state: ['state', ['Un estado', 'A state']],
  num: ['gauge', ['Un valor', 'A value']],
  time: ['clock', ['Un horario', 'A time range']],
  sun: ['sun', ['De día o de noche', 'Day or night']],
  group: ['group23', ['Un grupo', 'A group']],
};

const A23 = {
  key: ['remote', ['Botón de un control', 'A remote’s button']],
  svc: ['toggleIc', ['Un aparato', 'A device']],
  notify: ['bell', ['Avisar', 'Notify']],
  wait: ['clock', ['Esperar', 'Wait']],
  if: ['branch23', ['Si… / si no…', 'If… / else…']],
};

const OPS23 = () => [
  ['and', T('Todas', 'All')],
  ['or', T('Alguna', 'Any')],
  ['not', T('Ninguna', 'None')],
];

const newWhen23 = k =>
  k === 'time'
    ? { k, at: '07:00', days: [1, 2, 3, 4, 5] }
    : k === 'sun'
      ? { k, ev: 'sunset', min: 0, dir: 'before' }
      : k === 'state'
        ? { k, e: '', to: '', for: 0 }
        : { k, e: '', op: 'above', v: 0, for: 0 };

const newCond23 = k =>
  k === 'state'
    ? { k, e: '', is: '', for: 0 }
    : k === 'num'
      ? { k, e: '', op: 'above', v: 0 }
      : k === 'time'
        ? { k, after: '08:00', before: '23:00', days: [0, 1, 2, 3, 4, 5, 6] }
        : k === 'sun'
          ? { k, is: 'night' }
          : { k, op: 'or', items: [] };

const newAct23 = k =>
  k === 'key'
    ? { k, rid: '', key: '' }
    : k === 'svc'
      ? { k, e: '', svc: '' }
      : k === 'notify'
        ? { k, to: '', msg: '' }
        : k === 'wait'
          ? { k, min: 5 }
          : { k, cond: { op: 'and', items: [] }, then: [], else: [] };

const at23 = (arr, i, p) => arr.map((x, j) => (j === i ? (typeof p === 'function' ? p(x) : { ...x, ...p }) : x));

const firstOf23 = id => ((ent23(id).opts[0] || [''])[0]);

const near23 = (id, v) => {
  const { st } = ent23(id);
  return typeof st === 'number' ? Math.round(st) : v;
};

const ys23 = s =>
  typeof s !== 'string'
    ? String(s)
    : /^[A-Za-z_][\w.\- /]*$/.test(s) && !/^(on|off|yes|no|true|false)$/i.test(s)
      ? s
      : JSON.stringify(s);

function yaml23(v, ind = 0) {
  const p = ' '.repeat(ind);
  if (Array.isArray(v))
    return v.length
      ? v
          .map(x =>
            x && typeof x === 'object' && !Array.isArray(x)
              ? p + '- ' + yaml23(x, ind + 2).trimStart()
              : p + '- ' + ys23(x),
          )
          .join('\n')
      : p + '[]';
  if (v && typeof v === 'object')
    return Object.entries(v)
      .map(([k, x]) =>
        x && typeof x === 'object'
          ? Array.isArray(x) && !x.length
            ? p + k + ': []'
            : p + k + ':\n' + yaml23(x, ind + 2)
          : p + k + ': ' + ys23(x),
      )
      .join('\n');
  return p + ys23(v);
}

const trashBtn23 = (fn, label) =>
  html`<button type="button" className="ib sm" onClick=${fn} title=${label || T('Quitar', 'Remove')} aria-label=${label || T('Quitar', 'Remove')}><${Ic} n="trash" s=${15} /></button>`;

function Days23({ days, set }) {
  return html`<span className="days">${DAYS23().map((dn, di) => html`<button key=${di} type="button" className=${cx('dayb', days.includes(di) && 'on')} aria-pressed=${days.includes(di)} onClick=${() => set(days.includes(di) ? days.filter(d => d !== di) : [...days, di].sort())}>${dn}</button>`)}</span>`;
}

const NumOp23 = ({ x, set }) =>
  html`<${Seg} small value=${x.op} options=${[
    ['above', T('más de', 'above')],
    ['below', T('menos de', 'below')],
  ]} onChange=${v => set({ op: v })} label=${T('Límite', 'Limit')} /><${Step19} value=${x.v} onChange=${v => set({ v })} unit=${(ent23(x.e) || {}).unit || ''} steps=${null} low=${-Infinity} />`;

const For23 = ({ x, set }) =>
  html`<span className="for23"><span className="sub">${T('durante', 'for')}</span><${Step19} value=${x.for || 0} onChange=${v => set({ for: v })} unit="min" steps=${DUR_STEPS} /></span>`;

function WhenRow23({ w, set, del }) {
  const [ic, n] = W23[w.k];
  return html`<div className="au-row">
    <div className="au-rh"><span className="tile"><${Ic} n=${ic} s=${15} /></span><b>${T(...n)}</b>${trashBtn23(del)}</div>
    ${w.k === 'time' && html`<div className="au-f"><input type="time" className="tx tm" value=${w.at} onInput=${e => set({ at: e.target.value })} aria-label=${T('Hora', 'Time')} /><${Days23} days=${w.days} set=${d => set({ days: d })} /></div>`}
    ${
      w.k === 'sun' &&
      html`<div className="au-f"><${Seg} small value=${w.ev} options=${[
        ['sunrise', T('Sale el sol', 'Sunrise')],
        ['sunset', T('Se pone el sol', 'Sunset')],
      ]} onChange=${v => set({ ev: v })} label=${T('Sol', 'Sun')} /></div>
      <div className="au-f"><${Step19} value=${w.min} onChange=${v => set({ min: v })} unit="min" steps=${DUR_STEPS} />${
        w.min > 0
          ? html`<${Seg} small value=${w.dir} options=${[
              ['before', T('antes', 'before')],
              ['after', T('después', 'after')],
            ]} onChange=${v => set({ dir: v })} label=${T('Antes o después', 'Before or after')} />`
          : html`<span className="sub">${T('justo', 'exactly')}</span>`
      }</div>`
    }
    ${
      w.k === 'state' &&
      html`<${Drop23} wide search value=${w.e} groups=${entGroups23(e => e.k === 'state')} placeholder=${entName23(w.e)} onChange=${v => set({ e: v, to: firstOf23(v) })} label=${T('Qué cambia', 'What changes')} />
      <div className="au-f"><span className="sub">${T('pasa a', 'becomes')}</span><${Drop23} compact value=${w.to} groups=${stGroups23(w.e)} placeholder=${stName23(w.e, w.to)} onChange=${v => set({ to: v })} label=${T('Pasa a', 'Becomes')} /><${For23} x=${w} set=${set} /></div>`
    }
    ${
      w.k === 'num' &&
      html`<${Drop23} wide search value=${w.e} groups=${entGroups23(e => e.k === 'num')} placeholder=${entName23(w.e)} onChange=${v => set({ e: v, v: near23(v, w.v) })} label=${T('Qué valor', 'Which value')} />
      <div className="au-f"><${NumOp23} x=${w} set=${set} /><${For23} x=${w} set=${set} /></div>`
    }
  </div>`;
}

function WhenList23({ list, set }) {
  return html`<div className="col l23">
    ${list.map((w, i) => html`<div key=${i} className="col l23">${i > 0 && html`<span className="join23">${T('o', 'or')}</span>`}<${WhenRow23} w=${w} set=${p => set(l => at23(l, i, p))} del=${() => set(l => l.filter((_, j) => j !== i))} /></div>`)}
    ${!list.length && html`<span className="sub">${T('Sólo con el botón en Ahora', 'Only with the button in Now')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${T('Agregar cuándo', 'Add a when')} groups=${[[null, Object.entries(W23).map(([k, [ic, n]]) => [k, ic, T(...n)])]]} onChange=${k => set(l => [...l, newWhen23(k)])} label=${T('Agregar cuándo', 'Add a when')} />
  </div>`;
}

const condLed23 = ok =>
  html`<i className=${cx('led', ok ? 'ok' : 'off')} title=${ok == null ? T('Sin dato', 'No data') : ok ? T('Ahora se cumple', 'True now') : T('Ahora no se cumple', 'False now')}></i>`;

function CondRow23({ c, set, del, depth }) {
  if (c.k === 'group')
    return html`<${CondGroup23} g=${c} set=${p => set(typeof p === 'function' ? p : x => ({ ...x, ...p }))} depth=${depth + 1} del=${del} />`;
  const ok = condNow23(c);
  return html`<div className="au-row">
    <div className="au-rh"><span className="tile"><${Ic} n=${C23[c.k][0]} s=${15} /></span><b>${T(...C23[c.k][1])}</b><span className="row" style=${{ gap: 4 }}>${condLed23(ok)}${trashBtn23(del)}</span></div>
    ${
      c.k === 'state' &&
      html`<${Drop23} wide search value=${c.e} groups=${entGroups23(e => e.k === 'state')} placeholder=${entName23(c.e)} onChange=${v => set({ e: v, is: firstOf23(v) })} label=${T('Qué', 'What')} />
      <div className="au-f"><span className="sub">${T('está', 'is')}</span><${Drop23} compact value=${c.is} groups=${stGroups23(c.e)} placeholder=${stName23(c.e, c.is)} onChange=${v => set({ is: v })} label=${T('Está', 'Is')} /><${For23} x=${c} set=${set} /></div>`
    }
    ${c.k === 'num' && html`<${Drop23} wide search value=${c.e} groups=${entGroups23(e => e.k === 'num')} placeholder=${entName23(c.e)} onChange=${v => set({ e: v, v: near23(v, c.v) })} label=${T('Qué valor', 'Which value')} /><div className="au-f"><${NumOp23} x=${c} set=${set} /></div>`}
    ${c.k === 'time' && html`<div className="au-f"><span className="sub">${T('entre', 'between')}</span><input type="time" className="tx tm" value=${c.after} onInput=${e => set({ after: e.target.value })} aria-label=${T('Desde', 'From')} /><span className="sub">${T('y', 'and')}</span><input type="time" className="tx tm" value=${c.before} onInput=${e => set({ before: e.target.value })} aria-label=${T('Hasta', 'To')} /></div><div className="au-f"><${Days23} days=${c.days} set=${d => set({ days: d })} /></div>`}
    ${
      c.k === 'sun' &&
      html`<div className="au-f"><${Seg} small value=${c.is} options=${[
        ['day', T('De día', 'Daytime'), 'sun'],
        ['night', T('De noche', 'Night-time'), 'moon'],
      ]} onChange=${v => set({ is: v })} label=${T('Sol', 'Sun')} /><span className="sub">sun.sun</span></div>`
    }
  </div>`;
}

function CondGroup23({ g, set, depth = 0, del }) {
  const ok = condNow23(g);
  const items = g.items || [];
  const setItems = fn => set(x => ({ ...x, items: fn(x.items || []) }));
  return html`<div className=${cx('cg23', 'op-' + g.op, depth > 0 && 'nested')}>
    <div className="cg-h"><${Seg} small value=${g.op} options=${OPS23()} onChange=${v => set(x => ({ ...x, op: v }))} label=${T('Cuáles se cumplen', 'Which must be true')} />${condLed23(ok)}${depth > 0 ? trashBtn23(del, T('Quitar el grupo', 'Remove the group')) : html`<span></span>`}</div>
    ${items.map((c, i) => html`<div key=${i} className="col l23">${i > 0 && html`<span className=${cx('join23', 'op-' + g.op)}>${JOIN23(g.op)}</span>`}<${CondRow23} c=${c} depth=${depth} set=${p => setItems(l => at23(l, i, p))} del=${() => setItems(l => l.filter((_, j) => j !== i))} /></div>`)}
    ${!items.length && depth === 0 && html`<span className="sub">${T('Sin condiciones: corre siempre', 'No conditions: it always runs')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${depth > 0 ? T('Agregar al grupo', 'Add to the group') : T('Agregar condición', 'Add a condition')} groups=${[
      [
        null,
        Object.entries(C23)
          .filter(([k]) => k !== 'group' || depth < 2)
          .map(([k, [ic, n]]) => [k, ic, T(...n)]),
      ],
    ]} onChange=${k => setItems(l => [...l, newCond23(k)])} label=${T('Agregar condición', 'Add a condition')} />
  </div>`;
}

function ActRow23({ a, set, del, i, up, depth }) {
  const [ic, n] = A23[a.k];
  const s = a.k === 'svc' ? svcOf23(a.e, a.svc) : null;
  const v = s && (takes23(a.e, a.svc) || (a.val === undefined ? null : s[3]));
  const does = a.k === 'svc' ? svcs23(a.e).filter(x => x === s || offers23(a.e).includes(x)) : [];
  const start = (e, svc) => set({ e, svc, val: valOf23(e, svc) });
  return html`<div className=${cx('au-row', a.k === 'if' && 'if23')}>
    <div className="au-rh"><span className="au-n">${i + 1}</span><b><${Ic} n=${ic} s=${15} /> ${T(...n)}</b><span className="row" style=${{ gap: 0 }}>${i > 0 && html`<button type="button" className="ib sm" onClick=${up} title=${T('Antes', 'Earlier')} aria-label=${T('Antes', 'Earlier')}><${Ic} n="chevUp" s=${15} w=${2} /></button>`}${trashBtn23(del)}</span></div>
    ${a.k === 'key' && html`<${Drop23} wide value=${a.rid} groups=${ctlGroups23()} placeholder=${a.rid ? remName23(a.rid) : T('Elegir', 'Choose')} onChange=${id => set({ rid: id, key: keysOf23(id)[0][0] })} label=${T('Qué control', 'Which remote')} /><${Drop23} wide value=${a.key} groups=${keyGroups23(a.rid)} placeholder=${keyName23(a.key)} onChange=${key => set({ key })} label=${T('Qué botón', 'Which button')} />`}
    ${
      a.k === 'svc' &&
      html`<${Drop23} wide search value=${a.e} groups=${entGroups23(x => offers23(x.id).length)} placeholder=${entName23(a.e)} onChange=${id => start(id, offers23(id)[0][0])} label=${T('Qué aparato', 'Which device')} />
      <div className="au-f"><${Drop23} compact value=${a.svc} groups=${[[null, does.map(x => [x[0], x[2], T(...x[1])])]]} placeholder=${T('Elegir', 'Choose')} onChange=${svc => start(a.e, svc)} label=${T('Qué hace', 'What it does')} />
      ${v && (v[1] === 'mode' ? html`<${Drop23} compact value=${a.val} groups=${stGroups23(a.e)} placeholder=${stName23(a.e, a.val)} onChange=${val => set({ val })} label=${T('Modo', 'Mode')} />` : html`<${Step19} value=${a.val ?? ''} onChange=${val => set({ val: Math.max(v[2], Math.min(v[3], val)) })} unit=${v[1]} steps=${null} start=${v[4]} />`)}</div>`
    }
    ${
      a.k === 'notify' &&
      html`<${Drop23} wide value=${a.to} groups=${[
        [
          T('Teléfonos', 'Phones'),
          notifiers23()
            .filter(x => x[0] !== 'hm')
            .map(([id, ic2, nm]) => [id, ic2, T(...nm), id]),
        ],
        [
          T('En HomeManager', 'In HomeManager'),
          notifiers23()
            .filter(x => x[0] === 'hm')
            .map(([id, ic2, nm]) => [id, ic2, T(...nm), T('Bloque Alertas', 'Alerts block')]),
        ],
      ]} placeholder=${a.to ? notifyName23(a.to) : T('Elegir', 'Choose')} onChange=${to => set({ to, sends: ent23(to) ? true : undefined, more: to === 'hm' || a.to === 'hm' ? undefined : a.more })} label=${T('A quién', 'To whom')} /><input className="tx" value=${a.msg || ''} maxLength=${a.to === 'hm' ? 80 : undefined} placeholder=${T('Mensaje', 'Message')} onInput=${ev => set({ msg: ev.target.value })} aria-label=${T('Mensaje', 'Message')} />`
    }
    ${a.k === 'wait' && html`<div className="au-f"><${Step19} value=${a.min} onChange=${v => set({ min: v })} unit="min" steps=${DUR_STEPS} /></div>`}
    ${
      a.k === 'if' &&
      html`<${CondGroup23} g=${a.cond} set=${fn => set(x => ({ ...x, cond: fn(x.cond) }))} depth=${0} />
      <div className="br23"><span className="mini">${T('Entonces', 'Then')}</span><${ActList23} list=${a.then} set=${fn => set(x => ({ ...x, then: fn(x.then) }))} depth=${depth + 1} /></div>
      <div className="br23 else"><span className="mini">${T('Si no', 'Else')}</span><${ActList23} list=${a.else} set=${fn => set(x => ({ ...x, else: fn(x.else) }))} depth=${depth + 1} /></div>`
    }
  </div>`;
}

function ActList23({ list, set, depth = 0 }) {
  const setAt = (i, p) => set(l => at23(l, i, typeof p === 'function' ? p : x => ({ ...x, ...p })));
  return html`<div className="col l23">
    ${list.map(
      (a, i) =>
        html`<${ActRow23} key=${i} a=${a} i=${i} depth=${depth} set=${p => setAt(i, p)} del=${() => set(l => l.filter((_, j) => j !== i))} up=${() =>
          set(l => {
            const n = [...l];
            [n[i - 1], n[i]] = [n[i], n[i - 1]];
            return n;
          })} />`,
    )}
    ${!list.length && depth === 0 && html`<span className="sub">${T('Agregá lo que tiene que hacer, en orden.', 'Add what it has to do, in order.')}</span>`}
    <${Drop23} add value="" icon="plus" placeholder=${T('Agregar acción', 'Add an action')} groups=${[
      [
        null,
        Object.entries(A23)
          .filter(([k]) => k !== 'if' || depth < 1)
          .map(([k, [ic, n]]) => [k, ic, T(...n)]),
      ],
    ]} onChange=${k => set(l => [...l, newAct23(k)])} label=${T('Agregar acción', 'Add an action')} />
  </div>`;
}

const KNOWS23 = {
  remoteOf: entity => env.automations.remoteOf(homeModel(), entity),
  acts: (entity, service) => !!svcOf23(entity, service),
};

const draft23 = id => {
  const x = edits19().of(id);
  return x && x.config ? x.draft || env.automations.draftOf(x.config, KNOWS23) : null;
};

const newAuto23 = () => ({
  name: T('Automatización nueva', 'New automation'),
  when: [],
  only: { op: 'and', items: [] },
  acts: [],
});

const autoWhen23 = u =>
  (u.when.length ? u.when.map(trigText20).join(' · ') : T('Sólo con el botón en Ahora', 'Only with the button in Now')) +
  ' → ' +
  u.acts.length +
  ' ' +
  (u.acts.length === 1 ? T('acción', 'action') : T('acciones', 'actions'));

function useEdits23(open) {
  const [, setBeat] = useState(0);
  const [codes, setCodes] = useState({});
  useEffect(() => {
    AUTO20.shown = true;
    paintSoon19();
    const beat = () => setBeat(n => n + 1);
    let soon = 0;
    const states = () => {
      soon ||= setTimeout(() => {
        soon = 0;
        beat();
      }, 250);
    };
    const offs = [homeModel().subscribe('states', states), ...(edits19() ? [edits19().subscribe(beat)] : [])];
    return () => {
      AUTO20.shown = false;
      paintSoon19();
      clearTimeout(soon);
      offs.forEach(off => off());
    };
  }, []);
  useEffect(() => {
    if (open && edits19())
      edits19()
        .open(open.startsWith('automation.') ? '' : open)
        .then(code => setCodes(c => ({ ...c, [open]: code })));
  }, [open]);
  return codes;
}

function AjAutos20({ toast }) {
  const A = useAuto20();
  const [open, setOpenRaw] = useState(() => AUTO20.open || '');
  const setOpen = v => {
    AUTO20.open = v;
    setOpenRaw(v);
  };
  const [ask, setAsk] = useState('');
  const [hist, setHist] = useState('');
  const [code, setCode] = useState('');
  const [nt, setNt] = useState(null);
  const TM = useTimers19('ajustes', a => {
    if (a.from === 'ajustes' && a.phase === 'done') setNt(null);
    toast(timerSays(a));
  });
  const all = useAutos19('ajustes', a => toast(autoSaid(a)));
  const codes = useEdits23(open);
  const edits = edits19();
  const edit = id => (edits && id ? edits.of(id) : null);
  const HA = all.filter(a => !edit(a.id) || edit(a.id).config);
  const mine = edits ? edits.list().filter(x => x.config && !all.some(a => a.id === x.id)) : [];
  const count = HA.length + mine.length + A.list.length;
  const unsaved = id => unsavedAutos19().includes(id);
  const toggleRow = key => {
    setOpen(open === key ? '' : key);
    setCode('');
    setAsk('');
  };
  const card = (n, title, body) =>
    html`<div className="au-card"><div className="au-h"><i>${n}</i><b>${title}</b></div>${body}</div>`;
  const never = () =>
    html`<div className="tl19"><div className="tl-row"><i className="led off"></i><span className="sub">${T('Todavía no corrió.', 'It has not run yet.')}</span><span></span></div></div>`;
  const runBtn = (off, fn) =>
    html`<button type="button" className="btn" data-nav="1" disabled=${off} onClick=${fn}><${Ic} n="play" s=${15} />${T('Probar ahora', 'Run now')}</button>`;
  const foot = ({ key, name, run, codeSays, remove, gone }) =>
    html`<div className="foot19"><span className="row" style=${{ gap: 6, flexWrap: 'wrap' }}>${run}<button type="button" className=${cx('btn', hist === key && 'on')} data-nav="1" onClick=${() => setHist(hist === key ? '' : key)}><${Ic} n="clock" s=${15} />${T('Historial', 'History')}</button><button type="button" className=${cx('ib', code === key && 'on')} data-nav="1" onClick=${() => setCode(code === key ? '' : key)} title=${codeSays} aria-label=${codeSays}><${Ic} n="code23" s=${17} /></button></span><button type="button" className="ib danger" onClick=${() => (gone ? setAsk(key) : remove())} title=${T('Borrar automatización', 'Delete automation')} aria-label=${T('Borrar automatización', 'Delete automation')}><${Ic} n="trash" s=${16} /></button></div>
    ${
      gone &&
      ask === key &&
      html`<${ConfirmBar} text=${(LANG === 'es' ? '¿Borrar «' : 'Delete «') + name + '»?'} yes=${T('Borrar', 'Delete')} onYes=${() => {
        gone();
        setAsk('');
        setOpen('');
      }} onNo=${() => setAsk('')} />`
    }`;
  const star = (on, set) =>
    html`<${Row} icon="star" label=${T('Botón en Ahora', 'Button in Now')}><span></span><${Tog} on=${on} onChange=${set} label=${T('Botón en Ahora', 'Button in Now')} /><//>`;
  const live = (a, key) => {
    const x = edit(a.id);
    const why = !edits || x ? '' : codes[key];
    const says = why === 'elsewhere' || x ? autoElsewhere() : why === undefined ? '…' : why && autoUnread(why);
    return html`<div className="au-ed au23">
    ${star(starred19().includes(a.entity), v => star19(a.entity, v))}
    ${says && html`<span className="sub">${says}</span>`}
    ${hist === key && html`<${AutoRuns19} entity=${a.entity} />`}
    ${code === key && html`<${AutoCode19} entity=${a.entity} />`}
    ${foot({
      key,
      name: a.name,
      run: html`<${AutoRun19} a=${a} from="ajustes" toast=${toast} look="btn" />`,
      codeSays: T('Cómo está en Home Assistant', 'How it is in Home Assistant'),
      remove: () => toast(edits ? says || autoElsewhere() : noAutos19()),
      gone: x && (() => edits.change(a.id, null)),
    })}
  </div>`;
  };
  const editor = ({ key, u, upd, starRow, run, runs, config, gone }) => html`<div className="au-ed au23">
    <${Row} icon="text" label=${T('Nombre', 'Name')} wide><input className="tx" value=${nmOf(u)} onInput=${e => upd({ name: e.target.value })} /><//>
    ${starRow}
    ${card(1, T('Cuando', 'When'), html`<${WhenList23} list=${u.when} set=${fn => upd(x => ({ when: fn(x.when) }))} />`)}
    ${card(2, T('Sólo si', 'Only if'), html`<${CondGroup23} g=${u.only} set=${fn => upd(x => ({ only: typeof fn === 'function' ? fn(x.only) : { ...x.only, ...fn } }))} depth=${0} />`)}
    ${card(3, T('Hacer', 'Do'), html`<${ActList23} list=${u.acts} set=${fn => upd(x => ({ acts: fn(x.acts) }))} depth=${0} />`)}
    ${hist === key && runs}
    ${code === key && html`<pre className="yaml23" aria-label=${T('Cómo queda en Home Assistant', 'How it is saved in Home Assistant')}>${yaml23(config)}</pre>`}
    ${foot({ key, name: nmOf(u), run, codeSays: T('Cómo queda en Home Assistant', 'How it is saved in Home Assistant'), gone })}
  </div>`;
  const stored = (id, u, a) => {
    const notYet = () => toast(unsaved(id) ? autoSaveFirst() : autoNotShown());
    return editor({
      key: id,
      u,
      upd: p => {
        const now = draft23(id);
        if (!now) return;
        const next = { ...now, ...(typeof p === 'function' ? p(now) : p) };
        const { config, saved } = edits.of(id);
        edits.change(id, env.automations.configOf(next, config, saved), next);
      },
      starRow: a ? star(starred19().includes(a.entity), v => star19(a.entity, v)) : star(false, notYet),
      run:
        a && !unsaved(id)
          ? html`<${AutoRun19} a=${a} from="ajustes" toast=${toast} look="btn" />`
          : runBtn(!u.acts.length, notYet),
      runs: a ? html`<${AutoRuns19} entity=${a.entity} />` : never(),
      config: edits.of(id).config,
      gone: () => edits.change(id, null),
    });
  };
  const page = u =>
    editor({
      key: u.id,
      u,
      upd: p =>
        autoSet(S => {
          S.list = S.list.map(x => (x.id === u.id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x));
        }),
      starRow: star(u.star, v =>
        autoSet(S => {
          S.list = S.list.map(x => (x.id === u.id ? { ...x, star: v } : x));
        }),
      ),
      run: runBtn(!u.acts.length, () => toast(noAutos19())),
      runs: never(),
      config: env.automations.configOf({ ...u, name: nmOf(u) }, { id: u.id, mode: 'single' }, null),
      gone: () =>
        autoSet(S => {
          S.list = S.list.filter(x => x.id !== u.id);
        }),
    });
  const row = ({ key, icon, name, sub, side, body }) =>
    html`<div key=${key} className=${cx('alrow', open === key && 'open')}>
      <div className="li alr aur"><span className="tile"><${Ic} n=${icon} s=${15} /></span><button type="button" className="t tbtn" onClick=${() => toggleRow(key)} aria-expanded=${open === key}><b className="ell">${name}</b><small className="ell">${sub}</small></button>${side}</div>
      ${open === key && body()}
    </div>`;
  const rows = [
    ...HA.map(a => {
      const key = a.id || a.entity;
      const u = edit(a.id) && draft23(a.id);
      return row({
        key,
        icon: 'routine',
        name: u ? u.name : a.name,
        sub: autoSub19(a),
        side: html`<span className="row" style=${{ gap: 6 }}><${AutoMark} entity=${a.entity} /><${AutoTog19} a=${a} from="ajustes" toast=${toast} /></span>`,
        body: () => (u ? stored(a.id, u, a) : live(a, key)),
      });
    }),
    ...mine
      .map(x => [x.id, draft23(x.id)])
      .filter(([, u]) => u)
      .map(([id, u]) =>
        row({
          key: id,
          icon: whenIc23(u),
          name: u.name,
          sub: unsaved(id) ? autoWhen23(u) : autoNotShown(),
          side: html`<${Tog} on=${false} onChange=${() => toast(unsaved(id) ? autoSaveFirst() : autoNotShown())} label=${T('Activa', 'Active') + ' · ' + u.name} />`,
          body: () => stored(id, u, null),
        }),
      ),
    ...A.list.map(u =>
      row({
        key: u.id,
        icon: whenIc23(u),
        name: nmOf(u),
        sub: autoWhen23(u),
        side: html`<${Tog} on=${u.on} onChange=${() => toast(noAutos19())} label=${T('Activa', 'Active') + ' · ' + nmOf(u)} />`,
        body: () => page(u),
      }),
    ),
  ];
  const create = () => {
    const id = 'homemanager_' + Date.now();
    const u = newAuto23();
    if (edits) edits.create(env.automations.configOf(u, { id, mode: 'single' }, null), u);
    else {
      autoSet(S => {
        S.list = [...S.list, { ...u, id, on: false, star: false }];
      });
      toast(noAutos19());
    }
    setOpen(id);
  };
  const tmRows = timerRows19(TM, toast);
  return html`<div className="aj19 v15">
    <div className="sec"><span>${T('Automatizaciones', 'Automations')} · ${count}</span></div>
    <div className="card">${rows.length ? rows : html`<div className="li"><i className="led off"></i><span className="sub">${T('Ninguna en Home Assistant', 'None in Home Assistant')}</span><span></span></div>`}</div>
    <button type="button" className="btn w" onClick=${create}><${Ic} n="plus" s=${16} w=${2.2} />${T('Nueva automatización', 'New automation')}</button>
    <div className="sec"><span>${T('Temporizadores', 'Timers')} · ${TM.running ? TM.running.length : '—'}</span></div>
    <div className="card">${
      tmRows.length
        ? tmRows
        : html`<div className="li"><i className="led off"></i><span className="sub">${TM.running ? T('Ninguno en marcha', 'None running') : T('Sin dato', 'No data')}</span><span></span></div>`
    }</div>
    ${
      nt
        ? html`<div className="card pad col" style=${{ gap: 8, overflow: 'visible' }}><${Drop22} wide value=${nt.dev} groups=${devOpts22()} onChange=${v => setNt({ ...nt, dev: v, key: timerKey22(v) })} label=${T('Aparato', 'Device')} /><${Drop22} wide value=${nt.key} groups=${keyOpts22(nt.dev)} onChange=${v => setNt({ ...nt, key: v })} label=${T('Qué hace', 'What it does')} /><div className="row" style=${{ gap: 8 }}><span className="sub">${T('En', 'In')}</span><${Step19} value=${nt.min} onChange=${v => setNt({ ...nt, min: Math.max(1, v) })} unit="min" steps=${DUR_STEPS} /></div><div className="foot19"><button type="button" className="btn" data-nav="1" onClick=${() => setNt(null)}>${T('Cancelar', 'Cancel')}</button><button type="button" className="btn pri" data-nav="1" disabled=${TM.starts('ajustes')} onClick=${() => timerStart19(nt.dev, nt.key, nt.min, 'ajustes', toast)}><${Ic} n="play" s=${15} />${TM.starts('ajustes') ? T('Enviando…', 'Sending…') : T('Iniciar', 'Start')}</button></div></div>`
        : html`<button type="button" className="btn w" data-nav="1" onClick=${() => setNt({ dev: offDev22(), key: timerKey22(offDev22()), min: 30 })}><${Ic} n="clock" s=${16} />${T('Nuevo temporizador', 'New timer')}</button>`
    }
  </div>`;
}
