// The molecule's transverse density matrix ρ(x, x′, s) and its master equation (reference: reference/decoherence/master.py).
// Molecules entering one G1 slit (all entry places, incoherent): ρ₀ = Σ_u w_u ψ_u ψ_u† / Σ_u w_u. Between the gratings
//   ∂ρ/∂s = −i D (−∂²ₓ + ∂²ₓ′) ρ − n̄ [1 − η(x − x′)] ρ,
// with n̄ collisions per flight (rate n̄ per unit s = 2LΓ/v) and η the decoherence function of one collision (Gaussian
// kicks: η(r) = e^{−r²/8ℓ²}, so F(Δx) = n̄[1 − η(Δx)] grows as Δx² and saturates at n̄). G2 multiplies ρ by T₂(x)T₂(x′)
// at s = ½. Steps: Strang splitting, ½ flight (exact, FFT) · localisation (exact in x) · ½ flight, so the scheme is
// completely positive and trace preserving between the gratings. ρ is stored row-major (row x, column x′), unnormalised
// after G2 (its trace is then the G2 transmission).
import { fft, ifft } from './numerics.js?v=2.14.0';
import { propagate } from './predict.js?v=2.14.0';
import { etaGauss } from './scattering.js?v=2.14.0';

/** ρ₀ of the molecules from G1 slit 0 (trace Σ ρ_ii dx = 1); with `u`, the pure state of one molecule entering at u. */
export function initialRho(S, { u = null } = {}) {
  const N = S.N, re = new Float64Array(N * N), im = new Float64Array(N * N);
  let wsum = 0;
  for (const u0 of u === null ? S.uGrid : [u]) {
    const u = u0;
    const p = S.packet(0, u); wsum += p.w;
    for (let i = 0; i < N; i++) { if (!p.re[i]) continue; const a = p.w * p.re[i]; for (let j = 0; j < N; j++) re[i * N + j] += a * p.re[j]; }   // packets are real at G1
  }
  for (let k = 0; k < N * N; k++) re[k] /= wsum;
  return { N, re, im };
}

/** ρ → U ρ U† for free flight over ds: columns get e^{−iDk²ds}, rows its conjugate (the kernel is even in x − x′). */
export function flight(S, rho, ds, D = S.D) {
  const N = S.N, ph = Float64Array.from(S.kx, k => -D * k * k * ds), cr = new Float64Array(N), ci = new Float64Array(N);
  const apply = sign => { fft(cr, ci); for (let k = 0; k < N; k++) { const c = Math.cos(ph[k]), s = sign * Math.sin(ph[k]), r = cr[k]; cr[k] = r * c - ci[k] * s; ci[k] = r * s + ci[k] * c; } ifft(cr, ci); };
  for (let j = 0; j < N; j++) {   // columns: U on the left
    for (let i = 0; i < N; i++) { cr[i] = rho.re[i * N + j]; ci[i] = rho.im[i * N + j]; }
    apply(1);
    for (let i = 0; i < N; i++) { rho.re[i * N + j] = cr[i]; rho.im[i * N + j] = ci[i]; }
  }
  for (let i = 0; i < N; i++) {   // rows: U† on the right
    const o = i * N; cr.set(rho.re.subarray(o, o + N)); ci.set(rho.im.subarray(o, o + N));
    apply(-1);
    rho.re.set(cr, o); rho.im.set(ci, o);
  }
}

/** The localisation factor of one step, e^{−n̄ Δs [1 − η(x − x′)]}, as a Toeplitz table over i − j. */
function decayTable(S, nbar, ell, ds) {
  const N = S.N, t = new Float64Array(2 * N - 1);
  for (let k = -(N - 1); k < N; k++) t[k + N - 1] = Math.exp(-nbar * ds * (1 - etaGauss(k * S.dx, ell)));
  return t;
}

/**
 * Evolve ρ₀ from s = 0 to s = 1 (or `upTo`) with n̄ collisions per flight; `onStep(s, rho)` after every step.
 * Returns ρ at the end (unnormalised after G2) and the G2 transmission.
 */
export function evolveRho(S, { nbar = 0, ell = S.ell, steps = 120, upTo = 1, rho = initialRho(S), collisions = [], D = S.D, onStep = null } = {}) {
  if (steps % 2) throw new Error('steps must be even (G2 sits at s = 1/2)');
  const N = S.N, ds = 1 / steps, dec = decayTable(S, nbar, ell, ds), last = Math.round(upTo * steps);
  const eta = collisions.length ? decayTable(S, 1, ell, 1).map(v => 1 + Math.log(v)) : null;   // η(i − j) as a Toeplitz table
  const unread = () => { for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = eta[i - j + N - 1], k = i * N + j; rho.re[k] *= f; rho.im[k] *= f; } };
  let trans = 1, ci = 0;
  const cs = [...collisions].sort((a, b) => a - b);
  for (let n = 0; n < last; n++) {
    const s0 = n * ds, s1 = s0 + ds;
    if (cs.length && cs[ci] !== undefined && cs[ci] < s1) {   // one molecule's unread collisions at their own places: ρ → η(x − x′) ρ
      let t = s0;
      while (ci < cs.length && cs[ci] < s1) { flight(S, rho, cs[ci] - t, D); unread(); t = cs[ci++]; }
      flight(S, rho, s1 - t, D);
    } else {
      flight(S, rho, ds / 2, D);
      if (nbar > 0) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = dec[i - j + N - 1], k = i * N + j; rho.re[k] *= f; rho.im[k] *= f; }
      flight(S, rho, ds / 2, D);
    }
    if (n + 1 === steps / 2) {
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const f = S.T2[i] * S.T2[j], k = i * N + j; rho.re[k] *= f; rho.im[k] *= f; }
      trans = trace(S, rho);
    }
    onStep?.((n + 1) * ds, rho);
  }
  return { rho, trans };
}

export const trace = (S, rho) => { let t = 0; for (let i = 0; i < S.N; i++) t += rho.re[i * S.N + i]; return t * S.dx; };
export const density = (S, rho) => Float64Array.from({ length: S.N }, (_, i) => Math.max(0, rho.re[i * S.N + i]));

/** Largest |ρ_ij − ρ_ji*| relative to the largest |ρ_ij|. */
export function hermiticity(rho) {
  const N = rho.N; let d = 0, m = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = j * N + i; d = Math.max(d, Math.hypot(rho.re[a] - rho.re[b], rho.im[a] + rho.im[b])); m = Math.max(m, Math.hypot(rho.re[a], rho.im[a])); }
  return d / m;
}

/** True when ρ·dx + shift·I has a Cholesky factor, i.e. its smallest eigenvalue exceeds −shift (complex Hermitian). */
export function choleskyOk(S, rho, shift) {
  const N = S.N, Lr = new Float64Array(N * N), Li = new Float64Array(N * N);
  for (let j = 0; j < N; j++) {
    let d = rho.re[j * N + j] * S.dx + shift;
    for (let k = 0; k < j; k++) d -= Lr[j * N + k] ** 2 + Li[j * N + k] ** 2;
    if (!(d > 0)) return false;
    const l = Math.sqrt(d); Lr[j * N + j] = l;
    for (let i = j + 1; i < N; i++) {   // L_ij = (A_ij − Σ_k L_ik L_jk*) / L_jj
      let sr = rho.re[i * N + j] * S.dx, si = rho.im[i * N + j] * S.dx;
      for (let k = 0; k < j; k++) { const ar = Lr[i * N + k], ai = Li[i * N + k], br = Lr[j * N + k], bi = -Li[j * N + k]; sr -= ar * br - ai * bi; si -= ar * bi + ai * br; }
      Lr[i * N + j] = sr / l; Li[i * N + j] = si / l;
    }
  }
  return true;
}

/**
 * One stochastic history of the same master equation: an entry place drawn with weight w_u, a Poisson number of
 * collisions (mean n̄) at uniform places, Gaussian kicks of rms 1/2ℓ, the G2 mask applied to the amplitude.
 * E[ψψ†] over histories equals ρ (unnormalised after G2). `rand()` returns uniforms in [0, 1).
 */
export function historyPsi(S, { nbar, ell = S.ell, rand }) {
  const ws = Array.from(S.uGrid, u => S.packet(0, u).w), tot = ws.reduce((a, b) => a + b, 0);
  let r = rand() * tot, j = 0; while (j < ws.length - 1 && r >= ws[j]) { r -= ws[j]; j++; }
  const { re, im } = S.packet(0, S.uGrid[j]);
  let k = 0, p = Math.exp(-nbar), c = p; const u0 = rand(); while (u0 > c && k < 60) { k++; p *= nbar / k; c += p; }
  const events = Array.from({ length: k }, () => [rand(), Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()) / (2 * ell)]);
  events.push([0.5, null]); events.sort((a, b) => a[0] - b[0]);
  let s = 0;
  for (const [t, q] of events) {
    propagate(S, re, im, S.D, t - s); s = t;
    if (q === null) for (let i = 0; i < S.N; i++) { re[i] *= S.T2[i]; im[i] *= S.T2[i]; }
    else for (let i = 0; i < S.N; i++) { const c2 = Math.cos(q * S.x[i]), s2 = Math.sin(q * S.x[i]), a = re[i]; re[i] = a * c2 - im[i] * s2; im[i] = a * s2 + im[i] * c2; }
  }
  propagate(S, re, im, S.D, 1 - s);
  return { re, im };
}
