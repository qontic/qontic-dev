// The pressure ladder beside the gas controls: the predicted screen pattern (engine.predict, the same model as the screen's theory
// curve) at a few pressures, each row a strip of fringes with its visibility, and a sprinkle of gas particles whose number grows with
// the density n = p/k_BT. The row of the current pressure is outlined. Computed, not illustrative (except the atoms' places).
import { sequentialLUT, COLORS, THEME } from './palette.js?v=2.14.1';

const LUT = sequentialLUT();
export const LADDER_P = [0, 0.5, 1, 2, 3];

/** rows: [{ p, x: Float64Array, y: Float64Array (pattern), V }], current: p now (its row is drawn too, if not on the ladder). */
export function drawLadder(cv, rows, current, T, dpr) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H || !rows?.length) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const n = rows.length, rowH = (H - 18) / n, x0 = 58, x1 = W - 40, sw = x1 - x0;
  c.font = '10.5px Inter, sans-serif'; c.textBaseline = 'middle'; c.fillStyle = COLORS.dim;
  c.textAlign = 'right'; c.fillText('10⁻⁶ mbar', x0 - 5, 7); c.textAlign = 'left'; c.fillText('predicted screen', x0, 7); c.textAlign = 'right'; c.fillText('visibility', W, 7);
  c.font = '12px Inter, sans-serif';
  rows.forEach((row, i) => {
    const y0 = 16 + i * rowH, h = rowH - 5, mx = Math.max(...row.y) || 1;
    // the gas: dots in a band left of the strip, as many as n ∝ p/T (illustrative places, seeded)
    const nd = Math.round(14 * row.p * 300 / T); let seed = 7 + i * 97;
    c.fillStyle = COLORS.gas;
    for (let k = 0; k < Math.min(60, nd); k++) { seed = (seed * 1664525 + 1013904223) >>> 0; const a = seed / 4294967296; seed = (seed * 1664525 + 1013904223) >>> 0; const b = seed / 4294967296; c.fillRect(4 + a * 24 - 0.8, y0 + 1 + b * (h - 2) - 0.8, 1.6, 1.6); }
    for (let px = 0; px < sw; px++) {
      const t = px / (sw - 1), j = Math.round(t * (row.y.length - 1)), v = Math.min(1, (row.y[j] / mx) ** 0.9), li = Math.round(v * 255) * 4;
      c.fillStyle = `rgb(${LUT[li]},${LUT[li + 1]},${LUT[li + 2]})`; c.fillRect(x0 + px, y0, 1.05, h);
    }
    const on = Math.abs(row.p - current) < 1e-9;
    if (on) { c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.strokeRect(x0 - 1, y0 - 1, sw + 2, h + 2); }
    c.fillStyle = on ? COLORS.text : COLORS.dim; c.textAlign = 'right'; c.fillText(row.p === 0 ? 'none' : row.p.toFixed(row.p < 1 ? 1 : 0), x0 - 5, y0 + h / 2);
    c.textAlign = 'left'; if (on) c.fillStyle = '#ffd68c'; c.fillText(`${Math.round(100 * row.V)} %`, x1 + 5, y0 + h / 2);   // the current pressure's visibility in gold, the colour for "now"
  });
}

/** The real proportions and speeds (computed from the parameters): the apparatus drawn to scale as a 44 cm line whose 10 µm window
 *  is far thinner than a pixel, the times, the molecule and the gas. info: { L (m), w (µm), lam (pm), v, flightMs, storyS, gas, vT, spacing (µm), n }. */
export function drawScaleCard(cv, info, dpr) {
  const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  c.font = '600 12px Inter, sans-serif'; c.fillStyle = COLORS.text; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(`Real size: ${(2 * info.L * 100).toFixed(0)} cm long, ${(2 * info.w).toFixed(0)} µm window`, 0, 7);
  const x0 = 4, x1 = W - 4, y = 24, len = x1 - x0;
  c.strokeStyle = '#8fa3af'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();   // the beam: 10 µm tall in 44 cm, i.e. 1/40,000 of a pixel here
  for (const [f, t] of [[0, 'G1'], [0.5, 'G2'], [1, 'G3']]) { const x = x0 + f * len; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y + 4); c.stroke(); c.fillStyle = COLORS.dim; c.font = '10px Inter, sans-serif'; c.textAlign = f === 0 ? 'left' : f === 1 ? 'right' : 'center'; c.fillText(t, x, y + 11); }
  c.font = '12px Inter, sans-serif'; c.textAlign = 'left'; c.fillStyle = '#bfd8e4';
  const lines = [
    `C₇₀ 1 nm, ${info.v.toFixed(0)} m/s, real λ ${info.lam.toFixed(1)} pm`,
    `flight ${info.flightMs.toFixed(2)} ms, shown in ${info.storyS} s (${Math.round(info.storyS / (info.flightMs * 1e-3)).toLocaleString('en-US')}× slower)`,
    info.gas ? `${info.gas} ${info.vT.toFixed(0)} m/s, one particle per ${info.spacing.toFixed(1)} µm` : 'no gas',
  ];
  lines.forEach((t, i) => c.fillText(t, 0, 50 + 15 * i));
}

/** The colour legend: one meaning per colour, as on the stage and the screen. */
/** The legend (canvas, 12 px): one line per colour, for the stage's colour mode and view. */
export function drawLegend(cv, mode = 'crests', view = 'orthodox', dpr = 1) {
  const W = cv?.clientWidth, H = cv?.clientHeight; if (!W || !H) return;
  const key = `${THEME.version}/${mode}/${view}/${W}x${H}/${dpr}`; if (cv.dataset.key === key) return; cv.dataset.key = key;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const teal = LUT ? `rgb(${LUT[4 * 200]},${LUT[4 * 200 + 1]},${LUT[4 * 200 + 2]})` : '#63d6b0';
  const wave = mode === 'phase' ? ['hue', 'wave: brightness |ψ|, hue its phase'] : mode === 'interference' ? ['int', 'violet less, white more than openings alone'] : ['wave', 'molecule wave (C₇₀), bands: crests', teal];
  const items = [wave, ...(view === 'pilot' ? [['dot', 'the particle, and the clicks', '#ffffff'], ['dot', 'pale dots: its possible positions', '#d7faf6']] : [['dot', 'the clicks on the screen', '#ffffff']]), ['dot', 'gas particles and their records', COLORS.gas], ['line', 'the two paths of one fringe', COLORS.pathA, COLORS.pathB],
    ...(view === 'orthodox' ? [['wave', 'grey: a mixture, no definite phase', '#8a979e']] : []), ['wave', "faint: the last molecules' waves", 'rgba(99,214,176,0.35)'], ['strip', 'strip: collisions and γ', COLORS.gas]];
  c.font = '12px Inter, sans-serif'; c.textBaseline = 'middle';
  items.forEach(([kind, text, col, col2], i) => {
    const y = 8 + i * 16;
    if (kind === 'dot') { c.fillStyle = col; c.beginPath(); c.arc(8, y, 3, 0, 2 * Math.PI); c.fill(); }
    else if (kind === 'line') { c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.moveTo(1, y - 2); c.lineTo(15, y - 2); c.stroke(); c.strokeStyle = col2; c.beginPath(); c.moveTo(1, y + 2); c.lineTo(15, y + 2); c.stroke(); }
    else if (kind === 'strip') { c.fillStyle = '#0b1d29'; c.fillRect(1, y - 3, 14, 6); c.fillStyle = '#e3f2f8'; c.fillRect(1, y - 2, 14, 1.2); c.fillStyle = col; c.fillRect(7, y - 4, 2, 8); }
    else if (kind === 'hue') { for (let k = 0; k < 14; k++) { c.fillStyle = `hsl(${k * 26},55%,70%)`; c.fillRect(1 + k, y - 4, 1.2, 8); } }
    else if (kind === 'int') { const g = c.createLinearGradient(1, 0, 15, 0); g.addColorStop(0, '#7a3cff'); g.addColorStop(0.5, '#0b1d29'); g.addColorStop(1, '#f2fff9'); c.fillStyle = g; c.fillRect(1, y - 4, 14, 8); }
    else { c.fillStyle = col; c.fillRect(1, y - 4, 14, 8); }
    c.fillStyle = '#bfd8e4'; c.fillText(text, 22, y);
  });
  c.fillStyle = '#8fa9b6'; c.fillText('Each plane of the wave is scaled to its peak.', 1, 8 + items.length * 16);
}
