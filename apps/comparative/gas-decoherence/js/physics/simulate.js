// One history per molecule, the same for all three interpretations (port of qontic_gas/simulate.py).
// A history, from counter-based random numbers keyed by (run seed, molecule number):
//   entry place u in the G1 slit (accepted with the probability of passing G1); its wave ψ = Gaussian × G1;
//   its Pilot Wave position from a quantile u_q of the band-limited |ψ|² (equal-quantile rule: the 1D guidance law solved exactly);
//   collisions: number ~ Poisson(n̄), times uniform over the flight, kicks q ~ N(0, (1/2ℓ)²): ψ → ψ e^{iqx} (|ψ|² and X unchanged);
//   G2 at s = ½: the molecule passes with probability T₂(X)² (the grating at X); then ψ → T₂ψ and the quantile is recomputed at the same X;
//   the click at X(1), shown moved by a whole number of periods into the counted screen.
import { uniform, normal, poisson } from './numerics.js?v=2.10.0';
import { propagate } from './predict.js?v=2.10.0';
import { quantileAt, cdfAt } from './quantile.js?v=2.10.0';

export function draws(S, seed, index, nbarOfV, dv = 0) {
  let u = 0;
  for (let i = 0; i < 64; i++) { const cand = (uniform(seed, index, 1 + i) - 0.5) * S.d; if (uniform(seed, index, 65 + i) < S.g1Pass(cand)) { u = cand; break; } }
  const zv = normal(seed, index, 134), v = S.v * (1 + dv * Math.max(-3, Math.min(3, zv))), nbar = nbarOfV(v);
  const k = nbar > 0 ? poisson(nbar, uniform(seed, index, 138)) : 0;
  const times = Array.from({ length: k }, (_, j) => uniform(seed, index, 140 + j)).sort((a, b) => a - b);
  const q = Array.from({ length: k }, (_, j) => normal(seed, index, 300 + 2 * j) / (2 * S.ell));
  return { index, u, uq: uniform(seed, index, 130), ug2: uniform(seed, index, 131), ug3: uniform(seed, index, 132), udisp: uniform(seed, index, 133),
    v, nbar, times, q, zdet: normal(seed, index, 136) };
}

export function displayShift(S, Xrel, udisp) {
  const w = S.visWindow(), m = Math.max(1, Math.round(2 * w / S.d)), n0 = Math.ceil((-w - Xrel) / S.d - 1e-9);
  return (n0 + Math.min(m - 1, Math.floor(udisp * m))) * S.d;
}
function kick(S, re, im, q) {
  for (let i = 0; i < S.N; i++) { const c = Math.cos(q * S.x[i]), s = Math.sin(q * S.x[i]), r = re[i]; re[i] = r * c - im[i] * s; im[i] = r * s + im[i] * c; }
}

/**
 * Evolve one molecule's wave from s0 to s1 with its collisions (kicks list [[s, q], …]); optional frame callback
 * at every multiple of 1/nf. Returns nothing; (re, im) are updated in place.
 */
function evolve(S, re, im, D, s0, s1, kicks, nf = 0, onFrame = null) {
  const events = kicks.filter(([s]) => s >= s0 && s < s1);
  if (nf) for (let f = Math.ceil(s0 * nf - 1e-9); f / nf < s1 - 1e-12; f++) if (f / nf > s0 + 1e-12) events.push([f / nf, null, f]);
  events.sort((a, b) => a[0] - b[0]);
  let t = s0;
  for (const [s, q, f] of events) {
    if (s > t) { propagate(S, re, im, D, s - t); t = s; }
    if (q !== null) kick(S, re, im, q); else onFrame?.(f);
  }
  if (s1 > t) propagate(S, re, im, D, s1 - t);
}

/** Pilot Wave position for quantile u of the band-limited |ψ|² (js/physics/quantile.js, 2× upsampled), and back. */
const UP = 2;
const qPos = (S, re, im, u) => quantileAt(S, re, im, u, UP);
const qOf = (S, re, im, X) => cdfAt(S, re, im, X, UP);
/** G2 amplitude transmission at X (the grating function itself, not a grid cell). */
const T2at = (S, X) => S.grating(X, 0, S.g2);

/** The click (or the stop at G2) of one molecule; with nf > 0 also its density and Pilot Wave position at every frame. */
export function history(S, dr, { det = 0, nf = 0, kicks = null, keep = false } = {}) {
  const { re, im } = S.packet(0, dr.u), D = S.D * S.v / dr.v, ks = kicks ?? dr.times.map((s, j) => [s, dr.q[j]]);
  let uq = dr.uq;
  const frames = nf ? { rho: [], X: new Float64Array(nf + 1) } : null;
  const snap = f => {   // drawn frames: grid-linear density (within nm of the band-limited one); G2 and the click: exact rule
    const rho = new Float32Array(S.N); let s = 0;
    for (let i = 0; i < S.N; i++) { rho[i] = re[i] * re[i] + im[i] * im[i]; s += rho[i]; }
    frames.rho[f] = rho; frames.X[f] = f === nf || 2 * f === nf ? qPos(S, re, im, uq) : quantileAt(S, re, im, uq, 1); frames.norm = s * S.dx;
  };
  if (frames) snap(0);
  evolve(S, re, im, D, 0, 0.5, ks, nf, frames ? snap : null);
  const Xg = qPos(S, re, im, uq), alive = dr.ug2 < T2at(S, Xg) ** 2;
  for (let i = 0; i < S.N; i++) { re[i] *= S.T2[i]; im[i] *= S.T2[i]; }
  if (keep || alive) uq = qOf(S, re, im, Xg);
  if (frames) snap(Math.round(nf / 2));
  evolve(S, re, im, D, 0.5, 1 + 1e-12, ks, nf, frames ? snap : null);
  const X = alive ? qPos(S, re, im, uq) : Xg;
  if (frames) snap(nf);
  const xr = X + det * dr.zdet, shift = displayShift(S, alive ? xr : Xg, dr.udisp);
  return { index: dr.index, alive, X, Xg, shift, hit: alive ? xr + shift : null, ncol: dr.times.length, times: dr.times, q: dr.q, v: dr.v, frames };
}

/**
 * One molecule in real time, frame by frame: its wave advances by FFT free flight with its kicks and G2 at their places,
 * and its Pilot Wave position follows the guidance law dX/ds = 2D Im(ψ′/ψ). In one transverse dimension that law
 * conserves the probability to the left of X, so its exact integral over any frame is X(s) = F_s⁻¹(u_q), with u_q fixed
 * between G2 events and F the CDF of the band-limited |ψ|²: no step error and no drift (js/physics/guidance.js integrates
 * the same law with RK4 as a check). Same random numbers and rules as history(), so the click is the same.
 */
export class Flight {
  constructor(S, dr, { det = 0 } = {}) {
    const { re, im } = S.packet(0, dr.u);
    Object.assign(this, { S, dr, det, re, im, D: S.D * S.v / dr.v, s: 0, uq: dr.uq, alive: true, passed: false, Xg: null, ki: 0 });
    this.kicks = dr.times.map((s, j) => [s, dr.q[j]]);
    this.X = qPos(S, re, im, this.uq);
  }
  /** Advance to s1 (≤ 1) and return X(s1); a molecule stopped by G2 stays at its place on the bar. */
  advanceTo(s1) {
    const S = this.S; s1 = Math.min(1, s1);
    while (this.s < s1 - 1e-13) {
      const tk = this.ki < this.kicks.length ? this.kicks[this.ki][0] : Infinity, tg = this.passed ? Infinity : 0.5, t = Math.min(s1, tk, tg);
      if (t > this.s) { propagate(S, this.re, this.im, this.D, t - this.s); this.s = t; }
      if (tk <= tg && this.s === tk) { kick(S, this.re, this.im, this.kicks[this.ki][1]); this.ki++; }
      else if (this.s === tg) {
        const Xg = qPos(S, this.re, this.im, this.uq);
        this.alive = this.dr.ug2 < T2at(S, Xg) ** 2; this.Xg = Xg; this.passed = true;
        for (let i = 0; i < S.N; i++) { this.re[i] *= S.T2[i]; this.im[i] *= S.T2[i]; }
        if (this.alive) this.uq = qOf(S, this.re, this.im, Xg);
      }
    }
    this.X = this.passed && !this.alive ? this.Xg : qPos(S, this.re, this.im, this.uq);
    return this.X;
  }
  /** The click after s = 1 (as history()): null for a molecule stopped by G2. */
  hit() {
    const S = this.S, xr = this.X + this.det * this.dr.zdet, shift = displayShift(S, this.alive ? xr : this.Xg, this.dr.udisp);
    return { shift, hit: this.alive ? xr + shift : null };
  }
}

/** Three-point Gauss–Hermite kick branches for the first collisions (weights 2/3, 1/6, 1/6; q = 0, ±√3/(2ℓ)). */
export function kickBranches(S, dr, maxBranched = 3) {
  const nodes = [[0, 2 / 3], [Math.sqrt(3) / (2 * S.ell), 1 / 6], [-Math.sqrt(3) / (2 * S.ell), 1 / 6]];
  let out = [{ w: 1, kicks: [], path: [] }];
  dr.times.forEach((s, j) => {
    if (j >= maxBranched) { out.forEach(b => b.kicks.push([s, dr.q[j]])); return; }
    out = out.flatMap(b => nodes.map(([q, w], n) => ({ w: b.w * w, kicks: [...b.kicks, [s, q]], path: [...b.path, n] })));
  });
  return out;
}
