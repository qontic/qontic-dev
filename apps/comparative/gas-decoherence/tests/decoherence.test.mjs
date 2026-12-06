// Decoherence checks.   node tests/decoherence.test.mjs
// 1. The localisation rate Γ(Δx) grows as Δx² when Δx is small compared with the gas thermal wavelength and saturates
//    at the total scattering rate Γ_tot when Δx is large (isotropic-scattering limit; also the Gaussian teaching model).
// 2. With a fixed seed, the molecules' histories (shared by all three views) reproduce the predicted G3-plane pattern.
import assert from 'node:assert/strict';
import { collisionRate, thermalWavelength, decoherenceRateIsotropic, decoherenceRateGauss, decoherenceRateVdw, bA } from '../js/physics/scattering.js';
import { GASES } from '../js/physics/constants.js';
import { parseParams, setupFrom, predict, nsimFn } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { chiSquare, uniform } from '../js/physics/numerics.js';

const T = 300, v = 117, p = 0.5;
for (const gas of Object.keys(GASES)) {
  const lth = thermalWavelength(gas, T), G = collisionRate(gas, p, T, v), F = dx => decoherenceRateIsotropic(gas, p, T, v, dx);
  const slope = Math.log(F(2e-3 * lth) / F(1e-3 * lth)) / Math.log(2);
  assert(Math.abs(slope - 2) < 1e-3, `${gas}: small-Δx slope ${slope}`);
  const sat = F(200 * lth) / G;
  assert(Math.abs(sat - 1) < 2e-3 && F(200 * lth) <= G * (1 + 1e-12), `${gas}: saturation ${sat}`);
  if (gas === 'CH4') console.log(`PASS  CH₄ (λ_th = ${(lth * 1e3).toFixed(1)} pm): Γ(Δx) ∝ Δx^${slope.toFixed(4)} at Δx = 10⁻³ λ_th, and Γ(200 λ_th)/Γ_tot = ${sat.toFixed(5)} (Γ_tot = ${(G * 1e-3).toFixed(3)} per ms at p = 0.5 × 10⁻⁶ mbar)`);
}
console.log(`PASS  isotropic-scattering limit: slope 2 below and saturation at Γ_tot above the thermal wavelength for all ${Object.keys(GASES).length} gases`);
{
  const G = collisionRate('CH4', p, T, v), Fg = dx => decoherenceRateGauss('CH4', p, T, v, dx);
  const slope = Math.log(Fg(2) / Fg(1)) / Math.log(2), sat = Fg(5000) / G;   // Δx in nm; ℓ = 50 nm
  assert(Math.abs(slope - 2) < 1e-3 && Math.abs(sat - 1) < 1e-9, `Gaussian ${slope} ${sat}`);
  const Fv = dx => decoherenceRateVdw('CH4', p, T, v, dx), satV = Fv(50 * bA('CH4', v)) / G;
  assert(Math.abs(satV - 1) < 2e-3, `vdW saturation ${satV}`);   // the reference's η table ends at 4 b_A with η = 0.0013
  console.log(`PASS  Gaussian teaching model (ℓ = 50 nm): slope ${slope.toFixed(4)} for Δx ≪ ℓ, saturates at Γ_tot; van der Waals eikonal: Γ(50 b_A)/Γ_tot = ${satV.toFixed(4)} (its η table ends at 4 b_A)`);
}

// The histories: same random numbers → same clicks in every view; their histogram matches the prediction.
{
  const prm = parseParams({ gas: 'CH4', p: 0.5 }), S = setupFrom(prm), nf = nsimFn(S, prm), pr = predict(S, prm, 2001);
  const w = S.visWindow(), bins = 40, counts = new Float64Array(bins), N = 10000, t0 = performance.now();
  let hits = 0, k = 0;
  const xs = [];
  while (hits < N) {
    const h = history(S, draws(S, 4321, k++, nf, prm.dv), { det: prm.det });
    if (h.hit === null) continue;
    xs.push(h.hit); hits++;
    const b = Math.floor((h.hit + w) / (2 * w) * bins); if (b >= 0 && b < bins) counts[b]++;
  }
  // expected counts: N ∫_bin P dx (P normalised over the counted window)
  const exp = new Float64Array(bins), dx = pr.x[1] - pr.x[0];
  pr.x.forEach((x, i) => { const b = Math.floor((x + w) / (2 * w) * bins); if (b >= 0 && b < bins && x < w) exp[b] += pr.gas[i] * dx; });
  const tot = exp.reduce((a, c) => a + c, 0); for (let b = 0; b < bins; b++) exp[b] *= N / tot;
  const chi = chiSquare(counts, exp);
  assert(chi.p > 0.01, `histories vs prediction p = ${chi.p}`);
  const again = []; let k2 = 0;
  while (again.length < 200) { const h = history(S, draws(S, 4321, k2++, nf, prm.dv), { det: prm.det }); if (h.hit !== null) again.push(h.hit); }
  assert.deepEqual(again, xs.slice(0, 200), 'a fixed seed reproduces the same clicks');
  console.log(`PASS  10,000 molecules with CH₄ at 0.5 × 10⁻⁶ mbar (seed 4321, ${k} launched, ${((performance.now() - t0) / 1000).toFixed(1)} s): clicks vs predicted pattern χ² = ${chi.chi2.toFixed(1)}, dof = ${chi.dof}, p = ${chi.p.toFixed(3)}; the same seed gives the same clicks`);
}

// The visibility of the clicks: projected on the predicted fringe phase it is unbiased (reference analysis.py); the
// magnitude |Σ e^{2πix/d}| alone would give about √π/√N for clicks with no fringes at all.
{
  const { clickVisibility } = await import('../js/ui/plots.js');
  const prm = parseParams({ gas: 'CH4', p: 0.5 }), S = setupFrom(prm), nf = nsimFn(S, prm), pr = predict(S, prm), w = S.visWindow();
  const xs = []; for (let k = 0; xs.length < 10000; k++) { const h = history(S, draws(S, 99, k, nf, prm.dv), { det: prm.det }); if (h.hit !== null && Math.abs(h.hit) < w) xs.push(h.hit); }
  const v = clickVisibility(xs, S.d, pr.phase);
  assert(Math.abs(v.V - pr.V) < 3 * v.err, `V = ${v.V} ± ${v.err} vs predicted ${pr.V}`);
  let sumP = 0, sumM = 0; const T = 400, n = 100;
  for (let t = 0; t < T; t++) { const u = Array.from({ length: n }, (_, i) => (uniform(5, t * n + i, 0) - 0.5) * 2 * w); sumP += clickVisibility(u, S.d, pr.phase).V; sumM += 2 * Math.hypot(...u.reduce(([a, b], x) => [a + Math.cos(2 * Math.PI * x / S.d), b + Math.sin(2 * Math.PI * x / S.d)], [0, 0])) / n; }
  assert(Math.abs(sumP / T) < 3 * Math.sqrt(2 / n / T), `projected estimator on fringe-free clicks: ${sumP / T}`);
  console.log(`PASS  click visibility (projected on the fringe phase): ${v.V.toFixed(3)} ± ${v.err.toFixed(3)} vs predicted ${pr.V.toFixed(3)} from 10,000 clicks; on fringe-free clicks (N = ${n}) it averages ${(sumP / T).toFixed(4)}, the magnitude ${(sumM / T).toFixed(3)}`);
}

