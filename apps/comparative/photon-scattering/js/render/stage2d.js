// The 2D stage: the plane (z along the beam, x across it), seen from above the interferometer.
// The wave is the carpet built by model.buildCarpet from engine.js; this file only paints it.
import { rgb, groupColor } from './palette.js?v=0.14.1';
import { pathAt, flightX, GROUPS, envelopeAt, waveletRadii, WAVELET } from '../model.js?v=0.14.1';

const MARGIN = { l: 44, t: 26, r: 6, b: 24 };
const TAU = 2 * Math.PI;
const LUT = new Float32Array(1024); for (let i = 0; i < 1024; i++) LUT[i] = 1 - Math.exp(-2.3 * i / 256);      // tone curve, v in [0, 4)
// Brightness across one wavelength, against the cosine of the phase (index 0: trough, 255: crest): a narrow bright
// wavefront on a dimmer beam, so that the wavefronts read as lines. The colour runs with the same curve from the trough
// colour to the crest colour of the palette, so the trough is part of the wave and not the background (checks/REVIEW5.md).
export const CREST = { floor: 0.3, power: 1.8 };
const FT = new Float32Array(256); for (let i = 0; i < 256; i++) FT[i] = Math.pow(i / 255, CREST.power);                 // crest share, 0 at the trough and 1 at the crest
const FL = new Float32Array(256); for (let i = 0; i < 256; i++) FL[i] = CREST.floor + (1 - CREST.floor) * FT[i];
const FLAT = 0.62;                 // brightness of the wave when the crests are not drawn
const GZ = new Float32Array(512); { let s = 12345; const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296); for (let i = 0; i < 512; i++) { let z; do { z = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r()); } while (Math.abs(z) > 1.6); GZ[i] = z; } GZ[0] = 0; }      // cut at 1.6: the dots stay inside the drawn packet

export class Stage2D {
  constructor(canvas) { this.cv = canvas; this.ctx = canvas.getContext('2d'); this.off = document.createElement('canvas'); this.plot = { x: MARGIN.l, y: MARGIN.t, w: 100, h: 100 }; this.c = null; this.su = null; }
  resize() {
    const r = this.cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = Math.max(120, r.width); this.cssH = Math.max(120, r.height); this.dpr = dpr;
    const w = Math.round(this.cssW * dpr), h = Math.round(this.cssH * dpr);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    const m = this.cssW < 520 ? { l: 30, t: 22, r: 4, b: 20 } : MARGIN;
    this.plot = { x: m.l, y: m.t, w: this.cssW - m.l - m.r, h: this.cssH - m.t - m.b };
    return this.plot;
  }
  setCarpet(c, pal) {
    this.c = c;
    // a canvas that changes size is made anew by the browser: keep the canvas and its pixels while the size stays (a dragged slider)
    if (this.off.width !== c.NZ || this.off.height !== c.NX || !this.img) { this.off.width = c.NZ; this.off.height = c.NX; this.img = this.off.getContext('2d').createImageData(c.NZ, c.NX); }
    const px = this.img.data, bg = pal.bg; for (let o = 0; o < c.NZ * c.NX; o++) { px[4 * o] = bg[0]; px[4 * o + 1] = bg[1]; px[4 * o + 2] = bg[2]; px[4 * o + 3] = 255; }
    let n = 0; const thr = 1.5e-3 * c.ref; for (let o = 0; o < c.D.length; o++) if (c.D[o] > thr) n++;
    this.active = new Uint32Array(n); n = 0; for (let o = 0; o < c.D.length; o++) if (c.D[o] > thr) this.active[n++] = o;
    this.env = new Float32Array(c.NZ); this.wake = new Float32Array(c.NZ);
    if (!c.gz) { c.gz = new Float32Array(c.NZ).fill(1); }
  }
  X(z) { const c = this.c; return this.plot.x + (z - c.z0) / (c.z1 - c.z0) * this.plot.w; }
  Y(x, z = 0) { const c = this.c; return this.plot.y + (c.x1 - x + (this.su ? this.su.off(z) : 0)) / (c.x1 - c.x0) * this.plot.h; }   // z: where along the beam the laboratory x is meant

  paintWave(f) {
    const c = this.c, pal = f.pal, px = this.img.data, bg = pal.bg, wv = pal.wave, { NZ } = c, env = this.env, wake = this.wake;
    const s2 = 2 * f.sigZ * f.sigZ;
    for (let j = 0; j < NZ; j++) {
      const z = c.z0 + (c.z1 - c.z0) * (j + 0.5) / NZ;
      if (f.mode === 'beam') { const e = envelopeAt(f, z); env[j] = e; wake[j] = 1 - e; }        // a steady beam of atoms has a steady wave behind its leading edge: only the crests move
      else if (f.mode === 'atom') { const e = Math.exp(-(z - f.zc) * (z - f.zc) / s2); env[j] = e; wake[j] = z < f.zc ? 1 : e; }
      else { env[j] = 0; wake[j] = 1; }
    }
    const guide = f.mode === 'atom' ? 0.035 : f.mode === 'beam' ? 0.12 : 0.3, useCrests = c.crests && f.crests, cr = pal.crest, tr = pal.trough, lt = pal.light;
    const cw = Math.cos(f.crestPhase), sw = Math.sin(f.crestPhase), inv = 300 / c.ref * (f.gain || 1), act = this.active, D = c.D, C = c.C, S = c.S, col = c.col, gz = c.gz;
    for (let k = 0; k < act.length; k++) {
      const o = act[k], j = o % NZ, d = D[o];
      let F = FLAT, t = -1;
      if (useCrests) { const cn = (C[o] * cw + S[o] * sw) / d, k = cn >= 1 ? 255 : cn <= -1 ? 0 : ((cn + 1) * 127.5) | 0; F = FL[k]; t = FT[k]; }      // cosine of the phase; below 1 in size where waves of a mixture disagree
      const e = env[j], v = (e * F + wake[j] * guide) * d * gz[j] * inv;
      const a = LUT[v >= 1023 ? 1023 : v < 0 ? 0 : v | 0], p = 4 * o;
      let r = wv[0], g = wv[1], b = wv[2];
      if (col && col[3 * o] >= 0) {
        r = col[3 * o]; g = col[3 * o + 1]; b = col[3 * o + 2];
        if (t >= 0) { const s = e * (lt ? 0.5 - t : t - 0.45); if (s > 0) { r += (255 - r) * s; g += (255 - g) * s; b += (255 - b) * s; } else { const m = 1 + (lt ? 0.9 : 1.1) * s; r *= m; g *= m; b *= m; } }      // a branch colour: lighter at the crest, darker at the trough (reversed on the light ground)
      } else if (t >= 0) {
        const tt = t * e, q1 = e * (1 - t), q0 = 1 - e;           // where the envelope is low (the dim guide of an idle stage) the one wave colour is kept
        r = q0 * r + q1 * tr[0] + tt * cr[0]; g = q0 * g + q1 * tr[1] + tt * cr[1]; b = q0 * b + q1 * tr[2] + tt * cr[2];
      }
      px[p] = bg[0] + (r - bg[0]) * a; px[p + 1] = bg[1] + (g - bg[1]) * a; px[p + 2] = bg[2] + (b - bg[2]) * a;
    }
    this.off.getContext('2d').putImageData(this.img, 0, 0);
  }

  draw(f) {
    const g = this.ctx, pal = f.pal, P = this.plot, c = this.c, su = f.su, q = su.q;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, this.cssW, this.cssH);
    if (!c) return;
    this.su = su;
    this.paintWave(f);
    g.imageSmoothingEnabled = c.NZ < 0.9 * P.w * this.dpr; g.imageSmoothingQuality = 'high';      // the full-size wave is drawn pixel for pixel
    const ppu = P.h / (c.x1 - c.x0), sh = f.shifts && f.shifts.length ? f.shifts : [0];
    g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip();
    sh.forEach((dx, i) => { g.globalAlpha = 1 / (i + 1); g.drawImage(this.off, P.x, P.y - dx * ppu, P.w, P.h); });        // equal parts of the shifted copies
    g.restore();
    if (!pal.light && f.glow !== false && 'filter' in g) {            // soft glow around the bright parts of the wave
      const gl = this.glow || (this.glow = document.createElement('canvas')), gw = Math.ceil(c.NZ / 3), gh = Math.ceil(c.NX / 3);
      if (gl.width !== gw || gl.height !== gh) { gl.width = gw; gl.height = gh; }
      const gc = gl.getContext('2d'); gc.globalCompositeOperation = 'copy'; gc.drawImage(this.off, 0, 0, gw, gh);
      gc.globalCompositeOperation = 'difference'; gc.fillStyle = rgb(pal.bg); gc.fillRect(0, 0, gw, gh);        // the wave alone, on black
      g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12 / sh.length; g.filter = 'blur(3px)';
      for (const dx of sh) g.drawImage(gl, P.x, P.y - dx * ppu, P.w, P.h);
      g.restore();
    }
    this.drawWavelets(f);
    const small = this.cssW < 520;
    g.font = `500 ${small ? 11 : 12.5}px Inter, system-ui, sans-serif`; g.textBaseline = 'alphabetic';

    // laser: a beam along +x at z_L; crests to scale across the beam (wavelength lambda)
    const xl = this.X(su.zL);
    if (su.raw.laser) {
      const lamPx = Math.max(7, q.lam * ppu), grad = g.createLinearGradient(xl - 9, 0, xl + 9, 0);
      grad.addColorStop(0, rgb(pal.photon, 0)); grad.addColorStop(0.5, rgb(pal.photon, pal.light ? 0.22 : 0.3)); grad.addColorStop(1, rgb(pal.photon, 0));
      g.fillStyle = grad; g.fillRect(xl - 9, P.y, 18, P.h);
      g.strokeStyle = rgb(pal.photon, pal.light ? 0.55 : 0.6); g.lineWidth = 1.4; g.beginPath();
      const off = ((f.laserPhase % 1) + 1) % 1 * lamPx;
      for (let y = P.y + P.h + lamPx - off; y > P.y; y -= lamPx) if (y < P.y + P.h) { g.moveTo(xl - 6, y); g.lineTo(xl + 6, y); }
      g.stroke();
      g.fillStyle = rgb(pal.photon);
      // on a small stage the 2D/3D switch sits over the lower left corner: the label goes to its right
      if (small) { g.textAlign = 'left'; g.fillText('laser', Math.max(xl + 12, 94), P.y + P.h + 14); }
      else { g.textAlign = 'center'; g.fillText(`laser ${Math.round(q.lam * 1000)} nm`, Math.max(P.x + 34, xl), P.y + P.h + 16); }
      // the two path centres at the laser, d apart
      const X0 = su.geom === 'slits' ? -su.d * q.lam / 2 : f.rec ? f.rec.X0 : 0, ya = this.Y(X0, su.zL), yb = this.Y(X0 + su.d * q.lam, su.zL);
      g.strokeStyle = pal.text; g.lineWidth = 1.2; g.beginPath(); g.moveTo(xl + 11, ya); g.lineTo(xl + 17, ya); g.moveTo(xl + 11, yb); g.lineTo(xl + 17, yb); g.moveTo(xl + 14, ya); g.lineTo(xl + 14, yb); g.stroke();
      if (!small) {            // d is named above the beam, where nothing is drawn over it, with a thin line down to the two paths
        const left = xl + 96 > P.x + P.w; g.fillStyle = pal.text; g.textAlign = left ? 'right' : 'left'; g.fillText(`d = ${su.d.toFixed(2)} λ`, xl + (left ? -14 : 20), P.y + 30);
        g.globalAlpha = 0.6; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(xl + 14, P.y + 20); g.lineTo(xl + 14, yb - 3); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
    }

    if (su.geom === 'slits') {
      // the wall with two slits (openings drawn four rms widths high) and the screen
      const xw = this.X(0), a = q.slit, gap = Math.max(5, 4 * q.sigma0 * ppu), yU = this.Y(a / 2), yD = this.Y(-a / 2), xsn = this.X(2 * q.L) - 1.5;
      g.strokeStyle = pal.grating; g.lineWidth = 4; g.lineCap = 'butt'; g.beginPath();
      g.moveTo(xw, P.y); g.lineTo(xw, yU - gap / 2); g.moveTo(xw, yU + gap / 2); g.lineTo(xw, yD - gap / 2); g.moveTo(xw, yD + gap / 2); g.lineTo(xw, P.y + P.h); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(xsn, P.y); g.lineTo(xsn, P.y + P.h); g.stroke();
      // the two straight lines from the slits to the middle of the screen: d is the distance between them at the laser
      g.strokeStyle = pal.dim; g.lineWidth = 1; g.setLineDash([3, 5]); g.globalAlpha = 0.7; { const zE = 2 * q.L, fr = 1 - su.zL / zE; g.beginPath(); for (const sg of [1, -1]) { g.moveTo(xw, this.Y(sg * a / 2)); g.lineTo(xl, this.Y(sg * a / 2 * fr, su.zL)); g.lineTo(xsn, this.Y(0, zE)); } g.stroke(); } g.setLineDash([]); g.globalAlpha = 1;
      g.fillStyle = pal.text; g.textAlign = 'center'; g.fillText(small ? 'slits' : 'two slits', xw, P.y - 8); g.textAlign = 'right'; g.fillText('screen', P.x + P.w, P.y - 8);
    } else {
    // gratings, bars to scale when the period is wide enough to draw
    const per = q.dg * ppu >= 5 ? q.dg * ppu : 9;
    g.strokeStyle = pal.grating; g.lineWidth = 2.4; g.setLineDash([per * 0.5, per * 0.5]);
    const names = small ? ['splits', 'turns back', 'screen'] : ['grating 1 · splits', 'grating 2 · turns back', 'grating 3 · screen'];      // named by what each does to the two paths
    [0, q.L, 2 * q.L].forEach((z, i) => {
      // the openings are where the engine has them, at laboratory x = m dg: a bar is centred on (m + 1/2) dg
      const x = this.X(z) - (i === 2 ? 1.5 : 0), yb = q.dg * ppu >= 5 ? this.Y(q.dg / 2, z) : this.Y(0); g.lineDashOffset = (((P.y - yb + per * 0.25) % per) + per) % per;
      g.beginPath(); g.moveTo(x, P.y); g.lineTo(x, P.y + P.h); g.stroke();
      g.fillStyle = pal.text; g.textAlign = i === 2 ? 'right' : 'center'; g.fillText(names[i], i === 2 ? P.x + P.w : x, P.y - 8);
    });
    g.setLineDash([]);
    }

    // The view follows the pushed beam, so the line the beam keeps with the laser off bends away behind the laser:
    // laboratory x = shear z, drawn in the frame of the stage.
    if (su.raw.laser && su.bend > 0) {
      const zE = 2 * q.L, mid = su.shear, ya = this.Y(mid * su.zL, su.zL), yb = this.Y(mid * zE, zE), xe = this.X(zE);
      g.strokeStyle = pal.dim; g.lineWidth = 1.2; g.setLineDash([6, 5]); g.globalAlpha = 0.85; g.beginPath(); g.moveTo(xl, ya); g.lineTo(xe, yb); g.stroke(); g.setLineDash([]);
      g.globalAlpha = 1;
    }

    // laser positions already measured in this session (the runs on the V(d) plot): a mark at each, with its V
    if (f.marks && f.marks.length) {
      g.strokeStyle = rgb(pal.photon, 0.5); g.fillStyle = rgb(pal.photon, 0.95); g.lineWidth = 1; g.textAlign = 'center'; g.font = `500 ${small ? 9.5 : 10.5}px Inter, system-ui, sans-serif`;
      let lastX = -99;
      for (const m of [...f.marks].sort((a, b) => a.z - b.z)) {
        const x = this.X(m.z); if (Math.abs(x - xl) < 3) continue;
        g.setLineDash([2, 5]); g.beginPath(); g.moveTo(x, P.y + 14); g.lineTo(x, P.y + P.h); g.stroke(); g.setLineDash([]);
        if (x - lastX > 24 && Math.abs(x - xl) > 20) { g.fillText(`${Math.round(100 * Math.min(1, m.V))}%`, x, P.y + 11); lastX = x; }
      }
      g.font = `500 ${small ? 11 : 12.5}px Inter, system-ui, sans-serif`;
    }
    let keyL = P.x + P.w - 4;                             // left end of the keys under the plot, filled from the right
    const keyR = Math.max(P.x + 96, (su.raw.laser ? Math.max(P.x + 34, xl) + 44 : 0));
    if (f.stream && su.raw.laser && !small) {            // key for the streaks of a run
      const tw = g.measureText('scattered photons').width, clash = xl > P.x + P.w - tw - 110;      // the laser's own label is in the way: the key goes left
      const kx = clash ? P.x + 96 + tw + 20 : P.x + P.w - 4, ky = P.y + P.h + 16; g.textAlign = 'right'; g.fillStyle = pal.dim; g.fillText('scattered photons', kx, ky); g.strokeStyle = rgb(pal.photon, 0.9); g.lineWidth = 1.6; g.beginPath(); g.moveTo(kx - tw - 20, ky - 1); g.lineTo(kx - tw - 6, ky - 8); g.stroke();
      if (!clash) keyL = kx - tw - 34;
    }
    if (su.raw.laser && su.bend > 0 && !small) {          // key for the dashed line
      const t = 'beam axis, laser off', w = g.measureText(t).width + 30, y = P.y + P.h + 16;
      if (keyL - w > keyR) { g.textAlign = 'right'; g.fillStyle = pal.dim; g.fillText(t, keyL, y); g.strokeStyle = pal.dim; g.lineWidth = 1.2; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(keyL - w, y - 4); g.lineTo(keyL - w + 24, y - 4); g.stroke(); g.setLineDash([]); keyL -= w + 14; }
    }

    if (f.wavelets && c.crests && f.crests && f.mode !== 'idle') {            // the arcs are not the computed wave: said on the stage
      const t = small ? 'Huygens construction, not the wave' : 'Huygens construction (not the computed wave)', w = g.measureText(t).width, fits = keyL - w > keyR;
      g.fillStyle = pal.text; g.textAlign = 'right'; g.fillText(t, fits ? keyL : P.x + P.w - 4, P.y + P.h + (fits ? 16 : -8));
    }

    // source
    const ys = this.Y(f.mode === 'atom' && f.rec ? f.rec.X0 : 0);
    g.fillStyle = pal.dim; g.fillRect(8, ys - 9, 10, 18); g.textAlign = 'left'; g.fillStyle = pal.text; if (!small) g.fillText('Na', 4, ys - 28); g.fillText('oven', 4, ys - 14);

    // scale bar across the beam
    const nice = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((u) => u * ppu >= 28) || 50;
    g.strokeStyle = pal.dim; g.lineWidth = 1.5; g.beginPath(); g.moveTo(P.x + 10, P.y + 10); g.lineTo(P.x + 10, P.y + 10 + nice * ppu); g.stroke();
    g.fillStyle = pal.dim; g.textAlign = 'left'; g.fillText(nice < 1 ? `${nice * 1000} nm` : `${nice} µm`, P.x + 15, P.y + 10 + nice * ppu / 2 + 4);

    if (f.stream) this.drawStream(f, ppu);
    if (f.photon) this.drawPhoton(f, ppu);
    if (f.vel && f.ens) this.drawVelocity(f, ppu);
    if (f.ens && f.view === 'pilot') this.drawParticles(f);
    if (f.flash && f.flash.age < 0.7) {
      const a = 1 - f.flash.age / 0.7; g.strokeStyle = rgb(pal.atom, a); g.lineWidth = 2;
      g.beginPath(); g.arc(this.X(2 * q.L) - 1, this.Y(f.flash.x, 2 * q.L), 4 + 22 * f.flash.age, 0, TAU); g.stroke();
      g.fillStyle = rgb(pal.atom, a); g.beginPath(); g.arc(this.X(2 * q.L) - 1, this.Y(f.flash.x, 2 * q.L), 3, 0, TAU); g.fill();
    }
  }

  // Huygens wavelets behind grating 1 and grating 2 (model.wavelets): each crest of each opening's wavelet as a thin arc,
  // strongest at the opening and gone after WAVELET.reach wavelengths. A construction, in its own colour.
  drawWavelets(f) {
    const wl = f.wavelets, c = this.c; if (!wl || !c.crests || !f.crests || f.mode === 'idle') return;
    const g = this.ctx, P = this.plot, col = f.pal.wavelet, lam = TAU / c.kPx, R = WAVELET.reach * lam, zPerPx = (c.z1 - c.z0) / P.w, H = WAVELET.half, rr = [], top = f.pal.light ? 0.9 : 0.85;
    g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip(); g.lineWidth = 1.5; g.lineCap = 'round';
    for (const gr of wl) {
      const xg = this.X(gr.z);
      for (const w of gr.list) {
        const yc = P.y + (c.x1 - w.x) / (c.x1 - c.x0) * P.h;
        for (const r of waveletRadii(c, w, f.crestPhase, rr)) {
          const al = top * w.a * envelopeAt(f, gr.z + r * zPerPx) * (1 - r / R) * Math.min(1, r / 4); if (al < 0.025) continue;
          g.strokeStyle = rgb(col, al); g.beginPath(); g.arc(xg, yc, r, -H, H); g.stroke();
        }
      }
    }
    g.restore();
  }

  // A bulk run: the atoms in flight (Pilot Wave: a dot on each guided path), the photon each one scatters, flying off in
  // its recorded direction, and a flash where each lands.
  drawStream(f, ppu) {
    const g = this.ctx, pal = f.pal, P = this.plot, c = this.c, su = f.su, q = su.q, st = f.stream, zEnd = 2 * q.L, lead = -c.z0, span = zEnd + lead, xl = this.X(su.zL);
    g.save(); g.beginPath(); g.rect(P.x - 2, P.y, P.w + 6, P.h); g.clip();
    const pL = (su.zL + lead) / span, cPx = 0.75 * P.h, life = 0.9;
    if (st.particles) {
      // Pilot Wave: every atom in flight with its whole guided path from grating 1 to where it is now, the last tenth of
      // the flight brighter, and the atom as a dot at its end. Sorted by photon record: behind the laser each path takes the
      // colour of its range of fringe shift, so the atoms that share one guiding wave are seen to share one set of fringes.
      const grid = su.grid ?? [], nG = grid.length, gx = new Float32Array(nG), go = new Float32Array(nG), sy = P.h / (c.x1 - c.x0), kL = grid.indexOf(su.zL / zEnd);
      for (let k = 0; k < nG; k++) { gx[k] = this.X(grid[k] * zEnd); go[k] = P.y + (c.x1 + su.off(grid[k] * zEnd)) * sy; }
      const body = new Map(), head = new Map(), dots = new Map(), get = (m, key) => { let q2 = m.get(key); if (!q2) m.set(key, (q2 = new Path2D())); return q2; };
      // The whole path is drawn for at most one atom per 2,400 square pixels of stage (0.14.1: on the phone about 50 of the
      // 300 in flight), chosen by atom number so that a path never flickers; every atom keeps its bright last tenth and its dot.
      let nFly = 0; for (const fl of st.list) { const p = (st.clock - fl.t0) / fl.dur; if (p >= 0 && p <= 1 && fl.path) nFly++; }
      const stride = Math.max(1, Math.ceil(nFly / Math.min(400, Math.max(40, Math.round(P.w * P.h / 2400)))));
      this.wholePaths = 0;      // for the browser checks
      for (const fl of st.list) {
        const p = (st.clock - fl.t0) / fl.dur; if (p < 0 || p > 1 || !fl.path) continue;
        const whole = (fl.rec.index ?? 0) % stride === 0, path = fl.path, z = -lead + p * span, s = z / zEnd, grp = st.byGroup && fl.rec.n > 0 && z > su.zL && kL > 0 ? fl.rec.group : -1;
        const yNow = this.Y(z > 0 ? flightX(su, path, s) : path[0], z), xNow = this.X(z);
        if (whole) { this.wholePaths++; let b = get(body, -1); b.moveTo(this.X(0), go[0] - path[0] * sy);      // in front of grating 1 the paths are straight and lie side by side: there only the atoms are drawn
          let k = 0; for (; k < nG && grid[k] < s; k++) { b.lineTo(gx[k], go[k] - path[k] * sy); if (grp >= 0 && k === kL) { b = get(body, grp); b.moveTo(gx[k], go[k] - path[k] * sy); } }
          if (z > 0) b.lineTo(xNow, yNow); }
        const h = get(head, grp), zt = Math.max(0, z - 0.1 * span);
        if (z > 0) for (let m = 0; m <= 6; m++) { const zz = zt + (z - zt) * m / 6, yy = this.Y(zz > 0 ? flightX(su, path, zz / zEnd) : path[0], zz); m ? h.lineTo(this.X(zz), yy) : h.moveTo(this.X(zz), yy); }
        const d = get(dots, grp); d.moveTo(xNow + 2, yNow); d.arc(xNow, yNow, 2, 0, TAU);
      }
      const colOf = (key) => (key < 0 ? pal.particle : groupColor(key, GROUPS, pal.light));
      g.lineJoin = 'round'; g.lineWidth = 1;
      for (const [key, pth] of body) { g.strokeStyle = rgb(colOf(key), key < 0 ? (pal.light ? 0.2 : 0.16) : 0.3); g.stroke(pth); }
      g.lineWidth = 1.3;
      for (const [key, pth] of head) { g.strokeStyle = rgb(colOf(key), 0.6); g.stroke(pth); }
      for (const [key, pth] of dots) { g.fillStyle = rgb(colOf(key), 0.97); g.fill(pth); }
    }
    for (const fl of st.list) {
      const p = (st.clock - fl.t0) / fl.dur; if (p < 0 || p > 1) continue;
      const rec = fl.rec;
      if (rec.n > 0 && p > pL && fl.path) {                  // its photons: out from the laser in their own directions (stage plane: z along the beam, x up)
        const age = (p - pL) * fl.dur; if (age < life) {
          const y0 = this.Y(su.geom === 'slits' ? 0 : rec.X0 + su.d * q.lam / 2, su.zL), a = 1 - age / life, colr = st.colorOf ? st.colorOf(rec) : pal.photon;
          g.strokeStyle = rgb(colr, 0.85 * a); g.lineWidth = 1.6;
          for (let k = 0; k < Math.min(rec.n, 4); k++) {
            const u = rec.us[k], az = rec.azimuth + 2.4 * k, dz = Math.sqrt(Math.max(0, 1 - u * u)) * Math.cos(az), r1 = cPx * age, r0 = Math.max(0, r1 - 16);
            g.beginPath(); g.moveTo(xl + dz * r0, y0 - u * r0); g.lineTo(xl + dz * r1, y0 - u * r1); g.stroke();
          }
        }
      }
    }
    const xs = this.X(zEnd) - 1;
    for (const ar of st.arrivals) { const age = st.clock - ar.t; if (age > 0.45) continue; const a = 1 - age / 0.45; g.fillStyle = rgb(pal.atom, a); g.beginPath(); g.arc(xs, this.Y(ar.x, zEnd), 1.5 + 7 * age, 0, TAU); g.fill(); }
    g.restore();
  }

  drawPhoton(f, ppu) {
    const g = this.ctx, pal = f.pal, P = this.plot, su = f.su, q = su.q, ph = f.photon, rec = f.rec;
    const c0 = su.geom === 'slits' ? -su.d * q.lam / 2 : rec.X0, xl = this.X(su.zL), ya = this.Y(c0, su.zL), yb = this.Y(c0 + su.d * q.lam, su.zL), R = 0.62 * P.h, lamPx = Math.max(7, q.lam * ppu), SEG = 48;
    g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip(); g.lineWidth = 1.6;
    const shown = Math.min(ph.n, 6);
    for (let k = 0; k < shown; k++) {
      const age = ph.age - 0.22 * k; if (age <= 0) continue;
      const front = 150 * age;
      for (let m = 0; m < 3; m++) {
        const r = front - m * lamPx; if (r <= 2 || r > R) continue;
        const fade = (1 - r / R) * (1 - 0.28 * m);
        for (const yc of [ya, yb]) for (let s = 0; s < SEG; s++) {
          const th = TAU * (s + 0.5) / SEG, u = Math.cos(th);                 // angle from the laser direction (+x, up on the stage)
          const colr = ph.colorOf ? ph.colorOf(u) : pal.photon;
          g.strokeStyle = rgb(colr, fade * 0.42 * (1 + u * u));
          g.beginPath(); g.arc(xl, yc, r, th - Math.PI / 2 - Math.PI / SEG, th - Math.PI / 2 + Math.PI / SEG); g.stroke();
        }
      }
      if (ph.showDot && front < R * 1.6) {
        const u = rec.us[k], s = Math.sqrt(Math.max(0, 1 - u * u)) * rec.side * (k % 2 ? -1 : 1), cx = xl + s * front, cy = (ya + yb) / 2 - u * front;
        const colr = ph.colorOf ? ph.colorOf(u) : pal.photon, a = Math.max(0, Math.min(1, 1.6 - front / R));
        // the emitted photon as a short wave train along its recorded direction
        g.strokeStyle = rgb(colr, 0.9 * a); g.lineWidth = 1.5; g.beginPath();
        for (let i = 0; i <= 40; i++) { const back = Math.min(front, 46) * i / 40, wig = 3.2 * Math.sin(TAU * back / lamPx) * Math.min(1, back / 6), px = cx - s * back + u * wig, py = cy + u * back + s * wig; i ? g.lineTo(px, py) : g.moveTo(px, py); }
        g.stroke(); g.lineWidth = 1.6;
        g.fillStyle = rgb(colr, 0.25 * a); g.beginPath(); g.arc(cx, cy, 9, 0, TAU); g.fill();
        g.fillStyle = rgb(colr, a); g.beginPath(); g.arc(cx, cy, 4, 0, TAU); g.fill();
        g.strokeStyle = rgb(pal.atom, 0.8 * a); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 4, 0, TAU); g.stroke(); g.lineWidth = 1.6;
      }
    }
    g.restore();
    // What the event does to the atom, as arrows along the laser (the only direction that matters to the fringes):
    // in, the absorbed laser photon (+1); out, the recoil from the emitted one (-u); net, their sum (1 - u), in units of hbar k0.
    if (ph.age < 4 && this.cssW >= 520) {
      const a = Math.min(1, ph.age / 0.25) * Math.min(1, (4 - ph.age) / 0.8), U = 26, one = ph.n === 1 && ph.showDot, bx = Math.max(P.x + 24, this.X(0) - (one ? 112 : ph.showDot ? 76 : 96)), by = P.y + P.h - 34;      // in the corner below the incoming beam, where no wave is drawn
      const arrow = (x, len, col, label, val) => {
        g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; const y1 = by - len, dir = len >= 0 ? 1 : -1;
        if (Math.abs(len) > 1.5) { g.beginPath(); g.moveTo(x, by); g.lineTo(x, y1 + 4 * dir); g.stroke(); g.beginPath(); g.moveTo(x, y1); g.lineTo(x - 4, y1 + 7 * dir); g.lineTo(x + 4, y1 + 7 * dir); g.closePath(); g.fill(); }
        else { g.beginPath(); g.arc(x, by, 2, 0, TAU); g.fill(); }
        g.textAlign = 'center'; g.fillText(label, x, by + 13); if (val) g.fillText(val, x, by + 26);
      };
      g.save(); g.globalAlpha = a; g.font = '500 11px Inter, system-ui, sans-serif';
      g.strokeStyle = pal.dim; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(bx - 14, by); g.lineTo(bx + (one ? 100 : 60), by); g.stroke(); g.setLineDash([]);
      arrow(bx, U, rgb(pal.photon), 'in', '+1');
      if (one) { const u = rec.us[0]; arrow(bx + 40, -u * U, rgb(ph.colorOf ? ph.colorOf(u) : pal.photon), 'out', (u > 0 ? '−' : '+') + Math.abs(u).toFixed(2)); arrow(bx + 80, ph.kick * U, pal.text, 'net', ph.kick.toFixed(2)); }
      else if (ph.showDot) arrow(bx + 44, Math.min(2.1, ph.kick) * U, pal.text, 'net', ph.kick.toFixed(2));
      else { g.fillStyle = pal.text; g.textAlign = 'left'; g.fillText('out: any direction', bx - 14, by - U - 22); g.fillText('net: 0 to 2 ħk₀', bx - 14, by - U - 8); }      // above the arrow: the corner is narrow
      g.restore();
    }
  }

  // Pilot Wave, one atom: the velocity the guiding wave gives a particle, at points of the packet. Each arrow is the
  // tangent of the guided path through its foot, from engine.velocity, in the frame of the stage.
  drawVelocity(f, ppu) {
    const g = this.ctx, pal = f.pal, P = this.plot, c = this.c, su = f.su, zEnd = 2 * su.q.L, v = (f.rec.v || su.q.v) * 1e-3;      // m per ms
    const pxPerMs = P.w / ((c.z1 - c.z0) / v), LEN = 11;
    g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip(); g.strokeStyle = g.fillStyle = rgb(pal.particle, pal.light ? 0.6 : 0.5); g.lineWidth = 1;
    for (let k = -3; k <= 3; k++) {
      const z = f.zc + k * 0.55 * f.sigZ; if (z <= 0 || z >= zEnd) continue;
      const j = Math.min(c.NZ - 1, Math.max(0, Math.floor((z - c.z0) / (c.z1 - c.z0) * c.NZ))), X = this.X(z), t = z / v, sh = su.off(z), rate = su.offRate(z, v);
      for (let Yp = P.y + 9; Yp < P.y + P.h; Yp += 17) {
        const i = Math.min(c.NX - 1, Math.max(0, Math.floor((Yp - P.y) / P.h * c.NX))); if (c.D[i * c.NZ + j] < 0.05 * c.ref) continue;
        const xd = c.x1 - (Yp - P.y) / P.h * (c.x1 - c.x0), vx = f.vel(xd + sh, t) - rate, dx = pxPerMs, dy = -vx * ppu, n = Math.hypot(dx, dy) || 1, ex = dx / n, ey = dy / n;
        const x1 = X + ex * LEN, y1 = Yp + ey * LEN;
        g.beginPath(); g.moveTo(X, Yp); g.lineTo(x1, y1); g.stroke();
        g.beginPath(); g.moveTo(x1 + ex * 2, y1 + ey * 2); g.lineTo(x1 - ex * 3 - ey * 2.4, y1 - ey * 3 + ex * 2.4); g.lineTo(x1 - ex * 3 + ey * 2.4, y1 - ey * 3 - ex * 2.4); g.closePath(); g.fill();
      }
    }
    g.restore();
  }

  drawParticles(f) {
    const g = this.ctx, pal = f.pal, P = this.plot, q = f.su.q, ens = f.ens, n = Math.min(f.nShow, ens.N), zEnd = 2 * q.L, v = (f.rec.v || q.v) * 1e-3;   // m per ms
    g.save(); g.beginPath(); g.rect(P.x - 2, P.y, P.w + 4, P.h); g.clip();
    const zOf = (i) => f.zc + GZ[i % 512] * f.sigZ * 0.75;
    // paths already travelled
    const nPaths = Math.min(n, f.pathsDrawn);
    if (nPaths > 0) {
      g.lineWidth = 1; g.strokeStyle = rgb(pal.particle, pal.light ? 0.3 : 0.26);
      for (let i = 0; i < nPaths; i++) {
        const zi = Math.min(zEnd, zOf(i)); if (zi <= 0) continue;
        const kMax = Math.min(ens.NT, Math.floor(zi / zEnd * ens.NT)), o = i * (ens.NT + 1);
        g.beginPath(); g.moveTo(this.X(0), this.Y(ens.paths[o]));
        for (let k = 1; k <= kMax; k++) g.lineTo(this.X(zEnd * k / ens.NT), this.Y(ens.paths[o + k], zEnd * k / ens.NT));
        g.lineTo(this.X(zi), this.Y(pathAt(ens, i, zi / v), zi)); g.stroke();
      }
      if (f.pathsDrawn > 0) {                      // the atom's own path, stronger
        const zi = Math.min(zEnd, f.zc);
        if (zi > 0) { const kMax = Math.floor(zi / zEnd * ens.NT); g.strokeStyle = rgb(pal.atom, 0.9); g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.X(0), this.Y(ens.paths[0])); for (let k = 1; k <= kMax; k++) g.lineTo(this.X(zEnd * k / ens.NT), this.Y(ens.paths[k], zEnd * k / ens.NT)); g.lineTo(this.X(zi), this.Y(pathAt(ens, 0, zi / v), zi)); g.stroke(); }
      }
    }
    const r = n > 250 ? 1.3 : n > 80 ? 1.6 : 2;
    g.fillStyle = rgb(pal.particle, 0.9);
    for (let i = n - 1; i >= 0; i--) {
      const z = zOf(i); if (z < this.c.z0) continue;
      const zi = Math.min(zEnd, z), x = zi <= 0 ? ens.paths[i * (ens.NT + 1)] : pathAt(ens, i, zi / v), X = this.X(zi), Y = this.Y(x, zi);
      if (i === 0) {
        g.fillStyle = rgb(pal.atom); g.beginPath(); g.arc(X, Y, 3.4, 0, TAU); g.fill();
        g.strokeStyle = rgb(pal.photon); g.lineWidth = 1.6; g.beginPath(); g.arc(X, Y, 6.5, 0, TAU); g.stroke();
      } else { g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); }
    }
    g.restore();
  }
}
