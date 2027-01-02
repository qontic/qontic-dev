// node tests/worlds.test.mjs
import assert from 'node:assert/strict';
import { createWorlds, gridFor, tileRect } from '../js/worlds.js';

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const sampleHit = up => ({ x: rnd() - .5, y: up ? 2 : -2 });
const step = (W, pP, up = rnd() < pP) => W.detect({ pP, pM: 1 - pP, hit: { x: .1, y: up ? 2 : -2, up }, sampleHit, random: rnd });

// 1. One hit per detection in every world, 2^n worlds, every record exactly once.
{
  const W = createWorlds(16);
  for (let n = 1; n <= 4; n++) {
    assert.equal(step(W, .5), true);
    assert.equal(W.worlds.length, 2 ** n);
    assert.ok(W.worlds.every(w => w.record.length === n));
    assert.equal(new Set(W.worlds.map(w => w.record.map(r => +r.up).join(''))).size, 2 ** n);
    assert.equal(W.worlds.filter(w => w.actual).length, 1);
    const { cols, rows } = gridFor(n);
    assert.equal(new Set(W.worlds.map(w => w.col + ',' + w.row)).size, cols * rows);
  }
  // 2. Past the limit the count goes on doubling, the pictures do not.
  for (let n = 5; n <= 7; n++) assert.equal(step(W, .5), false);
  assert.equal(W.splits, 7); assert.equal(W.worlds.length, 16);
  assert.ok(W.worlds.every(w => w.record.length === 7));
}
// 3. Weights are the Born weights and add to 1; both children share the parent's past.
{
  const W = createWorlds(16), pP = Math.cos(Math.PI / 8) ** 2;
  step(W, pP); const past = W.worlds.map(w => w.record[0]); step(W, pP);
  assert.ok(Math.abs(W.worlds.reduce((s, w) => s + w.weight, 0) - 1) < 1e-12);
  W.worlds.forEach(w => assert.ok(past.includes(w.record[0])));
  for (const w of W.worlds) assert.ok(Math.abs(w.weight - w.record.reduce((s, r) => s * (r.up ? pP : 1 - pP), 1)) < 1e-12);
}
// 4. A certain result does not split the world.
{
  const W = createWorlds(16);
  assert.equal(step(W, 1, true), false);
  assert.equal(W.splits, 0); assert.equal(W.worlds.length, 1); assert.equal(W.worlds[0].record.length, 1);
}
// 5. The followed world keeps the real hits.
{
  const W = createWorlds(16), hits = [];
  for (let i = 0; i < 9; i++) { const up = rnd() < .5, hit = { x: i, y: up ? 2 : -2, up }; hits.push(hit); W.detect({ pP: .5, pM: .5, hit, sampleHit, random: rnd }); }
  assert.deepEqual(W.worlds.find(w => w.actual).record, hits);
}
// 6. Past the limit, frequencies in the drawn worlds follow the Born rule.
{
  const W = createWorlds(16), pP = .7; let up = 0, n = 0;
  for (let i = 0; i < 2000; i++) step(W, pP);
  for (const w of W.worlds) for (const r of w.record.slice(4)) { n++; up += r.up; }
  assert.ok(Math.abs(up / n - pP) < 4 * Math.sqrt(pP * (1 - pP) / n), `${up / n}`);
}
// 7. Pictures stay inside their area and show the magnet and the screen.
for (const [aw, ah] of [[1200, 760], [380, 560]]) for (let k = 0; k <= 4; k++) {
  const { cols, rows } = gridFor(k), scene = { w: 1300, h: 800, x0: 380, x1: 1000, y0: 90, y1: 700 };
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const t = tileRect({ x: 10, y: 40, w: aw, h: ah }, k, c, r, scene);
    assert.ok(t.x >= 9.99 && t.y >= 39.99 && t.x + t.w <= 10.01 + aw && t.y + t.h <= 40.01 + ah);
    assert.ok(t.sx <= scene.x0 + 1e-6 && t.sx + t.crop >= scene.x1 - 1e-6);
    assert.ok(t.sy <= scene.y0 + 1e-6 && t.sy + t.cropH >= scene.y1 - 1e-6);
    assert.ok(Math.abs(t.w / t.crop - t.h / t.cropH) < 1e-9);   // not stretched
  }
}
console.log('worlds: all checks pass');
