// Photon scattering: the app model. Everything the interface shows is computed here from js/physics/engine.js.
// No DOM; runs under node (tests/model.test.mjs).
//
// One atom = one record (engine.makeRecord): photon number, photon directions, start point, and the landing point
// from the guidance equation. The three views read the same records, so switching views changes no outcome.
import * as E from './physics/engine.js?v=0.14.1';

const TAU = 2 * Math.PI;

export const RAW_DEFAULTS = Object.freeze({
  geom: 'gratings',    // 'gratings': the three-grating interferometer of the 1995 experiment (default); 'slits': two slits and a screen, the simplified picture
  slit: 1.3,           // slit separation, um (two-slit stage; 2.2 photon wavelengths)
  slitWidth: 0.108,    // rms width of each slit, um
  slitTheta: 24,       // flight to the screen in units of the slit's spreading time, at the default speed (fixes the screen distance)
  scale: 'teaching',   // 'teaching': short interferometer, narrow coherent cell, fringes visible on the stage; 'lab': the 1995 geometry
  v: 1400,             // beam speed, m/s
  dg: 0.2,             // grating period, um
  lam: 0.589,          // photon wavelength, um
  L: 0.65,             // grating spacing at lab scale, m
  sigmaLab: 2.4,       // coherent cell at lab scale, um (NOTES.md, assumption 1)
  sigmaTeach: 0.4,     // coherent cell at teaching scale, um
  d: 0.5,              // path separation at the laser, in photon wavelengths
  laser: true,
  kind: 'fixed',       // photon number: 'fixed' | 'poisson' | 'gaussian' | 'chapman' (the 1995 fit)
  n: 1, nbar: 1, sigmaN: 0.5,
  beam: 1.2,           // full width of the incoherent beam at G1, um (assumed; each atom's coherent cell starts somewhere in it)
  dv: 2,               // rms spread of the beam speed, per cent of v (assumed; not taken from the papers)
  cas: 'none',         // detector of the 1995 experiment: 'none' | 'I' | 'II' | 'III' (CASES below; three gratings at lab scale)
  seed: 1,
  M: 9,                // photon-record bins (Many Worlds branches after the laser)
});
export const TEACH_SEP = 8;      // teaching scale: path separation at G2 = 8 sigma0 (the two packets just separate)
export const GROUPS = 6;         // fringe-shift groups used by "Sort by photon record"

// ---------- two slits. Same photon, same beta(d): d is the distance between the two straight lines from the slits to
// one point of the screen, taken where the laser crosses (engine.deriveSlits). The fringe period on the screen changes with
// the atom's speed, so with a speed spread the folded pattern also loses exp(-(kg' - kg)^2 sigma^2 / 2) per speed.
export const waveMake = (q, o) => q.geom === 'slits' ? E.makeSlitWave(q, o) : E.makeWave(q, o);
export const waveFor = (q, rec) => waveMake(q, rec);
function slitQ(raw, v) {
  const L = raw.slitTheta * raw.slitWidth * raw.slitWidth / (HB_KAPPA * 2) * RAW_DEFAULTS.v * 1e-3;       // half the slit-screen distance, m
  return E.deriveSlits({ v, lam: raw.lam, L, slit: raw.slit, sigma0: raw.slitWidth });
}
const HB_KAPPA = E.derive({}).kappa;
function setupSlits(raw) {
  const q = slitQ(raw, raw.v), s0 = q.sigma0;
  const dMax = Math.min(2, 0.97 * q.zMaxOverLam), d = Math.min(dMax, Math.max(0.02, raw.d));
  const dist = !raw.laser ? { kind: 'fixed', n: 0 }
    : raw.kind === 'poisson' ? { kind: 'poisson', nbar: Math.max(0, raw.nbar) }
    : raw.kind === 'gaussian' ? { kind: 'gaussian', nbar: raw.nbar, sigma: Math.max(0.05, raw.sigmaN) }
    : raw.kind === 'chapman' ? { ...CHAPMAN_FIT }
    : { kind: 'fixed', n: Math.round(raw.n) };
  const zL = E.slitLaserPosition(q, d), tL = zL / q.v * 1e3;
  const sigmaAt = (t) => Math.sqrt(s0 * s0 + (q.kappa * t / s0) ** 2), sigmaG3 = sigmaAt(2 * q.T);
  const overlap = Math.exp(-q.slit * q.slit / (8 * sigmaG3 * sigmaG3));        // the two slit beams do not overlap fully on the screen
  const dv = Math.max(0, Math.min(0.2, (raw.dv || 0) / 100)), nodes = speedNodes(dv);
  let br = 0, bi = 0, b0 = 0; const blurs = [];
  for (const { z, w } of nodes) {
    const f = 1 + dv * z, qa = f === 1 ? q : slitQ(raw, raw.v * f), dk = (qa.kg - q.kg) * sigmaAt(2 * qa.T) , blur = Math.exp(-dk * dk / 2);
    const [r, i] = E.betaTotal(d / f, dist); br += w * blur * r; bi += w * blur * i; b0 += w * blur; blurs.push({ f, wb: w * blur });
  }
  // V is the fringe visibility relative to the laser off; norm is the visibility with the laser off (slit beams not fully overlapping, speeds)
  const coh = Math.hypot(br, bi) / b0, norm = overlap * b0, V1 = Math.hypot(...E.betaTotal(d, dist));
  const pmf = E.photonNumberPmf(dist);
  let nMean = 0, n2 = 0; pmf.forEach((p, n) => { nMean += p * n; n2 += p * n * n; });
  const su = { raw, teaching: true, geom: 'slits', q, d, dMax, dist, zL, tL, dv, V1, V: coh, norm, overlap, D: Math.sqrt(Math.max(0, 1 - coh * coh)), betaArg: Math.atan2(bi, br),
    pmf, nMean, nVar: Math.max(0, n2 - nMean * nMean), sigmaAt, sigmaG3, shiftPerK: 2 * q.kappa * (2 * q.T - tL), shear: 0 };
  su.Bof = (dd) => { let r = 0, i = 0; for (const { f, wb } of blurs) { const [a, b] = E.betaTotal(dd / f, dist); r += wb * a; i += wb * b; } return [r / b0, i / b0]; };
  su.Vof = (dd) => Math.hypot(...su.Bof(dd));
  su.settings = { dOverLam: d, dist, beamWidth: 0 };
  su.phi0 = fringePhase(su, E.makeSlitWave(q, { X0: 0, zL, dK: 0 }));
  su.bins = recordBins(su, raw.M);
  // The stage follows the mean push of the photons (frame, below), so the window is symmetric about the oven.
  frame(su);
  const half = Math.max(3.4 * sigmaG3, 2.4 * sigmaG3 + su.shiftPerK * su.rKick);
  su.view = { x0: -half, x1: half };
  su.key = JSON.stringify(raw);
  return su;
}

// The second part of the 1995 experiment (Chapman et al., p. 3785 and Fig. 3): two 10 um collimating slits 85 cm apart and a 10 um slit
// at the third grating, moved to three places. The beam of two slits of width w, the second one at the first grating (assumed; the
// distance is not printed), is a trapezoid at the third grating: box w (1 + D / A) * box w D / A, 10 um wide at the top and 41 um at the
// foot (read from the inset of Fig. 3: 10 and 37). x: centre of the slit from the centre of the laser-off beam, um.
export const COLLIMATOR = Object.freeze({ slit: 10, apart: 0.85, toG3: 1.3 });
export const CASES = Object.freeze({
  I: { v: 1400, x: 7.7 },       // the arrow I of the inset (read from the figure, 1 um); V(d) is then computed, not fitted
  II: { v: 1400, x: 41 },       // set so that the mean accepted push is the 1.5 hbar k0 of the text; the arrow II reads 31 um
  III: { v: 3200, x: 28 },      // the place is not given: set so that V(lambda / 2) is that of the curve in Fig. 3 (0.44)
});
const beamBoxes = () => { const { slit, apart, toG3 } = COLLIMATOR; return [slit * (1 + toG3 / apart), slit * toG3 / apart]; };
// transmission of the slit of a case for an atom that took the push K k0: beam * slit * spread of one cell, as a function of K
export function caseAcceptance(su, d = su.d) {
  const q = su.q, c = CASES[su.cas], [a, b] = beamBoxes(), w = COLLIMATOR.slit, sg = su.sigmaG3, H = 0.25, n = Math.ceil((a + b + w) / 2 / H + 5 * sg / H), t = new Float64Array(2 * n + 1);
  // the box sums are done on the cumulative trapezoid, the cell's spread by a sum over its Gaussian
  const R = (u) => (u > 0 ? u : 0), F = (u) => (R(u + (a + b) / 2) - R(u + (a - b) / 2) - R(u - (a - b) / 2) + R(u - (a + b) / 2)) / (a * b), box = (u) => { let s = 0; for (let i = 0; i < 20; i++) s += F(u - w / 2 + w * (i + 0.5) / 20); return s * w / 20; };
  for (let i = -n; i <= n; i++) { let s = 0, g = 0; for (let j = -20; j <= 20; j++) { const z = j / 5, e = Math.exp(-z * z / 2); s += e * box(i * H - sg * z); g += e; } t[i + n] = s / g; }
  const perK = 2 * q.kappa * q.k0 * (2 * q.T - E.laserPosition(q, d) / q.v * 1e3);                  // um at the third grating per hbar k0
  return (K) => { const u = (c.x - perK * K) / H + n, i = Math.floor(u); return i < 0 || i >= 2 * n ? 0 : t[i] + (t[i + 1] - t[i]) * (u - i); };
}
// visibility behind the slit of a case at path separation d, over the speeds of the beam (the paper's Eq. 3 with P')
export function caseVof(su, d) {
  let re = 0, im = 0, w = 0; const acc = caseAcceptance(su, d); for (const { z, w: p } of speedNodes(su.dv, su.dv > 0 ? 9 : 1)) { const b = E.betaThrough(d / (1 + su.dv * z), su.dist, acc, 0.02); re += p * b.re; im += p * b.im; w += p; }
  return Math.hypot(re, im) / w;
}

export function setup(rawIn = {}) {
  const raw = { ...RAW_DEFAULTS, ...rawIn };
  if (raw.geom === 'slits') return setupSlits(raw);
  const teaching = raw.scale !== 'lab';
  const sigma0 = teaching ? raw.sigmaTeach : raw.sigmaLab;
  // Teaching scale: one fixed grating spacing, chosen so that at the default speed and grating period the paths are
  // TEACH_SEP cells apart at G2. A slower atom or a finer grating then gives a wider angle, as it should.
  const base = E.derive({ v: RAW_DEFAULTS.v, dg: RAW_DEFAULTS.dg, lam: raw.lam, sigma0 });
  const L = teaching ? TEACH_SEP * sigma0 / base.vg * RAW_DEFAULTS.v * 1e-3 : raw.L;
  const q = E.derive({ v: raw.v, dg: raw.dg, lam: raw.lam, sigma0, L });
  const dMax = Math.min(2, 0.9 * q.zMaxOverLam);
  const d = Math.min(dMax, Math.max(0.02, raw.d));
  const dist = !raw.laser ? { kind: 'fixed', n: 0 }
    : raw.kind === 'poisson' ? { kind: 'poisson', nbar: Math.max(0, raw.nbar) }
    : raw.kind === 'gaussian' ? { kind: 'gaussian', nbar: raw.nbar, sigma: Math.max(0.05, raw.sigmaN) }
    : raw.kind === 'chapman' ? { ...CHAPMAN_FIT }
    : { kind: 'fixed', n: Math.round(raw.n) };
  const zL = E.laserPosition(q, d), tL = zL / q.v * 1e3;
  // The laser stands at z_L. An atom of speed v' has paths d v / v' apart there, so the coherence is averaged over the speeds.
  const dv = Math.max(0, Math.min(0.2, (raw.dv || 0) / 100)), nodes = speedNodes(dv);
  let br = 0, bi = 0; for (const { z, w } of nodes) { const [r, i] = E.betaTotal(d / (1 + dv * z), dist); br += w * r; bi += w * i; }
  const V = Math.hypot(br, bi), V1 = Math.hypot(...E.betaTotal(d, dist));
  const pmf = E.photonNumberPmf(dist);
  let nMean = 0, n2 = 0; pmf.forEach((p, n) => { nMean += p * n; n2 += p * n * n; });
  const sigmaAt = (t) => Math.sqrt(sigma0 * sigma0 + (q.kappa * t / sigma0) ** 2);
  const su = { raw, teaching, geom: 'gratings', overlap: 1, norm: 1, q, d, dMax, dist, zL, tL, dv, V1, V, D: Math.sqrt(Math.max(0, 1 - V * V)), betaArg: Math.atan2(bi, br),
    pmf, nMean, nVar: Math.max(0, n2 - nMean * nMean), sigmaAt, sigmaG3: sigmaAt(2 * q.T),
    shiftPerK: 2 * q.kappa * (2 * q.T - tL) };       // um of deflection at G3 per unit of momentum transfer (1/um)
  su.Bof = (dd) => { let r = 0, i = 0; for (const { z, w } of nodes) { const [a, b] = E.betaTotal(dd / (1 + dv * z), dist); r += w * a; i += w * b; } return [r, i]; };
  su.Vof = (dd) => Math.hypot(...su.Bof(dd));
  su.cas = raw.cas !== 'none' && CASES[raw.cas] ? raw.cas : null; su.beamW = su.cas ? beamBoxes()[0] + beamBoxes()[1] : raw.beam;
  su.settings = { dOverLam: d, dist, beamWidth: raw.beam, collimator: su.cas ? beamBoxes() : undefined };
  su.phi0 = fringePhase(su, E.makeWave(q, { X0: 0, zL, dK: 0 }));
  su.bins = recordBins(su, raw.M);
  // The stage is drawn in the frame that follows the middle of the two paths behind G1 (in the laboratory one path goes
  // straight on and the other climbs to q.sep at G2): display x = x - shear * max(z, 0). Both paths shift alike, so every
  // distance across the beam is unchanged; the source sits on the axis and the paths meet on it at G3.
  su.shear = q.sep / (2 * q.L);
  // The photon kick is never negative (dK in [0, 2 n k0]): the atoms are pushed one way, by n-bar hbar k0 on average. The
  // frame also follows that mean push behind the laser (frame, below), so the mixture is centred on the oven's line and
  // the window is symmetric about it: its half height from the path arm at G2 and the beam at G3 with the largest
  // departure of the kick from its mean.
  frame(su);
  const arm = q.sep / 2 + 3.2 * su.sigmaAt(q.T);
  const half = Math.max(arm + 2 * q.kappa * su.rKick * Math.max(0, q.T - tL), 3.2 * su.sigmaG3 + su.shiftPerK * su.rKick) + su.beamW / 2;
  su.view = { x0: -half, x1: half };
  su.key = JSON.stringify(raw);
  return su;
}

// The drawing frame. Display x = laboratory x - off(z), with
//   off(z) = shear max(z, 0) + bend max(z - zL, 0) / v,   bend = 2 kappa nbar k0  (um per ms; zero with the laser off).
// The first term follows the middle of the two paths, the second the mean push of the absorbed photons: an atom that took
// the momentum dK is displaced by 2 kappa dK (t - tL) behind the laser, and the mean of dK over the photon directions is
// nbar k0 because P(u) is even in u. A change of the picture only: records, fringe phases and V are computed in the
// laboratory frame and do not depend on it. The laser-off axis is the line display x = -bend (t - tL).
function frame(su) {
  const q = su.q, v = q.v * 1e-3, live = su.bins.filter((b) => b.w > 1e-6);          // v: m per ms
  su.bend = 2 * q.kappa * su.nMean * q.k0;
  su.off = (z) => (z > 0 ? su.shear * z : 0) + (z > su.zL ? su.bend * (z - su.zL) / v : 0);
  su.offRate = (z, vAtom = v) => (z > 0 ? su.shear * vAtom : 0) + (z > su.zL ? su.bend * vAtom / v : 0);      // d off / dt for an atom of speed vAtom (m per ms), um per ms
  su.offEnd = su.off(2 * q.L);
  su.rKick = Math.max(...live.map((b) => Math.max(Math.abs(b.hi * q.k0 - su.nMean * q.k0), Math.abs(b.lo * q.k0 - su.nMean * q.k0))));
}

// Speeds: v' = v (1 + dv z), z a unit Gaussian cut at |z| = 2.5. Nodes and weights for averages over z.
export const Z_CUT = 2.5;
function speedNodes(dv, K = 41) {
  if (!(dv > 0)) return [{ z: 0, w: 1 }];
  const out = []; let tot = 0; for (let k = 0; k < K; k++) { const z = -Z_CUT + 2 * Z_CUT * (k + 0.5) / K, w = Math.exp(-z * z / 2); out.push({ z, w }); tot += w; }
  for (const o of out) o.w /= tot; return out;
}
// the interferometer as one atom of speed v' sees it: same gratings, same laser plane
export function atomSetup(su, vAtom) {
  if (vAtom === su.raw.v) return { q: su.q, settings: su.settings };
  if (su.geom === 'slits') { const q = slitQ(su.raw, vAtom); return { q, settings: { ...su.settings, dOverLam: E.slitSeparationAt(q, su.zL) / q.lam } }; }
  const q = E.derive({ v: vAtom, dg: su.q.dg, lam: su.q.lam, sigma0: su.q.sigma0, L: su.q.L });
  return { q, settings: { ...su.settings, dOverLam: su.d * su.raw.v / vAtom } };
}

// phase phi of the fringes of one wave at G3: density ~ envelope (1 + cos(kg x + phi))
export function fringePhase(su, w) {
  const q = su.q, c = w.X0 + q.sep + su.shiftPerK * w.dK, half = 5 * su.sigmaG3, n = Math.ceil(2 * half / (q.dg / 24));
  const xs = new Float64Array(n), re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) xs[i] = c - half + 2 * half * (i + 0.5) / n;
  E.fieldColumn(w, 2 * q.T, xs, re, im);
  let cr = 0, ci = 0;
  for (let i = 0; i < n; i++) { const rho = re[i] * re[i] + im[i] * im[i]; cr += rho * Math.cos(q.kg * xs[i]); ci -= rho * Math.sin(q.kg * xs[i]); }
  return Math.atan2(ci, cr);
}

// ---------- the photon record as seen by the atom: total momentum transfer s = dK / k0
// Distribution of s for n photons by convolution of the one-photon density f(s) = (3/8)(1 + (1 - s)^2) on [0, 2];
// mixed over the photon-number distribution. Returns M equal bins on (0, sHi] and, if P(n = 0) > 0, a bin for "no photon".
const H = 0.02, CELLS = 100;
function onePhoton() { const f = new Float64Array(CELLS); let s = 0; for (let i = 0; i < CELLS; i++) { const u = 1 - (i + 0.5) * H; f[i] = 0.375 * (1 + u * u) * H; s += f[i]; } for (let i = 0; i < CELLS; i++) f[i] /= s; return f; }
const F1 = onePhoton();
function convolve(a, b) { const out = new Float64Array(a.length + b.length - 1); for (let i = 0; i < a.length; i++) { const ai = a[i]; if (ai === 0) continue; for (let j = 0; j < b.length; j++) out[i + j] += ai * b[j]; } return out; }
export function recordBins(su, M = 9) {
  const pmf = su.pmf, parts = [];           // parts: { n, f } with f the density of s on cells (idx + n/2) H
  let fn = null, nTop = 0;
  for (let n = 1; n < pmf.length; n++) { if (pmf[n] > 1e-7) nTop = n; }
  for (let n = 1; n <= nTop; n++) { fn = fn ? convolve(fn, F1) : F1; if (pmf[n] > 1e-7) parts.push({ n, f: fn }); }
  const bins = [];
  if (pmf[0] > 1e-7) bins.push({ zero: true, lo: 0, hi: 0, s: 0, w: pmf[0] });
  if (!parts.length) return finish(su, bins);
  // upper end: 2 n for a fixed number, else the 0.999 quantile of the mixture
  let sHi = 2 * nTop;
  if (su.dist.kind !== 'fixed') {
    const fine = new Float64Array(Math.ceil(sHi / H) + 2); let tot = 0;
    for (const { n, f } of parts) for (let i = 0; i < f.length; i++) { fine[Math.floor(i + n / 2)] += pmf[n] * f[i]; tot += pmf[n] * f[i]; }
    let acc = 0, k = 0; while (k < fine.length && acc + fine[k] < 0.999 * tot) acc += fine[k++];
    sHi = Math.max(2, (k + 1) * H);
  }
  const w = new Float64Array(M), ws = new Float64Array(M);
  for (const { n, f } of parts) for (let i = 0; i < f.length; i++) {
    // the cell [s - H/2, s + H/2] is shared between the bins it overlaps
    const s = (i + n / 2) * H, p = pmf[n] * f[i], lo = (s - H / 2) / sHi * M, hi = (s + H / 2) / sHi * M;
    const b0 = Math.min(M - 1, Math.max(0, Math.floor(lo))), b1 = Math.min(M - 1, Math.max(0, Math.floor(hi)));
    if (b0 === b1) { w[b0] += p; ws[b0] += p * s; }
    else { const f1 = (hi - b1) / (hi - lo), s0 = (s - H / 2 + b1 * sHi / M) / 2, s1 = (b1 * sHi / M + s + H / 2) / 2; w[b0] += p * (1 - f1); ws[b0] += p * (1 - f1) * s0; w[b1] += p * f1; ws[b1] += p * f1 * s1; }
  }
  for (let b = 0; b < M; b++) bins.push({ zero: false, lo: b * sHi / M, hi: (b + 1) * sHi / M, s: w[b] > 0 ? ws[b] / w[b] : (b + 0.5) * sHi / M, w: w[b] });
  return finish(su, bins);
}
function finish(su, bins) {
  let tot = 0; for (const b of bins) tot += b.w;
  bins.forEach((b, i) => { b.w /= tot; b.dK = b.s * su.q.k0; b.index = i; b.phase = -b.dK * su.d * su.q.lam; });
  return bins;
}
export function binOf(su, rec, bins = su.bins) {
  if (rec.n === 0) return 0;
  const first = bins[0].zero ? 1 : 0, M = bins.length - first, sHi = bins[bins.length - 1].hi;
  return first + Math.min(M - 1, Math.max(0, Math.floor(rec.dK / su.q.k0 / sHi * M)));
}
// coherence left when the photon record is resolved only to these bins: sum_b w_b exp(i phase_b)
export function coherenceOfBins(bins) { let re = 0, im = 0; for (const b of bins) { re += b.w * Math.cos(b.phase); im += b.w * Math.sin(b.phase); } return [re, im]; }

// ---------- records
// seed for record i: a full avalanche (murmur3 finaliser) so that neighbouring indices give unrelated streams
function mix(seed, i, salt = 0) {
  let h = (Math.imul((seed | 0) + 1, 0x9E3779B1) + Math.imul(i + 1, 0x85EBCA6B) + Math.imul(salt + 1, 0xC2B2AE35)) | 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16;
  return h >>> 0;
}
const wrap = (a) => a - TAU * Math.floor(a / TAU);
export function recordAt(su, index) {
  let v = su.raw.v;
  if (su.dv > 0) { const r = E.rng(mix(su.raw.seed, index, 5)); let z; do { z = Math.sqrt(-2 * Math.log(r() + 1e-300)) * Math.cos(TAU * r()); } while (Math.abs(z) > Z_CUT); v *= 1 + su.dv * z; }
  const { q, settings } = atomSetup(su, v);
  const slits = su.geom === 'slits';
  const rec = (slits ? E.makeSlitRecord : E.makeRecord)(q, settings, E.rng(mix(su.raw.seed, index)), index);
  rec.q = q; rec.v = v;
  if (slits) { rec.zL = su.zL; rec.phase = -rec.dK * su.d * q.lam * su.raw.v / v; }      // phase of the fringe shift at the page's fringe period
  rec.tL = rec.zL / v * 1e3;
  rec.land = slits ? E.trajectory(E.makeSlitWave(q, rec), rec.x0, [2 * q.T], { tol: 1e-7 })[0] : E.land(q, rec);
  rec.bin = binOf(su, rec);
  rec.group = Math.round(wrap(rec.phase) / TAU * GROUPS) % GROUPS;
  rec.side = (mix(su.raw.seed, index, 7) & 1) ? 1 : -1;            // display only: which side of the laser axis the photon is drawn on
  rec.azimuth = mix(su.raw.seed, index, 11) / 4294967296 * TAU;    // display only (3D)
  return rec;
}
export const groupAngle = (g) => g * TAU / GROUPS;
// position after "line the groups up": every atom moved by its group's fringe shift
export const linedUp = (su, rec) => rec.land + groupAngle(rec.group) / su.q.kg;

// predicted pattern on the screen, folded: density ~ 1 + V cos(kg x + phi0 + arg beta_total)
export const patternPhase = (su) => su.phi0 + su.betaArg;
export function foldCounts(su, xs, { periods = 3, bins = 36 } = {}) {
  const P = periods * su.q.dg, h = new Float64Array(bins);
  for (const x of xs) h[Math.min(bins - 1, Math.floor((x - P * Math.floor(x / P)) / P * bins))]++;
  return h;
}
export function fringe(su, xs) {              // V and phase of a set of landing points, with the phase relative to no photon
  const f = E.fringeOf(su.q, xs); f.V /= su.norm; f.sigmaV /= su.norm; f.rel = wrap(f.phi - su.phi0 + Math.PI) - Math.PI; return f;
}

// ---------- Pilot Wave ensemble for one record: possible positions of this atom's wave
// Returns start points and their trajectories on a uniform time grid 0..2T (index 0 is the atom itself).
export function ensemble(su, rec, N, NT = 200) {
  const q = rec.q || su.q, slits = su.geom === 'slits', w = slits ? E.makeSlitWave(q, rec) : E.waveOf(q, rec), r = E.rng(mix(su.raw.seed, rec.index, 3));
  const times = new Float64Array(NT); for (let k = 0; k < NT; k++) times[k] = 2 * q.T * (k + 1) / NT;
  const paths = new Float32Array(N * (NT + 1)), upper = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const x0 = i === 0 ? rec.x0 : slits ? E.sampleSlitStart(q, rec.X0, r) : E.sampleStart(q, rec.X0, r);
    const xs = E.trajectory(w, x0, times, { tol: 1e-7 });
    paths[i * (NT + 1)] = x0; for (let k = 0; k < NT; k++) paths[i * (NT + 1) + k + 1] = xs[k];
    const mid = xs[Math.round(NT / 2) - 1];                       // at G2
    upper[i] = slits ? (x0 > rec.X0 ? 1 : 0) : mid > rec.X0 + q.sep / 2 + q.kappa * 2 * rec.dK * (q.T - (rec.tL ?? su.tL)) ? 1 : 0;
  }
  return { N, NT, paths, upper, T2: 2 * q.T };
}
// The guided path of one recorded atom (the stream of a bulk run), on a grid of the fraction s = z / (2L) of the flight that
// has the laser plane and the second grating as exact nodes, so the two bends of the path are drawn where they happen.
export function flightGrid(su, NT = 96) {
  if (su.grid) return su.grid;
  const set = new Set(); for (let k = 0; k <= NT; k++) set.add(k / NT);
  set.add(su.zL / (2 * su.q.L)); if (su.geom !== 'slits') set.add(0.5);
  return (su.grid = Float64Array.from([...set].sort((x, y) => x - y)));
}
export function flightPath(su, rec) {
  const q = rec.q || su.q, g = flightGrid(su), times = new Float64Array(g.length - 1); for (let k = 1; k < g.length; k++) times[k - 1] = 2 * q.T * g[k];
  const xs = E.trajectory(su.geom === 'slits' ? E.makeSlitWave(q, rec) : E.waveOf(q, rec), rec.x0, times, { tol: 1e-7 }), out = new Float32Array(g.length); out[0] = rec.x0; for (let k = 1; k < g.length; k++) out[k] = xs[k - 1];
  return out;
}
export function flightX(su, path, s) {          // position at the fraction s of the flight, linear between nodes
  const g = su.grid, n = g.length; if (s <= 0) return path[0]; if (s >= 1) return path[n - 1];
  let k = Math.min(n - 2, Math.floor(s * (n - 3))); while (k > 0 && g[k] > s) k--; while (k < n - 2 && g[k + 1] < s) k++;
  return path[k] + (path[k + 1] - path[k]) * (s - g[k]) / (g[k + 1] - g[k]);
}
// guidance velocity of this atom's wave at (laboratory x, time t), um/ms, for the arrows of the Pilot Wave view
export const guidance = (su, rec) => { const w = waveFor(rec.q || su.q, rec); return (x, t) => E.velocity(w, x, t); };
export function pathAt(ens, i, t) {             // linear interpolation; t in ms, clamped to [0, 2T]
  const s = Math.min(1, Math.max(0, t / ens.T2)) * ens.NT, k = Math.min(ens.NT - 1, Math.floor(s)), o = i * (ens.NT + 1) + k;
  return ens.paths[o] + (ens.paths[o + 1] - ens.paths[o]) * (s - k);
}

// ---------- the wave on the stage
// The stage is the plane (z, x). With t = z / v the engine's psi(x, t) is the stationary beam; the full wave is
// psi(x, z/v) exp(i(k z - omega tau)). Display: z is compressed, so the crests are drawn with the one carrier k_disp
// for which the compressed picture is again a paraxial wave (crests at right angles to the rays):
//   k_disp = (dZ/dt) / (2 kappa ppu^2),  Z in pixels along the beam, ppu pixels per um across it.
// Layers per pixel: D = sum_b w_b |psi_b|^2, C = sum_b w_b |psi_b|^2 cos(arg psi_b + k_disp Z), S likewise with sin,
// so that a frame at crest phase omega tau costs no trigonometry: D * a + b * (C cos + S sin).
// kind: 'followed' (the wave that goes with this atom's photon record), 'mix' (all bins, one colour),
// 'branches' (all bins, each with its colour; col holds the weight-averaged colour).
// ---------- the mixture over photon records from one wave
// A photon push dK at the time tL multiplies the wave by exp(i dK x). In free flight that is a Galilean boost: at the time t
// the whole wave stands s = 2 kappa dK (t - tL) farther up and has a phase common to both packets. Grating 2 stands still in
// the laboratory and gives the packets the factors exp(+i kg x) and exp(-i kg x), so behind it their product carries in
// addition the phase 2 kg s(T). With A, B the packets of the wave without a push, the density for the push dK is therefore
//   |A|^2 + |B|^2 + 2 Re(A B* exp(i phi)), all taken at x - s, with phi = 0 before grating 2 and 2 kg s(T) behind it,
// exactly. The mixture needs A and B once for a column, not the wave once for every range of the photon record.
// Values between the points of the column are cubic (Lagrange, four points); the error is below 3/128 (kg h)^4 of the fringe term
// for a step h. Where the rows are farther apart than kgMax / kg, A and B are taken r times finer and every r-th point is kept.
const mixBuf = { n: 0 };
function mixtureColumn(su, wave0, t, xTop, dx0, NX, bins, out, each = null, kgMax = 0.8) {      // points x = xTop - dx0 i; out += sum_b w_b density_b; each(b, dens) for layers of single bins
  const q = su.q, r = Math.max(1, Math.ceil(q.kg * dx0 / kgMax)), dx = dx0 / r, tL = wave0.tL, k2 = 2 * q.kappa, smax = k2 * Math.max(...bins.map((b) => b.dK)) * (t - tL), n = r * NX + Math.ceil(smax / dx) + 4;
  if (mixBuf.n < n) { mixBuf.n = n + 256; for (const k of ['x', 'ar', 'ai', 'br', 'bi', 'P', 'R', 'I']) mixBuf[k] = new Float64Array(mixBuf.n); mixBuf.one = new Float64Array(mixBuf.n); }
  const { P, R, I, one } = mixBuf, x = mixBuf.x.subarray(0, n), ar = mixBuf.ar, ai = mixBuf.ai, br = mixBuf.br, bi = mixBuf.bi;
  for (let i = 0; i < n; i++) x[i] = xTop - dx * (i - 1);
  E.fieldColumn(wave0, t, x, ar, ai, 0); E.fieldColumn(wave0, t, x, br, bi, 1);
  for (let i = 0; i < n; i++) { P[i] = ar[i] * ar[i] + ai[i] * ai[i] + br[i] * br[i] + bi[i] * bi[i]; R[i] = 2 * (ar[i] * br[i] + ai[i] * bi[i]); I[i] = 2 * (ai[i] * br[i] - ar[i] * bi[i]); }
  const behind2 = q.geom !== 'slits' && t > q.T;
  for (const b of bins) {
    const u = k2 * b.dK * (t - tL) / dx, m = Math.floor(u), f = u - m, w = b.w, phi = behind2 ? 2 * q.kg * k2 * b.dK * (q.T - tL) : 0, c = Math.cos(phi), s = Math.sin(phi);
    const h0 = -f * (f - 1) * (f - 2) / 6, h1 = (f + 1) * (f - 1) * (f - 2) / 2, h2 = -(f + 1) * f * (f - 2) / 2, h3 = (f + 1) * f * (f - 1) / 6;
    const to = each ? one : out, g = each ? 1 : w;
    for (let i = 0, j = m; i < NX; i++, j += r) {
      const v = h0 * (P[j] + c * R[j] - s * I[j]) + h1 * (P[j + 1] + c * R[j + 1] - s * I[j + 1]) + h2 * (P[j + 2] + c * R[j + 2] - s * I[j + 2]) + h3 * (P[j + 3] + c * R[j + 3] - s * I[j + 3]);
      if (each) to[i] = v; else to[i] += g * v;
    }
    if (each) each(b, one);
  }
}
export const MIX = { fast: true, carpet: 0.8, density: 0.2 };      // kg h for the stage (error below 1 % of the fringe term) and for the density on the screen (below 4e-5); fast: false for the checks
export const LEAD = 0.22;      // part of the flight drawn in front of the first grating: the incoming beam
export const shearAt = (su, z) => su.off(z);
export function buildCarpet(su, rec, { NZ, NX, widthPx, heightPx, kind = 'followed', bins = su.bins, colors = null, lead = LEAD, lazy = false }) {
  const q = su.q, zEnd = 2 * q.L, z0 = -lead * zEnd, z1 = zEnd, { x0, x1 } = su.view, n = NZ * NX;
  const D = new Float32Array(n), C = new Float32Array(n), S = new Float32Array(n);
  const col = kind === 'branches' ? new Float32Array(3 * n) : null;
  const xd = new Float64Array(NX), xs = new Float64Array(NX), re = new Float64Array(NX), im = new Float64Array(NX), slits = su.geom === 'slits';
  for (let i = 0; i < NX; i++) xd[i] = x1 - (x1 - x0) * (i + 0.5) / NX;          // row 0 at the top (largest display x)
  const ppu = heightPx / (x1 - x0), zPxPerMs = widthPx / ((z1 - z0) / q.v * 1e3);
  const kPx = zPxPerMs / (2 * q.kappa * ppu * ppu), kCol = kPx * widthPx / NZ;
  const crests = TAU / kPx >= 4 && TAU / kCol >= 3.2;
  const X0 = rec ? rec.X0 : 0, qOwn = kind === 'followed' && rec?.q ? rec.q : q, own = waveMake(qOwn, { X0, zL: su.zL, dK: rec ? rec.dK : 0 });
  const list = kind === 'followed' ? [{ w: 1, wave: own, index: -1 }]
    : bins.filter((b) => b.w > 2e-4).map((b) => ({ w: b.w, wave: waveMake(q, { X0, zL: su.zL, dK: b.dK }), index: b.index, dK: b.dK }));
  // The crests are drawn in the frame of the stage (model.frame). That frame moves across the beam with the velocity
  // 2 kappa kF, kF = kg / 2 behind G1 and kg / 2 + nbar k0 behind the laser, so a wave seen from it is
  //   psi'(x', t) = psi(x' + off, t) exp(-i kF x' - i kappa int kF^2 dt)
  // (a Galilean boost; the second term is a phase common to a column, see gphase). With this phase a beam at rest in the frame has crests at right angles to the beam axis, and a
  // beam that moves in the frame has crests at right angles to its own rays.
  const kF1 = slits ? 0 : q.kg / 2, kMean = su.nMean * q.k0, kF2 = kF1 + kMean, tLs = su.tL;
  const cb = new Float64Array(NX), sb = new Float64Array(NX); let kTab = NaN;
  const table = (kF) => { if (kF === kTab) return; kTab = kF; for (let i = 0; i < NX; i++) { cb[i] = Math.cos(kF * xd[i]); sb[i] = Math.sin(kF * xd[i]); } };
  // The boost also gives every column the phase kappa kF^2 t. The two beams have the wavenumbers +-kg/2 in the frame and
  // so their own phase -kappa (kg/2)^2 t; with both, the carrier along a beam is exactly the one for which the crests
  // stand at right angles to the rays (k_disp above), and what is left to take out is kappa (kF2^2 - kF1^2) (t - tL).
  const gphase = (t) => (t > tLs ? q.kappa * (kF2 * kF2 - kF1 * kF1) * (t - tLs) : 0);
  let gain = 1;       // two slits: each column is scaled by the spreading of one slit beam, so the wave stays visible out to the screen
  // re, im -> the wave in the frame of the stage (the phase that depends on x'), scaled by gain
  const toFrame = () => { for (let i = 0; i < NX; i++) { const r0 = re[i] * gain, i0 = im[i] * gain; re[i] = r0 * cb[i] + i0 * sb[i]; im[i] = i0 * cb[i] - r0 * sb[i]; } };
  // add the wave in re, im to the layers with the weight w; ang: phase of the carrier in this column; crest: also to C and S
  const add = (j, w, c, ang, crest = true) => {
    toFrame(); const cs = Math.cos(ang), sn = Math.sin(ang);
    for (let i = 0; i < NX; i++) {
      const a2 = re[i] * re[i] + im[i] * im[i]; if (a2 < 1e-12) continue;
      const o = i * NZ + j, a = Math.sqrt(a2) * w;
      D[o] += w * a2;
      if (crests && crest) { C[o] += a * (re[i] * cs - im[i] * sn); S[o] += a * (re[i] * sn + im[i] * cs); }
      if (col && c) { col[3 * o] += w * a2 * c[0]; col[3 * o + 1] += w * a2 * c[1]; col[3 * o + 2] += w * a2 * c[2]; }
    }
  };
  // Behind the laser a wave has taken the photon's push: a phase exp(i dK x) and, with it, a constant that would break
  // every crest at the laser plane. The constant is measured on the wave itself, where part `which` of it is strongest,
  // and taken out, so the crests of that part run through the laser plane unbroken.
  const x1p = new Float64Array(1), r1p = new Float64Array(1), i1p = new Float64Array(1);
  const jumpAt = (wave, which, tL) => {
    if (!(su.zL > 0) || !(su.zL < zEnd)) return 0;
    const off = su.off(su.zL), eps = 1e-7 * Math.max(tL, 1e-3); for (let i = 0; i < NX; i++) xs[i] = xd[i] + off;
    E.fieldColumn(wave, tL - eps, xs, re, im, which); let best = 0, top = -1; for (let i = 0; i < NX; i++) { const a2 = re[i] * re[i] + im[i] * im[i]; if (a2 > top) { top = a2; best = i; } }
    x1p[0] = xs[best]; E.fieldColumn(wave, tL - eps, x1p, r1p, i1p, which); const before = Math.atan2(i1p[0], r1p[0]);
    E.fieldColumn(wave, tL + eps, x1p, r1p, i1p, which); return Math.atan2(i1p[0], r1p[0]) - before - (kF2 - kF1) * xd[best];
  };
  // The mixture behind the laser has no single wave. Its crests are drawn as the wavefronts of the two beams of the wave
  // that goes with a photon of average push (dK = nbar k0, at rest in the frame of the stage); its brightness is the
  // whole mixture. Each beam's crests are weighted by that beam's share at the point.
  const mixed = kind !== 'followed' && list.length > 1;
  const ref = mixed ? waveMake(q, { X0, zL: su.zL, dK: kMean }) : null;
  const J = mixed ? [jumpAt(ref, 0, tLs), jumpAt(ref, 1, tLs)] : [jumpAt(list[0].wave, 0, su.zL / (list[0].wave === own ? qOwn.v : q.v) * 1e3)];
  const r0a = new Float64Array(NX), i0a = new Float64Array(NX);
  const dxRow = (x1 - x0) / NX, copies = mixed && MIX.fast ? waveMake(q, { X0, zL: su.zL, dK: 0 }) : null, sum = new Float64Array(NX);
  const SQ2 = Math.SQRT2;
  const column = (j) => {
    const zj = z0 + (z1 - z0) * (j + 0.5) / NZ, t = zj / q.v * 1e3, tOwn = zj / qOwn.v * 1e3, off = su.off(zj), after = zj > su.zL, ang = kCol * j - gphase(t);
    table(zj > 0 ? (after ? kF2 : kF1) : 0);
    gain = slits && t > 0 ? Math.sqrt(0.42 * su.sigmaAt(Math.min(t, 2 * q.T)) / q.sigma0) : 1;      // 0.42: four times one beam where the two add up
    if (slits && t < 0) {                         // before the slits: the broad beam from the source, flat across the stage
      const W = (x1 - x0) / 3.2, amp = Math.sqrt(0.3 / (Math.sqrt(TAU) * q.sigma0));
      for (let i = 0; i < NX; i++) { re[i] = amp * Math.exp(-xd[i] * xd[i] / (2 * W * W)); im[i] = 0; }
      add(j, 1, null, ang);
    } else {
      for (let i = 0; i < NX; i++) xs[i] = xd[i] + off;            // laboratory x of each display row in this column
      if (t < 0) {                                  // before G1: one packet, the incoming cell
        E.fieldColumn(own, tOwn, xs, re, im, 0); for (let i = 0; i < NX; i++) { re[i] *= SQ2; im[i] *= SQ2; }
        add(j, 1, null, ang);
      } else if (kind === 'followed') {
        E.fieldColumn(own, Math.min(tOwn, 2 * qOwn.T), xs, re, im); add(j, 1, null, ang - (after ? J[0] : 0));
      } else if (!after || !mixed) {
        E.fieldColumn(list[0].wave, Math.min(t, 2 * q.T), xs, re, im); add(j, 1, colors && list[0].index >= 0 && after ? colors[list[0].index] : null, ang - (after ? J[0] : 0));
      } else {
        if (copies) {
          const g2 = gain * gain; if (col) mixtureColumn(su, copies, Math.min(t, 2 * q.T), xs[0], dxRow, NX, list, sum, (b, v) => { const c = colors[b.index], w = b.w * g2; for (let i = 0; i < NX; i++) { const a2 = v[i]; if (a2 < 1e-12) continue; const o = i * NZ + j, e = w * a2; D[o] += e; col[3 * o] += e * c[0]; col[3 * o + 1] += e * c[1]; col[3 * o + 2] += e * c[2]; } }, MIX.carpet);
          else { sum.fill(0); mixtureColumn(su, copies, Math.min(t, 2 * q.T), xs[0], dxRow, NX, list, sum); for (let i = 0; i < NX; i++) if (sum[i] > 0) D[i * NZ + j] = g2 * sum[i]; }
        } else for (const b of list) { E.fieldColumn(b.wave, Math.min(t, 2 * q.T), xs, re, im); add(j, b.w, colors ? colors[b.index] : null, 0, false); }
        if (crests) {
          const tt = Math.min(t, 2 * q.T), c0 = Math.cos(ang - J[0]), s0 = Math.sin(ang - J[0]), c1 = Math.cos(ang - J[1]), s1 = Math.sin(ang - J[1]);
          E.fieldColumn(ref, tt, xs, re, im, 0); toFrame(); r0a.set(re); i0a.set(im);
          E.fieldColumn(ref, tt, xs, re, im, 1); toFrame();
          for (let i = 0; i < NX; i++) {
            const o = i * NZ + j, d = D[o]; if (!(d > 0)) continue;
            const e0 = r0a[i] * r0a[i] + i0a[i] * i0a[i], e1 = re[i] * re[i] + im[i] * im[i], tot = e0 + e1; if (!(tot > 1e-250)) continue;
            const a0 = Math.sqrt(e0), a1 = Math.sqrt(e1), k = d / tot;
            C[o] = k * (a0 * (r0a[i] * c0 - i0a[i] * s0) + a1 * (re[i] * c1 - im[i] * s1));
            S[o] = k * (a0 * (r0a[i] * s0 + i0a[i] * c0) + a1 * (re[i] * s1 + im[i] * c1));
          }
        }
      }
    }
    if (col) for (let i = 0; i < NX; i++) { const o = i * NZ + j, d = D[o]; if (d > 1e-12 && col[3 * o] + col[3 * o + 1] + col[3 * o + 2] > 0) { col[3 * o] /= d; col[3 * o + 1] /= d; col[3 * o + 2] /= d; } else { col[3 * o] = col[3 * o + 1] = col[3 * o + 2] = -1; } }
  };
  const c = { NZ, NX, widthPx, heightPx, z0, z1, x0, x1, D, C, S, col, crests, kPx, kCol, ref: 1 / (2 * Math.sqrt(TAU) * su.q.sigma0), kind, mixed, done: 0 };
  // lazy: the caller builds the columns a few milliseconds at a time (step returns true when all are done)
  c.step = (ms = Infinity) => { const t0 = ms === Infinity ? 0 : performance.now(); while (c.done < NZ) { column(c.done++); if (ms !== Infinity && (c.done & 7) === 0 && performance.now() - t0 > ms) break; } return c.done >= NZ; };
  if (!lazy) c.step();
  return c;
}
// Brightness along the beam. A beam that spreads gets fainter in proportion; to keep its wavefronts visible from the oven
// to the screen each column is drawn brighter by (ref / largest density in the column)^0.85, smoothed along the beam.
// A choice of the picture only: the curve beside the screen and every number use the density itself.
export function columnGain(c, power = 0.85) {
  const { NZ, NX, D } = c, raw = new Float32Array(NZ), g = new Float32Array(NZ), stride = Math.max(1, NX >> 8);
  for (let j = 0; j < NZ; j++) { let m = 0; for (let i = 0; i < NX; i += stride) { const d = D[i * NZ + j]; if (d > m) m = d; } raw[j] = m > 1e-9 * c.ref ? Math.min(6, Math.pow(c.ref / m, power)) : 1; }
  const R = Math.max(2, Math.round(NZ / 160)); for (let j = 0; j < NZ; j++) { let a = 0, n2 = 0; for (let k = Math.max(0, j - R); k <= Math.min(NZ - 1, j + R); k++) { a += raw[k]; n2++; } g[j] = a / n2; }
  return g;
}

// ---------- Huygens wavelets: a construction drawn on the stage, not part of the model's wave (checks/REVIEW5.md).
// Each opening of grating 1 and grating 2 is the centre of a circular wavelet that leaves with the strength and the phase the
// wave on the stage has just behind the opening. The engine has the openings at laboratory x = m dg (behind grating 1 the wave
// is env (1 + exp(i kg x))). On the stage a beam has the wave vector (k_disp, kT) in pixels, kT its wavenumber across the
// frame, and its rays have the slope kT / k_disp, so circles about an opening with the wavenumber k = hypot(k_disp, kT)
// have the crests of that beam as their envelope. kT is +-kg/2 for the two beams behind grating 1; behind grating 2 it is
// read from the wave at the opening. Returns, for each grating, the openings in display x with a (0..1), k (per pixel)
// and the phase at the grating plane for crest phase 0; null when the bars or the crests cannot be drawn to scale.
export const WAVELET = Object.freeze({ reach: 6.5, half: 1.3, apart: 2.6 });      // length of the zone in wavelengths of the drawing; half angle of the arcs, rad; least distance between drawn centres, wavelengths
export function wavelets(su, c, shifts = [0]) {
  if (su.geom === 'slits' || !c.crests || c.done < c.NZ) return null;
  const q = su.q, span = c.x1 - c.x0, ppu = c.heightPx / span, pxPerRow = c.heightPx / c.NX; if (q.dg * ppu < 5) return null;
  // Wavelets from neighbouring openings merge within a wavelength, so only every step-th opening is drawn.
  const step = Math.max(1, Math.ceil(WAVELET.apart * TAU / c.kPx / (q.dg * c.heightPx / span))), out = [];
  for (const zg of [0, q.L]) {
    const jf = (zg - c.z0) / (c.z1 - c.z0) * c.NZ, j = Math.min(c.NZ - 1, Math.ceil(jf)), off = su.off(zg), gj = c.gz ? c.gz[j] : 1, list = [];
    for (let m = step * Math.ceil((c.x0 + off) / q.dg / step); m * q.dg - off <= c.x1; m += step) {
      const x = m * q.dg - off; let sum = 0, top = 0, ph = 0, kT = q.kg / 2 / ppu;
      for (const dx of shifts) {              // the copies of the wave drawn for a wide beam (main.shifts)
        const i = Math.floor((c.x1 - (x - dx)) / span * c.NX); if (i < 0 || i >= c.NX) continue;
        const o = i * c.NZ + j, d = c.D[o]; sum += d; if (d > top) {
          top = d; ph = Math.atan2(c.S[o], c.C[o]);
          if (zg > 0 && i > 0 && i < c.NX - 1) { const dp = Math.atan2(c.S[o + c.NZ], c.C[o + c.NZ]) - Math.atan2(c.S[o - c.NZ], c.C[o - c.NZ]); kT = (dp - TAU * Math.round(dp / TAU)) / (2 * pxPerRow); }
        }
      }
      const a = Math.min(1, Math.sqrt(sum / shifts.length * gj / c.ref)); if (a < 0.1) continue;
      list.push({ x, a, k: Math.hypot(c.kPx, kT), ph: ph - c.kCol * (j + 0.5 - jf) });
    }
    out.push({ z: zg, list });
  }
  out.step = step; return out;
}
// The crests of one wavelet at crest phase cp: radii in pixels of the stage, innermost first.
export function waveletRadii(c, w, cp, out = []) {
  const lam = TAU / c.kPx, R = WAVELET.reach * lam; out.length = 0;
  for (let r = (((cp - w.ph) % TAU) + TAU) % TAU / w.k; r < R; r += TAU / w.k) out.push(r);
  return out;
}
// Envelope of the wave along the beam, 0..1: the packet of one followed atom, the steady beam of a run with its leading
// edge (front: z of the edge, Infinity once it has reached the screen), nothing when idle.
export function envelopeAt(f, z) {
  if (f.mode === 'beam') return f.front === Infinity ? 1 : 1 / (1 + Math.exp((z - f.front) / f.frontW));
  if (f.mode === 'atom') return Math.exp(-(z - f.zc) * (z - f.zc) / (2 * f.sigZ * f.sigZ));
  return 0;
}

// mixture density on the screen (z = 2L) over the view, for the landing plot: sum_b w_b |psi_b(x, 2T)|^2
export function beamDensity(su, N = 2400, bins = recordBins(su, 48)) {      // the same for the whole beam: averaged over where the atoms cross grating 1
  const w = su.geom === 'slits' ? 0 : su.beamW; if (!w) return screenDensity(su, 0, N, bins);
  const K = su.cas ? 21 : 9, [a, b] = su.cas ? beamBoxes() : [w, 0], at = (x) => (su.cas ? Math.max(0, Math.min(1, ((a + b) / 2 - Math.abs(x)) / b)) : 1); let out = null, tot = 0;
  for (let k = 0; k < K; k++) { const X0 = -w / 2 + w * (k + 0.5) / K, p = at(X0), d = screenDensity(su, X0, N, bins); tot += p; if (!out) out = { xs: d.xs, rho: new Float64Array(N) }; for (let i = 0; i < N; i++) out.rho[i] += p * d.rho[i]; }
  for (let i = 0; i < N; i++) out.rho[i] /= tot; return out;
}
export function screenDensity(su, X0 = 0, N = 400, bins = su.bins) {
  const { x0, x1 } = su.view, xs = new Float64Array(N), re = new Float64Array(N), im = new Float64Array(N), out = new Float64Array(N);
  const lab = new Float64Array(N); for (let i = 0; i < N; i++) { xs[i] = x0 + (x1 - x0) * (i + 0.5) / N; lab[i] = xs[i] + su.offEnd; }      // xs: display x on the screen
  const dx = (x1 - x0) / N, live = bins.filter((b) => b.w >= 1e-5), tEnd = 2 * su.q.T;
  if (MIX.fast && live.length > 3) {      // the same sum from shifted copies of one wave (mixtureColumn runs from the top down)
    const down = new Float64Array(N); mixtureColumn(su, waveMake(su.q, { X0, zL: su.zL, dK: 0 }), tEnd, lab[N - 1], dx, N, live, down, null, MIX.density); for (let i = 0; i < N; i++) out[i] = down[N - 1 - i]; return { xs, rho: out };
  }
  for (const b of bins) { if (b.w < 1e-5) continue; E.fieldColumn(waveMake(su.q, { X0, zL: su.zL, dK: b.dK }), 2 * su.q.T, lab, re, im); for (let i = 0; i < N; i++) out[i] += b.w * (re[i] * re[i] + im[i] * im[i]); }
  return { xs, rho: out };
}

// Many Worlds bookkeeping. The count depends on how finely the records are told apart; the weights do not.
export function branchSummary(su, K) {
  const live = su.bins.filter((b) => b.w > 1e-6);
  return { afterLaser: live.length, afterScreen: live.length * K, weights: live.map((b) => b.w), total: live.reduce((s, b) => s + b.w, 0) };
}

// The live tree: every atom that passes the laser multiplies the number of branches by M, the number of photon-record
// ranges told apart. Both numbers are returned as log10, since M^n leaves the floating-point range after a few hundred atoms.
export const liveBins = (su) => su.bins.filter((b) => b.w > 1e-6);
export const branchCount = (M, n) => n * Math.log10(M);                       // log10 of M^n
export function historyWeight(bins, recs) { let s = 0; for (const r of recs) s += Math.log10(bins[r.bin].w); return s; }      // log10 of the product of the Born weights of the recorded bins

// ---------- detector slit (Expert): only atoms that land inside [lo, hi] (display x on the screen, um) are counted.
// The 1995 experiment regained visibility this way: where an atom lands tells how hard it was pushed.
// The slit of a 1995 case stands at its own place (um from the centre of the laser-off beam, which is q.sep at the screen).
export const detWindow = (su, det) => { if (su.cas) { const c = su.q.sep + CASES[su.cas].x - su.offEnd; return { lo: c - COLLIMATOR.slit / 2, hi: c + COLLIMATOR.slit / 2 }; } const { x0, x1 } = su.view, c = x0 + (x1 - x0) * det.pos, h = (x1 - x0) * det.width / 2; return { lo: Math.max(x0, c - h), hi: Math.min(x1, c + h) }; };
export const inWindow = (su, win, rec) => { const x = rec.land - su.offEnd; return x >= win.lo && x <= win.hi; };
// model visibility inside the window, from the mixture density on the screen: V = 2 |int rho exp(-i kg x)| / int rho
export function windowV(su, density, win) {
  let re = 0, im = 0, tot = 0; const { xs, rho } = density, kg = su.q.kg;
  for (let i = 0; i < xs.length; i++) { if (xs[i] < win.lo || xs[i] > win.hi) continue; const x = xs[i] + su.offEnd; re += rho[i] * Math.cos(kg * x); im -= rho[i] * Math.sin(kg * x); tot += rho[i]; }
  return tot > 0 ? { V: 2 * Math.hypot(re, im) / tot / su.norm, phi: Math.atan2(im, re), share: tot * (xs[1] - xs[0]) } : { V: 0, phi: 0, share: 0 };
}

// ---------- Many Worlds tree. One branch up to the laser; there it divides into the photon-record branches (weights w_b);
// at the screen each divides again by where the atom lands. Inside branch b the landing weights follow that branch's own
// full fringes, (1 + cos(theta_j + phase_b)) / K over one fringe period cut into K parts, so the twigs of one branch
// alternate wide and narrow, while the sum over branches of the twigs at one place is (1 + V cos(...)) / K.
export function branchTree(su, K = 8) {
  const live = su.bins.filter((b) => b.w > 1e-6), phi = su.phi0;
  const branches = live.map((b) => ({ index: b.index, w: b.w, zero: b.zero, s: b.s, twigs: Array.from({ length: K }, (_, j) => (1 + Math.sin(Math.PI / K) / (Math.PI / K) * Math.cos(TAU * (j + 0.5) / K + phi + b.phase)) / K) }));
  const sum = new Float64Array(K); for (const b of branches) for (let j = 0; j < K; j++) sum[j] += b.w * b.twigs[j];
  return { K, branches, sum };
}

// The best fit to Fig. 2 of Chapman et al. (1995) has 5 % of the atoms scattering no photon and 18 % scattering two.
// The engine's Gaussian P(n) with these two numbers gives P(0, 1, 2, 3) = 0.0500, 0.7695, 0.1799, 0.0006 (tests/model.test.mjs).
export const CHAPMAN_FIT = Object.freeze({ kind: 'gaussian', nbar: 1.152936, sigma: 0.488660 });
// Shift of the whole pattern toward the push, in (-pi, pi]: minus the phase of the speed-averaged beta_total.
// It is 2 pi d / lambda for one photon, with a jump of pi at every zero of the fringes (Chapman et al. 1995, Fig. 2, lower panel).
export const shiftOf = (su, dd) => { const [r, i] = su.Bof(dd); return Math.atan2(-i, r); };
