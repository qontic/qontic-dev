// Run with: node apps/comparative/bell-experiment/tests/engine.test.mjs
import { readFileSync } from 'node:fs';
import {
  STEPS, KICK, SIG, singletProbs, correlationQM, correlationObserved, firstSide,
  integrateGuidance, sampleRun, conditionalWeights, seededRandom, nHat,
} from '../js/bell-engine.js';

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log(`ok    ${name}`); }
  else { failed++; console.log(`FAIL  ${name} ${detail}`); }
}
const close = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. The port reproduces the published bundle (numbers recorded by running its own functions).
const ref = JSON.parse(readFileSync(new URL('./published-reference.json', import.meta.url)));
{
  let worst = 0, sameOutcome = true;
  for (const c of ref.traj) {
    const r = integrateGuidance(...c.args);
    sameOutcome &&= r.isUp === c.isUp;
    const e = r.pts[STEPS], m = r.pts[90];
    worst = Math.max(worst, ...[e.x - c.end[0], e.y - c.end[1], e.z - c.end[2], m.x - c.mid[0], m.y - c.mid[1], m.z - c.mid[2]].map(Math.abs));
  }
  check('trajectories equal the published bundle', worst < 1e-12 && sameOutcome, `worst ${worst}`);
  let worstP = 0;
  for (const p of ref.probs) {
    const q = singletProbs(p.a, p.b);
    worstP = Math.max(worstP, ...['pp', 'pm', 'mp', 'mm'].map((k) => Math.abs(q[k] - p[k])));
  }
  check('probabilities equal the published bundle', worstP < 1e-15, `worst ${worstP}`);
}

// 2. Singlet probabilities and correlation.
{
  let ok = true;
  for (let a = 0; a <= 180; a += 15) for (let b = 0; b <= 180; b += 15) {
    const p = singletProbs(a, b);
    ok &&= close(p.pp + p.pm + p.mp + p.mm, 1, 1e-12);
    ok &&= close(p.pp + p.pm, 0.5, 1e-12) && close(p.pp + p.mp, 0.5, 1e-12); // each side alone: 50/50
    ok &&= close(p.pp + p.mm - p.pm - p.mp, correlationQM(a, b), 1e-12);
  }
  check('probabilities sum to 1, marginals are 1/2, C = -cos(delta)', ok);
  const same = singletProbs(40, 40);
  check('same axis: outcomes always opposite', same.pp === 0 && same.mm === 0 && close(same.pm, 0.5, 1e-15));
  // Spin-1/2 settings: a = 0, a' = 90, b = 45, b' = 135 degrees. (0, 45, 22.5, 67.5 are the
  // settings for photon polarisation, where the correlation goes as cos 2*delta.)
  const s = Math.abs(correlationQM(0, 45) - correlationQM(0, 135) + correlationQM(90, 45) + correlationQM(90, 135));
  check('CHSH combination at 0, 90, 45, 135 degrees is 2*sqrt(2)', close(s, 2 * Math.SQRT2, 1e-12), String(s));
}

// 3. Guidance of the particle measured first.
{
  let ok = true, endOk = true;
  for (let i = 0; i < 400; i++) {
    const x0 = (i / 399 - 0.5) * 2 * SIG;
    if (Math.abs(x0) < 1e-9) continue;
    const r = integrateGuidance(x0, 30, -1, 7);
    ok &&= r.isUp === x0 > 0; // the outcome is the side of the axis the particle starts on
    const n = nHat(30), e = r.pts[STEPS];
    const along = e.x * n.x + e.y * n.y;
    endOk &&= Math.abs(along) <= KICK + SIG + 1e-9 && close(e.z, -7, 1e-12) && r.pts[0].z === 0;
  }
  check('first outcome is set by the starting side', ok);
  check('paths end on the screen, within the branches', endOk);
  const forced = integrateGuidance(0.3, 0, 1, 14, 60, false);
  check('second particle ends on the branch given by the first result', forced.isUp === false && forced.pts[STEPS].y < 0);
}

// 4. Statistics of sampled pairs against the Born probabilities (4 standard errors).
{
  const N = 40000;
  let ok = true; const lines = [];
  for (const [a, b, dA, dB] of [[0, 90, 7, 14], [0, 0, 7, 14], [0, 60, 7, 14], [30, 150, 14, 7], [10, 135, 5, 5], [0, 22.5, 12, 3]]) {
    const rnd = seededRandom(1234 + a * 7 + b);
    const counts = { pp: 0, pm: 0, mp: 0, mm: 0 };
    for (let i = 0; i < N; i++) counts[sampleRun({ phiA: a, phiB: b, detDistA: dA, detDistB: dB, random: rnd }).key]++;
    const p = singletProbs(a, b);
    for (const k of Object.keys(p)) {
      const se = Math.sqrt(Math.max(p[k] * (1 - p[k]), 1e-9) / N);
      if (Math.abs(counts[k] / N - p[k]) > 4 * se + 1e-9) { ok = false; lines.push(`${a},${b} ${k}: ${counts[k] / N} vs ${p[k]}`); }
    }
    const c = correlationObserved(counts);
    if (Math.abs(c - correlationQM(a, b)) > 4 / Math.sqrt(N)) { ok = false; lines.push(`${a},${b} C: ${c} vs ${correlationQM(a, b)}`); }
  }
  check('sampled coincidences match the Born probabilities', ok, lines.join('; '));
}

// 5. Order of the measurements and bookkeeping.
{
  check('closer detector fires first, A on a tie', firstSide(7, 14) === 'A' && firstSide(14, 7) === 'B' && firstSide(5, 5) === 'A');
  const r1 = sampleRun({ phiA: 0, phiB: 90, detDistA: 7, detDistB: 14, random: seededRandom(5) });
  const r2 = sampleRun({ phiA: 0, phiB: 90, detDistA: 14, detDistB: 7, random: seededRandom(5) });
  check('collapse step is the ratio of the distances', r1.collapseStep === 60 && r2.collapseStep === 60 && r1.first === 'A' && r2.first === 'B');
  check('record key matches the two outcomes', r1.key === (r1.A.isUp ? 'p' : 'm') + (r1.B.isUp ? 'p' : 'm'));
  const w = conditionalWeights(0, 60, 1);
  check('conditional weights: sin^2 and cos^2 of half the angle', close(w.up, 0.25, 1e-12) && close(w.down, 0.75, 1e-12));
  check('empty record has no correlation', correlationObserved({ pp: 0, pm: 0, mp: 0, mm: 0 }) === null);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
