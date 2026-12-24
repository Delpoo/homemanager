import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';

// The store of drafts alone (src/hm-ui/host/drafts.ts) over a real IndexedDB. In both projects it is the test build's
// helper: no screen uses it yet, so this does not show that the panel keeps or saves anything.
const draft = (homeId, name) => ({ homeId, at: 1, revision: 3, base: { name: 'Before' }, document: { name } });

test('a draft survives a reload, one per user and home, and goes away when removed', async ({ page }) => {
  const run = (user, action, value) =>
    page.evaluate(
      async ([u, a, v]) => {
        const { browserDrafts } = await import('/.work/hm-ui/test-entry.js');
        return (await browserDrafts(u)[a](v)) ?? null;
      },
      [user, action, value],
    );
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  expect(await run('ana', 'read', 'home-1')).toBeNull();
  await run('ana', 'write', draft('home-1', 'One'));
  await run('ana', 'write', draft('home-2', 'Two'));
  await run('luis', 'write', draft('home-1', 'Of another user'));
  await run('ana', 'write', draft('home-1', 'One, later'));
  await page.reload();
  expect(await run('ana', 'read', 'home-1')).toEqual(draft('home-1', 'One, later'));
  expect(await run('luis', 'read', 'home-1')).toEqual(draft('home-1', 'Of another user'));
  await run('ana', 'remove', 'home-1');
  await run('ana', 'remove', 'home-1');
  expect(await run('ana', 'read', 'home-1')).toBeNull();
  expect(await run('ana', 'read', 'home-2')).toEqual(draft('home-2', 'Two'));
  expect(await run('luis', 'read', 'home-1')).not.toBeNull();
});

test('without IndexedDB every use rejects, which the session takes as «no drafts»', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  const out = await page.evaluate(async () => {
    const { browserDrafts } = await import('/.work/hm-ui/test-entry.js');
    indexedDB.open = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    const store = browserDrafts('ana');
    const fails = p =>
      p.then(
        () => false,
        () => true,
      );
    return [await fails(store.read('h')), await fails(store.write({ homeId: 'h' })), await fails(store.remove('h'))];
  });
  expect(out).toEqual([true, true, true]);
});
