// The master equation for the molecule's density matrix ρ(x, x′, s) (js/physics/master.js). One id per check:
//   node tests/master-equation.test.mjs P2-reference | P2-positivity | P2-localisation | P2-p0 | P2-histories   (no id: all)
// Exit 0: pass; 1: fail; 3: unknown id. Each check prints PASS or FAIL with the measured numbers.
import fs from 'node:fs';
import { Setup } from '../js/physics/apparatus.js';
import { initialRho, evolveRho, trace, hermiticity, choleskyOk, density, historyPsi } from '../js/physics/master.js';
import { harmonics, visibility } from '../js/physics/predict.js';
import { decoherenceRateIsotropic, collisionRate, thermalWavelength, etaGauss, rateInfo, kappa, IGauss, pathSeparation } from '../js/physics/scattering.js';
import { GASES, FIG2 } from '../js/physics/constants.js';
import { uniform } from '../js/physics/numerics.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };
const SMALL = { N: 256, W: 5.45 };   // 11 periods, 43 nm points: fast, and the same grid as the Python fixture

const CHECKS = {
  // JS ρ against tests/reference/master.py (same equation and scheme, written independently in NumPy)
  'P2-reference'() {
    const ref = JSON.parse(fs.readFileSync(new URL('./fixtures/master-reference.json', import.meta.url), 'utf8')), st = ref.stride, out = [];
    let worst = 0;
    for (const c of ref.cases) {
      const S = new Setup(c.setup), snaps = {};
      const { rho, trans } = evolveRho(S, { nbar: c.nbar, ell: c.ell, steps: ref.steps, onStep: (s, r) => { if (Math.abs(s - 0.25) < 1e-9) snaps.quarter = { N: r.N, re: r.re.slice(), im: r.im.slice() }; } });
      const err = (r, p) => {
        let num = 0, den = 0; const N = r.N;
        p.diag.forEach((v, i) => { num += (r.re[i * N + i] - v) ** 2; den += v * v; });
        const n = Math.ceil(N / st);
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const k = a * st * N + b * st, q = a * n + b; num += (r.re[k] - p.sub_re[q]) ** 2 + (r.im[k] - p.sub_im[q]) ** 2; den += p.sub_re[q] ** 2 + p.sub_im[q] ** 2; }
        return Math.sqrt(num / den);
      };
      const e = Math.max(err(snaps.quarter, c.quarter), err(rho, c.end), Math.abs(trans / c.trans - 1));
      worst = Math.max(worst, e); out.push(`${c.name} ${e.toExponential(1)}`);
    }
    return say(worst < 1e-4, 'P2-reference', `largest relative error of ρ (s = ¼ and s = 1, diagonal and a 16×16 sub-grid) and of the G2 transmission against NumPy: ${out.join(', ')} (limit 1e-4)`);
  },

  // Hermitian, trace 1 between the gratings (after G2: constant, equal to the transmission), smallest eigenvalue > −1e-10
  'P2-positivity'() {
    const out = []; let ok = true;
    for (const [nbar, ell, setup] of [[0.8, 0.05, SMALL], [2.0, 0.2, { ...SMALL, d: 0.9, v: 140 }], [3.0, 0.05, SMALL]]) {
      const S = new Setup(setup); let herm = 0, trErr = 0, eig = true, trans = 1;
      evolveRho(S, { nbar, ell, steps: 60, onStep: (s, r) => {
        herm = Math.max(herm, hermiticity(r));
        const t = trace(S, r); if (Math.abs(s - 0.5) < 1e-9) trans = t; trErr = Math.max(trErr, Math.abs(t / (s < 0.5 ? 1 : trans) - 1));
        if ([0.25, 0.5, 0.75, 1].some(q => Math.abs(s - q) < 1e-9)) eig = eig && choleskyOk(S, r, 1e-10);
      } });
      ok = ok && herm < 1e-12 && trErr < 1e-10 && eig;
      out.push(`n̄ = ${nbar}, ℓ = ${ell * 1e3} nm: |ρ − ρ†|/max|ρ| ≤ ${herm.toExponential(1)}, |Tr ρ − 1| ≤ ${trErr.toExponential(1)}, ρ·dx + 1e-10·I positive definite at s = ¼, ½, ¾, 1: ${eig}`);
    }
    return say(ok, 'P2-positivity', out.join('; ') + ' (after G2 the trace is that of the transmitted molecules, normalised)');
  },

  // F(Δx): Δx² at small Δx, Γ_tot at large Δx, for the physical isotropic rate (all gases) and the master equation's kernel
  'P2-localisation'() {
    const slopeOf = (f, x0, x1) => { const xs = Array.from({ length: 9 }, (_, i) => x0 * (x1 / x0) ** (i / 8)), lx = xs.map(Math.log), ly = xs.map(x => Math.log(f(x))); const mx = lx.reduce((a, b) => a + b) / 9, my = ly.reduce((a, b) => a + b) / 9; return lx.reduce((a, x, i) => a + (x - mx) * (ly[i] - my), 0) / lx.reduce((a, x) => a + (x - mx) ** 2, 0); };
    const out = []; let ok = true;
    for (const g of Object.keys(GASES)) {
      const lth = thermalWavelength(g, 300), G = collisionRate(g, 0.5, 300, 117), F = x => decoherenceRateIsotropic(g, 0.5, 300, 117, x);
      const slope = slopeOf(F, 1e-4 * lth, 1e-2 * lth), sat = F(1e3 * lth) / G;
      ok = ok && Math.abs(slope - 2) < 0.05 && Math.abs(sat - 1) < 0.01;
      if (g === 'CH4' || g === 'Xe') out.push(`${g} (λ_th = ${(lth * 1e3).toFixed(1)} pm): slope ${slope.toFixed(4)}, F(10³ λ_th)/Γ_tot = ${sat.toFixed(5)}`);
    }
    const nbar = 0.8, ell = 0.05, Fm = x => nbar * (1 - etaGauss(x, ell)), sm = slopeOf(Fm, 1e-3 * ell, 1e-1 * ell), satm = Fm(50 * ell) / nbar;
    ok = ok && Math.abs(sm - 2) < 0.05 && Math.abs(satm - 1) < 0.01;
    out.push(`master-equation kernel n̄[1 − η(Δx)] (ℓ = 50 nm): slope ${sm.toFixed(4)}, F(50ℓ)/n̄ = ${satm.toFixed(5)}`);
    return say(ok, 'P2-localisation', `isotropic scattering, 9 gases at 300 K (fit over 10⁻⁴…10⁻² λ_th; Γ_tot = nσ_eff v): ${out.join('; ')} (limits: slope 2 ± 0.05, saturation within 1 %)`);
  },

  // p₀ from V(p) of the master equation, CH₄ at 300 K and 117 m/s, against Hornberger et al. 2003: (0.81 ± 0.12) × 10⁻⁶ mbar
  'P2-p0'() {
    const S = new Setup(SMALL), V = nbar => visibility(harmonics(S, density(S, evolveRho(S, { nbar, steps: 60 }).rho))), V0 = V(0);
    const ps = [0.3, 0.6, 1.2], fitP0 = model => { const k = kappa(S.d, S.v); let sxy = 0, sxx = 0; for (const p of ps) { const nb = k * rateInfo('CH4', p, 300, S.v, S.d, model).n_eff, y = Math.log(V(nb) / V0); sxy += p * y; sxx += p * p; } return -sxx / sxy; };
    const res = Object.fromEntries(['measured', 'theory', 'vdw'].map(m => [m, fitP0(m)]));
    // the published points of Fig. 2 alone (read off the figure): least squares of ln V against p
    const n = FIG2.length, mx = FIG2.reduce((a, [p]) => a + p, 0) / n, my = FIG2.reduce((a, [, v]) => a + Math.log(v), 0) / n;
    const slope = FIG2.reduce((a, [p, v]) => a + (p - mx) * (Math.log(v) - my), 0) / FIG2.reduce((a, [p]) => a + (p - mx) ** 2, 0), p0Fig = -1 / slope;
    const within = p => Math.abs(p - 0.81) <= 0.12, sig = p => ((p - 0.81) / 0.12).toFixed(2);
    const ok = within(res.measured) && within(res.theory) && within(p0Fig);
    return say(ok, 'P2-p0', `fit of V(p)/V₀ = e^(−p/p₀) to the master equation at p = 0.3, 0.6, 1.2 × 10⁻⁶ mbar: measured-p₀ model ${res.measured.toFixed(3)} (${sig(res.measured)}σ; calibrated to the data), authors' theory ${res.theory.toFixed(3)} (${sig(res.theory)}σ), Fig. 2 points alone ${p0Fig.toFixed(3)} (${sig(p0Fig)}σ); paper (0.81 ± 0.12). Discrepancy: the van der Waals model (Eq. 6, eikonal cross-section from C₆ alone, full Maxwell average) gives ${res.vdw.toFixed(3)} (+${sig(res.vdw)}σ), 18–25 % above the authors' full scattering theory for every gas.`);
  },

  // E[ψψ†] over 2,000 Poisson histories (entry place, collisions, Gaussian kicks, G2 mask) against ρ at s = 1
  'P2-histories'() {
    const S = new Setup(SMALL), nbar = 0.8, ell = 0.05, M = 2000, N = S.N, { rho } = evolveRho(S, { nbar, ell, steps: 60 });
    const gauss = (a, w, k = 0) => ({ re: Float64Array.from(S.x, x => Math.exp(-(((x - a) / w) ** 2) / 2) * Math.cos(k * x)), im: Float64Array.from(S.x, x => Math.exp(-(((x - a) / w) ** 2) / 2) * Math.sin(k * x)) });
    const sum = (a, b) => ({ re: a.re.map((v, i) => v + b.re[i]), im: a.im.map((v, i) => v + b.im[i]) });
    const probes = [['packet at 0', gauss(0, 0.3)], ['packet at +1.5 µm', gauss(1.5, 0.3)], ['packet at −2.5 µm, k = 8/µm', gauss(-2.5, 0.4, 8)], ['two packets d/2 apart (coherence)', sum(gauss(-S.d / 4, 0.15), gauss(S.d / 4, 0.15))]];
    const overlapSq = (phi, re, im) => { let a = 0, b = 0; for (let i = 0; i < N; i++) { a += phi.re[i] * re[i] + phi.im[i] * im[i]; b += phi.re[i] * im[i] - phi.im[i] * re[i]; } return (a * a + b * b) * S.dx * S.dx; };
    const expect = phi => { let s = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const k = i * N + j, ar = phi.re[i], ai = -phi.im[i], br = phi.re[j], bi = phi.im[j]; const pr = ar * br - ai * bi, pi = ar * bi + ai * br; s += pr * rho.re[k] - pi * rho.im[k]; } return s * S.dx * S.dx; };
    const harm = (re, im) => { let a = 0, b = 0; for (let i = 0; i < N; i++) { const p = re[i] * re[i] + im[i] * im[i], t = -2 * Math.PI * S.x[i] / S.d; a += p * Math.cos(t); b += p * Math.sin(t); } return [a * S.dx, b * S.dx]; };
    let ctr = 0; const rand = () => uniform(20261110, ctr++, 0);
    const obs = Array.from({ length: probes.length + 2 }, () => [0, 0]);
    for (let h = 0; h < M; h++) {
      const { re, im } = historyPsi(S, { nbar, ell, rand }), vals = [...probes.map(([, phi]) => overlapSq(phi, re, im)), ...harm(re, im)];
      vals.forEach((v, i) => { obs[i][0] += v; obs[i][1] += v * v; });
    }
    const dg = density(S, rho), hr = harm(Float64Array.from(dg, Math.sqrt), new Float64Array(N));
    const theory = [...probes.map(([, phi]) => expect(phi)), ...hr], names = [...probes.map(([n]) => n), 'first harmonic Re', 'first harmonic Im'];
    const z = obs.map(([s1, s2], i) => { const m = s1 / M, sd = Math.sqrt(Math.max(1e-300, s2 / M - m * m) / M); return (m - theory[i]) / sd; });
    const ok = z.every(v => Math.abs(v) < 3);
    return say(ok, 'P2-histories', `${M} histories (n̄ = ${nbar}, ℓ = 50 nm, seed 20261110) against ρ at s = 1: ${names.map((n, i) => `${n} z = ${z[i].toFixed(2)}`).join('; ')} (limit |z| < 3)`);
  },
};

const ids = process.argv.slice(2).filter(a => a.startsWith('P'));
if (ids.some(id => !CHECKS[id])) { console.log(`unknown id: ${ids.filter(id => !CHECKS[id]).join(', ')} (known: ${Object.keys(CHECKS).join(', ')})`); process.exit(3); }
let ok = true;
for (const id of ids.length ? ids : Object.keys(CHECKS)) { const t0 = performance.now(); ok = CHECKS[id]() && ok; console.log(`      (${((performance.now() - t0) / 1000).toFixed(1)} s)`); }
process.exit(ok ? 0 : 1);
