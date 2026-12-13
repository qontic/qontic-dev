// The fringes left against the gas pressure: V/V0 = e^(-p/p0) for the chosen gas (the model curve), the 2003 measurement for
// methane (Hornberger et al. 2003, Fig. 2, divided by their fitted V0), and the student's own runs, one point per pressure, each the
// visibility of that run's clicks divided by the model's V0, with its statistical error.
import { COLORS, THEME } from '../render/palette.js?v=2.10.0';
import { FIG2, FIG2_FIT } from '../physics/constants.js?v=2.10.0';

export function drawVp(canvas, dpr, { p0, p, gas, runs }) {
  const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  const light = THEME.light, ink = light ? '#1d3442' : '#dbe8ef', dim = light ? '#5b7380' : '#8fa9b6', grid = light ? 'rgba(29,52,66,0.15)' : 'rgba(219,232,239,0.12)';
  const L = 38, R = 8, T = 22, B = 30, pMax = Math.max(3, Math.ceil((p ?? 0) + 0.5)), X = q => L + q / pMax * (W - L - R), Y = r => T + (1 - r / 1.1) * (H - T - B);
  c.font = '400 11px Inter, sans-serif'; c.fillStyle = dim; c.strokeStyle = grid; c.lineWidth = 1;
  for (const r of [0, 0.25, 0.5, 0.75, 1]) { c.beginPath(); c.moveTo(L, Y(r)); c.lineTo(W - R, Y(r)); c.stroke(); c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(`${Math.round(100 * r)} %`, L - 4, Y(r)); }
  for (let q = 0; q <= pMax; q++) { c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(String(q), X(q), H - B + 4); }
  c.fillText('gas pressure (10⁻⁶ mbar)', (L + W - R) / 2, H - 13);
  c.fillStyle = ink; c.font = '600 12px Inter, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText('Fringe contrast remaining, V / V₀', 2, 2); c.font = '400 11px Inter, sans-serif'; c.fillStyle = dim;
  if (Number.isFinite(p)) { c.strokeStyle = light ? 'rgba(29,52,66,0.35)' : 'rgba(219,232,239,0.3)'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(p), T); c.lineTo(X(p), H - B); c.stroke(); c.setLineDash([]); }
  if (p0 > 0) {   // the model: e^(-p/p0)
    c.strokeStyle = COLORS.theory; c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i <= 120; i++) { const q = pMax * i / 120, x = X(q), y = Y(Math.exp(-q / p0)); if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.stroke();
  }
  if (gas === 'CH4') {   // the 2003 measurement, as hollow squares
    c.strokeStyle = dim; c.lineWidth = 1.2;
    for (const [q, v] of FIG2) { if (q > pMax) continue; const x = X(q), y = Y(v / FIG2_FIT.V0); c.strokeRect(x - 2.5, y - 2.5, 5, 5); }
  }
  c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 1.2;   // the student's runs, with ± error bars
  for (const r of runs) { const x = X(r.p), y = Y(Math.max(0, r.r)); c.beginPath(); c.moveTo(x, Y(Math.max(0, r.r - r.e))); c.lineTo(x, Y(Math.min(1.1, r.r + r.e))); c.stroke(); c.beginPath(); c.arc(x, y, 3.5, 0, 2 * Math.PI); c.fill(); }
}
