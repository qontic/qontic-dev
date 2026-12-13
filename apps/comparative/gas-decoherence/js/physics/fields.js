// Fields drawn from one molecule's wave (pure; no DOM). Units: x in µm, s the flight fraction G1 → G3, D = L/k (µm² per unit s),
// so the paraxial wave obeys i ∂ψ/∂s = −D ∂²ψ/∂x² (js/physics/apparatus.js): ħ → 1, m → 1/(2D), time → s.
//   openingParts: the wave after G2 as a sum over the G2 openings, ψ = Σₙ ψₙ (ψₙ: the part that left opening n, kicked by the
//     later collisions like the whole wave), and the interference term |ψ|² − Σₙ|ψₙ|² (> 0 constructive, < 0 destructive);
//   velocity: the Pilot Wave guidance field dx/ds = 2D Im(ψ*∂ₓψ)/|ψ|² (the same law as the equal-quantile rule);
//   quantumPotential: Q = −D (∂ₓ²R)/R with R = |ψ| (Philippidis, Dewdney and Hiley 1979), in rad per unit s;
//   wigner: W(x, p) = (1/π) ∫ ρ(x + y, x − y) e^{−2ipy} dy of a density matrix on a uniform grid (p in rad/µm).
import { fft, ifft } from './numerics.js?v=2.11.1';
import { wavePlanes, NS } from './story.js?v=2.11.1';

/** The G2 openings' parts of the molecule's wave after G2 (planes f ≥ NS/2) and, per plane, Σₙ|ψₙ|² (Float32Array on S.x). */
export function openingParts(S, mol, { minWeight = 1e-5 } = {}) {
  const pre = mol.wave.pre, D = S.D * S.v / mol.dr.v, N = S.N, a = new Float64Array(N), b = new Float64Array(N);
  let tot = 0; for (let i = 0; i < N; i++) { a[i] = pre.re[i] * S.T2[i]; b[i] = pre.im[i] * S.T2[i]; tot += a[i] * a[i] + b[i] * b[i]; }
  const cellOf = x => Math.round(x / S.d), cells = new Map();
  for (let i = 0; i < N; i++) { const n = cellOf(S.x[i]), q = a[i] * a[i] + b[i] * b[i]; cells.set(n, (cells.get(n) ?? 0) + q); }
  const kicks = mol.collisions.filter(c => c.s >= 0.5).map(c => [c.s, c.q]), parts = [];
  for (const [n, q] of [...cells].sort((x, y) => x[0] - y[0])) {
    if (q / Math.max(1e-300, tot) < minWeight) continue;
    const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) if (cellOf(S.x[i]) === n) { re[i] = a[i]; im[i] = b[i]; }
    parts.push({ n, weight: q / tot, W: wavePlanes(S, re, im, D, 0.5, kicks) });
  }
  const inc = [];
  for (let f = NS / 2; f <= NS; f++) { const s = new Float32Array(N); for (const p of parts) { const r = p.W.re[f], m = p.W.im[f]; for (let i = 0; i < N; i++) s[i] += r[i] * r[i] + m[i] * m[i]; } inc[f] = s; }
  return { parts, inc, kept: parts.reduce((x, p) => x + p.weight, 0) };
}

/** ψ′ and ψ″ by FFT on the periodic grid (exact for the band-limited wave). */
function derivatives(S, re, im) {
  const N = S.N, r1 = Float64Array.from(re), i1 = Float64Array.from(im); fft(r1, i1);
  const r2 = new Float64Array(N), i2 = new Float64Array(N), dr = new Float64Array(N), di = new Float64Array(N);
  for (let k = 0; k < N; k++) { const kx = S.kx[k]; dr[k] = -kx * i1[k]; di[k] = kx * r1[k]; r2[k] = -kx * kx * r1[k]; i2[k] = -kx * kx * i1[k]; }
  ifft(dr, di); ifft(r2, i2); return { dr, di, r2, i2 };
}

/** dx/ds on S.x for the plane (re, im); NaN where |ψ|² < floor × its maximum. */
export function velocity(S, re, im, D, floor = 1e-6) {
  const { dr, di } = derivatives(S, re, im), N = S.N, v = new Float64Array(N); let pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, re[i] * re[i] + im[i] * im[i]);
  for (let i = 0; i < N; i++) { const rho = re[i] * re[i] + im[i] * im[i]; v[i] = rho < floor * pk ? NaN : 2 * D * (re[i] * di[i] - im[i] * dr[i]) / rho; }
  return v;
}

/** v on a grid `up` times finer (band-limited interpolation by zero-padding the spectrum, as the quantile rule of quantile.js):
 *  { x0, dx, v }. The wave carries much of its power near the grid's Nyquist wavenumber after G2, so linear interpolation of v
 *  between grid points is not enough near the fringes; this is the field the Pilot Wave arrows sample. */
export function velocityFine(S, re, im, D, up = 4) {
  const N = S.N, M = N * up, a = Float64Array.from(re), b = Float64Array.from(im); fft(a, b);
  const pr = new Float64Array(M), pi = new Float64Array(M), qr = new Float64Array(M), qi = new Float64Array(M);
  for (let k = 0; k < N; k++) { const j = k < N / 2 ? k : M - N + k, kx = S.kx[k]; pr[j] = a[k] * up; pi[j] = b[k] * up; qr[j] = -kx * b[k] * up; qi[j] = kx * a[k] * up; }
  ifft(pr, pi); ifft(qr, qi);
  const v = new Float64Array(M), rho = new Float64Array(M), J = new Float64Array(M); let pk = 0; for (let i = 0; i < M; i++) pk = Math.max(pk, pr[i] * pr[i] + pi[i] * pi[i]);
  for (let i = 0; i < M; i++) { rho[i] = pr[i] * pr[i] + pi[i] * pi[i]; J[i] = 2 * D * (pr[i] * qi[i] - pi[i] * qr[i]); v[i] = rho[i] < 1e-9 * pk ? NaN : J[i] / rho[i]; }
  return { x0: S.x[0], dx: S.dx / up, v, rho, J };
}

/** Q = −D R″/R on S.x, with R″/R = ρ″/2ρ − (ρ′/2ρ)², ρ′ = 2 Re ψ*ψ′, ρ″ = 2 Re ψ*ψ″ + 2|ψ′|²; NaN where ρ is negligible. */
export function quantumPotential(S, re, im, D, floor = 1e-6) {
  const { dr, di, r2, i2 } = derivatives(S, re, im), N = S.N, Q = new Float64Array(N); let pk = 0;
  for (let i = 0; i < N; i++) pk = Math.max(pk, re[i] * re[i] + im[i] * im[i]);
  for (let i = 0; i < N; i++) {
    const rho = re[i] * re[i] + im[i] * im[i]; if (rho < floor * pk) { Q[i] = NaN; continue; }
    const r1 = 2 * (re[i] * dr[i] + im[i] * di[i]), rr = 2 * (re[i] * r2[i] + im[i] * i2[i]) + 2 * (dr[i] * dr[i] + di[i] * di[i]);
    Q[i] = -D * (rr / (2 * rho) - (r1 / (2 * rho)) ** 2);
  }
  return Q;
}

/**
 * Wigner function of ρ (row-major M×M, interleaved re/im: rho[2(iM + j)] = Re ρ(x_i, x_j)) on x_i = x0 + i h.
 * Returns { W (M × P, row = x), p (P values, rad/µm) }: W(x_i, p) = (2h/π)·Σ_k Re[ρ(x_{i+k}, x_{i−k}) e^{−2ipkh}] × ½ (the
 * Riemann sum of (1/π)∫ dy with y = kh). Normalised so that Σ_p W Δp = ρ(x, x).
 */
export function wigner(rho, M, h, { P = 96, pMax = Math.PI / (2 * h) } = {}) {
  const p = Float64Array.from({ length: P }, (_, j) => -pMax + 2 * pMax * (j + 0.5) / P), W = new Float32Array(M * P);
  for (let i = 0; i < M; i++) {
    const K = Math.min(i, M - 1 - i);
    for (let j = 0; j < P; j++) {
      let acc = 0; const pj = p[j];
      for (let k = -K; k <= K; k++) { const o = 2 * ((i + k) * M + (i - k)), c = Math.cos(2 * pj * k * h), s = Math.sin(2 * pj * k * h); acc += rho[o] * c + rho[o + 1] * s; }
      W[i * P + j] = acc * h / Math.PI;
    }
  }
  return { W, p, dp: 2 * pMax / P };
}
