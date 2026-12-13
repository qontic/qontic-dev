// Predictions for the whole beam (port of qontic_gas/predict.py). The beam lights G1 broadly and incoherently, so the
// pattern in the G3 plane is periodic with period d; its n-th harmonic is the vacuum one times the decoherence factor
//   P(x) = (1/d) Σ_n c_n R_n e^(2πinx/d),   R_n = exp(−n̄ (1 − I_n)),   I_n = ∫₀¹ η(n ξ g(s)) ds.
// Expanding R_n = Σ_k Pois(k; n̄) I_n^k splits the pattern by the number k of gas records (used by the record tree).
import { Setup } from './apparatus.js?v=2.13.0';
import { fft, ifft, gaussLegendre } from './numerics.js?v=2.13.0';
import { IGauss, pathSeparation } from './scattering.js?v=2.13.0';

export const NH = 12;
const SPEED = (() => {   // the simulation's speed spread: N(0,1) clipped to ±3 → 31 GL nodes plus two tail masses
  const { nodes, weights } = gaussLegendre(31), z = [], w = [];
  for (let i = 0; i < 31; i++) { z.push(3 * nodes[i]); w.push(3 * weights[i] * Math.exp(-((3 * nodes[i]) ** 2) / 2) / Math.sqrt(2 * Math.PI)); }
  const tail = 0.5 * (1 - erfPos(3 / Math.SQRT2));
  return { z: [...z, -3, 3], w: [...w, tail, tail] };
})();
function erfPos(x) { const t = 1 / (1 + 0.5 * x); return 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); }

/** Propagate rows in place over Δs: ψ ← ifft(fft(ψ) e^{−iD kx² Δs}). */
export function propagate(S, re, im, D, ds) {
  fft(re, im);
  for (let i = 0; i < S.N; i++) { const a = -D * S.kx[i] ** 2 * ds, c = Math.cos(a), s = Math.sin(a), r = re[i]; re[i] = r * c - im[i] * s; im[i] = r * s + im[i] * c; }
  ifft(re, im);
}

const CACHE = new Map();
/** Density in the G3 plane of the molecules entering G1 slit 0 (all entry places, weighted by passing G1); G2 transmission. */
export function vacuumSlit(S) {
  const key = `${S.d}/${S.v}/${S.L}/${S.slit}/${S.g2}/${S.N}/${S.W}/${S.mass}/${S.smooth}/${S.src_sigma}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const ws = Array.from(S.uGrid, u => S.g1Pass(u)), wsum = ws.reduce((a, b) => a + b, 0), f = new Float64Array(S.N);
  let trans = 0;
  S.uGrid.forEach((u, j) => {
    const { re, im } = S.packet(0, u), w = ws[j] / wsum;
    propagate(S, re, im, S.D, 0.5);
    let before = 0, after = 0;
    for (let i = 0; i < S.N; i++) { const p = re[i] * re[i] + im[i] * im[i]; before += p; re[i] *= S.T2[i]; im[i] *= S.T2[i]; after += re[i] * re[i] + im[i] * im[i]; }
    trans += w * after / before;
    propagate(S, re, im, S.D, 0.5);
    for (let i = 0; i < S.N; i++) f[i] += w * (re[i] * re[i] + im[i] * im[i]);
  });
  const out = { f, trans };
  if (CACHE.size > 60) CACHE.clear();
  CACHE.set(key, out);
  return out;
}
/** c_n = ∫ f(x) e^(−2πinx/d) dx, n = 0 … NH, as [re, im] pairs. */
export function harmonics(S, f, nh = NH) {
  const out = [];
  for (let n = 0; n <= nh; n++) { let re = 0, im = 0; for (let i = 0; i < S.N; i++) { const a = -2 * Math.PI * n * S.x[i] / S.d; re += f[i] * Math.cos(a); im += f[i] * Math.sin(a); } out.push([re * S.dx, im * S.dx]); }
  return out;
}
export const Ifactor = (ell, xi, n) => IGauss(ell, n * xi);
export const Rfactors = (nsim, ell, xi, nh = NH) => Array.from({ length: nh + 1 }, (_, n) => Math.exp(-nsim * (1 - IGauss(ell, n * xi))));

export function setupLike(S, change) {
  const kw = { d: S.d, v: S.v, L: S.L, open_frac: S.open_frac, g2_frac: S.g2_frac, ell: S.ell, screen: S.screen, npix: S.npix, mass: S.mass, smooth: S.smooth, src_sigma: S.src_sigma, N: S.N, W: S.W, ...change };
  if ('d' in change && !('W' in change)) kw.W = 16.0;
  return new Setup(kw);
}

/** Vacuum harmonics of the broad beam for a setup and a speed spread. */
export class Beam {
  constructor(S, dv = 0) {
    this.S = S; this.dv = dv;
    const nodes = dv > 0 ? SPEED.z.map((z, i) => [S.v * (1 + dv * z), SPEED.w[i]]) : [[S.v, 1]], wsum = nodes.reduce((a, n) => a + n[1], 0);
    this.nodes = nodes.map(([v, w]) => { const Sv = Math.abs(v - S.v) < 1e-9 ? S : setupLike(S, { v }), { f, trans } = vacuumSlit(Sv);
      return { v, w: w / wsum, c: harmonics(Sv, f), xi: pathSeparation(S.d, v, S.L, S.mass), trans }; });
    this.trans = this.nodes.reduce((a, n) => a + n.w * n.trans, 0);
  }
  /** Σ_v w_v c_n(v) R_n(v); factor(n, node) defaults to the decoherence factor R_n for n̄(v). */
  coeffs(nsimOfV, ell, factor = null) {
    const c = Array.from({ length: NH + 1 }, () => [0, 0]);
    for (const nd of this.nodes) {
      const R = factor ? null : Rfactors(nsimOfV(nd.v), ell, nd.xi);
      for (let n = 0; n <= NH; n++) { const r = factor ? factor(n, nd) : R[n]; c[n][0] += nd.w * nd.c[n][0] * r; c[n][1] += nd.w * nd.c[n][1] * r; }
    }
    return c;
  }
  vac() { return this.coeffs(() => 0, this.S.ell); }
}
export function blur(S, c, det) { return det > 0 ? c.map(([re, im], n) => { const f = Math.exp(-0.5 * (2 * Math.PI * n * det / S.d) ** 2); return [re * f, im * f]; }) : c; }
/** Periodic density from the harmonics, normalised to unit area over the counted screen (whole periods). */
export function pattern(S, c, xs) {
  const out = new Float64Array(xs.length), norm = c[0][0] / S.d * 2 * S.visWindow();
  xs.forEach((x, i) => {
    let g = c[0][0];
    for (let n = 1; n < c.length; n++) { const a = 2 * Math.PI * n * x / S.d; g += 2 * (c[n][0] * Math.cos(a) - c[n][1] * Math.sin(a)); }
    out[i] = Math.max(0, g / S.d) / norm;
  });
  return out;
}
export const visibility = c => 2 * Math.hypot(c[1][0], c[1][1]) / c[0][0];
export const fringePhase = c => -Math.atan2(c[1][1], c[1][0]);
/** Ion counts against the G3 offset and their contrast (sine fit and (max − min)/(max + min)). */
export function g3Scan(S, c, n = 40) {
  const xs = Float64Array.from({ length: 400 }, (_, i) => -S.d / 2 + i * S.d / 400), P = pattern(S, c, xs), Ps = P.reduce((a, b) => a + b, 0);
  const offs = Float64Array.from({ length: n }, (_, i) => -S.d / 2 + i * S.d / n);
  const tr = Array.from(offs, o => { let s = 0; for (let i = 0; i < 400; i++) s += P[i] * S.grating(xs[i], o) ** 2; return s / Ps; });
  let hr = 0, hi = 0; tr.forEach((t, i) => { hr += t * Math.cos(2 * Math.PI * offs[i] / S.d); hi += t * Math.sin(2 * Math.PI * offs[i] / S.d); });
  const sum = tr.reduce((a, b) => a + b, 0), mx = Math.max(...tr), mn = Math.min(...tr);
  return { offs, tr, Vs: 2 * Math.hypot(hr, hi) / sum, Vmm: (mx - mn) / (mx + mn) };
}
/** Vacuum contrast against the grating period (the Talbot–Lau resonance). */
export function talbotScan(S, values = Array.from({ length: 21 }, (_, i) => 0.75 + 0.025 * i)) {
  return values.map(d => { const Sv = setupLike(S, { d }), c = harmonics(Sv, vacuumSlit(Sv).f); return { d, V: visibility(c), Vscan: g3Scan(Sv, c).Vs, talbot: Sv.talbot_m, LoverLT: Sv.L / Sv.talbot_m }; });
}
