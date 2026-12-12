// The screen at G3, drawn to the right of the stage on the stage's own vertical scale, and the fringe plot under it:
// landing points folded onto three fringe periods (what scanning the third grating measures).
import { rgb, groupColor } from './palette.js?v=0.14.1';
import { GROUPS, linedUp, foldCounts, patternPhase, groupAngle } from '../model.js?v=0.14.1';

const TAU = 2 * Math.PI, TAG = '600 12px Inter, system-ui, sans-serif';
function fit(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(40, r.width), h = Math.max(40, r.height);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { g, w, h };
}
const jitter = (i) => { let h = Math.imul(i + 1, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// f: { su, pal, recs, sort, plot: {y, h} (the stage's plot rectangle, CSS px), density: {xs, rho} }
export function drawScreen(cv, f) {
  const { g, w, h } = fit(cv), { su, pal, recs } = f, { x0, x1 } = su.view, top = f.plot.y, H = f.plot.h;
  g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, w, h);
  const Y = (x) => top + (x1 - x) / (x1 - x0) * H, stripW = Math.round(w * 0.42), bx = stripW + 10, bw = w - bx - 8;
  g.strokeStyle = pal.line; g.lineWidth = 1; g.strokeRect(0.5, top + 0.5, stripW, H - 1);
  // clicks
  // The screen as a plate that lights up where atoms land: every click adds a little light, so the fringes grow out of
  // single dots; the newest clicks are drawn whole and bright.
  const n = recs.length, first = Math.max(0, n - 9000), r = n > 1500 ? 1.1 : n > 300 ? 1.4 : 1.9, add = !pal.light && !f.sort, al = n > 4000 ? 0.34 : n > 1500 ? 0.5 : n > 300 ? 0.72 : 0.95;
  g.save(); g.beginPath(); g.rect(1, top + 1, stripW - 1, H - 2); g.clip();
  if (add) g.globalCompositeOperation = 'lighter';
  for (let i = first; i < n; i++) {
    const rec = recs[i], fresh = i >= n - 24; g.fillStyle = f.sort ? rgb(groupColor(rec.group, GROUPS, pal.light), 0.95) : add ? (fresh ? 'rgba(255,255,255,1)' : `rgba(150,215,255,${al})`) : rgb(pal.light ? [16, 28, 36] : [255, 255, 255], fresh ? 1 : al);
    const X0 = 3 + jitter(rec.index) * (stripW - 6), Y0 = Y(rec.land - su.offEnd), rr = fresh && !f.sort ? r + 0.8 : r;
    if (rr < 1.3) g.fillRect(X0 - rr, Y0 - rr, 2 * rr, 2 * rr); else { g.beginPath(); g.arc(X0, Y0, rr, 0, TAU); g.fill(); }
  }
  g.restore();
  // where the atoms land across the beam: counts in bins of 3 px, with the predicted density
  const nb = Math.max(8, Math.floor(H / 3)), counts = new Float32Array(nb);
  for (const rec of recs) { const b = Math.floor((x1 - (rec.land - su.offEnd)) / (x1 - x0) * nb); if (b >= 0 && b < nb) counts[b]++; }
  const rho = f.density.rho, m = rho.length;
  // a screen too short to draw single fringes (fewer than six pixels to a period, as on a phone): the curve would alias,
  // so the range the density runs through within one period is drawn as a band instead
  const perBin = su.q.dg / (x1 - x0) * nb, band = su.q.dg / (x1 - x0) * H < 6, lo = new Float32Array(nb).fill(Infinity), hi = new Float32Array(nb);
  if (band) {
    const k = Math.ceil(perBin / 2), unit = (x1 - x0) / nb;
    for (let i = 0; i < m; i++) { const b = Math.floor((x1 - f.density.xs[i]) / (x1 - x0) * nb), v = rho[i] * unit; for (let c = Math.max(0, b - k); c <= Math.min(nb - 1, b + k); c++) { if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } }
    for (let b = 0; b < nb; b++) if (lo[b] === Infinity) lo[b] = 0;
  }
  // the curve itself: the density at every device pixel, in atoms per bin
  const nf = Math.round(H * Math.min(2, window.devicePixelRatio || 1)), fine = new Float32Array(nf), perUnit = (x1 - x0) / nb;
  if (!band) for (let k = 0; k < nf; k++) { const u = (1 - (k + 0.5) / nf) * m - 0.5, i = Math.max(0, Math.min(m - 2, Math.floor(u))), t = Math.max(0, Math.min(1, u - i)); fine[k] = (rho[i] * (1 - t) + rho[i + 1] * t) * perUnit; }
  let pmax = 0, cmax = 0; for (const v of fine) pmax = Math.max(pmax, v);
  for (let b = 0; b < nb; b++) { if (band) pmax = Math.max(pmax, hi[b]); cmax = Math.max(cmax, counts[b]); }
  // the predicted curve keeps one scale; the bars are counts on the scale that puts n times the prediction on the curve
  // (with few atoms a single count would be off that scale, so the bars are then held inside the plot)
  const ps = 0.86 * bw / (pmax || 1), cs = n > 0 ? Math.min(ps / n, bw / cmax) : 0, bh = H / nb;
  if (n > 0) { g.fillStyle = pal.bar; for (let b = 0; b < nb; b++) if (counts[b]) g.fillRect(bx, top + b * bh, counts[b] * cs, Math.max(1, bh - 0.6)); }
  const curve = (a) => { for (let b = 0; b < nb; b++) { const X = bx + a[b] * ps, Yb = top + (b + 0.5) * bh; b ? g.lineTo(X, Yb) : g.moveTo(X, Yb); } };
  g.strokeStyle = pal.model; g.lineWidth = 1.3;
  if (band) {
    g.beginPath(); curve(hi); for (let b = nb - 1; b >= 0; b--) g.lineTo(bx + lo[b] * ps, top + (b + 0.5) * bh); g.closePath();
    g.fillStyle = pal.model; g.globalAlpha = 0.22; g.fill(); g.globalAlpha = 0.8; g.lineWidth = 1;
    g.beginPath(); curve(hi); g.stroke(); g.beginPath(); curve(lo); g.stroke();
  } else { g.globalAlpha = n > 0 ? 0.95 : 0.6; g.lineJoin = 'round'; g.beginPath(); for (let k = 0; k < nf; k++) { const X = bx + fine[k] * ps, Yk = top + (k + 0.5) * H / nf; k ? g.lineTo(X, Yk) : g.moveTo(X, Yk); } g.stroke(); }
  g.globalAlpha = 1;
  g.fillStyle = pal.dim; g.font = '500 11.5px Inter, system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  if (f.win) {                                        // the detector slit: what lies outside it is not counted
    const ya = Y(f.win.hi), yb = Y(f.win.lo);
    g.fillStyle = rgb(pal.bg, 0.72); g.fillRect(0, top, w, Math.max(0, ya - top)); g.fillRect(0, yb, w, Math.max(0, top + H - yb));
    g.strokeStyle = rgb(pal.photon); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, ya); g.lineTo(w, ya); g.moveTo(0, yb); g.lineTo(w, yb); g.stroke();
    g.fillStyle = rgb(pal.photon); g.textAlign = 'right'; g.font = '600 11.5px Inter, system-ui, sans-serif'; g.fillText('detector slit', w - 6, Math.max(top + 12, ya - 4));
    g.fillStyle = pal.dim; g.font = '500 11.5px Inter, system-ui, sans-serif'; g.textAlign = 'left';
  }
  if (!band) g.fillText('clicks', 2, top + H + 15);
  g.textAlign = 'right'; g.fillText((band ? 'fringes too fine to draw · ' : '') + (n ? `${n.toLocaleString('en-US')} atoms` : 'no atoms yet'), w - 6, top + H + 15);
}

// f: { su, pal, recs, sort, lined, periods, bins }
export function drawFringe(cv, f) {
  const { g, w, h } = fit(cv), { su, pal, recs } = f, periods = f.periods || 3, nb = f.bins || 36, q = su.q, P = periods * q.dg;
  g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, w, h);
  const L = 30, R = 14, T = 20, B = 30, pw = w - L - R, ph = h - T - B, n = recs.length;
  const xs = f.lined ? recs.map((r) => linedUp(su, r)) : recs.map((r) => r.land), all = foldCounts(su, xs, { periods, bins: nb });
  const mean = n / nb, V = (f.lined ? Math.sin(Math.PI / GROUPS) / (Math.PI / GROUPS) : f.V ?? su.V) * su.norm, phase = f.lined ? su.phi0 : f.phase ?? patternPhase(su);
  // the pattern of the same setting with the laser off, dashed, under the model curve: what the photons took away
  const off = su.raw.laser && !f.sort && !f.lined ? su.norm : 0;
  // the atoms' V stands beside the heading where there is room for it, else in the plot above the crests
  g.font = TAG; const tagW = f.atomsV != null ? g.measureText(f.atomsV).width : 0, beside = w / 2 - (f.headW || 0) / 2 > tagW + 12;
  const room = f.atomsV != null && !beside ? 1.3 : 1.05, top = Math.max(2.15, room * (1 + Math.max(V, off)));
  let ymax = Math.max(1, mean * top); for (const c of all) ymax = Math.max(ymax, c * room);
  const X = (s) => L + s / P * pw, Y = (c) => T + ph - c / ymax * ph;
  g.strokeStyle = pal.grid; g.lineWidth = 1; g.beginPath(); for (let k = 0; k <= periods; k++) { g.moveTo(X(k * q.dg), T); g.lineTo(X(k * q.dg), T + ph); } g.stroke();
  if (n) {
    g.fillStyle = f.sort && !f.lined ? rgb(pal.light ? [150, 165, 174] : [90, 112, 126], 0.55) : pal.bar;
    for (let b = 0; b < nb; b++) g.fillRect(L + b * pw / nb + 0.5, Y(all[b]), pw / nb - 1, T + ph - Y(all[b]));
  }
  if (off) {
    g.strokeStyle = pal.dim; g.globalAlpha = 0.75; g.lineWidth = 1.2; g.setLineDash([4, 3]); g.beginPath();
    const m0 = mean < 4 ? ymax / top : mean;             // with few atoms on the model's own scale, as the model curve
    for (let i = 0; i <= 180; i++) { const s = P * i / 180, yy = Y(m0 * (1 + off * Math.cos(q.kg * s + su.phi0))); i ? g.lineTo(X(s), yy) : g.moveTo(X(s), yy); }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    // its key, beside the first crest that has room to its right, where the line of the atoms' V is not
    const s0 = ((-su.phi0 / q.kg) % q.dg + q.dg) % q.dg; g.font = '500 10.5px Inter, system-ui, sans-serif'; const lw = g.measureText('laser off').width;
    for (let s = s0; s < P; s += q.dg) { const x = X(s) + 5, y = Y(m0 * (1 + off)) + 9; if (x < L + 8 || x + lw > L + pw - 2) continue; if (f.atomsV != null && !beside && x + lw > L + pw - tagW - 10 && y < T + 20) continue; g.fillStyle = rgb(pal.bg, 0.85); g.fillRect(x - 2, y - 9, lw + 4, 12); g.fillStyle = pal.dim; g.textAlign = 'left'; g.fillText('laser off', x, y); break; }
  }
  if (f.sort && !f.lined && n) {                      // one line per fringe-shift group, each on its own scale
    for (let gr = 0; gr < GROUPS; gr++) {
      const sub = recs.filter((r) => r.group === gr); if (sub.length < 12) continue;
      // folded onto one period (12 bins) and repeated: three times the atoms per bin
      const NB1 = 12, h1 = foldCounts(su, sub.map((r) => r.land), { periods: 1, bins: NB1 }), k = (mean * 1.9) / Math.max(...h1);
      g.strokeStyle = rgb(groupColor(gr, GROUPS, pal.light)); g.lineWidth = 1.5; g.beginPath();
      for (let b = 0; b <= NB1 * periods; b++) { const xx = L + (b + 0.5) * pw / (NB1 * periods), yy = Y(h1[b % NB1] * k); if (xx > L + pw) break; b ? g.lineTo(xx, yy) : g.moveTo(xx, yy); }
      g.stroke();
    }
  } else {                                           // model: 1 + V cos(kg x + phase)
    const few = mean < 4, m0 = few ? 1 : mean, ymaxBars = ymax; if (few) { ymax = top; g.globalAlpha = 0.6; }     // with few atoms the model is drawn on its own scale
    g.strokeStyle = pal.model; g.lineWidth = 1.6; g.beginPath();
    for (let i = 0; i <= 120; i++) { const s = P * i / 120, c = m0 * (1 + V * Math.cos(q.kg * s + phase)), yy = T + ph - c / ymax * ph; i ? g.lineTo(X(s), yy) : g.moveTo(X(s), yy); }
    g.stroke(); g.globalAlpha = 1; ymax = ymaxBars;
  }
  g.strokeStyle = pal.dim; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, T + ph); g.lineTo(L + pw, T + ph); g.stroke();
  g.fillStyle = pal.dim; g.font = '500 11px Inter, system-ui, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  const um = q.dg >= 1;
  for (let k = 0; k <= periods; k++) g.fillText(um ? (k * q.dg).toFixed(1) : String(Math.round(k * q.dg * 1000)), X(k * q.dg), T + ph + 12);
  g.fillText(`position across the fringes, ${um ? 'µm' : 'nm'}`, L + pw / 2, T + ph + 25);
  if (f.atomsV != null) { g.textAlign = 'right'; g.font = TAG; if (!beside) { g.fillStyle = rgb(pal.bg, 0.75); g.fillRect(L + pw - tagW - 8, T, tagW + 8, 16); } g.fillStyle = pal.text; g.fillText(f.atomsV, beside ? w - 7 : L + pw - 3, beside ? 11 : T + 12); g.fillStyle = pal.dim; g.font = '500 11px Inter, system-ui, sans-serif'; g.textAlign = 'center'; }
  g.save(); g.translate(11, T + ph / 2); g.rotate(-Math.PI / 2); g.fillText('atoms', 0, 0); g.restore();
}
export { groupAngle };
