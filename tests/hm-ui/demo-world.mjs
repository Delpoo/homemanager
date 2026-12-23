// The invented demo home as the interface receives it (env.world): the home document, its Home Assistant, and the
// address of each image its backgrounds name. Used by tests/hm-ui/demo.browser.spec.mjs and scripts/build-maqueta.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

/** `{ home, ha, images }`: `images` maps each image's sha256 to a data: address. */
export function demoWorld() {
  const home = JSON.parse(readFileSync(path.join(fixtures, 'world-demo.json'), 'utf8'));
  const ha = JSON.parse(readFileSync(path.join(fixtures, 'world-demo-ha.json'), 'utf8'));
  const images = {};
  const dir = path.join(fixtures, 'plan-images');
  for (const name of readdirSync(dir)) {
    const type = TYPES[path.extname(name)];
    if (!type) continue;
    const bytes = readFileSync(path.join(dir, name));
    images[createHash('sha256').update(bytes).digest('hex')] = `data:${type};base64,${bytes.toString('base64')}`;
  }
  for (const bg of home.plan.backgrounds)
    for (const ref of [bg.light, bg.dark])
      if (ref && !images[ref.sha256]) throw new Error(`the demo has no image for ${bg.id} (${ref.sha256})`);
  return { home, ha, images };
}
