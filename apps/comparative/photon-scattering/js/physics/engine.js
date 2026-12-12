// Photon scattering in an atom interferometer: physics engine. No DOM; runs under node.
//
// Sources: Chapman et al., Phys. Rev. Lett. 75, 3783 (1995); Kokorowski et al., Phys. Rev. Lett. 86, 2191 (2001).
// Model: paraxial three-grating Mach-Zehnder for one coherent cell of the sodium beam. Transverse coordinate x,
// time t = z / v. Units: micrometre and millisecond. The wave is a sum of two Gaussian packets, each written as
// exp(-a x^2 + b x + c) with complex a, b, c, which free evolution and momentum kicks keep in closed form.
// Assumptions that are not in the papers are listed in NOTES.md.

export const HBAR = 1.054571817e-34;          // J s
export const AMU = 1.66053906660e-27;         // kg
export const M_NA = 22.98976928 * AMU;        // 23Na
const TAU = 2 * Math.PI;

export const DEFAULTS = Object.freeze({
  v: 1400,          // beam speed, m/s (value used for the 1995 experiment by Davidovic et al., arXiv:1006.0450)
  dg: 0.2,          // grating period, um (200 nm)
  L: 0.65,          // grating spacing, m
  lam: 0.589,       // photon wavelength, um (Na D2)
  sigma0: 2.4,      // rms width of one coherent cell at G1, um (assumption)
});

export function derive(p = {}) {
  const q = { ...DEFAULTS, ...p };
  q.kappa = HBAR / (2 * M_NA) * 1e9;            // hbar/2m in um^2/ms
  q.lamDB = TAU * HBAR / (M_NA * q.v) * 1e6;    // um
  q.kg = TAU / q.dg;                            // 1/um
  q.k0 = TAU / q.lam;                           // 1/um
  q.T = q.L / q.v * 1e3;                        // ms between gratings
  q.vg = 2 * q.kappa * q.kg;                    // transverse speed of the first order, um/ms
  q.sep = q.vg * q.T;                           // path separation at G2, um
  q.zMaxOverLam = q.sep / q.lam;                // largest d / lambda (laser at G2)
  return Object.freeze(q);
}
// path separation d (um) at laser position zL (m), and back
export const separationAt = (q, zL) => q.vg * (zL / q.v * 1e3);
export const laserPosition = (q, dOverLam) => dOverLam * q.lam / q.vg * q.v * 1e-3;

// ---------- recoil distribution and decoherence function
// u = x-component of the emitted photon direction; the laser runs along +x with circular polarisation,
// so the dipole pattern about x gives P(u) = (3/8)(1 + u^2). Momentum transfer dk = k0 (1 - u), in [0, 2 k0].
export const recoilPdf = (u) => 0.375 * (1 + u * u);
export function sampleU(r) {                    // inverse of F(u) = 1/2 + (3u + u^3)/8, r uniform in (0,1)
  const q = 4 * r - 2, s = Math.sqrt(q * q + 1);
  return Math.cbrt(q + s) - Math.cbrt(s - q);
}
// beta(d) = <exp(-i dk d)> for one photon. Returns [re, im].
export function beta(dOverLam) {
  const a = TAU * dOverLam;
  let g;
  if (Math.abs(a) < 1e-3) g = 1 - a * a / 5 + 3 * a ** 4 / 280;
  else g = 1.5 * (Math.sin(a) / a + Math.cos(a) / (a * a) - Math.sin(a) / (a * a * a));
  return [g * Math.cos(a), -g * Math.sin(a)];
}
// photon-number distributions: {kind:'fixed', n} | {kind:'poisson', nbar} | {kind:'gaussian', nbar, sigma}
export function photonNumberPmf(dist, nMax = 80) {
  const p = new Float64Array(nMax + 1);
  if (dist.kind === 'fixed') p[Math.round(dist.n)] = 1;
  else if (dist.kind === 'poisson') { let w = Math.exp(-dist.nbar); for (let n = 0; n <= nMax; n++) { p[n] = w; w *= dist.nbar / (n + 1); } }
  else if (dist.kind === 'gaussian') { for (let n = 0; n <= nMax; n++) p[n] = Math.exp(-0.5 * ((n - dist.nbar) / dist.sigma) ** 2); }
  else throw new Error('unknown photon-number distribution');
  let s = 0; for (const w of p) s += w;
  for (let n = 0; n <= nMax; n++) p[n] /= s;
  return p;
}
// beta_total(d) = sum_n P(n) beta(d)^n  (Kokorowski Eq. 6). Returns [re, im].
export function betaTotal(dOverLam, dist) {
  const [br, bi] = beta(dOverLam), pmf = photonNumberPmf(dist);
  let re = 0, im = 0, pr = 1, pi = 0;
  for (let n = 0; n < pmf.length; n++) {
    re += pmf[n] * pr; im += pmf[n] * pi;
    [pr, pi] = [pr * br - pi * bi, pr * bi + pi * br];
  }
  return [re, im];
}
export const visibility = (dOverLam, dist) => Math.hypot(...betaTotal(dOverLam, dist));
// which-path distinguishability carried by the photons, D = sqrt(1 - V^2) for a pure atom-photon state
export const distinguishability = (dOverLam, dist) => Math.sqrt(Math.max(0, 1 - visibility(dOverLam, dist) ** 2));
// many-photon width (Kokorowski Eqs. 8-10): |beta_total| -> exp(-kappa^2 d^2 / 2), kappa^2 = nbar sigma_k^2 + sigma_n^2 k0^2
export const SIGMA_K2 = 0.4;                    // <u^2> for P(u): sigma_k^2 = (2/5) k0^2
export const kappaOverK0 = (nbar, sigmaN, kd = Infinity) => Math.sqrt(1 / (1 / (nbar * SIGMA_K2 + sigmaN * sigmaN) + 1 / (kd * kd)));

// ---------- seeded random numbers
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gaussian = (r) => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r()); };
export function sampleN(dist, r) {
  if (dist.kind === 'fixed') return Math.round(dist.n);
  const pmf = photonNumberPmf(dist); let x = r(), n = 0;
  while (n < pmf.length - 1 && x >= pmf[n]) { x -= pmf[n]; n++; }
  return n;
}

// ---------- Gaussian packets exp(-a x^2 + b x + c); complex numbers as [re, im]
const cmul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const cdiv = (p, q) => { const d = q[0] * q[0] + q[1] * q[1]; return [(p[0] * q[0] + p[1] * q[1]) / d, (p[1] * q[0] - p[0] * q[1]) / d]; };
const clog = (p) => [0.5 * Math.log(p[0] * p[0] + p[1] * p[1]), Math.atan2(p[1], p[0])];
// free evolution i dpsi/dt = -kappa psi'':  1/a(t) = 1/a + 4 i kappa t, b ~ a, c from direct integration
function freeStep(g, kappa, t) {
  const den = [1 - 4 * kappa * t * g.a[1], 4 * kappa * t * g.a[0]];        // 1 + 4 i kappa a t
  const a = cdiv(g.a, den), b = cdiv(g.b, den), lg = clog(den), b2 = cdiv(cmul(g.b, g.b), den);
  return { a, b, c: [g.c[0] - 0.5 * lg[0] - kappa * t * b2[1], g.c[1] - 0.5 * lg[1] + kappa * t * b2[0]] };
}
const kick = (g, q) => ({ a: g.a, b: [g.b[0], g.b[1] + q], c: g.c });        // multiply by exp(i q x)

// Wave of one atom. X0: centre of its coherent cell at G1 (um). zL: laser position (m). dK: total momentum
// transfer from the scattered photons (1/um). Segments: G1..laser, laser..G2, G2..G3.
export function makeWave(q, { X0 = 0, zL, dK = 0 }) {
  const s = q.sigma0, tL = zL / q.v * 1e3;
  if (!(tL > 0 && tL < q.T)) throw new Error('the laser must sit between G1 and G2');
  const c0 = -X0 * X0 / (4 * s * s) - 0.25 * Math.log(TAU * s * s) - 0.5 * Math.log(2);
  const A0 = { a: [1 / (4 * s * s), 0], b: [X0 / (2 * s * s), 0], c: [c0, 0] };      // order 0 of G1
  const B0 = kick(A0, q.kg);                                                       // order +1 of G1
  const A1 = kick(freeStep(A0, q.kappa, tL), dK), B1 = kick(freeStep(B0, q.kappa, tL), dK);
  // G2: the two packets are separated (sep >> sigma0); A takes order +1, B takes order -1
  const A2 = kick(freeStep(A1, q.kappa, q.T - tL), q.kg), B2 = kick(freeStep(B1, q.kappa, q.T - tL), -q.kg);
  return { q, X0, zL, dK, tL, segs: [{ t0: 0, g: [A0, B0] }, { t0: tL, g: [A1, B1] }, { t0: q.T, g: [A2, B2] }] };
}
function packetsAt(w, t) {
  const seg = t < w.tL ? w.segs[0] : t < w.q.T ? w.segs[1] : w.segs[2];
  return seg.g.map((g) => freeStep(g, w.q.kappa, t - seg.t0));
}
// exponents E_j = -a x^2 + b x + c at x
const expo = (g, x) => [-g.a[0] * x * x + g.b[0] * x + g.c[0], -g.a[1] * x * x + g.b[1] * x + g.c[1]];
// psi(x, t) as [re, im]
export function psi(w, x, t) {
  let re = 0, im = 0;
  for (const g of packetsAt(w, t)) { const e = expo(g, x), m = Math.exp(e[0]); re += m * Math.cos(e[1]); im += m * Math.sin(e[1]); }
  return [re, im];
}
export const density = (w, x, t) => { const z = psi(w, x, t); return z[0] * z[0] + z[1] * z[1]; };
// densities of the two packets separately (path A, path B), for display and for the path label
export function pathDensities(w, x, t) {
  return packetsAt(w, t).map((g) => Math.exp(2 * expo(g, x)[0]));
}
// guidance velocity v = (hbar/m) Im(psi'/psi) = 2 kappa Im(psi'/psi), um/ms
function velocityFrom(pk, kappa, x) {
  const e = pk.map((g) => expo(g, x)), emax = Math.max(e[0][0], e[1][0]);
  let nr = 0, ni = 0, dr = 0, di = 0;
  for (let j = 0; j < 2; j++) {
    const m = Math.exp(e[j][0] - emax), wr = m * Math.cos(e[j][1]), wi = m * Math.sin(e[j][1]);
    const lr = -2 * pk[j].a[0] * x + pk[j].b[0], li = -2 * pk[j].a[1] * x + pk[j].b[1];   // d/dx of the exponent
    nr += wr * lr - wi * li; ni += wr * li + wi * lr; dr += wr; di += wi;
  }
  return 2 * kappa * (ni * dr - nr * di) / (dr * dr + di * di);
}
export const velocity = (w, x, t) => velocityFrom(packetsAt(w, t), w.q.kappa, x);

// Pilot Wave trajectory: dx/dt = velocity(x, t), adaptive Dormand-Prince 5(4). Returns x at each requested time.
// Position is continuous across the kicks at tL and T; the integrator never steps across them.
const DP = { c: [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1],
  a: [[], [1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]],
  e: [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40] };
export function trajectory(w, x0, times, { tol = 1e-9, t0 = 0 } = {}) {
  const out = []; let x = x0, t = t0, h = 1e-4;
  const stops = [w.tL, w.q.T];
  const k = new Float64Array(7);
  for (const tEnd of times) {
    while (t < tEnd - 1e-15) {
      let lim = tEnd; for (const s of stops) if (s > t + 1e-15 && s < lim) lim = s;
      if (t + h > lim) h = lim - t;
      // evaluate strictly inside the segment: the midpoint decides which packets apply
      const pkT = (tt) => packetsAt(w, Math.min(tt, lim - 1e-13 * Math.max(1, lim)));
      for (let i = 0; i < 7; i++) {
        let xi = x; for (let j = 0; j < i; j++) xi += h * DP.a[i][j] * k[j];
        k[i] = velocityFrom(pkT(t + DP.c[i] * h), w.q.kappa, xi);
      }
      let xn = x, err = 0;
      for (let j = 0; j < 6; j++) xn += h * DP.a[6][j] * k[j];
      for (let j = 0; j < 7; j++) err += h * DP.e[j] * k[j];
      err = Math.abs(err);
      if (err <= tol || h < 1e-12) { x = xn; t = (t + h >= lim - 1e-15) ? lim : t + h; }
      h = Math.max(1e-12, h * Math.min(4, Math.max(0.2, 0.9 * Math.pow(tol / (err + 1e-300), 0.2))));
    }
    out.push(x);
  }
  return out;
}

// ---------- one atom = one record, shared by every view
// settings: { dOverLam, dist, beamWidth (um, full width of the incoherent beam at G1), collimator: [a, b] (um, optional: the beam is box a * box b) }
export function sampleStart(q, X0, r) {           // Born sample of |psi(x, 0)|^2 = env (1 + cos kg x)
  for (;;) { const x = X0 + q.sigma0 * gaussian(r); if (2 * r() < 1 + Math.cos(q.kg * x)) return x; }
}
export function makeRecord(q, settings, r, index = 0) {
  const zL = laserPosition(q, settings.dOverLam);
  let X0 = ((settings.beamWidth || 0) * (r() - 0.5));
  if (settings.collimator) X0 = settings.collimator[0] * (r() - 0.5) + settings.collimator[1] * (r() - 0.5);      // a beam behind two slits: trapezoid
  const n = sampleN(settings.dist, r), us = [];
  let dK = 0; for (let i = 0; i < n; i++) { const u = sampleU(r()); us.push(u); dK += q.k0 * (1 - u); }
  const x0 = sampleStart(q, X0, r);
  return { index, X0, zL, n, us, dK, x0, phase: -dK * settings.dOverLam * q.lam };   // phase: fringe shift, rad
}
export const waveOf = (q, rec) => makeWave(q, { X0: rec.X0, zL: rec.zL, dK: rec.dK });
// landing point at G3 from the guidance equation
export function land(q, rec) { return trajectory(waveOf(q, rec), rec.x0, [2 * q.T])[0]; }
// centre of the recombined packets at G3 for this record
export const centreAtG3 = (q, rec) => rec.X0 + q.sep + 2 * q.kappa * rec.dK * (2 * q.T - rec.zL / q.v * 1e3);
// fringe estimate from landing points: counts ~ 1 + V cos(kg x + phi)
export function fringeOf(q, xs) {
  let re = 0, im = 0; for (const x of xs) { re += Math.cos(q.kg * x); im -= Math.sin(q.kg * x); }
  const N = xs.length || 1; return { V: 2 * Math.hypot(re, im) / N, phi: Math.atan2(im, re), N: xs.length, sigmaV: Math.sqrt(2 / N) };
}

// ---------- additions for the interface stage (8 Dec 2026). Nothing above this line was changed.
// cumulative distribution of u for P(u) = (3/8)(1 + u^2) on [-1, 1]
export const recoilCdf = (u) => 0.5 + (3 * u + u * u * u) / 8;
// psi on a column of points at one time; the packets are propagated once for the whole column.
// which: -1 both packets (the wave), 0 or 1 one packet alone. Fills re and im (any typed arrays).
export function fieldColumn(w, t, xs, re, im, which = -1) {
  const pk = packetsAt(w, t);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]; let r = 0, m = 0;
    for (let j = 0; j < 2; j++) {
      if (which >= 0 && which !== j) continue;
      const g = pk[j], a = Math.exp(-g.a[0] * x * x + g.b[0] * x + g.c[0]), ph = -g.a[1] * x * x + g.b[1] * x + g.c[1];
      r += a * Math.cos(ph); m += a * Math.sin(ph);
    }
    re[i] = r; im[i] = m;
  }
}

// ---------- additions for the two-slit stage (8 Dec 2026). Nothing above this line was changed.
// A two-slit version of the same experiment: two Gaussian slits a distance q.slit apart (rms width q.sigma0 each), free
// flight to a screen at time 2T, and the laser crossing the beam at time tL in between. The photon kick exp(i dK x) moves
// the whole pattern on the screen by 2 kappa dK (2T - tL), that is by the phase dK d with
//   d = kg * 2 kappa (2T - tL),   kg = (slit / 2 s^2) theta / (1 + theta^2),   theta = kappa 2T / s^2,
// kg the exact fringe wave number on the screen. For theta >> 1, d = slit (1 - tL / 2T): the distance between the two
// straight lines from the slits to one point of the screen, taken at the laser. Same beta(d) as with the gratings.
// The wave object has the layout of makeWave, so psi, velocity, trajectory and fieldColumn apply unchanged.
export function deriveSlits(p = {}) {
  const q = { v: DEFAULTS.v, lam: DEFAULTS.lam, L: 0.01, slit: 1.3, sigma0: 0.065, ...p };       // L: half the distance from the slits to the screen, m
  q.kappa = HBAR / (2 * M_NA) * 1e9; q.lamDB = TAU * HBAR / (M_NA * q.v) * 1e6; q.k0 = TAU / q.lam;
  q.T = q.L / q.v * 1e3;
  const s2 = q.sigma0 * q.sigma0, th = q.kappa * 2 * q.T / s2;
  q.kg = q.slit / (2 * s2) * th / (1 + th * th); q.dg = TAU / q.kg;      // fringe wave number and period on the screen
  q.vg = 0; q.sep = 0; q.geom = 'slits';
  q.zMaxOverLam = q.kg * 2 * q.kappa * 2 * q.T / q.lam;                  // d / lambda with the laser at the slits
  return Object.freeze(q);
}
export const slitLaserPosition = (q, dOverLam) => (2 * q.T - dOverLam * q.lam / (2 * q.kappa * q.kg)) * q.v * 1e-3;      // m behind the slits
export const slitSeparationAt = (q, zL) => q.kg * 2 * q.kappa * (2 * q.T - zL / q.v * 1e3);                              // d in um
export function makeSlitWave(q, { X0 = 0, zL, dK = 0 }) {
  const s = q.sigma0, tL = zL / q.v * 1e3;
  if (!(tL > 0 && tL < 2 * q.T)) throw new Error('the laser must sit between the slits and the screen');
  const slitAt = (c) => ({ a: [1 / (4 * s * s), 0], b: [c / (2 * s * s), 0], c: [-c * c / (4 * s * s) - 0.25 * Math.log(TAU * s * s) - 0.5 * Math.log(2), 0] });
  const A0 = slitAt(X0 + q.slit / 2), B0 = slitAt(X0 - q.slit / 2);
  const A1 = kick(freeStep(A0, q.kappa, tL), dK), B1 = kick(freeStep(B0, q.kappa, tL), dK);
  // packetsAt reads segs[0] before tL and segs[2] from w.q.T on; here the only change of the wave is the kick at tL, so the
  // wave carries a copy of q with T = tL (the screen stays at 2 q.T of the caller's q)
  return { q: Object.freeze({ ...q, T: tL }), X0, zL, dK, tL, segs: [{ t0: 0, g: [A0, B0] }, { t0: 0, g: [A0, B0] }, { t0: tL, g: [A1, B1] }] };
}
export function sampleSlitStart(q, X0, r) { const up = r() < 0.5 ? 1 : -1; return X0 + up * q.slit / 2 + q.sigma0 * gaussian(r); }      // the two slit packets do not overlap (slit >> s)
export function makeSlitRecord(q, settings, r, index = 0) {
  const zL = slitLaserPosition(q, settings.dOverLam), X0 = 0;
  const n = sampleN(settings.dist, r), us = [];
  let dK = 0; for (let i = 0; i < n; i++) { const u = sampleU(r()); us.push(u); dK += q.k0 * (1 - u); }
  const x0 = sampleSlitStart(q, X0, r);
  return { index, X0, zL, n, us, dK, x0, phase: -dK * settings.dOverLam * q.lam };
}

// ---------- detectors that see only part of the recoil (added in 0.9.0; nothing above uses them)
// The coherence of the atoms that a detector counts is the sum over momentum transfers K = dk / k0 weighted by its acceptance A:
//   beta_A(d) = int P(K) A(K) exp(-i K k0 d) dK / int P(K) A(K) dK,   P(K) = sum_n P(n) P_1 * ... * P_1 (n times).
// Gaussian acceptance of width kd k0 about the mean push (Kokorowski et al. 2001, kappa_d = 3.3(1) k0). The product with A is a
// convolution in d:  int P A exp(-i K s) dK ~ int dt exp(-kd^2 t^2 / 2) exp(i Kc t) beta_total(s + t),  s = k0 d.
// For a Gaussian P(K) this is their 1/kappa'^2 = 1/kappa^2 + 1/kappa_d^2 (kappaOverK0). kd = Infinity: every atom is counted.
export function visibilityAccepted(dOverLam, dist, kd = Infinity) {
  if (!(kd < Infinity)) return visibility(dOverLam, dist);
  const pmf = photonNumberPmf(dist); let Kc = 0; pmf.forEach((p, n) => { Kc += n * p; });
  const N = 60, h = 6 / kd / N;
  const sum = (s) => { let re = 0, im = 0; for (let i = -N; i <= N; i++) { const t = i * h, g = Math.exp(-0.5 * (kd * t) ** 2), [b, c] = betaTotal((s + t) / TAU, dist), co = Math.cos(Kc * t), si = Math.sin(Kc * t); re += g * (b * co - c * si); im += g * (b * si + c * co); } return Math.hypot(re, im); };
  return sum(TAU * dOverLam) / sum(0);
}
// Any acceptance, by a sum over the momentum transfer. Returns { V, re, im, share, meanK }: share of the atoms counted and their mean push / k0.
export function betaThrough(dOverLam, dist, accept, h = 0.01) {
  const pmf = photonNumberPmf(dist), m = Math.round(2 / h), one = new Float64Array(m); let t = 0;
  for (let i = 0; i < m; i++) { one[i] = recoilPdf(1 - (i + 0.5) * h); t += one[i]; } for (let i = 0; i < m; i++) one[i] /= t;
  let re = 0, im = 0, w = 0, k = 0, all = 0, f = null;
  const add = (p, K) => { const a = p * accept(K), ph = TAU * dOverLam * K; re += a * Math.cos(ph); im -= a * Math.sin(ph); w += a; k += a * K; all += p; };
  for (let n = 0; n < pmf.length; n++) {
    if (n > 0) { if (!f) f = one; else { const g = new Float64Array(f.length + m - 1); for (let i = 0; i < f.length; i++) for (let j = 0; j < m; j++) g[i + j] += f[i] * one[j]; f = g; } }
    if (pmf[n] > 1e-5) { if (n === 0) add(pmf[0], 0); else for (let i = 0; i < f.length; i++) add(pmf[n] * f[i], (i + n / 2) * h); }
    let rest = 0; for (let j = n + 1; j < pmf.length; j++) rest += pmf[j]; if (rest < 1e-5) break;
  }
  return { V: w > 0 ? Math.hypot(re, im) / w : 0, re: re / w, im: im / w, share: w / all, meanK: k / w };
}
