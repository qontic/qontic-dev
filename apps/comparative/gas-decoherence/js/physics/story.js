// One molecule as the stage draws it (pure; no DOM). Everything here comes from the engine's own rules (simulate.js):
//   the complex wave ψ(x, s) at NS + 1 planes, with its kicks and the G2 mask at their places (FFT free flight);
//   its collisions, each with the record it leaves: path separation ξ g(s), overlap η = exp(−(ξg)²/8ℓ²), the fringe shift
//   Δx = (q/k) L g(s), and the kick bin (five equal-probability bins of the Gaussian kick);
//   its Pilot Wave track (equal-quantile rule with the band-limited density, as Flight), a cloud of possible positions
//   (the same rule for other quantiles, each with its own place inside the packet), and its vacuum twin (the same quantile and
//   the same G2 draw, no kicks);
//   Many Worlds: at each collision, the sibling branches with the other kick bins (bin means), evolved to the screen.
import { propagate } from './predict.js?v=2.12.0';
import { quantileAt, cdfAt, gridLinear } from './quantile.js?v=2.12.0';
import { pathSeparation, gPath, etaGauss } from './scattering.js?v=2.12.0';
import { uniform, erf } from './numerics.js?v=2.12.0';

export const NS = 160;              // planes s = f/NS
export const KICK_BINS = 5;         // equal-probability bins of the kick (Many Worlds records)
export const CLOUD = 120;           // possible positions drawn inside the packet (Pilot Wave)

const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2)), phi = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
function probit(p) { let lo = -9, hi = 9; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
/** The kick bins of q ~ N(0, σq²), σq = 1/(2ℓ): B bins of probability 1/B each; edges (in units of σq), mean kick of each bin. */
export function kickBins(ell, B = KICK_BINS) {
  const sq = 1 / (2 * ell), edges = [-Infinity, ...Array.from({ length: B - 1 }, (_, i) => probit((i + 1) / B)), Infinity];
  const mean = Array.from({ length: B }, (_, b) => sq * (phi(edges[b]) - phi(edges[b + 1])) * B);   // E[z | bin] = (φ(a) − φ(b))/(Φ(b) − Φ(a))
  return { B, sq, edges, mean, weight: Array(B).fill(1 / B), binOf: q => Math.min(B - 1, Math.floor(Phi(q / sq) * B)) };
}

function kick(S, re, im, q) {
  for (let i = 0; i < S.N; i++) { const c = Math.cos(q * S.x[i]), s = Math.sin(q * S.x[i]), r = re[i]; re[i] = r * c - im[i] * s; im[i] = r * s + im[i] * c; }
}
/** Evolve a copy of (re, im) from s0 to 1 with kicks [[s, q], …] (only those ≥ s0) and the G2 mask at ½ (if s0 < ½), storing planes
 *  f ≥ ceil(s0 NS) and the plane just before G2. Returns { re: [Float32Array], im: [...], pre: {re, im}, norm2 } */
export function wavePlanes(S, re0, im0, D, s0, kicks, f0 = Math.ceil(s0 * NS - 1e-9)) {
  const re = Float64Array.from(re0), im = Float64Array.from(im0), out = { re: [], im: [], pre: null, peak: new Float32Array(NS + 1), norm: new Float32Array(NS + 1), g2pass: null };
  const store = f => { const r = new Float32Array(S.N), m = new Float32Array(S.N); let pk = 0, nn = 0; for (let i = 0; i < S.N; i++) { r[i] = re[i]; m[i] = im[i]; const q = re[i] * re[i] + im[i] * im[i]; pk = Math.max(pk, q); nn += q; } out.re[f] = r; out.im[f] = m; out.peak[f] = pk; out.norm[f] = nn * S.dx; };
  const ev = kicks.filter(([s]) => s >= s0).map(([s, q]) => [s, 0, q]);
  if (s0 < 0.5) ev.push([0.5, 1, null]);
  for (let f = f0; f <= NS; f++) if (f / NS >= s0 - 1e-12) ev.push([f / NS, 2, f]);
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);   // at one s: the kick, then G2, then the stored plane (a plane at ½ is after G2)
  let t = s0;
  for (const [s, kind, arg] of ev) {
    if (s > t) { propagate(S, re, im, D, s - t); t = s; }
    if (kind === 0) kick(S, re, im, arg);
    else if (kind === 1) {
      let b = 0, a = 0; for (let i = 0; i < S.N; i++) b += re[i] * re[i] + im[i] * im[i];
      out.pre = { re: Float32Array.from(re), im: Float32Array.from(im) };
      for (let i = 0; i < S.N; i++) { re[i] *= S.T2[i]; im[i] *= S.T2[i]; a += re[i] * re[i] + im[i] * im[i]; }
      out.g2pass = a / b;
    } else store(arg);
  }
  return out;
}

/** Quantile tables of a list of planes: X(u) for each plane f, grid-linear density (drawn frames; the exact rule is kept for the particle). */
function cdfs(S, W) { return W.re.map((r, f) => (r ? gridLinear(S, r, W.im[f]) : null)); }

/**
 * The molecule `dr` (draws()) of setup S. Returns everything the stage draws for it.
 * opts: { seed, cloud = CLOUD, siblings = true }
 */
export function storyMolecule(S, dr, { seed = 1, cloud = CLOUD, siblings = true, ell = S.ell } = {}) {
  const { re, im } = S.packet(0, dr.u), D = S.D * S.v / dr.v, kicks = dr.times.map((s, j) => [s, dr.q[j]]);
  const wave = wavePlanes(S, re, im, D, 0, kicks);
  const twinW = wavePlanes(S, re, im, D, 0, []);
  const xi = pathSeparation(S.d, dr.v, S.L, S.mass), Lum = S.L * 1e6, k = 2 * Math.PI * dr.v / (S.v * S.lam) * 1;   // k at this speed (1/µm)
  const KB = kickBins(ell);
  let gamma = 1;
  const collisions = dr.times.map((s, j) => {
    const sep = xi * gPath(s), eta = etaGauss(sep, ell); gamma *= eta;
    return { s, q: dr.q[j], bin: KB.binOf(dr.q[j]), sep, eta, gamma, shift: dr.q[j] / k * Lum * gPath(s), angle: dr.q[j] / k };
  });
  // the particle: the exact rule (band-limited quantile, recomputed at G2), as Flight and history()
  const track = particleTrack(S, wave, dr.uq, dr.ug2, true);
  const twin = particleTrack(S, twinW, dr.uq, dr.ug2, true);
  // possible positions: stratified quantiles with a jitter, each with its own G2 draw and its own place inside the packet
  const M = cloud, cl = { n: M, u: new Float64Array(M), dz: new Float64Array(M), X: [], alive: new Uint8Array(M), stopF: new Int16Array(M) };
  const cw = cdfs(S, wave), pre = gridLinear(S, wave.pre.re, wave.pre.im);
  for (let j = 0; j < M; j++) {
    cl.u[j] = (j + uniform(seed, dr.index, 5000 + j)) / M;
    cl.dz[j] = Math.max(-2.2, Math.min(2.2, normalFromU(uniform(seed, dr.index, 6000 + j), uniform(seed, dr.index, 6500 + j))));   // in packet widths
    const X = new Float32Array(NS + 1), half = NS / 2;
    for (let f = 0; f < half; f++) X[f] = cw[f].quantile(cl.u[j]);
    const Xg = pre.quantile(cl.u[j]), pass = uniform(seed, dr.index, 5500 + j) < S.grating(Xg, 0, S.g2) ** 2;
    cl.alive[j] = pass ? 1 : 0; cl.stopF[j] = pass ? NS + 1 : half;
    if (pass) { const u2 = cw[half].cdf(Xg); for (let f = half; f <= NS; f++) X[f] = cw[f].quantile(u2); }
    else for (let f = half; f <= NS; f++) X[f] = Xg;
    cl.X.push(X);
  }
  // Many Worlds siblings: at collision j, the other kick bins (bin means), no later kicks
  const sib = [];
  if (siblings) collisions.forEach((c, j) => {
    const before = kicks.slice(0, j);
    for (let b = 0; b < KB.B; b++) {
      if (b === c.bin) continue;
      const W = wavePlanes(S, re, im, D, 0, [...before, [c.s, KB.mean[b]]], Math.ceil(c.s * NS - 1e-9));
      sib.push({ at: j, s: c.s, bin: b, q: KB.mean[b], weight: KB.weight[b], shift: KB.mean[b] / k * Lum * gPath(c.s), wave: W });
    }
  });
  return { dr, wave, twinW, track, twin, cloud: cl, collisions, gamma, xi, k, kickBins: KB, siblings: sib, g2pass: wave.g2pass };
}
function normalFromU(u1, u2) { return Math.sqrt(-2 * Math.log(Math.max(1e-12, u1))) * Math.cos(2 * Math.PI * u2); }

/** Pilot Wave track of quantile u through the planes of W (exact rule: band-limited quantiles, the CDF recomputed after G2). */
export function particleTrack(S, W, u, ug2, exact = true) {
  const up = exact ? 2 : 1, X = new Float64Array(NS + 1), half = NS / 2;
  const q = (r, m, uu) => quantileAt(S, Float64Array.from(r), Float64Array.from(m), uu, up);
  for (let f = 0; f < half; f++) X[f] = q(W.re[f], W.im[f], u);
  const Xg = q(W.pre.re, W.pre.im, u), alive = ug2 < S.grating(Xg, 0, S.g2) ** 2;
  if (alive) { const u2 = cdfAt(S, Float64Array.from(W.re[half]), Float64Array.from(W.im[half]), Xg, up); for (let f = half; f <= NS; f++) X[f] = q(W.re[f], W.im[f], u2); }
  else for (let f = half; f <= NS; f++) X[f] = Xg;
  return { X, alive, Xg };
}

/** ψ at (x, s) by linear interpolation between planes (and the pre-G2 plane for s < ½); returns [re, im]. x in µm (engine frame). */
export function psiAt(S, W, x, s, out = [0, 0]) {
  const t = (x - S.x[0]) / S.dx, i = Math.floor(t), a = t - i;
  if (i < 0 || i >= S.N - 1) { out[0] = out[1] = 0; return out; }
  const u = Math.max(0, Math.min(NS, s * NS)); let f = Math.min(NS - 1, Math.floor(u)), b = u - f;
  let r0 = W.re[f], m0 = W.im[f], r1 = W.re[f + 1], m1 = W.im[f + 1];
  if (f + 1 === NS / 2 && s < 0.5) { r1 = W.pre.re; m1 = W.pre.im; }
  if (!r0 || !r1) { out[0] = out[1] = 0; return out; }
  out[0] = (1 - b) * ((1 - a) * r0[i] + a * r0[i + 1]) + b * ((1 - a) * r1[i] + a * r1[i + 1]);
  out[1] = (1 - b) * ((1 - a) * m0[i] + a * m0[i + 1]) + b * ((1 - a) * m1[i] + a * m1[i + 1]);
  return out;
}
/** Linear interpolation of a per-plane table (Float array of NS + 1) at s. */
export function atS(T, s) { const u = Math.max(0, Math.min(NS, s * NS)), f = Math.min(NS - 1, Math.floor(u)), b = u - f; return (1 - b) * T[f] + b * T[f + 1]; }

/**
 * The teaching picture: the stage drawn as a small apparatus with the same Talbot ratio τ = λL/d² as the real one (period
 * dTeach = 300 nm), so ψ(x/d, s) is the same function and only the carrier wavelength is new. With x drawn at a px/µm and z at
 * b px/µm (c = a/b), the crests are λ_px = τ d_px² / (c² L_px) apart. c = 1 (to scale) unless that would put the crests closer
 * than `minPx`; then x is compressed by c and the stage says so.
 * Returns { tau, c, lamPx, kPx, dTeach, lamTeach (µm), LTeach (µm), zFactor (the lab picture's z compression) }.
 */
export function teachingScale(S, dPx, LPx, { dTeach = 0.3, minPx = 9 } = {}) {
  const tau = S.lam * S.L * 1e6 / (S.d * S.d), iso = tau * dPx * dPx / LPx, c = iso >= minPx ? 1 : Math.sqrt(iso / minPx), lamPx = iso / (c * c);
  const a = dPx / dTeach, b = a / c;
  return { tau, c, lamPx, kPx: 2 * Math.PI / lamPx, dTeach, lamTeach: lamPx / b, LTeach: LPx / b, zFactor: (2 * S.L * 1e6 / (2 * LPx)) / (S.d / dPx) };
}
