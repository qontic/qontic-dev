// The engine's entry points (port of qontic_gas/api.py and environment.py): setups from parameters, the gas physics,
// the predictions for the page, the record weights for the Many Worlds tree and the environment summary.
import { DEFAULTS, LIMITS, GASES, RATE_MODELS } from './constants.js?v=2.11.1';
import { Setup } from './apparatus.js?v=2.11.1';
import { Beam, blur, pattern, visibility, fringePhase, g3Scan, NH } from './predict.js?v=2.11.1';
import { rateInfo, pathSeparation, IGauss, etaGauss, gPath } from './scattering.js?v=2.11.1';

export function parseParams(q = {}) {
  const p = { ...DEFAULTS };
  for (const k of Object.keys(DEFAULTS)) if (k in q) p[k] = q[k];
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) { const v = Number(p[k]); p[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DEFAULTS[k]; }
  p.npix = Math.round(p.npix);
  if (p.gas !== 'none' && !GASES[p.gas]) p.gas = DEFAULTS.gas;
  if (!RATE_MODELS[p.model]) p.model = DEFAULTS.model;
  if (p.gas === 'none') p.p = 0;
  p.a = Math.min(p.a, 0.8 * p.d); p.g2 = Math.min(p.g2, 0.8 * 0.991);
  return p;
}
const SETUPS = new Map();
export function setupFrom(p) {
  const key = [p.d, p.v, p.ell, p.g2, p.screen, p.npix, p.L, p.a, p.mass].join('/');
  if (!SETUPS.has(key)) { if (SETUPS.size > 24) SETUPS.clear(); SETUPS.set(key, new Setup({ d: p.d, v: p.v, ell: p.ell, g2_frac: p.g2 / 0.991, screen: p.screen, npix: p.npix, L: p.L, open_frac: p.a / p.d, mass: p.mass })); }
  return SETUPS.get(key);
}
/** Kicks per molecule of the teaching model as a function of its speed (reference nsim_fn). */
export function nsimFn(S, p) {
  if (p.gas === 'none' || !(p.p > 0)) return () => 0;
  const cache = new Map();
  return v => { if (!cache.has(v)) cache.set(v, rateInfo(p.gas, p.p, p.T, v, S.d, p.model, S.v, S.L, S.mass, p.strength).n_sim); return cache.get(v); };
}
const BEAMS = new Map();
export function beam(S, dv) {
  const key = `${SETUPS.size}/${[S.d, S.v, S.L, S.slit, S.g2, S.mass].join('/')}/${dv}`;
  if (!BEAMS.has(key)) { if (BEAMS.size > 24) BEAMS.clear(); BEAMS.set(key, new Beam(S, dv)); }
  return BEAMS.get(key);
}

/** Everything the page shows as theory (reference api.predict). Patterns are per µm, area 1 over the counted screen. */
export function predict(S, p, nx = 801) {
  const B = beam(S, p.dv), xs = Float64Array.from({ length: nx }, (_, i) => -S.screen / 2 + i * S.screen / (nx - 1)), nfun = nsimFn(S, p);
  const cvac = B.vac(), cg = B.coeffs(nfun, S.ell), bv = blur(S, cvac, p.det), bg = blur(S, cg, p.det);
  const V0 = visibility(bv), V = visibility(bg), scan0 = g3Scan(S, cvac), scan = g3Scan(S, cg);
  const info = rateInfo(p.gas, p.p, p.T, S.v, S.d, p.model, null, S.L, S.mass, p.strength);
  return { x: xs, vac: pattern(S, bv, xs), gas: pattern(S, bg, xs), V0, V, ratio: V0 > 0 ? V / V0 : 0, phase: fringePhase(visibility(cg) > 1e-6 ? cg : cvac),
    scan: { offs: scan.offs, vac: scan0.tr, gas: scan.tr, Vs0: scan0.Vs, Vs: scan.Vs }, transmission_G2: B.trans, xi: pathSeparation(S.d, S.v, S.L, S.mass),
    rate: info, nbar: info.n_sim, cvac, cgas: cg, cvacBlur: bv, cgasBlur: bg };
}

/**
 * Many Worlds records of one molecule: the gas collisions are the environment. With k collisions at uniform times and
 * Gaussian kicks, the averaged harmonic factor is I_n^k, so the pattern of the molecules with exactly k records is
 * P_k ∝ Σ_v w_v Pois(k; n̄(v)) c_n(v) I_n(v)^k and Σ_k P_k = P (because R_n = Σ_k Pois(k; n̄) I_n^k).
 * Returns weights w_k (k = 0 … K−1, the last entry aggregating k ≥ K−1) and harmonics per k.
 */
export function recordHarmonics(S, p, K = 4) {
  const B = beam(S, p.dv), nfun = nsimFn(S, p), out = [];
  const pois = (k, nb) => Math.exp(-nb) * nb ** k / fact(k);
  for (let k = 0; k < K; k++) {
    const last = k === K - 1;
    const wk = B.nodes.reduce((a, nd) => { const nb = nfun(nd.v); return a + nd.w * (last ? 1 - Array.from({ length: k }, (_, j) => pois(j, nb)).reduce((x, y) => x + y, 0) : pois(k, nb)); }, 0);
    const c = B.coeffs(null, S.ell, (n, nd) => {
      const nb = nfun(nd.v), I = IGauss(S.ell, n * nd.xi);
      if (!last) return pois(k, nb) * I ** k;
      let rest = Math.exp(-nb * (1 - I)); for (let j = 0; j < k; j++) rest -= pois(j, nb) * I ** j;   // Σ_{j ≥ K−1}
      return rest;
    });
    out.push({ k, last, weight: wk, c: blur(S, c, p.det) });
  }
  return out;
}
const fact = n => (n <= 1 ? 1 : n * fact(n - 1));

/**
 * Probability of each of `bins` equal bins over the counted screen [−w, w] (normalised there), for all molecules,
 * those with no gas record ('k0'), those with at least one ('k1'), or given harmonics (an array). The record harmonics R
 * carry their Poisson weights, so Σ_k R[k].c = cgasBlur and the k ≥ 1 part is cgasBlur − R[0].c. The pattern is the
 * Fourier series P ∝ c₀ + 2 Σ_n Re(c_n e^{2πinx/d}), integrated over each bin in closed form, so sums over classes and
 * coarse-grainings of the bins are exact.
 */
export function binProbabilities(S, pred, R, subset, bins) {
  const all = pred.cgasBlur, c = Array.isArray(subset) ? subset : subset === 'all' ? all : subset === 'k0' ? R[0].c : all.map(([re, im], n) => [re - R[0].c[n][0], im - R[0].c[n][1]]);
  const w = S.visWindow(), out = new Float64Array(bins), edge = b => -w + 2 * w * b / bins;
  for (let b = 0; b < bins; b++) {
    const x0 = edge(b), x1 = edge(b + 1);
    let I = c[0][0] * (x1 - x0);
    for (let n = 1; n < c.length; n++) {   // ∫ 2 Re(c e^{ikx}) dx = 2 Re(c (e^{ikx₁} − e^{ikx₀}) / (ik))
      const k = 2 * Math.PI * n / S.d, dr = Math.cos(k * x1) - Math.cos(k * x0), di = Math.sin(k * x1) - Math.sin(k * x0);
      I += 2 * (c[n][0] * di + c[n][1] * dr) / k;   // Re((cr + i ci)(dr + i di)/(ik)) = (cr di + ci dr)/k
    }
    out[b] = I;
  }
  const tot = out.reduce((a, v) => a + v, 0);
  for (let b = 0; b < bins; b++) out[b] /= tot;
  return out;
}

/** The followed molecule and its gas records as a system–environment model (reference environment.two_path / summary). */
export function environmentSummary(S, times, ell = S.ell) {
  const xi = pathSeparation(S.d, S.v, S.L, S.mass);
  let g = 1;
  const steps = times.map(s => { const gj = etaGauss(xi * gPath(s), ell); g *= gj; return { s, sep: xi * gPath(s), gj, gamma: g }; });
  const h2 = q => (q <= 0 || q >= 1 ? 0 : -q * Math.log2(q) - (1 - q) * Math.log2(1 - q));
  return { xi, steps, gamma: g, purity: (1 + g * g) / 2, entropy_bits: h2((1 + g) / 2), weights: [(1 + g) / 2, (1 - g) / 2] };
}
export { NH };
