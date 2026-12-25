import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Optional local transport for the same browser suites and fictional fixtures.
 * It changes no assertions or HA mocks; useful when localhost sockets are blocked.
 *
 * `cardBuild`: the fixture pages load the card through tests/browser/fixtures/harness.js. By default they get the card
 * as published (dist/homemanager.js, minified, without the previous sidebar panel). A test file that still needs the
 * previous panel or its RF page says `test.use({ cardBuild: 'old-panel' })` and gets the test build that keeps them
 * (.work/hm-ui/card-old-panel.js, scripts/build.mjs) until stage 7 removes them.
 *
 * `panelBuild`: the sidebar panel's pages (tests/browser/fixtures/hm-ui-harness.js) load the test build of the panel
 * (.work/hm-ui/test-entry.js, not minified). With 'published' they get the panel as published instead
 * (dist/homemanager-app.js, minified), plus the test build's small helpers (maxwOf, prefixedStorage, the drafts,
 * MAXW); the Playwright project «published panel» runs the panel's tests that way. A helper comes from the test build in
 * both projects: a test that only uses one says nothing about the published panel. */
const PUBLISHED_PANEL = `// The sidebar panel as published, with the test build's helpers (tests/browser/local-test.mjs, panelBuild)
import '/dist/homemanager-app.js';
export const HomeManagerPanel = customElements.get('homemanager-app');
export { maxwOf, prefixedStorage, browserDesignDrafts, browserDrafts, MAXW } from '/.work/hm-ui/test-entry.js?helpers';
`;
export const test = base.extend({
  cardBuild: ['published', { option: true }],
  panelBuild: ['test', { option: true }],
  page: async ({ page, cardBuild, panelBuild }, use, testInfo) => {
    if (process.env.HM_TEST_IN_PROCESS === '1') {
      const root = process.cwd();
      await page.route('**/*', async route => {
        const relative = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
        const file = path.resolve(root, relative);
        if (
          !file.startsWith(root + path.sep) ||
          !/^(tests\/browser\/fixtures\/|dist\/|\.work\/|docs\/vision-mockup\.html$|docs\/rediseno\/|src\/ha\/[a-z-]+\.mjs$)/.test(
            relative,
          )
        )
          return route.abort();
        try {
          await route.fulfill({
            status: 200,
            contentType:
              {
                '.html': 'text/html',
                '.js': 'text/javascript',
                '.mjs': 'text/javascript',
                '.json': 'application/json',
                '.svg': 'image/svg+xml',
              }[path.extname(file)] ?? 'application/octet-stream',
            body: await readFile(file),
          });
        } catch {
          await route.fulfill({ status: 404, body: 'Missing fictional test fixture' });
        }
      });
    }
    if (cardBuild === 'published') {
      const root = process.cwd();
      // Registered last, so it wins over the local transport above.
      await page.route(/\/\.work\/hm-ui\/card-old-panel\.js(\?.*)?$/, async route =>
        route.fulfill({
          status: 200,
          contentType: 'text/javascript',
          body: await readFile(path.join(root, 'dist/homemanager.js')),
        }),
      );
    } else if (cardBuild !== 'old-panel') throw new Error('cardBuild: published or old-panel');
    if (panelBuild === 'published')
      await page.route(/\/\.work\/hm-ui\/test-entry\.js$/, route =>
        route.fulfill({ status: 200, contentType: 'text/javascript', body: PUBLISHED_PANEL }),
      );
    else if (panelBuild !== 'test') throw new Error('panelBuild: test or published');
    // Playwright says «Execution context was destroyed, most likely because of a navigation» of other errors too: a test
    // that fails tells where its page really went.
    const went = [];
    page.on('framenavigated', frame => frame === page.mainFrame() && went.push(frame.url()));
    await use(page);
    if (testInfo.status !== testInfo.expectedStatus) console.log(`The page went to: ${went.join(' → ') || 'nowhere'}`);
  },
});
export { expect };
