// Pilot Wave guidance in real time for the gas-decoherence app (pure; no DOM).
// The molecule's transverse wave ψ(x, s) is kept in Fourier space (free flight is a phase); every frame the particles move
// with dX/ds = 2D Im(∂ₓψ/ψ)|_X, integrated by RK4 from the wave at s, s + h/2 and s + h. ψ, ψ′ and ψ″ come from the
// spectrum, and ψ, ψ′ are evaluated at X by cubic Hermite interpolation, so the guidance is accurate to O(dx⁴) between
// grid points. A collision multiplies ψ by e^{iqx}: |ψ|² and the particle stay where they are; the velocity changes.
// G2 at s = ½ multiplies ψ by T₂(x); a particle passes when u < T₂(X)² and otherwise stops on the bar.
// Records (decoherence): with the gas states ⟨E_j|E_i⟩ the guidance uses Σ_ij ψ_i* ψ_j′ ⟨E_i|E_j⟩; for the actual gas
// record (the kick that happened) this reduces to the single conditional wave used here.
import { fft, ifft } from './numerics.js?v=2.14.2';

export class GuidedWave {
  constructor(S, re, im, { D = S.D } = {}) {
    this.S = S; this.D = D; this.N = S.N; this.s = 0;
    this.kr = Float64Array.from(re); this.ki = Float64Array.from(im); fft(this.kr, this.ki);
    this.k2 = Float64Array.from(S.kx, k => k * k);
    this.cache = new Map();
  }
  /** ψ̂ → ψ̂ e^{−iDk²ds}. */
  flight(ds) {
    if (!ds) return;
    for (let i = 0; i < this.N; i++) { const a = -this.D * this.k2[i] * ds, c = Math.cos(a), s = Math.sin(a), r = this.kr[i]; this.kr[i] = r * c - this.ki[i] * s; this.ki[i] = r * s + this.ki[i] * c; }
    this.s += ds; this.cache.clear();
  }
  /** Apply f(x, re, im) → [re, im] in position space (a kick or a mask). */
  inX(f) {
    const re = this.kr.slice(), im = this.ki.slice(); ifft(re, im);
    for (let i = 0; i < this.N; i++) { const [a, b] = f(this.S.x[i], re[i], im[i], i); re[i] = a; im[i] = b; }
    fft(re, im); this.kr = re; this.ki = im; this.cache.clear();
  }
  kick(q) { this.inX((x, a, b) => { const c = Math.cos(q * x), s = Math.sin(q * x); return [a * c - b * s, a * s + b * c]; }); }
  mask(T) { this.inX((x, a, b, i) => [a * T[i], b * T[i]]); }
  /** ψ, ψ′, ψ″ on the grid at the current s. */
  snapshot() {
    if (this.cache.has('snap')) return this.cache.get('snap');
    const N = this.N, out = [];
    for (let p = 0; p < 3; p++) {   // multiply by (ik)^p
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) { const k = this.S.kx[i]; let a = this.kr[i], b = this.ki[i]; for (let m = 0; m < p; m++) { const t = a; a = -k * b; b = k * t; } re[i] = a; im[i] = b; }
      ifft(re, im); out.push(re, im);
    }
    const snap = { pr: out[0], pi: out[1], dr: out[2], di: out[3], d2r: out[4], d2i: out[5] };
    this.cache.set('snap', snap); return snap;
  }
  /** Density |ψ|² on the grid. */
  density() { const s = this.snapshot(); return Float64Array.from(s.pr, (v, i) => v * v + s.pi[i] * s.pi[i]); }
}

/** Guidance velocity dX/ds at X from a snapshot (cubic Hermite for ψ with ψ′, and for ψ′ with ψ″). */
export function velocity(S, snap, X, D = S.D) {
  const L = 2 * S.W, x0 = S.x[0], dx = S.dx, N = S.N;
  const u = ((((X - x0) % L) + L) % L) / dx, i = Math.floor(u) % N, j = (i + 1) % N, t = u - Math.floor(u);
  const h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h01 = -2 * t ** 3 + 3 * t * t, h11 = t ** 3 - t * t;
  const herm = (f, g) => h00 * f[i] + h10 * dx * g[i] + h01 * f[j] + h11 * dx * g[j];
  const pr = herm(snap.pr, snap.dr), pi = herm(snap.pi, snap.di), dr = herm(snap.dr, snap.d2r), di = herm(snap.di, snap.d2i);
  const den = pr * pr + pi * pi;
  return den > 1e-300 ? 2 * D * (pr * di - pi * dr) / den : 0;
}

/** One RK4 step of length h for the particles X (in place); the wave advances by h. */
export function rk4Step(S, wave, X, h, alive = null) {
  const a = wave.snapshot(); wave.flight(h / 2); const b = wave.snapshot(); wave.flight(h / 2); const c = wave.snapshot();
  for (let p = 0; p < X.length; p++) {
    if (alive && !alive[p]) continue;
    const x = X[p], k1 = velocity(S, a, x, wave.D), k2 = velocity(S, b, x + h / 2 * k1, wave.D), k3 = velocity(S, b, x + h / 2 * k2, wave.D), k4 = velocity(S, c, x + h * k3, wave.D);
    X[p] = x + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
  }
}

/**
 * Move particles from the wave's current s to s1 in frames of length `frame` (RK4 sub-steps of at most `maxStep`),
 * applying kicks [[s, q]] and G2 at s = ½ exactly at their places. `onFrame(s, X)` after each frame.
 * passU[p]: the uniform that decides whether particle p passes G2.
 */
export function guide(S, wave, X, { to = 1, frame = 1 / 360, maxStep = frame, kicks = [], passU = null, alive = new Uint8Array(X.length).fill(1), onFrame = null } = {}) {
  const events = kicks.filter(([s]) => s > wave.s && s < to).map(([s, q]) => ({ s, q }));
  if (wave.s < 0.5 && to >= 0.5) events.push({ s: 0.5, g2: true });
  events.sort((a, b) => a.s - b.s);
  const stepTo = target => { while (wave.s < target - 1e-12) { const h = Math.min(maxStep, target - wave.s); rk4Step(S, wave, X, h, alive); } };
  let nextFrame = Math.min(to, (Math.floor(wave.s / frame + 1e-9) + 1) * frame);
  for (;;) {
    const ev = events[0], target = Math.min(nextFrame, ev ? ev.s : Infinity);
    stepTo(target);
    if (ev && Math.abs(wave.s - ev.s) < 1e-12) {
      events.shift();
      if (ev.g2) {
        for (let p = 0; p < X.length; p++) if (alive[p]) { const T = S.grating(X[p], 0, S.g2); if (!((passU ? passU[p] : 0) < T * T)) alive[p] = 0; }
        wave.mask(S.T2);
      } else wave.kick(ev.q);
    }
    if (Math.abs(wave.s - nextFrame) < 1e-12) { onFrame?.(wave.s, X, alive); if (nextFrame >= to - 1e-12) break; nextFrame = Math.min(to, nextFrame + frame); }
  }
  return alive;
}

/**
 * ψ and ψ′ at X straight from a spectrum (the band-limited wave, no grid interpolation): ψ(X) = (1/N) Σ_m ψ̂_m e^{ik_m(X − x₀)}.
 * Returns the guidance velocity 2D Im(ψ′/ψ).
 */
export function spectralVelocity(S, kr, ki, X, D = S.D) {
  const N = S.N, th = 2 * Math.PI * (X - S.x[0]) / (N * S.dx), cr = Math.cos(th), ci = Math.sin(th);
  let zr = 1, zi = 0, pr = 0, pi = 0, dr = 0, di = 0;
  for (let m = 0; m <= N / 2; m++) {
    const kp = S.kx[m];   // m = N/2 is the (negative) Nyquist term: counted once
    let ar = kr[m] * zr - ki[m] * zi, ai = kr[m] * zi + ki[m] * zr; pr += ar; pi += ai; dr -= kp * ai; di += kp * ar;
    if (m > 0 && m < N / 2) { const j = N - m, kn = S.kx[j]; ar = kr[j] * zr + ki[j] * zi; ai = ki[j] * zr - kr[j] * zi; pr += ar; pi += ai; dr -= kn * ai; di += kn * ar; }
    const t = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = t;
  }
  const den = pr * pr + pi * pi;
  return den > 1e-300 ? 2 * D * (pr * di - pi * dr) / den : 0;
}

/** The spectrum of the wave advanced by dt (a new pair of arrays; the wave is unchanged). */
function advanced(wave, dt) {
  const N = wave.N, r = new Float64Array(N), i2 = new Float64Array(N);
  for (let k = 0; k < N; k++) { const a = -wave.D * wave.k2[k] * dt, c = Math.cos(a), s = Math.sin(a); r[k] = wave.kr[k] * c - wave.ki[k] * s; i2[k] = wave.kr[k] * s + wave.ki[k] * c; }
  return [r, i2];
}

// Dormand–Prince 5(4) tableau
const C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const A = [[], [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729], [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
const B5 = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0], B4 = [5179 / 57600, 0, 7571 / 16695, 393 / 640, -92097 / 339200, 187 / 2100, 1 / 40];

/**
 * One particle guided by its own wave from wave.s to s1 (no event inside), adaptive Dormand–Prince with absolute
 * tolerance `tol` (µm). Advances the wave to s1 and returns X(s1).
 */
export function advanceParticle(S, wave, X, s1, { tol = 1e-5, hMax = 1 / 60 } = {}) {
  let s = wave.s, h = Math.min(hMax, s1 - s, wave.h || hMax);
  while (s < s1 - 1e-13) {
    h = Math.min(h, s1 - s);
    const k = [];
    for (let st = 0; st < 7; st++) {
      let x = X; for (let j = 0; j < st; j++) x += h * A[st][j] * k[j];
      const [r, i2] = advanced(wave, s + C[st] * h - wave.s);
      k.push(spectralVelocity(S, r, i2, x, wave.D));
    }
    let x5 = X, x4 = X; for (let j = 0; j < 7; j++) { x5 += h * B5[j] * k[j]; x4 += h * B4[j] * k[j]; }
    const err = Math.abs(x5 - x4);
    if (err <= tol || h < 1e-7) { X = x5; s += h; }
    h = Math.min(hMax, h * Math.min(4, Math.max(0.2, 0.9 * (tol / Math.max(err, 1e-300)) ** 0.2)));
  }
  wave.flight(s1 - wave.s); wave.h = h;
  return X;
}

/**
 * A whole molecule in real time: its wave from G1 with the kicks [[s, q]] it gets and G2 at s = ½; X(s) at every
 * frame boundary (`frame` in s). passU decides G2 (pass when passU < T₂(X)²). Returns { X, alive, frames: [[s, X]] }.
 */
export function guideMolecule(S, re, im, X0, { kicks = [], passU = 0, frame = 1 / 360, D = S.D, tol = 1e-5, keepFrames = true } = {}) {
  const wave = new GuidedWave(S, re, im, { D }), events = [...kicks.map(([s, q]) => ({ s, q })), { s: 0.5, g2: true }].sort((a, b) => a.s - b.s);
  let X = X0, alive = true, nextFrame = frame; const frames = keepFrames ? [[0, X]] : null;
  while (wave.s < 1 - 1e-12) {
    const ev = events[0], target = Math.min(nextFrame, ev ? ev.s : 1, 1);
    if (alive) X = advanceParticle(S, wave, X, target, { tol }); else wave.flight(target - wave.s);
    if (ev && Math.abs(wave.s - ev.s) < 1e-12) {
      events.shift();
      if (ev.g2) { const T = S.grating(X, 0, S.g2); if (alive && !(passU < T * T)) alive = false; wave.mask(S.T2); } else wave.kick(ev.q);
    }
    if (Math.abs(wave.s - nextFrame) < 1e-12 || wave.s >= 1 - 1e-12) { if (keepFrames) frames.push([wave.s, X]); nextFrame = Math.min(1, nextFrame + frame); }
  }
  return { X, alive, frames };
}
