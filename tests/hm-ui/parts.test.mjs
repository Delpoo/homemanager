import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { assemble, PREAMBLE_NAMES, readParts, substituteWorld } from '../../scripts/hm-ui-assemble.mjs';

// The interface's source (src/hm-ui) read as text: it parses, nothing is declared twice or read before its
// declaration at load, no comments are left, and home data only comes in through W('key', empty) (PLAN §4.1).
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const text = assemble({ root });
const sf = ts.createSourceFile('hm.js', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const body = sf.statements[0].body.statements;

test('the parts listed in index.json exist and the module parses', () => {
  const names = JSON.parse(readFileSync(path.join(root, 'src/hm-ui/parts/index.json'), 'utf8'));
  for (const n of names) assert.ok(existsSync(path.join(root, 'src/hm-ui/parts', n + '.js')), n);
  assert.deepEqual(
    sf.parseDiagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')),
    [],
  );
  assert.equal(sf.statements.length, 1);
  assert.ok(ts.isFunctionDeclaration(sf.statements[0]) && sf.statements[0].name.text === 'start');
});

test('no top-level name is declared twice', () => {
  const seen = new Map();
  const names = n => {
    if (ts.isIdentifier(n)) return [n.text];
    if (ts.isObjectBindingPattern(n) || ts.isArrayBindingPattern(n))
      return n.elements.flatMap(e => (ts.isOmittedExpression(e) ? [] : names(e.name)));
    return [];
  };
  const twice = [];
  for (const st of body) {
    const decl = ts.isVariableStatement(st)
      ? st.declarationList.declarations.flatMap(d => names(d.name))
      : (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name
        ? [st.name.text]
        : [];
    for (const n of decl) seen.has(n) ? twice.push(n) : seen.set(n, true);
  }
  assert.deepEqual(twice, []);
});

test('nothing is read before its declaration', () => {
  const host = {
    getSourceFile: n => (n === 'hm.js' ? sf : undefined),
    writeFile() {},
    getDefaultLibFileName: () => 'lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: f => f,
    getCurrentDirectory: () => '',
    getNewLine: () => '\n',
    fileExists: f => f === 'hm.js',
    readFile: () => text,
    directoryExists: () => true,
    getDirectories: () => [],
  };
  const program = ts.createProgram(
    ['hm.js'],
    { allowJs: true, checkJs: true, noLib: true, noResolve: true, target: ts.ScriptTarget.ES2022 },
    host,
  );
  // 2448: block-scoped variable used before its declaration; 2449: class used before its declaration; 2454: used before being assigned
  const early = program.getSemanticDiagnostics(sf).filter(d => [2448, 2449, 2454].includes(d.code));
  assert.deepEqual(
    early.map(d => text.slice(d.start, d.start + d.length)),
    [],
  );
});

test('no comments are left', () => {
  // every token: the comments before it and the ones after it on its line (`catch (x) { /* … */ }`)
  const found = new Set();
  (function walk(n) {
    for (const c of n.getChildren(sf)) {
      if (c.kind < ts.SyntaxKind.FirstNode || c.kind === ts.SyntaxKind.EndOfFileToken)
        for (const r of [
          ...(ts.getLeadingCommentRanges(text, c.getFullStart()) || []),
          ...(ts.getTrailingCommentRanges(text, c.end) || []),
        ])
          found.add(r.pos);
      else walk(c);
    }
  })(sf);
  assert.equal(
    found.size,
    0,
    [...found]
      .slice(0, 5)
      .map(p => text.slice(p, p + 60))
      .join(' · '),
  );
  const { template } = readParts(root);
  assert.doesNotMatch(template, /<!--/);
});

test('home data comes in only through W, with a written key and an empty value', () => {
  const bad = [];
  const keys = new Set();
  (function walk(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'W') {
      const [k, empty] = n.arguments;
      if (n.arguments.length !== 2 || !ts.isStringLiteral(k)) bad.push(n.getText(sf).slice(0, 80));
      else keys.add(k.text);
      if (empty && /\bW\(/.test(empty.getText(sf))) bad.push('nested: ' + n.getText(sf).slice(0, 80));
    }
    ts.forEachChild(n, walk);
  })(sf);
  assert.deepEqual(bad, []);
  // stage 2 moves the home itself to the model (env.world): what stays in W is for the later stages, and gets less
  assert.ok(keys.size > 50, 'the W reads that stay: ' + keys.size);
  // a key names a place in the code, never a home's data
  for (const k of keys) assert.match(k, /^[A-Za-z][\w]*(\.[\w-]+)*$/, k);
  // a world puts its value in place of each read
  const world = Object.fromEntries([...keys].map(k => [k, 'null']));
  assert.doesNotMatch(substituteWorld(text, world), /\bW\('/);
});

test('the preamble declares the names the parts use from the page', () => {
  for (const n of PREAMBLE_NAMES) assert.match(text.slice(0, 600), new RegExp('\\b' + n + '\\b'), n);
});
