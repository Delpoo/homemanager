import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Optional local transport for the same browser suites and fictional fixtures.
 * It changes no assertions or HA mocks; useful when localhost sockets are blocked.
 *
 * `cardBuild`: the fixture pages load the card through tests/browser/fixtures/harness.js. By default they get the card
 * as published (dist/homemanager.js, minified, without the previous sidebar panel). A test file that still needs the
 * previous panel or its RF page says `test.use({ cardBuild: 'old-panel' })` and gets the test build that keeps them
 * (.work/hm-ui/card-old-panel.js, scripts/build.mjs) until stage 7 removes them. */
export const test = base.extend({
  cardBuild: ['published', { option: true }],
  page: async ({ page, cardBuild }, use) => {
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
    await use(page);
  },
});
export { expect };
