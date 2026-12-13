// Quantiles of a molecule's band-limited density |ψ|² (pure; no DOM). The grid samples a band-limited wave; its spectrum,
// zero-padded `up` times, gives the density between grid points, and the CDF is integrated with the density linear in
// each fine cell. F(X) and F⁻¹(u) are exact inverses of each other on that representation.
import { fft, ifft } from './numerics.js?v=2.13.0';

export function bandLimited(S, re, im, up = 4) {
  const N = S.N, M = up * N, kr = Float64Array.from(re), ki = Float64Array.from(im); fft(kr, ki);
  const R = new Float64Array(M), I = new Float64Array(M);
  for (let i = 0; i < N; i++) { const j = i < N / 2 ? i : M - (N - i); R[j] = kr[i]; I[j] = ki[i]; }
  ifft(R, I);
  return fromDensity(S, Float64Array.from(R, (v, i) => v * v + I[i] * I[i]), up);
}

/** The same quantile functions with the density linear between the grid points (no FFT: for drawn frames only). */
export function gridLinear(S, re, im) { return fromDensity(S, Float64Array.from(re, (v, i) => v * v + im[i] * im[i]), 1); }

function fromDensity(S, d, up) {
  const M = d.length, c = new Float64Array(M + 1);
  for (let i = 0; i < M; i++) c[i + 1] = c[i] + (d[i] + d[(i + 1) % M]) / 2;
  const tot = c[M], h = S.dx / up, x0 = S.x[0];
  return {
    total: tot * h,
    /** X with F(X) = u (u in [0, 1]). */
    quantile(u) {
      const y = u * tot; let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= y) lo = m; else hi = m; }
      const a = d[lo], B = d[(lo + 1) % M] - a, r = y - c[lo];
      const t = Math.abs(B) < 1e-14 * Math.max(a, 1e-300) ? r / Math.max(a, 1e-300) : (-a + Math.sqrt(Math.max(0, a * a + 2 * B * r))) / B;
      return x0 + (lo + Math.min(1, Math.max(0, t))) * h;
    },
    /** F(X), the probability to the left of X (X inside the grid). */
    cdf(X) {
      const t = Math.min(M - 1e-9, Math.max(0, (X - x0) / h)), lo = Math.floor(t), f = t - lo, a = d[lo], b = d[(lo + 1) % M];
      return (c[lo] + a * f + (b - a) * f * f / 2) / tot;
    },
  };
}

// One-shot versions without allocation (scratch buffers reused), for the per-molecule engine.
const SCRATCH = new Map();
function scratch(N, up) {
  const key = `${N}/${up}`;
  if (!SCRATCH.has(key)) { const M = N * up; SCRATCH.set(key, { kr: new Float64Array(N), ki: new Float64Array(N), R: new Float64Array(M), I: new Float64Array(M), d: new Float64Array(M), c: new Float64Array(M + 1) }); }
  return SCRATCH.get(key);
}
function fill(S, re, im, up) {
  const N = S.N, M = N * up, b = scratch(N, up);
  if (up === 1) { for (let i = 0; i < N; i++) b.d[i] = re[i] * re[i] + im[i] * im[i]; }
  else {
    b.kr.set(re); b.ki.set(im); fft(b.kr, b.ki); b.R.fill(0); b.I.fill(0);
    for (let i = 0; i < N; i++) { const j = i < N / 2 ? i : M - (N - i); b.R[j] = b.kr[i]; b.I[j] = b.ki[i]; }
    ifft(b.R, b.I);
    for (let i = 0; i < M; i++) b.d[i] = b.R[i] * b.R[i] + b.I[i] * b.I[i];
  }
  b.c[0] = 0; for (let i = 0; i < M; i++) b.c[i + 1] = b.c[i] + (b.d[i] + b.d[(i + 1) % M]) / 2;
  return { d: b.d, c: b.c, M, h: S.dx / up };
}
/** X with F(X) = u for the band-limited density (`up` > 1) or the grid-linear one (`up` = 1). */
export function quantileAt(S, re, im, u, up = 2) {
  const { d, c, M, h } = fill(S, re, im, up), y = u * c[M];
  let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= y) lo = m; else hi = m; }
  const a = d[lo], B = d[(lo + 1) % M] - a, r = y - c[lo];
  const t = Math.abs(B) < 1e-14 * Math.max(a, 1e-300) ? r / Math.max(a, 1e-300) : (-a + Math.sqrt(Math.max(0, a * a + 2 * B * r))) / B;
  return S.x[0] + (lo + Math.min(1, Math.max(0, t))) * h;
}
/** F(X) for the band-limited (`up` > 1) or grid-linear (`up` = 1) density. */
export function cdfAt(S, re, im, X, up = 2) {
  const { d, c, M, h } = fill(S, re, im, up), t = Math.min(M - 1e-9, Math.max(0, (X - S.x[0]) / h)), lo = Math.floor(t), f = t - lo, a = d[lo], b = d[(lo + 1) % M];
  return (c[lo] + a * f + (b - a) * f * f / 2) / c[M];
}
