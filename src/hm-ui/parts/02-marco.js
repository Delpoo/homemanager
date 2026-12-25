const ATTR = {
  class: 'className',
  for: 'htmlFor',
  maxlength: 'maxLength',
  readonly: 'readOnly',
  tabindex: 'tabIndex',
  onclick: 'onClick',
  onchange: 'onChange',
  oninput: 'onInput',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'fill-rule': 'fillRule',
  viewbox: 'viewBox',
  colspan: 'colSpan',
};

const get = (scope, path) => path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), scope);

const WHOLE = /^\{\{\s*([\w$.]+)\s*\}\}$/;

const interp = (str, scope) =>
  str.replace(/\{\{\s*([\w$.]+)\s*\}\}/g, (m, p) => {
    const v = p === 'true' ? true : p === 'false' ? false : get(scope, p);
    return v == null ? '' : String(v);
  });

const hole = (str, scope) => {
  const m = str.match(WHOLE);
  if (!m) return interp(str, scope);
  return m[1] === 'true' ? true : m[1] === 'false' ? false : get(scope, m[1]);
};

const styleObj = s => {
  const o = {};
  for (const part of s.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (!k) continue;
    o[k.startsWith('--') ? k : k.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = part.slice(i + 1).trim();
  }
  return o;
};

function walk(node, scope, key) {
  if (node.nodeType === 3) {
    const t = node.nodeValue;
    return t.trim() ? interp(t, scope) : null;
  }
  if (node.nodeType !== 1) return null;
  const tag = node.localName;
  if (tag === 'sc-react') {
    const v = hole(node.getAttribute('value'), scope);
    return v || null;
  }
  if (tag === 'sc-if') return hole(node.getAttribute('value'), scope) ? kids(node, scope, key + 'i') : null;
  if (tag === 'sc-for') {
    const list = hole(node.getAttribute('list'), scope),
      as = node.getAttribute('as');
    if (!Array.isArray(list)) return null;
    return list.map((item, i) => {
      const sc = Object.create(scope);
      sc[as] = item;
      sc.$index = i;
      return h(React.Fragment, { key: key + 'f' + i }, ...kids(node, sc, key + 'f' + i + '.'));
    });
  }
  const props = { key };
  for (const a of node.attributes) {
    const n = a.name;
    if (n.startsWith('hint-')) continue;
    let v = a.value.includes('{{') ? hole(a.value, scope) : a.value;
    if (n === 'style') {
      props.style = styleObj(String(v ?? ''));
      continue;
    }
    const m = ATTR[n] || n;
    if (m === 'disabled' || m === 'readOnly' || m === 'checked') v = v === true || v === 'true' || v === '';
    if (m === 'value' && v == null) v = '';
    props[m] = v;
  }
  if ((tag === 'input' || tag === 'select') && 'value' in props && !props.onChange) props.readOnly = true;
  const children = kids(node, scope, key + '.');
  return children.length ? h(tag, props, ...children) : h(tag, props);
}

function kids(node, scope, prefix = '') {
  const out = [];
  let i = 0;
  for (const c of node.childNodes) {
    const r = walk(c, scope, prefix + i++);
    if (r == null) continue;
    if (Array.isArray(r)) out.push(...r.flat(3));
    else out.push(r);
  }
  return out;
}

class DCLogic extends React.Component {
  constructor(p) {
    super(p);
    this.state = {};
  }
}

function screenComponent(name) {
  const holder = document.createElement('template');
  holder.innerHTML = AJUSTES_HTML;
  const tpl = holder.content;
  const Base = AJUSTES_CLASS(DCLogic);
  return class extends Base {
    render() {
      let v;
      try {
        v = this.renderVals();
      } catch (e) {
        return h('pre', { style: { padding: 16, color: '#b23b32' } }, 'Error: ' + e.message);
      }
      return h(React.Fragment, null, ...kids(tpl, v));
    }
  };
}

const FN_CAT = {
  ac: ['power', 'temp', 'acMode', 'acFan', 'swing', 'eco', 'turbo', 'sleep', 'timer', 'oneMode'],
  tv: ['power', 'volume', 'channel', 'mute', 'source', 'dpad', 'media', 'numpad', 'back', 'home', 'menu'],
  light: ['power', 'bright', 'ct', 'color', 'scene'],
  fan: ['power', 'speed', 'fanMode', 'oscillate', 'direction', 'timer'],
  robot: ['clean', 'dock', 'spot', 'rooms', 'suction', 'locate'],
  cover: ['coverPad', 'position', 'tilt', 'favorite'],
  custom: ['cButton', 'cToggle', 'cUpDown', 'cValue', 'cOptions', 'dpad', 'media', 'numpad', 'cScene'],
};

FN_CAT.custom = [
  'cButton',
  'cToggle',
  'cUpDown',
  'cValue',
  'cOptions',
  'cSequence',
  'cBrand',
  'dpad',
  'media',
  'numpad',
  'colors',
  'cScene',
];

FN_CAT.info = ['cReading', 'cGraph', 'cTitle', 'cSep'];

FN_CAT.ac = [...FN_CAT.ac, 'sendState'];

FN_CAT.tv = [
  'power',
  'ambilight',
  'sources',
  'guide',
  'tvInfo',
  'volume',
  'channel',
  'mute',
  'exit',
  'dpad',
  'media',
  'numpad',
  'back',
  'home',
  'menu',
  'colors',
  'source',
];

FN_CAT.fan = [...FN_CAT.fan, 'lightOn'];

FN_CAT.robot = ['clean', 'dock', 'programs', 'rooms', 'suction', 'mopLevel', 'spot', 'locate'];

FN_CAT.custom = [...FN_CAT.custom, 'cMore'];

FN_CAT.ac = [
  'power',
  'temp',
  'acMode',
  'acFan',
  'vane',
  'swing',
  'eco',
  'turbo',
  'sleep',
  'timer',
  'acPresets',
  'sendState',
  'acScreen',
  'smartSet',
  'tmStop',
  'tmStart',
  'tmTime',
  'oneMode',
];

FN_CAT.robot = ['clean', 'dock', 'programs', 'rooms', 'cleanRooms', 'suction', 'mopLevel', 'spot', 'locate'];

const GROUP_BASE = {
  dpad: 'cross',
  numpad: 'nums',
  media: 'media',
  colors: 'colors',
  coverPad: 'row',
  cGroup: 'row',
  cMore: 'more',
};

const placeName19 = () =>
  screen === 'ficha'
    ? L19('Ficha · ', 'Sheet · ') + (STORE.s ? STORE.s.name : '')
    : screen === 'disenador'
      ? L19('Control · ', 'Remote · ') + (STORE.s ? STORE.s.name : '')
      : screen === 'paneles'
        ? L19('Paneles', 'Panels')
        : L19('Ajustes', 'Settings');

function markDirty19() {
  const c = ctxNow();
  if (!c || homeCtx19(c)) return;
  DIRTY[c].add(placeName19());
  paintEdit19();
}

function changesPop19() {
  const old = document.querySelector('.cpop19');
  if (old) {
    old.remove();
    return;
  }
  const pop = document.createElement('div');
  pop.className = 'cpop19';
  pop.innerHTML = `<b>${L19('Cambios sin guardar', 'Unsaved changes')}</b>${dirtyList19()
    .map(x => `<span>${esc(x)}</span>`)
    .join('')}<small>${L19('Se guardan con «', 'They are saved with «') + ctxSave(ctxNow())}».</small>`;
  document.getElementById('app').appendChild(pop);
  const off = e => {
    if (!pop.contains(e.target) && !e.target.closest('#tedit-chg')) {
      pop.remove();
      document.removeEventListener('pointerdown', off, true);
    }
  };
  document.addEventListener('pointerdown', off, true);
}

const NAV19 =
  '.mhb, .item-hb, .ptab19, .usehead .ib, .usebody, .cbhelp, .el-head .ib, .ps-board .ps-sym, .ps-board .pctl, .dpick .dpk, .gfield, .ep-cur, .bl-main, .hq, .cp-head .ib, .ajhead .ib, .sheet-head .ib, .blk-b, .set-e, .pptile, .ppick .ep-cur, .ps-tr, .ps-bl, .ps-tl, .act19, .li.rli, .gtile, .tour-btn, [aria-expanded], [title="Volver"], [aria-label="Volver"], [aria-label="Cerrar"], [title="Editar el botón"], [title^="Probar"], [aria-label^="Probar"], [title="Back"], [aria-label="Back"], [aria-label="Close"], [title="Edit the button"], [title^="Try"], [aria-label^="Try"], [aria-label="Abrir en Controles"], [aria-label="Open in Controls"], .step-h, .lnk.cf-chg, [data-nav]';

function homesPop19() {
  const old = document.querySelector('.hpop19');
  if (old) {
    old.remove();
    return;
  }
  const pop = document.createElement('div');
  pop.className = 'hpop19';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', L19('Hogares', 'Homes'));
  const th = (dark, furn) =>
    `<svg width="64" height="42" viewBox="0 0 96 64" aria-hidden="true"><rect width="96" height="64" fill="${dark ? '#1B221E' : '#FBFAF6'}"/><rect x="6" y="6" width="84" height="52" fill="none" stroke="${dark ? '#8FA596' : '#55665B'}" stroke-width="3"/><path d="M52 6v52M52 34h38" stroke="${dark ? '#8FA596' : '#55665B'}" stroke-width="2.4"/>${furn ? '<rect x="12" y="40" width="22" height="12" rx="2" fill="#E9E3D6"/><circle cx="70" cy="18" r="6" fill="#E9E3D6"/>' : ''}</svg>`;
  const homes = W('homesPop19.homes', []);
  pop.innerHTML = `<div class="hp-h"><b>${L19('Hogares', 'Homes')}</b><button type="button" class="hp-x" data-hp="settings">${L19('Administrar', 'Manage')}</button></div>${homes.map(([n, m, on, furn], i) => `<button type="button" class="hp-row${on ? ' on' : ''}" data-hp="h${i}">${th(false, furn)}<span class="hp-tx"><b>${esc(n)}</b><small>${esc(m)}</small></span>${on ? '<span class="hp-ok" aria-label="En uso"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"></path></svg></span>' : '<span></span>'}</button>`).join('')}<button type="button" class="hp-new" data-hp="new"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>${L19('Hogar nuevo', 'New home')}</button>`;
  document.getElementById('app').appendChild(pop);
  const off = e => {
    if (!pop.contains(e.target) && !e.target.closest('#top-home')) {
      pop.remove();
      document.removeEventListener('pointerdown', off, true);
    }
  };
  document.addEventListener('pointerdown', off, true);
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-hp]');
    if (!b) return;
    const k = b.dataset.hp;
    pop.remove();
    document.removeEventListener('pointerdown', off, true);
    if (k === 'h1') ptoast(W('homesPop19.switchNote', ''));
    else if (k === 'settings' || k === 'new') {
      go('ajustes');
      window.dispatchEvent(new CustomEvent('hm-ajustes', { detail: 'homes' }));
    }
  });
}

function goPlain20(id, force) {
  if (id !== screen && !force) NAV.push(screen);
  if (id === 'controles' && screen !== 'controles' && STORE.s) STORE.s.cpStack = [];
  return goBase(id, force);
}

function alertsPop20() {
  const old = document.querySelector('.apop20');
  if (old) {
    old.remove();
    return;
  }
  const said = alertList();
  const list = said || [];
  const about = a =>
    [a.what, uWhen(a.since), a.silenced && L19('silenciada hasta', 'muted until') + ' ' + uWhen(a.silenced)]
      .filter(Boolean)
      .join(' · ');
  const pop = document.createElement('div');
  pop.className = 'apop20';
  pop.setAttribute('role', 'dialog');
  const svg = (n, s = 16) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[n]}"></path></svg>`;
  pop.innerHTML = `<div class="ap-h"><b>${L19('Alertas activas', 'Active alerts')}</b><span>${said ? list.length : '—'}</span></div>${list.map((a, i) => `<${a.id ? `button type="button" data-i="${i}"` : 'div'} class="ap-row"><span class="ap-ic ${a.sev}" title="${L19(...SEVN[a.sev])}">${svg(a.icon)}</span><span class="ap-tx"><b>${esc(a.name)}</b><small>${esc(about(a))}</small></span>${a.id ? svg('chevRight', 15) + '</button>' : '</div>'}`).join('')}`;
  document.getElementById('app').appendChild(pop);
  const off = e => {
    if (!pop.contains(e.target) && !e.target.closest('#top-alerts')) {
      pop.remove();
      document.removeEventListener('pointerdown', off, true);
    }
  };
  document.addEventListener('pointerdown', off, true);
  pop.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const { id } = list[+b.dataset.i];
    pop.remove();
    document.removeEventListener('pointerdown', off, true);
    if (screen !== 'uso') go('uso');
    setTimeout(() => window.dispatchEvent(new CustomEvent('hm-open-dev', { detail: id })), 30);
  });
}

async function homeRecover20() {
  const session = homeSession();
  const [draft, remotes] = await Promise.all([session.recoverable(), designs19() ? designs19().recoverable() : []]);
  if ((!draft && !remotes.length) || !document.querySelector('.top')) return;
  const changes = draft ? draft.changes : [];
  const each = f => remotes.forEach(r => f(designs19().of(r.controlId)));
  const when = new Date(Math.max(...[...remotes, ...(draft ? [draft] : [])].map(d => d.at))).toLocaleString(lang === 'en' ? 'en' : 'es', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  hmDialog19({
    icon: 'clock',
    title: L19('Quedaron cambios sin guardar', 'There are unsaved changes'),
    text: when,
    list: [...new Set([...changes.map(changeName19), ...remotes.map(r => designName19(r.controlId))])],
    buttons: [
      [
        L19('Descartar', 'Discard'),
        'danger',
        () => {
          session.forget();
          each(d => d.forget());
          ptoast(L19('Cambios descartados', 'Changes discarded'));
        },
      ],
      [
        L19('Recuperar', 'Recover'),
        'pri',
        () => {
          session.recover();
          each(d => d.recover());
          if (!draft) {
            showDesign19(remotes[0].controlId);
            go(designSession19() ? 'disenador' : 'controles');
            return;
          }
          const parts = changes.map(x => x.part);
          const sym = changes.find(x => x.part === 'symbol' && homeModel().symbol(x.id));
          if (sym) storeSymbol(sym.id);
          go(sym ? 'ficha' : parts.every(x => x === 'panel') ? 'paneles' : 'ajustes');
        },
      ],
    ],
  });
}

function hmRecover20() {
  if (env.join) {
    homeRecover20();
    return;
  }
  hmDialog19({
    icon: 'clock',
    title: L19('Quedaron cambios sin guardar', 'There are unsaved changes'),
    text: W('hmRecover20.text', ''),
    buttons: [
      [L19('Descartar', 'Discard'), 'danger', () => ptoast(L19('Cambios descartados', 'Changes discarded'))],
      [
        L19('Recuperar', 'Recover'),
        'pri',
        () => {
          DIRTY.plan.add(W('hmRecover20.dirty', ''));
          DIRTY.panel.add(L19('Panel Ahora', 'Now panel'));
          go('ficha');
          paintEdit19();
        },
      ],
    ],
  });
}

const SCROLL23 = new Map();

const SIG23 = new WeakMap();

const SCR23 = '.panel-body, .stage, .pf-body, .aj-main';

const scrollSig23 = el => {
  const v = el.closest('[data-view]');
  const h = (el.closest('aside, .panel') || el.parentElement || document).querySelector('.sheet-head b, .cp-head b');
  return (
    screen + '|' + el.className.split(' ')[0] + '|' + (v ? v.getAttribute('data-view') : h ? h.textContent.trim() : '')
  );
};

function watchScroll23() {
  const app = document.getElementById('app');
  if (!app) {
    setTimeout(watchScroll23, 200);
    return;
  }
  let busy = false;
  new MutationObserver(() => {
    if (busy) return;
    busy = true;
    requestAnimationFrame(() => {
      busy = false;
      document.querySelectorAll(SCR23).forEach(el => {
        const sig = scrollSig23(el);
        if (SIG23.get(el) === sig) return;
        SIG23.set(el, sig);
        const y = SCROLL23.get(sig) || 0;
        el.scrollTop = y;
      });
    });
  }).observe(app, { childList: true, subtree: true });
}

watchScroll23();
