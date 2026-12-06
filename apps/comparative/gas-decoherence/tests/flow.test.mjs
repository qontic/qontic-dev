import assert from 'node:assert/strict';
import { gasCohort } from '../js/render/guidance-cloud.js';
import { pointerDensity } from '../js/render/pointers.js';
import { kickPrefix } from '../js/render/kick-record.js';
import { parseParams, setupFrom } from '../js/physics/engine.js';
const S = setupFrom(parseParams({})),
  q = S.kx[3];
const f = {
  S,
  s: 0.2,
  D: S.D,
  re: S.x.map((v) => Math.cos(q * v)),
  im: S.x.map((v) => Math.sin(q * v)),
};
for (const n of [1, 10, 100, 500, 1000, 10000, 100000]) {
  const c = gasCohort(f, n, 0);
  assert.equal(
    c.counts.reduce((a, b) => a + b, 0),
    n,
  );
  assert.ok(c.arrows.every((a) => Math.abs(a.v - 2 * f.D * q) < 1e-9));
}
const planes = Array.from({ length: 21 }, () => Float32Array.from(S.x, () => 1));
const direct = gasCohort({ ...f, s: 0.73 }, 10, 0, planes);
const replay = { ...f, s: 0.23 };
gasCohort(replay, 10, 0, planes);
replay.s = 0.73;
assert.deepEqual(gasCohort(replay, 10, 0, planes).trails, direct.trails);
assert.equal(direct.trails[0][0].s, 0.5);
for (const sep of [0, 0.05, 0.1, 0.2]) {
  const dx = 0.0001,
    ell = 0.05;
  let overlap = 0;
  for (let x = -0.8; x < 0.8; x += dx)
    overlap += dx * Math.sqrt(pointerDensity(x, sep / 2, ell) * pointerDensity(x, -sep / 2, ell));
  assert.ok(Math.abs(overlap - Math.exp(-(sep ** 2) / (8 * ell ** 2))) < 1e-10);
}
assert.deepEqual(
  kickPrefix(
    [
      { s: 0.1, q: -10 },
      { s: 0.2, q: 0 },
      { s: 0.3, q: 10 },
    ],
    0.21,
    0.1,
  ),
  [0, 1],
);
console.log(
  'Integer occupancy, plane-wave spectral velocity, pointer quadrature and causal kick prefix passed',
);

const { gasHistogram } = await import('../js/render/guidance-cloud.js');
for (const shift of [0, S.dx * 2.25]) {
  const c = gasCohort(f, 100000, shift), half = 0.35 * S.dx * S.N;
  const h = gasHistogram(c, half);
  const chosen = c.counts.filter((v, i) => c.x[i]+shift >= -half && c.x[i]+shift < half);
  assert.equal(h.visible, chosen.reduce((a,b)=>a+b,0));
  assert.ok(h.visible < h.total);
  assert.ok(Math.abs(h.means.reduce((a,b)=>a+b) - h.total * chosen.length / S.N) < 1e-8);
}
console.log('3D shifted gas counts preserve probability beyond the viewport');
