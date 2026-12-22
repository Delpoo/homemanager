// Stage 1 of the port: turns the v24 HomeManager mockup into the app's own interface source, src/hm-ui.
// It runs once; after it, src/hm-ui is edited by hand like any other source.
//   node scripts/ui-fork.mjs [--no-boot]
// Reads the mockup and the port's inventories, which are private (.work is never uploaded):
//   .work/qc/v19/src/maqueta.html, .work/port/inv/codigo.json, inv/datos.json, fork/orden.json, fork/campos.json,
//   fork/valores.json.
// Writes src/hm-ui/parts/*.js (+ index.json), src/hm-ui/ajustes/settings.js and template.html, src/hm-ui/styles.css,
// src/hm-ui/frame.html, and the private .work/port/world-v24.js (the mockup's data, by key).
// Every value that describes a home is read with W('key', empty): without a world, W gives `empty`; the comparison
// build puts the mockup's own expression back in its place (scripts/hm-ui-assemble.mjs).
// It fails when the cut leaves a broken reference, a button to a view that leaves, a template key that does not exist,
// something hanging it cannot remove, a home value it was not told about, or a screen that does not start in Chromium.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { assemble, substituteWorld, PREAMBLE_NAMES } from './hm-ui-assemble.mjs';
import { ARREGLOS } from './ui-fork-arreglos.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const work = path.join(root, '.work/port');
const readJson = p => JSON.parse(readFileSync(path.join(work, p), 'utf8'));
const html = readFileSync(path.join(root, '.work/qc/v19/src/maqueta.html'), 'utf8');
const MAIN0 = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1])
  .reduce((a, b) => (b.length > a.length ? b : a));
const AJ0 = html.match(/<script type="text\/plain" id="js-ajustes">([\s\S]*?)<\/script>/)[1];
const TPL0 = html.match(/<template id="tpl-ajustes">([\s\S]*?)<\/template>/)[1];
const CSS0 = html.match(/<style>([\s\S]*?)<\/style>/)[1];
const FRAME0 = html.match(/(<main class="app" id="app">[\s\S]*?<div id="ptoast"[^>]*><\/div>)/)[1];
const inv = readJson('inv/codigo.json');
const datos = readJson('inv/datos.json');
const orden = readJson('fork/orden.json');
const campos = readJson('fork/campos.json');
const valores = readJson('fork/valores.json');
const AJ_HEAD = 'function __AJUSTES__(DCLogic) {\n';

// ---------- the TypeScript checker, with unused locals ----------
function analyze(main, aj) {
  const files = { 'main.js': main, 'ajustes.js': AJ_HEAD + aj + '\nreturn Component;\n}\n' };
  const sfs = {};
  const host = {
    getSourceFile: (n, lv) =>
      files[n] == null ? undefined : (sfs[n] ??= ts.createSourceFile(n, files[n], lv, true, ts.ScriptKind.JS)),
    writeFile() {},
    getDefaultLibFileName: () => 'lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: f => f,
    getCurrentDirectory: () => '',
    getNewLine: () => '\n',
    fileExists: f => f in files,
    readFile: f => files[f],
    directoryExists: () => true,
    getDirectories: () => [],
  };
  const opts = {
    allowJs: true,
    checkJs: true,
    noLib: true,
    noResolve: true,
    noUnusedLocals: true,
    target: ts.ScriptTarget.ES2022,
  };
  const program = ts.createProgram(Object.keys(files), opts, host);
  const out = { main: program.getSourceFile('main.js'), aj: program.getSourceFile('ajustes.js'), diags: [] };
  for (const f of ['main.js', 'ajustes.js']) {
    const s = program.getSourceFile(f);
    for (const d of [...program.getSyntacticDiagnostics(s), ...program.getSemanticDiagnostics(s)]) {
      if (d.start == null) continue;
      const lc = s.getLineAndCharacterOfPosition(d.start);
      const off = f === 'main.js' ? 0 : AJ_HEAD.length;
      out.diags.push({
        f,
        code: d.code,
        line: f === 'main.js' ? lc.line + 1 : lc.line,
        name: files[f].slice(d.start, d.start + d.length),
        start: d.start - off,
      });
    }
  }
  return out;
}

// ---------- edits on the original texts: { a, b, rep } (rep null = cut) ----------
const log = [];
const lineIn = (text, pos) => text.slice(0, pos).split('\n').length;
const mainLine = pos => lineIn(MAIN0, pos);
const lineStart = n =>
  MAIN0.split('\n')
    .slice(0, n - 1)
    .join('\n').length + (n > 1 ? 1 : 0);
const cuts = { main: [], aj: [] };
const reps = { main: [], aj: [] };
const cut = (where, a, b, why, name = '') => {
  cuts[where].push([a, b]);
  log.push({ in: where, line: where === 'main' ? mainLine(a) : lineIn(AJ0, a) - 1, why, name });
};
const replace = (where, a, b, rep, why, name = '') => {
  reps[where].push({ a, b, rep, why, name });
  log.push({
    in: where,
    line: where === 'main' ? mainLine(a) : lineIn(AJ0, a) - 1,
    why,
    name: name || MAIN0.slice(a, Math.min(b, a + 60)),
  });
};
const once = (text, from, after = 0) => {
  const at = text.indexOf(from, after);
  if (at < 0 || (text.indexOf(from, at + 1) >= 0 && after === 0))
    throw new Error('must match once: ' + from.slice(0, 90));
  return at;
};
const changeMain = (from, to, why, after = 0) => {
  const at = once(MAIN0, from, after);
  replace('main', at, at + from.length, to, why, from.slice(0, 50) + ' → ' + to.slice(0, 50));
};
const cutText = (from, why, after = 0) => {
  const at = once(MAIN0, from, after);
  cut('main', at, at + from.length, why, from.trim().slice(0, 70));
};
const blankOut = (text, list) => {
  const chars = text.split('');
  for (const [a, b] of list) for (let k = a; k < b; k++) if (chars[k] !== '\n') chars[k] = ' ';
  return chars.join('');
};

const base = analyze(MAIN0, AJ0);
const sf = base.main;
const ajS = base.aj;
const stmtOfPos = pos => sf.statements.findIndex(st => st.pos <= pos && pos < st.end);
const findDecl = (s, name, line, kinds = ['fn', 'var']) => {
  let found = null;
  (function find(n) {
    if (found) return;
    const ok =
      (kinds.includes('fn') && ts.isFunctionDeclaration(n)) || (kinds.includes('var') && ts.isVariableDeclaration(n));
    if (
      ok &&
      n.name &&
      n.name.getText(s) === name &&
      (line == null || s.getLineAndCharacterOfPosition(n.name.getStart(s)).line + 1 === line)
    )
      found = n;
    else ts.forEachChild(n, find);
  })(s);
  return found;
};
const stmtRange = (s, decl) => {
  const st = ts.isVariableDeclaration(decl) && decl.parent.declarations.length === 1 ? decl.parent.parent : decl;
  return [st.getStart(s), st.end];
};
const topDecl = name =>
  sf.statements.find(
    st =>
      (ts.isFunctionDeclaration(st) && st.name?.text === name) ||
      (ts.isVariableStatement(st) &&
        st.declarationList.declarations.some(d => ts.isIdentifier(d.name) && d.name.text === name)),
  );

// ===== 1. The cut (what leaves) =====
// A. top-level pieces that leave (codigo.json), and the 'use strict' line (a module is strict)
sf.statements.forEach((st, i) => {
  if (!inv.pieces[i].keep)
    cut('main', st.getStart(sf), st.end, 'pieza: ' + inv.pieces[i].where, inv.pieces[i].names.join(','));
});
// B. the bootstrap's review lines, the Tu casa entry of SCREENS and the review lines of draw()
for (const [, text] of [...inv.boot.reviewLines, ...inv.boot.frameReviewLines.filter(([l]) => l !== 7226)])
  cutText(text, 'marco de la maqueta');
cutText(inv.boot.screensCasa[1], 'entrada de Tu casa en SCREENS');
// C. the doorless views of Controles and their panes entries
const VIEWS = ['absolute', 'timers', 'emitters', 'rha'];
{
  const ctl = topDecl('Controles');
  const seen = new Set();
  ts.forEachChild(ctl.body, function visit(n) {
    if (ts.isVariableStatement(n) && n.declarationList.declarations.length === 1) {
      const nm = n.declarationList.declarations[0].name.getText(sf);
      if (VIEWS.includes(nm)) (cut('main', n.getStart(sf), n.end, 'vista sin puerta', nm), seen.add(nm));
    }
    if (ts.isVariableDeclaration(n) && n.name.getText(sf) === 'panes' && ts.isObjectLiteralExpression(n.initializer)) {
      for (const p of n.initializer.properties) {
        const nm = p.name.getText(sf);
        if (![...VIEWS, 'rset'].includes(nm)) continue;
        let a = p.getStart(sf),
          e = p.end;
        if (MAIN0[e] === ',') e++;
        else while (a > 0 && /[\s,]/.test(MAIN0[a - 1])) a--;
        cut('main', a, e, 'entrada de panes', nm);
      }
    }
    ts.forEachChild(n, visit);
  });
  if (seen.size !== VIEWS.length) throw new Error('views not found: ' + VIEWS.filter(v => !seen.has(v)));
}
// D. dead code inside kept functions
for (const d of inv.innerDead) {
  const decl = findDecl(sf, d.name, d.line);
  if (!decl) throw new Error('inner dead not found: ' + d.name + ' main:' + d.line);
  if (!inv.pieces[stmtOfPos(decl.pos)].keep) continue;
  const [a, b] = stmtRange(sf, decl);
  cut('main', a, b, 'código muerto adentro', d.name);
}
// E. values only written once their readers leave: their writes leave too
for (const w of inv.writeOnly || []) {
  for (const line of w.writes) {
    let node = null;
    (function find(n) {
      if (node) return;
      if (
        ts.isExpressionStatement(n) &&
        sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 === line &&
        new RegExp('\\b' + w.name + '\\b').test(n.getText(sf))
      )
        node = n;
      else ts.forEachChild(n, find);
    })(sf);
    if (!node) throw new Error('write not found: ' + w.name + ' main:' + line);
    cut('main', node.getStart(sf), node.end, 'escritura de un valor que nadie lee', w.name);
  }
}
// F. the mockup's own helpers: the «Maqueta · probar con» bar
{
  const a = once(MAIN0, '<div className="kindbar"');
  const b = MAIN0.indexOf('</div>', a) + '</div>'.length;
  cut('main', a, b, 'barra «Maqueta · probar con»', 'kindbar');
}
// F2. branches for screens and views that left with the cut: they can no longer happen
cutText(
  "if (screen === 'casa') { window.dispatchEvent(new CustomEvent('hm-alerts')); return; }",
  'rama de Tu casa en alertsPop20',
);
changeMain(
  "view === 'history' || view === 'timers' || view === 'confirm' || view === 'rset' || view === 'rha'",
  "view === 'history' || view === 'confirm'",
  'vistas del control que salieron (timers, rset, rha)',
);
// Ajustes closes through the panel (window.hmCloseSettings19 is always there): the mockup's notice that it stays open
// leaves with its text.
{
  const changeAj = (from, to, why) => {
    const at = once(AJ0, from);
    replace('aj', at, at + from.length, to, why, from.slice(0, 50) + ' → ' + to.slice(0, 50));
  };
  changeAj(
    'closePanel: () => (window.hmCloseSettings19 ? window.hmCloseSettings19() : toast(L.tClose))',
    'closePanel: () => window.hmCloseSettings19()',
    'Ajustes se cierra siempre por el panel',
  );
  changeAj(
    " tClose: ['Settings close (in this mockup they stay open).', 'Ajustes se cierra (en esta maqueta queda abierto).'],",
    '',
    'texto que sólo usaba esa rama',
  );
}
// G. js-ajustes: keys and locals the template never uses, and the old Ahora view
const AJ_OLD_NOW = ['nowEl', 'isNow'];
const renderValsOf = s => {
  let rv = null,
    ret = null;
  ts.forEachChild(s, function f(n) {
    if (ts.isMethodDeclaration(n) && n.name.getText(s) === 'renderVals') rv = n;
    else ts.forEachChild(n, f);
  });
  ts.forEachChild(rv.body, function f(n) {
    if (ts.isReturnStatement(n) && n.expression && ts.isObjectLiteralExpression(n.expression)) ret = n.expression;
    else if (!ts.isFunctionLike(n)) ts.forEachChild(n, f);
  });
  return { rv, ret };
};
{
  const ajPos = p => p - AJ_HEAD.length;
  const { rv, ret } = renderValsOf(ajS);
  const dead = new Set([...inv.ajustesDead.keys.map(k => k.name), ...AJ_OLD_NOW]);
  const ajTxt = ajS.text;
  for (const p of ret.properties) {
    const nm = p.name && p.name.getText(ajS);
    if (!dead.has(nm)) continue;
    let a = p.getStart(ajS),
      e = p.end;
    if (ajTxt[e] === ',') e++;
    cut(
      'aj',
      ajPos(a),
      ajPos(e),
      AJ_OLD_NOW.includes(nm) ? 'Ahora viejo de Ajustes' : 'clave que la plantilla no usa',
      nm,
    );
  }
  for (const l of inv.ajustesDead.locals) {
    let decl = null;
    (function find(n) {
      if (decl) return;
      if (
        ts.isVariableDeclaration(n) &&
        n.name.getText(ajS) === l.name &&
        ajS.getLineAndCharacterOfPosition(n.name.getStart(ajS)).line === l.line
      )
        decl = n;
      else ts.forEachChild(n, find);
    })(rv);
    if (!decl) throw new Error('ajustes local not found: ' + l.name);
    const [a, b] = stmtRange(ajS, decl);
    cut('aj', ajPos(a), ajPos(b), 'local que sólo usaban esas claves', l.name);
  }
}
let TPL = TPL0;
{
  const m = TPL.match(/\s*<sc-if value="\{\{ isNow \}\}"[^>]*>[\s\S]*?<\/sc-if>/);
  if (!m) throw new Error('isNow block not found in tpl-ajustes');
  TPL = TPL.replace(m[0], '');
  log.push({ in: 'tpl-ajustes', line: lineIn(TPL0, m.index), why: 'Ahora viejo de Ajustes', name: 'sc-if isNow' });
}

// ===== 2. Repeat: what the cut leaves unused leaves too =====
const PURE_CALLS = new Set([
  'T',
  'cx',
  'useState',
  'useMemo',
  'useRef',
  'useCallback',
  'map',
  'filter',
  'find',
  'findIndex',
  'slice',
  'includes',
  'join',
  'some',
  'every',
  'keys',
  'values',
  'entries',
  'from',
  'flatMap',
  'concat',
  'reduce',
  'sort',
]);
const pureInit = n => {
  let ok = true;
  (function walk(x) {
    if (!ok || ts.isFunctionLike(x)) return;
    if (ts.isCallExpression(x) || ts.isNewExpression(x)) {
      const c = x.expression;
      const nm = ts.isPropertyAccessExpression(c) ? c.name.text : ts.isIdentifier(c) ? c.text : '';
      if (!PURE_CALLS.has(nm)) ok = false;
    }
    if (
      ts.isBinaryExpression(x) &&
      x.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      x.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    )
      ok = false;
    if (
      (ts.isPrefixUnaryExpression(x) || ts.isPostfixUnaryExpression(x)) &&
      [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(x.operator)
    )
      ok = false;
    ts.forEachChild(x, walk);
  })(n);
  return ok;
};
const dkey = d => `${d.f}|${d.code}|${d.name}`;
const baseCount = new Map();
for (const d of base.diags) baseCount.set(dkey(d), (baseCount.get(dkey(d)) || 0) + 1);
const fresh = a => {
  const seen = new Map();
  return a.diags.filter(d => {
    const k = dkey(d);
    seen.set(k, (seen.get(k) || 0) + 1);
    return seen.get(k) > (baseCount.get(k) || 0);
  });
};
const hung = [];
const manual = [];
let iterations = 0;
for (;;) {
  iterations++;
  const now = analyze(blankOut(MAIN0, cuts.main), blankOut(AJ0, cuts.aj));
  const dead = fresh(now).filter(d => [6133, 6196, 6198].includes(d.code));
  let added = 0;
  for (const d of dead) {
    const s = d.f === 'main.js' ? now.main : now.aj;
    const where = d.f === 'main.js' ? 'main' : 'aj';
    const off = d.f === 'main.js' ? 0 : AJ_HEAD.length;
    const pos = d.start + off;
    let id = null;
    (function find(n) {
      if (id) return;
      if (n.getStart && n.getStart(s) <= pos && pos < n.end) {
        if (ts.isIdentifier(n) && n.getStart(s) === pos) id = n;
        else ts.forEachChild(n, find);
      }
    })(s);
    if (!id) continue;
    const p = id.parent;
    const entry = { in: where, line: d.line, name: d.name };
    const t = s.text;
    if (ts.isParameter(p)) continue;
    if (ts.isBindingElement(p) && ts.isArrayBindingPattern(p.parent)) {
      const els = p.parent.elements;
      const k = els.indexOf(p);
      if (k === els.length - 1 && k > 0) cuts[where].push([els[k - 1].end - off, p.end - off]);
      else cuts[where].push([p.getStart(s) - off, p.end - off]);
      hung.push({ ...entry, kind: 'elemento' });
    } else if (ts.isBindingElement(p) && ts.isObjectBindingPattern(p.parent)) {
      let a = p.getStart(s),
        e = p.end;
      if (t[e] === ',') e++;
      else while (a > 0 && /[\s,]/.test(t[a - 1])) a--;
      cuts[where].push([a - off, e - off]);
      hung.push({ ...entry, kind: 'elemento' });
    } else if (ts.isFunctionDeclaration(p)) {
      cuts[where].push([p.getStart(s) - off, p.end - off]);
      hung.push({ ...entry, kind: 'función' });
    } else if (ts.isVariableDeclaration(p) && p.parent.declarations.length === 1) {
      if (!p.initializer || pureInit(p.initializer)) {
        const st = p.parent.parent;
        cuts[where].push([st.getStart(s) - off, st.end - off]);
        hung.push({ ...entry, kind: 'local' });
      } else manual.push({ ...entry, why: 'su valor llama a algo que puede tener efecto' });
    } else manual.push({ ...entry, why: 'forma no prevista: ' + ts.SyntaxKind[p.kind] });
    added++;
  }
  // Ajustes: state fields and labels that nothing reads any more (TypeScript does not see unused properties)
  {
    const s = now.aj,
      t = s.text,
      off = AJ_HEAD.length;
    let stateObj = null,
      dictObj = null;
    (function find(n) {
      if (
        ts.isBinaryExpression(n) &&
        n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        n.left.getText(s) === 'this.state' &&
        ts.isObjectLiteralExpression(n.right)
      )
        stateObj = n.right;
      if (ts.isMethodDeclaration(n) && n.name.getText(s) === 'dict')
        ts.forEachChild(n.body, function r(x) {
          if (ts.isReturnStatement(x) && x.expression && ts.isObjectLiteralExpression(x.expression))
            dictObj = x.expression;
          else if (!ts.isFunctionLike(x)) ts.forEachChild(x, r);
        });
      ts.forEachChild(n, find);
    })(s);
    if (!stateObj || !dictObj) throw new Error('ajustes: state or dict() not found');
    const reads = { state: new Set(), dict: new Set() };
    const holder = e => ({ s: 'state', 'this.state': 'state', L: 'dict', D: 'dict' })[e.getText(s)];
    (function walk(n) {
      if (ts.isPropertyAccessExpression(n) && holder(n.expression)) reads[holder(n.expression)].add(n.name.text);
      if (ts.isElementAccessExpression(n) && holder(n.expression)) {
        const h = holder(n.expression);
        const write =
          ts.isBinaryExpression(n.parent) &&
          n.parent.left === n &&
          n.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken;
        let loop = n;
        while (loop && !ts.isForOfStatement(loop)) loop = loop.parent;
        const builder = loop && loop.expression.getText(s) === 'Object.keys(D)'; // L[k] = D[k][li] makes L from every label
        if (ts.isStringLiteral(n.argumentExpression)) reads[h].add(n.argumentExpression.text);
        else if (!write && !builder) {
          // s[k]: the names it can take are the strings of its statement
          let st = n;
          while (st.parent && !ts.isBlock(st.parent) && !ts.isSourceFile(st.parent)) st = st.parent;
          (function lits(x) {
            if (ts.isStringLiteral(x)) reads[h].add(x.text);
            ts.forEachChild(x, lits);
          })(st);
        }
      }
      ts.forEachChild(n, walk);
    })(s);
    // renderVals hands L to the template, which reads labels as {{ L.name }}
    for (const m of TPL.matchAll(/\{\{\s*L\.([A-Za-z_$][\w$]*)/g)) reads.dict.add(m[1]);
    if (/\{\{\s*L\s*\[/.test(TPL)) throw new Error('tpl-ajustes reads L[…]: unread labels cannot be told apart');
    for (const m of TPL.matchAll(/\{\{\s*([A-Za-z_$][\w$]*)/g))
      if (['s', 'state', 'D'].includes(m[1])) throw new Error('tpl-ajustes reads ' + m[1] + ' directly');
    for (const [obj, kind] of [
      [stateObj, 'state'],
      [dictObj, 'dict'],
    ])
      for (const p of obj.properties) {
        const nm = p.name && p.name.getText(s);
        if (!nm || reads[kind].has(nm)) continue;
        let a = p.getStart(s),
          e = p.end;
        if (t[e] === ',') e++;
        else while (a > 0 && /[\s,]/.test(t[a - 1])) a--;
        cuts.aj.push([a - off, e - off]);
        hung.push({
          in: 'aj',
          line: s.getLineAndCharacterOfPosition(p.getStart(s)).line,
          name: nm,
          kind: kind === 'state' ? 'estado que nadie lee' : 'texto que nadie usa',
        });
        added++;
      }
  }
  if (!added) break;
  if (iterations > 20) throw new Error('no fixed point');
}
for (const h of hung) log.push({ in: h.in, line: h.line, why: 'lo dejó colgado el corte', name: h.name });

// ===== 3. Code changes of the plan (§4.1) =====
// the fixes the program makes to the mockup's code, shared with the comparison (scripts/ui-fork-arreglos.mjs)
for (const a of ARREGLOS)
  if (a.in === 'tpl') {
    const at = once(TPL, a.from);
    TPL = TPL.slice(0, at) + a.to + TPL.slice(at + a.from.length);
    log.push({ in: 'tpl-ajustes', line: lineIn(TPL0, TPL0.indexOf(a.from)), why: a.why, name: a.from.slice(0, 50) });
  } else if (a.in === 'ajustes') {
    const at = once(AJ0, a.from);
    replace('aj', at, at + a.from.length, a.to, a.why, a.from.slice(0, 50) + ' → ' + a.to.slice(0, 50));
  } else changeMain(a.from, a.to, a.why, a.after ? once(MAIN0, a.after) : 0);
for (const at of [
  ...MAIN0.matchAll(/T\('Borrado \(en la maqueta no se borra\)\.', 'Deleted \(not really, in the mockup\)\.'\)/g),
].map(m => m.index))
  replace(
    'main',
    at,
    at + "T('Borrado (en la maqueta no se borra).', 'Deleted (not really, in the mockup).')".length,
    "T('Borrado.', 'Deleted.')",
    'aviso que describía la maqueta',
  );
// the frame and the bootstrap: the panel decides the screen, the language and the home's name
changeMain("location.hash.slice(1) : 'ficha';", "location.hash.slice(1) : 'uso';", 'pantalla inicial: Uso');
// PLAN §4.2: inside the panel the last box that scrolls is the host, past the shadow root
changeMain(
  'function scrollBox23(el) { for (let n = el.parentElement; n; n = n.parentElement) {',
  'function scrollBox23(el) { for (let n = el.parentElement; n; n = n.parentElement || n.parentNode?.host) {',
  'scrollBox23 sigue más allá del shadow root',
);
changeMain("let lang = 'es';", "let lang = env.lang === 'en' ? 'en' : 'es';", 'idioma: el de Home Assistant');
cutText(
  "try { lang = localStorage.getItem('hm-maqueta-lang') || 'es'; } catch (e) { /* only a convenience */ }",
  'idioma guardado por la maqueta',
);
changeMain(
  "$('#home-name').textContent = screen === 'casa' ? (lang === 'es' ? 'Tu casa' : 'Your home') : lang === 'es' ? 'Casa de prueba' : 'Test home';",
  "$('#home-name').textContent = W('homeName', '');",
  'nombre del hogar en uso',
);
const WORLD = {};
WORLD.homeName = "lang === 'es' ? 'Casa de prueba' : 'Test home'";
changeMain(
  "  const tpl = document.getElementById('tpl-' + name).content;\n  const Base = new Function('DCLogic', document.getElementById('js-' + name).textContent + '\\nreturn Component;')(DCLogic);",
  "  const holder = document.createElement('template');\n  holder.innerHTML = AJUSTES_HTML;\n  const tpl = holder.content;\n  const Base = AJUSTES_CLASS(DCLogic);",
  'Ajustes: clase y plantilla del módulo, sin new Function',
);
// one error boundary per screen: a screen that fails shows a line and the others go on
changeMain(
  'h(COMPONENTS[tpl], { lang })',
  'h(ScreenBoundary, { id }, h(COMPONENTS[tpl], { lang }))',
  'límite de error por pantalla',
);
{
  const at = once(MAIN0, 'function draw() {');
  replace(
    'main',
    at,
    at,
    `class ScreenBoundary extends React.Component {
  constructor(p) { super(p); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { env.onError?.(this.props.id, error); }
  render() { return this.state.error ? h('p', { className: 'boot', role: 'alert' }, T('No se pudo abrir esta pantalla.', 'This screen could not open.')) : this.props.children; }
}
`,
    'límite de error por pantalla',
    'ScreenBoundary',
  );
}
changeMain(
  "  $('#root').innerHTML = '<p class=\"boot\">No se pudo abrir la maqueta: ' + esc(e.message) + '</p>';\n}",
  "  $('#root').innerHTML = '<p class=\"boot\">' + esc(e.message) + '</p>';\n  throw e;\n}",
  'arranque: el error sigue hasta el panel',
);
// the empty-list fallbacks: where the mockup falls back to the first item of a home's list
const FALLBACKS = [
  ['NOW_READS.find(x => x[0] === b.src) || NOW_READS[0]', "['', ['', ''], '', '', '']"],
  [
    'EMIT19.find(e => e.id === id) || EMIT19[0]',
    "{ id: '', name: ['—', '—'], model: '', room: ['', ''], tx: [], rx: [], on: false }",
  ],
  [
    'HA19.find(d => d.id === w.entity) || HA19.find(d => d.kind === kind) || HA19[0]',
    "{ id: '', kind: '', name: ['', ''], via: '', area: ['', ''] }",
  ],
  ['DEV20.find(d => d[0] === k) || DEV20[0]', "['', '', ['', '']]"],
  ['ACTS20.find(a => a[0] === value) || ACTS20[0]', "['', '', ['', '']]"],
];
for (const [from, neutral] of FALLBACKS) changeMain(from, from + ' || ' + neutral, 'caída a la lista vacía');

// ===== 4. Home data: every value that describes a home is read with W =====
const emptyOf = n => {
  if (!n) return 'null';
  if (ts.isArrayLiteralExpression(n)) return '[]';
  if (ts.isObjectLiteralExpression(n)) return '{}';
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) return "''";
  if (ts.isNumericLiteral(n) || (ts.isPrefixUnaryExpression(n) && ts.isNumericLiteral(n.operand))) return '0';
  if (ts.isParenthesizedExpression(n)) return emptyOf(n.expression);
  if (
    ts.isCallExpression(n) &&
    ts.isPropertyAccessExpression(n.expression) &&
    /^(map|filter|concat|slice|flatMap)$/.test(n.expression.name.text)
  )
    return '[]';
  return 'null';
};
const worldKeys = new Map(); // key → where
const putWorld = (key, text, where) => {
  if (key in WORLD && WORLD[key] !== text) throw new Error('world key with two values: ' + key);
  WORLD[key] = text;
  worldKeys.set(key, where);
};
const worldNode = (key, node, empty, why) => {
  const a = node.getStart(sf),
    b = node.end;
  putWorld(key, MAIN0.slice(a, b), 'main:' + mainLine(a));
  replace('main', a, b, `W('${key}', ${empty ?? emptyOf(node)})`, why, key);
};
// 4a. world constants: the whole value
const worldRows = datos.rows.filter(r => r.cat === 'mundo');
const decls = new Map();
sf.statements.forEach((st, i) => {
  if (ts.isVariableStatement(st))
    for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name)) decls.set(d.name.text, { d, i });
});
for (const r of worldRows) {
  const e = decls.get(r.name);
  if (!e || !e.d.initializer) throw new Error('world constant not found: ' + r.name);
  if (!inv.pieces[e.i].keep) continue;
  worldNode(r.name, e.d.initializer, null, 'constante de mundo');
}
// Every kept constant that inv/datos.md §1 counts as mixed («mixto») needs its rule: without one, its example homes,
// devices and readings would stay written in the program, and the wide check of fork/textos.json can explain those
// words by their text elsewhere and let them pass. Checked before any rule is used (4c reads CMD_ES's).
for (const r of datos.rows.filter(r => r.cat === 'mixto'))
  if (decls.has(r.name) && inv.pieces[decls.get(r.name).i].keep && !campos.mezcla[r.name])
    throw new Error(`mixed constant «${r.name}» missing in fork/campos.json «mezcla» (inv/datos.md §1)`);
// 4b. mutations of world constants: they leave, and the world brings the final value
const MUT_OUT = datos.muts.filter(m => m.cat === 'mundo' && worldRows.some(r => r.name === m.base));
const MUT_IN = datos.muts.filter(m => (m.cat === 'mundo' || m.cat === 'mixto') && !MUT_OUT.includes(m));
for (const m of MUT_OUT) {
  const st = sf.statements[m.stmt];
  const text = st.getText(sf);
  // the statement only uses literals and names declared before its constant (checked again by the boot with the world)
  const target = decls.get(m.base);
  const used = new Set();
  (function walk(n) {
    if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n)) used.add(n.text);
    ts.forEachChild(n, walk);
  })(st);
  used.delete(m.base);
  for (const u of used) {
    const at = decls.get(u)?.i ?? sf.statements.findIndex(s => ts.isFunctionDeclaration(s) && s.name?.text === u);
    if (at < 0 || at > target.i)
      throw new Error(`mutation main:${m.line} uses ${u}, not ready where ${m.base} is declared`);
  }
  const k = m.base;
  WORLD[k] = `(() => { const ${k} = ${WORLD[k]}; ${text} return ${k}; })()`;
  cut('main', st.getStart(sf), st.end, 'mutación de una constante de mundo (el mundo trae el valor final)', m.target);
}
// 4c. mutations that stay: the value they add is read from the world
const call = st => st.expression;
for (const m of MUT_IN) {
  const st = sf.statements[m.stmt];
  const e = call(st);
  if (m.target === 'KINDS.fan.name' || m.target === 'KINDS.fan.links')
    worldNode(
      m.target + '.' + m.line,
      e.right,
      m.target.endsWith('name') ? "['', '']" : '[]',
      'mutación que queda: su valor es del mundo',
    );
  else if (m.target === 'FN.rooms.opts' || m.target === 'FN.rooms.cmd')
    worldNode(m.target + '.' + m.line, e.right, '[]', 'mutación que queda: su valor es del mundo');
  else if (m.target === 'KINDS.robot.read.rTime') {
    const [, , srcEs, srcEn, v] = e.right.arguments;
    worldNode('KINDS.robot.read.rTime.src.es', srcEs, "''", 'lectura de ejemplo: de qué aparato sale');
    worldNode('KINDS.robot.read.rTime.src.en', srcEn, "''", 'lectura de ejemplo: de qué aparato sale');
    worldNode('KINDS.robot.read.rTime.v', v, 'null', 'lectura de ejemplo: el valor');
  } else if (m.target === 'CMD_ES') {
    const obj = e.arguments[1];
    const mine = obj.properties.filter(p =>
      campos.mezcla.CMD_ES.mutacion.includes(p.name.getText(sf).replace(/^'|'$/g, '')),
    );
    if (!mine.length) throw new Error('CMD_ES mutation: world entries not found');
    entriesToWorld('CMD_ES.1754', obj, mine);
  } else throw new Error('mutation without a rule: ' + m.target);
}
// 4d. constants that mix home data with the program's options (fork/campos.json «mezcla»)
function entriesToWorld(key, obj, props) {
  const texts = props.map(p => p.getText(sf));
  putWorld(key, '{ ' + texts.join(', ') + ' }', 'main:' + mainLine(obj.getStart(sf)));
  props.forEach((p, k) => {
    let a = p.getStart(sf),
      b = p.end;
    if (MAIN0[b] === ',') b++;
    while (/[ \t]/.test(MAIN0[b])) b++;
    replace(
      'main',
      a,
      b,
      k === props.length - 1 ? `...W('${key}', {}), ` : '',
      'entrada del mundo en una lista de producto',
      p.name.getText(sf),
    );
  });
}
const mix = campos.mezcla;
for (const [name, rule] of Object.entries(mix)) {
  const e = decls.get(name);
  if (!e) throw new Error('mixed constant not found: ' + name);
  const init = e.d.initializer;
  // «vaciar»: a home value written in the declaration that a later mutation replaces before anything reads it
  for (const pathOf of rule.vaciar || []) {
    let node = init;
    for (const k of pathOf.split('.')) {
      const p = node.properties.find(x => x.name && x.name.getText(sf).replace(/^'|'$/g, '') === k);
      if (!p) throw new Error(`${name}.${pathOf}: not found (fork/campos.json «vaciar»)`);
      node = p.initializer;
    }
    replace(
      'main',
      node.getStart(sf),
      node.end,
      emptyOf(node),
      'valor de ejemplo que una mutación pisa',
      `${name}.${pathOf}`,
    );
  }
  if (rule.forma === 'producto' || rule.forma === 'mutaciones') continue;
  if (rule.forma === 'entradas') {
    const props = init.properties.filter(p => rule.mundo.includes(p.name.getText(sf).replace(/^'|'$/g, '')));
    if (props.length !== rule.mundo.length)
      throw new Error(name + ': world entries not found: ' + rule.mundo.length + ' vs ' + props.length);
    entriesToWorld(name, init, props);
  } else if (rule.forma.startsWith('campos por tipo')) {
    for (const kind of init.properties) {
      const k = kind.name.getText(sf);
      if (!ts.isObjectLiteralExpression(kind.initializer)) throw new Error(name + '.' + k + ' is not a literal');
      for (const p of kind.initializer.properties) {
        const f = p.name.getText(sf);
        if (rule.producto.includes(f)) continue;
        if (f === 'read') {
          for (const r of p.initializer.properties) {
            const rk = r.name.getText(sf);
            const c = r.initializer;
            if (!ts.isCallExpression(c) || !/^r(Num|Enum)$/.test(c.expression.getText(sf)))
              throw new Error(`${name}.${k}.read.${rk}: not rNum/rEnum`);
            const [, , srcEs, srcEn, v] = c.arguments;
            worldNode(`${name}.${k}.read.${rk}.src.es`, srcEs, "''", 'lectura de ejemplo: de qué aparato sale');
            worldNode(`${name}.${k}.read.${rk}.src.en`, srcEn, "''", 'lectura de ejemplo: de qué aparato sale');
            worldNode(`${name}.${k}.read.${rk}.v`, v, 'null', 'lectura de ejemplo: el valor');
          }
          continue;
        }
        if (!rule.mundo.includes(f)) throw new Error(`${name}.${k}.${f}: field in neither list of fork/campos.json`);
        const empty = f === 'name' ? "['', '']" : null;
        worldNode(`${name}.${k}.${f}`, p.initializer, empty, 'campo de mundo de un tipo');
      }
    }
  } else throw new Error('mixed constant without a rule: ' + name + ' (' + rule.forma + ')');
}
// 4e. useState with home data (fork/campos.json «useState»)
for (const [at, rule] of Object.entries(campos.useState)) {
  const line = +at.match(/main:(\d+)/)[1];
  let node = null;
  (function find(n) {
    if (node) return;
    if (
      ts.isCallExpression(n) &&
      /(^|\.)useState$/.test(n.expression.getText(sf)) &&
      sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 === line
    )
      node = n;
    else ts.forEachChild(n, find);
  })(sf);
  if (!node) throw new Error('useState not found: ' + at);
  const arg = node.arguments[0];
  const key = at.split(' ')[1] + '.' + line;
  if (rule.forma === 'constante') continue;
  if (rule.forma === 'entero')
    worldNode(key, arg, JSON.stringify(rule.vacio).replace(/"/g, "'"), 'estado inicial: del hogar');
  else if (rule.forma === 'campos') {
    for (const p of arg.properties) {
      const f = p.name.getText(sf);
      if ((rule.sinLector || []).includes(f)) {
        let a = p.getStart(sf),
          b = p.end;
        if (MAIN0[b] === ',') b++;
        while (/[ \t]/.test(MAIN0[b])) b++;
        cut('main', a, b, 'campo que nadie lee después del corte', f);
      } else if ((rule.mundo || []).includes(f))
        worldNode(key + '.' + f, p.initializer, null, 'campo de mundo del estado inicial');
      else if (![...(rule.interfaz || []), ...(rule.producto || [])].includes(f))
        throw new Error(`${at}: field ${f} in no list of fork/campos.json`);
    }
  } else if (rule.forma === 'elementos') {
    const body = arg.body.expression ?? arg.body;
    const els = body.elements.filter(el => !ts.isSpreadElement(el));
    if (els.length !== rule.mundo.length) throw new Error(at + ': world elements: ' + els.length);
    putWorld(key, '[' + els.map(el => el.getText(sf)).join(', ') + ']', at);
    els.forEach((el, k) => {
      let a = el.getStart(sf),
        b = el.end;
      while (/[\s,]/.test(MAIN0[a - 1])) a--;
      replace('main', a, b, k === 0 ? `, ...W('${key}', [])` : '', 'elemento del mundo en una lista', key);
    });
  } else if (rule.forma === 'base+mundo') {
    const b = arg.end - 1;
    if (MAIN0[b] !== '}') throw new Error(at + ': not an object literal');
    putWorld(key, '{}', at);
    replace('main', b, b, `, ...W('${key}', {}) `, 'valores de fábrica que lo guardado del hogar pisa', key);
  } else throw new Error('useState without a rule: ' + at + ' (' + rule.forma + ')');
}
for (const u of datos.usRows.filter(r => r.cat === 'mundo'))
  if (!Object.keys(campos.useState).some(k => k.startsWith('main:' + u.line + ' ')))
    throw new Error('useState «mundo» missing in fork/campos.json: main:' + u.line);
// 4f. home values inside functions (fork/valores.json): each value, not the object that holds it
const fnWorld = datos.fnRows.filter(r => r.cat === 'mundo');
// a piece is named by its names, or «stmt:N» for a statement without names that starts on main line N
const isPiece = (x, piece) =>
  piece.startsWith('stmt:') ? !x.names.length && x.lines[0] === +piece.slice(5) : x.names.join(',') === piece;
for (const [piece, list] of Object.entries(valores.main)) {
  if (!inv.pieces.some(x => isPiece(x, piece))) throw new Error('fork/valores.json: piece not found: ' + piece);
  const p = inv.pieces.findIndex(x => isPiece(x, piece) && x.keep);
  if (p < 0) continue;
  const st = sf.statements[p];
  for (const v of list) applyValue(v, st, piece);
}
// one entry of fork/valores.json:
//   { line, find, key, empty?, nth? }            the code «find» (a string, a T(…) call, a list…) → W(key, empty)
//   { line, after, kind?, key, empty? }          the expression that starts right after «after» (it may take several lines)
//   { line, find, part, key, as: 'text' }        «part», a value written inside a template's text → ${W(key, '')}
//   { line, find, key, as: 'html' }              «find», markup inside an htm template → ${W(key, null)}
//   { line, producto | plano | etapa2, match? }  not a home value: why (it stays)
function applyValue(v, st, piece) {
  if (v.producto || v.plano || v.etapa2) return;
  const ls = lineStart(v.line);
  const le = MAIN0.indexOf('\n', ls);
  const where = 'main:' + v.line;
  const empty = v.empty ?? (v.as === 'html' ? 'null' : "''");
  if (v.after) {
    const at = MAIN0.indexOf(v.after, ls);
    if (at < 0 || at > le) throw new Error(`fork/valores.json: «${v.after}» not on ${where} (${piece})`);
    let p = at + v.after.length;
    while (/\s/.test(MAIN0[p])) p++;
    let node = null;
    (function find(n) {
      if (
        n.getStart(sf) === p &&
        n.kind >= ts.SyntaxKind.FirstNode &&
        (!v.kind || ts.SyntaxKind[n.kind] === v.kind) &&
        (!node || n.end > node.end)
      )
        node = n;
      if (n.getStart(sf) <= p && p < n.end) ts.forEachChild(n, find);
    })(st);
    if (!node) throw new Error(`fork/valores.json: no expression after «${v.after}» on ${where}`);
    return worldNode(v.key, node, v.empty ?? emptyOf(node), 'valor del hogar dentro de una función');
  }
  let at = MAIN0.indexOf(v.find, ls);
  for (let k = 0; k < (v.nth || 0); k++) at = MAIN0.indexOf(v.find, at + 1);
  if (at < 0 || at > le || at < st.getStart(sf) || at + v.find.length > st.end)
    throw new Error(`fork/valores.json: «${v.find}» not on ${where} (${piece})`);
  const a = at + (v.part ? v.find.indexOf(v.part) : 0);
  const val = v.part ?? v.find;
  const b = a + val.length;
  if (v.as === 'text') {
    putWorld(v.key, JSON.stringify(val), where);
    replace(
      'main',
      a,
      b,
      '${' + `W('${v.key}', ${empty})` + '}',
      'valor del hogar en el texto de una plantilla',
      v.key,
    );
  } else if (v.as === 'html') {
    putWorld(v.key, 'html`' + val + '`', where);
    replace('main', a, b, '${' + `W('${v.key}', ${empty})` + '}', 'valor del hogar en una plantilla', v.key);
  } else {
    putWorld(v.key, val, where);
    replace('main', a, b, `W('${v.key}', ${empty})`, 'valor del hogar dentro de una función', v.key);
  }
}
// every home value the inventory finds inside a function that stays (codigo.json fnHits) is read with W, leaves
// with the cut, or has its reason in fork/valores.json («producto»: part of the program; «plano»: the hand-drawn plans,
// generic until stage 2)
const literalText = n =>
  ts.isStringLiteral(n) ||
  ts.isNoSubstitutionTemplateLiteral(n) ||
  ts.isTemplateHead(n) ||
  ts.isTemplateMiddle(n) ||
  ts.isTemplateTail(n)
    ? n.text
    : null;
const pending = [];
const explained = [];
for (const h of inv.fnHits) {
  if (!fnWorld.some(r => r.piece === h.piece) || !inv.pieces[h.stmt].keep) continue;
  const st = sf.statements[h.stmt];
  const nodes = [];
  (function walk(n) {
    const t = literalText(n);
    if (t != null && t.slice(0, 120) === h.text && sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 === h.line)
      nodes.push(n);
    ts.forEachChild(n, walk);
  })(st);
  if (!nodes.length) throw new Error(`hit not found: ${h.piece} main:${h.line} «${h.text.slice(0, 40)}»`);
  const covered = nodes.every(n => {
    const a = n.getStart(sf),
      b = n.end;
    if (cuts.main.some(([s, e]) => a >= s && b <= e)) return true;
    if (reps.main.some(r => r.a < b && r.b > a && r.a !== r.b)) return true;
    const why = (valores.main[h.piece] || []).find(
      v => v.line === h.line && (v.producto || v.plano || v.etapa2) && (!v.match || h.text.includes(v.match)),
    );
    if (why)
      return (
        explained.push({
          piece: h.piece,
          line: h.line,
          text: h.text,
          why: why.producto
            ? 'producto: ' + why.producto
            : why.plano
              ? 'plano: ' + why.plano
              : 'etapa 2: ' + why.etapa2,
        }),
        true
      );
    return false;
  });
  if (!covered) pending.push(`${h.piece} main:${h.line} [${h.kinds}] «${h.text.slice(0, 70).split('\n').join('⏎')}»`);
}
if (pending.length) {
  console.log('Home values inside functions without a rule in fork/valores.json (' + pending.length + '):');
  for (const p of pending) console.log('  ' + p);
  process.exit(1);
}
// 4g. js-ajustes and its template (fork/valores.json «ajustes»)
// lines are counted as in codigo.json: line n of js-ajustes is AJ0.split('\n')[n - 1]
const ajLineStart = n =>
  AJ0.split('\n')
    .slice(0, n - 1)
    .join('\n').length + (n > 1 ? 1 : 0);
const ajReps = [];
for (const v of valores.ajustes || []) {
  if (v.producto || v.plano || v.etapa2) continue;
  const ls = ajLineStart(v.line);
  const at = AJ0.indexOf(v.find, ls);
  if (at < 0 || at > AJ0.indexOf('\n', ls)) throw new Error(`fork/valores.json: «${v.find}» not on ajustes:${v.line}`);
  putWorld(v.key, v.world ?? v.find, 'ajustes:' + v.line);
  replace('aj', at, at + v.find.length, `W('${v.key}', ${v.empty ?? "''"})`, 'valor del hogar en Ajustes', v.key);
  ajReps.push(v.key);
}
// every home value the inventory finds in js-ajustes (codigo.json ajHits) is read with W, leaves with the cut, or has its reason
{
  const pendingAj = [];
  for (const h of inv.ajHits) {
    const nodes = [];
    (function walk(n) {
      const t = literalText(n);
      if (t != null && t.slice(0, 120) === h.text && ajS.getLineAndCharacterOfPosition(n.getStart(ajS)).line === h.line)
        nodes.push(n);
      ts.forEachChild(n, walk);
    })(ajS);
    if (!nodes.length) throw new Error(`ajustes hit not found: ajustes:${h.line} «${h.text.slice(0, 40)}»`);
    const covered = nodes.every(n => {
      const a = n.getStart(ajS) - AJ_HEAD.length,
        b = n.end - AJ_HEAD.length;
      if (cuts.aj.some(([s, e]) => a >= s && b <= e)) return true;
      if (reps.aj.some(r => r.a < b && r.b > a && r.a !== r.b)) return true;
      const why = (valores.ajustes || []).find(
        v => v.line === h.line && (v.producto || v.plano || v.etapa2) && (!v.match || h.text.includes(v.match)),
      );
      if (why)
        return (
          explained.push({
            piece: 'ajustes',
            line: h.line,
            text: h.text,
            why: why.producto
              ? 'producto: ' + why.producto
              : why.plano
                ? 'plano: ' + why.plano
                : 'etapa 2: ' + why.etapa2,
          }),
          true
        );
      return false;
    });
    if (!covered) pendingAj.push(`ajustes:${h.line} [${h.kinds}] «${h.text.slice(0, 70).split('\n').join('⏎')}»`);
  }
  if (pendingAj.length) {
    console.log('Home values in js-ajustes without a rule in fork/valores.json (' + pendingAj.length + '):');
    for (const p of pendingAj) console.log('  ' + p);
    process.exit(1);
  }
}

// ===== 5. Build the texts =====
// final application: cuts take their whole lines when nothing else is on them; replacements go in
function finalize(text, cutList, repList) {
  const ranges = cutList.map(([a, b]) => {
    let s = a,
      e = b;
    while (s > 0 && /[ \t]/.test(text[s - 1])) s--;
    const lineStartOk = s === 0 || text[s - 1] === '\n';
    while (e < text.length && /[ \t]/.test(text[e])) e++;
    if (lineStartOk && text[e] === '\n') e++;
    else if (!lineStartOk) ((s = a), (e = b));
    return [s, e];
  });
  ranges.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  const inCut = (a, b) => merged.find(([s, e]) => a >= s && b <= e && !(a === b && (a === s || a === e)));
  const keep = [];
  for (const r of repList) {
    if (inCut(r.a, r.b)) continue; // its code leaves
    const partial = merged.find(([s, e]) => (r.a < s && r.b > s) || (r.a < e && r.b > e));
    if (partial) throw new Error(`replacement «${r.name}» crosses a cut`);
    keep.push(r);
  }
  const all = [...merged.map(([a, b]) => ({ a, b, rep: '' })), ...keep].sort((x, y) => y.a - x.a || y.b - x.b);
  for (let k = 1; k < all.length; k++)
    if (all[k].b > all[k - 1].a && all[k].a !== all[k].b && all[k - 1].a !== all[k - 1].b)
      throw new Error('overlapping edits at ' + all[k].a);
  let out = text;
  for (const e of all) out = out.slice(0, e.a) + e.rep + out.slice(e.b);
  return out;
}
function commentRanges(text) {
  const s = ts.createSourceFile('x.js', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const ranges = new Map();
  const add = list => list && list.forEach(r => ranges.set(r.pos, r));
  // every token: the comments before it and the ones after it on its line (`catch (x) { /* optional */ }`)
  (function walk(n) {
    for (const c of n.getChildren(s)) {
      if (c.kind < ts.SyntaxKind.FirstNode || c.kind === ts.SyntaxKind.EndOfFileToken) {
        add(ts.getLeadingCommentRanges(text, c.getFullStart()));
        add(ts.getTrailingCommentRanges(text, c.end));
      } else walk(c);
    }
  })(s);
  add(ts.getTrailingCommentRanges(text, s.end));
  return [...ranges.values()];
}
function stripComments(text) {
  let out = text;
  for (const r of commentRanges(text).sort((a, b) => b.pos - a.pos)) {
    const body = out.slice(r.pos, r.end);
    out = out.slice(0, r.pos) + (body.includes('\n') ? '\n' : ' ') + out.slice(r.end);
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
}
const MAIN = finalize(MAIN0, cuts.main, reps.main);
// split the final text back into the original top-level statements: replay the edits per statement
const pieceText = new Map();
sf.statements.forEach((st, i) => {
  if (!inv.pieces[i].keep) return;
  if (i === 0 && st.getText(sf) === "'use strict';") return; // a module is strict
  const a = st.getStart(sf),
    b = st.end;
  const inside = ([s, e]) => s >= a && e <= b;
  const t = finalize(
    MAIN0.slice(a, b),
    cuts.main.filter(inside).map(([s, e]) => [s - a, e - a]),
    reps.main.filter(r => r.a >= a && r.b <= b).map(r => ({ ...r, a: r.a - a, b: r.b - a })),
  );
  const clean = stripComments(t).trim();
  if (clean) pieceText.set(i, clean);
});
// sanity: the pieces joined give the same program as the whole text (ignoring whitespace)
{
  const joined = stripComments([...pieceText.values()].join('\n')).replace(/\s+/g, '');
  const whole = stripComments(MAIN)
    .replace(/^\s*'use strict';/, '')
    .replace(/\s+/g, '');
  if (joined !== whole) {
    let k = 0;
    while (joined[k] === whole[k]) k++;
    throw new Error(
      'pieces and whole text differ: …' + joined.slice(k - 80, k + 80) + '… / …' + whole.slice(k - 80, k + 80) + '…',
    );
  }
}
const PRODUCT_LISTS = [
  ...new Set(datos.muts.filter(m => m.cat === 'producto' && inv.pieces[m.stmt].keep).map(m => m.base)),
]
  .filter(n => decls.has(n))
  .sort();
// The program's API for its host. `back`, Back of the browser or the phone, does what the nearest way back on
// screen does (PLAN §4.2). First it closes what lies open over the view, innermost first (`opened`): a drop-down
// list (on top, also inside a question), a question (closed without an answer, as Escape does: hmDismiss), a
// question in a bar (its Cancel; the Editor's unaccepted-changes bar, its Keep editing), the guide, a popover of the top bar, then whatever a button opened and says so with
// aria-expanded (a picker, a piece's menu or keypad, the layers, the colours, a help box, a control's legend), save
// the sections that unfold in place (IN_PLACE), and last a view with its own ‹ or × (data-hm-back: a device's sheet
// in Use, the full control in the sheet, a piece in the editor, Add device, a step of Controles, a library and a
// brand in it…; scripts/ui-fork-arreglos.mjs marks them and the fork refuses a ‹ or × that is neither marked, nor
// open with aria-expanded, nor in NOT_A_VIEW). Then it presses the screen's own ‹, which goes back a screen; with no
// ‹, it goes back a screen. `navDepth` counts what Back can close: the screens behind plus each thing open (so on the first screen Back closes them instead of leaving
// HomeManager). The host follows it as they open and close. Back draws what it changed before it returns
// (flushSync), so the host counts the steps that are really left and a second Back at once sees the first done.
const boot = inv.boot.stmt;
pieceText.set(
  boot,
  pieceText.get(boot) +
    `
const IN_PLACE = '.dd-cur, .mhb, .more, .bl-main, .dex-fold, .item-hb, .pl-h, .eq-h, .step-h, .tbtn';
const opened = () => {
  const shown = sel => [...document.querySelectorAll(sel)].filter(b => b.getClientRects().length && !b.disabled);
  const out = [];
  const list = shown('.dd22.open > .dd-cur').pop();
  if (list) out.push(() => list.click());
  for (const q of document.querySelectorAll('.dlg19-back')) out.push(() => q.hmDismiss());
  for (const q of shown('#root .confirm, #root .leavebar').reverse()) out.push(() => q.querySelector('.btn').click());
  const tour = shown('.tour-card .tc-x').pop();
  if (tour) out.push(() => tour.click());
  for (const p of document.querySelectorAll('.hpop19, .apop20, .cpop19')) out.push(() => p.remove());
  for (const b of shown('#root [aria-expanded="true"]').filter(b => !b.matches(IN_PLACE)).reverse()) out.push(() => b.click());
  for (const b of shown('#root [data-hm-back]').reverse()) out.push(() => b.click());
  return out;
};
const HM_API = {
  draw,
  go: id => go(id),
  goBase: (id, root) => goBase(id, root),
  tab: id => { NAV.length = 0; goBase(id, true); },
  screen: () => screen,
  setLang: l => { lang = l === 'en' ? 'en' : 'es'; draw(); },
  recover: () => hmRecover20(),
  navDepth: () => NAV.length + opened().length,
  back: () =>
    ReactDOM.flushSync(() => {
      const first = opened()[0];
      if (first) return first();
      const b = [...document.querySelectorAll('#root [aria-label="Volver"], #root [aria-label="Back"]')]
        .filter(b => b.offsetParent !== null && !b.disabled)
        .pop();
      if (b) b.click();
      else navBack();
    }),
  unmount: () => root.unmount(),
};
env.expose?.({ ${PRODUCT_LISTS.join(', ')} });`,
);
const AJ = stripComments(finalize(AJ0, cuts.aj, reps.aj)).trim();
TPL = TPL.replace(/<!--[\s\S]*?-->/g, '');
// the frame: without the edit band, the notes, the mockup's home name, clock and loading text
let FRAME = FRAME0;
const frameCut = (re, why) => {
  if (!re.test(FRAME)) throw new Error('frame: ' + why);
  FRAME = FRAME.replace(re, '');
};
frameCut(/\s*<div class="editband" id="editband">[\s\S]*?<\/div>/, 'editband');
frameCut(/\s*<div id="notes" class="notes" hidden><\/div>/, 'notes');
if (FRAME.split('"Configuración"').length !== 3) throw new Error('frame: the gear is not «Configuración»');
FRAME = FRAME.replaceAll('"Configuración"', '"Ajustes"')
  .replace(/(<span id="home-name">)[^<]*(<\/span>)/, '$1$2')
  .replace(/(<span class="clock">)[^<]*(<\/span>)/, '$1$2')
  .replace(/<p class="boot">[^<]*<\/p>/, '');
// The stylesheet keeps no rules for what left with the cut: Tu casa (.casa), the notes and the review bar (.notes,
// .review, .rv-title, .rv-btn, .langs), the edit band (.editband) and the «probar con» bar (.kindbar). No element of
// the program carries those classes (the boot below checks it), so a selector that names one matches nothing: it
// leaves, and a rule with no selector left leaves whole. One that names it inside :is()/:not()/:where() stops the fork.
// By name, not by prefix: «.rv-*» took «.rv-out» too, the dot of a symbol outside every space in Ajustes › Review
// spaces, which the program draws (checked below: no class of a rule that left is in the program or its data). The
// mockup's bar of screens (.screens) leaves too: the program's frame has its own.
const DEAD_CLASSES = ['casa', 'notes', 'editband', 'review', 'rv-title', 'rv-btn', 'langs', 'kindbar', 'screens'];
const DEAD_CSS = new RegExp(`\\.(?:${DEAD_CLASSES.join('|')})(?![\\w-])`);
const DEAD_DOM = DEAD_CLASSES.map(c => '.' + c).join(', ');
let cssPruned = 0;
function pruneCss(css) {
  let out = '';
  let i = 0;
  // the end of the block that opens at «{», with quotes and nested blocks
  const blockEnd = from => {
    let depth = 0;
    let quote = null;
    for (let k = from; k < css.length; k++) {
      const c = css[k];
      if (quote) {
        if (c === '\\') k++;
        else if (c === quote) quote = null;
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return k + 1;
    }
    throw new Error('css: a block does not close');
  };
  // commas outside parentheses separate the selectors of a rule
  const selectors = prelude => {
    const list = [];
    let depth = 0;
    let at = 0;
    for (let k = 0; k < prelude.length; k++) {
      if (prelude[k] === '(') depth++;
      else if (prelude[k] === ')') depth--;
      else if (prelude[k] === ',' && !depth) (list.push(prelude.slice(at, k)), (at = k + 1));
    }
    return [...list, prelude.slice(at)];
  };
  const outside = sel => {
    let t = sel;
    while (/\([^()]*\)/.test(t)) t = t.replace(/\([^()]*\)/g, '');
    return t;
  };
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const semi = css.indexOf(';', i);
    if (open < 0 || (semi >= 0 && semi < open && css.slice(i, semi).trim().startsWith('@'))) {
      // the rest, or an at-rule without a block
      const end = open < 0 ? css.length : semi + 1;
      out += css.slice(i, end);
      i = end;
      continue;
    }
    const end = blockEnd(open);
    const prelude = css.slice(i, open);
    const body = css.slice(open + 1, end - 1);
    const head = prelude.trim();
    if (/^@(media|supports|container|layer)\b/.test(head)) {
      const inner = pruneCss(body);
      if (inner.trim()) out += prelude + '{' + inner + '}';
    } else if (head.startsWith('@')) out += css.slice(i, end);
    else {
      const sels = selectors(prelude);
      const keep = sels.filter(sel => {
        if (!DEAD_CSS.test(sel)) return true;
        if (!DEAD_CSS.test(outside(sel))) throw new Error('css: a class that left, inside parentheses: ' + sel.trim());
        return false;
      });
      if (!keep.length) cssPruned++;
      else {
        const lead = prelude.match(/^\s*/)[0];
        out += lead + keep.map(x => x.trim()).join(', ') + ' {' + body + '}';
        if (keep.length < sels.length) cssPruned++;
      }
    }
    i = end;
  }
  return out;
}
const CSS =
  pruneCss(CSS0.replace(/\/\*[\s\S]*?\*\//g, ''))
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n';
if (DEAD_CSS.test(CSS)) throw new Error('css: a rule of what left stayed: ' + CSS.match(DEAD_CSS)[0]);
log.push({
  in: 'css',
  line: 0,
  why: 'reglas de lo que salió (' + DEAD_CLASSES.join(', ') + ')',
  name: cssPruned + ' reglas',
});

// ===== 6. Write =====
const out = path.join(root, 'src/hm-ui');
rmSync(path.join(out, 'parts'), { recursive: true, force: true });
mkdirSync(path.join(out, 'parts'), { recursive: true });
mkdirSync(path.join(out, 'ajustes'), { recursive: true });
const files = {};
for (const e of orden.order) if (pieceText.has(e.i)) (files[e.file] ??= []).push(pieceText.get(e.i));
const fileNames = orden.files.filter(f => files[f]);
for (const f of fileNames) writeFileSync(path.join(out, 'parts', f + '.js'), files[f].join('\n\n') + '\n');
writeFileSync(path.join(out, 'parts/index.json'), JSON.stringify(fileNames, null, 2) + '\n');
writeFileSync(
  path.join(out, 'ajustes/settings.js'),
  `function AJUSTES_CLASS(DCLogic) {\n${AJ}\nreturn Component;\n}\n`,
);
writeFileSync(path.join(out, 'ajustes/template.html'), TPL.trim() + '\n');
writeFileSync(path.join(out, 'styles.css'), CSS);
writeFileSync(path.join(out, 'frame.html'), FRAME.trim() + '\n');
writeFileSync(
  path.join(work, 'world-v24.js'),
  "// Private: the v24 mockup's data, by key. Never uploaded.\nexport default " +
    JSON.stringify(WORLD, null, 1) +
    ';\n',
);
// Prettier, as the rest of the sources (.prettierrc.json: the html`…` templates are not touched). The HTML files
// stay as they are: their whitespace is part of the DOM.
{
  const prettier = await import('prettier');
  for (const f of [...fileNames.map(n => `parts/${n}.js`), 'ajustes/settings.js', 'styles.css']) {
    const file = path.join(out, f);
    const options = { ...(await prettier.resolveConfig(file)), filepath: file };
    writeFileSync(file, await prettier.format(readFileSync(file, 'utf8'), options));
  }
}

// ===== 7. Checks =====
const assembled = assemble({ root });
const problems = [];
// a rule that left names only what the program does not draw: none of its classes is in a class of the program's
// code, its Ajustes or its template, nor of the mockup's data it shows (the world): written in a tag (class=,
// className=), set from code (x.className = '…') or added (classList.add, toggle, replace)
{
  const used = [assembled, AJ, TPL, JSON.stringify(WORLD)].join('\n');
  for (const c of DEAD_CLASSES)
    if (
      new RegExp(
        `(?:class(?:Name)?\\s*=\\s*|classList\\.(?:add|toggle|replace)\\(\\s*)(?:\\\\?"[^"\\\\]*|'[^']*|\`[^\`]*|\\$\\{[^}]*)(?<![\\w-])${c}(?![\\w-])`,
      ).test(used)
    )
      problems.push(`una regla que salió es de una clase que el programa usa: .${c}`);
}
{
  // broken references and names that the cut left behind (TypeScript, against the mockup's own diagnostics)
  const s = ts.createSourceFile('hm.js', assembled, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const host = {
    getSourceFile: n => (n === 'hm.js' ? s : undefined),
    writeFile() {},
    getDefaultLibFileName: () => 'lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: f => f,
    getCurrentDirectory: () => '',
    getNewLine: () => '\n',
    fileExists: f => f === 'hm.js',
    readFile: () => assembled,
    directoryExists: () => true,
    getDirectories: () => [],
  };
  const p = ts.createProgram(
    ['hm.js'],
    { allowJs: true, checkJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.ES2022 },
    host,
  );
  const known = new Set(base.diags.filter(d => [2304, 2552].includes(d.code)).map(d => d.name));
  for (const d of [...p.getSyntacticDiagnostics(s), ...p.getSemanticDiagnostics(s)]) {
    const name = assembled.slice(d.start, d.start + d.length);
    if (d.code < 2000) problems.push('sintaxis: ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
    else if ([2304, 2552].includes(d.code) && !known.has(name) && !PREAMBLE_NAMES.includes(name))
      problems.push('referencia rota: ' + name);
    else if ([2448, 2454].includes(d.code)) problems.push('usado antes de declararse: ' + name);
  }
  // a top-level name declared twice
  const seen = new Set();
  for (const f of fileNames)
    for (const t of files[f]) {
      const ps = ts.createSourceFile('p.js', t, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      for (const st of ps.statements) {
        const names = ts.isVariableStatement(st)
          ? st.declarationList.declarations.flatMap(d => (ts.isIdentifier(d.name) ? [d.name.text] : []))
          : (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name
            ? [st.name.text]
            : [];
        for (const n of names) seen.has(n) ? problems.push('nombre repetido: ' + n) : seen.add(n);
      }
    }
}
for (const m of assembled.matchAll(/go2\('(\w+)'/g))
  if ([...VIEWS, 'rset'].includes(m[1])) problems.push('botón a una vista que sale: ' + m[0]);
for (const m of assembled.matchAll(/cpview: [^,}]*'(\w+)'/g))
  if ([...VIEWS, 'rset'].includes(m[1])) problems.push('botón a una vista que sale: ' + m[0]);
// Every ‹ or × of the program is one of four: the screen's own (it calls navBack: NAV counts it), a view's own
// (data-hm-back: Back closes it before the screen, HM_API.opened), the × of something that says it is open
// (aria-expanded: Back closes it the same way), or one of these, which close no view. A ‹ or × is the icon (also one
// chosen by an expression that can give it), or the character written as text; its button is the <button> or the
// element with role="button" around it, and one outside any is a problem too. Each entry is found in the button's own
// tag («near:», in what comes just before it: two buttons with the same tag) and must match exactly that many
// buttons, so a new button that happens to look like one of them stops the fork (audit of stage 1, round 4,
// finding 2).
const NOT_A_VIEW = [
  [
    "onClick=${onClose} aria-label=${T('Cerrar', 'Close')}",
    'la × de una ayuda (HelpBox): su «?» dice aria-expanded (lo comprueba abajo)',
    1,
  ],
  ['onClick=${() => setLast(null)}', 'la línea «Enviado» debajo de un control: no tapa nada', 1],
  ['onClick=${() => setLearn(null)}', 'deja de aprender un botón: una acción', 1],
  ['onClick=${() => leaveEdit19()}', 'la × de la Ficha misma, como su ‹: sale de la pantalla', 1],
  ['near:className="smap-h"', 'las partes del símbolo: nadie las abre en la maqueta v24 (s.map)', 1],
  ["title=${T('Quitar", 'quita una fila', 6],
  ['seq: x.seq.filter((q, j) => j !== i)', 'quita un paso de una secuencia', 1],
  ["title=${T('No es ese', 'Not that one')}", 'una respuesta', 1],
  ["title=${T('Cancelar temporizador', 'Cancel timer')}", 'una acción en Home Assistant', 1],
  ["title=${T('Que tenga su propio panel', 'Give it its own panel')}", 'una acción', 1],
  [
    "title=${T('Cancelar', 'Cancel')} aria-label=${T('Cancelar', 'Cancel')}",
    'deja de aprender o cancela un temporizador de Paneles: acciones',
    2,
  ],
  ['class="tc-x"', 'la × de la guía: HM_API.opened la cierra por su clase', 1],
  ['onClick=${() => setMin(!min)}', 'pliega la lista de espacios de Uso en su lugar', 1],
];
{
  // the opening tag that starts at `start`, up to its own «>» (a ${…} inside it may hold «>», quotes and braces)
  const tagAt = (text, start) => {
    let depth = 0;
    for (let k = start; k < text.length; k++) {
      const c = text[k];
      if (c === '$' && text[k + 1] === '{') (depth++, k++);
      else if (c === '{' && depth) depth++;
      else if (c === '}' && depth) depth--;
      else if (c === '>' && !depth) return text.slice(start, k + 1);
    }
    return text.slice(start);
  };
  // where the ‹ and × are: the icons, an icon chosen by an expression that can give it (also through a constant that
  // holds one), and the characters as text, also inside a translated text (T('‹ …'), round 5, finding 5)
  const closers = [];
  const closeNames = [...assembled.matchAll(/\bconst\s+(\w+)\s*=\s*['"](?:chevLeft|close)['"]/g)].map(m => m[1]);
  const closeIn = new RegExp(`'(?:chevLeft|close)'${closeNames.map(n => `|\\b${n}\\b`).join('')}`);
  for (const m of assembled.matchAll(/<\$\{Ic\} n="(chevLeft|close)"/g)) closers.push(m.index);
  for (const m of assembled.matchAll(/<\$\{Ic\} n=\$\{/g)) {
    const tag = tagAt(assembled, m.index);
    if (closeIn.test(tag)) closers.push(m.index);
  }
  for (const m of assembled.matchAll(/>\s*[‹×]/g)) closers.push(m.index + 1);
  for (const m of assembled.matchAll(/\b(?:T|L19)\(\s*['"`][‹×]/g)) closers.push(m.index);
  const counts = new Map();
  for (const at of closers.sort((a, b) => a - b)) {
    // the button around it: the last <button, or the last tag with role="button", still open at that point
    const b = assembled.lastIndexOf('<button', at);
    const r = assembled.lastIndexOf('role="button"', at);
    const start = r > b ? assembled.lastIndexOf('<', r) : b;
    const tag = start < 0 ? '' : tagAt(assembled, start);
    const name = start < 0 ? '' : tag.match(/^<([\w$]+)/)[1];
    const between = start < 0 ? '' : assembled.slice(start + tag.length, at);
    if (
      start < 0 ||
      start + tag.length > at ||
      between.includes('</' + name) ||
      (name === 'button' && between.includes('</button>'))
    ) {
      problems.push(
        'un ‹ o × fuera de un botón: ' + assembled.slice(Math.max(0, at - 120), at + 30).replace(/\s+/g, ' '),
      );
      continue;
    }
    if (/data-hm-back|navBack\(|aria-expanded=/.test(tag)) continue;
    const near = assembled.slice(Math.max(0, start - 600), start);
    const hit = NOT_A_VIEW.filter(([s]) => (s.startsWith('near:') ? near.includes(s.slice(5)) : tag.includes(s)));
    for (const [s] of hit) counts.set(s, (counts.get(s) || 0) + 1);
    if (!hit.length)
      problems.push(
        'un ‹ o × que no dice qué cierra (data-hm-back, aria-expanded o NOT_A_VIEW): ' +
          tag.replace(/\s+/g, ' ').slice(0, 160),
      );
  }
  for (const [s, , n] of NOT_A_VIEW)
    if ((counts.get(s) || 0) !== n) problems.push(`NOT_A_VIEW: «${s}» es ${counts.get(s) || 0} botones, no ${n}`);
  // what the entry of HelpBox says: every «?» that opens a help says whether it is open
  for (const m of assembled.matchAll(/<button\b/g)) {
    const tag = tagAt(assembled, m.index);
    if (/className=(?:"hq[ "]|\$\{cx\('hq')/.test(tag) && !tag.includes('aria-expanded'))
      problems.push('un «?» que no dice si su ayuda está abierta: ' + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  // what the code changes add to a tag (a mark, a ref) lands inside the tag: one put before it shows as text on the
  // screen and does nothing (round 4: the mark of a question's Cancel came out in front of the button). A mark that
  // says what a tap is (data-nav, data-hm-back, aria-expanded) goes in the tag of what is tapped, a <button> or an
  // element with role="button": in its icon's tag it marks nothing (round 5, finding 5).
  for (const m of assembled.matchAll(/\s(data-nav|data-hm-back|aria-expanded|ref)=/g)) {
    let start = -1;
    for (const o of assembled.slice(0, m.index).matchAll(/<[A-Za-z$]/g)) start = o.index;
    const tag = start < 0 ? '' : tagAt(assembled, start);
    if (start < 0 || start + tag.length <= m.index)
      problems.push(
        `un ${m[1]} fuera de su etiqueta: ` +
          assembled.slice(Math.max(0, m.index - 80), m.index + 60).replace(/\s+/g, ' '),
      );
    else if (m[1] !== 'ref' && !/^<button\b/.test(tag) && !tag.includes('role="button"'))
      problems.push(`un ${m[1]} en una etiqueta que no es un botón: ` + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  // Back closes a question in a bar by pressing its first button (HM_API.back): in a ConfirmBar that must be its
  // Cancel, in the Editor's unaccepted-changes bar its Keep editing, the buttons that close it doing nothing. Each bar
  // the program draws is looked at (round 5: Back over the Editor's bar).
  const QUESTION_BARS = [
    ['confirm', 'onClick=${onNo}'],
    ['leavebar', 'onClick=${() => set({ dleave: null })}'],
  ];
  for (const [bar, closes] of QUESTION_BARS) {
    const at = [...assembled.matchAll(new RegExp(`className="${bar}"`, 'g'))];
    if (!at.length) problems.push(`no hay ninguna barra «${bar}»: ¿cambió su nombre? (Atrás la cierra por él)`);
    for (const m of at) {
      const b = assembled.indexOf('<button', m.index);
      const tag = b < 0 ? '' : tagAt(assembled, b);
      if (!tag.includes(closes))
        problems.push(
          `el primer botón de una barra «${bar}» no es el que la cierra sin hacer nada: ` +
            tag.replace(/\s+/g, ' ').slice(0, 160),
        );
    }
  }
  // the same in the template of Ajustes: its × closes the screen (closePanel) or the notice under it (clearToast)
  for (const m of TPL.matchAll(/\{\{ I\.(back|close) \}\}|>\s*[‹×]/g)) {
    const tag = TPL.slice(TPL.lastIndexOf('<button', m.index), m.index);
    if (!/data-hm-back|\{\{ (closePanel|clearToast) \}\}/.test(tag))
      problems.push('un ‹ o × de Ajustes que no dice qué cierra: ' + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
}
if (commentRanges(assembled).length) problems.push('quedan comentarios: ' + commentRanges(assembled).length);
{
  const s = ts.createSourceFile(
    'aj.js',
    AJ_HEAD + AJ + '\nreturn Component;\n}\n',
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const { ret } = renderValsOf(s);
  const keys = new Set(ret.properties.map(p => p.name && p.name.getText(s)));
  const loopVars = new Set([...TPL.matchAll(/<sc-for [^>]*as="(\w+)"/g)].map(m => m[1]));
  for (const n of new Set([...TPL.matchAll(/\{\{\s*([A-Za-z_$][\w$]*)/g)].map(m => m[1])))
    if (!keys.has(n) && !loopVars.has(n) && !['true', 'false', 'null'].includes(n))
      problems.push('la plantilla nombra una clave que no existe: ' + n);
}
for (const m of manual) problems.push(`colgado sin regla: ${m.in}:${m.line} ${m.name} (${m.why})`);
// every key the code reads is in the world, and every world key is read
{
  const read = new Set([...assembled.matchAll(/\bW\('([^']+)'/g)].map(m => m[1]));
  for (const k of read) if (!(k in WORLD)) problems.push('el código lee una clave que el mundo no tiene: ' + k);
  for (const k of Object.keys(WORLD)) if (!read.has(k)) problems.push('el mundo tiene una clave que nadie lee: ' + k);
}
// what still looks like a home's data in the written program (a number with a unit, a count, a clock time, a day, a
// date, a number alone in a template's text, a room's name), outside W: each one has its reason in fork/textos.json
// (private) or it is a problem. This does not depend on the inventory: it reads the files as they were written.
{
  const DATA = [
    /\d\s?(°|º|%|kWh|kW|Wh|W\b|V\b|A\b|min\b|h\b|m²|m2\b|lx|ppm|µg|dB|hPa|mm\b|cm\b|L\b|€|\$|km)/,
    /\d+ ?(minutos?|minutes?|horas?|hours?|segundos?|seconds?|días|days?|semanas?|weeks?|meses|months?|veces|times|lecturas|readings|alertas?|alerts?|botones|buttons|archivos|files|espacios|spaces|aparatos|devices|controles|controls|símbolos|symbols|escenas|scenes|ambientes|rooms)(?![\p{L}])/iu,
    /\b\d{1,2}:\d{2}\b/,
    /\b\d{1,2}\/\d{1,2}\b/,
    /(^|[^\p{L}])(ayer|hoy|mañana|anoche|yesterday|today|tomorrow|tonight)([^\p{L}]|$)/iu,
    /(^|[^\p{L}])(living|sala|cocina|dormitorio|habitaci[oó]n|cuarto|estudio|baño|toilette|balc[oó]n|pasillo|oficina|entrada|comedor|garaje|garage|patio|terraza|quincho|lavadero|s[oó]tano|vestidor|kitchen|bedroom|bathroom|balcony|hallway|office|study|dining|laundry|basement|nursery)([^\p{L}]|$)/iu,
  ];
  const CSS_LIKE = [
    /^[\s\d.,-]*%?$/,
    /\d(px|rem|em|ms|s|deg|fr|vh|vw)\b/,
    /(calc|translate[XY]?|rotate|scale|rgba?|hsla?|var|gradient)\(/,
    /^[a-z]+(-[a-z0-9]+)*$/,
    /^#[0-9a-f]{3,8}$/i,
    /^M[\d\s.,MmLlHhVvCcSsQqTtAaZz-]*$/,
    /^<svg /,
    /^%,/,
  ];
  const reasons = JSON.parse(readFileSync(path.join(work, 'fork/textos.json'), 'utf8'));
  const seen = new Set();
  const unexplained = [];
  // the ids of the mockup's home (entities, scenes… among the world's values): one of them outside W is a leftover
  // too. Only ids: the world also holds names of buttons and functions that the program has as well.
  const ID = /^(ha:)?[a-z_]+\.[a-z0-9_]+$|^(scene|script|automation):[a-z0-9_]+$/;
  const homeTexts = new Set();
  for (const v of Object.values(WORLD)) {
    const s = ts.createSourceFile('w.js', '(' + v + ')', ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    (function walk(n) {
      const t = literalText(n);
      if (t != null && ID.test(t.trim())) homeTexts.add(t.trim());
      ts.forEachChild(n, walk);
    })(s);
  }
  const look = (file, line, text, numberAlone) => {
    for (const raw of text.split(/<[^>]*>|\$\{|\}|\{\{[^}]*\}\}/)) {
      const t = raw.trim();
      if (!t) continue;
      const hit =
        (numberAlone && /^\d+([.,]\d+)?$/.test(t)) ||
        homeTexts.has(t) ||
        (!CSS_LIKE.some(r => r.test(t)) && DATA.some(r => r.test(t)));
      if (!hit) continue;
      // a key that ends in «…» covers the long texts that start like it (help texts)
      const key = t in reasons ? t : Object.keys(reasons).find(k => k.endsWith('…') && t.startsWith(k.slice(0, -1)));
      seen.add(key ?? t);
      // a reason given as { razon, archivos } holds only in those files (a room's name in a hand-drawn plan is not a
      // reason for the same name in the program's lists)
      const where = key && typeof reasons[key] === 'object' ? reasons[key].archivos : null;
      if (!key) unexplained.push(`${file}:${line} «${t.slice(0, 90).replace(/\n/g, '⏎')}»`);
      else if (where && !where.includes(file))
        unexplained.push(`${file}:${line} «${t.slice(0, 90)}» (su razón vale sólo en ${where.join(', ')})`);
    }
  };
  for (const f of [...fileNames.map(n => `parts/${n}.js`), 'ajustes/settings.js']) {
    const text = readFileSync(path.join(out, f), 'utf8');
    const s = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const inW = n => {
      for (let p = n.parent; p; p = p.parent)
        if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === 'W') return true;
      return false;
    };
    (function walk(n) {
      const t = literalText(n);
      if (t != null && !inW(n)) {
        // the text of an html`…` template: a number alone there is shown as is
        let tpl = n;
        while (tpl && !ts.isTemplateExpression(tpl) && !ts.isNoSubstitutionTemplateLiteral(tpl)) tpl = tpl.parent;
        const markup = !!tpl && ts.isTaggedTemplateExpression(tpl.parent);
        look(f, s.getLineAndCharacterOfPosition(n.getStart(s)).line + 1, t, !ts.isStringLiteral(n) && markup);
      }
      ts.forEachChild(n, walk);
    })(s);
  }
  readFileSync(path.join(out, 'ajustes/template.html'), 'utf8')
    .split('\n')
    .forEach((l, i) => look('ajustes/template.html', i + 1, l, true));
  for (const u of unexplained) problems.push('texto con datos sin razón en fork/textos.json: ' + u);
  for (const t of Object.keys(reasons))
    if (t !== '_' && !seen.has(t)) problems.push('fork/textos.json tiene un texto que ya no está: «' + t + '»');
}

// ===== 8. Boot in Chromium: without a world (as in CI) and with the mockup's world =====
let booted = null;
if (!process.argv.includes('--no-boot') && !problems.length) {
  booted = {};
  const { createRequire } = await import('node:module');
  const require = createRequire(path.join(root, 'package.json'));
  const { chromium } = require('playwright');
  const local = {
    'react.production.min.js': path.join(root, 'node_modules/react/umd/react.production.min.js'),
    'react-dom.production.min.js': path.join(root, 'node_modules/react-dom/umd/react-dom.production.min.js'),
    'htm.umd.js': path.join(root, 'node_modules/htm/dist/htm.umd.js'),
  };
  const mainAt = html.indexOf(MAIN0);
  const pageFor = code =>
    html.slice(0, mainAt) +
    `\n${code.replace(/^export /m, '')}\nconst caught = (window.__hmCaught = []);\nstart({ React, ReactDOM, htm, document, window, location, history, localStorage: window.localStorage, lang: 'es', onError: (id, e) => caught.push(id + ': ' + (e && e.message)) });\n` +
    html.slice(mainAt + MAIN0.length);
  const browser = await chromium.launch();
  try {
    for (const [mode, code] of [
      ['sin mundo', assembled],
      ['mundo v24', substituteWorld(assembled, WORLD)],
    ]) {
      for (const screen of ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes']) {
        const pg = await browser.newPage({ viewport: { width: 1280, height: 860 } });
        const errors = [];
        pg.on('pageerror', e => errors.push(String(e.message || e).slice(0, 200)));
        pg.on(
          'console',
          m =>
            m.type() === 'error' &&
            !/ERR_FAILED|net::|Failed to load resource/.test(m.text()) &&
            errors.push(m.text().slice(0, 200)),
        );
        const page = pageFor(code);
        await pg.route('**/*', route => {
          const url = route.request().url();
          if (url.startsWith('http://maqueta.test/'))
            return route.fulfill({ contentType: 'text/html; charset=utf-8', body: page });
          const f = Object.keys(local).find(k => url.endsWith(k));
          if (f) return route.fulfill({ path: local[f], contentType: 'application/javascript' });
          return route.abort();
        });
        await pg.goto('http://maqueta.test/#' + screen, { waitUntil: 'load' });
        await pg.waitForTimeout(300);
        const r = await pg.evaluate(
          dead => ({
            kids: (document.querySelector('#root') || { children: [] }).children.length,
            caught: window.__hmCaught || [],
            // the mockup's own frame around #root still has its notes and edit band: only the program's part counts
            dead: [...(document.querySelector('#root')?.querySelectorAll(dead) || [])]
              .map(e => e.className)
              .slice(0, 3),
          }),
          DEAD_DOM,
        );
        booted[mode + ' · ' + screen] = { ...r, errors };
        if (!r.kids || r.caught.length || errors.length)
          problems.push(`no arranca (${mode}, ${screen}): ${r.kids} hijos; ${[...r.caught, ...errors].join(' · ')}`);
        if (r.dead.length) problems.push(`clase de lo que salió (${mode}, ${screen}): ${r.dead.join(' · ')}`);
        await pg.close();
      }
    }
  } finally {
    await browser.close();
  }
}

// ===== 9. Report =====
const kb = t => Math.round(t.length / 1024);
const report = {
  iterations,
  hung,
  pieces: pieceText.size,
  files: Object.fromEntries(fileNames.map(f => [f, kb(files[f].join('\n\n'))])),
  worldKeys: Object.keys(WORLD).length,
  productLists: PRODUCT_LISTS,
  edits: log,
  boot: booted,
  problems,
};
writeFileSync(path.join(work, 'fork/ui-fork.json'), JSON.stringify(report, null, 1));
console.log(
  `piezas ${pieceText.size} · archivos ${fileNames.map(f => f + ' ' + kb(files[f].join('\n\n')) + ' KB').join(', ')}`,
);
console.log(
  `vueltas ${iterations} · colgado ${hung.length} (${hung.map(h => h.name).join(', ')}) · claves del mundo ${Object.keys(WORLD).length} · listas de producto ${PRODUCT_LISTS.length}`,
);
if (booted)
  console.log(
    'arranque: ' +
      Object.entries(booted)
        .map(([k, r]) => k + ' ' + r.kids + (r.caught.length || r.errors.length ? ' ✗' : ' ✓'))
        .join(' · '),
  );
for (const p of problems) console.log('  PROBLEMA ' + p);
if (problems.length) process.exit(1);
