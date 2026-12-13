// Many Worlds: the records of one molecule as a sunburst (js/physics/branching.js). Rings from the centre outward, in the order the
// records are written: the first and second quarter of the flight (no collision, or a collision with its kick bin), G2 (passed or
// stopped), the third and fourth quarter, the screen bin. The angle of a sector is its Born weight; a ring appears when its record is
// written, so the structure grows while the molecule flies. The followed branch is outlined in white. Sectors under 0.5° are not
// drawn one by one (their ring shows a faint fill), so the drawing never decides a weight.
import { COLORS } from './palette.js?v=2.11.0';

const RING_KIND = ['slice', 'slice', 'g2', 'slice', 'slice', 'screen'];
const KICK = ['#f7cf9a', '#f0b56a', '#f0a24a', '#d98a35', '#c8742a'];
const outcomes = (model, ring) => (RING_KIND[ring] === 'g2' ? model.g2.weights : RING_KIND[ring] === 'screen' ? null : model.slices[[0, 1, -1, 2, 3][ring]].weights);
function color(ring, i, w) {
  const k = RING_KIND[ring];
  if (k === 'slice') return i === 0 ? '#1d3644' : KICK[(i - 1) % 5];
  if (k === 'g2') return i === 0 ? '#2f8f8a' : '#4a5961';
  const t = Math.min(1, w * 6); return `rgb(${Math.round(40 + 90 * t)},${Math.round(110 + 110 * t)},${Math.round(130 + 90 * t)})`;
}

/**
 * canvas; model (branchingModel); fol: { path, rings } (followedPath); grow: 0…1 for the newest ring; shiftOf(path) the fringe shift of a
 * branch for its screen ring. Returns the drawn sector count.
 */
export function drawSunburst(cv, model, fol, dpr, grow = 1) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return 0;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 4, r0 = R * 0.16, dr = (R - r0) / 6, rings = fol.rings;
  c.fillStyle = '#0d2230'; c.beginPath(); c.arc(cx, cy, r0, 0, 2 * Math.PI); c.fill();
  c.fillStyle = COLORS.text; c.font = '600 11px Inter, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('C₇₀', cx, cy);
  let drawn = 0;
  const minA = 0.5 * Math.PI / 180, start = -Math.PI / 2;
  // shifts accumulate along slices: Δx of a kick bin depends on the quarter (its mean g(s)), applied to the screen ring
  const gMid = [0.25, 0.75, 0, 0.75, 0.25];
  const sector = (ring, a0, a1, fill) => {
    const rin = r0 + ring * dr, rout = r0 + (ring + (ring === rings - 1 ? grow : 1)) * dr - 0.6;
    c.fillStyle = fill; c.beginPath(); c.arc(cx, cy, rout, a0, a1); c.arc(cx, cy, rin, a1, a0, true); c.closePath(); c.fill(); drawn++;
  };
  const walk = (ring, a0, span, weight, shift, onPath) => {
    if (ring >= rings || span < minA) return;
    if (ring === 2 || RING_KIND[ring] !== 'screen') {
      const ws = outcomes(model, ring);
      let a = a0;
      ws.forEach((w, i) => {
        const sp = span * w; if (sp <= 0) { return; }
        if (sp >= minA) sector(ring, a, a + sp - (sp > 3 * minA ? 0.002 : 0), color(ring, i, w));
        const stopped = RING_KIND[ring] === 'g2' && i === 1;
        const dx = RING_KIND[ring] === 'slice' && i > 0 ? model.kickBins.mean[i - 1] * model.shiftPerKick * gMid[ring] : 0;
        if (!stopped) walk(ring + 1, a, sp, weight * w, shift + dx, onPath && fol.path[ring] === i);
        a += sp;
      });
    } else {
      const p = model.screenFor(shift); let a = a0;
      p.forEach((w, i) => { const sp = span * w; if (sp >= minA) sector(ring, a, a + sp, color(ring, i, w)); a += sp; });
    }
  };
  // faint ring backgrounds, then the sectors
  for (let k = 0; k < rings; k++) { c.fillStyle = 'rgba(80,110,125,0.12)'; c.beginPath(); c.arc(cx, cy, r0 + (k + 1) * dr - 0.6, 0, 2 * Math.PI); c.arc(cx, cy, r0 + k * dr, 2 * Math.PI, 0, true); c.fill(); }
  walk(0, start, 2 * Math.PI, 1, 0, true);
  // the followed branch: a white outline through its sectors
  let a0 = start, span = 2 * Math.PI, shift = 0;
  c.strokeStyle = '#ffffff'; c.lineWidth = 1.6;
  for (let ring = 0; ring < Math.min(rings, fol.path.length); ring++) {
    const i = fol.path[ring], ws = RING_KIND[ring] === 'screen' ? model.screenFor(shift) : outcomes(model, ring);
    let off = 0; for (let j = 0; j < i; j++) off += ws[j];
    a0 += span * off; span *= ws[i];
    if (RING_KIND[ring] === 'slice' && i > 0) shift += model.kickBins.mean[i - 1] * model.shiftPerKick * gMid[ring];
    const rin = r0 + ring * dr, rout = r0 + (ring + (ring === rings - 1 ? grow : 1)) * dr - 0.6, a1 = a0 + Math.max(span, 0.004);
    c.beginPath(); c.arc(cx, cy, rout, a0, a1); c.arc(cx, cy, rin, a1, a0, true); c.closePath(); c.stroke();
  }
  return drawn;
}

/**
 * One molecule's six record rings between radii rIn and rOut over the whole circle (from `start`), as drawSunburst draws them; the
 * followed branch outlined. Returns the angles [a0, a1] of the followed branch's last written sector (its leaf so far).
 */
function paintMolecule(c, cx, cy, rIn, rOut, model, fol, grow, start, alpha = 1) {
  const rings = fol.rings, dr = (rOut - rIn) / 6, minA = 0.6 * Math.PI / 180 * Math.max(1, 40 / Math.max(10, rOut));
  const gMid = [0.25, 0.75, 0, 0.75, 0.25], rad = ring => [rIn + ring * dr, rIn + (ring + (ring === rings - 1 ? grow : 1)) * dr - (dr > 4 ? 0.6 : 0.2)];
  c.globalAlpha = alpha;
  for (let k = 0; k < 6; k++) { const [a, b] = [rIn + k * dr, rIn + (k + 1) * dr]; c.fillStyle = 'rgba(80,110,125,0.10)'; c.beginPath(); c.arc(cx, cy, b, 0, 2 * Math.PI); c.arc(cx, cy, a, 2 * Math.PI, 0, true); c.fill(); }
  const sector = (ring, a0, a1, fill) => { const [ri, ro] = rad(ring); c.fillStyle = fill; c.beginPath(); c.arc(cx, cy, ro, a0, a1); c.arc(cx, cy, ri, a1, a0, true); c.closePath(); c.fill(); };
  const walk = (ring, a0, span, shift) => {
    if (ring >= rings || span < minA) return;
    if (RING_KIND[ring] !== 'screen') {
      let a = a0;
      outcomes(model, ring).forEach((w, i) => { const sp = span * w; if (sp <= 0) return; if (sp >= minA) sector(ring, a, a + sp - (sp > 3 * minA ? 0.002 : 0), color(ring, i, w));
        const dx = RING_KIND[ring] === 'slice' && i > 0 ? model.kickBins.mean[i - 1] * model.shiftPerKick * gMid[ring] : 0;
        if (!(RING_KIND[ring] === 'g2' && i === 1)) walk(ring + 1, a, sp, shift + dx); a += sp; });
    } else { let a = a0; model.screenFor(shift).forEach((w, i) => { const sp = span * w; if (sp >= minA) sector(ring, a, a + sp, color(ring, i, w)); a += sp; }); }
  };
  walk(0, start, 2 * Math.PI, 0);
  let a0 = start, span = 2 * Math.PI, shift = 0;
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = rOut > 60 ? 1.2 : 0.8;
  for (let ring = 0; ring < Math.min(rings, fol.path.length); ring++) {
    const i = fol.path[ring], ws = RING_KIND[ring] === 'screen' ? model.screenFor(shift) : outcomes(model, ring);
    let off = 0; for (let j = 0; j < i; j++) off += ws[j];
    a0 += span * off; span *= ws[i];
    if (RING_KIND[ring] === 'slice' && i > 0) shift += model.kickBins.mean[i - 1] * model.shiftPerKick * gMid[ring];
    const [ri, ro] = rad(ring), a1 = a0 + Math.max(span, 0.004);
    c.beginPath(); c.arc(cx, cy, ro, a0, a1); c.arc(cx, cy, ri, a1, a0, true); c.closePath(); c.stroke();
  }
  c.globalAlpha = 1;
  return [a0, a0 + Math.max(span, 0.004), rad(Math.max(0, Math.min(rings, fol.path.length) - 1))[1]];
}

/**
 * Many Worlds, the branching across molecules: each molecule a ring of the same thickness (its six record rings inside it, sector angle =
 * Born weight), the newest outside. Each ring spans the whole circle: the branch we followed through the molecule before, scaled up; a
 * funnel joins that followed sector to the next ring. Four molecules are shown; a new one slides in from outside as the others step in.
 * hist: [{ model, fol }] of the followed molecules, oldest first, the last one live; zoom: 0…1 eases a new band in.
 */
export function drawBranchZoom(cv, hist, dpr, { grow = 1, zoom = 1 } = {}) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return 0;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const n = hist.length; if (!n) return 0;
  // one annulus per molecule, all the same thickness (radius by molecule number, the newest outside); each spans the whole circle: the
  // followed branch of the molecule before, scaled up (its sector, drawn as a funnel, opens onto the next ring); angle = Born weight
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 6, SLOTS = 4, r0 = Math.max(12, 0.16 * R), slot = (R - r0) / SLOTS, t = 0.68 * slot, start = -Math.PI / 2;
  const ez = zoom * zoom * (3 - 2 * zoom);   // a new molecule slides in from outside while the older ones step inward
  let prevLeaf = null, drawn = 0;
  c.fillStyle = 'rgba(80,110,125,0.25)'; c.beginPath(); c.arc(cx, cy, r0 * 0.55, 0, 2 * Math.PI); c.fill();
  for (let k = Math.max(0, n - SLOTS - 1); k < n; k++) {
    const pos = SLOTS - 1 - (n - 1 - k) + (1 - ez), rIn = r0 + pos * slot, rOut = rIn + t, live = k === n - 1;
    const alpha = Math.max(0, Math.min(1, 1 + pos)) * Math.max(0, Math.min(1, (R + 2 - rIn) / slot)) * (live ? 1 : 0.92);
    if (alpha <= 0.01 || rOut < 4) { prevLeaf = null; continue; }
    const ri = Math.max(2, rIn), ro = Math.max(ri + 2, rOut);
    if (prevLeaf && ri > prevLeaf[2] + 1) {   // the funnel: the followed sector of the molecule before, opened to the whole next ring
      const [b0, b1, rl] = prevLeaf, M = 40; c.globalAlpha = alpha; c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 0.7; c.beginPath();
      for (let j = 0; j <= M; j++) { const u = j / M, a = b0 + (b1 - b0) * u, A = start + 2 * Math.PI * u; c.moveTo(cx + rl * Math.cos(a), cy + rl * Math.sin(a)); c.lineTo(cx + ri * Math.cos(A), cy + ri * Math.sin(A)); }
      c.stroke(); c.globalAlpha = 1;
    }
    prevLeaf = paintMolecule(c, cx, cy, ri, ro, hist[k].model, hist[k].fol, live ? grow : 1, start, alpha); drawn++;
  }
  c.globalAlpha = 1;
  return drawn;
}
