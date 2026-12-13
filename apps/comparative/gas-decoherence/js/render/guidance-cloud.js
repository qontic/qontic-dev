import { positionHistogram } from './position-histogram.js?v=2.12.0';
import { occupied, flowArrow } from './occupancy.js?v=2.12.0';
import { GuidedWave, velocity } from '../physics/guidance.js?v=2.12.0';
function rankPoints(S, weights, counts, n, shift, s) {
  const stride = n <= 500 ? 1 : Math.ceil(n / 160),
    points = [];
  const norm = weights.reduce((a, b) => a + b, 0);
  let rank = 0,
    cdf = 0;
  for (let i = 0; i < S.N; i++) {
    for (let k = rank + ((stride - (rank % stride)) % stride); k < rank + counts[i]; k += stride) {
      const u = (((k + 0.5) / n) * norm - cdf) / weights[i];
      points.push({ s, X: S.x[i] + shift + (u - 0.5) * S.dx });
    }
    cdf += weights[i];
    rank += counts[i];
  }
  return points;
}
const emptyPlanes = [];
export function gasCohort(f, n, shift, planes = emptyPlanes) {
  if (f._cohort?.s === f.s && f._cohort.n === n && f._cohort.shift === shift && f._cohort.planes === planes) return f._cohort;
  const S = f.S,
    snapshot = new GuidedWave(S, f.re, f.im, { D: f.D }).snapshot();
  const weights = Float64Array.from(f.re, (v, i) => v * v + f.im[i] ** 2);
  const counts = occupied(weights, n),
    peak = Math.max(...counts),
    peakDensity = Math.max(...weights);
  const points = rankPoints(S, weights, counts, n, shift, f.s);
  const trails = [];
  if (planes.length > 1) {
    // Each plane was propagated at emission. Seeking and changing the draw rate
    // therefore reproduce the same history. Restart ranks at the G2 filter.
    const intervals = planes.length - 1;
    const stop = Math.ceil(f.s * intervals - 1e-10);
    const start = Math.max(f.s < 0.5 ? 0 : Math.ceil(intervals / 2), n <= 20 ? 0 : stop - 7);
    if (f._rankCache?.n !== n || f._rankCache.shift !== shift || f._rankCache.planes !== planes)
      f._rankCache = { n, shift, planes, frames: new Map() };
    const cache = f._rankCache.frames;
    for (let i = start; i < stop; i++) {
      if (!planes[i]) continue;
      if (!cache.has(i))
        cache.set(i, rankPoints(S, planes[i], occupied(planes[i], n), n, shift, i / intervals));
      trails.push(cache.get(i));
    }
  }
  trails.push(points);
  const arrows = [];
  for (let k = 0; k < S.N; k += Math.max(1, Math.floor(S.N / 95)))
    if (weights[k] > 0.012 * peakDensity) {
      const x = S.x[k];
      arrows.push({ x: x + shift, v: velocity(S, snapshot, x, f.D) });
    }
  return (f._cohort = { s: f.s, n, counts, weights, peak, x: S.x, dx: S.dx, shift, planes, arrows, points, trails });
}
export function gasHistogram(a, half) {
  if (!a) return null;
  const x0 = a.x[0] + a.shift;
  const first = Math.ceil((-half - x0) / a.dx), end = Math.ceil((half - x0) / a.dx);
  const norm = a.weights.reduce((sum, v) => sum + v, 0);
  const expected = a.weights.map(v => norm > 0 ? a.n * v / norm : 0);
  return positionHistogram(a.counts, expected, x0, a.dx, a.n, 'Molecule x', 'µm', first, end);
}
export function drawGasCloud(c, g, w, a) {
  const xx = g.sX(a.s),
    y = (v) => g.mid - (v * g.half) / w;
  c.save();
  c.beginPath();
  c.rect(g.g1X, g.top, g.g3X - g.g1X, g.bottom - g.top);
  c.clip();
  c.lineWidth = 0.8;
  c.strokeStyle = 'rgba(158,217,242,.32)';
  for (let j = 0; j < a.points.length; j += a.n <= 500 ? 1 : 5) {
    c.beginPath();
    for (const [k, frame] of a.trails.entries()) {
      const p = frame[j];
      if (!p) continue;
      if (k === 0) c.moveTo(g.sX(p.s), y(p.X));
      else c.lineTo(g.sX(p.s), y(p.X));
    }
    c.stroke();
  }
  for (let i = 0; i < a.counts.length; i++) {
    const n = a.counts[i],
      v = a.x[i] + a.shift;
    if (n && Math.abs(v) < w) {
      if (a.n > 500) {
        c.fillStyle = 'rgba(132,228,241,.8)';
        c.fillRect(
          xx - (38 * n) / a.peak,
          y(v + a.dx / 2),
          (38 * n) / a.peak,
          Math.max(1, (a.dx * g.half) / w),
        );
      }
    }
  }
  c.fillStyle = '#caf2ff';
  for (const p of a.points) {
    c.beginPath();
    c.arc(xx, y(p.X), a.n <= 20 ? 3 : 1.5, 0, 2 * Math.PI);
    c.fill();
  }
  c.strokeStyle = '#7fd9d0';
  for (const a1 of a.arrows) {
    if (Math.abs(a1.x) >= w) continue;
    const dx = g.g3X - g.g1X,
      dy = (-a1.v * g.half) / w,
      norm = Math.hypot(dx, dy);
    flowArrow(c, xx, y(a1.x), (16 * dx) / norm, (16 * dy) / norm);
  }
  c.restore();
}
