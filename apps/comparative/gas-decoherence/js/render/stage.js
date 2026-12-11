import {drawGasCloud} from './guidance-cloud.js?v=2.5.1';
// Stage of the gas-decoherence app: the Talbot–Lau interferometer on linear axes (z compressed by a stated factor).
// What is computed: the carpet (the sum of the |ψ(x, s)|² of the molecules that have landed, so it forms as they land),
// the molecule in view as the slab of its wave at the current plane s(t) with its own history behind it, the Pilot Wave
// particles (js/physics/simulate.js Flight), the collisions of the molecule in view. Illustrative (named in the captions
// behind the Labels toggle): the gas particles between the gratings, the scattered atom and the scattered wavelets.
// All canvas text goes through the label registry (js/ui/labels.js).
import { COLORS, sequentialLUT, THEME, OPT, hexToRgb } from './palette.js?v=2.5.1';

const LUT = sequentialLUT();
const TAIL = 0.2, TAIL_STEPS = 8;   // Pilot Wave trails fade over the last Δs = 0.2 of the flight

/** A glowing dot: a radial glow of radius r in `color` with a white core of radius `core` (CSS px), from a cached sprite at device scale k. */
const GLOW = new Map();
/** Drop the cached glow sprites (their colours follow the theme). */
export function clearSprites() { GLOW.clear(); }
function glowDot(c, x, y, color, r, core, k) {
  const key = `${color}|${r}|${core}|${k}`;
  let sp = GLOW.get(key);
  if (!sp) {
    const n = Math.ceil(2 * r * k);
    sp = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
    const s = sp.getContext('2d'), m = n / 2, gr = s.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, color); gr.addColorStop(0.42, color); gr.addColorStop(0.62, color.startsWith('#') ? color + '66' : color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = gr; s.fillRect(0, 0, n, n);
    s.globalAlpha = 1; s.fillStyle = '#ffffff'; s.beginPath(); s.arc(m, m, core * k, 0, 2 * Math.PI); s.fill();
    if (GLOW.size > 200) GLOW.clear();
    GLOW.set(key, sp);
  }
  c.drawImage(sp, x - r, y - r, 2 * r, 2 * r);
}
export const MARGIN = Object.freeze({ top: 22, bottom: 22, left: 44, right: 6 });

export function stageGeometry(W, H) {
  const top = MARGIN.top, bottom = H - MARGIN.bottom, g1X = MARGIN.left, g3X = W - MARGIN.right;
  return { W, H, top, bottom, mid: (top + bottom) / 2, half: (bottom - top) / 2, g1X, g3X, sourceX: 14, sX: s => g1X + (g3X - g1X) * s };
}

/** The carpet: Σ over passed molecules of |ψ(x, s)|² on the counted window (rows: top = +w; planes s = f/(P − 1)). */
export class Carpet {
  constructor(rows = 200, planes = 61) { this.rows = rows; this.planes = planes; this.acc = new Float32Array(rows * planes); this.count = 0; this.dirty = true; this.vdirty = true; this.canvas = null; }
  reset() { this.acc.fill(0); this.count = 0; this.dirty = true; this.vdirty = true; }
  /** Add plane f of one molecule: grid density rho (on setup.x) shown moved by `shift`, on the window [−w, w]. */
  deposit(setup, f, rho, shift, w) {
    const { rows, planes } = this;
    for (let r = 0; r < rows; r++) {
      const xa = w * (1 - 2 * r / (rows - 1)) - shift, t = (xa - setup.x[0]) / setup.dx, i = Math.floor(t), a = t - i;
      if (i < 0 || i >= setup.N - 1) continue;
      this.acc[r * planes + f] += (1 - a) * rho[i] + a * rho[i + 1];
    }
    this.dirty = true; this.vdirty = true;
  }
  /** Add N molecules of the ensemble at once (fast-forwarded runs): harmonics c[f] of the beam density at each plane. N may be
   *  negative (the with-record carpet is the whole ensemble minus the no-record part). */
  addEnsemble(c, N, setup, w) {
    const { rows, planes } = this, m = Math.max(1, Math.round(2 * w / setup.d));
    for (let f = 0; f < planes && f < c.length; f++) for (let r = 0; r < rows; r++) {
      const x = w * (1 - 2 * r / (rows - 1)); let g = c[f][0][0];
      for (let n = 1; n < c[f].length; n++) { const a = 2 * Math.PI * n * x / setup.d; g += 2 * (c[f][n][0] * Math.cos(a) - c[f][n][1] * Math.sin(a)); }
      this.acc[r * planes + f] = Math.max(0, this.acc[r * planes + f] + N * Math.max(0, g) / (setup.d * m));   // N < 0 removes a part
    }
    this.count += N; this.dirty = true; this.vdirty = true;
  }
  /** The scale of plane f: its maximum, or twice its mean if that is larger. The beam spreads and is masked along z, so each plane
   *  has its own scale; with the floor a uniform plane (the ensemble between the gratings) is drawn at half, not at full value,
   *  and fringes keep their visibility. A single molecule's plane (peak far above twice the mean) is scaled to its peak. */
  scale(f) {
    const { rows, planes } = this; let mx = 1e-30, sum = 0;
    for (let r = 0; r < rows; r++) { const v = this.acc[r * planes + f]; mx = Math.max(mx, v); sum += v; }
    return Math.max(mx, 2 * sum / rows);
  }
  /** The carpet values, each plane divided by its scale (rows × planes; for the 3D view). */
  values() {
    if (!this.vdirty && this.vals) return this.vals;
    const { rows, planes } = this, out = this.vals || new Float32Array(rows * planes);
    for (let f = 0; f < planes; f++) { const mx = this.scale(f); for (let r = 0; r < rows; r++) out[r * planes + f] = this.acc[r * planes + f] / mx; }
    this.vals = out; this.vdirty = false; return out;
  }
  /** The carpet as an image, each plane divided by its scale. */
  image(muted = false) {
    if (!this.dirty && this.canvas && this.canvas.muted === muted) return this.canvas;
    const { rows, planes } = this, cv = this.canvas || document.createElement('canvas');
    cv.width = planes; cv.height = rows; cv.muted = muted;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(planes, rows), k = muted ? 0.55 : 1;
    for (let f = 0; f < planes; f++) {
      const mx = this.scale(f);
      for (let r = 0; r < rows; r++) {
        const v = Math.pow(this.acc[r * planes + f] / mx, 0.6), li = Math.round(Math.min(1, v) * 255) * 4, o = 4 * (r * planes + f);
        img.data[o] = LUT[li] * k; img.data[o + 1] = LUT[li + 1] * k; img.data[o + 2] = LUT[li + 2] * k; img.data[o + 3] = Math.max(0, Math.min(255, 360 * (v - 0.08)));   // transparent where the density is low
      }
    }
    ctx.putImageData(img, 0, 0); this.canvas = cv; this.dirty = false;
    return cv;
  }
}

/** Gas particles crossing the beam (illustrative): their number follows the pressure, their speeds the thermal speed. */
export class GasField {
  constructor(max = 2600) { this.max = max; this.x = new Float32Array(max); this.y = new Float32Array(max); this.vx = new Float32Array(max); this.vy = new Float32Array(max); this.n = 0; this.seed = 1; this.speed = 0; }
  rand() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  /** Start again from `seed` (render mode: the same atoms every time). */
  reset(seed) { this.seed = seed >>> 0 || 1; this.n = 0; this.speed = 0; }
  /** n atoms; speed in px/s (the displayed thermal speed); directions isotropic, speeds Maxwell-like in 2D. */
  configure(n, speed) {
    n = Math.min(this.max, Math.max(0, Math.round(n)));
    for (let i = 0; i < this.max; i++) {
      if (i >= this.n || this.speed !== speed) {
        const a = 2 * Math.PI * this.rand(), sp = speed * Math.sqrt(-Math.log(1 - 0.999 * this.rand()));
        if (i >= this.n) { this.x[i] = this.rand(); this.y[i] = this.rand(); }
        this.vx[i] = sp * Math.cos(a); this.vy[i] = sp * Math.sin(a);
      }
    }
    this.n = n; this.speed = speed;
  }
  /** Positions are fractions of the flight region; dt in seconds; W, H the region in px. */
  step(dt, W, H) {
    if (this.trueSpeeds) { if (dt > 0) for (let i = 0; i < this.n; i++) { this.x[i] = this.rand(); this.y[i] = this.rand(); } return; }   // true speeds: a molecule is in the drawn layer for about 20 ps, so every frame shows other molecules
    for (let i = 0; i < this.n; i++) { this.x[i] = ((this.x[i] + this.vx[i] * dt / W) % 1 + 1) % 1; this.y[i] = ((this.y[i] + this.vy[i] * dt / H) % 1 + 1) % 1; } }   // 2.5.0: right also for a step longer than one stage width
  /** Each gas molecule has its own small wave packet, drawn as a wavelet: a soft envelope with a few crests across its direction of
   *  motion (2.2.5; before, a round blob that read as a little ball). Orthodox and Many Worlds draw the wavelets only; Pilot Wave
   *  adds the particle, a dot inside. Drawn enlarged: a real packet is about 0.03 nm across. Alpha set by Core → Show gas. */
  wavelet(c, x, y, ux, uy, base = c.getTransform(), rgb = null) {
    const key = rgb ? rgb.join() : 'gas', cache = this.sprites ??= new Map(); this.sprite = cache.get(key);
    if (!this.sprite) { const N = 28, sp = this.sprite = document.createElement('canvas'); cache.set(key, sp); const [cr0, cg0, cb0] = rgb ?? [240, 170, 84]; sp.width = sp.height = N; const q = sp.getContext('2d'), im = q.createImageData(N, N);
      for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) { const dx = xx - (N - 1) / 2, dy = yy - (N - 1) / 2, env = Math.exp(-(dx * dx + dy * dy) / (2 * 4.6 * 4.6)), cr = Math.cos(Math.PI * dx / 4.5) ** 2, k = 4 * (yy * N + xx);
        im.data[k] = cr0; im.data[k + 1] = cg0; im.data[k + 2] = cb0; im.data[k + 3] = Math.round(255 * 0.8 * env * (0.12 + 0.88 * cr)); }
      q.putImageData(im, 0, 0); }
    const n = Math.hypot(ux, uy) || 1, cs = ux / n, sn = uy / n, R = 9;
    c.setTransform(base.a * cs, base.d * sn, -base.a * sn, base.d * cs, base.a * x + base.e, base.d * y + base.f); c.drawImage(this.sprite, -R, -R, 2 * R, 2 * R); c.setTransform(base);
  }
  draw(c, g, view = 'pilot') {
    const W = g.g3X - g.g1X, H = g.bottom - g.top, a = this.alpha ?? 0.55; if (a <= 0) return;
    c.save(); c.globalAlpha = Math.min(1, a / 0.55); const base = c.getTransform(), rgb = OPT.gas === '#f0a24a' ? null : hexToRgb(OPT.gas).map(v => Math.round(255 * v));   // the gas colour chosen in Display
    for (let i = 0; i < this.n; i++) { if (this.hidden?.has(i)) continue; this.wavelet(c, g.g1X + this.x[i] * W, g.top + this.y[i] * H, this.vx[i], this.vy[i], base, rgb); }   // hidden: the ones that have struck, drawn in their own colour by the stage
    c.restore();
    if (view !== 'pilot') return;
    c.fillStyle = `rgba(255,224,180,${Math.min(1, a / 0.55 * 0.95)})`; c.beginPath();
    for (let i = 0; i < this.n; i++) { if (this.hidden?.has(i)) continue; const x = g.g1X + this.x[i] * W, y = g.top + this.y[i] * H; c.moveTo(x + 1.1, y); c.arc(x, y, 1.1, 0, 2 * Math.PI); }
    c.fill();
  }
}

/** One column of a density (grid rho on setup.x, moved by shift) on the window rows, normalised to its maximum. Within 6 % of the
 *  ends of the molecule's grid it fades to zero, so a wave moved by a kick ends softly where its grid ends, not at a hard line. */
export function column(setup, rho, shift, w, rows) {
  const out = new Float32Array(rows), edge = Math.max(2, 0.06 * setup.N); let mx = 1e-30;
  for (let r = 0; r < rows; r++) {
    const xa = w * (1 - 2 * r / (rows - 1)) - shift, t = (xa - setup.x[0]) / setup.dx, i = Math.floor(t), a = t - i;
    if (i < 0 || i >= setup.N - 1) continue;
    const v = (1 - a) * rho[i] + a * rho[i + 1], e = Math.min(1, Math.min(t, setup.N - 1 - t) / edge);
    mx = Math.max(mx, v); out[r] = v * e * e * (3 - 2 * e);   // smoothstep toward the grid's ends
  }
  for (let r = 0; r < rows; r++) out[r] /= mx;
  return out;
}

/** The molecule's own history image (its density at the planes it passes), one column per plane; tint: [r, g, b] 0…1. */
export function historyImage(setup, frames, shift, w, rows = 200, tint = null) {
  const planes = frames.length, cv = document.createElement('canvas'); cv.width = planes; cv.height = rows;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(planes, rows);
  frames.forEach((rho, f) => {
    if (!rho) return;
    const col = column(setup, rho, shift, w, rows);
    for (let r = 0; r < rows; r++) {
      const v = Math.pow(col[r], 0.6), o = 4 * (r * planes + f);
      if (tint) { img.data[o] = tint[0] * 255 * v; img.data[o + 1] = tint[1] * 255 * v; img.data[o + 2] = tint[2] * 255 * v; img.data[o + 3] = 255 * v; }
      else { const li = Math.round(Math.min(1, v) * 255) * 4; img.data[o] = LUT[li]; img.data[o + 1] = LUT[li + 1]; img.data[o + 2] = LUT[li + 2]; img.data[o + 3] = Math.min(255, 330 * v); }
    }
  });
  ctx.putImageData(img, 0, 0); cv.img = img;   // transparent where the density is low, so the carpet shows through
  return cv;
}

/** The history behind the front as a wake: column f's alpha × (0.18 + 0.82 e^{−(s − s_f)/0.22}); a reused canvas per image. */
const WAKES = new WeakMap();
function wake(image, part, s) {
  let w = WAKES.get(image);
  if (!w) { w = { cv: Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), key: '' }; w.ctx = w.cv.getContext('2d'); w.out = w.ctx.createImageData(image.width, image.height); WAKES.set(image, w); }
  const key = `${THEME.version}/${part}/${Math.round(s * 960)}`;
  if (w.key === key) return w.cv;
  const src = image.img.data, out = w.out.data, P = image.width, R = image.height;
  for (let f = 0; f < P; f++) {
    const k = f < part ? 0.18 + 0.82 * Math.exp(-Math.max(0, s - f / (P - 1)) / 0.22) : 0;
    for (let r = 0; r < R; r++) { const o = 4 * (r * P + f); out[o] = src[o]; out[o + 1] = src[o + 1]; out[o + 2] = src[o + 2]; out[o + 3] = src[o + 3] * k; }
  }
  w.ctx.putImageData(w.out, 0, 0); w.key = key;
  return w.cv;
}
/** The packet at the front: the current column with a Gaussian envelope along z (σ ≈ 4 px), drawn from a 1 × rows strip. */
let SLAB = null;
function packet(c, g, slab, x1, alpha) {
  const rows = slab.length;
  if (!SLAB || SLAB.height !== rows) { SLAB = Object.assign(document.createElement('canvas'), { width: 1, height: rows }); SLAB.ctx = SLAB.getContext('2d'); SLAB.img = SLAB.ctx.createImageData(1, rows); }
  const d = SLAB.img.data;
  for (let r = 0; r < rows; r++) { const v = Math.pow(Math.max(0, slab[r]), 0.6), li = Math.round(Math.min(1, v) * 255) * 4; d[4 * r] = LUT[li]; d[4 * r + 1] = LUT[li + 1]; d[4 * r + 2] = LUT[li + 2]; d[4 * r + 3] = Math.min(255, 330 * v); }
  SLAB.ctx.putImageData(SLAB.img, 0, 0);
  c.save(); c.imageSmoothingEnabled = true;
  for (let j = -7; j <= 2; j++) { c.globalAlpha = alpha * Math.exp(-0.5 * ((j + 1.5) / 2) ** 2); c.drawImage(SLAB, 0, 0, 1, rows, x1 + 2 * j - 1, g.top, 2.2, g.bottom - g.top); }
  c.restore();
}

function gratings(c, g, setup, w) {
  const y = x => g.mid - x / w * g.half;
  for (const [s, open] of [[0, setup.slit], [0.5, setup.g2]]) {
    const X = g.sX(s); c.fillStyle = '#9cb3c0';
    const n0 = Math.floor(-w / setup.d) - 1, n1 = Math.ceil(w / setup.d) + 1;
    for (let n = n0; n <= n1; n++) {
      const a = y(n * setup.d + open / 2), b = y((n + 1) * setup.d - open / 2), top = Math.max(g.top, Math.min(a, b)), bot = Math.min(g.bottom, Math.max(a, b));
      if (bot > top) c.fillRect(X - 1.5, top, 3, bot - top);
    }
  }
  c.strokeStyle = COLORS.axis; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(g.g3X - 0.5, g.top); c.lineTo(g.g3X - 0.5, g.bottom); c.stroke(); c.setLineDash([]);
}

/**
 * Draw one frame. S: { setup, w, view, carpetImg, carpetCount, carpetK (carpet weight), focus, particles, collapseK, events, labelsOn, gasOn, gas, zFactor }
 * focus: { s (its plane), image (its own history, planes 0…P−1), followImg (Many Worlds: the followed branch), fade, slab (rows),
 *          trail [[s, X]], alive, landed, hit, collisions [{ s, X }], gamma }
 */
export function drawStage(c, g, S, labels) {
  const { setup, w } = S, y = x => g.mid - x / w * g.half, region = [g.g1X, g.top, g.g3X - g.g1X, g.bottom - g.top];
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineWidth = 1; c.lineCap = 'butt'; c.lineJoin = 'miter'; c.setLineDash([]);   // no state from the last frame
  c.clearRect(0, 0, g.W, g.H); c.fillStyle = COLORS.bg; c.fillRect(0, 0, g.W, g.H);
  labels.begin();
  if (S.carpetImg) { c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = (S.view === 'pilot' ? 0.5 : 0.7) * (S.carpetK ?? 1); c.drawImage(S.carpetImg, ...region); c.restore(); }
  if (S.gasOn && S.gas) S.gas.draw(c, g, S.view);
  const F = S.focus;
  if (F && F.image && (F.fade ?? 1) > 0) {   // the molecule in view: its history as a wake behind the packet; after it lands, a 1 s fade
    const sF = Math.min(1, F.s), x1 = g.sX(sF), planes = F.image.width, part = Math.max(1, Math.round(sF * (planes - 1)) + 1), fade = F.fade ?? 1;
    const W1 = Math.max(1, x1 - g.g1X), H1 = g.bottom - g.top, src = Math.max(1, sF * (planes - 1));
    c.save(); c.imageSmoothingEnabled = true; c.globalAlpha = (S.view === 'mw' ? 0.35 : S.view === 'pilot' ? 0.5 : 0.8) * fade;
    c.drawImage(wake(F.image, part, sF), 0, 0, src, F.image.height, g.g1X, g.top, W1, H1);
    if (F.followImg) { c.globalAlpha = 0.9 * fade; c.drawImage(F.followImg, 0, 0, src, F.followImg.height, g.g1X, g.top, W1, H1); }
    c.restore();
    if (F.slab && !F.landed) packet(c, g, F.slab, x1, S.view === 'pilot' ? 0.75 : 1);
  }
  if(F?.pending && S.view==='orthodox'){
    c.save();c.fillStyle=COLORS.theory;c.font='11px sans-serif';c.fillText('Conditional kick record · computing unread density',g.g1X+8,g.bottom-8);c.restore();
  }
  if(F && S.gasOn)for(const col of F.collisions){
    const age=F.s-col.s;if(Math.abs(age)>.115||Math.abs(col.X)>w)continue;
    const px=g.sX(col.s),py=y(col.X),u=age/.115;
    const sign=col.q>=0?1:-1;
    // An incoming atom meets the solved event. Recoil direction is schematic.
    c.save();c.globalAlpha=Math.max(0,1-Math.abs(u));c.strokeStyle=COLORS.theory;
    c.beginPath();c.moveTo(px-28,py-sign*28);c.lineTo(px,py);c.lineTo(px+32,py+sign*16);c.stroke();
    const ax=px+(u<0?28:32)*u,ay=py+sign*(u<0?28:16)*u;
    c.fillStyle=COLORS.theory;c.beginPath();c.arc(ax,ay,4,0,Math.PI*2);c.fill();c.restore();
  }
  if(F?.phase && F.slab){
    const z=F.phase, xpos=g.sX(F.s);
    for(let r=0;r<F.slab.length;r++){
      const x=w*(1-2*r/(F.slab.length-1)),i=Math.round((x-z.x0)/z.dx);
      if(i<0||i>=z.re.length||F.slab[r]<.04)continue;
      const hue=180+Math.atan2(z.im[i],z.re[i])*180/Math.PI;
      c.fillStyle='hsla('+hue+',72%,67%,'+Math.sqrt(F.slab[r])+')';
      c.fillRect(xpos+2,y(x),3,Math.max(1,2*g.half/F.slab.length));
    }
  }
  if(Number.isFinite(S.lastHit)&&Math.abs(S.lastHit)<=w){
    c.fillStyle='#ffc76a';c.beginPath();c.arc(g.g3X,y(S.lastHit),4,0,2*Math.PI);c.fill();
  }
  if(F?.cohort)drawGasCloud(c,g,w,F.cohort);
  gratings(c, g, setup, w);
  c.fillStyle = '#d9f4ff'; c.beginPath(); c.arc(g.sourceX, g.mid, 4, 0, 2 * Math.PI); c.fill();
  if (F) for (const col of F.collisions || []) {
    if (col.s > F.s) continue;
    if (!(Math.abs(col.X) < w)) continue;   // a collision outside the window is not drawn (never clamped to the edge)
    const px = g.sX(col.s), py = y(col.X);
    c.strokeStyle = COLORS.theory; c.lineWidth = 1.5; c.beginPath(); c.arc(px, py, 5, 0, 2 * Math.PI); c.stroke();
  }
  for (const ev of S.events || []) {   // illustrative: the scattered atom (Pilot Wave) or two scattered wavelets
    if (ev.kind === 'branches') continue;
    const k = Math.min(1, ev.age / 1.8), px = g.sX(ev.s);
    c.globalAlpha = 1 - k;
    if (ev.kind === 'atom') { c.fillStyle = COLORS.theory; c.beginPath(); c.arc(px + ev.dx * k * 90, y(ev.X) + ev.dy * k * 90, 3, 0, 2 * Math.PI); c.fill(); }
    else { c.strokeStyle = COLORS.theory; c.lineWidth = 1.4; for (const X of [ev.X - ev.sep / 2, ev.X + ev.sep / 2]) { c.beginPath(); c.arc(px, y(X), 3 + 23 * k, 0, 2 * Math.PI); c.stroke(); } }
    c.globalAlpha = 1;
  }
  if (S.view === 'pilot') {
    c.save(); c.beginPath(); c.rect(...region); c.clip();
    const k = Math.round(c.getTransform().a * 100) / 100, path = (tr, i0 = 0) => { c.beginPath(); for (let i = i0; i < tr.length; i++) { const q = [g.sX(tr[i][0]), y(tr[i][1])]; if (i > i0) c.lineTo(...q); else c.moveTo(...q); } c.stroke(); };
    for (const p of S.particles || []) if (!p.flying) { c.strokeStyle = p.color; c.globalAlpha = 0.34; c.lineWidth = 1; path(p.trail); }   // landed: the whole path
    for (const p of S.particles || []) if (p.flying) {   // in flight: a trail fading over the last Δs = 0.2, and a glowing dot
      const tr = p.trail, s1 = p.s, s0 = s1 - TAIL; let i0 = tr.length - 1; while (i0 > 0 && tr[i0 - 1][0] > s0) i0--;
      c.strokeStyle = p.color; c.lineWidth = 1.4; c.lineCap = 'round';
      let b0 = -1;   // the tail in TAIL_STEPS pieces, alpha ((s − s0)/Δs)^1.6 rising toward the particle
      for (let i = i0 + 1; i < tr.length; i++) {
        const b = Math.min(TAIL_STEPS - 1, Math.max(0, Math.floor((tr[i][0] - s0) / TAIL * TAIL_STEPS)));
        if (b !== b0) { if (b0 >= 0) c.stroke(); c.globalAlpha = 0.85 * ((b + 1) / TAIL_STEPS) ** 1.6; c.beginPath(); c.moveTo(g.sX(tr[i - 1][0]), y(tr[i - 1][1])); b0 = b; }
        c.lineTo(g.sX(tr[i][0]), y(tr[i][1]));
      }
      if (b0 >= 0) c.stroke();
      c.globalAlpha = 1; glowDot(c, g.sX(p.s), y(p.X), p.color, 8, 1.6, k);
    }
    if(F?.reference){c.globalAlpha=1;c.strokeStyle='#b4b1ff';c.setLineDash([5,4]);c.lineWidth=1.5;path(F.reference);c.setLineDash([]);}
    if (F && F.trail?.length) {   // the selected molecule and its whole path
      c.globalAlpha = 1; c.strokeStyle = "#ffd084"; c.lineWidth = 2; path(F.trail);
      const [s, X] = F.trail.at(-1); glowDot(c, g.sX(s), y(X), "#ffd084", 11, 2.6, k);
    }
    c.restore(); c.globalAlpha = 1;
  }
  if (S.view === 'orthodox' && S.collapseK !== null && F && F.hit !== null) {
    const py = y(F.hit), spread = (1 - S.collapseK) * g.half;
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(g.g3X - 3, Math.max(g.top, py - spread)); c.lineTo(g.g3X - 3, Math.min(g.bottom, py + spread)); c.stroke();
    c.fillStyle = COLORS.collapse; c.beginPath(); c.arc(g.g3X - 3, py, 3 + 3 * S.collapseK, 0, 2 * Math.PI); c.fill();
  }
  const L = (id, text, x, yy, o) => labels.add(id, text, x, yy, o);
  const flash = S.view === 'mw' && (S.events || []).find(ev => ev.kind === 'branches' && ev.age < 2.5);
  if (flash) {   // Many Worlds, for 2.5 s after a detection: every screen bin is recorded in a branch of its own (bar length: its Born weight)
    const K = flash.weights.length, top = Math.max(...flash.weights) || 1, fade = Math.min(1, (2.5 - flash.age) / 1.0);   // fades over the last 40 %
    for (let b = 0; b < K; b++) {
      const y0 = y(-w + 2 * w * (b + 1) / K) + 1.5, y1 = y(-w + 2 * w * b / K) - 1.5, len = 4 + 34 * flash.weights[b] / top;
      c.globalAlpha = fade * (0.1 + 0.7 * flash.weights[b] / top); c.fillStyle = COLORS.theory; c.fillRect(g.g3X - 2 - len, y0, len, Math.max(1, y1 - y0));
      if (b === flash.hit) { c.globalAlpha = fade; c.strokeStyle = COLORS.select; c.lineWidth = 2; c.strokeRect(g.g3X - 2 - len, y0, len, Math.max(1, y1 - y0)); }
    }
    c.globalAlpha = 1;
    if (S.labelsOn) L('cap-branches', 'each outcome: its own branch', g.g3X - 8, g.top + 28, { priority: 45, align: 'right', color: COLORS.label, background: 'rgba(7,19,29,0.85)' });
  }
  L('g1', 'G1', g.sX(0), 10, { priority: 100, align: 'center', color: COLORS.text, weight: 600, size: 13, offsets: [[0, 0]] });
  L('g2', 'G2', g.sX(0.5), 10, { priority: 100, align: 'center', color: COLORS.text, weight: 600, size: 13, offsets: [[0, 0]] });
  L('g3', 'G3', g.g3X, 10, { priority: 100, align: 'right', color: COLORS.text, weight: 600, size: 13, offsets: [[0, 0]] });
  const tick = Math.floor(w * 0.85);
  for (const [v, t] of [[tick, `${tick} µm`], [-tick, `−${tick}`]]) L('tick' + v,   // the source dot marks the axis (x = 0)
    t, MARGIN.left - 4, y(v), { priority: 10, align: 'right', color: COLORS.dim, offsets: [[0, 0]] });
  L('z', `z ÷ ${Math.round(S.zFactor).toLocaleString('en-US')}`, (g.g1X + g.g3X) / 2, g.H - 10, { priority: 60, align: 'center', color: COLORS.dim, offsets: [[0, 0]] });
  if (S.view === 'orthodox' && F && F.gamma !== null) L('gamma', `γ ${F.gamma.toFixed(2)}`, g.g1X + 2, g.H - 10, { priority: 40, color: COLORS.label, offsets: [[0, 0], [70, 0]] });
  if (S.labelsOn) {
    const bg = 'rgba(7,19,29,0.85)';
    if(S.view==='pilot')L('phase','Front hue · phase of kick-conditioned wave',g.g1X+6,g.bottom-10,{priority:35,color:COLORS.label,background:bg});
    L('cap-carpet', `carpet: ${S.carpetCount.toLocaleString('en-US')} molecules`, g.g1X + 6, g.top + 10, { priority: 30, color: COLORS.label, background: bg });
    if (S.gasOn) L('cap-gas', `${S.gasNoun ?? 'gas particle'}s: illustrative`, g.g3X - 6, g.top + 10, { priority: 30, align: 'right', color: COLORS.label, background: bg });
    if (F && !F.alive && F.s >= 0.5) L('cap-g2', 'stopped by G2', g.sX(0.5) + 6, g.mid, { priority: 35, color: COLORS.text, background: bg });
    if (S.view === 'mw') L('cap-mw', 'bright: followed branch', g.g1X + 6, g.bottom - 10, { priority: 30, color: COLORS.label, background: bg });
    if (S.view === 'orthodox' && !F?.pending) L('cap-o', 'unread records: reduced state', g.g1X + 6, g.bottom - 10, { priority: 30, color: COLORS.label, background: bg });
  }
  labels.end(c, { x: 0, y: 0, w: g.W, h: g.H });
}
