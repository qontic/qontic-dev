// Checks of the fields (js/physics/fields.js) against the story's own wave and track.
//   node tests/fields.test.mjs [id …]   ids: P12-parts P12-velocity P12-qpot P12-wigner
// Exit 0: pass; 1: fail; 3: unknown id.
import { parseParams, setupFrom, nsimFn } from '../js/physics/engine.js';
import { draws } from '../js/physics/simulate.js';
import { storyMolecule, NS } from '../js/physics/story.js';
import { propagate } from '../js/physics/predict.js';
import { quantileAt } from '../js/physics/quantile.js';
import { openingParts, velocity, velocityFine, quantumPotential, wigner } from '../js/physics/fields.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };
const prm = parseParams({}), S = setupFrom(prm), nf = nsimFn(S, prm);
const pick = (i, want) => { for (let k = i; k < i + 400; k++) { const dr = draws(S, 1, k, nf, 0); if (want(dr)) return dr; } };
const interp = (S, a, x) => { const t = (x - S.x[0]) / S.dx, i = Math.floor(t), b = t - i; return (1 - b) * a[i] + b * a[i + 1]; };

const CHECKS = {
  // ψ after G2 is the sum of its openings' parts (linearity), the parts keep ≥ 99.99 % of the passed probability
  'P12-parts'() {
    const dr = pick(0, d => d.times.some(t => t > 0.5)), m = storyMolecule(S, dr, { siblings: false, cloud: 4 }), P = openingParts(S, m);
    let err = 0, pk = 0;
    for (const f of [NS / 2, 100, 130, NS]) for (let i = 0; i < S.N; i++) {
      let r = 0, q = 0; for (const p of P.parts) { r += p.W.re[f][i]; q += p.W.im[f][i]; }
      err = Math.max(err, Math.hypot(r - m.wave.re[f][i], q - m.wave.im[f][i])); pk = Math.max(pk, Math.hypot(m.wave.re[f][i], m.wave.im[f][i]));
    }
    const ok = err / pk < 0.01 && P.kept > 0.9999 && P.parts.length >= 3;
    return say(ok, 'P12-parts', `${P.parts.length} openings keep ${(100 * P.kept).toFixed(2)} % of the passed probability; |Σψₙ − ψ| ≤ ${(err / pk).toExponential(1)} of the peak (limit 1e-2; a kick after G2 at s = ${dr.times.filter(t => t > 0.5).map(t => t.toFixed(2)).join(', ')})`);
  },
  // the field moves the quantiles of |ψ|²: a point at fixed u (band-limited quantile rule of quantile.js) moves at v(x, s),
  // measured with the propagator at ±δs, at planes before and after G2 and at five quantiles each
  'P12-velocity'() {
    const dr = draws(S, 1, 6, nf, 0), m = storyMolecule(S, dr, { siblings: false, cloud: 4 }), D = S.D * S.v / dr.v, dl = 2e-4, out = [];
    let worst = 0;
    for (const f of [30, 70, 100, 150]) {
      const re = Float64Array.from(m.wave.re[f]), im = Float64Array.from(m.wave.im[f]), V = velocityFine(S, re, im, D, Number(process.env.UP || 4));
      const rp = Float64Array.from(re), ip = Float64Array.from(im), rm = Float64Array.from(re), imn = Float64Array.from(im);
      propagate(S, rp, ip, D, dl); propagate(S, rm, imn, D, -dl);
      let e = 0;
      for (const u of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const X = quantileAt(S, re, im, u, Number(process.env.UP || 4)), fd = (quantileAt(S, rp, ip, u, Number(process.env.UP || 4)) - quantileAt(S, rm, imn, u, Number(process.env.UP || 4))) / (2 * dl), t = (X - V.x0) / V.dx, i0 = Math.floor(t), a = t - i0, li = A => (1 - a) * A[i0] + a * A[i0 + 1];
        const Jmax = V.J.reduce((m2, x) => Math.max(m2, Math.abs(x)), 0), vx = li(V.v);   // flux through the periodic grid's edge moves every quantile
        e = Math.max(e, Math.abs(fd * li(V.rho) - (li(V.J) - V.J[0])) / Jmax); if (process.env.DBG) console.log(f, u, X.toFixed(3), vx.toFixed(3), fd.toFixed(3), dr.times);
      }
      worst = Math.max(worst, e); out.push(`s ${(f / NS).toFixed(2)}: ${e.toExponential(1)}`);
    }
    return say(worst < 0.02, 'P12-velocity', `|ρ dX_u/ds − (J(X_u) − J_edge)| / max|J|, J = ρv, at u = 0.2 … 0.8: ${out.join('; ')} (limit 2e-2)`);
  },
  // Q of a Gaussian packet is analytic: Q = −D (x²/4σ⁴ − 1/2σ²) for R = e^{−x²/4σ²}
  'P12-qpot'() {
    const re = new Float64Array(S.N), im = new Float64Array(S.N), sg = 0.4, D = 0.3; for (let i = 0; i < S.N; i++) re[i] = Math.exp(-(S.x[i] ** 2) / (4 * sg * sg));
    const Q = quantumPotential(S, re, im, D); let worst = 0;
    for (let i = 0; i < S.N; i++) if (Math.abs(S.x[i]) < 1.2) { const a = -D * (S.x[i] ** 2 / (4 * sg ** 4) - 1 / (2 * sg * sg)); worst = Math.max(worst, Math.abs(Q[i] - a) / (D / (2 * sg * sg))); }
    return say(worst < 1e-6, 'P12-qpot', `Gaussian packet (σ 0.4 µm): Q against −D(x²/4σ⁴ − 1/2σ²) within ${worst.toExponential(1)} of D/2σ² (limit 1e-6)`);
  },
  // the Wigner function's p-marginal is ρ(x, x); a two-peak cat state has negative fringes, a mixture of the two none
  'P12-wigner'() {
    const M = 120, h = 0.0833, x = i => -M / 2 * h + i * h, g = (X, c) => Math.exp(-((X - c) ** 2) / (4 * 0.12 ** 2));
    const cat = new Float64Array(2 * M * M), mix = new Float64Array(2 * M * M);
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const a = g(x(i), -0.9) + g(x(i), 0.9), b = g(x(j), -0.9) + g(x(j), 0.9); cat[2 * (i * M + j)] = a * b; mix[2 * (i * M + j)] = g(x(i), -0.9) * g(x(j), -0.9) + g(x(i), 0.9) * g(x(j), 0.9); }
    const Wc = wigner(cat, M, h, { P: 128 }), Wm = wigner(mix, M, h, { P: 128 }); let marg = 0, top = 0;
    for (let i = 10; i < M - 10; i++) { let s = 0; for (let j = 0; j < 128; j++) s += Wc.W[i * 128 + j] * Wc.dp; marg = Math.max(marg, Math.abs(s - cat[2 * (i * M + i)])); top = Math.max(top, cat[2 * (i * M + i)]); }
    const negC = Math.min(...Wc.W), negM = Math.min(...Wm.W), posC = Math.max(...Wc.W);
    return say(marg / top < 1e-3 && negC < -0.3 * posC && negM > -1e-3 * posC, 'P12-wigner', `marginal ∫W dp − ρ(x,x) ≤ ${(marg / top).toExponential(1)}; cat state min W ${(negC / posC).toFixed(2)} of max (fringes), mixture min ${(negM / posC).toExponential(1)}`);
  },
};
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CHECKS);
let ok = true; for (const id of ids) { if (!CHECKS[id]) { console.log(`unknown id ${id}`); process.exit(3); } ok = CHECKS[id]() && ok; }
process.exit(ok ? 0 : 1);
