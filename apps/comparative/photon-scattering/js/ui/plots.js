// Small canvas plots for the plots column and the card under the controls. Every curve comes from the engine.
import * as E from '../physics/engine.js?v=0.14.1';
import { rgb, branchColors } from '../render/palette.js?v=0.14.1';
import { shiftOf, caseVof, setup } from '../model.js?v=0.14.1';
import { FIG2 } from '../data/chapman1995_fig2.js?v=0.14.1';

const TAU = 2 * Math.PI;
function fit(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(60, r.width), h = Math.max(60, r.height);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
}
// axes: returns X, Y maps. xt, yt: tick values; xf, yf: tick formatters
function frame(cv, pal, { xr, yr, xt, yt, xl, yl, xf = String, yf = String, square = false }) {
  const { g, w, h } = fit(cv), L = 46, R = 10, T = 8, B = 34;
  let pw = w - L - R, ph = h - T - B, ox = L; if (square) { const s = Math.min(pw, ph); ox = L + (pw - s) / 2; pw = ph = s; }
  g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, w, h);
  const X = (x) => ox + (x - xr[0]) / (xr[1] - xr[0]) * pw, Y = (y) => T + ph - (y - yr[0]) / (yr[1] - yr[0]) * ph;
  g.font = '500 11px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic';
  g.strokeStyle = pal.grid; g.lineWidth = 1; g.beginPath();
  for (const t of xt) { g.moveTo(X(t), T); g.lineTo(X(t), T + ph); } for (const t of yt) { g.moveTo(ox, Y(t)); g.lineTo(ox + pw, Y(t)); } g.stroke();
  g.strokeStyle = pal.dim; g.beginPath(); g.moveTo(ox, T); g.lineTo(ox, T + ph); g.lineTo(ox + pw, T + ph); g.stroke();
  g.fillStyle = pal.dim; g.textAlign = 'center'; for (const t of xt) g.fillText(xf(t), X(t), T + ph + 13);
  g.textAlign = 'right'; for (const t of yt) g.fillText(yf(t), ox - 5, Y(t) + 4);
  g.textAlign = 'center'; g.fillStyle = pal.text; g.fillText(xl, ox + pw / 2, T + ph + 28);
  g.save(); g.translate(12, T + ph / 2); g.rotate(-Math.PI / 2); g.fillText(yl, 0, 0); g.restore();
  return { g, X, Y, T, ph, ox, pw };
}
const line = (g, X, Y, pts, color, width = 1.6, dash = []) => { g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.setLineDash([]); };
const pct = (v) => `${Math.round(v * 100)}`;

// Fringes left, V, and which-path knowledge in the photons, D = sqrt(1 - V^2), against the path separation at the laser.
// The curves are the page's own model (su.Vof: |beta_total| averaged over the speeds of the beam), with this setting and the runs.
let vdCache = { key: '', V: [], D: [] };
// paper: the plot of V alone, with the points of the 1995 experiment and, solid, the photon numbers fitted to them there; the model
// at the page's settings is then dashed, as the single-photon curve of Fig. 2.
let fit95 = null;
const curve95 = (top) => { if (!fit95) { const s = setup({ kind: 'chapman' }); fit95 = Array.from({ length: 201 }, (_, i) => { const d = Math.max(1e-4, 2.05 * i / 200); return [d, s.Vof(d)]; }); } return fit95.filter(([d]) => d <= top); };
export function drawVd(cv, { su, pal, runs, live, paper = false }) {
  const top = Math.max(2, Math.ceil(su.dMax * 2) / 2 > 2 ? 2 : su.dMax);
  const { g, X, Y, T, ph } = frame(cv, pal, { xr: [0, top], yr: [0, 1.05], xt: [0, 0.5, 1, 1.5, 2].filter((t) => t <= top), yt: [0, 0.25, 0.5, 0.75, 1], xl: 'path separation at the laser, d / λ', yl: paper ? 'V (%)' : 'V and D (%)', yf: pct });
  const key = JSON.stringify({ ...su.raw, d: 0, seed: 0 }) + top;
  if (vdCache.key !== key) { const V = [], D = []; for (let i = 0; i <= 160; i++) { const d = Math.max(1e-4, top * i / 160), v = su.Vof(d); V.push([d, v]); D.push([d, Math.sqrt(Math.max(0, 1 - v * v))]); } vdCache = { key, V, D, slit: su.cas ? Array.from({ length: 41 }, (_, i) => { const d = Math.max(0.02, top * i / 40); return [d, caseVof(su, d)]; }) : null }; }
  const data = paper && su.geom !== 'slits';
  if (data) {
    g.strokeStyle = pal.dim; g.lineWidth = 0.8; g.globalAlpha = 0.55; g.beginPath();
    for (const [d, V, e] of FIG2.points) if (d >= 0 && d <= top) { g.moveTo(X(d), Y(Math.min(1.05, V + e))); g.lineTo(X(d), Y(Math.max(0, V - e))); } g.stroke(); g.globalAlpha = 1;
    g.fillStyle = rgb(pal.bg); g.lineWidth = 1; for (const [d, V] of FIG2.points) if (d >= 0 && d <= top) { g.beginPath(); g.arc(X(d), Y(V), 1.7, 0, TAU); g.fill(); g.stroke(); }
    line(g, X, Y, curve95(top), pal.text, 1.3);      // solid: the paper's fit, as in its Fig. 2
  }
  if (!paper) line(g, X, Y, vdCache.D, rgb(pal.photon), 1.5, [5, 3]);
  line(g, X, Y, vdCache.V, pal.model, 1.6, data ? [5, 3] : []);      // dashed beside the paper's points: Fig. 2 draws the one-photon curve dashed
  if (vdCache.slit) { line(g, X, Y, vdCache.slit, pal.text, 1.6); const p = vdCache.slit[14]; g.font = '600 11px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.fillStyle = pal.text; g.fillText('V in the slit', X(p[0]) + 5, Y(p[1]) - 4); }      // the detector cases of the 1995 experiment
  g.font = '600 11px Inter, system-ui, sans-serif'; g.textAlign = 'right'; if (!paper) { g.fillStyle = rgb(pal.photon); g.fillText('D', X(top) - 3, Y(vdCache.D[160][1]) + 13); } if (!data) { g.fillStyle = pal.model; g.fillText('V', X(top) - 3, Y(vdCache.V[160][1]) - 5); }
  g.strokeStyle = rgb(pal.photon, 0.9); g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(su.d), T); g.lineTo(X(su.d), T + ph); g.stroke(); g.setLineDash([]);
  if (!paper) { g.fillStyle = rgb(pal.photon); g.beginPath(); g.arc(X(su.d), Y(su.D), 3, 0, TAU); g.fill(); } g.fillStyle = pal.model; g.beginPath(); g.arc(X(su.d), Y(su.V), 3, 0, TAU); g.fill();
  const dot = (r, hollow) => {
    g.strokeStyle = pal.text; g.fillStyle = pal.text; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(X(r.d), Y(Math.min(1.05, r.V + r.sigmaV))); g.lineTo(X(r.d), Y(Math.max(0, r.V - r.sigmaV))); g.stroke();
    g.beginPath(); g.arc(X(r.d), Y(Math.min(1.05, r.V)), 3.2, 0, TAU); hollow ? (g.fillStyle = rgb(pal.bg), g.fill(), g.stroke()) : g.fill();
  };
  for (const r of runs) dot(r, false);
  if (live && live.N >= 30) { dot({ d: su.d, V: live.V, sigmaV: live.sigmaV }, !!live.slit); if (live.sorted) dot({ d: su.d, V: live.sorted.V, sigmaV: live.sorted.sigmaV }, true); }
}

// Shift of the whole fringe pattern toward the push, in radians, against the path separation at the laser (the lower
// panel of Fig. 2 of Chapman et al. 1995). Line: minus the phase of the page's speed-averaged beta_total, broken where it
// jumps. Dots: the phase of the folded clicks of each run, relative to the pattern with the laser off.
let phCache = { key: '', segs: [] };
export function drawPhase(cv, { su, pal, runs, live }) {
  const top = Math.max(2, Math.ceil(su.dMax * 2) / 2 > 2 ? 2 : su.dMax), PI = Math.PI;
  const { g, X, Y, T, ph } = frame(cv, pal, { xr: [0, top], yr: [-PI, PI], xt: [0, 0.5, 1, 1.5, 2].filter((t) => t <= top), yt: [-PI, -PI / 2, 0, PI / 2, PI], xl: 'path separation at the laser, d / λ', yl: 'fringe shift (rad)', yf: (t) => (Math.abs(t) < 1e-9 ? '0' : `${t < 0 ? '−' : ''}${Math.abs(Math.abs(t) - PI) < 1e-9 ? 'π' : 'π/2'}`) });
  const key = JSON.stringify({ ...su.raw, d: 0, seed: 0 }) + top;
  if (phCache.key !== key) { const segs = [[]]; let last = null; for (let i = 0; i <= 400; i++) { const d = Math.max(1e-4, top * i / 400), y = shiftOf(su, d); if (last !== null && Math.abs(y - last) > 2) segs.push([]); segs[segs.length - 1].push([d, y]); last = y; } phCache = { key, segs }; }
  for (const seg of phCache.segs) line(g, X, Y, seg, pal.model);
  g.strokeStyle = rgb(pal.photon, 0.9); g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(su.d), T); g.lineTo(X(su.d), T + ph); g.stroke(); g.setLineDash([]);
  g.fillStyle = pal.model; g.beginPath(); g.arc(X(su.d), Y(shiftOf(su, su.d)), 3, 0, TAU); g.fill();
  const dot = (r) => {
    if (!(r.V > 0) || r.shift === undefined) return; const e = Math.min(PI, r.sigmaV / r.V);
    g.strokeStyle = pal.text; g.fillStyle = pal.text; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(X(r.d), Y(Math.min(PI, r.shift + e))); g.lineTo(X(r.d), Y(Math.max(-PI, r.shift - e))); g.stroke();
    g.beginPath(); g.arc(X(r.d), Y(r.shift), 3.2, 0, TAU); g.fill();
  };
  for (const r of runs) dot(r);
  if (live && live.N >= 30) dot({ d: su.d, V: live.V, sigmaV: live.sigmaV, shift: live.shift });
}

// Many Worlds branching tree, read from left to right. Width = Born weight at every stage: one branch from the oven to
// the laser; there it divides by photon record; at the screen each divides by landing place (model.branchTree); the last
// column gathers the same landing place from all photon branches, which is what the screen collects.
export function drawTree(cv, { su, pal, tree, split, followed = -1 }) {
  const { g, w, h } = fit(cv), cols = branchColors(su.bins.length, pal.light), nb = tree.branches.length, K = tree.K;
  g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, w, h);
  const top = 20, bot = 6, gap = nb > 12 ? 2 : 4, gapK = 5, H = h - top - bot, scale = H - Math.max((nb - 1) * gap, (K - 1) * gapK);
  const xA = 6, xL = 0.2 * w, xM = 0.5 * w, xE = 0.66 * w, xF = 0.9 * w, xZ = w - 6, y0 = top + (H - scale) / 2;
  const ribbon = (x0, a0, b0, x1, a1, b1) => { const m = (x0 + x1) / 2; g.beginPath(); g.moveTo(x0, a0); g.bezierCurveTo(m, a0, m, a1, x1, a1); g.lineTo(x1, b1); g.bezierCurveTo(m, b1, m, b0, x0, b0); g.closePath(); g.fill(); };
  g.font = '500 11px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic'; g.fillStyle = pal.dim;
  g.textAlign = 'left'; g.fillText('one branch', xA, 12); g.textAlign = 'center'; g.fillText(w > 520 ? 'laser: by photon record' : 'laser', (xL + xM) / 2, 12); g.fillText(w > 520 ? 'screen: by landing place' : 'screen', (xM + xE) / 2 + 6, 12); g.textAlign = 'right'; g.fillText(w > 520 ? 'same place, all branches' : 'collected', xZ, 12);
  g.fillStyle = rgb(pal.wave, 0.85);
  if (!split) { g.fillRect(xA, y0, xZ - xA, scale); return; }
  g.fillRect(xA, y0, xL - xA, scale);
  // photon-record branches: from their slice of the trunk to their own band
  const bandY = []; let yt = y0, yb = top + (H - scale - (nb - 1) * gap) / 2;
  tree.branches.forEach((b) => { const hh = b.w * scale; bandY.push(yb); g.fillStyle = rgb(cols[b.index], 0.9); ribbon(xL, yt, yt + hh, xM, yb, yb + hh); yt += hh; yb += hh + gap; });
  // landing-place twigs inside each band, and their ribbons to the collected column
  const colY = new Float64Array(K); { let y = top + (H - scale - (K - 1) * gapK) / 2; for (let j = 0; j < K; j++) { colY[j] = y; y += tree.sum[j] * scale + gapK; } }
  const fill = colY.slice();
  tree.branches.forEach((b, i) => {
    let y = bandY[i];
    for (let j = 0; j < K; j++) {
      const hh = b.w * b.twigs[j] * scale;
      g.fillStyle = rgb(cols[b.index], 0.9); g.fillRect(xM, y, xE - xM, Math.max(0, hh - (hh > 1.6 ? 0.8 : 0)));
      g.fillStyle = rgb(cols[b.index], pal.light ? 0.4 : 0.3); ribbon(xE, y, y + hh, xF, fill[j], fill[j] + hh);
      g.fillStyle = rgb(cols[b.index], 0.95); g.fillRect(xF, fill[j], xZ - xF, hh);
      y += hh; fill[j] += hh;
    }
    if (b.index === followed) { g.strokeStyle = pal.text; g.lineWidth = 1.6; g.strokeRect(xM + 0.5, bandY[i] - 1, xE - xM - 1, b.w * scale + 2); }
  });
}

// The photon record: weight of each recoil bin (the Many Worlds branches after the laser) and the share of the atoms sent.
export function drawBranches(cv, { su, pal, recs, followed = -1 }) {
  const bins = su.bins, n = bins.length, cols = branchColors(n, pal.light), wmax = Math.max(...bins.map((b) => b.w));
  const sTop = bins[n - 1].hi || 1, zero = bins[0].zero;
  const { g, X, Y, T, ph, ox, pw } = frame(cv, pal, { xr: [zero ? -sTop / (n - 1 || 1) : 0, sTop], yr: [0, wmax * 1.2], xt: [0, sTop / 2, sTop], yt: [0, wmax / 2, wmax], xl: 'momentum given to the atom, Δk / k₀', yl: 'weight (%)', xf: (t) => t.toFixed(t % 1 ? 1 : 0), yf: (t) => (t * 100).toFixed(0) });
  const counts = new Float64Array(n); for (const r of recs) counts[r.bin]++;
  bins.forEach((b, i) => {
    const lo = b.zero ? -sTop / (n - 1 || 1) : b.lo, hi = b.zero ? 0 : b.hi;
    g.fillStyle = rgb(cols[i], i === followed ? 1 : 0.75); g.fillRect(X(lo) + 1, Y(b.w), X(hi) - X(lo) - 2, T + ph - Y(b.w));
    if (i === followed) { g.strokeStyle = pal.text; g.lineWidth = 1.6; g.strokeRect(X(lo) + 1, Y(b.w), X(hi) - X(lo) - 2, T + ph - Y(b.w)); }
    if (recs.length >= 20) { g.fillStyle = pal.text; g.beginPath(); g.arc(X((lo + hi) / 2), Y(Math.min(wmax * 1.2, counts[i] / recs.length)), 3, 0, TAU); g.fill(); }
  });
  void ox; void pw;
}

// Visibility and which-path knowledge: V^2 + D^2 = 1 for the atom with its photons.
export function drawDuality(cv, { su, pal, live }) {
  const { g, X, Y } = frame(cv, pal, { xr: [0, 1.05], yr: [0, 1.05], xt: [0, 0.5, 1], yt: [0, 0.5, 1], xl: 'which-path knowledge in the photons, D', yl: 'fringes left, V', square: true });
  const arc = []; for (let i = 0; i <= 60; i++) arc.push([Math.cos(Math.PI / 2 * i / 60), Math.sin(Math.PI / 2 * i / 60)]);
  line(g, X, Y, arc, pal.model);
  g.fillStyle = rgb(pal.photon); g.beginPath(); g.arc(X(su.D), Y(su.V), 5, 0, TAU); g.fill();
  if (live && live.N >= 30) { g.fillStyle = pal.text; g.beginPath(); g.arc(X(Math.sqrt(Math.max(0, 1 - live.V * live.V))), Y(live.V), 3, 0, TAU); g.fill(); }
}

// Photon number per atom.
export function drawPn(cv, { su, pal, recs }) {
  const pmf = su.pmf; let top = 1; for (let n = 0; n < pmf.length; n++) if (pmf[n] > 1e-3) top = n; top = Math.max(2, top + 1);
  const pmax = Math.max(...pmf);
  const { g, X, Y, T, ph } = frame(cv, pal, { xr: [-0.5, top + 0.5], yr: [0, pmax * 1.15], xt: Array.from({ length: top + 1 }, (_, i) => i).filter((i) => top <= 10 || i % 2 === 0), yt: [0, pmax / 2, pmax], xl: 'photons scattered by one atom, n', yl: 'P(n) (%)', yf: (t) => (t * 100).toFixed(0) });
  const counts = new Float64Array(top + 2); for (const r of recs) if (r.n <= top) counts[r.n]++;
  for (let n = 0; n <= top; n++) {
    g.fillStyle = rgb(pal.photon, 0.8); g.fillRect(X(n - 0.35), Y(pmf[n]), X(n + 0.35) - X(n - 0.35), T + ph - Y(pmf[n]));
    if (recs.length >= 20) { g.fillStyle = pal.text; g.beginPath(); g.arc(X(n), Y(Math.min(pmax * 1.15, counts[n] / recs.length)), 3, 0, TAU); g.fill(); }
  }
}

// Fringes left against the number of photons, at this path separation: exact sum, and the many-photon Gaussian limit.
export function drawVn(cv, { su, pal, kd = Infinity }) {
  const { g, X, Y } = frame(cv, pal, { xr: [0, 8], yr: [0, 1.05], xt: [0, 2, 4, 6, 8], yt: [0, 0.5, 1], xl: 'mean photons per atom, n̄', yl: 'fringes left, V (%)', yf: pct });
  const kind = su.dist.kind === 'fixed' ? 'poisson' : su.dist.kind, sig = su.dist.kind === 'gaussian' ? su.dist.sigma : null;
  const exact = [], gauss = [];
  for (let i = 0; i <= 80; i++) {
    const nb = 8 * i / 80, dist = kind === 'poisson' ? { kind, nbar: nb } : { kind, nbar: nb, sigma: sig };
    exact.push([nb, E.visibilityAccepted(su.d, dist, kd)]);
    const kap = E.kappaOverK0(nb, kind === 'poisson' ? Math.sqrt(nb) : sig, kd) * su.q.k0, dd = su.d * su.q.lam;
    if (nb >= 1) gauss.push([nb, Math.exp(-kap * kap * dd * dd / 2)]);
  }
  line(g, X, Y, exact, pal.model); line(g, X, Y, gauss, pal.dim, 1.3, [4, 3]);
  g.fillStyle = pal.text; for (let n = 0; n <= 8; n++) { g.beginPath(); g.arc(X(n), Y(E.visibilityAccepted(su.d, { kind: 'fixed', n }, kd)), 2.6, 0, TAU); g.fill(); }
  g.fillStyle = rgb(pal.photon); g.beginPath(); g.arc(X(Math.min(8, su.nMean)), Y(kd < Infinity ? E.visibilityAccepted(su.d, su.dist, kd) : su.V), 5, 0, TAU); g.fill();
}
