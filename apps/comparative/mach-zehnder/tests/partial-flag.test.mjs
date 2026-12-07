// Partial which-way flag: statistics, limits and branch weights. Run: node tests/partial-flag.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { raisedGivenResult, outcome, probabilities, branches, flagOverlap, correctOption, G } from '../js/physics.js';
let seed = 77;
const rng = () => { seed = (1664525 * seed + 1013904223) >>> 0; return (seed + .5) / 4294967296; };
const run = (setup, n = 200000) => { let d1 = 0; for (let i = 0; i < n; i++) if (outcome(setup, rng(), rng()).result === 'd1') d1++; return d1 / n; };
test('Partial flag with BS2: P(D1) = (1 + c)/2 from the pilot-wave rule', () => {
  for (const D of [.2, .5, .8, .95]) {
    const setup = { bs2: true, object: 'marker', markerSize: 'micro', delta: 0, flagD: D }, c = flagOverlap(setup), p = (1 + c) / 2, n = 200000;
    assert.ok(Math.abs(c - Math.sqrt(1 - D * D)) < 1e-12);
    assert.ok(Math.abs(probabilities(setup).d1 - p) < 1e-12);
    const f = run(setup, n); assert.ok(Math.abs(f - p) < 5 * Math.sqrt(p * (1 - p) / n), `D=${D}: ${f} vs ${p}`);
    assert.equal(correctOption(setup), 'more-d1');
  }
});
test('Partial flag without BS2: 1/2 each', () => {
  for (const D of [.3, .7]) { const f = run({ bs2: false, object: 'marker', markerSize: 'micro', flagD: D }); assert.ok(Math.abs(f - .5) < .006, String(f)); }
});
test('Limits: perfect flag (D = 1) and macroscopic flag unchanged; weak flag approaches no flag', () => {
  for (const u of [.1, .3, .6, .9]) {
    assert.deepEqual(outcome({ bs2: true, object: 'marker', markerSize: 'micro', flagD: 1 }, u, .3).result, outcome({ bs2: true, object: 'marker', markerSize: 'micro' }, u).result);
    assert.equal(flagOverlap({ object: 'marker', markerSize: 'macro', flagD: .3 }), 0);
  }
  assert.ok(run({ bs2: true, object: 'marker', markerSize: 'micro', flagD: .02 }) > .999);
  // without BS2 a very weak flag gives the no-flag trajectories: upper arm turns back to D1
  for (const u of [.1, .2, .4]) assert.equal(outcome({ bs2: false, object: 'marker', markerSize: 'micro', flagD: .001 }, u, .5).result, 'd1');
});
test('Branch weights add up and reproduce the detector probabilities', () => {
  const setup = { bs2: true, object: 'marker', markerSize: 'micro', flagD: .6 }, c = flagOverlap(setup);
  const list = branches(setup, G.total);
  assert.ok(Math.abs(list.reduce((a, b) => a + b.weight, 0) - 1) < 1e-12);
  const pd1 = list[0].weight * .5 + list[1].weight * list[1].portWeights.p1;
  assert.ok(Math.abs(pd1 - (1 + c) / 2) < 1e-12);
});
test('Flag-row display rule: "clearly raised" row as often as that branch weighs', () => {
  for (const D of [.3, .6, .9]) { const setup = { bs2: true, object: 'marker', markerSize: 'micro', flagD: D }, c = flagOverlap(setup), n = 200000; let k = 0;
    for (let i = 0; i < n; i++) k += outcome(setup, rng(), rng()).flagRow; const want = (1 - c * c) / 2; assert.ok(Math.abs(k / n - want) < 5 * Math.sqrt(want * (1 - want) / n) + 1e-4, `${k / n} vs ${want}`); }
});

test('Many Worlds follows raised copies with their weights: P(raised, D1) = P(raised, D2) = (1 − c²)/4', () => {
  for (const D of [.3, .6, .9]) { const setup = { bs2: true, object: 'marker', markerSize: 'micro', flagD: D }, c = flagOverlap(setup), n = 200000; let r1 = 0, r2 = 0;
    for (let i = 0; i < n; i++) { const o = outcome(setup, rng(), rng()); if (rng() < raisedGivenResult(setup, o.result)) { if (o.result === 'd1') r1++; else r2++; } }
    const want = (1 - c * c) / 4, tol = 5 * Math.sqrt(want / n) + 1e-4;
    assert.ok(Math.abs(r1 / n - want) < tol && Math.abs(r2 / n - want) < tol, `${r1 / n}, ${r2 / n} vs ${want}`); }
});
