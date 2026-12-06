// The three views read the same molecules. Each molecule has one seeded history (entry place, Pilot Wave quantile,
// collisions and kicks, G2 pass, click); a view only changes what is drawn. Checks:
//   1. the record built while showing Orthodox, Pilot Wave or Many Worlds is identical for a fixed seed;
//   2. its histograms (all, no collision, ≥ 1 collision) pass χ² against the computed predictions;
//   3. Pilot Wave: the drawn trajectory ends at the click, a collision does not move the particle, a molecule stopped
//      by G2 has no click;
//   4. Many Worlds: kick-branch weights and record-tree weights sum to 1, and the record branches add up to the global
//      prediction (so following or selecting a branch cannot change it); the record classes match the observed counts.
//   node tests/interpretations.test.mjs
import assert from 'node:assert/strict';
import { parseParams, setupFrom, predict, nsimFn, recordHarmonics, binProbabilities } from '../js/physics/engine.js';
import { draws, history, kickBranches } from '../js/physics/simulate.js';
import { chiSquare } from '../js/physics/numerics.js';
import { MoleculeRecord } from '../js/record.js';

const prm = parseParams({ gas: 'CH4', p: 0.5 }), S = setupFrom(prm), pred = predict(S, prm), nfun = nsimFn(S, prm), R = recordHarmonics(S, prm, 4);
const SEED = 7, N = 10000, w = S.visWindow();
const one = (seed, index, opts = { det: prm.det }) => history(S, draws(S, seed, index, nfun, prm.dv), opts);

// 1. The same record in every view
const records = {};
const t0 = performance.now();
for (const view of ['orthodox', 'pilot', 'mw']) {
  const rec = new MoleculeRecord({ seed: SEED });
  for (let t = 0; rec.detected < (view === 'orthodox' ? N : 2000); t++) { const e = rec.add(one(SEED, rec.next), { view, tEmit: t, flight: 0 }); rec.land(e, t); }
  records[view] = rec;
}
const ref = Array.from(records.orthodox.hitCoordinates());
for (const view of ['pilot', 'mw']) assert.deepEqual(Array.from(records[view].hitCoordinates()), ref.slice(0, 2000), `${view} record`);
console.log(`PASS  the same seed gives the same record in all three views (2,000 clicks compared exactly; ${records.orthodox.events.length} molecules launched for ${N.toLocaleString('en-US')} clicks, ${((performance.now() - t0) / 1000).toFixed(1)} s)`);

// 2. χ² of the record against the predictions, for all molecules and the two record classes
const rec = records.orthodox, bins = 40, out = [];
for (const subset of ['all', 'k0', 'k1']) {
  const counts = rec.histogram(bins, w, subset), n = counts.reduce((a, b) => a + b, 0), exp = Array.from(binProbabilities(S, pred, R, subset, bins), q => q * n);
  const chi = chiSquare(counts, exp);
  assert(chi.p > 0.01, `${subset}: χ² p = ${chi.p}`);
  out.push(`${subset} N = ${n} p = ${chi.p.toFixed(3)}`);
}
const V0 = (() => { const c = rec.histogram(bins, w, 'k0'), d = rec.histogram(bins, w, 'k1'); return [c, d].map(h => (Math.max(...h) - Math.min(...h)) / (Math.max(...h) + Math.min(...h))); })();
assert(V0[0] > V0[1], 'molecules with no gas record show the higher fringe contrast');
console.log(`PASS  record vs prediction, ${bins} bins: ${out.join('; ')}; raw contrast ${V0[0].toFixed(2)} (no collision) > ${V0[1].toFixed(2)} (≥ 1 collision)`);

// 3. Pilot Wave consistency
{
  let checked = 0, stopped = 0, collided = 0, maxEnd = 0;
  for (let k = 0; k < 400; k++) {
    const dr = draws(S, SEED, k, nfun, prm.dv), h = history(S, dr, { det: 0, nf: 60 });
    if (!h.alive) { assert.equal(h.hit, null, 'stopped by G2: no click'); stopped++; continue; }
    maxEnd = Math.max(maxEnd, Math.abs(h.frames.X[60] + h.shift - h.hit)); checked++;
    if (dr.times.length) {
      const g = history(S, { ...dr, times: [], q: [] }, { nf: 60 }), f1 = Math.floor(dr.times[0] * 60 - 1e-9);
      for (let f = 0; f <= f1; f++) assert.equal(h.frames.X[f], g.frames.X[f], `frame ${f} before the first collision`);
      collided++;
    }
  }
  assert(maxEnd < 1e-12, `trajectory end vs click ${maxEnd}`);
  console.log(`PASS  Pilot Wave: ${checked} trajectories end at their click (max |Δ| = ${maxEnd.toExponential(1)} µm); ${collided} with collisions follow the no-gas path exactly until the first kick; ${stopped} stopped by G2 have no click`);
}

// 4. Many Worlds weights
{
  let maxB = 0;
  for (let k = 0; k < 200; k++) { const dr = draws(S, SEED, k, nfun, prm.dv); maxB = Math.max(maxB, Math.abs(kickBranches(S, dr, 2).reduce((a, b) => a + b.w, 0) - 1)); }
  const total = R.reduce((a, r) => a + r.weight, 0), P = binProbabilities(S, pred, R, 'all', 32);
  const sum = new Float64Array(32);
  R.forEach(r => binProbabilities(S, pred, R, r.c, 32).forEach((q, b) => { sum[b] += r.weight / total * q; }));
  const maxP = Math.max(...Array.from(P, (q, b) => Math.abs(q - sum[b])));
  assert(maxB < 1e-12 && Math.abs(total - 1) < 1e-9 && maxP < 1e-12, `branch sums ${maxB} ${total} ${maxP}`);
  const nk = [0, 0, 0, 0]; for (const e of rec.events) nk[Math.min(3, e.ncol)]++;
  const chi = chiSquare(nk, R.map(r => r.weight / total * rec.events.length));
  assert(chi.p > 0.01, `record classes χ² p = ${chi.p}`);
  console.log(`PASS  Many Worlds: kick-branch weights sum to 1 (${maxB.toExponential(0)}); record-tree weights sum to ${total.toFixed(12)}; Σ_k w_k P_k = P to ${maxP.toExponential(0)} on 32 bins; observed record classes k = 0, 1, 2, ≥ 3 (${nk.join(', ')}) vs Poisson weights: p = ${chi.p.toFixed(3)}`);
}
