// node apps/comparative/measurement-detector/tests/engine.test.mjs
import { readFileSync } from 'node:fs';
import { createModel, DEFAULTS, X0, Y0, Z0, VX, READOUT_DURATION, erf, invNorm, halton, sampleBornSeed, waveSeeds } from '../js/engine.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name} ${detail}`); } };
const cdf = (x, mu, s) => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * (1 + erf((x - mu) / (Math.SQRT2 * s))));
const close = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
// seeded generator so the statistical checks are repeatable
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; }; }

const ref = JSON.parse(readFileSync(new URL('./published-reference.json', import.meta.url)));

// 1. the port reproduces release 1.74 (numbers recorded from its own functions)
{
  let worst = 0, n = 0, regionsOk = true, weightGap = 0;
  const cmp = (a, b) => { worst = Math.max(worst, Math.abs(a - b) / Math.max(1, Math.abs(b))); n++; };
  for (const c of ref.cases) {
    const m = createModel({ ...c.params, centreAt: 'start' });
    c.cutsZ.forEach((v, i) => cmp(m.cutsZ[i], v)); c.aq.forEach((v, i) => cmp(m.aq[i], v));
    c.detectorCuts.forEach((v, i) => cmp(m.detectorCuts()[i], v));
    cmp(m.readoutStart(), c.readoutStart); cmp(m.readoutEnd(), c.readoutEnd); cmp(m.tmax(), c.tmax);
    c.readoutYCuts.forEach((v, i) => cmp(m.readoutYCuts()[i], v));
    // 1.74 integrated the weights with a coarse rule (off by up to 0.01 at an instant interaction)
    c.readoutWeights.forEach((v, i) => { weightGap = Math.max(weightGap, Math.abs(m.readoutWeights()[i] - v)); });
    cmp(m.shiftScale(), c.shiftScale); cmp(m.strongReadoutScale(), c.strongReadoutScale);
    const r = m.ranges(); for (const k of ['xmin', 'xmax', 'ymin', 'ymax']) cmp(r[k], c.ranges[k]);
    ref.seeds.forEach((seed, s) => c.times.forEach((t, k) => {
      const got = m.config(t, m.initial(seed)), want = c.configs[s][k];
      cmp(got.x, want[0]); cmp(got.y, want[1]); cmp(got.z, want[2]);
      if (got.systemRegion !== want[3] || got.readoutRegion !== want[4]) regionsOk = false;
    }));
    c.nominal.forEach((row, q) => row.forEach(([cy, cz], k) => { cmp(m.nominalY(q, c.times[k]), cy); cmp(m.zCenter(q, c.times[k]), cz); }));
  }
  ref.halton.forEach(([a, b, c], k) => { const i = [1, 2, 3, 10, 97][k]; cmp(halton(i, 2), a); cmp(halton(i, 3), b); cmp(halton(i, 5), c); });
  [-2, -0.5, 0, 0.3, 1.7].forEach((x, k) => cmp(erf(x), ref.erf[k]));
  [0.01, 0.2, 0.5, 0.77, 0.99].forEach((x, k) => cmp(invNorm(x), ref.invNorm[k]));
  check(`equals release 1.74 on ${n} numbers in ${ref.cases.length} settings`, worst < 1e-12, `worst ${worst}`);
  check('same system region and record channel as release 1.74', regionsOk);
  check('channel weights within 0.012 of release 1.74 (its integration was coarse)', weightGap < 0.012, String(weightGap));
  check('constants unchanged', ref.constants.x0 === X0 && ref.constants.y0 === Y0 && ref.constants.z0 === Z0 && ref.constants.vx === VX && ref.constants.readoutDuration === READOUT_DURATION);
}

// 2. independent method: integrate dY/dt = g(t) A(X(t)) numerically and compare with the closed form
{
  let worst = 0;
  for (const over of [{}, { dur: 2.5, coupling: 2.2 }, { regionCount: 7, partitionMode: 'width', dur: 0.6 }, { sx: 1.6, dur: 2 }]) {
    const m = createModel(over), p = m.params, G = m.shiftScale(), steps = 40000, t1 = p.tm + p.dur + 0.3;
    for (const xi of [-5, -3.9, -3.2, -3, -2.6, -1.8, -0.5]) {
      let y = 0; const h = t1 / steps;
      for (let i = 0; i < steps; i++) { const a = i * h, b = a + h, mid = (a + b) / 2; y += G * m.aq[m.regionAt(xi + VX * mid)] * (m.couplingProgress(b) - m.couplingProgress(a)); }
      worst = Math.max(worst, Math.abs(y - m.history(xi, t1).dy));
    }
  }
  check('pointer translation equals a direct numerical integration of the guidance equation', worst < 2e-3, `worst ${worst}`);
}

// 3. limits
{
  const m = createModel({ dur: 0 }); let ok = true;
  for (const nx of [-2, -0.7, 0.1, 0.6, 1.9]) { const start = m.initial({ nx, ny: 0.3, nz: 0 }), c = m.config(m.params.tm + 1e-9, start); if (!close(c.y - start.y, m.shiftScale() * m.aq[c.systemRegion])) ok = false; }
  check('impulsive coupling: each region is translated by G a_j at once', ok);
  const before = createModel(); const s = before.initial({ nx: 0.4, ny: -0.2, nz: 0.5 }); const c0 = before.config(before.params.tm - 0.5, s);
  check('before the interaction only x changes', close(c0.y, s.y) && close(c0.z, s.z) && close(c0.x, s.x + VX * (before.params.tm - 0.5)));
  const end = before.config(before.tmax(), s);
  check('after the readout the record is at Gz a_k plus its initial offset', close(end.z, Z0 + before.strongReadoutScale() * before.aq[end.readoutRegion] + (s.z - Z0)));
  let same = true; for (const n of [2, 3, 5, 8]) { const mm = createModel({ regionCount: n }); const dy = mm.shiftScale() * (mm.aq[1] - mm.aq[0]); if (!close(dy, 1.15 * mm.params.coupling)) same = false; }
  check('adjacent pointer packets keep the same separation for every number of regions', same);
  check('minimum gap between the two interactions is enforced', close(createModel({ strongDetectorX: 0.5 }).readoutStart(), DEFAULTS.tm + DEFAULTS.dur + 0.8));
}

// 4. Born weights of the record channels
{
  let ok = true, sumOk = true;
  for (const over of [{}, { regionCount: 2 }, { regionCount: 8, coupling: 3 }, { partitionMode: 'width', regionCount: 5 }]) { const w = createModel(over).readoutWeights(); if (!close(w.reduce((a, b) => a + b, 0), 1, 1e-12)) sumOk = false; }
  check('channel weights sum to 1', sumOk);
  const sharp = createModel({ dur: 0, coupling: 3, sy: 0.35 }).readoutWeights();
  check('sharp, impulsive, equal-probability measurement: every channel has weight 1/4', sharp.every((v) => Math.abs(v - 0.25) < 0.01), sharp.map((v) => v.toFixed(4)).join(' '));
  const sym = createModel().readoutWeights();
  check('default: channel weights symmetric and within 0.03 of 1/4', Math.abs(sym[0] - sym[3]) < 1e-3 && Math.abs(sym[1] - sym[2]) < 1e-3 && sym.every((v) => Math.abs(v - 0.25) < 0.03), sym.map((v) => v.toFixed(3)).join(' '));
  let symAll = true; for (const over of [{ dur: 2.5 }, { regionCount: 7, dur: 0.6 }, { partitionMode: 'width', sx: 1.4 }, { coupling: 0.4 }]) { const w = createModel(over).readoutWeights(); w.forEach((v, q) => { if (Math.abs(v - w[w.length - 1 - q]) > 2e-3) symAll = false; }); }
  check('channel weights are symmetric for every duration, spacing and strength tried', symAll);
  const old = createModel({ centreAt: 'start' }).readoutWeights();
  check('boundaries centred at the start of the interaction (release 1.74) give the skew 8/16/30/46 %', Math.abs(old[0] - 0.082) < 0.002 && Math.abs(old[3] - 0.460) < 0.002, old.map((v) => v.toFixed(3)).join(' '));
  // sampled runs against the weights: the count in each channel within 4 standard errors
  for (const over of [{}, { coupling: 2.5, regionCount: 6 }, { dur: 0, partitionMode: 'width', regionCount: 3 }]) {
    const m = createModel(over), w = m.readoutWeights(), rng = mulberry(20261215), N = 60000, counts = new Array(m.params.regionCount).fill(0);
    for (let i = 0; i < N; i++) counts[m.config(m.readoutEnd(), m.initial(sampleBornSeed(rng))).readoutRegion]++;
    let worst = 0; counts.forEach((c, q) => { const se = Math.sqrt(Math.max(w[q] * (1 - w[q]), 1e-9) / N); worst = Math.max(worst, Math.abs(c / N - w[q]) / se); });
    if (worst > 4) ok = false;
    console.log(`     ${JSON.stringify(over)}: worst deviation ${worst.toFixed(2)} standard errors`);
  }
  check('60,000 sampled runs agree with the channel weights within 4 standard errors (three settings)', ok);
}

// 5. sampling and wave samples
{
  const rng = mulberry(7), N = 40000; let sx = 0, sxx = 0;
  for (let i = 0; i < N; i++) { const s = sampleBornSeed(rng); sx += s.nx; sxx += s.nx * s.nx; }
  check('sampled standardized coordinates have mean 0 and variance 1', Math.abs(sx / N) < 0.02 && Math.abs(sxx / N - 1) < 0.03);
  const w = waveSeeds(); let m2 = 0; for (const s of w) m2 += s.nx * s.nx + s.ny * s.ny + s.nz * s.nz;
  check('wave samples: 5200 points with unit variance', w.length === 5200 && Math.abs(m2 / (3 * w.length) - 1) < 0.05, String(m2 / (3 * w.length)));
  const m = createModel(), e = m.ensemble({ nx: 0.1, ny: 0.2, nz: 0.3 }, 500, 1);
  const meanX = e.reduce((a, p) => a + p.x, 0) / e.length;
  check('ensemble of 500 runs: first is the sampled run, mean x near the packet centre', e.length === 500 && close(e[0].x, X0 + 0.092) && Math.abs(meanX - X0) < 0.1, String(meanX));
}

// 5b. weights at an instant interaction, and the cause of a mismatch
{
  let worst = 0;
  for (const n of [2, 3, 4, 5, 8]) for (const v of createModel({ dur: 0, coupling: 3, sy: 0.35, regionCount: n }).readoutWeights()) worst = Math.max(worst, Math.abs(v - 1 / n));
  check('sharp instant measurement: every channel has weight 1/n for n = 2, 3, 4, 5, 8 (to 0.002)', worst < 0.002, String(worst));
  // against a brute-force sum on a fine grid, three settings with a finite duration
  let w2 = 0;
  for (const over of [{}, { dur: 0.1, regionCount: 5 }, { dur: 2.5, partitionMode: 'width', regionCount: 6 }]) {
    const m = createModel(over), p = m.params, n = p.regionCount, cuts = [-Infinity, ...m.readoutYCuts(), Infinity], ref = new Array(n).fill(0), M = 40000, lo = X0 - 7 * p.sx, dx = 14 * p.sx / M;
    for (let i = 0; i < M; i++) { const xi = lo + (i + 0.5) * dx, g = Math.exp(-0.5 * ((xi - X0) / p.sx) ** 2), cy = Y0 + m.history(xi, m.readoutStart()).dy; for (let q = 0; q < n; q++) ref[q] += g * (cdf(cuts[q + 1], cy, p.sy) - cdf(cuts[q], cy, p.sy)); }
    const sum = ref.reduce((a, b) => a + b, 0); m.readoutWeights().forEach((v, q) => { w2 = Math.max(w2, Math.abs(v - ref[q] / sum)); });
  }
  check('channel weights agree with a 40,000-point sum (three settings, to 0.0005)', w2 < 5e-4, String(w2));
  const rng = mulberry(5), instant = createModel({ dur: 0, coupling: 3 }); let crossing = 0, miss = 0;
  for (let i = 0; i < 20000; i++) { const c = instant.mismatchCause(instant.initial(sampleBornSeed(rng))); if (c) { miss++; if (c !== 'tail') crossing++; } }
  check('instant interaction: every mismatch is a pointer tail, never a boundary crossing', miss > 100 && crossing === 0, `${miss} ${crossing}`);
  const slow = createModel({ dur: 1.5, coupling: 3 }); const kinds = { tail: 0, crossing: 0, both: 0 };
  for (let i = 0; i < 20000; i++) { const c = slow.mismatchCause(slow.initial(sampleBornSeed(rng))); if (c) kinds[c]++; }
  check('long sharp interaction: mismatches involve a crossing far more often than a tail alone', kinds.crossing + kinds.both > 5 * kinds.tail, JSON.stringify(kinds));
}

// 6. the numbers quoted in the quiz
{
  const weak = createModel({ coupling: 1, dur: 0 }).agreementProbability(), sharp = createModel({ coupling: 3, dur: 0 }).agreementProbability(), slow = createModel({ coupling: 3, dur: 1.5 }).agreementProbability();
  check('quiz: record names the region in about 64, 97 and 84 runs out of 100 (weak, sharp, long interaction)', Math.abs(weak - 0.637) < 0.01 && Math.abs(sharp - 0.974) < 0.01 && Math.abs(slow - 0.842) < 0.01, `${weak} ${sharp} ${slow}`);
  const rng = mulberry(99), m = createModel({ coupling: 3, dur: 1.5 }); let same = 0; const N = 60000;
  for (let i = 0; i < N; i++) { const c = m.config(m.readoutEnd(), m.initial(sampleBornSeed(rng))); if (c.readoutRegion === c.systemRegion) same++; }
  check('quiz: the long-interaction number agrees with 60,000 random runs within 4 standard errors', Math.abs(same / N - slow) < 4 * Math.sqrt(slow * (1 - slow) / N) + 0.004, String(same / N));
  const w = createModel({ coupling: 3, dur: 0 }).readoutWeights();
  check('quiz: sharp instant measurement gives about 25 records in 100 in channel A', Math.round(100 * w[0]) === 25);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
