import { pct } from '../ui/format.js?v=2.14.2';
// The teaching screen in the G3 plane (right of the stage, same x) and the cumulative histogram with theory.
// After a physical parameter changes, the previous run's histogram stays as a faint ghost, labelled with its settings,
// until Reset. Text goes through the label registry (js/ui/labels.js).
// Expected counts per bin = N ∫_bin P dx, with P from the harmonics (detector resolution included) normalised over the
// counted screen [−w, w]; histogram and theory share bins and normalisation. Views: all molecules, those with no gas
// collision (k = 0), those with at least one (k ≥ 1), and the three side by side on matched coordinates.
import { COLORS, THEME, collisionColor } from './palette.js?v=2.14.2';
import { clickVisibility } from '../ui/plots.js?v=2.14.2';

const FLASH = 0.45;
const SUBSETS = { all: { label: 'All molecules', short: 'All', color: COLORS.text, fill: 'rgba(219,232,239,0.78)' },
  k0: { label: 'No collision', short: 'k = 0', color: COLORS.unread, fill: 'rgba(219,232,239,0.78)' },
  k1: { label: '≥ 1 collision', short: 'k ≥ 1', color: COLORS.gas, fill: 'rgba(240,162,74,0.78)' } };
const inSubset = (e, s) => s === 'all' || (s === 'k0' ? e.ncol === 0 : e.ncol > 0);
export function jitter(id) { let h = Math.imul(id + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }

export class DetectorView {
  constructor(canvas) { this.canvas = canvas; this.c = canvas.getContext('2d'); this.dots = document.createElement('canvas'); this.key = ''; this.drawnUpTo = 0; this.last = null; }

  render(S, top, bottom, labels) {
    const cv = this.canvas, dpr = S.dpr, W = S.cssW ?? cv.clientWidth, H = S.cssH ?? cv.clientHeight;   // cssW/cssH: drawing off screen (render mode)
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); this.key = ''; }
    const c = this.c; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.lineWidth = 1; c.lineCap = 'butt'; c.lineJoin = 'miter'; c.setLineDash([]); c.clearRect(0, 0, W, H); labels.begin();
    const { record } = S, w = S.w, mid = (top + bottom) / 2, half = (bottom - top) / 2, yOf = x => mid - x / w * half;
    const subsets = S.detView === 'combined' ? ['all', 'k0', 'k1'] : [S.detView], colW = (W - 4) / subsets.length;
    const cols = subsets.map((subset, i) => { const x0 = 2 + i * colW, stripW = Math.max(16, Math.min(80, colW * (subsets.length > 1 ? 0.3 : 0.26))); return { subset, x0, stripW, hx0: x0 + stripW + 6, hx1: x0 + colW - (subsets.length > 1 ? 6 : 10) }; });
    this.paintDots(S, cols, yOf, dpr, W, H, top, bottom);
    for (const col of cols) { c.fillStyle = '#0a1c28'; c.fillRect(col.x0, top, col.stripW, bottom - top); }
    c.drawImage(this.dots, 0, 0, W, H);
    for (const col of cols) { c.strokeStyle = '#2b5368'; c.lineWidth = 1; c.strokeRect(col.x0 + 0.5, top + 0.5, col.stripW - 1, bottom - top - 1); }
    const hits = record.hits, ev = record.events;
    for (let i = hits.length - 1; i >= 0 && i >= hits.length - 40; i--) {
      const e = ev[hits[i]], age = S.wallTime - e.tWall; if (!(age < FLASH)) break;
      const k = 1 - age / FLASH;
      for (const col of cols) if (inSubset(e, col.subset)) { c.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * k})`; c.beginPath(); c.arc(col.x0 + 3 + (col.stripW - 6) * jitter(e.id), yOf(e.hit), 1.5 + 3.5 * k, 0, 2 * Math.PI); c.fill(); }
    }
    const bins = S.bins, out = [];
    const columns = cols.map(col => { const counts = record.histogram(bins, w, col.subset), n = counts.reduce((a, b) => a + b, 0), prob = S.theoryBins(col.subset, bins);
      return { ...col, counts, n, expected: Array.from(prob, q => q * Math.max(n, 1e-9)) }; });
    const ghost = S.ghost && S.detView !== 'combined' ? S.ghost : null;
    const peak = Math.max(1, ...columns.flatMap(col => [...col.expected, ...col.counts]), ...(ghost ? ghost.counts.map(v => v * Math.max(1, columns[0].n) / Math.max(1, ghost.n)) : [])) * 1.08, binH = (bottom - top) / bins;
    for (const col of columns) {
      const sx = (col.hx1 - col.hx0) / peak, info = SUBSETS[col.subset];
      c.fillStyle = '#0a1c28'; c.fillRect(col.hx0, top, col.hx1 - col.hx0, bottom - top);
      if (ghost && col === columns[0]) {   // the previous run, scaled to the same number of clicks
        const gb = ghost.counts.length, gh = (bottom - top) / gb, k = Math.max(1, col.n) / Math.max(1, ghost.n);
        c.strokeStyle = 'rgba(219,232,239,0.35)'; c.lineWidth = 1; c.beginPath();
        for (let b = 0; b < gb; b++) { const y0 = bottom - (b + 1) * gh, x = col.hx0 + ghost.counts[b] * k * sx; if (b === 0) c.moveTo(x, y0 + gh); else c.lineTo(x, y0 + gh); c.lineTo(x, y0); }
        c.stroke();
        labels.add('ghost', ghost.text, col.hx1, bottom - 10, { priority: 20, align: 'right', color: COLORS.dim, background: 'rgba(7,19,29,0.8)' });
      }
      c.fillStyle = info.fill;
      for (let b = 0; b < bins; b++) if (col.counts[b]) c.fillRect(col.hx0, bottom - (b + 1) * binH + 0.5, col.counts[b] * sx, Math.max(1, binH - 1));
      if (col.n > 0) {
        c.strokeStyle = COLORS.theory; c.lineWidth = 1.5; c.beginPath();
        for (let b = 0; b < bins; b++) { const y0 = bottom - (b + 1) * binH, y1 = y0 + binH, x = col.hx0 + col.expected[b] * sx; if (b === 0) c.moveTo(x, y1); else c.lineTo(x, y1); c.lineTo(x, y0); }
        c.stroke();
      }
      c.strokeStyle = COLORS.axis; c.lineWidth = 1; c.beginPath(); c.moveTo(col.hx0, bottom + 0.5); c.lineTo(col.hx1, bottom + 0.5); c.stroke();
      if (col === columns.at(-1)) labels.add('peak', String(Math.round(peak / 1.08)), col.hx1, bottom + 11, { priority: 10, align: 'right', color: COLORS.dim, offsets: [[0, 0]] });
      labels.add('n-' + col.subset, columns.length > 1 ? `${info.short} ${col.n.toLocaleString('en-US')}` : `${col.n.toLocaleString('en-US')} click${col.n === 1 ? '' : 's'}`, col.x0, top - 11, { priority: 40, color: info.color, weight: 600, offsets: [[0, 0]] });
      if (columns.length === 1 && col.subset !== 'all' && S.subsetV?.[col.subset] != null) labels.add('v-' + col.subset, `${info.label}: V = ${pct(S.subsetV[col.subset])}`, col.hx1, top - 11, { priority: 38, align: 'right', color: COLORS.text, weight: 600, offsets: [[0, 0]] });   // the model's visibility of this subset
      out.push({ subset: col.subset, counts: Array.from(col.counts), expected: col.expected, n: col.n });
    }
    if (S.labelsOn) labels.add('theory', '— theory N∫P dx', W - 6, top - 11, { priority: 30, align: 'right', color: COLORS.theory, offsets: [[0, 0], [0, 14]] });
    labels.end(c, { x: 0, y: 0, w: W, h: H });
    this.last = { columns: out, bins, w };
  }

  paintDots(S, cols, yOf, dpr, W, H, top, bottom) {
    const key = [THEME.version, W, H, dpr, top, bottom, S.record.seed, S.detView, cols.map(c => c.x0 + ':' + c.stripW).join(',')].join('/');
    const d = this.dots, c = d.getContext('2d');
    if (key !== this.key || S.record.hits.length < this.drawnUpTo || S.record !== this.record) { d.width = Math.round(W * dpr); d.height = Math.round(H * dpr); this.key = key; this.drawnUpTo = 0; this.record = S.record; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hits = S.record.hits, ev = S.record.events, r = hits.length > 20000 ? 0.7 : hits.length > 3000 ? 0.9 : 1.2;
    for (let i = this.drawnUpTo; i < hits.length; i++) {
      const e = ev[hits[i]], y = yOf(e.hit);
      c.fillStyle = e.ncol || collisionColor(0) !== '#ffffff' ? collisionColor(e.ncol) : 'rgba(219,232,239,0.75)';
      for (const col of cols) if (inSubset(e, col.subset)) c.fillRect(col.x0 + 3 + (col.stripW - 6) * jitter(e.id) - r, y - r, 2 * r, 2 * r);
    }
    this.drawnUpTo = hits.length;
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// The story screens. Dots: the clicks at their true heights, earlier molecules (computed with the same seed and settings, apart
// from this run's record) dimmer, this run's brighter; a molecule a gas particle struck is amber. Bars: earlier + this run, per bin.
// Curves: the theory with gas (solid) and without gas (dashed), scaled to the same number of clicks.
// Modes: 'single' (one screen); 'pair' (Pilot Wave: the vacuum twins' clicks beside the real ones); 'sorted' (the clicks sorted by
// the fringe shift their gas records wrote, Δx mod d in four classes: each class shows full fringes, shifted; their sum is washed out).

// 2.2.0: the sorted view on one axis. Each click belongs to the group of the fringe shift its gas records wrote (Δx mod d, four
// classes). The groups are drawn over each other in four colours, each with the visibility of its own clicks; the grey bars are all
// the clicks together. "Line the groups up" (S.unshift 0 → 1) moves group k back by k·d/4, so the grey bars show the fringes again.
const GROUP_COLORS = { dark: ['#f2f6f8', '#7fb4ff', '#7fe0a0', '#ffa0b4'], light: ['#1d3442', '#2a62c9', '#1d8a4c', '#c23a63'] };
function renderSorted(c, S, W, H, top, bottom, labels) {
  const w = S.w, d = S.d, t = Math.max(0, Math.min(1, S.unshift ?? 0)), mid = (top + bottom) / 2, half = (bottom - top) / 2, yOf = x => mid - x / w * half;
  const cls = dx => { const f = ((dx / d) % 1 + 1) % 1; return Math.floor(f * 4 + 0.5) % 4; };
  const bins = Math.min(S.bins, 60), col = THEME.light ? GROUP_COLORS.light : GROUP_COLORS.dark;
  const x0 = 2, stripW = Math.max(18, Math.min(90, (W - 4) * 0.3)), hx0 = x0 + stripW + 4, hx1 = W - 6;
  const counts = [0, 1, 2, 3].map(() => new Float64Array(bins)), total = new Float64Array(bins), xs = [[], [], [], []], all = [];
  const dots = [], stat = [];
  // 2.10.0: every click counts in the groups' numbers, also one that lining up moves out of the drawn screen (the count used to drop)
  const take = (x, dx, id, early) => {
    if (!Number.isFinite(x)) return; const k = cls(dx), X = x - t * k * d / 4;
    xs[k].push(x); all.push(X); stat.push([X, k]);
    if (Math.abs(X) <= w) dots.push([X, k, id + (early ? 7919 : 0)]);
  };
  const pf = S.prefill; if (pf) for (let i = 0; i < pf.count; i++) take(pf.alive[i] ? pf.hit[i] : NaN, pf.dx ? pf.dx[i] : 0, i, true);
  for (const id of S.record.hits) { const e = S.record.events[id]; take(e.hit, e.dx ?? 0, e.id, false); }
  c.fillStyle = THEME.light ? '#eef3f6' : '#0a1c28'; c.fillRect(x0, top, stripW, bottom - top); c.fillRect(hx0, top, hx1 - hx0, bottom - top);
  const many = dots.length > 3000, r = many ? 0.7 : 1.2;
  for (const [X, k, id] of dots) { c.fillStyle = col[k]; c.globalAlpha = many ? 0.6 : 0.95; c.fillRect(x0 + 3 + (stripW - 6) * jitter(id) - r, yOf(X) - r, 2 * r, 2 * r); }
  c.globalAlpha = 1; c.strokeStyle = '#2b5368'; c.strokeRect(x0 + 0.5, top + 0.5, stripW - 1, bottom - top - 1);
  // 2.6.0: the histogram is folded onto one fringe period (two periods drawn, bottom to top), so every bin holds many clicks and
  // the groups' fringes and their quarter-period shifts are plain. Each curve is its group's clicks per bin over the group's mean
  // (the groups differ in size); the grey bars are all the clicks, over their mean. No fringes = a straight line at the middle.
  const NB = 16, fold = [0, 1, 2, 3].map(() => new Float64Array(NB)), foldAll = new Float64Array(NB);
  for (const [X, k] of stat) { const b = Math.min(NB - 1, Math.floor((((X / d) % 1 + 1) % 1) * NB)); fold[k][b]++; foldAll[b]++; }
  const rows = 2 * NB, rh = (bottom - top) / rows, xr = v => hx0 + Math.min(2, v) / 2 * (hx1 - hx0), yc = r => bottom - (r + 0.5) * rh;
  const rel = a => { const m = a.reduce((p, q) => p + q, 0) / NB; return m > 0 ? Array.from(a, v => v / m) : null; };
  c.save(); c.beginPath(); c.rect(hx0, top - 1, hx1 - hx0 + 1, bottom - top + 2); c.clip();
  const ra = rel(foldAll);
  if (ra) { c.fillStyle = THEME.light ? 'rgba(29,52,66,0.22)' : 'rgba(150,215,225,0.30)'; for (let r = 0; r < rows; r++) c.fillRect(hx0, bottom - (r + 1) * rh + 0.5, xr(ra[r % NB]) - hx0, Math.max(1, rh - 1)); }
  c.strokeStyle = THEME.light ? 'rgba(29,52,66,0.35)' : 'rgba(219,232,239,0.30)'; c.lineWidth = 1; c.setLineDash([3, 4]);
  c.beginPath(); c.moveTo(xr(1), top); c.lineTo(xr(1), bottom); c.moveTo(hx0, (top + bottom) / 2); c.lineTo(hx1, (top + bottom) / 2); c.stroke(); c.setLineDash([]);
  // per group: the clicks per bin (dots) and the cosine fitted to the group's clicks (line): 1 + V cos(2πx/d − φ)
  const zs = [0, 1, 2, 3].map(() => [0, 0, 0]);
  for (const [X, k] of stat) { const a = 2 * Math.PI * X / d; zs[k][0] += Math.cos(a); zs[k][1] += Math.sin(a); zs[k][2]++; }
  for (let k = 0; k < 4; k++) {
    const g = zs[k][2] >= 40 ? rel(fold[k]) : null; if (!g) continue;
    const [re, im, n] = zs[k], Vk = Math.min(1, 2 * Math.sqrt(Math.max(0, re * re + im * im - n)) / n), ph = Math.atan2(im, re);
    c.strokeStyle = c.fillStyle = col[k]; c.lineWidth = 2.2; c.globalAlpha = 0.95; c.lineJoin = 'round'; c.beginPath();
    for (let q = 0; q <= 96; q++) { const u = q / 48, x = xr(1 + Vk * Math.cos(2 * Math.PI * u - ph)), y = bottom - u / 2 * (bottom - top); if (q) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke(); c.globalAlpha = 0.75;
    for (let r = 0; r < rows; r++) { c.beginPath(); c.arc(xr(g[r % NB]), yc(r), 1.8, 0, 2 * Math.PI); c.fill(); }
  }
  c.globalAlpha = 1; c.restore();
  c.font = '500 10.5px Inter, sans-serif'; c.fillStyle = COLORS.dim; c.textAlign = 'right'; c.textBaseline = 'middle';
  c.fillText('mean', xr(1) - 3, bottom - 8);
  c.save(); c.translate(hx1 - 5, (top + bottom) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('position within one fringe period (shown twice)', 0, 0); c.restore();
  const V = k => xs[k].length >= 100 ? clickVisibility(xs[k], d, null) : null, Vall = all.length >= 200 ? clickVisibility(all, d, null) : null;
  c.font = '600 11.5px Inter, sans-serif'; c.textBaseline = 'alphabetic';
  const cw = (W - 4) / 4;
  // one line per group: its fringe shift in periods and the contrast of its clicks (always a contrast; '–' until it has 100 clicks)
  for (let k = 0; k < 4; k++) { const v = V(k); c.fillStyle = col[k]; c.textAlign = 'left'; c.fillText(`${['0', '¼', '½', '¾'][k]} · ${v ? pct(Math.max(0, v.V)) : '–'}`, x0 + k * cw, top - 24); }
  labels.add('vis', `${t > 0.5 ? 'lined up' : 'all clicks'}: V = ${Vall ? pct(Math.max(0, Vall.V)) : '–'}`, x0, top - 8, { priority: 50, color: COLORS.text, weight: 600, offsets: [[0, 0]] });
  labels.add('n-sorted', `${all.length.toLocaleString('en-US')} clicks`, hx1, top - 8, { priority: 30, align: 'right', color: COLORS.dim, offsets: [[0, 0]] });
  labels.end(c, { x: 0, y: 0, w: W, h: H });
}

/**
 * 2.10.0: the first sort. Two screens side by side over the same height as the stage: the clicks of molecules no gas molecule struck,
 * and the clicks of those struck at least once, each with its own contrast. Bars: clicks per bin, each screen on its own scale.
 */
function renderSplit(c, S, W, H, top, bottom, labels) {
  const w = S.w, d = S.d, bins = Math.min(S.bins, 60), gap = 8, cw = (W - 8 - gap) / 2, bh = (bottom - top) / bins;
  const grp = [{ xs: [], h: new Float64Array(bins), name: 'not struck' }, { xs: [], h: new Float64Array(bins), name: 'struck' }];
  const take = (x, ncol) => { if (!Number.isFinite(x)) return; const g = grp[ncol > 0 ? 1 : 0]; g.xs.push(x); const b = Math.floor((x + w) / (2 * w) * bins); if (b >= 0 && b < bins) g.h[b]++; };
  const pf = S.prefill; if (pf) for (let i = 0; i < pf.count; i++) take(pf.alive[i] ? pf.hit[i] : NaN, pf.ncol[i]);
  for (const id of S.record.hits) { const e = S.record.events[id]; take(e.hit, e.ncol); }
  grp.forEach((g, j) => {
    const x0 = 2 + j * (cw + gap), pk = Math.max(1, ...g.h), v = g.xs.length >= 100 ? clickVisibility(g.xs, d, null) : null;
    c.fillStyle = THEME.light ? '#eef3f6' : '#0a1c28'; c.fillRect(x0, top, cw, bottom - top);
    c.fillStyle = j ? collisionColor(1) : (THEME.light ? 'rgba(29,52,66,0.7)' : 'rgba(219,232,239,0.85)'); c.globalAlpha = j ? 0.75 : 1;
    for (let b = 0; b < bins; b++) if (g.h[b]) c.fillRect(x0, bottom - (b + 1) * bh + 0.5, (cw - 4) * g.h[b] / pk, Math.max(1, bh - 1));
    c.globalAlpha = 1; c.strokeStyle = '#2b5368'; c.strokeRect(x0 + 0.5, top + 0.5, cw - 1, bottom - top - 1);
    labels.add('split-h' + j, `${g.name}: ${v ? pct(Math.max(0, v.V)) : '–'}`, x0, top - 8, { priority: 50, color: COLORS.text, weight: 600, offsets: [[0, 0]] });
    labels.add('split-n' + j, `${g.xs.length.toLocaleString('en-US')} clicks`, x0 + cw, bottom + 11, { priority: 30, align: 'right', color: COLORS.dim, offsets: [[0, 0]] });
  });
  labels.end(c, { x: 0, y: 0, w: W, h: H });
}

export function renderScreens(view, S, top, bottom, labels) {
  const cv = view.canvas, dpr = S.dpr, W = S.cssW ?? cv.clientWidth, H = S.cssH ?? cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = view.c; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.lineWidth = 1; c.setLineDash([]); c.clearRect(0, 0, W, H); labels.begin();
  if (S.mode === 'sorted') return renderSorted(c, S, W, H, top, bottom, labels);
  if (S.mode === 'split') return renderSplit(c, S, W, H, top, bottom, labels);
  const w = S.w, mid = (top + bottom) / 2, half = (bottom - top) / 2, yOf = x => mid - x / w * half, rec = S.record, pf = S.prefill, d = S.d;
  const cls = dx => { const f = ((dx / d) % 1 + 1) % 1; return Math.floor(f * 4 + 0.5) % 4; };
  const defs = S.mode === 'pair' ? [{ id: 'twin', title: `no collisions · V = ${pct(S.V0)}`, titles: [`no collisions · V = ${pct(S.V0)}`, `no collisions · ${pct(S.V0)}`, `V₀ = ${pct(S.V0)}`], twin: true }, { id: 'gas', title: `with gas · V = ${pct(S.V)}`, titles: [`with gas · V = ${pct(S.V)}`, `with gas · ${pct(S.V)}`, `V = ${pct(S.V)}`] }]
    : S.mode === 'sorted' ? [0, 1, 2, 3].map(k => ({ id: 's' + k, title: `shift ${k}/4`, sel: k }))
    : S.mode === 'trio' ? S.trio.map(t => ({ id: t.current ? 'gas' : 'p' + t.p, title: `${t.p === 0 ? 'no gas' : t.p} · ${pct((t.p === 0 ? t.pred.V0 : t.pred.V))}`, trio: t }))
    : [{ id: 'gas', title: '' }];
  const n = defs.length, colW = (W - 4) / n, bins = S.mode === 'single' ? S.bins : Math.min(S.bins, 50), binH = (bottom - top) / bins;
  // 2.14.2: the single screen has no strip of dots (it showed the same clicks as the bars); the bars take the whole width
  const cols = defs.map((df, i) => { const x0 = 2 + i * colW, stripW = S.mode === 'single' ? 0 : Math.max(18, Math.min(110, colW * (n > 2 ? 0.5 : n > 1 ? 0.42 : 0.4))); return { ...df, x0, stripW, hx0: x0 + (stripW ? stripW + 4 : 0), hx1: x0 + colW - 6, counts: new Float64Array(bins), n: 0 }; });
  const binOf = x => Math.floor((x + w) / (2 * w) * bins);
  const take = (col, x, early) => { if (!(Math.abs(x) <= w)) return; const b = binOf(x); if (b >= 0 && b < bins) { col.counts[b]++; col.n++; if (early) col.early = (col.early || 0) + 1; } };
  // collect the clicks per column
  // the clicks of one column: its earlier molecules (its own, in the trio of pressures), then this run's (not in the other pressures)
  const eachFor = (col, fn) => {
    const src = col.trio ? col.trio.pf : pf;
    if (src) for (let i = 0; i < src.count; i++) fn(src.alive[i] ? src.hit[i] : NaN, src.twin ? src.twin[i] : NaN, src.ncol[i], src.dx ? src.dx[i] : 0, true, i);
    if (!col.trio || col.trio.current) for (const id of rec.hits) { const e = rec.events[id]; fn(e.hit, e.twin ?? NaN, e.ncol, e.dx ?? 0, false, e.id); }
  };
  const key = [THEME.version, W, H, dpr, top, bottom, S.mode, bins, pf?.key, pf?.count, rec.revision, rec.seed, rec.hits.length, ...(S.trio || []).map(t => `${t.p}:${t.pf?.count ?? 0}`)].join('/');
  if (key !== view.storyKey) {
    view.storyKey = key; const dc = view.sdots ??= document.createElement('canvas'); dc.width = Math.round(W * dpr); dc.height = Math.round(H * dpr); const g = dc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const col of cols) { col.counts.fill(0); col.n = 0; col.early = 0; col.xs = []; }
    for (const col of cols) eachFor(col, (x, xt, ncol, dx, early, id) => {
      {
        const X = col.twin ? xt : x; if (!Number.isFinite(X)) return;
        if (col.sel !== undefined && cls(dx) !== col.sel) return;
        take(col, X, early); if (Math.abs(X) <= w) col.xs.push(X);
        const many = rec.hits.length > 3000, r = (early || many ? 0.6 : 1.25) * (THEME.light ? 1.15 : 1), struck = ncol > 0 && !col.twin;   // a dark mark on a light ground loses more of its antialiased edge: 15 % larger in the light theme
        g.globalAlpha = struck ? (early ? 0.55 : many ? 0.7 : 1) : 1; g.fillStyle = struck || collisionColor(0) !== '#ffffff' ? collisionColor(struck ? ncol : 0) : (early ? 'rgba(200,226,236,0.55)' : many ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)');
        if (col.stripW) g.fillRect(col.x0 + 3 + (col.stripW - 6) * jitter(id + (early ? 7919 : 0)) - r, yOf(X) - r, 2 * r, 2 * r); g.globalAlpha = 1;
      }
    });
    for (const col of cols) {   // the fringe visibility of the column's own clicks (first harmonic, ± √(2/N)); a sorted group's fringes are shifted, so its V is the magnitude
      const single = col.sel === undefined && !col.trio, min = single ? 200 : 100;
      col.vis = col.xs.length >= min && !col.trio ? clickVisibility(col.xs, d, single && Number.isFinite(S.phase) ? S.phase : null) : null; delete col.xs;
    }
    view.storyCols = cols.map(col => ({ counts: Float64Array.from(col.counts), n: col.n, early: col.early, vis: col.vis }));
  } else cols.forEach((col, i) => { col.counts = view.storyCols[i].counts; col.n = view.storyCols[i].n; col.early = view.storyCols[i].early; col.vis = view.storyCols[i].vis; });
  for (const col of cols) if (col.sel !== undefined) col.titles = col.vis ? [`${col.sel}/4 · V ${pct(col.vis.V)}`, `V ${pct(col.vis.V)}`] : [`shift ${col.sel}/4`, `${col.sel}/4`];
  for (const col of cols) { c.fillStyle = '#0a1c28'; if (col.stripW) c.fillRect(col.x0, top, col.stripW, bottom - top); c.fillRect(col.hx0, top, col.hx1 - col.hx0, bottom - top); }
  c.drawImage(view.sdots, 0, 0, W, H);
  for (const col of cols) if (col.stripW) { c.strokeStyle = '#2b5368'; c.strokeRect(col.x0 + 0.5, top + 0.5, col.stripW - 1, bottom - top - 1); }
  // the newest clicks flash
  const hits = rec.hits, ev = rec.events;
  for (let i = hits.length - 1; i >= 0 && i >= hits.length - 20; i--) {
    const e = ev[hits[i]], age = S.wallTime - e.tWall; if (!(age < 0.9)) break; if (e.quiet) continue;
    const k = 1 - age / 0.9;
    for (const col of cols) { const X = col.twin ? e.twin : e.hit; if (!Number.isFinite(X) || (col.trio && !col.trio.current) || (col.sel !== undefined && cls(e.dx ?? 0) !== col.sel)) continue; c.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * k})`; c.beginPath(); c.arc(col.stripW ? col.x0 + col.stripW / 2 : col.hx0 + 8, yOf(X), 2 + 6 * k, 0, 2 * Math.PI); if (!col.stripW) c.fillRect(col.hx0, yOf(X) - 1, (col.hx1 - col.hx0) * k, 2); c.fill(); }
  }
  const theoryOf = (col, kind) => (col.trio ? (kind === 'gas' ? col.trio.theory(bins) : null) : col.sel !== undefined ? S.theory('shift' + col.sel, bins) : S.theory(kind, bins));   // a sorted group: the no-gas pattern shifted by its quarter period
  const peakOf = cs => Math.max(1, ...cs.flatMap(col => Array.from(col.counts)), ...cs.flatMap(col => Array.from(theoryOf(col, col.twin ? 'vac' : 'gas') || [], q => q * col.n))) * 1.1;
  view.pick = S.mode === 'single' ? { x0: cols[0].x0, stripW: cols[0].stripW, top, bottom, w } : null;   // 2.4.0: for click-to-replay (2.14.2: stripW 0: pick by height on the bars)
  const shared = peakOf(cols);   // the pair shares one scale; the sorted classes each have their own (their sizes differ)
  for (const col of cols) {
    // 2.4.1: on the single screen the expected pattern keeps one size whatever the number of clicks: the no-gas curve's peak at 85 % of
    // the panel. The bars are counts on the same scale (counts / N), so they grow into the curve; below 50 clicks N is taken as 50.
    const pvFix = S.mode === 'single' && !col.trio ? theoryOf(col, 'vac') : null, kFix = pvFix ? (col.hx1 - col.hx0) * 0.85 / Math.max(1e-12, ...pvFix) : 0;
    const peak = S.mode === 'sorted' || S.mode === 'trio' ? peakOf([col]) : shared, sx = kFix ? kFix / Math.max(col.n, bins / 2) : (col.hx1 - col.hx0) / peak;
    c.save(); c.beginPath(); c.rect(col.hx0, top - 1, col.hx1 - col.hx0 + 1, bottom - top + 2); c.clip();
    c.fillStyle = col.twin ? 'rgba(200,226,236,0.55)' : 'rgba(150,215,225,0.6)';
    for (let b = 0; b < bins; b++) if (col.counts[b]) c.fillRect(col.hx0, bottom - (b + 1) * binH + 0.5, col.counts[b] * sx, Math.max(1, binH - 1));
    const curve = (kind, dash, color) => {
      const p = theoryOf(col, kind); if (!p) return;
      // 2.3.0: the expected pattern is on the screen from the start (as in the double-slit apps); before any click it is drawn to fill the panel
      const pv = col.n || kFix ? null : theoryOf(col, 'vac') || p, k = kFix ? kFix : col.n ? col.n * sx : (col.hx1 - col.hx0) * 0.85 / Math.max(1e-12, ...pv);
      c.strokeStyle = color; c.lineWidth = 1.4; c.setLineDash(dash); c.beginPath();
      for (let b = 0; b < bins; b++) { const yy = bottom - (b + 0.5) * binH, x = col.hx0 + p[b] * k; if (b) c.lineTo(x, yy); else c.moveTo(x, yy); }
      c.stroke(); c.setLineDash([]);
    };
    if (col.sel === undefined) { if (!col.trio) curve('vac', [4, 3], 'rgba(184,216,226,0.8)'); if (!col.twin) curve('gas', [], COLORS.theory); }
    else curve('shift', [4, 3], 'rgba(219,236,243,0.95)');
    c.restore();
    if (col.titles) { c.font = `600 12px ${labels.family || 'Inter, sans-serif'}`; col.title = col.titles.find(t => c.measureText(t).width <= colW - 18) ?? col.titles.at(-1); }   // a narrow column takes a shorter heading, at least 18 px from the next
    if (col.title) labels.add('t-' + col.id, col.title, col.x0, top - 11, { priority: 40, color: col.twin || (col.trio && !col.trio.current) ? COLORS.dim : COLORS.text, weight: 600, offsets: [[0, 0]] });
    if (col.trio && !col.trio.current) { c.fillStyle = 'rgba(7,19,29,0.25)'; continue; }   // one count label, under the current pressure
    if (col.trio) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.strokeRect(col.x0 - 1, top - 1, col.hx1 - col.x0 + 2, bottom - top + 2); }
    labels.add('n-' + col.id, (n === 1 || col.trio) && col.early ? `earlier ${col.early.toLocaleString('en-US')} · new ${(col.n - col.early).toLocaleString('en-US')}` : `${col.n.toLocaleString('en-US')} click${col.n === 1 ? '' : 's'}${S.mode === 'single' && rec.launched > col.n ? ` · ${rec.launched.toLocaleString('en-US')} sent` : ''}`, col.hx1, bottom + 11, { priority: 30, align: 'right', color: COLORS.dim, offsets: [[0, 0]] });
  }
  const gcol = cols.find(col => col.id === 'gas');
  if (S.ghost && gcol) {   // in the trio: on the current pressure's screen, where this run's clicks land   // the previous run (another setting), scaled to the same number of clicks, until Reset
    const gb = S.ghost.counts.length, gh = (bottom - top) / gb, k = Math.max(1, gcol.n) / Math.max(1, S.ghost.n) * bins / gb, sx = (gcol.hx1 - gcol.hx0) / shared;
    c.strokeStyle = 'rgba(219,232,239,0.4)'; c.lineWidth = 1; c.beginPath();
    for (let b = 0; b < gb; b++) { const y0 = bottom - (b + 1) * gh, x = gcol.hx0 + S.ghost.counts[b] * k * sx; if (b === 0) c.moveTo(x, y0 + gh); else c.lineTo(x, y0 + gh); c.lineTo(x, y0); }
    c.stroke();
    labels.add('ghost', S.ghost.text, gcol.hx1, bottom - 10, { priority: 20, align: 'right', color: COLORS.dim, background: 'rgba(7,19,29,0.8)' });
  }
  // the record alone (this run), for the checks: counts and theory per bin as in render()
  { const counts = rec.histogram(S.bins, w, 'all'), nn = counts.reduce((a, b) => a + b, 0), prob = S.theoryBins('all', S.bins);
    view.last = { columns: [{ subset: 'all', counts: Array.from(counts), expected: Array.from(prob, q => q * Math.max(nn, 1e-9)), n: nn }], bins: S.bins, w, screens: cols.map(col => ({ id: col.id, n: col.n })) }; }
  if (S.mode === 'single') {
    const cv0 = cols[0].vis;   // the model's prediction, and once there are enough clicks the visibility measured on them
    labels.add('vis', `predicted: ${pct(S.V)}`, cols[0].x0, top - 11, { priority: 50, color: COLORS.text, weight: 600, offsets: [[0, 0]] });
    labels.add('vis0', cv0 ? `your clicks: ${pct(Math.max(0, cv0.V))} ± ${pct(cv0.err)}` : `without gas: ${pct(S.V0)}`, cols[0].hx1, top - 11, { priority: 45, align: 'right', color: cv0 ? COLORS.text : COLORS.dim, offsets: [[0, 0]] });
  }
  labels.end(c, { x: 0, y: 0, w: W, h: H });
}
