// Draws the demo home's invented plan images from its spaces (tests/fixtures/world-demo.json): the «Ground floor»
// background in light and dark (PNG, twice the plan's size) and the «Sketch» background (SVG, the plan's size).
// Writes them next to this file and puts each image's sha256 in the demo's backgrounds.
// New bytes need their review again: their sha256 goes in docs/public-assets.json by hand (scripts/public-assets.mjs).
//   node tests/fixtures/plan-images/make.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const dir = path.dirname(fileURLToPath(import.meta.url));
const demoPath = path.join(dir, '../world-demo.json');
const demo = JSON.parse(readFileSync(demoPath, 'utf8'));
const zones = demo.spaces.filter(s => s.zone).map(s => s.zone[0]);

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = buf => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const inside = (ring, x, y) => {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
};
// distance from a point to the segment a-b, in the same units
const segDist = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

function drawPlan(w, h, { paper, floor, wall }) {
  const [P, F, Wl] = [paper, floor, wall].map(hex);
  const rgb = Buffer.alloc(w * h * 3);
  const rings = zones.map(z => z.map(([x, y]) => [x * w, y * h]));
  const half = Math.max(3, Math.round(w / 400));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const px = x + 0.5,
        py = y + 0.5;
      let c = P;
      for (const r of rings) {
        if (inside(r, px, py)) c = F;
        for (let i = 0; i < r.length; i++)
          if (segDist(px, py, r[i], r[(i + 1) % r.length]) <= half) {
            c = Wl;
            break;
          }
        if (c === Wl) break;
      }
      rgb.set(c, (y * w + x) * 3);
    }
  return png(w, h, rgb);
}

function drawSketch(w, h) {
  const paths = zones
    .map(z => `<path d="M${z.map(([x, y]) => `${(x * w).toFixed(1)} ${(y * h).toFixed(1)}`).join(' L')} Z"/>`)
    .join('');
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
      `<rect width="${w}" height="${h}" fill="#FFFFFF"/>` +
      `<g fill="none" stroke="#5B6470" stroke-width="3" stroke-linejoin="round" stroke-dasharray="14 4">${paths}</g>` +
      `</svg>\n`,
  );
}

const { w, h } = demo.plan.size;
const files = {
  'ground-floor-light.png': drawPlan(w * 2, h * 2, { paper: '#F4F1EA', floor: '#FBFAF6', wall: '#3D4148' }),
  'ground-floor-dark.png': drawPlan(w * 2, h * 2, { paper: '#1B1E22', floor: '#23272D', wall: '#C9CED6' }),
  'sketch-light.svg': drawSketch(w, h),
};
const sha = {};
for (const [name, bytes] of Object.entries(files)) {
  writeFileSync(path.join(dir, name), bytes);
  sha[name] = createHash('sha256').update(bytes).digest('hex');
  console.log(name, bytes.length, sha[name]);
}
const bg = id => demo.plan.backgrounds.find(b => b.id === id);
bg('ground-floor').light.sha256 = sha['ground-floor-light.png'];
bg('ground-floor').dark.sha256 = sha['ground-floor-dark.png'];
bg('sketch').light.sha256 = sha['sketch-light.svg'];
writeFileSync(demoPath, JSON.stringify(demo, null, 2) + '\n');
