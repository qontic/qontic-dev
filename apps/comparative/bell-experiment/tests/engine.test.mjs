// Run with: node apps/comparative/bell-experiment/tests/engine.test.mjs
// Reference values: tests/reference/bell_reference.py (numpy/scipy, written independently).
import { readFileSync } from 'node:fs';
import {
  SIG, S_REL, KICK, MAG_OFFSET, KAPPA, STEPS, singletProbs, correlationQM, correlationObserved, firstSide,
  pairState, freeWidths, dividingPoint, conditionalPacket, velocities, jointDensity, integratePair, positionAt, along, nHat,
  sampleRun, sampleStart, conditionalAt, conditionalWeights, seededRandom, gaussian, chshFromRecords, correlationError,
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
    const [xA, yA, xB, yB] = c.start, [phiA, phiB, dA, dB] = c.args;
    const g = integratePair({ start: { xA, yA, xB, yB }, phiA, phiB, detDistA: dA, detDistB: dB, dz: 0.0025 });
    const at = (z) => { const a = positionAt(g, 'A', z), b = positionAt(g, 'B', z); return [a.x, a.y, b.x, b.y]; };
    for (const [z, want] of [[5, c.at5], [9, c.at9], [g.zEnd, c.end]]) {
      if (!want) continue;
      const got = at(z);
      got.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - want[i])); });
    }
  }
  check('paths equal the Python reference (7 cases, up to 3 distances each; RK4 at dz 0.0025)', worst < 3e-8, `worst ${worst}`);
}

// 3. The closed-form wave against a numerical solution of the Schroedinger equation (FFT,
//    Python reference): velocity field of one branch, while both particles fly, after both
//    kicks, and after A has stopped at its screen. Test parameters, not the app's.
{
  const f = ref.fft, T = f.params;
  const p = { sig: T.sig, sRel: T.srel, beta: T.beta, kappa: T.kappa };
  const nA = { x: f.nAx, y: Math.sqrt(1 - f.nAx ** 2) }, nB = { x: f.nBx, y: Math.sqrt(1 - f.nBx ** 2) };
  const W = { pp: 0, pm: 0, mp: 0, mm: 0 }; W[(f.a > 0 ? 'p' : 'm') + (f.b > 0 ? 'p' : 'm')] = 1;
  let worst = 0, n = 0;
  for (const c of f.checks) for (const r of c.pts) {
    const v = velocities([r.xA, 0, r.xB, 0], c.z, W, nA, nB, T.dA, T.dB, c.z, p);
    worst = Math.max(worst, Math.abs(v[0] - r.vA), Math.abs(v[2] - r.vB)); n++;
  }
  check(`velocity field equals the FFT solution of the Schroedinger equation (${n} points, 3 stages)`, worst < 1e-8, `worst ${worst}`);
  let w2 = 0;
  for (const z of [0, 2, 5, 11, 19]) w2 = Math.max(w2, Math.abs(pairState(z, 50, 50).A.sig - freeWidths(z).sigOne), Math.abs(pairState(z, 50, 50).B.sig - freeWidths(z).sigOne));
  check('width of each beam: decay point and separation spread as masses 2m and m/2', w2 < 1e-12, `worst ${w2}`);
}

// 4. Continuity: d(rho)/dz + sum_i d(rho v_i)/ds_i = 0 for the pair, in all four coordinates
//    (finite differences), with overlapping branches and after A has stopped.
{
  const dA = 7, dB = 9, phiA = 0, phiB = 60, W = singletProbs(phiA, phiB), nA = nHat(phiA), nB = nHat(phiB);
  const rho = (s, z) => jointDensity(s, z, W, nA, nB, dA, dB);
  let worst = 0;
  for (const z of [2, 4.05, 4.6, 6.1, 6.6, 7.5, 8.3]) {
    const st = pairState(z, dA, dB), sr = freeWidths(Math.min(z, dA)).sRel;
    for (const [Rx, Ry, px, py, a] of [[0.05, -0.08, 0.5, -0.3, 1], [-0.1, 0.04, -0.4, 0.2, -1], [0.02, 0.1, 0.1, 0.6, 1]]) {
      const s = [Rx + px * sr / 2 + a * st.A.c * nA.x, Ry + py * sr / 2 + a * st.A.c * nA.y, Rx - px * sr / 2 + st.B.c * nB.x, Ry - py * sr / 2 + st.B.c * nB.y];
      const h = 1e-4, hs = 1e-6;
      const dz = (rho(s, z + h) - rho(s, z - h)) / (2 * h);
      let div = 0;
      for (let i = 0; i < 4; i++) {
        const sp = s.slice(), sm = s.slice(); sp[i] += hs; sm[i] -= hs;
        div += (rho(sp, z) * velocities(sp, z, W, nA, nB, dA, dB)[i] - rho(sm, z) * velocities(sm, z, W, nA, nB, dA, dB)[i]) / (2 * hs);
      }
      worst = Math.max(worst, Math.abs(dz + div) / rho(s, z));
    }
  }
  check('continuity equation holds for the pair (4 coordinates, overlapping branches, A stopped)', worst < 1e-4, `worst ${worst}`);
}

// 5. Results follow from the starting positions.
{
  // First particle (B's magnet much later): A goes up if, at its magnet, it lies above the centre
  // of its packet given where B is (the conditional wave). Not simply above the axis.
  const rnd = seededRandom(31); let ok = true, ownAxis = 0; const N = 300;
  for (let i = 0; i < N; i++) {
    const r = sampleRun({ phiA: 0, phiB: 70, detDistA: 7, detDistB: 14, random: rnd, dz: 0.02 });
    const zm = 7 - MAG_OFFSET, m = pairState(zm, 7, 14).m, k = -m.Pab / m.Paa;
    const a = positionAt(r.grid, 'A', zm), b = positionAt(r.grid, 'B', zm);
    // allowed to miss only within 1% of the conditional width of the centre
    const off = along({ x: a.x - k * b.x, y: a.y - k * b.y }, nHat(0));
    ok &&= r.A.isUp === off > 0 || Math.abs(off) < 0.01 * Math.sqrt(0.5 / m.Paa);
    if (r.A.isUp === along(a, nHat(0)) > 0) ownAxis++;
  }
  check('first particle: goes up iff above the centre of its packet given the other particle (to 1% of its width)', ok);
  check('first particle: its own side of the axis is not enough (decides < 80% of pairs)', ownAxis / N < 0.8, String(ownAxis / N));
  // Either particle: at its magnet it goes up iff it lies above its dividing point (the point
  // that splits its conditional packet in the ratio of its branch weights). First and second
  // particle, four settings.
  let divOk = true; const bad = [];
  for (const [phiB, dA, dB] of [[60, 7, 14], [120, 7, 10], [30, 12, 7], [90, 9, 15]]) {
    const rr = seededRandom(phiB + dA);
    for (let i = 0; i < 120; i++) {
      const run = sampleRun({ phiA: 0, phiB, detDistA: dA, detDistB: dB, random: rr, dz: 0.01 });
      for (const side of ['A', 'B']) {
        const d = side === 'A' ? dA : dB, zm = d - MAG_OFFSET, n = side === 'A' ? nHat(0) : nHat(phiB);
        const q = dividingPoint(run, zm, side), off = along({ x: q.own.x - q.x, y: q.own.y - q.y }, n);
        const sc = Math.sqrt(0.5 / (side === 'A' ? pairState(zm, dA, dB).m.Paa : pairState(zm, dA, dB).m.Pbb));
        if (!(run[side].isUp === off > 0 || Math.abs(off) < 0.01 * sc)) { divOk = false; bad.push(`${phiB} ${side} ${off / sc}`); }
      }
    }
  }
  check('each particle goes up iff above its dividing point at its magnet (960 cases)', divOk, bad.slice(0, 4).join('; '));
  // The plotted conditional packet decides the same way: at its magnet a particle goes up iff u > divide.
  {
    let agree = true; const rr = seededRandom(7);
    for (let i = 0; i < 100; i++) {
      const run = sampleRun({ phiA: 0, phiB: 60, detDistA: 7, detDistB: 14, random: rr, dz: 0.01 });
      for (const [side, d] of [['A', 7], ['B', 14]]) {
        const cp = conditionalPacket(run, d - MAG_OFFSET, side);
        agree &&= (run[side].isUp === cp.u > cp.divide) || Math.abs(cp.u - cp.divide) < 0.01 * cp.sig;
      }
    }
    const early = conditionalPacket(sampleRun({ phiA: 0, phiB: 60, start: { xA: 0, yA: 0.02, xB: 0, yB: 0.01 } }), 2, 'B');
    check('plotted packet: the particle goes up iff above the dashed line (200 cases); centred divide before any magnet', agree && Math.abs(early.divide - early.centre) < 1e-9 && early.c === 0);
  }
  // The same starts can give different results when the order of the magnets is swapped.
  const st = { xA: -0.12030596298015879, yA: 0.08524964476180404, xB: -0.10764439810336927, yB: 0.07594103760675129 };
  const ab = sampleRun({ phiA: 0, phiB: 60, detDistA: 7, detDistB: 14, start: st, dz: 0.02 });
  const ba = sampleRun({ phiA: 0, phiB: 60, detDistA: 14, detDistB: 7, start: st, dz: 0.02 });
  check('same starts, order swapped: the results change', ab.key === 'pm' && ba.key === 'pp', `${ab.key} ${ba.key}`);
  let opp = true; const rnd2 = seededRandom(77);
  for (let i = 0; i < 300; i++) for (const [dA, dB] of [[7, 14], [8, 8], [9, 8.5]]) {
    const r = sampleRun({ phiA: 40, phiB: 40, detDistA: dA, detDistB: dB, random: rnd2, dz: 0.02 });
    opp &&= r.A.isUp !== r.B.isUp;
  }
  check('same axis: results always opposite (also with equal or nearly equal distances)', opp);
}

// 6. Statistics: starts drawn from |Psi|^2 give the Born probabilities (4 standard errors),
//    and the positions stay distributed as the wave says (equivariance, Kolmogorov-Smirnov):
//    the beam of B along its axis, and the separation of the two particles.
{
  const N = 6000; let ok = true, ks = true; const lines = [];
  const ksD = (xs, cdf) => { xs.sort((x, y) => x - y); let D = 0; xs.forEach((u, i) => { D = Math.max(D, Math.abs(cdf(u) - (i + 0.5) / xs.length)); }); return D; };
  for (const [a, b, dA, dB, zMid] of [[0, 60, 7, 14, 12.5], [0, 90, 14, 7, 6], [30, 150, 8, 8, 7], [0, 45, 7, 8.2, 7.6]]) {
    const rnd = seededRandom(4321 + a + 3 * b + dA);
    const counts = { pp: 0, pm: 0, mp: 0, mm: 0 }; const mid = [], sep = [];
    for (let i = 0; i < N; i++) {
      const r = sampleRun({ phiA: a, phiB: b, detDistA: dA, detDistB: dB, random: rnd, dz: 0.02 });
      counts[r.key]++;
      mid.push(along(positionAt(r.grid, 'B', zMid), nHat(b)));
      sep.push(positionAt(r.grid, 'A', 2).x - positionAt(r.grid, 'B', 2).x);
    }
    const p = singletProbs(a, b);
    for (const k of Object.keys(p)) {
      const se = Math.sqrt(Math.max(p[k] * (1 - p[k]), 1e-9) / N);
      if (Math.abs(counts[k] / N - p[k]) > 4 * se) { ok = false; lines.push(`${a},${b} ${k}: ${counts[k] / N} vs ${p[k]}`); }
    }
    // B along its axis at zMid: half in each branch, whatever A does
    const st = pairState(zMid, dA, dB).B;
    const D1 = ksD(mid, (u) => 0.5 * Phi((u - st.c) / st.sig) + 0.5 * Phi((u + st.c) / st.sig));
    // separation before any magnet: Gaussian of width freeWidths(2).sRel
    const D2 = ksD(sep, (u) => Phi(u / freeWidths(2).sRel));
    if (D1 > 1.63 / Math.sqrt(N) || D2 > 1.63 / Math.sqrt(N)) { ks = false; lines.push(`${a},${b} KS ${D1} ${D2}`); }
  }
  check('sampled pairs give the Born probabilities (4 settings, 6000 pairs each)', ok, lines.join('; '));
  check('positions stay distributed as the wave (beam of B and separation, KS at 1%)', ks, lines.join('; '));
}

// 7. Starts, conditional state and bookkeeping.
{
  const g = seededRandom(5); let sR = 0, sS = 0; const M = 40000;
  for (let i = 0; i < M; i++) { const st = sampleStart(g); sR += ((st.xA + st.xB) / 2) ** 2; sS += (st.xA - st.xB) ** 2; }
  check('starts: decay point spread SIG, separation spread S_REL', Math.abs(Math.sqrt(sR / M) / SIG - 1) < 0.02 && Math.abs(Math.sqrt(sS / M) / S_REL - 1) < 0.02);
  const r = sampleRun({ phiA: 0, phiB: 60, detDistA: 7, detDistB: 14, start: { xA: 0, yA: 0.035, xB: 0, yB: 0.025 } });
  const early = conditionalAt(r, 3), late = conditionalAt(r, 6.9);
  check('before any magnet each side has two equal branches', close(early.A.up, 0.5, 1e-9) && close(early.B.up, 0.5, 1e-9) && Math.abs(early.A.inBranch) < 1e-9);
  const w = conditionalWeights(0, 60, 1);
  check('after A takes its up branch, the far side has weights sin^2 and cos^2 of half the angle', late.A.inBranch > 0.999 && close(late.B.up, w.up, 1e-3) && close(w.up, 0.25, 1e-12), JSON.stringify(late));
  check('closer screen fires first, A on a tie', firstSide(7, 14) === 'A' && firstSide(14, 7) === 'B' && firstSide(5, 5) === 'A');
  check('paths start at the source and end on the screens', r.A.pts[0].z === 0 && close(r.A.pts[STEPS].z, -7, 1e-12) && close(r.B.pts[STEPS].z, 14, 1e-12) && Math.abs(r.A.pts[STEPS].u - KICK) < 4 * pairState(7, 7, 14).A.sig);
  check('record key matches the two results', r.key === (r.A.isUp ? 'p' : 'm') + (r.B.isUp ? 'p' : 'm'));
  check('branch centres reach KICK at the screen', close(pairState(7, 7, 14).A.c, KICK, 1e-12) && close(KAPPA * MAG_OFFSET, KICK, 1e-12));
  check('the beam fits the magnet gap (3.5 widths < 0.5 at the farthest magnet)', 3.5 * pairState(20 - MAG_OFFSET, 20, 20).A.sig < 0.5, String(pairState(17, 20, 20).A.sig));
  let s = 0, s2 = 0; const gg = seededRandom(9); for (let i = 0; i < 40000; i++) { const x = gaussian(gg); s += x; s2 += x * x; }
  check('Gaussian sampler: mean 0, variance 1', Math.abs(s / 40000) < 0.02 && Math.abs(s2 / 40000 - 1) < 0.03);
  check('empty record has no correlation', correlationObserved({ pp: 0, pm: 0, mp: 0, mm: 0 }) === null);
}

// 8. Bell test bookkeeping.

{
  // a set that uses 0° and 180° for A (one axis, signs swapped) is not a Bell test: S must use 0°/90°
  const recs = [];
  for (const a of [180, 0, 90]) for (const b of [45, 135]) recs.push({ phiA: a, phiB: b, n: 100, c: correlationQM(a, b) });
  const s = chshFromRecords(recs);
  check('S skips angle sets that repeat an axis (A at 0°, 90°, 180°)', s && Math.abs(s.S - 2 * Math.SQRT2) < 1e-9 && ![s.a, s.a2].includes(180) || (s && [s.a, s.a2].sort().join() !== '0,180' && Math.abs(s.S - 2 * Math.SQRT2) < 1e-9), JSON.stringify(s));
}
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
