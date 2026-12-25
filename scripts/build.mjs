import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';
import './validate-foundation.mjs';
import { assemble } from './hm-ui-assemble.mjs';
import { rewriteCss } from './hm-ui-css.mjs';
// Single source of truth for the release version (checked against manifest.json by tests).
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const root = fileURLToPath(new URL('../', import.meta.url));
mkdirSync(path.join(root, 'dist'), { recursive: true });
await build({
  absWorkingDir: root,
  entryPoints: ['src/card/index.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: 'dist/homemanager.js',
  define: { __HOMEMANAGER_VERSION__: JSON.stringify(version) },
  minify: true,
  legalComments: 'none',
  // Licences of bundled third-party code travel with the bundle (polygon-clipping, 0.13).
  banner: {
    js: `/*!
${readFileSync(new URL('./third-party-notices.txt', import.meta.url), 'utf8').replaceAll('*/', '* /')}*/`,
  },
  charset: 'utf8',
});
// The sidebar panel: the interface (src/hm-ui) and its bridge to the page (src/hm-ui/host), in a bundle of its own.
// `hm-ui:app` is the interface module, joined from src/hm-ui/parts with its stylesheet rewritten for the shadow root.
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
await build({
  absWorkingDir: root,
  entryPoints: ['src/hm-ui/host/panel.ts'],
  plugins: [hmUi],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: 'dist/homemanager-app.js',
  define: { __HOMEMANAGER_VERSION__: JSON.stringify(version), 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl' },
  minify: true,
  legalComments: 'none',
  banner: {
    js: `/*!
${readFileSync(new URL('./third-party-notices-app.txt', import.meta.url), 'utf8').replaceAll('*/', '* /')}*/`,
  },
  charset: 'utf8',
});
// The bridge with the hooks the tests pass (tests/hm-ui), outside the publication inputs.
await build({
  absWorkingDir: root,
  entryPoints: ['src/hm-ui/host/test-entry.ts'],
  plugins: [hmUi],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: '.work/hm-ui/test-entry.js',
  define: { __HOMEMANAGER_VERSION__: JSON.stringify(version), 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'dataurl' },
  legalComments: 'none',
  charset: 'utf8',
});
// The previous sidebar panel (src/app, with the RF page) left the published card in stage 1. Its browser tests still
// run until the new screens replace each part, on the card with that panel as before (tests/browser/fixtures/harness.js).
await build({
  absWorkingDir: root,
  stdin: { contents: "import './src/card/index.ts';\nimport './src/app/index.ts';\n", resolveDir: root, loader: 'ts' },
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: '.work/hm-ui/card-old-panel.js',
  define: { __HOMEMANAGER_VERSION__: JSON.stringify(version) },
  legalComments: 'none',
  charset: 'utf8',
});
cpSync(path.join(root, 'schemas'), path.join(root, 'dist/schemas'), { recursive: true });
// The companion integration serves the same bundle (custom_components/homemanager/frontend is git-ignored).
mkdirSync(path.join(root, 'custom_components/homemanager/frontend'), { recursive: true });
cpSync(
  path.join(root, 'dist/homemanager.js'),
  path.join(root, 'custom_components/homemanager/frontend/homemanager.js'),
);
cpSync(
  path.join(root, 'dist/homemanager-app.js'),
  path.join(root, 'custom_components/homemanager/frontend/homemanager-app.js'),
);
writeFileSync(
  path.join(root, 'dist/build-status.json'),
  JSON.stringify(
    {
      product: 'HomeManager',
      stage: 'integration',
      frontendBundle: 'homemanager.js',
      integrationPackage: 'homemanager.zip',
      schemaVersion: 2,
      version,
      realHomeAssistantTested: 'disposable local instances 2026.2.3 and 2026.10.4',
      deployed: false,
    },
    null,
    2,
  ) + '\n',
);
// Inspectable test entry points, excluded from publication inputs.
await build({
  absWorkingDir: root,
  entryPoints: [
    'src/card/configuration.ts',
    'src/card/geometry.ts',
    'src/editor/model.ts',
    'src/editor/entity-picker.ts',
    'src/editor/storage.ts',
    'src/editor/index.ts',
    'src/panels/native-panel.ts',
    'src/integration/store.ts',
    'src/app/index.ts',
    'src/panels/controls.ts',
    'src/card/markers.ts',
    'src/rf/layout.ts',
    'src/card/device-controls.ts',
    'src/model/archetype.ts',
    'src/model/category.ts',
    'src/model/modules.ts',
    'src/model/gestures.ts',
    'src/model/visual-rules.ts',
    'src/model/color.ts',
    'src/model/room-shapes.ts',
    'src/model/room-nav.ts',
    'src/model/plan-health.ts',
    'src/model/connect-home.ts',
    'src/model/editor-session.ts',
    'src/model/zone-edit.ts',
    'src/model/names.ts',
    'src/model/device-screen.ts',
    'src/model/now.ts',
    'src/model/now-panel.ts',
    'src/model/plan-views.ts',
    'src/model/device-catalog.ts',
    'src/model/symbol-spec.ts',
    'src/model/indicator.ts',
    'src/model/alerts.ts',
    'src/model/alert-settings.ts',
    'src/model/activity.ts',
    'src/model/plan-import.ts',
    'src/model/control-layout.ts',
    'src/ui/ha-remote.ts',
    'src/model/alert-phone.ts',
    'src/model/remote-templates.ts',
    'src/integration/history.ts',
    'src/model/automations.ts',
    'src/model/learning-progress.ts',
    'src/model/draft-backup.ts',
    'src/model/move-grid.ts',
    'src/model/module-summary.ts',
    'src/model/value-style.ts',
    'src/model/symbol-scale.ts',
    'src/model/device-actions.ts',
    'src/model/home-status.ts',
    'src/model/base-rules.ts',
    'src/editor/storage-section.ts',
    'src/shell/runtime-feed.ts',
    'src/model/polygon.ts',
    'src/maqueta/autos-model.ts',
    'src/hm-ui/adapter/test-entry.ts',
    'src/hm-ui/model/schema.ts',
    'src/hm-ui/model/model.ts',
    'src/hm-ui/model/session.ts',
    'src/hm-ui/model/test-entry.ts',
  ],
  outbase: 'src',
  outdir: '.work',
  bundle: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
});
console.log('Built dist/homemanager.js. No instance configuration or runtime state is embedded.');
