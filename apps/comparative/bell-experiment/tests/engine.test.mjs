// Run with: node apps/comparative/bell-experiment/tests/engine.test.mjs
// Reference values: tests/reference/bell_reference.py (numpy/scipy, written independently).
import { readFileSync } from 'node:fs';
import {
  SIG, KICK, MAG_OFFSET, Z_R, KAPPA, STEPS, singletProbs, correlationQM, correlationObserved, firstSide,
  sigmaAt, sideState, velocities, jointDensity, conditionalState, integratePair, positionAt,
  sampleRun, conditionalAt, conditionalWeights, seededRandom, gaussian, chshFromRecords, correlationError,
} from '../js/bell-engine.js';

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`ok    ${name}`); }
  else { failed++; console.log(`FAIL  ${name} ${detail}`); }
}
const close = (a, b, tol) => Math.abs(a - b) <= tol;
const ref = JSON.parse(readFileSync(new URL('./python-reference.json', import.meta.url)));
const Phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
function erf(x) { // Abramowitz-Stegun 7.1.26, |error| < 1.5e-7
  const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x));
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
}

// 1. Singlet probabilities and correlation.
{
  let ok = true;
  for (let a = 0; a <= 180; a += 15) for (let b = 0; b <= 180; b += 15) {
    const p = singletProbs(a, b);
    ok &&= close(p.pp + p.pm + p.mp + p.mm, 1, 1e-12);
    ok &&= close(p.pp + p.pm, 0.5, 1e-12) && close(p.pp + p.mp, 0.5, 1e-12);
    ok &&= close(p.pp + p.mm - p.pm - p.mp, correlationQM(a, b), 1e-12);
  }
  check('probabilities sum to 1, marginals are 1/2, C = -cos(delta)', ok);
  // Spin-1/2 settings a = 0, a' = 90, b = 45, b' = 135 degrees.
  const s = Math.abs(correlationQM(0, 45) - correlationQM(0, 135) + correlationQM(90, 45) + correlationQM(90, 135));
  check('CHSH combination at 0, 90, 45, 135 degrees is 2*sqrt(2)', close(s, 2 * Math.SQRT2, 1e-12), String(s));
}

// 2. Paths against the independent Python integration.
{
  let worst = 0;
  for (const c of ref.traj) {
    const [x0A, x0B, phiA, phiB, dA, dB] = c.args;
    const g = integratePair({ x0A, x0B, phiA, phiB, detDistA: dA, detDistB: dB });
    const at = (z) => [positionAt(g, 'A', z), positionAt(g, 'B', z)];
    for (const [got, want] of [[at(5), c.at5], [at(9), c.at9], [at(g.zEnd), c.end]]) worst = Math.max(worst, Math.abs(got[0] - want[0]), Math.abs(got[1] - want[1]));
  }
  check('paths equal the Python reference (7 cases, 3 distances each)', worst < 2e-8, `worst ${worst}`);
}

// 3. The velocity field of one packet is the phase gradient of a free Gaussian wave.
//    psi(u, t) = exp(-u^2 / (4 SIG^2 (1 + i t/tau))) with hbar/m = 2 SIG^2 / tau and tau = Z_R.
{
  let worst = 0;
  const phase = (u, t) => { // Im log psi
    const d = 4 * SIG * SIG * (1 + (t / Z_R) ** 2);
    return u * u * (t / Z_R) / d;
  };
  for (const t of [2, 6, 13]) for (const u of [-0.7, 0.2, 0.9]) {
    const h = 1e-5;
    const v = (2 * SIG * SIG / Z_R) * (phase(u + h, t) - phase(u - h, t)) / (2 * h);
    const st = sideState(t, 100); // far screen: still before the magnet
    worst = Math.max(worst, Math.abs(v - u * st.rate));
    worst = Math.max(worst, Math.abs(sigmaAt(t) - SIG * Math.sqrt(1 + (t / Z_R) ** 2)));
  }
  check('spreading velocity equals (hbar/m) dS/du of the free Gaussian', worst < 1e-9, `worst ${worst}`);
}

// 4. Continuity: d(rho)/dz + d(rho vA)/duA + d(rho vB)/duB = 0 for the pair (finite differences).
{
  const dA = 7, dB = 9, W = singletProbs(0, 60);
  const rho = (a, b, z) => jointDensity(a, b, z, W, dA, dB) / (sigmaAt(Math.min(z, dA)) * sigmaAt(Math.min(z, dB)));
  let worst = 0;
  for (const z of [2, 4.6, 5.5, 6.4, 6.9]) for (const a of [-0.5, 0.1, 0.6]) for (const b of [-0.4, 0.3]) {
    const h = 1e-4;
    const dz = (rho(a, b, z + h) - rho(a, b, z - h)) / (2 * h);
    const fA = (x) => rho(x, b, z) * velocities(x, b, z, W, dA, dB)[0];
    const fB = (x) => rho(a, x, z) * velocities(a, x, z, W, dA, dB)[1];
    const div = (fA(a + h) - fA(a - h)) / (2 * h) + (fB(b + h) - fB(b - h)) / (2 * h);
    worst = Math.max(worst, Math.abs(dz + div) / (rho(a, b, z) + 1e-3));
  }
  check('continuity equation holds for the pair (both magnets active, overlapping branches)', worst < 1e-5, `worst ${worst}`);
}

// 5. Results follow from the starting positions.
{
  let ok = true;
  for (let i = 0; i < 60; i++) {
    const x0A = (i / 59 - 0.5) * 2.4 * SIG;
    if (Math.abs(x0A) < 0.01) continue;
    const r = sampleRun({ phiA: 0, phiB: 70, detDistA: 7, detDistB: 14, x0A, x0B: 0.13, dz: 0.02 });
    ok &&= r.A.isUp === x0A > 0;
  }
  check('first particle: the result is the side of the axis it starts on', ok);
  // Second particle: analytic rule. Given the first result, it goes up iff its start lies in
  // the upper fraction P(up | first) of the Gaussian. Thresholds from the Python reference.
  let ruleOk = true; const lines = [];
  for (const r of ref.rule) for (const [x0A, thr] of [[0.2, r.thrAup], [-0.2, r.thrAdn]]) for (const off of [-0.01, 0.01]) {
    const run = sampleRun({ phiA: 0, phiB: r.phiB, detDistA: 7, detDistB: 14, x0A, x0B: thr + off, dz: 0.02 });
    if (run.B.isUp !== off > 0) { ruleOk = false; lines.push(`${r.phiB} ${x0A} ${off}`); }
  }
  check('second particle: the result follows from its own start (quantile rule, 16 cases)', ruleOk, lines.join('; '));
  // The same starts give different results when the order of the magnets is swapped.
  const ab = sampleRun({ phiA: 0, phiB: 60, detDistA: 7, detDistB: 14, x0A: 0.03, x0B: 0.03 });
  const ba = sampleRun({ phiA: 0, phiB: 60, detDistA: 14, detDistB: 7, x0A: 0.03, x0B: 0.03 });
  check('same starts, order swapped: (+,-) becomes (-,+)', ab.key === 'pm' && ba.key === 'mp', `${ab.key} ${ba.key}`);
  let opp = true; const rnd = seededRandom(77);
  for (let i = 0; i < 300; i++) for (const [dA, dB] of [[7, 14], [8, 8], [9, 8.5]]) {
    const r = sampleRun({ phiA: 40, phiB: 40, detDistA: dA, detDistB: dB, random: rnd, dz: 0.02 });
    opp &&= r.A.isUp !== r.B.isUp;
  }
  check('same axis: results always opposite (also with equal or nearly equal distances)', opp);
}

// 6. Statistics: starts drawn from |Psi|^2 give the Born probabilities (4 standard errors),
//    and the positions stay distributed as the wave says (equivariance, Kolmogorov-Smirnov).
{
  const N = 6000; let ok = true, ks = true; const lines = [];
  for (const [a, b, dA, dB, zMid] of [[0, 60, 7, 14, 12.5], [0, 90, 14, 7, 6], [30, 150, 8, 8, 7], [0, 45, 7, 8.2, 7.6]]) {
    const rnd = seededRandom(4321 + a + 3 * b + dA);
    const counts = { pp: 0, pm: 0, mp: 0, mm: 0 }; const mid = [];
    for (let i = 0; i < N; i++) {
      const r = sampleRun({ phiA: a, phiB: b, detDistA: dA, detDistB: dB, random: rnd, dz: 0.02 });
      counts[r.key]++;
      mid.push(positionAt(r.grid, 'B', zMid));
    }
    const p = singletProbs(a, b);
    for (const k of Object.keys(p)) {
      const se = Math.sqrt(Math.max(p[k] * (1 - p[k]), 1e-9) / N);
      if (Math.abs(counts[k] / N - p[k]) > 4 * se) { ok = false; lines.push(`${a},${b} ${k}: ${counts[k] / N} vs ${p[k]}`); }
    }
    // marginal of B at zMid: half in each branch, whatever A does
    const st = sideState(zMid, dB);
    const cdf = (u) => 0.5 * Phi((u - st.c) / st.sig) + 0.5 * Phi((u + st.c) / st.sig);
    mid.sort((x, y) => x - y);
    let D = 0; mid.forEach((u, i) => { D = Math.max(D, Math.abs(cdf(u) - (i + 0.5) / N)); });
    if (D > 1.63 / Math.sqrt(N)) { ks = false; lines.push(`${a},${b} KS ${D}`); }
  }
  check('sampled pairs give the Born probabilities (4 settings, 6000 pairs each)', ok, lines.join('; '));
  check('positions stay distributed as the wave (equivariance, KS at 1%)', ks, lines.join('; '));
}

// 7. Conditional state and bookkeeping.
{
  const r = sampleRun({ phiA: 0, phiB: 60, detDistA: 7, detDistB: 14, x0A: 0.2, x0B: 0.05 });
  const early = conditionalAt(r, 3), late = conditionalAt(r, 6.9);
  check('before any magnet each side has two equal branches', close(early.A.up, 0.5, 1e-9) && close(early.B.up, 0.5, 1e-9) && Math.abs(early.A.inBranch) < 1e-9);
  const w = conditionalWeights(0, 60, 1);
  check('after A takes its up branch, the far side has weights sin^2 and cos^2 of half the angle', late.A.inBranch > 0.999 && close(late.B.up, w.up, 1e-3) && close(w.up, 0.25, 1e-12), JSON.stringify(late));
  check('closer screen fires first, A on a tie', firstSide(7, 14) === 'A' && firstSide(14, 7) === 'B' && firstSide(5, 5) === 'A');
  check('paths start at the source and end on the screens', r.A.pts[0].z === 0 && close(r.A.pts[STEPS].z, -7, 1e-12) && close(r.B.pts[STEPS].z, 14, 1e-12) && Math.abs(r.A.pts[STEPS].u) < KICK + 4 * sigmaAt(7));
  check('record key matches the two results', r.key === (r.A.isUp ? 'p' : 'm') + (r.B.isUp ? 'p' : 'm'));
  check('branch centres reach KICK at the screen', close(sideState(7, 7).c, KICK, 1e-12) && close(KAPPA * MAG_OFFSET, KICK, 1e-12));
  let s = 0, s2 = 0; const g = seededRandom(9); for (let i = 0; i < 40000; i++) { const x = gaussian(g); s += x; s2 += x * x; }
  check('Gaussian sampler: mean 0, variance 1', Math.abs(s / 40000) < 0.02 && Math.abs(s2 / 40000 - 1) < 0.03);
  check('empty record has no correlation', correlationObserved({ pp: 0, pm: 0, mp: 0, mm: 0 }) === null);
}

// 8. Bell test bookkeeping.
{
  const exact = (a, b, n = 100) => ({ phiA: a, phiB: b, n, c: correlationQM(a, b) });
  const r = chshFromRecords([exact(0, 45), exact(0, 135), exact(90, 45), exact(90, 135)]);
  check('S from the four standard settings is 2*sqrt(2), error 0.14 at 100 pairs each', r && close(r.S, 2 * Math.SQRT2, 1e-12) && close(r.quantum, 2 * Math.SQRT2, 1e-12) && close(r.err, Math.sqrt(4 * 0.5 / 100), 1e-12), JSON.stringify(r));
  const local = chshFromRecords([{ phiA: 0, phiB: 45, n: 50, c: -0.5 }, { phiA: 0, phiB: 135, n: 50, c: 0.5 }, { phiA: 90, phiB: 45, n: 50, c: -0.5 }, { phiA: 90, phiB: 135, n: 50, c: -0.5 }]);
  check('S picks the sign that makes it largest', local && close(local.S, 2, 1e-12));
  check('no S with three settings or too few pairs', chshFromRecords([exact(0, 45), exact(0, 135), exact(90, 45)]) === null && chshFromRecords([exact(0, 45), exact(0, 135), exact(90, 45), exact(90, 135, 5)]) === null);
  const presets = chshFromRecords([exact(0, 30), exact(0, 90), exact(60, 30), exact(60, 90)]);
  check('S with 0/60 and 30/90 is 3cos30 = 2.60', presets && close(presets.S, 3 * Math.cos(Math.PI / 6), 1e-12), JSON.stringify(presets));
  // sampled pairs at the four settings
  const rnd = seededRandom(2024); const list = [];
  for (const [a, b] of [[0, 45], [0, 135], [90, 45], [90, 135]]) {
    const c = { pp: 0, pm: 0, mp: 0, mm: 0 }; for (let i = 0; i < 1500; i++) c[sampleRun({ phiA: a, phiB: b, random: rnd, dz: 0.02 }).key]++;
    list.push({ phiA: a, phiB: b, n: 1500, c: correlationObserved(c) });
  }
  const sm = chshFromRecords(list);
  check('S from 4 x 1500 sampled pairs within 4 errors of 2.83', sm && Math.abs(sm.S - 2 * Math.SQRT2) < 4 * sm.err, `${sm && sm.S.toFixed(3)} ± ${sm && sm.err.toFixed(3)}`);
  check('error of a counted correlation', close(correlationError(-0.5, 100), Math.sqrt(0.75 / 100), 1e-12) && correlationError(0, 0) === null);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
