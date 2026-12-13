// The three-grating Talbot–Lau apparatus and the numerical grid (port of qontic_gas/apparatus.py).
// Lengths in µm; s = z/2L is the flight fraction: G1 at s = 0, G2 at s = ½, the G3 plane at s = 1.
// Paraxial wave i ∂ψ/∂s = −D ∂²ψ/∂x², D = L/k, solved exactly by FFT on a periodic grid of whole periods.
import { H, AMU, M_C70_U, L_GRATING, V_REF, G2_REF, ELL_REF } from './constants.js?v=2.11.0';
import { pyRound, interp } from './numerics.js?v=2.11.0';

export class Setup {
  constructor({ d = 0.991, v = V_REF, L = L_GRATING, open_frac = 475 / 991, g2_frac = G2_REF / 0.991, W = 16.0, N = 768, frames = 120,
    src_sigma = 0.05, nsrc = 6, ell = ELL_REF, smooth = 0.03, screen = 10.0, npix = 100, mass = M_C70_U } = {}) {
    W = pyRound(2 * W / d) * d / 2;
    Object.assign(this, { d, v, L, W, N, open_frac, g2_frac, frames, src_sigma, nsrc, ell, smooth, screen, npix, mass });
    this.slit = open_frac * d; this.g2 = g2_frac * d;
    this.lam = H / (mass * AMU * v) * 1e6; this.k = 2 * Math.PI / this.lam; this.D = L * 1e6 / this.k;
    this.dx = 2 * W / N;
    this.x = Float64Array.from({ length: N }, (_, i) => -W + i * this.dx);
    this.kx = Float64Array.from({ length: N }, (_, i) => 2 * Math.PI * (i < N / 2 ? i : i - N) / (N * this.dx));
    this.T1 = Float64Array.from(this.x, x => this.grating(x, 0));
    this.T2 = Float64Array.from(this.x, x => this.grating(x, 0, this.g2));
    this.uGrid = Float64Array.from({ length: 49 }, (_, i) => -d / 2 + i * d / 49 + d / 98);
    this.uTab = Float64Array.from({ length: 201 }, (_, i) => -d / 2 + i * d / 200);
    this.g1Tab = Float64Array.from(this.uTab, u => this.g1Weight(u));
  }
  get talbot_m() { return (this.d * 1e-6) ** 2 / (this.lam * 1e-6); }
  /** Amplitude transmission 0…1, period d, slits `width` wide, soft edges. */
  grating(x, shift = 0, width = null) {
    const w = width ?? this.slit, d = this.d, q = ((((x - shift + d / 2) % d) + d) % d) - d / 2;
    return 0.5 * (1 - Math.tanh((Math.abs(q) - w / 2) / this.smooth));
  }
  g1Weight(u) {
    let num = 0, den = 0;
    for (let i = 0; i < this.N; i++) { const g = Math.exp(-(((this.x[i] - u) / this.src_sigma) ** 2) / 2), t = Math.abs(this.x[i]) < this.d / 2 ? this.T1[i] : 0; num += g * t * t; den += g; }
    return num / den;
  }
  g1Pass(u) { return interp(u, this.uTab, this.g1Tab); }
  /** Molecule entering G1 slit n at x = n·d + u: Gaussian packet (rms σ₀) × G1, normalised; returns {re, im, w}. */
  packet(n, u) {
    const c = n * this.d + u, re = new Float64Array(this.N), im = new Float64Array(this.N);
    let s2 = 0;
    for (let i = 0; i < this.N; i++) {
      const v = Math.abs(this.x[i] - n * this.d) < this.d / 2 ? Math.exp(-(((this.x[i] - c) / this.src_sigma) ** 2) / 4) * this.T1[i] : 0;
      re[i] = v; s2 += v * v;
    }
    const w = s2 * this.dx / (Math.sqrt(2 * Math.PI) * this.src_sigma), norm = Math.sqrt(s2 * this.dx);
    for (let i = 0; i < this.N; i++) re[i] /= norm;
    return { re, im, w };
  }
  visWindow() { return Math.floor(this.screen / this.d) * this.d / 2; }
}
