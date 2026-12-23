import test from 'node:test';
import assert from 'node:assert/strict';
import { demoWorld } from './demo-world.mjs';

// The demo home as CI and the maqueta v25 give it to the interface (env.world, PLAN §4.1 «El mundo en CI»): every
// image its backgrounds name is there with its size, and the single list of equipment has the model's shape
// (docs/hm-ui-model.md, Equipment).
const { home, ha, images } = demoWorld();

const pngSize = url => {
  const b = Buffer.from(url.split(',')[1], 'base64');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};
const svgSize = url => {
  const m = Buffer.from(url.split(',')[1], 'base64')
    .toString('utf8')
    .match(/viewBox="0 0 (\d+) (\d+)"/);
  return { w: Number(m[1]), h: Number(m[2]) };
};

test('every image a background names is in the demo, with the size and format its reference says', () => {
  for (const bg of home.plan.backgrounds)
    for (const ref of [bg.light, bg.dark].filter(Boolean)) {
      const url = images[ref.sha256];
      assert.ok(url, `${bg.id}: ${ref.sha256}`);
      assert.ok(url.startsWith(`data:image/${{ png: 'png', jpg: 'jpeg', svg: 'svg+xml' }[ref.format]};`), bg.id);
      const size = ref.format === 'svg' ? svgSize(url) : pngSize(url);
      assert.deepEqual(size, { w: ref.w, h: ref.h }, bg.id);
    }
  assert.ok(home.plan.backgrounds.some(b => b.id === home.plan.active));
});

test('the equipment is one list, emitters first, each with the model’s fields', () => {
  const areas = new Set(home.spaces.map(s => s.area).filter(Boolean));
  const ids = new Set();
  let micSeen = false;
  assert.ok(ha.equipment.length >= 4);
  for (const e of ha.equipment) {
    assert.deepEqual(Object.keys(e).sort(), ['area', 'id', 'kind', 'model', 'name', 'on', 'rx', 'tx']);
    assert.match(e.id, /^[a-z0-9][a-z0-9_-]{0,63}$/);
    assert.ok(!ids.has(e.id), e.id);
    ids.add(e.id);
    assert.ok(['emitter', 'mic'].includes(e.kind), e.id);
    if (e.kind === 'mic') micSeen = true;
    else assert.ok(!micSeen, `${e.id}: an emitter after a microphone`);
    for (const k of ['tx', 'rx'])
      assert.ok(
        e[k].every(x => x === 'IR' || x === 'RF'),
        e.id,
      );
    if (e.kind === 'mic') assert.deepEqual([e.tx, e.rx], [[], []], e.id);
    assert.ok(e.area === '' || areas.has(e.area), e.id);
    assert.equal(typeof e.on, 'boolean');
  }
  // what the screens must show: an emitter off line, one that only receives, a microphone that does not listen
  assert.ok(ha.equipment.some(e => e.kind === 'emitter' && !e.on));
  assert.ok(ha.equipment.some(e => e.kind === 'emitter' && e.tx.length === 0 && e.rx.length > 0));
  assert.ok(ha.equipment.some(e => e.kind === 'mic' && !e.on));
});
