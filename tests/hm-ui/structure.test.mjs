import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { assemble, PREAMBLE_NAMES } from '../../scripts/hm-ui-assemble.mjs';

// What the one-time fork of stage 1 (PLAN §1.2, §4.1) checked on the interface it wrote, kept as tests now that
// src/hm-ui is edited by hand: no broken reference, no button to a view that left, no rule or class of what left,
// every ‹ or × says what it closes (so Back can close it, HM_API.back), each question bar's first button closes it
// doing nothing, and the Ajustes template only names keys its code gives.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const code = assemble({ root });
const tpl = readFileSync(path.join(root, 'src/hm-ui/ajustes/template.html'), 'utf8');
const settings = readFileSync(path.join(root, 'src/hm-ui/ajustes/settings.js'), 'utf8');
const css = readFileSync(path.join(root, 'src/hm-ui/styles.css'), 'utf8');

// the page's own names the interface reads (the bridge gives document, window, location… as PREAMBLE_NAMES)
const GLOBALS = new Set(
  'Array Boolean CustomEvent Date Element Infinity JSON Math MutationObserver Number Object ResizeObserver String clearInterval clearTimeout getComputedStyle innerHeight innerWidth isNaN parseInt requestAnimationFrame setInterval setTimeout structuredClone'.split(
    ' ',
  ),
);

test('every name the interface reads is declared, a name of the bridge, or one of the page’s known globals', () => {
  const s = ts.createSourceFile('hm.js', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const host = {
    getSourceFile: n => (n === 'hm.js' ? s : undefined),
    writeFile() {},
    getDefaultLibFileName: () => 'lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: f => f,
    getCurrentDirectory: () => '',
    getNewLine: () => '\n',
    fileExists: f => f === 'hm.js',
    readFile: () => code,
    directoryExists: () => true,
    getDirectories: () => [],
  };
  const p = ts.createProgram(
    ['hm.js'],
    { allowJs: true, checkJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.ES2022 },
    host,
  );
  const problems = [];
  for (const d of [...p.getSyntacticDiagnostics(s), ...p.getSemanticDiagnostics(s)]) {
    const name = code.slice(d.start, d.start + d.length);
    if (d.code < 2000) problems.push('syntax: ' + ts.flattenDiagnosticMessageText(d.messageText, ' '));
    else if ([2304, 2552].includes(d.code) && !GLOBALS.has(name) && !PREAMBLE_NAMES.includes(name))
      problems.push('broken reference: ' + name);
    else if ([2448, 2454].includes(d.code)) problems.push('used before its declaration: ' + name);
  }
  assert.deepEqual(problems, []);
});

test('no button goes to a view of Controles that left (rset, rha, absolute, timers, emitters)', () => {
  const gone = ['absolute', 'timers', 'emitters', 'rha', 'rset'];
  const hits = [
    ...[...code.matchAll(/go2\('(\w+)'/g)].filter(m => gone.includes(m[1])),
    ...[...code.matchAll(/cpview: [^,}]*'(\w+)'/g)].filter(m => gone.includes(m[1])),
  ].map(m => m[0]);
  assert.deepEqual(hits, []);
});

test('no class of what left (Tu casa, the review bar, the notes, the edit band, the kind bar) is drawn or styled', () => {
  const DEAD = ['casa', 'notes', 'editband', 'review', 'rv-title', 'rv-btn', 'langs', 'kindbar', 'screens'];
  const used = [code, settings, tpl].join('\n');
  for (const c of DEAD) {
    assert.ok(
      !new RegExp(
        `(?:class(?:Name)?\\s*=\\s*|classList\\.(?:add|toggle|replace)\\(\\s*)(?:\\\\?"[^"\\\\]*|'[^']*|\`[^\`]*|\\$\\{[^}]*)(?<![\\w-])${c}(?![\\w-])`,
      ).test(used),
      `the interface uses .${c}`,
    );
    assert.ok(!new RegExp(`\\.${c}(?![\\w-])`).test(css), `styles.css keeps a rule for .${c}`);
  }
});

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

// Every ‹ or × is one of four: the screen's own (navBack), a view's own (data-hm-back), the × of something that says
// it is open (aria-expanded), or one of these, which close no view; each must match exactly that many buttons, so a
// new button that only looks like one of them fails here. «near:» looks in what comes just before the button.
const NOT_A_VIEW = [
  ["onClick=${onClose} aria-label=${T('Cerrar', 'Close')}", 'the × of a help box: its «?» says aria-expanded', 1],
  ['onClick=${() => setLast(null)}', 'the «Sent» line under a control: it covers nothing', 1],
  ['onClick=${() => setLearn(null)}', 'stops learning a button: an action', 1],
  ['onClick=${() => leaveEdit19()}', 'the × of the Ficha itself, as its ‹: leaves the screen', 1],
  ['near:className="smap-h"', 'the symbol’s parts: no button opens them in the v24 mockup (s.map)', 1],
  ["title=${T('Quitar", 'removes a row', 6],
  ['seq: x.seq.filter((q, j) => j !== i)', 'removes a step of a sequence', 1],
  ["title=${T('No es ese', 'Not that one')}", 'an answer', 1],
  ["title=${T('Cancelar temporizador', 'Cancel timer')}", 'an action in Home Assistant', 1],
  ["title=${T('Que tenga su propio panel', 'Give it its own panel')}", 'an action', 1],
  [
    "title=${T('Cancelar', 'Cancel')} aria-label=${T('Cancelar', 'Cancel')}",
    'stops learning or cancels a timer of Paneles: actions',
    2,
  ],
  ['class="tc-x"', 'the × of the guide: HM_API.opened closes it by its class', 1],
  ['onClick=${() => setMin(!min)}', 'folds the list of spaces of Uso in place', 1],
];

test('every ‹ or × says what it closes: navBack, data-hm-back, aria-expanded, or one of the few that close no view', () => {
  const problems = [];
  const closers = [];
  const closeNames = [...code.matchAll(/\bconst\s+(\w+)\s*=\s*['"](?:chevLeft|close)['"]/g)].map(m => m[1]);
  const closeIn = new RegExp(`'(?:chevLeft|close)'${closeNames.map(n => `|\\b${n}\\b`).join('')}`);
  for (const m of code.matchAll(/<\$\{Ic\} n="(chevLeft|close)"/g)) closers.push(m.index);
  for (const m of code.matchAll(/<\$\{Ic\} n=\$\{/g)) if (closeIn.test(tagAt(code, m.index))) closers.push(m.index);
  for (const m of code.matchAll(/>\s*[‹×]/g)) closers.push(m.index + 1);
  for (const m of code.matchAll(/\b(?:T|L19)\(\s*['"`][‹×]/g)) closers.push(m.index);
  const counts = new Map();
  for (const at of closers.sort((a, b) => a - b)) {
    const b = code.lastIndexOf('<button', at);
    const r = code.lastIndexOf('role="button"', at);
    const start = r > b ? code.lastIndexOf('<', r) : b;
    const tag = start < 0 ? '' : tagAt(code, start);
    const name = start < 0 ? '' : tag.match(/^<([\w$]+)/)[1];
    const between = start < 0 ? '' : code.slice(start + tag.length, at);
    if (
      start < 0 ||
      start + tag.length > at ||
      between.includes('</' + name) ||
      (name === 'button' && between.includes('</button>'))
    ) {
      problems.push('a ‹ or × outside a button: ' + code.slice(Math.max(0, at - 120), at + 30).replace(/\s+/g, ' '));
      continue;
    }
    if (/data-hm-back|navBack\(|aria-expanded=/.test(tag)) continue;
    const near = code.slice(Math.max(0, start - 600), start);
    const hit = NOT_A_VIEW.filter(([s]) => (s.startsWith('near:') ? near.includes(s.slice(5)) : tag.includes(s)));
    for (const [s] of hit) counts.set(s, (counts.get(s) || 0) + 1);
    if (!hit.length)
      problems.push('a ‹ or × that does not say what it closes: ' + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  for (const [s, , n] of NOT_A_VIEW)
    if ((counts.get(s) || 0) !== n) problems.push(`NOT_A_VIEW «${s}» is ${counts.get(s) || 0} buttons, not ${n}`);
  for (const m of tpl.matchAll(/\{\{ I\.(back|close) \}\}|>\s*[‹×]/g)) {
    const tag = tpl.slice(tpl.lastIndexOf('<button', m.index), m.index);
    if (!/data-hm-back|\{\{ (closePanel|clearToast) \}\}/.test(tag))
      problems.push('a ‹ or × of Ajustes that does not say what it closes: ' + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  assert.deepEqual(problems, []);
});

test('every «?» says whether its help is open, and every mark sits in the tag of the button it marks', () => {
  const problems = [];
  for (const m of code.matchAll(/<button\b/g)) {
    const tag = tagAt(code, m.index);
    if (/className=(?:"hq[ "]|\$\{cx\('hq')/.test(tag) && !tag.includes('aria-expanded'))
      problems.push('a «?» that does not say whether its help is open: ' + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  for (const m of code.matchAll(/\s(data-nav|data-hm-back|aria-expanded|ref)=/g)) {
    let start = -1;
    for (const o of code.slice(0, m.index).matchAll(/<[A-Za-z$]/g)) start = o.index;
    const tag = start < 0 ? '' : tagAt(code, start);
    if (start < 0 || start + tag.length <= m.index)
      problems.push(
        `a ${m[1]} outside its tag: ` + code.slice(Math.max(0, m.index - 80), m.index + 60).replace(/\s+/g, ' '),
      );
    else if (m[1] !== 'ref' && !/^<button\b/.test(tag) && !tag.includes('role="button"'))
      problems.push(`a ${m[1]} in a tag that is not a button: ` + tag.replace(/\s+/g, ' ').slice(0, 160));
  }
  assert.deepEqual(problems, []);
});

test('the first button of each question bar is the one that closes it doing nothing (Back presses it)', () => {
  for (const [bar, closes] of [
    ['confirm', 'onClick=${onNo}'],
    ['leavebar', 'onClick=${() => set({ dleave: null })}'],
  ]) {
    const at = [...code.matchAll(new RegExp(`className="${bar}"`, 'g'))];
    assert.ok(at.length, `no «${bar}» bar: did its name change? (Back closes it by it)`);
    for (const m of at) {
      const b = code.indexOf('<button', m.index);
      assert.ok(tagAt(code, b).includes(closes), `the first button of a «${bar}» bar: ${tagAt(code, b).slice(0, 160)}`);
    }
  }
});

test('the Ajustes template names only keys its code gives', () => {
  const s = ts.createSourceFile('aj.js', settings, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let rv = null,
    ret = null;
  ts.forEachChild(s, function f(n) {
    if (ts.isMethodDeclaration(n) && n.name.getText(s) === 'renderVals') rv = n;
    else ts.forEachChild(n, f);
  });
  assert.ok(rv, 'renderVals');
  ts.forEachChild(rv.body, function f(n) {
    if (ts.isReturnStatement(n) && n.expression && ts.isObjectLiteralExpression(n.expression)) ret = n.expression;
    else if (!ts.isFunctionLike(n)) ts.forEachChild(n, f);
  });
  const keys = new Set(ret.properties.map(p => p.name && p.name.getText(s)));
  const loopVars = new Set([...tpl.matchAll(/<sc-for [^>]*as="(\w+)"/g)].map(m => m[1]));
  const missing = [...new Set([...tpl.matchAll(/\{\{\s*([A-Za-z_$][\w$]*)/g)].map(m => m[1]))].filter(
    n => !keys.has(n) && !loopVars.has(n) && !['true', 'false', 'null'].includes(n),
  );
  assert.deepEqual(missing, []);
});
