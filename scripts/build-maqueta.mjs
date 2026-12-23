// The maqueta v25 (PLAN §1.4, §4.1): the program's own interface (src/hm-ui) with the invented demo home
// (tests/fixtures/world-demo.json, its Home Assistant and its plan images), as one page that opens from a file: the
// bundle, the stylesheet, the fonts, the home and its images inside. Fixing the mockup and fixing the program are the
// same thing from here on. The page plays Home Assistant around the panel: its sidebar, its language and its theme.
//   npm run build:maqueta  →  .work/maqueta-v25/maqueta-v25.html   (?lang=es · ?dark=1 · ?narrow=1)
// The interface receives the home as env.world (mountOptions.world); until the host passes it on (stage 2, line N1)
// the page shows an empty home.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { assemble } from './hm-ui-assemble.mjs';
import { rewriteCss } from './hm-ui-css.mjs';
import { demoWorld } from '../tests/hm-ui/demo-world.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, '.work/maqueta-v25/maqueta-v25.html');

const hmUi = {
  name: 'hm-ui',
  setup(b) {
    b.onResolve({ filter: /^hm-ui:app$/ }, () => ({ path: 'app', namespace: 'hm-ui' }));
    b.onLoad({ filter: /.*/, namespace: 'hm-ui' }, () => {
      const dir = path.join(root, 'src/hm-ui');
      const { css, thresholds } = rewriteCss(readFileSync(path.join(dir, 'styles.css'), 'utf8'));
      const frame = readFileSync(path.join(dir, 'frame.html'), 'utf8').trim();
      return {
        contents: `${assemble({ root })}export const CSS = ${JSON.stringify(css)};
export const FRAME = ${JSON.stringify(frame)};
export const MAXW = ${JSON.stringify(thresholds)};
`,
        loader: 'js',
        resolveDir: root,
      };
    });
  },
};

// A classic script, not a module: a page opened from a file cannot import modules.
const result = await build({
  absWorkingDir: root,
  entryPoints: ['src/hm-ui/host/test-entry.ts'],
  plugins: [hmUi],
  bundle: true,
  format: 'iife',
  globalName: 'HMApp',
  target: 'es2022',
  write: false,
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl' },
  legalComments: 'none',
  charset: 'utf8',
  logLevel: 'warning',
});
const bundle = result.outputFiles[0].text;
const world = JSON.stringify(demoWorld());
for (const [name, text] of [
  ['bundle', bundle],
  ['world', world],
])
  if (/<\/script/i.test(text)) throw new Error(`the ${name} would close its <script>`);

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>HomeManager · maqueta v25</title>
<link rel="icon" href="data:,">
<style>
html,body{margin:0;height:100%}
body{display:flex;font-family:Roboto,system-ui,sans-serif;background:#fafafa}
#bar{width:256px;flex:none;background:#e1e4e8}
body.narrow #bar{display:none}
body.dark{background:#111}
body.dark #bar{background:#1c1c1c}
#slot{flex:1;min-width:0;display:flex;flex-direction:column}
#slot>*{flex:1;min-height:0}
</style>
</head>
<body>
<div id="bar"></div>
<div id="slot"></div>
<script>${bundle}</script>
<script>
(() => {
  const q = new URLSearchParams(location.search);
  const lang = q.get('lang') === 'es' ? 'es' : 'en';
  const dark = q.get('dark') === '1';
  const narrow = q.get('narrow') === '1' || innerWidth < 870;
  document.documentElement.lang = lang;
  document.body.classList.toggle('dark', dark);
  document.body.classList.toggle('narrow', narrow);
  const world = ${world};
  class Maqueta extends HMApp.HomeManagerPanel {
    constructor() {
      super();
      this.mountOptions = { world };
    }
  }
  customElements.define('homemanager-maqueta', Maqueta);
  const el = document.createElement('homemanager-maqueta');
  document.getElementById('slot').append(el);
  el.hass = { language: lang, locale: { language: lang }, themes: { darkMode: dark }, user: { id: 'maqueta' } };
  el.narrow = narrow;
  window.hm = { el, api: () => el.mounted && el.mounted.api, world };
})();
</script>
</body>
</html>
`;
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, page);
console.log(path.relative(root, out), Math.round(page.length / 1024) + ' KB');
