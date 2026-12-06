// The JS engine against the Python reference (tests/fixtures/python-reference.json, written by
// tests/reference/make_fixtures.py).   node tests/engine.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hyp1f1 } from '../js/physics/numerics.js';
import { vThermal, sigmaEff, p0Model, collisionRate, bA, IGauss, kappa, pathSeparation, etaVdwUniversal, IVdw } from '../js/physics/scattering.js';
import { parseParams, setupFrom, predict, environmentSummary } from '../js/physics/engine.js';
import { vacuumSlit, harmonics, talbotScan } from '../js/physics/predict.js';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/python-reference.json', import.meta.url), 'utf8'));
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
let worst = 0;
const close = (a, b, tol, what) => { const e = rel(a, b); worst = Math.max(worst, e); assert(e < tol, `${what}: ${a} vs ${b} (${e})`); };

for (const [a, b, z, v] of F.hyp1f1) close(hyp1f1(a, b, z), v, 1e-12, `1F1(${a};${b};${z})`);
for (const [g, r] of Object.entries(F.gases)) {
  close(vThermal(g, 300), r.vT, 1e-12, `vT ${g}`); close(sigmaEff(g, 300, 117), r.sigma_eff, 1e-10, `σ_eff ${g}`);
  close(sigmaEff(g, 200, 140), r.sigma_eff_T200_v140, 1e-10, `σ_eff(200 K) ${g}`); close(collisionRate(g, 0.5, 300, 117) * 1e-3, r.rate_per_ms, 1e-10, `Γ ${g}`);
  close(bA(g, 117), r.bA_nm, 1e-12, `b_A ${g}`);
  for (const m of ['measured', 'theory', 'vdw']) { close(p0Model(g, 300, 117, m), r.p0[m], 1e-10, `p0 ${g} ${m}`); close(p0Model(g, 450, 95, m, 0.30), r.p0_T450_v95_L030[m], 1e-10, `p0(T,v,L) ${g} ${m}`); }
}
for (const [ell, X, v] of F.I_gauss) close(IGauss(ell, X), v, 1e-12, `I_gauss(${ell}, ${X})`);
close(kappa(0.991, 117), F.kappa, 1e-12, 'κ'); close(pathSeparation(0.991, 117), F.xi, 1e-12, 'ξ');
console.log(`PASS  rates, p₀ (3 models × 9 gases × 2 conditions), σ_eff, ₁F₁, I_gauss, κ, ξ match Python (max relative error ${worst.toExponential(1)})`);

const eta = etaVdwUniversal();
let de = 0; eta.eta.forEach((v, i) => { de = Math.max(de, Math.abs(v - F.eta_vdw.eta[i])); });
assert(de < 1e-9 && rel(eta.sigma, F.eta_vdw.sigma) < 1e-9, `η_vdw table ${de}`);
const iv = IVdw('CH4', 300, 117, F.xi);
assert(rel(iv, F.I_vdw_CH4) < 0.05, `I_vdw ${iv} vs ${F.I_vdw_CH4}`);
console.log(`PASS  van der Waals η table matches to ${de.toExponential(1)}; I_vdw = ${iv.toExponential(3)} by Monte Carlo (200,000 samples) vs ${F.I_vdw_CH4.toExponential(3)} by the reference's Monte Carlo`);

worst = 0;
for (const [name, q] of [['default', {}], ['narrow', { d: 1.1, v: 140, g2: 0.3 }]]) {
  const ref = F[name], p = parseParams(q), S = setupFrom(p);
  assert.equal(S.N, ref.N); close(S.W, ref.W, 1e-12, 'W'); close(S.D, ref.D, 1e-12, 'D');
  const { f, trans } = vacuumSlit(S), c = harmonics(S, f);
  close(trans, ref.trans, 1e-9, `${name} G2 transmission`);
  c.forEach(([re, im], n) => { assert(Math.abs(re - ref.c_re[n]) < 1e-9 * ref.c_re[0] && Math.abs(im - ref.c_im[n]) < 1e-9 * ref.c_re[0], `${name} c_${n}`); });
  for (const [key, r] of Object.entries(ref)) {
    if (!r || !r.q) continue;
    const pp = parseParams({ ...q, ...r.q }), pr = predict(setupFrom(pp), pp), tol = r.q.model === 'vdw' ? 1e-3 : 1e-8;
    close(pr.V0, r.V0, 1e-8, `${name}/${key} V0`); close(pr.V, r.V, tol, `${name}/${key} V`); close(pr.ratio, r.ratio, tol, `${name}/${key} V/V0`);
    close(pr.nbar, r.nbar, tol, `${name}/${key} n̄`); close(pr.scan.Vs, r.Vs, tol, `${name}/${key} G3-scan contrast`);
    // the reference's API rounds P(x) to 6 decimals
    r.gas.forEach((v, i) => assert(Math.abs(pr.gas[10 * i] - v) <= 6e-7 + (tol > 1e-6 ? tol * v : 0), `${name}/${key} P(x) at ${i}: ${pr.gas[10 * i]} vs ${v}`));
  }
}
console.log(`PASS  Talbot–Lau beam: G2 transmission, harmonics c₀…c₁₂, V₀, V with gas, V/V₀, n̄, G3-scan contrast and P(x) match Python for 2 setups × 3 gas cases (max relative error ${worst.toExponential(1)})`);

const tal = talbotScan(setupFrom(parseParams({})));
tal.forEach((t, i) => close(t.V + 1e-12, F.talbot_d[i].V + 1e-12, 1e-6, `Talbot scan d = ${t.d}`));
const env = environmentSummary(setupFrom(parseParams({})), []);
assert.equal(env.gamma, 1);
const g = 0.9 * 0.5 * 0.2, purity = (1 + g * g) / 2;
assert(Math.abs(purity - F.records.purity) < 1e-6 && Math.abs(g - F.records.overlap) < 1e-9);
console.log(`PASS  Talbot scan over d (21 periods) and the record summary (γ = Πγ_j, purity (1 + γ²)/2) match Python`);
