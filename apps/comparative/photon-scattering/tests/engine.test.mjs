// node tests/engine.test.mjs
import { readFileSync } from 'node:fs';
import * as E from '../js/physics/engine.js';
const fx = JSON.parse(readFileSync(new URL('./fixtures/python-reference.json', import.meta.url)));
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const q = E.derive();

// 1. derived parameters against the Python reference
ok(Math.abs(q.kappa / fx.params.kappa - 1) < 1e-12 && Math.abs(q.lamDB / fx.params.lam_db - 1) < 1e-12, `kappa ${q.kappa.toFixed(6)} um^2/ms, lambda_dB ${(q.lamDB * 1e6).toFixed(3)} pm`);
ok(Math.abs(q.sep - 40.2928) < 1e-3, `path separation at G2 ${q.sep.toFixed(3)} um`);

// 2. beta: closed form against numerical quadrature (Python)
let e = 0; for (const [d, re, im] of fx.beta) { const b = E.beta(d); e = Math.max(e, Math.hypot(b[0] - re, b[1] - im)); }
ok(e < 1e-12, `beta closed form vs quadrature, max error ${e.toExponential(1)}`);
ok(Math.abs(E.visibility(fx.first_zero_d_over_lam, { kind: 'fixed', n: 1 })) < 1e-12, `one photon: V = 0 at d/lambda = ${fx.first_zero_d_over_lam.toFixed(4)}`);
ok(Math.abs(E.visibility(fx.first_revival[0], { kind: 'fixed', n: 1 }) - fx.first_revival[1]) < 1e-10, `first revival V = ${fx.first_revival[1].toFixed(4)} at d/lambda = ${fx.first_revival[0].toFixed(4)}`);

// 3. limits
ok(E.visibility(0, { kind: 'poisson', nbar: 5 }) === 1, 'd = 0: V = 1 for any photon number');
ok(E.visibility(0.7, { kind: 'fixed', n: 0 }) === 1, 'no photon: V = 1');
{ const d = 0.3, nb = 1.7, [br, bi] = E.beta(d), t = E.betaTotal(d, { kind: 'poisson', nbar: nb });
  const ex = Math.exp(nb * (br - 1)), ref = [ex * Math.cos(nb * bi), ex * Math.sin(nb * bi)];
  ok(Math.hypot(t[0] - ref[0], t[1] - ref[1]) < 1e-12, 'Poisson: beta_total = exp[-nbar (1 - beta)]'); }
{ const d = 0.06, n = 12, V = E.visibility(d, { kind: 'fixed', n }), g = Math.exp(-0.5 * n * E.SIGMA_K2 * (2 * Math.PI * d) ** 2);
  ok(Math.abs(V / g - 1) < 0.01, `many photons, small d: |beta|^n = ${V.toExponential(3)} vs Gaussian form ${g.toExponential(3)} (Kokorowski Eq. 8, sigma_k^2 = 2/5 k0^2)`); }
ok(Math.abs(E.SIGMA_K2 - fx.sigma_k2_over_k02) < 1e-12, 'variance of the recoil <u^2> = 2/5');

// 4. published numbers: Kokorowski et al. calculated kappa' = 1.8(1) k0 and 2.5(1) k0
{ const k1 = E.kappaOverK0(4.8, 1.8, 3.3), k2 = E.kappaOverK0(8.1, 3.5, 3.3);
  ok(Math.abs(k1 - 1.8) <= 0.1 && Math.abs(k2 - 2.5) <= 0.1, `Kokorowski widths: ${k1.toFixed(2)} k0 (paper 1.8(1)), ${k2.toFixed(2)} k0 (paper 2.5(1))`); }

// 4b. detector acceptance (0.9.0): exact curve, its limits, a second method, and the decay constants of Kokorowski et al. 2001 (Fig. 4)
{ const K2 = (n) => ({ kind: 'gaussian', nbar: n[0], sigma: n[1] }), gauss = (kd, Kc) => (K) => Math.exp(-0.5 * ((K - Kc) / kd) ** 2);
  let e1 = 0, e2 = 0; for (const dist of [{ kind: 'fixed', n: 1 }, { kind: 'poisson', nbar: 2 }, K2([4.8, 1.8])]) { const pmf = E.photonNumberPmf(dist); let Kc = 0; pmf.forEach((p, n) => { Kc += n * p; });
    for (const d of [0.05, 0.13, 0.3, 0.67]) { e1 = Math.max(e1, Math.abs(E.visibilityAccepted(d, dist, 3.3) - E.betaThrough(d, dist, gauss(3.3, Kc)).V)); e2 = Math.max(e2, Math.abs(E.visibilityAccepted(d, dist) - E.visibility(d, dist)), Math.abs(E.betaThrough(d, dist, () => 1).V - E.visibility(d, dist))); } }
  ok(e1 < 2e-4, `detector acceptance: convolution in d equals the sum over the momentum transfer (${e1.toExponential(1)})`); ok(e2 < 2e-4, `   every atom counted: |beta_total| again (${e2.toExponential(1)})`);
  // fit exp(-kappa'^2 d^2 / 2) to the exact curve for 0 < d < 0.2 lambda, as the paper fitted its data
  const fit = (dist) => { const ds = Array.from({ length: 40 }, (_, i) => 0.005 + 0.195 * i / 39), V = ds.map((d) => E.visibilityAccepted(d, dist, 3.3)); let best = [Infinity, 0]; for (let k = 1; k < 4; k += 0.001) { let q2 = 0; ds.forEach((d, i) => { q2 += (V[i] - Math.exp(-0.5 * (k * 2 * Math.PI * d) ** 2)) ** 2; }); if (q2 < best[0]) best = [q2, k]; } return best[1]; };
  for (const [n, calc, fitted] of [[[4.8, 1.8], 1.8, 1.71], [[8.1, 3.5], 2.5, 2.39]]) { const k = fit(K2(n)), off = (k - fitted) / Math.hypot(0.1, 0.05);
    ok(Math.abs(k - calc) <= 0.1 && Math.abs(off) < 2, `   nbar = ${n[0]}, sigma_n = ${n[1]}, kappa_d = 3.3 k0: kappa' = ${k.toFixed(2)} k0; the paper calculates ${calc}(1) and fits ${fitted}(5) to its data (${off.toFixed(1)} combined standard errors above the fit, NOT within 0.05 of it)`); } }

// 5. closed-form Gaussian wave against grid propagation (Python): density, fringe, norm
for (const c of fx.cases) {
  const dK = c.us.reduce((s, u) => s + q.k0 * (1 - u), 0), w = E.makeWave(q, { X0: 0, zL: c.zL, dK });
  let em = 0, pk = 0; c.xs.forEach((x, i) => { em = Math.max(em, Math.abs(E.density(w, x, 2 * q.T) - c.dens[i])); pk = Math.max(pk, c.dens[i]); });
  ok(em / pk < 1e-6, `d/lambda ${c.d_over_lam}, u [${c.us}]: density at G3 vs grid, relative error ${(em / pk).toExponential(1)}`);
}

// 6. guidance velocity equals (hbar/m) Im(psi'/psi) from a numerical derivative; continuity equation
{ const c = fx.cases[0], w = E.makeWave(q, { zL: c.zL, dK: q.k0 * 0.7 }); let e1 = 0, e2 = 0;
  for (const t of [0.3 * w.tL, 0.5 * (w.tL + q.T), 1.9 * q.T, 1.99 * q.T]) for (const x0 of [-1.1, 0.37, 2.2]) {
    const xc = t < q.T ? x0 + (t > w.tL ? 2 * q.kappa * w.dK * (t - w.tL) : 0) : x0 + E.centreAtG3(q, { X0: 0, dK: w.dK, zL: c.zL }) - 2 * q.kappa * w.dK * (2 * q.T - t) - (2 * q.T - t) * q.vg * 0.5;
    const h = 1e-5, f = (x) => E.psi(w, x, t), p = f(xc), dp = [(f(xc + h)[0] - f(xc - h)[0]) / (2 * h), (f(xc + h)[1] - f(xc - h)[1]) / (2 * h)];
    const vnum = 2 * q.kappa * (dp[1] * p[0] - dp[0] * p[1]) / (p[0] ** 2 + p[1] ** 2), v = E.velocity(w, xc, t);
    e1 = Math.max(e1, Math.abs(v - vnum) / (1 + Math.abs(v)));
    const ht = 1e-7, J = (x) => E.density(w, x, t) * E.velocity(w, x, t);
    const lhs = (E.density(w, xc, t + ht) - E.density(w, xc, t - ht)) / (2 * ht) + (J(xc + h) - J(xc - h)) / (2 * h);
    e2 = Math.max(e2, Math.abs(lhs) / (E.density(w, xc, t) * q.vg / q.dg + 1e-30));
  }
  ok(e1 < 1e-6, `velocity field vs numerical phase gradient, max relative error ${e1.toExponential(1)}`);
  ok(e2 < 1e-4, `continuity equation residual ${e2.toExponential(1)}`); }

// 7. trajectories from the guidance equation against the quantile map of |psi|^2 from the grid (Python).
//    In one dimension trajectories cannot cross, so x(t) must stay on its quantile.
{ let worst = 0, worstP = 0;
  for (const c of fx.cases) {
    const dK = c.us.reduce((s, u) => s + q.k0 * (1 - u), 0), w = E.makeWave(q, { zL: c.zL, dK });
    c.q.forEach((qq, j) => { const xs = E.trajectory(w, c.traj[0][j], c.times.slice(1), { t0: c.times[0] });
      xs.forEach((x, i) => { const gap = Math.abs(x - c.traj[i + 1][j]); worst = Math.max(worst, gap); worstP = Math.max(worstP, gap * c.trho[i + 1][j]); }); });
  }
  // a gap in x is a gap gap*rho in probability; near a fringe minimum the quantile position itself is ill-conditioned
  ok(worstP < 1e-4 && worst < 0.05, `guidance trajectories vs quantile map, five cases, 8 quantiles, 5 times: largest gap ${(worst * 1e3).toFixed(1)} nm, ${worstP.toExponential(1)} in probability`); }

// 8. conditional fringe: V = 1 and phase shift -dK d for a given photon record; independent of the cell position X0
{ const c = fx.cases[0], dK = q.k0 * 0.7, d = c.d_over_lam * q.lam; const ph = (X0, k) => { const w = E.makeWave(q, { X0, zL: c.zL, dK: k });
    const xc = E.centreAtG3(q, { X0, dK: k, zL: c.zL }); let re = 0, im = 0, s = 0;
    for (let i = -4000; i <= 4000; i++) { const x = xc + i * 0.003, r = E.density(w, x, 2 * q.T); re += r * Math.cos(q.kg * x); im -= r * Math.sin(q.kg * x); s += r; }
    return [2 * Math.hypot(re, im) / s, Math.atan2(im, re)]; };
  const a = ph(0, 0), b = ph(0, dK), cc = ph(7.3, dK), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  ok(Math.abs(b[0] - 1) < 1e-6, `fringes of atoms with one photon record: V = ${b[0].toFixed(6)}`);
  ok(Math.abs(wrap(b[1] - a[1] + dK * d)) < 1e-6, 'their fringe shift equals -dK d');
  ok(Math.abs(wrap(cc[1] - b[1])) < 1e-6, 'fringe phase does not depend on where the atom crossed G1'); }

// 9. Monte Carlo: landing points of guided atoms reproduce |beta_total| (whole beam) and V = 1 (sorted by record)
{ const r = E.rng(20261208), set = { dOverLam: 0.25, dist: { kind: 'fixed', n: 1 }, beamWidth: 40 }, N = 4000, xs = [], sel = [], t0 = Date.now();
  for (let i = 0; i < N; i++) { const rec = E.makeRecord(q, set, r, i), x = E.land(q, rec); xs.push(x); if (Math.abs(rec.us[0] - 0.5) < 0.05) sel.push(x); }
  const f = E.fringeOf(q, xs), Vth = E.visibility(0.25, set.dist), g = E.fringeOf(q, sel);
  ok(Math.abs(f.V - Vth) < 3 * f.sigmaV, `whole beam: V = ${f.V.toFixed(3)} +/- ${f.sigmaV.toFixed(3)}, theory ${Vth.toFixed(3)} (${N} atoms, ${Date.now() - t0} ms)`);
  const Vsel = (() => { let re = 0, im = 0, s = 0; for (let i = 0; i <= 200; i++) { const u = 0.45 + 0.1 * i / 200, p = E.recoilPdf(u), a = -q.k0 * (1 - u) * 0.25 * q.lam; re += p * Math.cos(a); im += p * Math.sin(a); s += p; } return Math.hypot(re, im) / s; })();
  ok(Math.abs(g.V - Vsel) < 3 * g.sigmaV, `sorted by photon direction 0.45 < u < 0.55: V = ${g.V.toFixed(3)} +/- ${g.sigmaV.toFixed(3)}, theory ${Vsel.toFixed(3)} (${g.N} atoms)`); }

// 10. same seed, same record
{ const a = E.makeRecord(q, { dOverLam: 0.3, dist: { kind: 'poisson', nbar: 2 }, beamWidth: 10 }, E.rng(5)), b = E.makeRecord(q, { dOverLam: 0.3, dist: { kind: 'poisson', nbar: 2 }, beamWidth: 10 }, E.rng(5));
  ok(JSON.stringify(a) === JSON.stringify(b), 'a seed fixes the record (photon number, directions, start point)'); }

console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
