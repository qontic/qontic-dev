// Under the hood: decoherence as entanglement, for the molecule in view (off by default; the dock beside the stage).
//   1. The joint state of the molecule and the last gas particle's kick record at that collision, Ψ(x, q) = ψ(x) √p(q) e^{iqx}
//      (the teaching kick: q Gaussian with rms 1/2ℓ), brightness |Ψ|, hue its phase. Before any collision it is a product state.
//   2. Tracing out the gas gives the molecule's density matrix ρ(x, x′) = ψ(x)ψ*(x′) η(x − x′) per collision (the ρ worker evolves it
//      between collisions with the molecule's own flight); brightness |ρ|. The diagonal is where it can land; the off-diagonal
//      ridges, |x − x′| = ξ g(s) apart, are the coherence between the two paths that make one fringe.
//   3. γ = Π η along the flight, and the fringe visibility it leaves: V₀ γ.
//   4. For experts, the Wigner function W(x, p) of ρ: violet where it is negative (interference), fading at each collision.
import { COLORS, sequentialLUT, cyclicColor } from './palette.js?v=2.11.0';

const LUT = sequentialLUT();
const PH = Uint8Array.from({ length: 768 }, (_, k) => Math.round(255 * cyclicColor(2 * Math.PI * Math.floor(k / 3) / 256)[k % 3]));
function fit(cv, dpr) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return null;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); return { c, W, H, PW: cv.width, PH: cv.height };
}
const axisText = (c, dpr, text, x, y, align = 'left', base = 'top', color = COLORS.label) => { c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.font = '400 11.5px Inter, sans-serif'; c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(text, x, y); c.restore(); };
const PAD = { l: 22, r: 6, t: 4, b: 20 };

/** 1. Ψ(x, q) on x ∈ [xa, xb] (µm, molecule frame) and q ∈ ±3σq: psi(x) → [re, im]; entangled: with e^{iqx} (after a collision). */
export function drawJoint(cv, dpr, { psi, xa, xb, sq, entangled }) {
  const F = fit(cv, dpr); if (!F) return; const { c, PW, PH: H } = F, l = PAD.l * dpr, r = PW - PAD.r * dpr, t = PAD.t * dpr, b = H - PAD.b * dpr, iw = Math.round(r - l), ih = Math.round(b - t);
  const img = c.createImageData(iw, ih), d = img.data, col = Array.from({ length: iw }, (_, i) => { const x = xa + (xb - xa) * (i + 0.5) / iw; return [x, ...psi(x)]; });
  let pk = 1e-30; for (const [, re, im] of col) pk = Math.max(pk, re * re + im * im);
  for (let j = 0; j < ih; j++) {
    const q = 3 * sq * (1 - 2 * (j + 0.5) / ih), pq = Math.exp(-q * q / (4 * sq * sq));   // √p(q) with p Gaussian of rms σq
    for (let i = 0; i < iw; i++) {
      const [x, re, im] = col[i], a = Math.sqrt((re * re + im * im) / pk) * pq, ph = Math.atan2(im, re) + (entangled ? q * x : 0), h = 3 * (((Math.round(ph / (2 * Math.PI) * 256) % 256) + 256) % 256), v = Math.min(1, a * 1.25), o = 4 * (j * iw + i);
      d[o] = PH[h] * v; d[o + 1] = PH[h + 1] * v; d[o + 2] = PH[h + 2] * v; d[o + 3] = 255;
    }
  }
  c.putImageData(img, l, t);
  c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.translate(11, (PAD.t + F.H - PAD.b) / 2); c.rotate(-Math.PI / 2); c.font = '400 11.5px Inter, sans-serif'; c.fillStyle = COLORS.label; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('kick q (−3σ to +3σ)', 0, 0); c.restore();
  axisText(c, dpr, `x (µm), ${xa.toFixed(1)} to ${xb.toFixed(1)}`, PAD.l, F.H - PAD.b + 4);
}

/** 2. |ρ(x, x′)| on the crop [i0, i1) of an M × M window (interleaved re/im), with the ridges |x − x′| = sep marked. */
export function drawRho(cv, dpr, { rho, M, i0, i1, h, x0, sep }) {
  const F = fit(cv, dpr); if (!F) return; const { c, PH: H } = F, side = Math.min(F.W - PAD.l - PAD.r, F.H - PAD.t - PAD.b), S = Math.round(side * dpr), l = PAD.l * dpr, t = PAD.t * dpr;
  const n = i1 - i0; let pk = 1e-30; for (let i = i0; i < i1; i++) pk = Math.max(pk, Math.abs(rho[2 * (i * M + i)]));
  const img = c.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) { const i = i0 + Math.min(n - 1, Math.floor((S - 1 - y) / S * n));   // x up, x′ right (diagonal from lower left)
    for (let xq = 0; xq < S; xq++) { const j = i0 + Math.min(n - 1, Math.floor(xq / S * n)), o2 = 2 * (i * M + j), a = Math.hypot(rho[o2], rho[o2 + 1]) / pk, v = Math.min(1, Math.sqrt(a)), li = Math.round(v * 255) * 4, o = 4 * (y * S + xq);
      d[o] = LUT[li]; d[o + 1] = LUT[li + 1]; d[o + 2] = LUT[li + 2]; d[o + 3] = 255; } }
  c.putImageData(img, l, t);
  c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.lineWidth = 1;
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(PAD.l, PAD.t + side); c.lineTo(PAD.l + side, PAD.t); c.stroke();
  if (sep > 0) { const k = sep / (n * h) * side; for (const [col, sg] of [[COLORS.pathA, 1], [COLORS.pathB, -1]]) { c.strokeStyle = col; c.globalAlpha = 0.7; c.beginPath(); c.moveTo(PAD.l + Math.max(0, sg * k), PAD.t + side - Math.max(0, -sg * k)); c.lineTo(PAD.l + side - Math.max(0, -sg * k), PAD.t + Math.max(0, sg * k)); c.stroke(); } }
  c.restore();
  const xa = x0 + i0 * h, xb = x0 + i1 * h;
  axisText(c, dpr, 'x', 6, PAD.t + 2); axisText(c, dpr, `x′ (µm), ${xa.toFixed(1)} to ${xb.toFixed(1)}`, PAD.l, PAD.t + side + 4);
  const tx = PAD.l + side + 8; ['diagonal:', 'where it', 'can land'].forEach((t, k) => axisText(c, dpr, t, tx, PAD.t + side - 44 + 14 * k, 'left', 'top', '#c7dbe5'));
  ['off-diagonal:', 'coherence', 'between', 'the paths'].forEach((t, k) => axisText(c, dpr, t, tx, PAD.t + 4 + 14 * k, 'left', 'top', '#c7dbe5'));
}

/** 3. γ(s) along the flight (each collision multiplies it by η), the plane in view, and the fringe visibility V₀γ. */
export function drawGauge(cv, dpr, { collisions, sc, V0, V }) {
  const F = fit(cv, dpr); if (!F) return; const { c } = F; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const l = PAD.l, r = F.W - 8, t = 6, b = F.H - 20, X = s => l + (r - l) * s, Y = g => b - (b - t) * g;
  c.strokeStyle = COLORS.axis; c.lineWidth = 1; c.beginPath(); c.moveTo(l, t); c.lineTo(l, b); c.lineTo(r, b); c.stroke();
  c.strokeStyle = 'rgba(143,163,175,0.5)'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(0.5), t); c.lineTo(X(0.5), b); c.stroke(); c.setLineDash([]);
  let gNow = 1; c.strokeStyle = '#e3f2f8'; c.lineWidth = 2; c.beginPath(); c.moveTo(X(0), Y(1));
  for (const k of collisions) { if (k.s > sc) break; c.lineTo(X(k.s), Y(gNow)); gNow = k.gamma; c.lineTo(X(k.s), Y(gNow)); } c.lineTo(X(sc), Y(gNow)); c.stroke();
  for (const k of collisions) { if (k.s > sc) break; c.fillStyle = COLORS.gas; c.fillRect(X(k.s) - 1.5, b - 6, 3, 6); }   // only the collisions that have happened
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(X(sc), Y(gNow), 3.5, 0, 2 * Math.PI); c.fill();
  c.font = '400 11.5px Inter, sans-serif'; c.fillStyle = COLORS.label; c.textBaseline = 'top'; c.textAlign = 'center';
  c.fillText('G1', X(0) + 6, b + 4); c.fillText('G2', X(0.5), b + 4); c.fillText('G3', X(1) - 8, b + 4);
  c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText('γ 1', l - 3, Y(1)); c.fillText('0', l - 3, Y(0));
  return gNow;
}

/** 4. W(x, p): rows x (crop), columns p; teal-white where positive, violet where negative. */
export function drawWigner(cv, dpr, { W, p, M, i0, i1, x0, h }) {
  const F = fit(cv, dpr); if (!F) return; const { c } = F, P = p.length, l = PAD.l * dpr, t = PAD.t * dpr, iw = Math.round((F.W - PAD.l - PAD.r) * dpr), ih = Math.round((F.H - PAD.t - PAD.b) * dpr);
  let mx = 1e-30; for (let i = i0; i < i1; i++) for (let j = 0; j < P; j++) mx = Math.max(mx, Math.abs(W[i * P + j]));
  const img = c.createImageData(iw, ih), d = img.data;
  for (let y = 0; y < ih; y++) { const j = Math.min(P - 1, Math.floor((ih - 1 - y) / ih * P));
    for (let xq = 0; xq < iw; xq++) { const i = i0 + Math.min(i1 - i0 - 1, Math.floor(xq / iw * (i1 - i0))), v = W[i * P + j] / mx, k = Math.min(1, Math.abs(v) ** 0.6), o = 4 * (y * iw + xq);
      const C = v >= 0 ? [242, 255, 249] : [122, 60, 255]; d[o] = 11 + (C[0] - 11) * k; d[o + 1] = 29 + (C[1] - 29) * k; d[o + 2] = 41 + (C[2] - 41) * k; d[o + 3] = 255; } }
  c.putImageData(img, l, t);
  axisText(c, dpr, 'p', 6, PAD.t + 2); axisText(c, dpr, `x (µm), ${(x0 + i0 * h).toFixed(1)} to ${(x0 + i1 * h).toFixed(1)} · p ±${p.at(-1).toFixed(0)} rad/µm`, PAD.l, F.H - PAD.b + 4);
}

/** 2. ρ(x, x′) at the latest collision's plane, just before it and just after it (after = before × η(x − x′)), side by side, on an
 *  n × n crop around the molecule's peak; dashed: the diagonal; blue and pink: the ridges |x − x′| = sep of the two paths of one fringe. */
export function drawRhoPair(cv, dpr, { before, after, M, i0, n, h, x0, sep }) {
  const F = fit(cv, dpr); if (!F) return; const { c } = F, gap = 10, top = 16, side = Math.max(20, Math.min((F.W - 8 - gap) / 2, F.H - top - 20)), S = Math.round(side * dpr);
  let pk = 1e-30; for (let i = i0; i < i0 + n; i++) pk = Math.max(pk, Math.abs(before[2 * (i * M + i)]));
  [[before, 4, 'just before'], [after, 4 + side + gap, 'just after']].forEach(([rho, lx, title]) => {
    const img = c.createImageData(S, S), d = img.data;
    for (let y = 0; y < S; y++) { const i = i0 + Math.min(n - 1, Math.floor((S - 1 - y) / S * n));
      for (let xq = 0; xq < S; xq++) { const j = i0 + Math.min(n - 1, Math.floor(xq / S * n)), o2 = 2 * (i * M + j), v = Math.min(1, Math.sqrt(Math.hypot(rho[o2], rho[o2 + 1]) / pk)), li = Math.round(v * 255) * 4, o = 4 * (y * S + xq);
        d[o] = LUT[li]; d[o + 1] = LUT[li + 1]; d[o + 2] = LUT[li + 2]; d[o + 3] = 255; } }
    c.putImageData(img, Math.round(lx * dpr), Math.round(top * dpr));
    c.save(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(lx, top + side); c.lineTo(lx + side, top); c.stroke(); c.setLineDash([]);
    if (sep > 0) { const k = sep / (n * h) * side; for (const [col, sg] of [[COLORS.pathA, 1], [COLORS.pathB, -1]]) { if (k >= side) continue; c.strokeStyle = col; c.globalAlpha = 0.85; c.beginPath();
      if (sg > 0) { c.moveTo(lx + k, top + side); c.lineTo(lx + side, top + k); } else { c.moveTo(lx, top + side - k); c.lineTo(lx + side - k, top); } c.stroke(); } }
    c.restore();
    axisText(c, dpr, title, lx, 1, 'left', 'top', '#c7dbe5');
  });
  axisText(c, dpr, `x, x′ (µm), ${(x0 + i0 * h).toFixed(2)} to ${(x0 + (i0 + n) * h).toFixed(2)}`, 4, top + side + 4);
}
