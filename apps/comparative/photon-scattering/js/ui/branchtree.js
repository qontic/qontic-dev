// Many Worlds, live: the tree of branches as atoms pass the laser one after another.
//
// A node has M children, one for each range of the photon record that the page tells apart (model.liveBins). A child's
// place across the picture is the midpoint of its cumulative Born weight, and the width of its line goes as the square
// root of its weight. The subtree of a child is the subtree of its parent, shorter by the factor R along the picture and
// narrower by the factor SY across it, so the figure is self-similar: the tree seen from any node looks like the tree
// seen from the root.
//
// Growth. The tree starts as one line. Each atom that passes the laser adds a generation (1, M, M^2, ... tips). Once G
// generations are on the canvas (M^G <= TIPS) the view moves instead: it slides into the child that was recorded for the
// oldest atom still drawn, while one more generation grows at the tips. By self-similarity the move ends on the same
// picture, one generation later. The recorded history is the white line.
//
// The canvas shows at most G generations; the number of branches is M^n for all n atoms and is kept by the page
// (model.branchCount), not counted from the picture.
import { rgb } from '../render/palette.js?v=0.14.1';

const R = 0.62, SY = 0.42, TIPS = 6000, STEP_MS = 250, WIDTH = 0.5;      // WIDTH: line width of a generation relative to the one before

export class BranchTree {
  constructor(canvas) { this.cv = canvas; this.M = 0; this.sig = ''; this.reset(); }
  reset() { this.path = []; this.queue = []; this.anim = null; this.stale = true; this.steps = 0; }
  // weights: Born weights of the live photon-record ranges; colors: one [r, g, b] for each
  configure(weights, colors, pal) {
    const sig = weights.map((w) => w.toFixed(6)).join(',');
    if (sig !== this.sig) {
      this.sig = sig; this.M = weights.length; this.w = weights.slice(); this.c = []; let acc = 0;
      for (const w of weights) { this.c.push(acc + w / 2); acc += w; }
      this.G = this.M < 2 ? 1 : Math.max(1, Math.floor(Math.log(TIPS) / Math.log(this.M) + 1e-9));
      this.reset();
    }
    const ck = colors.map((c) => c.join()).join('|') + pal.light;
    if (ck !== this.ck) { this.ck = ck; this.colors = colors; this.pal = pal; this.stale = true; }
  }
  // one atom has passed the laser and its photon record fell in range k (index into the live ranges)
  push(k) { if (this.M < 2) return; this.queue.push(k); if (this.queue.length > 6) this.queue.splice(0, this.queue.length - 6); }
  busy() { return !!this.anim || this.queue.length > 0 || this.stale; }
  depth() { return this.path.length; }

  // advance the animation and draw; returns true while more frames are wanted
  frame(now) {
    if (!this.anim && this.queue.length) this.anim = { k: this.queue.shift(), t0: now, zoom: this.path.length >= this.G };
    let phi = 0;
    if (this.anim) {
      phi = Math.min(1, (now - this.anim.t0) / STEP_MS);
      if (phi >= 1) { this.path.push(this.anim.k); if (this.anim.zoom) this.path.shift(); this.anim = null; this.steps++; phi = 0; this.stale = true; }
    }
    if (this.anim || this.stale) this.draw(phi);
    this.stale = false;
    return this.busy();
  }

  draw(phi) {
    const cv = this.cv, r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(60, r.width), h = Math.max(40, r.height);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'), pal = this.pal, M = this.M, G = this.G; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, w, h); g.lineCap = 'round';
    const X0 = Math.max(26, 0.07 * w), yc = h / 2, hist = pal.light ? [16, 28, 36] : [255, 255, 255];
    if (M < 2) { g.strokeStyle = rgb(pal.wave, 0.9); g.lineWidth = 5; g.beginPath(); g.moveTo(0, yc); g.lineTo(w, yc); g.stroke(); return; }
    let span = 0; for (let l = 0; l < G; l++) span += R ** l;
    const Lx = (w - X0 - 10) / span, Hy = (h - 16) * (1 - SY) / (1 - SY ** G) / 1.0, W0 = Math.max(1.6, Math.min(3.2, h / 60));
    const a = this.anim, zoom = a && a.zoom, e = phi * phi * (3 - 2 * phi);         // eased
    // the view: during a move the recorded child of the root slides to the root's place and its subtree grows to full size
    let tx = (x) => x, ty = (y) => y, ws = 1;
    if (zoom) {
      const k0 = this.path[0], Cx = X0 + Lx, Cy = yc + Hy * (this.c[k0] - 0.5), sx = R ** -e, sy = SY ** -e, ax = Cx + (X0 - Cx) * e, ay = Cy + (yc - Cy) * e;
      tx = (x) => ax + (x - Cx) * sx; ty = (y) => ay + (y - Cy) * sy; ws = WIDTH ** -e;
    }
    // edges are gathered by generation and child, so that each set is one stroke
    const sets = new Map();
    const seg = (key, x0, y0, x1, y1, part) => {
      let p = sets.get(key); if (!p) sets.set(key, (p = new Path2D()));
      const X0_ = tx(x0), Y0_ = ty(y0), X1_ = tx(x1), Y1_ = ty(y1), xm = (X0_ + X1_) / 2;
      p.moveTo(X0_, Y0_);
      if (part >= 1) p.bezierCurveTo(xm, Y0_, xm, Y1_, X1_, Y1_);
      else {            // the first part of the same curve (de Casteljau)
        const t = part, ax = X0_ + (xm - X0_) * t, bx = xm, by = Y0_ + (Y1_ - Y0_) * t, cx = xm + (X1_ - xm) * t;
        const abx = ax + (bx - ax) * t, aby = Y0_ + (by - Y0_) * t, bcx = bx + (cx - bx) * t, bcy = by + (Y1_ - by) * t;
        p.bezierCurveTo(ax, Y0_, abx, aby, abx + (bcx - abx) * t, aby + (bcy - aby) * t);
      }
    };
    const walk = (l, x, y, lmax, last, tag, skip) => {
      if (l >= lmax) return;
      const L = Lx * R ** l, Hs = Hy * SY ** l, part = l === lmax - 1 ? last : 1;
      for (let k = 0; k < M; k++) {
        if (l === 0 && k === skip) continue;
        const x1 = x + L, y1 = y + Hs * (this.c[k] - 0.5);
        seg(tag + l + ':' + k, x, y, x1, y1, part);
        if (part >= 1) walk(l + 1, x1, y1, lmax, last, tag, -1);
      }
    };
    const shown = this.path.length;
    if (zoom) {
      const k0 = this.path[0], Cx = X0 + Lx, Cy = yc + Hy * (this.c[k0] - 0.5);
      walk(0, X0, yc, G, 1, 'f', k0);                       // the other children of the root: they leave the picture
      seg('s0:' + k0, X0, yc, Cx, Cy, 1); walk(1, Cx, Cy, G + 1, Math.max(0.001, e), 's', -1);
    } else walk(0, X0, yc, a ? shown + 1 : shown, a ? Math.max(0.001, e) : 1, 's', -1);
    // The children that leave grow with the view and would be cut by the edge of the strip. They are drawn apart, behind a
    // mask that is clear 2 px from the top and bottom edge; its soft part widens from the margin of the tree at rest (8 px),
    // so nothing jumps when a move starts. The recorded child and its subtree stay inside the margin during the whole move.
    const draw = (c, leaving) => { for (const [key, p] of sets) {
      const fade = key[0] === 'f'; if (fade !== leaving) continue; const l = Number(key.slice(1, key.indexOf(':'))), k = Number(key.slice(key.indexOf(':') + 1));
      c.lineCap = 'round'; c.strokeStyle = rgb(this.colors[k], (fade ? 1 - e : 1) * (pal.light ? 0.85 : 0.8) * (l === 0 ? 1 : l === 1 ? 0.8 : 0.6));
      c.lineWidth = Math.max(0.3, W0 * Math.sqrt(this.w[k] * M) * WIDTH ** l * ws); c.stroke(p);
    } };
    if (zoom) {
      const m = (this.off ||= document.createElement('canvas')), o = m.getContext('2d'); if (m.width !== cv.width || m.height !== cv.height) { m.width = cv.width; m.height = cv.height; }
      o.setTransform(dpr, 0, 0, dpr, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); draw(o, true);
      const soft = 8 + 0.3 * h * Math.min(1, 4 * e), mask = o.createLinearGradient(0, 0, 0, h);
      for (const [y, a0] of [[0, 0], [2, 0], [soft, 1], [h - soft, 1], [h - 2, 0], [h, 0]]) mask.addColorStop(Math.min(1, Math.max(0, y / h)), `rgba(0,0,0,${a0})`);
      o.globalCompositeOperation = 'destination-in'; o.fillStyle = mask; o.fillRect(0, 0, w, h);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m, 0, 0); g.restore();
    }
    draw(g, false);
    // the trunk and the recorded history
    const hp = new Path2D(); hp.moveTo(Math.min(0, tx(X0)), ty(yc)); hp.lineTo(tx(X0), ty(yc));
    g.strokeStyle = rgb(pal.wave, 0.9); g.lineWidth = W0 * ws; if (!shown && !a) { g.stroke(hp); }
    let x = X0, y = yc, tipX = tx(x), tipY = ty(y);
    const list = a ? [...this.path, a.k] : this.path;
    list.forEach((k, l) => {
      const x1 = x + Lx * R ** l, y1 = y + Hy * SY ** l * (this.c[k] - 0.5), part = a && l === list.length - 1 ? Math.max(0.001, e) : 1;
      const sx0 = tx(x), sy0 = ty(y), sx1 = tx(x1), sy1 = ty(y1), xm = (sx0 + sx1) / 2;
      if (part >= 1) { hp.bezierCurveTo(xm, sy0, xm, sy1, sx1, sy1); tipX = sx1; tipY = sy1; }
      else { const t = part, ax = sx0 + (xm - sx0) * t, by = sy0 + (sy1 - sy0) * t, cx = xm + (sx1 - xm) * t, abx = ax + (xm - ax) * t, aby = sy0 + (by - sy0) * t, bcx = xm + (cx - xm) * t, bcy = by + (sy1 - by) * t; tipX = abx + (bcx - abx) * t; tipY = aby + (bcy - aby) * t; hp.bezierCurveTo(ax, sy0, abx, aby, tipX, tipY); }
      x = x1; y = y1;
    });
    if (list.length) {
      g.strokeStyle = rgb(pal.bg, 0.55); g.lineWidth = 4.2; g.stroke(hp);
      g.strokeStyle = rgb(hist, 0.98); g.lineWidth = 1.6; g.stroke(hp);
      g.fillStyle = rgb(hist); g.beginPath(); g.arc(tipX, tipY, 3, 0, 2 * Math.PI); g.fill();
    }
  }
}
