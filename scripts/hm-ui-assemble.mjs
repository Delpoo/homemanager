// Joins the interface source (src/hm-ui) into one module: `export function start(env)`, the app's interface.
// Used by the build (scripts/build.mjs) and by the tests; the private comparison build passes a world, whose
// expressions go back in place of each W('key', empty) read.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

/** Names the module's preamble declares for the parts. */
export const PREAMBLE_NAMES = [
  'env',
  'React',
  'ReactDOM',
  'htm',
  'document',
  'window',
  'location',
  'history',
  'localStorage',
  'W',
  'AJUSTES_HTML',
];

export function readParts(root) {
  const dir = path.join(root, 'src/hm-ui');
  const names = JSON.parse(readFileSync(path.join(dir, 'parts/index.json'), 'utf8'));
  return {
    names,
    parts: names.map(f => readFileSync(path.join(dir, 'parts', f + '.js'), 'utf8')),
    settings: readFileSync(path.join(dir, 'ajustes/settings.js'), 'utf8'),
    template: readFileSync(path.join(dir, 'ajustes/template.html'), 'utf8'),
  };
}

export function assemble({ root, world } = {}) {
  const { parts, settings, template } = readParts(root);
  const text = `export function start(env) {
const { React, ReactDOM, htm, document, window, location, history, localStorage } = env;
const W = (key, empty) => empty;
const AJUSTES_HTML = ${JSON.stringify(template)};
${parts.join('\n')}
${settings}
return HM_API;
}
`;
  return world ? substituteWorld(text, world) : text;
}

/** Puts each world expression in place of its W('key', empty) read. */
export function substituteWorld(text, world) {
  const sf = ts.createSourceFile('hm.js', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const edits = [];
  (function walk(n) {
    if (
      ts.isCallExpression(n) &&
      ts.isIdentifier(n.expression) &&
      n.expression.text === 'W' &&
      n.arguments[0] &&
      ts.isStringLiteral(n.arguments[0])
    ) {
      const key = n.arguments[0].text;
      if (!(key in world)) throw new Error('the world has no ' + key);
      edits.push([n.getStart(sf), n.end, '(' + world[key] + ')']);
      return;
    }
    ts.forEachChild(n, walk);
  })(sf);
  let out = text;
  for (const [a, b, rep] of edits.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + rep + out.slice(b);
  return out;
}
