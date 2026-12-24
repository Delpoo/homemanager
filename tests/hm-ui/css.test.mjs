import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rewriteCss, parseBlocks, splitSelectors, panelVw, panelFixed } from '../../scripts/hm-ui-css.mjs';

// The stylesheet's rewrite for the panel's shadow root (PLAN §4.3).
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const rule = (css, sel) => {
  const m = css.split('\n').find(l => l.startsWith(sel + ' {'));
  return m ?? null;
};

test(':root becomes :host, and the dark theme is the host’s attribute, never the system’s', () => {
  const { css } = rewriteCss(
    ':root { --bg: #fff; }\n@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #000; } .x { color: red; } }\n:root[data-theme="dark"] { --bg: #000; }\n:root[data-theme="dark"] .y { color: blue; }',
  );
  assert.ok(rule(css, ':host'));
  assert.equal(css.split('\n').filter(l => l.startsWith(':host([data-theme="dark"]) {')).length, 2);
  assert.ok(rule(css, ':host([data-theme="dark"]) .x'));
  assert.ok(rule(css, ':host([data-theme="dark"]) .y'));
  assert.doesNotMatch(css, /prefers-color-scheme|:root/);
});

test('the theme tests are read with either quote, and one it does not know stops the build', () => {
  // the stylesheet is formatted with single quotes: a theme test left over landed on every element and
  // painted the whole panel dark, also the parts the mockup keeps light (Settings, the symbols)
  const { css } = rewriteCss(
    "@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { --bg: #000; } }\n:root[data-theme='dark'] .y { color: blue; }",
  );
  assert.equal(css.split('\n').filter(l => l.startsWith(':host([data-theme="dark"]) {')).length, 1);
  assert.ok(rule(css, ':host([data-theme="dark"]) .y'));
  assert.doesNotMatch(css, /:not\(\[data-theme/);
  assert.throws(() => rewriteCss('.a[data-theme="dark"] { x: 1; }'), /theme test/);
  // the real stylesheet: its only theme tests are the host's
  const real = rewriteCss(readFileSync(path.join(root, 'src/hm-ui/styles.css'), 'utf8')).css;
  assert.deepEqual([...new Set(real.match(/[^\s,{}]*data-theme[^\s,{}]*/g))], [':host([data-theme="dark"])']);
});

test('html and body become .hm-doc; classes that end in -body stay', () => {
  const { css } = rewriteCss(
    'html, body { height: 100%; }\nbody > svg { x: 1; }\n.sym-body > svg { y: 1; }\n[data-body] { z: 1; }',
  );
  assert.ok(rule(css, '.hm-doc, .hm-doc'));
  assert.ok(rule(css, '.hm-doc > svg'));
  assert.ok(rule(css, '.sym-body > svg'));
  assert.ok(rule(css, '[data-body]'));
});

test('max-width and min-width queries test the panel’s width on .hm-doc', () => {
  const { css, thresholds } = rewriteCss(
    '@media (max-width: 650px) { html, body { height: auto; } .app { flex: none; } :root { --x: 1; } }\n@media (max-width: 900px) { @media (max-width: 760px) { .a { b: c; } } }\n@media (min-width: 1200px) { .w { d: e; } }',
  );
  assert.deepEqual(thresholds, [650, 760, 900, 1200]);
  assert.ok(rule(css, '.hm-doc[data-maxw~="650"], .hm-doc[data-maxw~="650"]'));
  assert.ok(rule(css, '.hm-doc[data-maxw~="650"] .app'));
  assert.ok(rule(css, '.hm-doc[data-maxw~="650"]'), ':root inside a width query moves down to .hm-doc');
  assert.ok(rule(css, '.hm-doc[data-maxw~="900"][data-maxw~="760"] .a'));
  assert.ok(rule(css, '.hm-doc:not([data-maxw~="1200"]) .w'));
  assert.doesNotMatch(css, /@media/);
});

test('a dark rule inside a width query keeps both conditions', () => {
  const { css } = rewriteCss('@media (prefers-color-scheme: dark) { @media (max-width: 650px) { .a { b: c; } } }');
  assert.ok(rule(css, ':host([data-theme="dark"]) .hm-doc[data-maxw~="650"] .a'));
});

test('vw is 1 % of the panel; vh and other media queries stay', () => {
  assert.equal(
    panelVw('max-width: 42vw; width: calc(100vw - 24px); height: 66vh'),
    'max-width: calc(var(--hm-vw) * 42); width: calc(calc(var(--hm-vw) * 100) - 24px); height: 66vh',
  );
  const { css } = rewriteCss(
    '@media (prefers-reduced-motion: reduce) { .a { animation: none; } }\n@container (max-width: 150px) { .b { display: none; } }',
  );
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\n\.a \{/);
  assert.match(css, /@container \(max-width: 150px\) \{\n\.b \{/);
});

test('a fixed box is placed on the panel: inset 0 covers it, left in % is the panel’s', () => {
  const nl = lines => lines.join(String.fromCharCode(10));
  assert.equal(
    panelFixed(nl(['', '  position: fixed;', '  inset: 0;', '  z-index: 60;', ''])),
    nl(['', '  position: fixed;', '  inset: var(--hm-y, 0px) 0 0 var(--hm-x, 0px);', '  z-index: 60;', '']),
  );
  assert.equal(
    panelFixed('position: fixed; left: 50%; bottom: 24px'),
    'position: fixed; left: calc(var(--hm-x, 0px) + var(--hm-vw) * 50); bottom: 24px',
  );
  // only fixed boxes: an absolute one is placed on its parent
  assert.equal(panelFixed('position: absolute; inset: 0; left: 50%'), 'position: absolute; inset: 0; left: 50%');
  assert.throws(() => panelFixed('position: fixed; top: 40%'));
  const { css } = rewriteCss(readFileSync(path.join(root, 'src/hm-ui/styles.css'), 'utf8'));
  for (const sel of ['.ptoast', '.dlg19-back']) {
    const at = css.indexOf(String.fromCharCode(10) + sel + ' {');
    assert.ok(at >= 0, sel);
    assert.match(css.slice(at, css.indexOf('}', at)), /--hm-x/, sel);
  }
});

test('[hidden] and img are added; strings with braces do not break the blocks', () => {
  const { css } = rewriteCss('.q::after { content: "{"; }');
  assert.match(css, /^\[hidden\] \{display: none !important\}\nimg \{max-width: 100%\}/);
  assert.equal(parseBlocks('.q::after { content: "{"; } .r { a: b; }').length, 2);
  assert.deepEqual(splitSelectors(':is(.a, .b) .c, .d'), [':is(.a, .b) .c', '.d']);
});

test('what it cannot rewrite, it refuses', () => {
  assert.throws(() => rewriteCss('/* x */ .a { b: c; }'));
  assert.throws(() => rewriteCss('@media (max-width: 600px) and (orientation: portrait) { .a { b: c; } }'));
  assert.throws(() => rewriteCss('@page { margin: 0; }'));
});

test('the interface’s stylesheet rewrites whole', () => {
  const { css, thresholds } = rewriteCss(readFileSync(path.join(root, 'src/hm-ui/styles.css'), 'utf8'));
  for (const n of [650, 760, 900]) assert.ok(thresholds.includes(n), n);
  assert.doesNotMatch(css, /@media[^{]*(max|min)-width|prefers-color-scheme|:root\b/);
  assert.doesNotMatch(css, /(^|[^\w.-])\d*\.?\d+vw\b/);
  assert.doesNotMatch(css, /(^|[\s,>+~(])(html|body)(?=$|[\s,.:#[>+~)])/m);
  assert.match(css, /--hm-vw/);
});
