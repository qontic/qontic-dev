// Many Worlds record tree (bottom panel) of the gas-decoherence app. The weights come from js/physics/record-tree.js and the
// geometry from js/render/fork-layout.js and js/render/fork-stem.js; nothing here changes a weight, the record or the prediction.
//   - each molecule splits every branch twice: by its gas records (k = 0, 1, 2, ≥ 3 collisions), a fork that opens by
//     arccos R₁ (R₁ = |γ|, the overlap of the path records the gas holds), then by its screen bin (orthogonal records: 90°);
//     the same two splits repeat for every molecule, so the tree is self-similar; a branch's thickness is its Born weight;
//   - Followed without a selection draws the followed history as a stem (drawStem): the last molecules' splits from left to
//     right, the followed child straight along the stem, its siblings (dimmed) at their true angles, each with a bush of its
//     own future splits, and at the tip the splits the next molecule will make. A new detection grows at the tip;
//   - Global draws the symmetric upward tree; selecting a branch lights its history and dims the others to 25 % (they never
//     vanish), and zooming re-roots the drawing at the fork that holds the selected branch, with a stub at the trunk for
//     the weight of everything outside the drawing.
// The scale depends only on the canvas and the number of levels, so a fork opens and closes in place as the pressure changes.
import { layoutForks } from './fork-layout.js?v=2.12.0';
import { layoutStem } from './fork-stem.js?v=2.12.0';
import { subtreeAt, stemSteps } from '../physics/record-tree.js?v=2.12.0';
import { COLORS, THEME } from './palette.js?v=2.12.0';
import { LabelRegistry } from '../ui/labels.js?v=2.12.0';

const CLASS_COLORS = [COLORS.unread, COLORS.gasPale, COLORS.gas, COLORS.gasDeep];   // 0, 1, 2, 3+ gas records
const prefix = (p, q) => p.length <= q.length && p.every((v, i) => v === q[i]);
const LEVELS = 3;        // forks drawn above the trunk of a zoomed tree; Global draws min(6, 2 × molecules)
const DECAY = 0.62;      // length of a branch relative to its parent
const TRUNK = 0.4;       // trunk length in units of the first branch
const NEUTRAL = '#c9dbe5';
const SIDE = 0.72, BUSH = 0.7;   // stem: a sibling's length, and the decay of its bush, in stem steps

/** Half-width and height of the widest tree with `depth` levels (every fork open to 90°), in units of the first branch. */
function extent(depth) {
  let half = 0, x = 0, up = 0;
  for (let i = 0; i < depth; i++) { const len = DECAY ** i; x += len * Math.sin(Math.min(Math.PI, (i + 1) * Math.PI / 4)); half = Math.max(half, x); up += len; }
  return { half, up };
}
/** The record class of a path (the last class entry at or before its end): it sets a branch's colour. */
const classOf = path => (path && path.length ? path[Math.floor((path.length - 1) / 2) * 2] : null);
const pct = w => `${(100 * w).toFixed(w < 0.1 ? 1 : 0)} %`;
const recordName = (k, last) => `${k}${last ? '+' : ''} record${k === 1 && !last ? '' : 's'}`;

export class ForkTreeView {
  constructor(canvas) { this.canvas = canvas; this.c = canvas.getContext('2d'); this.tree = null; this.zoom = []; this.sel = null; this.segments = []; this.forks = []; this.labels = new LabelRegistry(); this.binText = null; this.molecules = 2; this.stem = null; this.key = ''; }
  setTree(T) { this.tree = T; }
  zoomTo(path) { this.zoom = path ? [...path] : []; }
  select(path) { this.sel = path; }
  /** b → the bin's x range as text, for the labels of screen-bin forks. */
  setBinText(f) { this.binText = f; }
  /** Molecules shown (G): the stem's generations, and 2G levels (at most 6) of the global tree. */
  setMolecules(n) { this.molecules = n; }
  /** null, or the followed history as a stem: { records: [[k, b], …] oldest first, grow 0…1, slid, older, number: i → molecule number }. */
  setStem(stem) { this.stem = stem; }

  /** Absolute weight of the node at `path`. */
  weightOf(path) { const T = this.tree; return path.reduce((w, v, i) => w * (i % 2 ? T.classes[path[i - 1]].bins[v] : T.classes[v].weight), 1); }

  draw(dpr) {
    const cv = this.canvas, W = cv.clientWidth, H = cv.clientHeight, T = this.tree;
    if (!W || !H || !T) return;
    // nothing changed since the last frame: keep the picture (a deep tree has thousands of branches)
    const key = JSON.stringify([THEME.version, W, H, dpr, T.bins, T.recordOverlap, T.classes.map(c => c.weight), this.molecules, this.zoom, this.sel, this.stem && { ...this.stem, number: this.stem.number(0) }]);
    if (key === this.key && cv.width === Math.round(W * dpr)) return;
    this.key = key;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = this.c; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.globalAlpha = 1; c.setLineDash([]);
    if (this.stem) { this.drawStem(c, W, H, T); return; }
    const zoom = this.zoom, levels = Math.min(6, 2 * this.molecules), depth = Math.max(1, Math.min(zoom.length ? LEVELS : levels, Math.max(1, 2 * this.molecules - zoom.length))), E = extent(depth);
    const padTop = 22, padBottom = 22, padX = 14, legW = Math.min(190, Math.max(130, 0.3 * W));   // a key column on the left: the labels never sit on branches
    const k = Math.max(8, Math.min((W - legW - 2 * padX) / (2 * E.half), (H - padTop - padBottom) / (E.up + TRUNK)));   // px per first-branch length
    const thick = Math.max(6, Math.min(30, 0.26 * k)), ox = legW + (W - legW) / 2, oy = H - padBottom - TRUNK * k, px = (x, y) => [ox + x * k, oy + y * k];
    const L = layoutForks(subtreeAt(T, zoom), { direction: -Math.PI / 2, maxDepth: depth, thickness: 1, minThickness: 0.2 / thick, lengthDecay: DECAY, maxSegments: 9000 });
    this.forks = L.forks;
    this.segments = L.segments.map(s => ({ ...s, path: s.aggregated ? null : [...zoom, ...s.path], count: s.aggregated ? s.data.count : 0,
      p0: px(s.x0, s.y0), p1: px(s.x1, s.y1), width: s.weight * thick }));
    const lit = s => !this.sel || (s.path && (prefix(s.path, this.sel) || prefix(this.sel, s.path)));

    // trunk: the state before the next split (the zoom node), and a stub for everything outside the drawing
    const inside = zoom.length ? this.weightOf(zoom) : 1, base = px(0, TRUNK), root = px(0, 0);
    c.lineCap = 'round';
    if (zoom.length) {
      const stub = [base[0] + 0.42 * k, base[1] - 0.12 * k];
      c.strokeStyle = NEUTRAL; c.globalAlpha = 0.25; c.lineWidth = Math.max(2, Math.min(1.5 * thick, thick * (1 - inside) / Math.max(inside, 1e-9)));
      c.beginPath(); c.moveTo(...base); c.lineTo(...stub); c.stroke();
    }
    c.strokeStyle = zoom.length ? CLASS_COLORS[classOf(zoom)] : NEUTRAL; c.globalAlpha = 0.92; c.lineWidth = thick;
    c.beginPath(); c.moveTo(...base); c.lineTo(...root); c.stroke();

    for (const pass of [false, true]) for (const s of this.segments) {    // dimmed branches first, lit ones on top
      const on = lit(s); if (on !== pass || !(s.weight > 0)) continue;
      const w = Math.max(1, s.width), faint = Math.min(1, Math.max(0.35, s.width));   // a branch thinner than a pixel is drawn fainter
      c.strokeStyle = s.aggregated ? '#5f7482' : CLASS_COLORS[classOf(s.path)]; c.globalAlpha = (on ? (s.data?.kind === 'bin' ? 0.85 : 0.95) : 0.25) * faint;
      c.lineWidth = w; c.lineCap = w > 3 ? 'round' : 'butt';
      c.beginPath(); c.moveTo(...s.p0); c.lineTo(...s.p1); c.stroke();
    }
    c.globalAlpha = 1;

    // labels: a key in the left column (the first fork's branches with their weights), what the fork is, and what thickness encodes
    this.labels.begin();
    const first = this.segments.filter(s => s.depth === 1 && !s.aggregated), recordFork = zoom.length % 2 === 0, keys = [];
    if (recordFork) { for (const s of first) if (s.weight > 0) keys.push([`${recordName(s.data.k, s.data.last)} ${pct(s.weight)}`, CLASS_COLORS[classOf(s.path)]]); }
    else {
      const chosen = first.filter(s => this.sel && lit(s)), pick = chosen.length && chosen.length <= 4 ? chosen : first.slice().sort((a, b) => b.weight - a.weight).slice(0, 4);
      for (const s of pick) keys.push([`${this.binText ? this.binText(s.data.b) + ' · ' : ''}${pct(s.weight)}`, CLASS_COLORS[classOf(s.path)]]);
    }
    if (zoom.length) keys.push([`other branches ${pct(1 - inside)}`, '#8fa9b6']);
    const m = Math.floor(zoom.length / 2) + 1;
    drawKey(c, `molecule ${m}: ${recordFork ? 'gas records' : 'screen bin'}`, keys, 8, 12, legW - 12, H - padBottom - 16);
    this.labels.add('encoding', `thickness: Born weight${zoom.length ? ' within this branch' : ''}`, 2, H - 9, { priority: 40, color: COLORS.dim, offsets: [[0, 0]] });
    const thin = this.segments.filter(s => s.aggregated && s.weight > 0).reduce((a, s) => a + s.count, 0);
    if (thin) this.labels.add('thin', `grey: ${thin} thin merged`, W - padX + 6, H - 9, { priority: 30, color: COLORS.dim, align: 'right', offsets: [[0, 0]] });
    this.labels.end(c, { x: 0, y: 0, w: W, h: H });
  }

  /**
   * The followed history as a stem (the shared recipe of the Q-Ontic comparative apps). Every molecule adds two splits from
   * left to right: the gas-record fork, then the screen fan. The followed child runs along the stem; the siblings leave at
   * their true angles, dimmed, each with a bush of its own future splits; the tip carries the splits of the next molecule.
   */
  drawStem(c, W, H, T) {
    const S = this.stem, G = Math.max(1, this.molecules), records = S.records, g = S.grow ?? 1;
    const padL = 26, padR = 14, padTop = 24, padBottom = 36, lead = 0.55;
    const steps = stemSteps(T, records);
    if (steps.length) { steps[steps.length - 2].grow = Math.min(1, 2 * g); steps[steps.length - 1].grow = Math.max(0, Math.min(1, 2 * g - 1)); }
    // every sibling carries its own future: three more splits after a gas-record sibling, two after a likely screen bin
    const bush = (kid, end, angle, depth, length) => layoutForks(subtreeAt(T, kid.path), { origin: end, direction: angle, length, lengthDecay: BUSH, maxDepth: depth, thickness: 1,
      minThickness: 0.012 / Math.max(0.02, kid.weight) }).segments;
    const L = layoutStem(steps, { stemLength: 1, sideLength: SIDE, bush: (kid, s, end, angle) => (kid.weight > 2e-4 ? bush(kid, end, angle, kid.kind === 'record' ? 3 : kid.weight >= 0.04 ? 2 : 1, SIDE * BUSH)
      .map(q => ({ x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, weight: q.weight * kid.weight, inner: q.depth, aggregated: q.aggregated, data: q.data })) : []) });
    const tip = L.nodes.at(-1), full = records.flat();
    const next = g >= 1 ? layoutForks(subtreeAt(T, full), { origin: tip, direction: 0, length: SIDE, lengthDecay: BUSH, maxDepth: 3, thickness: 1, minThickness: 0.012 }).segments : [];
    // scale: the stem fills the width; the height limits it only when the branches of this history reach far
    let reach = 1.15; for (const q of [...L.segments, ...next]) reach = Math.max(reach, Math.abs(q.y0), Math.abs(q.y1));
    const u = Math.max(18, Math.min((W - padL - padR) / (2 * G + lead + 1.15), (H - padTop - padBottom) / (2 * reach + 0.1)));   // px per stem step
    const thick = Math.max(6, Math.min(12, 0.14 * u)), y0 = padTop + (H - padTop - padBottom) / 2;
    const x0 = padL + lead * u + (S.slid ? 2 * u * (1 - Math.min(1, g * 1.4)) : 0), px = (x, y) => [x0 + x * u, y0 + y * u];   // a new generation enters from the right
    this.forks = L.forks.map(f => ({ path: steps[f.step].path, alpha: f.alpha, gamma: f.gamma }));
    this.segments = L.segments.map(s => ({ path: s.aggregated ? null : s.data.path, depth: s.step + 1 + (s.inner || 0), weight: s.weight, aggregated: !!s.aggregated, count: s.data.count || 0,
      data: s.data, p0: px(s.x0, s.y0), p1: px(s.x1, s.y1), width: s.stem ? thick : s.weight * thick, stem: s.stem, step: s.step, bush: !!s.bush }));
    for (const q of next) this.segments.push({ path: q.aggregated ? null : q.data.path, depth: steps.length + q.depth, weight: q.weight, aggregated: q.aggregated, count: q.data.count || 0,
      data: q.data, p0: px(q.x0, q.y0), p1: px(q.x1, q.y1), width: q.weight * thick, stem: false, step: steps.length, tip: true });

    // trunk: everything recorded before the molecules shown
    c.lineCap = 'round'; c.strokeStyle = NEUTRAL; c.globalAlpha = 0.9; c.lineWidth = thick; c.beginPath(); c.moveTo(padL, y0); c.lineTo(x0, y0); c.stroke();
    for (const pass of [false, true]) for (const s of this.segments) {    // side branches first, the stem on top
      if (!!s.stem !== pass || !(s.weight > 0)) continue;
      const len = Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]); if (len < 0.75) continue;
      const w = Math.max(1.2, s.width), faint = Math.min(1, 0.6 + 0.4 * s.width);
      c.strokeStyle = s.aggregated ? '#5f7482' : CLASS_COLORS[classOf(s.path)] || NEUTRAL; c.globalAlpha = s.stem ? 0.96 : (s.bush || s.tip ? 0.5 * faint : 0.55);
      c.lineWidth = w; c.lineCap = w > 3 ? 'round' : 'butt';
      c.beginPath(); c.moveTo(...s.p0); c.lineTo(...s.p1); c.stroke();
    }
    c.globalAlpha = 1;
    // the events along the stem: a ring where the gas records the path, a dot where the screen records the molecule
    L.nodes.slice(0, -1).forEach((q, s) => {
      if ((steps[s].grow ?? 1) <= 0) return;
      const [x, y] = px(q[0], q[1]); c.beginPath(); c.arc(x, y, steps[s].kind === 'record' ? 0.34 * thick : 0.2 * thick, 0, 2 * Math.PI);
      if (steps[s].kind === 'record') { c.fillStyle = COLORS.bg; c.fill(); c.strokeStyle = '#eef7fb'; c.lineWidth = 1.5; c.stroke(); } else { c.fillStyle = '#eef7fb'; c.fill(); }
    });

    this.labels.begin();
    const bg = 'rgba(7,19,29,0.82)', n = records.length;
    for (let i = 0; i < n; i++) {   // each generation is named by its molecule; the newest one also names its two followed records
      const xm = px(2 * i + 1, 0)[0]; if (xm > W - 20 || xm < padL) continue;
      this.labels.add('gen' + i, `molecule ${S.number(i).toLocaleString('en-US')}`, xm, H - padBottom + 9, { priority: 55 - (n - i), color: i === n - 1 ? COLORS.text : COLORS.dim, align: 'center', offsets: [[0, 0]] });
    }
    if (n && g >= 1) {   // the newest molecule's two followed records, named in the top line (never on the branches)
      const [mk, bn] = [2 * n - 2, 2 * n - 1].map(s => this.segments.find(q => q.stem && q.step === s));
      c.save();c.strokeStyle='#ffffff';c.lineWidth=2;c.beginPath();c.moveTo(...bn.p0);c.lineTo(...bn.p1);c.stroke();
      c.fillStyle='#ffe9a7';c.beginPath();c.arc(...bn.p1,3.8,0,Math.PI*2);c.fill();c.restore();
      drawKey(c, null, [[`followed: ${recordName(mk.data.k, mk.data.last)} ${pct(mk.weight)}`, CLASS_COLORS[mk.data.k]], [`then ${this.binText ? this.binText(bn.data.b) : 'bin ' + bn.data.b} ${pct(bn.weight)}`, '#ffe9a7']], 2, 9, W - 4, 20, true);
    }
    this.labels.add('encoding', `trunk: ${S.older > 0 ? S.older.toLocaleString('en-US') + ' earlier molecules' : 'the start'} · thickness: Born weight at each split · dimmed: the other branches`, 2, H - 9, { priority: 40, color: COLORS.dim, offsets: [[0, 0]] });
    this.labels.end(c, { x: 0, y: 0, w: W, h: H });
  }

  /** The branch nearest to (x, y) in canvas CSS pixels, within 7 px of its edge: { path } or null. */
  hit(x, y) {
    let best = null, bd = Infinity;
    for (const s of this.segments) {
      if (!s.path) continue;
      const [ax, ay] = s.p0, [bx, by] = s.p1, dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy)));
      const dist = Math.hypot(x - ax - t * dx, y - ay - t * dy) - Math.max(1, s.width) / 2;
      if (dist < 7 && dist < bd) { bd = dist; best = s; }
    }
    return best;
  }
}

/** A key: an optional heading, then swatch + text rows (or one row of items when inline), clipped to its box by wrapping. */
function drawKey(c, head, items, x, y, w, maxY, inline = false) {
  c.save(); c.font = '400 12px Inter, Arial, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
  if (head) { c.fillStyle = COLORS.dim; c.fillText(head, x, y); y += 18; }
  let cx = x;
  for (const [t, col] of items) {
    c.font = '600 12px Inter, Arial, sans-serif'; const tw = c.measureText(t).width + 16;
    if (inline) { if (cx > x && cx + tw > x + w) break; c.fillStyle = col; c.fillRect(cx, y - 4, 9, 9); c.fillText(t, cx + 13, y); cx += tw + 14; continue; }
    if (y > maxY) break;
    c.fillStyle = col; c.fillRect(x, y - 4, 9, 9); c.fillText(t, x + 13, y); y += 17;
  }
  c.restore();
}
