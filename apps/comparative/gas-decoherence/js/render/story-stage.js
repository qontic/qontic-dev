// The stage: one C₇₀ molecule at a time, drawn from its computed wave (js/physics/story.js).
// Computed: the wave ψ(x, s) of the molecule (density and phase), its crests (the phase of ψ e^{ikz} in the teaching picture, which
// is drawn to scale with the real Talbot ratio), the kicks, the Pilot Wave particle, its possible positions and its vacuum twin,
// the Many Worlds kicked branches, the collision records (path separation, overlap η), the clicks.
// Illustrative, and said so on the page: the packet's length along z (the real coherence length is set by the speed spread), the
// gas particles other than the one that strikes (number ∝ p/k_BT, speeds in the true ratio to the molecule's), the direction of the
// striking atom, the two outgoing record packets (their overlap is the computed η).
// Colours, one meaning each: teal sequential map = the molecule's wave; white = the particle and the clicks; amber = gas particles and
// the records they carry; periwinkle and pink = the two paths that make one fringe; grey = no definite phase (a mixture), stopped.
import { COLORS, sequentialLUT, cyclicColor, collisionColor, collisionMarkColor, gasStruckColor, hexToRgb, OPT } from './palette.js?v=2.12.0';
import { NS, psiAt, atS } from '../physics/story.js?v=2.12.0';
import { gPath } from '../physics/scattering.js?v=2.12.0';

const LUT = sequentialLUT();
const PHASE = Uint8Array.from({ length: 768 }, (_, k) => Math.round(255 * cyclicColor(2 * Math.PI * Math.floor(k / 3) / 256)[k % 3]));   // hue of the phase (OKLab circle)
const VIOLET = [122, 60, 255], WHITE = [242, 255, 249], DARK = [11, 29, 41];
/** ψ at (x, s) for drawing: the phase of the nearest stored plane and the density interpolated between the two planes around s. Plain
 *  interpolation of ψ between planes darkens the column of a kick (the tilt e^{iqx} turns the phase between them); this does not. */
const P0 = [0, 0], P1 = [0, 0];
function psiDraw(S, W, x, s, out) {
  const u = Math.max(0, Math.min(NS, s * NS)), f = Math.min(NS - 1, Math.floor(u)), b = u - f, eps = 1e-9;
  psiAt(S, W, x, f / NS + (f + 1 === NS / 2 && s < 0.5 ? 0 : eps), P0); psiAt(S, W, x, Math.max(f / NS, (f + 1) / NS - eps), P1);
  const r0 = P0[0] * P0[0] + P0[1] * P0[1], r1 = P1[0] * P1[0] + P1[1] * P1[1], n = b < 0.5 ? P0 : P1, rn = b < 0.5 ? r0 : r1, k = rn > 1e-40 ? Math.sqrt(((1 - b) * r0 + b * r1) / rn) : 0;
  out[0] = n[0] * k; out[1] = n[1] * k; return out;
}
/** The display scale of each plane: its peak |ψ|², smoothed along the flight (geometric mean over ±8 planes, never across G2), so the
 *  picture has no vertical bands from plane-to-plane jitter of the peak. Display only (the Physics page says so). */
export function smoothPeak(W) {
  if (W.peakS) return W.peakS;
  const P = W.peak.length, out = new Float32Array(P), half = Math.round((P - 1) / 2), R = 8, lg = Array.from(W.peak, v => Math.log(Math.max(1e-30, v)));
  for (let f = 0; f < P; f++) { const lo = f <= half ? 0 : half + 1, hi = f <= half ? half : P - 1; let sum = 0, n = 0; for (let k = Math.max(lo, f - R); k <= Math.min(hi, f + R); k++) { if (W.peak[k] > 0) { sum += lg[k]; n++; } } out[f] = n ? Math.exp(sum / n) : W.peak[f]; }
  return (W.peakS = out);
}
/** Σₙ|ψₙ|² of the openings' parts (fields.js openingParts) at (x, s ≥ ½), linear in x and between planes. */
function incAt(S, inc, x, s) {
  const u = Math.max(NS / 2, Math.min(NS, s * NS)), f = Math.min(NS - 1, Math.floor(u)), b = u - f, t = (x - S.x[0]) / S.dx, i = Math.floor(t), a = t - i;
  if (i < 0 || i >= S.N - 1 || !inc[f] || !inc[f + 1]) return 0;
  return (1 - b) * ((1 - a) * inc[f][i] + a * inc[f][i + 1]) + b * ((1 - a) * inc[f + 1][i] + a * inc[f + 1][i + 1]);
}
export const SMARGIN = Object.freeze({ top: 40, bottom: 96, left: 84, right: 10 });
export const PACKET_SIGMA = 0.045;   // rms length of the drawn packet along z, in units of the G1–G3 distance (illustrative)

/** The box of sentences under the stage (DOM text, drawn on the canvas in render mode): three lines on a wide stage, four on a
 *  narrow one, five on a phone, so that each sentence fits whole; it starts 36 px under the flight region (the strip and the scale line). */
export function statusBox(W, H) {
  const narrow = W < 560, lines = W >= 700 ? 3 : narrow ? 5 : 4, lh = narrow ? 17 : 19, h = lines * lh + 2, x = narrow ? 8 : SMARGIN.left;
  return { x, w: W - x - 10, lines, lh, h, top: H - 2 - h, font: `400 ${narrow ? 11.5 : 12.5}px Inter, sans-serif`, bold: `600 ${narrow ? 11.5 : 12.5}px Inter, sans-serif` };
}
export function storyGeometry(W, H, statusOnStage = true) {   // the sentences sit in the right column (statusOnStage false); render mode keeps them on the frame
  const narrow = W < 560, status = statusOnStage ? statusBox(W, H) : { ...statusBox(W, H), h: 0, top: H - 2 }, top = SMARGIN.top, bottom = status.top - 36, g1X = narrow ? 50 : SMARGIN.left, g3X = W - SMARGIN.right;   // a phone: narrower margins
  return { W, H, top, bottom, mid: (top + bottom) / 2, half: (bottom - top) / 2, g1X, g3X, sourceX: narrow ? 8 : 16, narrow, status, sX: s => g1X + (g3X - g1X) * s, sOf: x => (x - g1X) / (g3X - g1X) };
}

const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function rgba(hex, a) { const v = parseInt(hex.slice(1), 16); return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`; }

const GLOW = new Map();
/** Drop the cached glow sprites (their colours follow the theme). */
export function clearSprites() { GLOW.clear(); }
function glow(c, x, y, color, r, core, k) {
  const key = `${color}|${r}|${core}|${k}`;
  let sp = GLOW.get(key);
  if (!sp) {
    const n = Math.ceil(2 * r * k); sp = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
    const s = sp.getContext('2d'), m = n / 2, gr = s.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, rgba(color, 0.95)); gr.addColorStop(0.35, rgba(color, 0.55)); gr.addColorStop(1, rgba(color, 0));
    s.fillStyle = gr; s.fillRect(0, 0, n, n); s.fillStyle = '#ffffff'; s.beginPath(); s.arc(m, m, core * k, 0, 2 * Math.PI); s.fill();
    if (GLOW.size > 120) GLOW.clear(); GLOW.set(key, sp);
  }
  c.drawImage(sp, x - r, y - r, 2 * r, 2 * r);
}

/** The molecule's own carpet ρ(x, s) on the window (columns = planes), teal map with alpha: the wake behind its packet. */
export function carpetImage(S, W, shift, w, rows = 220, { grey = false, from = 0 } = {}) {
  const cv = document.createElement('canvas'); cv.width = NS + 1; cv.height = rows;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(NS + 1, rows), d = img.data;
  for (let f = Math.max(0, Math.floor(from * NS)); f <= NS; f++) {
    const re = W.re[f], im = W.im[f]; if (!re) continue;
    const pk = smoothPeak(W)[f] || 1e-30;
    for (let r = 0; r < rows; r++) {
      const x = w * (1 - 2 * (r + 0.5) / rows) - shift, t = (x - S.x[0]) / S.dx, i = Math.floor(t), a = t - i;
      if (i < 0 || i >= S.N - 1) continue;
      const rho = (1 - a) * (re[i] * re[i] + im[i] * im[i]) + a * (re[i + 1] * re[i + 1] + im[i + 1] * im[i + 1]), v = Math.min(1, (rho / pk) ** 0.6), o = 4 * (r * (NS + 1) + f), li = Math.round(v * 255) * 4;
      if (grey) { const g = 60 + 150 * v; d[o] = g; d[o + 1] = g + 6; d[o + 2] = g + 12; } else { d[o] = LUT[li]; d[o + 1] = LUT[li + 1]; d[o + 2] = LUT[li + 2]; }
      d[o + 3] = Math.min(255, 300 * v);
    }
  }
  ctx.putImageData(img, 0, 0); return cv;
}
/** The same from density planes (the reduced, unread-record density of the Orthodox view, rho-worker grid), each plane scaled to the
 *  pure wave's total probability and peak scale (ref: the molecule's wave planes), so a mixture is not brightened by its own peak. */
export function densityCarpet(grid, frames, shift, w, rows = 220, ref = null) {
  const P = frames.length, cv = document.createElement('canvas'); cv.width = P; cv.height = rows;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(P, rows), d = img.data;
  frames.forEach((rho, f) => {
    if (!rho) return; let pk = 1e-30, nn = 0; for (let i = 0; i < rho.length; i++) { pk = Math.max(pk, rho[i]); nn += rho[i]; }
    if (ref) { const s = f / (P - 1); pk = nn * grid.dx * atS(smoothPeak(ref), s) / Math.max(1e-30, atS(ref.norm, s)); }
    for (let r = 0; r < rows; r++) {
      const x = w * (1 - 2 * (r + 0.5) / rows) - shift, t = (x - grid.x[0]) / grid.dx, i = Math.floor(t), a = t - i;
      if (i < 0 || i >= grid.N - 1) continue;
      const v = Math.min(1, (((1 - a) * rho[i] + a * rho[i + 1]) / pk) ** 0.6), o = 4 * (r * P + f), g = 60 + 150 * v;
      d[o] = g; d[o + 1] = g + 6; d[o + 2] = g + 12; d[o + 3] = Math.min(255, 300 * v);
    }
  });
  ctx.putImageData(img, 0, 0); return cv;
}

export class StoryStage {
  constructor() { this.buf = null; this.rs = 0.5; }
  ensure(g, dpr) {
    const rs = Math.min(1, 0.5 * Math.max(1, dpr * 0.75)), W = Math.max(8, Math.round((g.g3X - g.sourceX) * rs)), H = Math.max(8, Math.round((g.bottom - g.top) * rs));
    if (!this.buf || this.buf.width !== W || this.buf.height !== H) {
      this.buf = Object.assign(document.createElement('canvas'), { width: W, height: H }); this.ctx = this.buf.getContext('2d');
      this.img = this.ctx.createImageData(W, H); this.acc = new Float32Array(W * H * 4); this.rs = rs; this.dirty = [0, 0];
      this.rowX = new Float64Array(H);
    }
  }

  /**
   * Paint the packet(s) into the buffer. waves: [{ W, shift, alpha, crest (0…1), sat (0…1), grey }], sc: centre plane of the packet.
   * Columns cover s ∈ [sc − 3.3σ, sc + 3.3σ] ∩ [s_src, 1]; for s < 0 the incoming narrow Gaussian (no grating yet, flat crests).
   */
  paint(g, St, waves) {
    const { buf, img, acc } = this, rs = this.rs, Wb = buf.width, Hb = buf.height, x0 = g.sourceX, Wf = g.g3X - g.g1X, sig = PACKET_SIGMA;
    const S = St.setup, w = St.w, kPx = St.ts.kPx, zc = St.sc * Wf;   // crest phase θ = k (z − z_c/2): crests move at half the packet speed
    acc.fill(0);
    const c0 = Math.max(0, Math.floor((g.sX(St.sc - 3.3 * sig) - x0) * rs)), c1 = Math.min(Wb - 1, Math.ceil((g.sX(Math.min(1, St.sc + 3.3 * sig)) - x0) * rs));
    const psi = [0, 0], inc = St.incoming, mode = St.colorMode, clp = St.collapse ? { hit: St.collapse.hit, K: St.collapse.K, w: Math.max(0.03, (1 - St.collapse.K) * w * 0.9) } : null;
    for (let r = 0; r < Hb; r++) this.rowX[r] = w * (1 - 2 * (r + 0.5) / Hb);
    for (const wv of waves) {
      const { W } = wv, crest = St.crests ? wv.crest : 0, red = wv.red;
      if (red && !red.peaks) red.peaks = [];
      // the reduced plane's scale: the same total probability as the pure wave at that plane, divided by the pure wave's peak
      const redPeak = f => { if (red.peaks[f] === undefined) { let nn = 0; for (const v of red.frames[f]) nn += v; const s = f / (red.frames.length - 1); red.peaks[f] = Math.max(1e-30, nn * red.grid.dx * atS(smoothPeak(W), s) / Math.max(1e-30, atS(W.norm, s))); } return red.peaks[f]; };
      for (let col = c0; col <= c1; col++) {
        const xpx = x0 + (col + 0.5) / rs, s = (xpx - g.g1X) / Wf;
        if (s > 1 || (wv.from !== undefined && s < wv.from)) continue;
        const env = Math.exp(-((s - St.sc) ** 2) / (2 * sig * sig)); if (env < 0.01) continue;
        const th = kPx * (s * Wf - zc / 2), ct = Math.cos(th), st = Math.sin(th);
        const pk = s < 0 ? 1 : Math.max(1e-30, atS(smoothPeak(W), s));
        // Orthodox after the first collision: the density is the reduced (unread-record) density, when the worker has it
        let rf = -1, rb = 0, rpk = 1;
        if (red && s >= wv.redFrom) { const u = s * (red.frames.length - 1), f = Math.min(red.frames.length - 2, Math.floor(u)); if (red.frames[f] && red.frames[f + 1]) { rf = f; rb = u - f; rpk = (1 - rb) * redPeak(f) + rb * redPeak(f + 1); } }
        for (let r = 0; r < Hb; r++) {
          let re, im, rho;
          if (s < 0) {   // before G1: the incoming narrow wave, a Gaussian of rms width σ₀ at the entry place, flat crests
            if (!inc) continue;
            const dx = this.rowX[r] - inc.c; rho = Math.exp(-dx * dx / (2 * inc.sig * inc.sig)); if (rho < 1e-4) continue; re = Math.sqrt(rho); im = 0;
          } else {
            psiDraw(S, W, this.rowX[r] - wv.shift, s, psi); re = psi[0]; im = psi[1]; rho = (re * re + im * im) / pk;
            if (rf >= 0) { const t = (this.rowX[r] - wv.shift - red.grid.x[0]) / red.grid.dx, i = Math.floor(t), a = t - i;
              rho = i < 0 || i >= red.grid.N - 1 ? 0 : ((1 - rb) * ((1 - a) * red.frames[rf][i] + a * red.frames[rf][i + 1]) + rb * ((1 - a) * red.frames[rf + 1][i] + a * red.frames[rf + 1][i + 1])) / rpk; }
            if (rho < 1e-5) continue;
          }
          const amp = Math.sqrt(re * re + im * im) || 1e-30, cphi = (re * ct - im * st) / amp;
          if (clp) { const d = (this.rowX[r] - clp.hit) / clp.w; rho *= Math.exp(-0.5 * d * d) * (1 + 2.5 * clp.K); }   // collapse: the wave contracts to the click
          let I = Math.min(1, rho ** 0.6), a, R, G, B; const o = 4 * (r * Wb + col);   // brightness from |ψ|; the packet's length only in the alpha (a soft Gaussian front and back)
          if (mode === 'phase' && s >= 0) {   // hue = phase of ψ against the carrier (crests), brightness |ψ|
            const ph = Math.atan2(re * st + im * ct, re * ct - im * st), h = 3 * (((Math.round(ph / (2 * Math.PI) * 256) % 256) + 256) % 256), v = Math.min(1, 0.15 + I * 1.1);
            R = PHASE[h] * v; G = PHASE[h + 1] * v; B = PHASE[h + 2] * v; a = Math.min(1, 1.6 * I) * env * wv.alpha;
          } else if (mode === 'interference' && wv.inc && s >= 0.5) {   // |ψ|² − Σₙ|ψₙ|², in units of the plane's peak
            const T = Math.max(-1, Math.min(1, ((re * re + im * im) / pk - incAt(S, wv.inc, this.rowX[r] - wv.shift, s) / pk) * 1.4)), k = Math.abs(T) ** 0.6, C = T > 0 ? WHITE : VIOLET;
            R = DARK[0] + (C[0] - DARK[0]) * k; G = DARK[1] + (C[1] - DARK[1]) * k; B = DARK[2] + (C[2] - DARK[2]) * k; a = Math.min(1, 0.25 * I + 1.4 * k * env) * wv.alpha;
          } else {
            I *= 1 - crest * 0.62 * (0.5 - 0.5 * cphi);
            const li = Math.round(Math.min(1, I * 1.15) * 255) * 4; a = Math.min(1, 1.5 * I) * env * wv.alpha; R = LUT[li]; G = LUT[li + 1]; B = LUT[li + 2];
          }
          if (wv.sat < 1) { const L = 0.3 * R + 0.59 * G + 0.11 * B, k = wv.sat, dim = 0.62 + 0.38 * k; R = (L + (R - L) * k) * dim; G = (L + (G - L) * k + 4 * (1 - k)) * dim; B = (L + (B - L) * k + 10 * (1 - k)) * dim; }
          acc[o] += R * a; acc[o + 1] += G * a; acc[o + 2] += B * a; acc[o + 3] += a;
        }
      }
    }
    const d = img.data, lo = Math.min(c0, this.dirty[0]), hi = Math.max(c1, this.dirty[1]);
    for (let r = 0; r < Hb; r++) for (let col = lo; col <= hi; col++) {
      const o = 4 * (r * Wb + col), a = acc[o + 3];
      if (a <= 0) { d[o + 3] = 0; continue; }
      const k = 1 / a; d[o] = acc[o] * k; d[o + 1] = acc[o + 1] * k; d[o + 2] = acc[o + 2] * k; d[o + 3] = Math.min(255, 255 * a);
    }
    this.ctx.putImageData(img, 0, 0, lo, 0, hi - lo + 1, Hb);
    this.dirty = [c0, c1];
  }

  /** A wake image (columns = planes) drawn from s0 to s1 with alpha(s) varying smoothly along the flight: the alpha is written into the
   *  image's own columns (on the CPU, so render mode gives the same pixels every time) and the stretched drawing interpolates it. */
  fadeWake(c, g, img, s0, s1, alpha) {
    const x0 = g.sX(s0), x1 = g.sX(s1), H = g.bottom - g.top, P = img.width, R = img.height; if (x1 - x0 < 1) return;
    const src = img.__px ??= img.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, P, R).data;
    const f0 = Math.max(0, Math.floor(s0 * (P - 1))), f1 = Math.min(P - 1, Math.ceil(s1 * (P - 1))), n = f1 - f0 + 1;
    const buf = this.fadeBuf ??= document.createElement('canvas'); if (buf.width !== n || buf.height !== R) { buf.width = n; buf.height = R; this.fadeData = null; }
    const o = buf.getContext('2d', { willReadFrequently: true }), im = this.fadeData ??= o.createImageData(n, R), d = im.data;
    const k = Array.from({ length: n }, (_, j) => Math.max(0, Math.min(1, alpha((f0 + j) / (P - 1)))));
    for (let r = 0; r < R; r++) for (let j = 0; j < n; j++) { const si = 4 * (r * P + f0 + j), di = 4 * (r * n + j); d[di] = src[si]; d[di + 1] = src[si + 1]; d[di + 2] = src[si + 2]; d[di + 3] = Math.round(src[si + 3] * k[j]); }
    o.putImageData(im, 0, 0);
    c.drawImage(buf, s0 * (P - 1) - f0, 0, Math.max(0.01, (s1 - s0) * (P - 1)), R, x0, g.top, x1 - x0, H);
  }

  /**
   * One frame. St: { setup, w, view, scale ('teaching' | 'lab'), ts (teachingScale), crests, sc, phase, mol, e, wake, wakeGrey,
   *   gas, gasOn, warp, collisionsSeen, gammaNow, collapseK, branchFlash, batch, labelsOn, incoming, orthoSat, red }
   */
  draw(c, g, St, labels, dpr) {
    const { setup: S, w } = St, y = x => g.mid - x / w * g.half, region = [g.g1X, g.top, g.g3X - g.g1X, g.bottom - g.top];
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineWidth = 1; c.setLineDash([]); c.lineCap = 'butt';
    c.fillStyle = COLORS.bg; c.fillRect(0, 0, g.W, g.H);
    labels.begin();
    this.ensure(g, dpr);
    const m = St.mol, e = St.e, sc = St.sc, k = Math.round(c.getTransform().a * 100) / 100;
    // the beam of many molecules (batches): the ensemble carpet
    if (St.carpetImg && St.trailsOn) { c.save(); c.globalAlpha = St.carpetAlpha; c.imageSmoothingEnabled = true; c.drawImage(St.carpetImg, ...region); c.restore(); }
    if (St.backdrop && (St.trailsOn || St.beamOn)) { c.save(); c.globalAlpha = St.beamOn ? 0.42 : St.backdropAlpha ?? 0.22; c.imageSmoothingEnabled = true; c.drawImage(St.backdrop, ...region); c.restore(); }   // the average of many molecules
    if (St.pastWakes?.length && St.trailsOn) {   // the wakes of the last molecules, fading: the stage keeps the waves that crossed it
      c.save(); c.imageSmoothingEnabled = true;
      St.pastWakes.slice(0, 2).forEach((pw, i) => { const k = [0.16, 0.07][i] * (i === 0 && St.phase === 'landed' ? 1 - St.fade : 1);   // the last two molecules' waves, faint
        for (const seg of pw.segs ?? [{ img: pw.img, s0: 0, s1: 1 }]) { if (!seg.img || seg.s1 <= seg.s0) continue; this.fadeWake(c, g, seg.img, seg.s0, seg.s1, s => k * Math.min(1, seg.s1 > 0.999 ? 1 : (seg.s1 - s) / 0.06, seg.s0 < 0.001 ? 1 : (s - seg.s0) / 0.06)); } });   // a segment's ends taper (no hard edge)
      c.restore();
    }
    if (St.gasOn) St.gas.draw(c, g, St.view);
    if (m && St.view === 'pilot' && St.ensemble) this.ensemblePaths(c, g, St, y);
    if (m && St.phase !== 'none') {
      // the wake: where this molecule's wave has been, fading behind the packet
      const wakeS = Math.min(1, sc - 1.2 * PACKET_SIGMA);
      if (St.wake && sc > 0 && St.trailsOn) {   // 2.3.2: the wake is off unless Display → Wave trails; the wave is drawn as a packet
        c.save(); c.imageSmoothingEnabled = true;
        const sEnd = Math.min(1, sc), fade = s => (0.06 + 0.3 * (s / sEnd) ** 2) * (1 - Math.exp(-((s - sc) ** 2) / (2 * (1.1 * PACKET_SIGMA) ** 2))) * St.fade;   // fades out under the packet: no edge
        for (const seg of St.wakeSegments || [{ img: St.wake, s0: 0, s1: 1 }]) { const s1 = Math.min(seg.s1, sEnd); if (s1 > seg.s0) this.fadeWake(c, g, seg.img, seg.s0, s1, fade); }   // one smooth fade: no seams
        for (const sw of St.sibWakes || []) { if (wakeS <= sw.s) continue; const P = sw.img.width; c.globalAlpha = 0.07 * St.fade; c.drawImage(sw.img, sw.s * (P - 1), 0, (wakeS - sw.s) * (P - 1), sw.img.height, g.sX(sw.s), g.top, g.sX(wakeS) - g.sX(sw.s), g.bottom - g.top); }
        c.restore();
      }
      if (St.phase !== 'landed' || St.fade > 0) {
        this.paint(g, St, St.waves);
        if ((St.nCol > 0 || OPT.probe !== '#ffffff') && (OPT.byCollisions || !St.nCol)) { const x = this.ctx; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.45; x.fillStyle = collisionColor(St.nCol); x.fillRect(0, 0, this.buf.width, this.buf.height); x.restore(); }   // 2.3.2: the packet takes the colour of its number of collisions
        c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = St.phase === 'landed' ? St.fade : 1;
        c.beginPath(); c.rect(g.sourceX, g.top, (St.stoppedAtG2 && St.view === 'orthodox' ? g.sX(0.5) : g.g3X) - g.sourceX, g.bottom - g.top); c.clip();   // Orthodox: once G2 has absorbed the molecule, no wave beyond G2
        c.drawImage(this.buf, g.sourceX, g.top, g.g3X - g.sourceX, g.bottom - g.top); c.restore();
      }
    }
    this.apparatus(c, g, St, y);
    if (m) this.collision(c, g, St, y, k);
    if (m && St.stoppedAtG2) {   // 2.2.2: G2 absorbed this molecule on a bar: a mark where, and no wave beyond G2
      const px = g.sX(0.5), py = y(m.track.Xg + St.e.shift), col = document.body.classList.contains('qontic-light') ? '#b3261e' : '#ff8a7a';
      c.strokeStyle = col; c.lineWidth = 2.2; c.beginPath(); c.moveTo(px - 6, py - 6); c.lineTo(px + 6, py + 6); c.moveTo(px - 6, py + 6); c.lineTo(px + 6, py - 6); c.stroke();
      c.beginPath(); c.arc(px, py, 11, 0, 2 * Math.PI); c.lineWidth = 1.2; c.stroke();
      c.font = '600 12px Inter, sans-serif'; c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('stopped by G2', px + 16, py);
    }
    if (m && St.view === 'pilot' && St.arrows) this.arrows(c, g, St, y);
    if (m && St.view === 'pilot') this.pilot(c, g, St, y, k);
    if (m && St.view === 'pilot' && St.zoomData) this.zoom(c, g, St, labels);
    if (m && St.view === 'mw') this.stoppedBranch(c, g, St, y);
    if (St.batch?.length) this.batch(c, g, St, y, k);
    if (St.slabs?.length) {   // many molecules at once (Orthodox, Many Worlds): each one's wave at its front, a soft packet (its |ψ|² across, a Gaussian along z)
      const R = 120, Z = 24, sp = this.slabSprite ??= document.createElement('canvas'); sp.width = Z; sp.height = R;
      const sc = sp.getContext('2d'), img = this.slabImg ??= sc.createImageData(Z, R), zg = this.slabZ ??= Float32Array.from({ length: Z }, (_, z) => Math.exp(-0.5 * ((z + 0.5 - Z / 2) / (Z / 6)) ** 2));
      const H = g.bottom - g.top, zw = Math.max(16, 2.4 * PACKET_SIGMA * (g.g3X - g.g1X));   // ±3 σ of the sprite across zw
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalAlpha = St.view === 'pilot' ? 0.45 : 0.75;
      if (St.inFlight > St.slabs.length || St.unseen) {   // 2.4.0: say that only a few waves are drawn
        const k = St.slabs.length, t = `the wave${k === 1 ? '' : 's'} of ${k} molecule${k === 1 ? '' : 's'} shown; ${St.unseen ? 'many more' : St.inFlight} in flight`; c.save(); c.globalAlpha = 1; c.font = '400 12px Inter, sans-serif'; const tw = c.measureText(t).width;
        c.fillStyle = 'rgba(7,19,29,0.75)'; c.fillRect(g.g1X + 6, g.bottom - 24, tw + 12, 18); c.fillStyle = '#dbe8ef'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, g.g1X + 12, g.bottom - 15); c.restore(); }
      for (const sl of St.slabs) {
        const d = img.data, tint = sl.n > 0 || OPT.probe !== '#ffffff' ? hexToRgb(collisionColor(sl.n)).map(v => Math.round(255 * v)) : [150, 235, 220];   // the packet takes the colour of its number of collisions
        for (let r = 0; r < R; r++) { const v = sl.col[r], a = v < 0.03 ? 0 : Math.min(1, Math.sqrt(v)); for (let z = 0; z < Z; z++) { const o = 4 * (r * Z + z); d[o] = tint[0]; d[o + 1] = tint[1]; d[o + 2] = tint[2]; d[o + 3] = 255 * a * zg[z]; } }
        sc.putImageData(img, 0, 0);
        c.drawImage(sp, g.sX(sl.s) - zw / 2, g.top, zw, H);
      }
      c.restore();
    }
    if (m && St.view === 'orthodox' && St.collapseK !== null && e?.hit !== null) {   // collapse: only at the screen
      const K = smooth(St.collapseK), py = y(e.hit), spread = (1 - K) * g.half * 0.8, x = g.g3X - 2;
      c.strokeStyle = `rgba(255,255,255,${0.85 * (1 - 0.5 * K)})`; c.lineWidth = 3; c.beginPath(); c.moveTo(x, Math.max(g.top, py - spread)); c.lineTo(x, Math.min(g.bottom, py + spread)); c.stroke();
      glow(c, x, py, '#ffffff', 8 + 16 * K, 2.5 + 1.5 * K, k);
    }
    if (St.branchFlash) {   // Many Worlds at the screen: every screen bin is an outcome in its own branch (bar: its Born weight)
      const F = St.branchFlash, K = F.p.length, top = Math.max(...F.p) || 1, fade = Math.min(1, F.left / 0.8);
      for (let b = 0; b < K; b++) {
        const y0 = y(-w + 2 * w * (b + 1) / K) + 1, y1 = y(-w + 2 * w * b / K) - 1, len = 4 + 46 * F.p[b] / top;
        c.globalAlpha = fade * (b === F.hit ? 1 : 0.2 + 0.45 * F.p[b] / top); c.fillStyle = b === F.hit ? '#ffffff' : '#8fe0d0';
        c.fillRect(g.g3X - 3 - len, y0, len, Math.max(1, y1 - y0));
      }
      c.globalAlpha = 1;
    }
    if (St.hook > 0) {   // the first seconds: one line that says what this is
      const a = Math.min(1, St.hook), cx = (g.g1X + g.g3X) / 2, yy = g.top + (g.bottom - g.top) * 0.16;
      c.save(); c.globalAlpha = a; c.textAlign = 'center'; c.textBaseline = 'middle';
      const avail = g.g3X - g.g1X - 24, sz = Math.max(12, Math.min(18, 18 * avail / 640)), wrapT = (t, f) => { c.font = f; const out = []; let ln = ''; for (const wd of t.split(' ')) { const x = ln ? ln + ' ' + wd : wd; if (c.measureText(x).width > avail - 20 && ln) { out.push(ln); ln = wd; } else ln = x; } out.push(ln); return out; };
      const f1 = `600 ${sz}px Inter, sans-serif`, f2 = `400 ${sz - 2}px Inter, sans-serif`;   // fitted to the stage; wrapped rather than cut
      const l1 = wrapT('Big molecules, sent one at a time through three gratings, make fringes.', f1), l2 = wrapT('A thin gas strikes them, and the fringes fade. Watch one.', f2), lh = sz + 5;
      c.font = f1; let wd = Math.max(...l1.map(t => c.measureText(t).width)); c.font = f2; wd = Math.max(wd, ...l2.map(t => c.measureText(t).width)) + 28;
      const hh = (l1.length + l2.length) * lh + 12; c.fillStyle = 'rgba(7,19,29,0.82)'; c.fillRect(cx - wd / 2, yy - 18, wd, hh);
      let y0 = yy - 18 + 6 + lh / 2; c.font = f1; c.fillStyle = '#ffffff'; for (const t of l1) { c.fillText(t, cx, y0); y0 += lh; }
      c.font = f2; c.fillStyle = '#c7dbe5'; for (const t of l2) { c.fillText(t, cx, y0); y0 += lh; } c.restore();
    }
    this.strip(c, g, St);
    this.labelsFor(c, g, St, labels, y);
    labels.end(c, { x: 0, y: 0, w: g.W, h: g.H });
  }

  apparatus(c, g, St, y) {
    const { setup: S, w } = St, m = St.mol;
    for (const [s, open] of [[0, S.slit], [0.5, S.g2]]) {
      const X = g.sX(s), n0 = Math.floor(-w / S.d) - 1, n1 = Math.ceil(w / S.d) + 1;
      c.fillStyle = '#8fa3af';
      for (let n = n0; n <= n1; n++) {
        const a = y(n * S.d + open / 2), b = y((n + 1) * S.d - open / 2), top = Math.max(g.top, Math.min(a, b)), bot = Math.min(g.bottom, Math.max(a, b));
        if (bot > top) c.fillRect(X - 2, top, 4, bot - top);
      }
    }
    // G3 plane: the screen
    c.fillStyle = '#16303f'; c.fillRect(g.g3X - 2, g.top, 4, g.bottom - g.top);
    c.strokeStyle = '#3b5d70'; c.lineWidth = 1; c.beginPath(); c.moveTo(g.g3X - 2.5, g.top); c.lineTo(g.g3X - 2.5, g.bottom); c.stroke();
    // the source: an oven of C₇₀ on the axis, with the molecule leaving it
    const sx = g.sourceX, my = g.mid;
    c.fillStyle = '#1d3a4a'; c.strokeStyle = '#4c7488'; c.lineWidth = 1.2;
    c.beginPath(); c.roundRect?.(sx - 8, my - 16, 22, 32, 4); if (!c.roundRect) c.rect(sx - 8, my - 16, 22, 32); c.fill(); c.stroke();
    c.fillStyle = '#e9733d'; c.globalAlpha = 0.5; c.fillRect(sx - 4, my + 9, 14, 3); c.globalAlpha = 1;
    if (m && St.sc < -0.09) {   // the molecule on its way to G1, as a small ball (a fullerene) until its wave is drawn
      const s = St.sc, x = g.sX(s);
      if (x > sx + 14) { const yy = y(St.incoming.c); c.strokeStyle = '#cfe9f2'; c.lineWidth = 1; c.beginPath(); c.arc(x, yy, 3.2, 0, 2 * Math.PI); c.stroke(); }
    }
    // the slit the molecule enters
    if (m && St.e) { const xin = St.incoming.c, a = y(Math.round(xin / S.d) * S.d + S.slit / 2), b = y(Math.round(xin / S.d) * S.d - S.slit / 2);
      if (a > g.top && b < g.bottom) { c.strokeStyle = 'rgba(207,233,242,0.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(g.g1X - 6, a); c.lineTo(g.g1X + 6, a); c.moveTo(g.g1X - 6, b); c.lineTo(g.g1X + 6, b); c.stroke(); } }
  }

  /** The followed molecule's collisions: the striking atom, the two paths, the record packets; and the kicks already passed. */
  collision(c, g, St, y, k) {
    const m = St.mol, sc = St.sc, Wf = g.g3X - g.g1X;
    for (const [j, col] of m.collisions.entries()) {
      const age = sc - col.s; if (age < -0.12 || age > 0.16) continue;
      const X = St.colX[j], px = g.sX(col.s), py = y(X), dir = St.atomDir[j], speed = (St.atomSpeeds?.[j] ?? St.atomSpeed) * Wf;   // px per unit s
      // the striking atom (amber), on a straight line through the collision point at the collision time; it barely changes course
      const ax = px + dir[0] * speed * age, ay = py + dir[1] * speed * age, before = age < 0;
      if (!before && St.steer?.[j] !== undefined && St.gas?.hidden) St.gas.hidden.add(St.steer[j]);   // from the strike on it is drawn here, in the colour of a molecule that has struck
      c.save(); c.beginPath(); c.rect(g.g1X, g.top, g.g3X - g.g1X, g.bottom - g.top); c.clip();   // its track, short and inside the stage
      // 2.4.4: no track line for the gas molecule at all: a line through the stage read as a course drawn in advance
      c.restore();
      // 2.4.1: nothing marks the gas molecule that will strike before it strikes (the stage does not know the future); it appears, struck, at the collision
      if (false && before && St.gasOn && St.gas) { c.save(); c.globalAlpha = Math.min(1, (St.gas.alpha ?? 0.55) / 0.55); St.gas.wavelet(c, ax, ay, dir[0], dir[1], c.getTransform(), OPT.gas === '#f0a24a' ? null : hexToRgb(OPT.gas).map(v => Math.round(255 * v))); c.restore();
        if (St.view === 'pilot') { c.fillStyle = 'rgba(255,214,160,0.9)'; c.beginPath(); c.arc(ax, ay, 1.1, 0, 2 * Math.PI); c.fill(); } }   // before the strike it looks like any other gas molecule
      else {
        // after: the atom's state is two packets, one per path, whose overlap is η (computed); drawn as two discs of radius ρ
        // whose centres are δ apart with exp(−δ²/(8ρ²·0.35)) ≈ η, clipped at full separation
        const rB = 9, eta = col.eta, sep = Math.min(4.2 * rB, rB * Math.sqrt(Math.max(0, 8 * 0.35 * Math.log(1 / Math.max(eta, 1e-9))))), fade = Math.max(0, 1 - age / 0.16);
        const nx = -dir[1], ny = dir[0];
        if (St.pathsOn) { c.globalAlpha = 0.85 * fade;   // with the two paths shown: its state as two packets, one per path
          glow(c, ax + nx * sep / 2, ay + ny * sep / 2, COLORS.pathA, rB + 3, 0, k); glow(c, ax - nx * sep / 2, ay - ny * sep / 2, COLORS.pathB, rB + 3, 0, k); c.globalAlpha = 1; }
        else if (St.gas && ax > g.g1X && ax < g.g3X && ay > g.top && ay < g.bottom) { const h = hexToRgb(gasStruckColor()).map(v => Math.round(255 * v)), f2 = Math.max(0, Math.min(1, (0.16 - age) / 0.05));   // 2.3.1: the gas molecule that has struck flies on in its own colour, carrying the record
          // 2.7.1: the gas molecule that struck: a dot like the others, larger and in its own colour, with a soft halo
          // 2.11.0: with a short tail behind it, towards the place of the strike it is leaving (never drawn before the strike)
          c.save(); c.globalAlpha = f2; c.fillStyle = gasStruckColor(); c.beginPath(); c.arc(ax, ay, 3.5, 0, 2 * Math.PI); c.fill(); c.globalAlpha = 0.3 * f2; c.beginPath(); c.arc(ax, ay, 8, 0, 2 * Math.PI); c.fill();
          { const L = Math.min(46, Math.hypot(ax - px, ay - py)); if (L > 4) { const tx = ax - dir[0] * L, ty = ay - dir[1] * L, gr = c.createLinearGradient(ax, ay, tx, ty); const [r0, g0, b0] = hexToRgb(gasStruckColor()).map(v => Math.round(255 * v)); gr.addColorStop(0, `rgba(${r0},${g0},${b0},${0.8 * f2})`); gr.addColorStop(1, `rgba(${r0},${g0},${b0},0)`); c.globalAlpha = 1; c.strokeStyle = gr; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(tx, ty); c.stroke(); } }
          c.restore(); }
        // 2.6.1: the label stands still at the place of the strike (it used to ride on the departing gas molecule and could not be read)
        if (age < 0.12 && px > g.g1X + 60 && px < g.g3X - 60) St.recordLabel = [px, Math.max(g.top + 14, py - 18)];
      }
      // the two paths that make one fringe: they leave one G1 point, pass two G2 openings ξ apart and meet again at G3
      const show = age < 0 ? 0 : Math.max(0, 1 - age / 0.12);   // the two paths light up at the strike, not before
      if (show > 0 && St.pathsOn) {   // 2.3.0: off unless Display → Two paths at a collision
        const xi = m.xi, x0 = X, pts = s => [g.sX(s), y(x0 + xi / 2 * gPath(s)), y(x0 - xi / 2 * gPath(s))];
        c.globalAlpha = 0.75 * show; c.lineWidth = 2;
        for (const [color, idx] of [[COLORS.pathA, 1], [COLORS.pathB, 2]]) { c.strokeStyle = color; c.beginPath(); for (const s of [0, 0.5, 1]) { const p = pts(s); if (s === 0) c.moveTo(p[0], p[idx]); else c.lineTo(p[0], p[idx]); } c.stroke(); }
        const p = pts(col.s); c.fillStyle = COLORS.pathA; c.beginPath(); c.arc(p[0], p[1], 3, 0, 2 * Math.PI); c.fill(); c.fillStyle = COLORS.pathB; c.beginPath(); c.arc(p[0], p[2], 3, 0, 2 * Math.PI); c.fill();
        c.globalAlpha = 1;
      }
    }
    for (const [j, col] of m.collisions.entries()) if (col.s <= sc && Math.abs(St.colX[j]) < St.w) {   // a passed collision: an amber mark
      c.strokeStyle = collisionMarkColor(j + 1); c.lineWidth = 2; c.beginPath(); c.arc(g.sX(col.s), y(St.colX[j]), 5, 0, 2 * Math.PI); c.stroke();   // 2.3.1: the colour the molecule takes from here on, never the gas colour
    }
  }

  /** Pilot Wave: the whole paths of the possible positions (each the equal-quantile rule in the molecule's wave), up to the packet. */
  ensemblePaths(c, g, St, y) {
    const E = St.ensemble, n = Math.round(Math.max(0, Math.min(1, St.sc)) * NS); if (n < 2) return;
    c.save(); c.beginPath(); c.rect(g.g1X, g.top, g.g3X - g.g1X, g.bottom - g.top); c.clip(); c.strokeStyle = 'rgba(205,245,238,0.22)'; c.lineWidth = 0.8; c.beginPath();
    for (const [j, X] of E.paths.entries()) for (let f = 0; f <= (E.alive[j] ? n : Math.min(n, NS / 2)); f++) { const px = g.sX(f / NS), py = y(X[f] + E.shift); if (f) c.lineTo(px, py); else c.moveTo(px, py); }
    c.stroke(); c.restore();
  }
  /** Pilot Wave: what the wave does to the paths, as short sideways arrows inside the packet: the sideways velocity dX/ds = 2D Im(ψ*∂ψ)/|ψ|²
   *  minus that of the straight ray from the particle's G1 slit (a free spread has none), drawn as the sideways drift over 5 % of the flight,
   *  exaggerated ×gain (stated on the stage). */
  arrows(c, g, St, y) {
    const A = St.arrows, Wf = g.g3X - g.g1X, pxPerUm = g.half / St.w, gain = St.arrowGain ?? 1;
    c.save(); c.beginPath(); c.rect(g.g1X, g.top, Wf, g.bottom - g.top); c.clip(); c.lineWidth = 2.2;
    for (const col of A) {
      const px = g.sX(col.s);
      for (const [X, u, k] of col.pts) {
        const py = y(X), dy = Math.max(-26, Math.min(26, -u * 0.05 * pxPerUm * gain));
        c.globalAlpha = 0.3 + 0.7 * k; c.fillStyle = c.strokeStyle = 'rgba(232,250,255,0.95)';
        c.fillRect(px - 1, py - 1, 2, 2); if (Math.abs(dy) < 2) continue;
        const sg = Math.sign(dy); c.beginPath(); c.moveTo(px, py); c.lineTo(px, py + dy); c.stroke();
        c.beginPath(); c.moveTo(px, py + dy); c.lineTo(px - 3.6, py + dy - 5 * sg); c.lineTo(px + 3.6, py + dy - 5 * sg); c.fill();
      }
    }
    c.restore();
  }
  /** Pilot Wave: a magnified window on the last part of the flight (sideways ×mag around the particle's landing place): |ψ|² with the
   *  whole paths of the possible positions, which bend into the bright fringes and cross the dark ones quickly (Sanz and Miret-Artés 2007). */
  zoom(c, g, St, labels) {
    const m = St.mol, st = St.zoomData; if (!st || !m.track.alive) return;
    const Wf = g.g3X - g.g1X, Hf = g.bottom - g.top, bw = Math.round(Math.min(0.4 * Wf, 330)), bh = Math.round(Math.min(0.46 * Hf, 220)), bx = g.g1X + 10;
    const yTrail = g.mid - (atS(m.track.X, 0.25) + St.e.shift) / St.w * g.half, by = yTrail > g.mid ? g.top + 10 : g.bottom - bh - 24;   // the half of the G1–G2 region the particle's trail is not in
    const { s0, x0, x1, img } = st, sX = s => bx + (s - s0) / (1 - s0) * bw, xY = X => by + bh * (x1 - X) / (x1 - x0), sc = Math.min(1, St.sc);
    c.save(); c.globalAlpha = St.zoomAlpha ?? 1;
    c.fillStyle = 'rgba(7,19,29,0.94)'; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2); c.imageSmoothingEnabled = true; c.drawImage(img, bx, by, bw, bh);
    c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
    const cl = m.cloud, f0 = Math.ceil(s0 * NS), f1 = Math.floor(sc * NS), line = T => { c.beginPath(); for (let f = f0; f <= f1; f++) { const px = sX(f / NS), py = xY(T[f]); if (f > f0) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke(); };
    if (f1 > f0) {
      c.strokeStyle = 'rgba(215,250,246,0.42)'; c.lineWidth = 1; for (let j = 0; j < cl.n; j++) if (cl.alive[j]) line(cl.X[j]);
      c.strokeStyle = 'rgba(7,19,29,0.9)'; c.lineWidth = 4.5; line(m.track.X); c.strokeStyle = '#ffffff'; c.lineWidth = 2; line(m.track.X);
      const px = sX(sc), py = xY(atS(m.track.X, sc)); c.fillStyle = 'rgba(7,19,29,0.9)'; c.beginPath(); c.arc(px, py, 5.5, 0, 2 * Math.PI); c.fill(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(px, py, 3.4, 0, 2 * Math.PI); c.fill();
    }
    c.restore();
    c.save(); c.globalAlpha = St.zoomAlpha ?? 1; c.strokeStyle = '#8fb6c8'; c.lineWidth = 1; c.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1); c.restore();
    labels.add('zoom', `last part, magnified ×${st.mag} sideways`, bx + 4, by + bh + 10, { priority: 75, color: COLORS.text, offsets: [[0, 0]] });
    c.save(); c.globalAlpha = St.zoomAlpha ?? 1; c.font = '600 12px Inter, sans-serif'; c.textBaseline = 'top'; const tt = 'paths bend into bright fringes', tw = c.measureText(tt).width; c.fillStyle = 'rgba(7,19,29,0.8)'; c.fillRect(bx + 3, by + 3, tw + 8, 17); c.fillStyle = '#ffffff'; c.fillText(tt, bx + 7, by + 5); c.restore();
  }
  /** Many Worlds at G2: the branch in which the bars stopped the molecule (grey, its Born weight), fading as the passed branch flies on. */
  stoppedBranch(c, g, St, y) {
    const sb = St.stopped; if (!sb || St.sc < 0.5 || St.sc > 0.68) return;
    const k = Math.max(0, 1 - (St.sc - 0.5) / 0.18), x = g.sX(0.5), H = g.bottom - g.top, rows = sb.col.length;
    c.save(); c.globalAlpha = 0.85 * k;
    for (let r = 0; r < rows; r++) { const v = sb.col[r]; if (v < 0.04) continue; c.fillStyle = `rgba(170,184,192,${Math.min(1, v)})`; c.fillRect(x - 7, g.top + H * r / rows, 6, H / rows + 0.5); }
    c.globalAlpha = k; c.font = '600 12px Inter, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'bottom'; const tl = `branch stopped by G2: ${Math.round(100 * sb.weight)} %`, tw = c.measureText(tl).width;
    c.globalAlpha = Math.min(1, 2 * k); c.fillStyle = 'rgba(7,19,29,0.92)'; c.fillRect(x - 14 - tw, g.bottom - 23, tw + 8, 18); c.fillStyle = '#ffffff'; c.fillText(tl, x - 10, g.bottom - 6); c.restore();   // on a dark box: readable over the grating and the gas
  }

  pilot(c, g, St, y, k) {
    const m = St.mol, e = St.e, sc = Math.min(1, St.sc), cl = m.cloud, shift = e.shift, sig = PACKET_SIGMA;
    c.save(); c.beginPath(); c.rect(g.sourceX, g.top, g.g3X - g.sourceX + 1, g.bottom - g.top); c.clip();
    if (St.cloudOn && St.phase !== 'landed') {   // possible positions: each at its own place inside the packet, each guided by the same wave
      for (let j = 0; j < cl.n; j++) {
        const s = St.sc + cl.dz[j] * sig; if (s < 0) continue;
        const sj = Math.min(1, s), stopped = !cl.alive[j] && sj >= 0.5, X = atS(cl.X[j], sj) + shift;
        if (Math.abs(X) > St.w) continue;
        c.fillStyle = stopped ? 'rgba(255,255,255,0.22)' : 'rgba(215,250,246,0.92)';
        c.fillRect(g.sX(sj) - 1.4, y(X) - 1.4, 2.8, 2.8);
      }
    }
    // the vacuum twin: same start, same G2 draw, no kicks (dashed, hollow); the particle: white, with its path
    const path = (T, s1, alive, Xg) => { c.beginPath(); const n = Math.round(Math.min(1, s1) * NS); for (let f = 0; f <= n; f++) { const s = f / NS, X = (!alive && s >= 0.5 ? Xg : T[f]) + shift; if (f) c.lineTo(g.sX(s), y(X)); else c.moveTo(g.sX(s), y(X)); } c.stroke(); };
    if (St.sc > 0) {
      const diverged = m.collisions.length && sc > m.collisions[0].s;
      if (St.twinOn && diverged) { c.strokeStyle = 'rgba(255,255,255,0.45)'; c.setLineDash([4, 4]); c.lineWidth = 1.2; path(m.twin.X, m.twin.alive ? sc : Math.min(sc, 0.5), m.twin.alive, m.twin.Xg); c.setLineDash([]);
        const Xt = (!m.twin.alive && sc >= 0.5 ? m.twin.Xg : atS(m.twin.X, sc)) + shift; c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2; c.beginPath(); c.arc(g.sX(m.twin.alive ? sc : Math.min(sc, 0.5)), y(Xt), 6.5, 0, 2 * Math.PI); c.stroke(); }   // 2.4.1: a twin that G2 stops stays on its bar
      c.strokeStyle = 'rgba(7,19,29,0.85)'; c.lineWidth = 5; path(m.track.X, sc, m.track.alive, m.track.Xg);   // a dark halo, so the particle's own path stands above the two coloured path lines
      { const cuts = [0, ...m.collisions.map(q => q.s).filter(q => q < sc), sc]; c.lineWidth = 2;   // 2.3.1: the path changes colour at each collision
        for (let i = 0; i + 1 < cuts.length; i++) { c.strokeStyle = collisionColor(i); c.beginPath(); const f0 = Math.floor(cuts[i] * NS), f1 = Math.round(Math.min(1, cuts[i + 1]) * NS);
          for (let f = f0; f <= f1; f++) { const s = f / NS, X = (!m.track.alive && s >= 0.5 ? m.track.Xg : m.track.X[f]) + shift; if (f > f0) c.lineTo(g.sX(s), y(X)); else c.moveTo(g.sX(s), y(X)); } c.stroke(); } }
      const X = (!m.track.alive && sc >= 0.5 ? m.track.Xg : atS(m.track.X, sc)) + shift;
      c.fillStyle = 'rgba(7,19,29,0.85)'; c.beginPath(); c.arc(g.sX(sc), y(X), 7, 0, 2 * Math.PI); c.fill();
      glow(c, g.sX(sc), y(X), collisionColor(m.collisions.filter(q => q.s <= sc).length), 11, 3, k);
    }
    c.restore();
  }

  /** Many molecules at once (Pilot Wave): each a white dot with its path; its vacuum twin a hollow ring with a dashed path. */
  batch(c, g, St, y, k) {
    c.save(); c.beginPath(); c.rect(g.g1X, g.top, g.g3X - g.g1X + 1, g.bottom - g.top); c.clip();
    for (const p of St.batch) {
      if (p.stopped) { c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1; this.poly(c, g, y, p.trail); const [s, X] = p.trail.at(-1), u = g.sX(s), v = y(X); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.beginPath(); c.moveTo(u - 3, v - 3); c.lineTo(u + 3, v + 3); c.moveTo(u + 3, v - 3); c.lineTo(u - 3, v + 3); c.stroke(); continue; }   // stopped by G2: a white cross
      if (St.view === 'pilot' && p.twin) { c.strokeStyle = 'rgba(255,255,255,0.28)'; c.setLineDash([3, 4]); c.lineWidth = 1; this.poly(c, g, y, p.twin); c.setLineDash([]); const t = p.twin.at(-1); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(g.sX(t[0]), y(t[1]), 3.2, 0, 2 * Math.PI); c.stroke(); }
      c.strokeStyle = rgba(collisionColor(p.n ?? (p.struck ? 1 : 0)), p.struck ? 0.6 : 0.4); c.lineWidth = 1.1; this.poly(c, g, y, p.trail);
      const [s, X] = p.trail.at(-1); glow(c, g.sX(s), y(X), collisionColor(p.n ?? (p.struck ? 1 : 0)), 6, 1.6, k);
    }
    c.restore();
  }
  poly(c, g, y, tr) { if (!tr?.length) return; c.beginPath(); tr.forEach(([s, X], i) => (i ? c.lineTo(g.sX(s), y(X)) : c.moveTo(g.sX(s), y(X)))); c.stroke(); }

  /** Below the flight region: the record of this molecule along z — amber ticks at its collisions and the path coherence γ(s). */
  strip(c, g, St) {
    const m = St.mol, y0 = g.bottom + 6, h = 10; if (!m) return;
    c.fillStyle = '#0b1d29'; c.fillRect(g.g1X, y0, g.g3X - g.g1X, h);
    const sc = Math.min(1, St.sc); if (sc <= 0) return;
    c.strokeStyle = 'rgba(227,242,248,0.85)'; c.lineWidth = 1.5; c.beginPath(); let gam = 1; c.moveTo(g.g1X, y0 + 1.5);
    for (const col of m.collisions) { if (col.s > sc) break; c.lineTo(g.sX(col.s), y0 + 1.5 + (1 - gam) * (h - 3)); gam = col.gamma; c.lineTo(g.sX(col.s), y0 + 1.5 + (1 - gam) * (h - 3)); }
    c.lineTo(g.sX(sc), y0 + 1.5 + (1 - gam) * (h - 3)); c.stroke();
    for (const [j, col] of m.collisions.entries()) if (col.s <= sc) { c.fillStyle = collisionMarkColor(j + 1); c.fillRect(g.sX(col.s) - 1.5, y0 - 3, 3, h + 6); }
  }

  labelsFor(c, g, St, labels, y) {
    const L = (id, text, x, yy, o) => labels.add(id, text, x, yy, o), head = { priority: 100, color: COLORS.text, weight: 600, size: 13, offsets: [[0, 0]] };
    // 2.7.3: the gratings by name and job (students did not know what G stood for, or why there are three); short names on a narrow stage
    const wide = g.g3X - g.g1X >= 560;
    L('g1', wide ? 'Grating 1 · prepares the beam' : 'G1', wide ? g.sX(0) - 8 : g.sX(0), g.top - 9, { ...head, align: wide ? 'left' : 'center' });
    L('g2', wide ? 'Grating 2 · the slits' : 'G2', g.sX(0.5), g.top - 9, { ...head, align: 'center' });
    L('g3', wide ? 'Grating 3 + screen' : 'G3 · screen', g.g3X, g.top - 9, { ...head, align: 'right' });
    L('src', 'C₇₀', g.sourceX + 3, g.mid - 30, { priority: 95, align: 'center', color: COLORS.text, weight: 600, size: 13, offsets: [[0, 0]] });
    const ts = St.ts, teach = St.scale === 'teaching';
    L('scale', teach ? (ts.c > 0.97 ? (document.body.dataset.qonticLevel === 'basic' || !document.body.dataset.qonticLevel ? 'scaled model' : 'scaled model, same Talbot ratio λL/d²') : `scaled model, height ÷${(1 / ts.c).toFixed(1)}`) : `z÷${Math.round(ts.zFactor).toLocaleString('en-US')} · λ ${(St.setup.lam * 1e6).toFixed(1)} pm`, (g.g1X + g.g3X) / 2, g.bottom + 27, { priority: 60, align: 'center', color: COLORS.dim, offsets: [[0, 0]] });
    if (St.arrows?.length && St.arrowGain) L('arrows', `sideways guidance ×${St.arrowGain}`, g.g3X - 6, g.bottom - 10, { priority: 72, align: 'right', color: COLORS.text, background: 'rgba(7,19,29,0.7)', offsets: [[0, 0]] });
    if (St.recordLabel) { L('rec', `struck by a ${St.gasNoun ?? 'gas particle'}`, St.recordLabel[0], St.recordLabel[1], { priority: 70, align: 'center', color: COLORS.gasPale, background: 'rgba(7,19,29,0.7)' }); St.recordLabel = null; }
  }
}

/** The magnified window's picture: |ψ(x, s)|² for s ∈ [s0, 1] and x within ±1 period of the particle's landing place (molecule
 *  frame), each plane scaled to its peak in the window; computed once per molecule. */
export function zoomImage(S, W, Xend, s0 = 0.62, cols = 220, rows = 160, half = S.d) {
  const x0 = Xend - half, x1 = Xend + half, cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(cols, rows), d = img.data, psi = [0, 0], col = new Float32Array(rows);
  for (let i = 0; i < cols; i++) {
    const s = s0 + (1 - s0) * (i + 0.5) / cols; let pk = 1e-30;
    const prev = new Float32Array(col); for (let r = 0; r < rows; r++) { psiDraw(S, W, x1 - (x1 - x0) * (r + 0.5) / rows, s, psi); col[r] = psi[0] * psi[0] + psi[1] * psi[1]; pk = Math.max(pk, col[r]); }
    if (pk < 1e-20 && i) { col.set(prev); pk = Math.max(1e-30, ...prev); }   // a plane the story did not keep: the previous one
    for (let r = 0; r < rows; r++) { const v = Math.min(1, (col[r] / pk) ** 0.6), li = Math.round(v * 255) * 4, o = 4 * (r * cols + i); d[o] = LUT[li]; d[o + 1] = LUT[li + 1]; d[o + 2] = LUT[li + 2]; d[o + 3] = 255; }
  }
  ctx.putImageData(img, 0, 0); return { img: cv, s0, x0, x1 };
}
