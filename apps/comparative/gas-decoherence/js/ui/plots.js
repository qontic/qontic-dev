// Plot manager of the gas-decoherence app (same manager as the quantum-eraser app): add, remove, fold, reorder cards.
// Each plot's data are computed once per dependency key and cached; folding or hiding never recomputes. Every plot has
// labelled axes with units, a legend and error bars where they apply.
import { COLORS, THEME } from '../render/palette.js?v=2.14.1';
import { FIG2, GASES } from '../physics/constants.js?v=2.14.1';
import { predict, environmentSummary } from '../physics/engine.js?v=2.14.1';
import { talbotScan } from '../physics/predict.js?v=2.14.1';
import { collisionRate, thermalWavelength, bA, decoherenceRateIsotropic, decoherenceRateGauss, decoherenceRateVdw, p0Model } from '../physics/scattering.js?v=2.14.1';

const range = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const logRange = (a, b, n) => range(Math.log10(a), Math.log10(b), n).map(v => 10 ** v);
const fact = n => (n <= 1 ? 1 : n * fact(n - 1));

/** First-harmonic visibility of clicks (what a sine fit gives): V = 2|⟨e^{2πix/d}⟩|, σ ≈ √(2/N). */
/**
 * First-harmonic visibility of clicks on whole periods of d, ± σ ≈ √(2/N) (reference analysis.visibility_from_clicks).
 * With the fringe phase φ of the prediction: V = (2/N) Re(e^{−iφ} Σ e^{2πix/d}), unbiased even at low signal. Without
 * it: the magnitude with the shot-noise floor removed, 2√(|Σ|² − N)/N (cut at 0).
 */
export function clickVisibility(xs, d, phase = null) {
  let re = 0, im = 0; for (const x of xs) { re += Math.cos(2 * Math.PI * x / d); im += Math.sin(2 * Math.PI * x / d); }
  const N = xs.length; if (!N) return null;
  const V = phase === null ? 2 * Math.sqrt(Math.max(0, re * re + im * im - N)) / N : 2 * (re * Math.cos(phase) + im * Math.sin(phase)) / N;
  return { V, err: Math.sqrt(2 / N) };
}

export const PLOTS = {
  sampled: {
    title: 'Predicted vs sampled pattern in the G3 plane', x: 'screen position x (µm)', y: 'probability per µm',
    deps: S => `${S.modelKey}/${S.record.revision}/${S.bins}`,
    compute(S) {
      const w = S.w, bins = S.bins, bw = 2 * w / bins, N = S.record.detected, counts = S.record.histogram(bins, w), xb = b => -w + (b + 0.5) * bw;
      const pg = S.theoryBins('all', bins), pv = S.theoryBins('k0', bins);
      return { series: [
        { type: 'line', color: COLORS.theory, label: 'with gas (theory)', data: Array.from(pg, (q, b) => [xb(b), q / bw]) },
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: 'no collision (vacuum)', data: Array.from(pv, (q, b) => [xb(b), q / bw]) },
        { type: 'points', color: COLORS.unread, label: N >= 50 ? `this run's clicks ± √n (N = ${N.toLocaleString('en-US')})` : `this run's clicks: drawn from N = 50 (now ${N})`, data: N >= 50 ? Array.from(counts, (v, b) => [xb(b), v / N / bw, Math.sqrt(v) / N / bw]) : [] },
      ], xRange: [-w, w], yRange: [0, 1.8 * Math.max(...Array.from(pg, q => q / bw))] };   // the theory sets the scale, not a few clicks' error bars
    },
  },
  visibility: {
    title: 'Fringe visibility vs gas pressure', x: 'pressure p (10⁻⁶ mbar)', y: 'visibility (%)',
    deps: S => `${S.modelKey}/${S.record.revision}`,
    compute(S) {
      const ps = range(0, 3, 31), pts = ps.map(p => predict(S.setup, { ...S.prm, p }, 101));
      const series = [
        { type: 'line', color: COLORS.theory, label: `model, G3-scan visibility, ${S.prm.gas === 'none' ? 'no gas' : GASES[S.prm.gas].short} (p₀: ${S.prm.model === 'measured' ? 'the measured value' : S.prm.model === 'theory' ? 'full theory' : 'van der Waals'})`, data: ps.map((p, i) => [p, 100 * pts[i].scan.Vs]) },
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: 'teaching-screen visibility', data: ps.map((p, i) => [p, 100 * pts[i].V]) },
        { type: 'points', color: '#c9d6dc', square: true, label: 'Hornberger et al. 2003, Fig. 2 (CH₄, 117 m/s)', data: FIG2.map(([p, V, hi, lo]) => [p, V, hi ? (hi - lo) / 2 : 0]) },
      ];
      const xs = S.record.hits.map(id => S.record.events[id].hit), fit = xs.length >= 200 ? clickVisibility(xs, S.setup.d, S.pred.phase) : null;
      if (fit) series.push({ type: 'points', color: COLORS.plus, label: `measured from ${xs.length.toLocaleString('en-US')} clicks ± 1σ`, data: [[S.prm.gas === 'none' ? 0 : S.prm.p, 100 * fit.V, 100 * fit.err]] });   // no gas: the point belongs at p = 0
      const cur = S.prm.gas === 'none' ? 0 : S.prm.p, Vc = 100 * S.pred.V;   // the teaching screen's visibility, as the screens above show it
      return { series, xRange: [0, 3], yRange: [0, 70], current: [cur, Vc], currentLabel: `now: ${cur.toFixed(2)} → ${Vc.toFixed(0)} % (teaching screen)` };
    },
  },
  rate: {
    title: 'Localisation rate Γ(Δx) vs path separation', x: 'separation Δx (nm)', y: 'Γ(Δx)/Γ_tot',
    deps: S => `${S.prm.gas}/${S.prm.T}/${S.prm.v}/${S.prm.ell}`,
    compute(S) {
      const gas = S.prm.gas === 'none' ? 'CH4' : S.prm.gas, T = S.prm.T, v = S.prm.v, G = collisionRate(gas, 1, T, v), lth = thermalWavelength(gas, T), b = bA(gas, v);
      const dx = logRange(1e-5, 1e4, 120);
      return { logX: true, logY: true, series: [
        { type: 'line', color: COLORS.theory, label: `isotropic scattering (λ_th = ${(lth * 1e3).toFixed(0)} pm)`, data: dx.map(x => [x, decoherenceRateIsotropic(gas, 1, T, v, x) / G]) },
        { type: 'line', color: COLORS.pathA, label: `Gaussian teaching model (ℓ = ${(S.prm.ell * 1e3).toFixed(0)} nm)`, data: dx.map(x => [x, decoherenceRateGauss(gas, 1, T, v, x, S.prm.ell) / G]) },
        { type: 'line', color: '#c9d6dc', dash: [6, 2, 2, 2], label: `van der Waals eikonal (b_A = ${b.toFixed(1)} nm)`, data: dx.filter(x => x > 0.05 * b).map(x => [x, decoherenceRateVdw(gas, 1, T, v, x) / G]) },
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: 'Δx² and saturation at Γ_tot', data: [...dx.filter(x => x < lth).map(x => { const k2 = decoherenceRateIsotropic(gas, 1, T, v, 1e-3 * lth) / G / (1e-3 * lth) ** 2; return [x, k2 * x * x]; }), [1e2, 1], [1e4, 1]] },
      ], xRange: [-5, 4], yRange: [-9, 0.3] };
    },
  },
  gases: {
    title: '1/e pressure p₀ for each gas', x: 'gas', y: 'p₀ (10⁻⁶ mbar)',
    deps: S => `${S.prm.T}/${S.prm.v}/${S.prm.L}`,
    compute(S) {
      const g = Object.keys(GASES), at = (m, k) => p0Model(k, S.prm.T, S.prm.v, m, S.prm.L);
      return { xTicks: g.map((k, i) => [i, GASES[k].short]), series: [
        { type: 'points', color: '#c9d6dc', square: true, label: 'measured ± error (Hackermüller et al. 2003)', data: g.map((k, i) => [i - 0.15, at('measured', k), GASES[k].dp0 * at('measured', k) / GASES[k].p0]) },
        { type: 'points', color: COLORS.theory, label: "the authors' full theory", data: g.map((k, i) => [i, at('theory', k)]) },
        { type: 'points', color: COLORS.pathA, label: 'van der Waals Eq. 6 (computed here)', data: g.map((k, i) => [i + 0.15, at('vdw', k)]) },
      ], xRange: [-0.6, g.length - 0.4], yRange: [0, 2.2] };
    },
  },
  talbot: {
    title: 'Talbot–Lau resonance: vacuum visibility vs grating period', x: 'grating period d (µm)', y: 'visibility (%)',
    deps: S => `${S.prm.v}/${S.prm.L}/${S.prm.a}/${S.prm.g2}/${S.prm.mass}`,
    compute(S) {
      const t = talbotScan(S.setup);
      return { series: [
        { type: 'line', color: COLORS.theory, label: 'teaching-screen visibility', data: t.map(p => [p.d, 100 * p.V]) },
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: 'G3-scan visibility', data: t.map(p => [p.d, 100 * p.Vscan]) },
        { type: 'points', color: COLORS.select, label: `current d = ${S.prm.d.toFixed(3)} µm`, data: [[S.prm.d, 100 * S.pred.V0]] },
      ], xRange: [0.75, 1.25] };
    },
  },
  collisions: {
    title: 'Gas records per molecule', x: 'number of collisions k', y: 'fraction of molecules',
    deps: S => `${S.modelKey}/${S.record.revision}`,
    compute(S) {
      const nb = S.pred.nbar, K = 7, counts = new Float64Array(K); let n = 0;
      for (const e of S.record.events) if (e.landed) { counts[Math.min(K - 1, e.ncol)]++; n++; }
      return { series: [
        { type: 'line', color: COLORS.theory, label: `Poisson, n̄ = ${nb.toFixed(2)} kicks`, data: Array.from({ length: K }, (_, k) => [k, Math.exp(-nb) * nb ** k / fact(k)]) },
        { type: 'points', color: COLORS.unread, label: `launched molecules ± √n (N = ${n.toLocaleString('en-US')})`, data: n ? Array.from(counts, (v, k) => [k, v / n, Math.sqrt(v) / n]) : [] },
      ], xRange: [-0.3, K - 0.7], yRange: [0, 1.02] };
    },
  },
  coherence: {
    title: 'Path coherence along the flight (molecule in view)', x: 'flight fraction s', y: 'γ, purity',
    deps: S => `${S.modelKey}/${S.focusKey}`,
    compute(S) {
      const times = S.focusTimes || [], env = environmentSummary(S.setup, times), steps = [[0, 1]];
      env.steps.forEach(st => { steps.push([st.s, steps.at(-1)[1]]); steps.push([st.s, st.gamma]); }); steps.push([1, env.gamma]);
      return { series: [
        { type: 'line', color: COLORS.plus, label: `γ = Π η(ξ g(s_j)), ${times.length} collision(s)`, data: steps },
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: `purity (1 + γ²)/2 = ${env.purity.toFixed(2)}`, data: steps.map(([s, g]) => [s, (1 + g * g) / 2]) },
      ], xRange: [0, 1], yRange: [0, 1.05] };
    },
  },
  counts: {
    title: 'Clicks vs time', x: 'time (s, studio clock)', y: 'recorded clicks',
    deps: S => `${S.record.revision}/${S.countHistory.length}`,
    compute(S) { const h = S.countHistory; return { series: [{ type: 'step', color: COLORS.unread, label: 'cumulative clicks', data: h.map(([t, n]) => [t, n]) }], xRange: [h.length ? h[0][0] : 0, Math.max(h.length ? h.at(-1)[0] : 1, (h[0]?.[0] ?? 0) + 1)] }; },
  },
  g3scan: {
    title: 'G3 mask scan (the 2003 detector)', x: 'G3 offset (µm)', y: 'transmitted fraction',
    deps: S => S.modelKey,
    compute(S) {
      const s = S.pred.scan, o = Array.from(s.offs);
      return { series: [
        { type: 'line', color: COLORS.dim, dash: [4, 3], label: `vacuum, V = ${(100 * s.Vs0).toFixed(1)} %`, data: o.map((x, i) => [x, s.vac[i]]) },
        { type: 'line', color: COLORS.theory, label: `with gas, V = ${(100 * s.Vs).toFixed(1)} %`, data: o.map((x, i) => [x, s.gas[i]]) },
      ] };
    },
  },
};
PLOTS.decay = {
  title: 'Off-diagonal ρ: path coherence γ after k collisions', x: 'collisions k of a molecule', y: 'γ = Π η (log)',
  deps: S => `${S.modelKey}/${Math.floor(S.record.revision / 20)}/${S.focusKey}`,
  compute(S) {
    const xi = S.xi, ell = S.setup.ell, eta = s => Math.exp(-((xi * (s < 0.5 ? 2 * s : 2 * (1 - s))) ** 2) / (8 * ell * ell));
    let mean = 0; for (let i = 0; i < 2000; i++) mean += eta((i + 0.5) / 2000); mean /= 2000;
    const K = 6, sum = new Float64Array(K + 1), sum2 = new Float64Array(K + 1), n = new Float64Array(K + 1);
    for (const g of S.gammas()) { const k = Math.min(K, g.k); sum[k] += g.g; sum2[k] += g.g * g.g; n[k]++; }
    const pts = [], cloud = S.gammas().map((g, i) => [Math.min(K, g.k) + ((i * 0.6180339) % 1 - 0.5) * 0.36, Math.max(1e-6, g.g)]); for (let k = 0; k <= K; k++) if (n[k] >= 30) { const m = sum[k] / n[k], sd = Math.sqrt(Math.max(0, sum2[k] / n[k] - m * m) / n[k]); pts.push([k, Math.max(1e-6, m), m > 0 ? Math.min(2, sd / (m * Math.LN10)) : 0]); }
    const series = [
      { type: 'line', color: COLORS.theory, label: `⟨η⟩ᵏ, ⟨η⟩ = ${mean.toFixed(3)} (collision place uniform in s)`, data: Array.from({ length: 31 }, (_, i) => [i / 5, Math.max(1e-6, mean ** (i / 5))]) },
      { type: 'points', color: 'rgba(219,232,239,0.25)', small: true, label: `each molecule of this run (${S.gammas().length.toLocaleString('en-US')})`, data: cloud },
      { type: 'points', color: COLORS.unread, label: 'mean γ ± s.e. where 30 or more molecules', data: pts },
    ];
    const f = S.focusGamma; if (f) series.push({ type: 'points', color: '#ffffff', label: `the molecule in view: γ = ${f.g < 1e-3 ? f.g.toExponential(1) : f.g.toFixed(3)}`, data: [[f.k, Math.max(1e-6, f.g)]], ring: true });
    return { series, xRange: [-0.4, K + 0.4], yRange: [-6, 0.2], logY: true };
  },
};
PLOTS.entropy = {
  title: 'Many Worlds: branching entropy written vs molecules', x: 'molecules drawn on the stage', y: 'entropy (bits)',
  deps: S => `${S.modelKey}/${S.surprisal.length}`,
  compute(S) {
    const H = S.H1, n = S.surprisal.length, N = Math.max(4, n);
    return { series: [
      { type: 'line', color: COLORS.theory, label: `n × H, H = ${H.toFixed(2)} bits per molecule (Born weights)`, data: [[0, 0], [N, N * H]] },
      { type: 'points', color: '#ffffff', label: 'the followed branch: −log₂ of its Born weight, summed', data: S.surprisal.map(([k, b]) => [k, b]) },
    ], xRange: [0, N], current: n ? [n, S.surprisal.at(-1)[1]] : null };
  },
};
export const PLOT_ORDER = ['visibility', 'g3scan', 'decay', 'entropy', 'rate', 'gases', 'talbot', 'collisions'];   // 2.14.0: 'coherence' and 'counts' are no longer offered
/** The default plots of each view (the panel opens with them the first time). */
export const PLOT_DEFAULTS = { orthodox: ['visibility', 'g3scan'], pilot: ['visibility', 'g3scan'], mw: ['visibility', 'g3scan'] };   // 2.14.0: the two comparisons with the 2003 data

/** Draw one plot: axes with ticks and labels, series (line, step, points with error bars), legend. */
export function drawPlot(canvas, dpr, def, data, hover = null) {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  c.font = '400 12px Inter, Arial, sans-serif';
  const L = 46, R = W - 8, leg = legendLayout(c, data.series, 4, W - 8), rot = c.measureText(def.y).width <= H - 30 - (8 + 15 * leg.rows + 4) - 4;
  const T = 8 + 15 * leg.rows + (rot ? 4 : 18), B = H - 30;   // a y title too long to stand beside the axis gets its own line above the plot
  if (data.logX || data.logY) data = { ...data, series: data.series.map(s => ({ ...s, data: s.data.filter(p => (!data.logX || p[0] > 0) && (!data.logY || p[1] > 0)).map(([x, y, e]) => [data.logX ? Math.log10(x) : x, data.logY ? Math.log10(y) : y, e]) })) };
  const pts = data.series.flatMap(s => s.data);
  const xr = data.xRange || [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0]))];
  let yr = data.yRange;
  if (!yr) { const ys = pts.flatMap(p => [p[1] + (p[2] || 0), p[1] - (p[2] || 0)]); yr = [Math.min(0, ...ys), Math.max(1e-9, ...ys) * 1.08]; }
  const X = x => L + (R - L) * (x - xr[0]) / (xr[1] - xr[0] || 1), Y = y => B - (B - T) * (y - yr[0]) / (yr[1] - yr[0] || 1);
  canvas._plot = { X, Y, L, R, T, B, series: data.series, logX: data.logX, logY: data.logY };
  c.strokeStyle = 'rgba(59,93,112,0.35)'; c.lineWidth = 1; c.beginPath();   // faint grid at the y ticks
  for (const v of (function () { const a = yr[0], b = yr[1], st = 10 ** Math.floor(Math.log10((b - a) / 4 || 1)), m = [1, 2, 5, 10].find(k => (b - a) / (k * st) <= 4) * st, o = []; for (let q = Math.ceil(a / m) * m; q <= b + 1e-9; q += m) o.push(q); return o; })()) { c.moveTo(L, Math.round(Y(v)) + 0.5); c.lineTo(R, Math.round(Y(v)) + 0.5); }
  c.stroke();
  c.strokeStyle = COLORS.axis; c.lineWidth = 1; c.beginPath(); c.moveTo(L, T); c.lineTo(L, B); c.lineTo(R, B); c.stroke();
  c.font = '400 12px Inter, Arial, sans-serif'; c.fillStyle = COLORS.dim; c.textBaseline = 'top'; c.textAlign = 'center';
  const nice = (a, b, n) => { const step = 10 ** Math.floor(Math.log10((b - a) / n || 1)), m = [1, 2, 5, 10].find(k => (b - a) / (k * step) <= n) * step; const out = []; for (let v = Math.ceil(a / m) * m; v <= b + 1e-9; v += m) out.push(+v.toPrecision(6)); return out; };
  const sup = k => String(k).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]), lab = (v, log) => (log ? `10${sup(v)}` : String(v));
  const xt = data.xTicks || nice(xr[0], xr[1], 6).filter(v => !data.logX || Number.isInteger(v)).map(v => [v, lab(v, data.logX)]);
  for (const [v, l] of xt) { c.fillText(l, X(v), B + 3); c.beginPath(); c.moveTo(X(v), B); c.lineTo(X(v), B + 3); c.stroke(); }
  c.fillText(def.x, (L + R) / 2, B + 16);
  c.textAlign = 'right'; c.textBaseline = 'middle';
  for (const v of nice(yr[0], yr[1], 4).filter(v => !data.logY || Number.isInteger(v))) { c.fillText(lab(v, data.logY), L - 4, Y(v)); c.beginPath(); c.moveTo(L - 3, Y(v)); c.lineTo(L, Y(v)); c.stroke(); }
  if (rot) { c.save(); c.translate(11, (T + B) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText(def.y, 0, 0); c.restore(); }
  else { c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(`↑ ${def.y}`, 4, T - 11); }   // short cards: the y title on its own line above the plot, clear of ticks and curves
  c.save(); c.beginPath(); c.rect(L, T - 2, R - L, B - T + 4); c.clip();
  for (const s of data.series) {
    c.strokeStyle = s.color; c.fillStyle = s.color; c.lineWidth = 1.5; c.setLineDash(s.dash || []);
    if (s.type === 'line' || s.type === 'step') {
      c.beginPath();
      s.data.forEach(([x, y], i) => { if (!i) c.moveTo(X(x), Y(y)); else { if (s.type === 'step') c.lineTo(X(x), Y(s.data[i - 1][1])); c.lineTo(X(x), Y(y)); } });
      c.stroke();
    } else {
      c.setLineDash([]); c.lineWidth = 1;
      for (const [x, y, e] of s.data) {
        if (e) { c.beginPath(); c.moveTo(X(x), Y(y + e)); c.lineTo(X(x), Y(y - e)); c.moveTo(X(x) - 3, Y(y + e)); c.lineTo(X(x) + 3, Y(y + e)); c.moveTo(X(x) - 3, Y(y - e)); c.lineTo(X(x) + 3, Y(y - e)); c.stroke(); }
        c.beginPath(); if (s.square) c.rect(X(x) - 2.6, Y(y) - 2.6, 5.2, 5.2); else c.arc(X(x), Y(y), s.ring ? 4.5 : s.small ? 1.6 : 2.6, 0, 2 * Math.PI); if (s.ring) { c.lineWidth = 2; c.stroke(); } else c.fill();
      }
    }
  }
  if (data.current) {   // the current value: a gold ring (the apps' colour for "now") with a dashed drop line
    const [cx0, cy0] = data.current, px = X(data.logX ? Math.log10(cx0) : cx0), py = Y(data.logY ? Math.log10(cy0) : cy0);
    c.setLineDash([3, 3]); c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px, B); c.lineTo(px, py); c.stroke(); c.setLineDash([]);
    c.strokeStyle = '#ffd68c'; c.lineWidth = 2; c.beginPath(); c.arc(px, py, 5, 0, 2 * Math.PI); c.stroke();
    if (data.currentLabel) { c.font = '600 12px Inter, Arial, sans-serif'; c.fillStyle = '#ffd68c'; c.textAlign = 'right'; c.textBaseline = 'top'; c.fillText(data.currentLabel, R - 4, T + 4); }   // top right, off the curves
  }
  c.restore(); c.setLineDash([]);
  if (hover) {   // hover readout: the nearest data point, its values in the axes' units
    let best = null, bd = 30 * 30;
    for (const sr of data.series) for (const pt of sr.data) { const d = (X(pt[0]) - hover.x) ** 2 + (Y(pt[1]) - hover.y) ** 2; if (d < bd) { bd = d; best = { sr, pt }; } }
    if (!best && hover.x >= L && hover.x <= R) { let bx = Infinity; for (const sr of data.series) for (const pt of sr.data) { const d = Math.abs(X(pt[0]) - hover.x); if (d < bx) { bx = d; best = { sr, pt }; } } }   // else the point nearest in x
    if (best) {
      const [x, y, e] = best.pt, px = X(x), py = Y(y), un = v => (data.logY ? 10 ** v : v), fx = v => (data.logX ? 10 ** v : v), fmt = v => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v === 0 ? '0' : v.toPrecision(3));
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(px, T); c.lineTo(px, B); c.moveTo(L, py); c.lineTo(R, py); c.stroke();
      c.fillStyle = best.sr.color; c.beginPath(); c.arc(px, py, 4, 0, 2 * Math.PI); c.fill();
      c.font = '400 12px Inter, Arial, sans-serif';
      const lines = [best.sr.label, `${def.x}: ${fmt(fx(x))}`, `${def.y}: ${fmt(un(y))}${e ? ` ± ${fmt(e)}` : ''}`].flatMap(t => wrapWords(c, t, R - L - 20));   // wrapped, never cut
      const tw = Math.min(R - L - 8, Math.max(...lines.map(t => c.measureText(t).width)) + 12), th = 15 * lines.length + 8;
      const bx = Math.min(R - tw - 2, Math.max(L + 2, px + 10)), by = Math.min(B - th - 2, Math.max(T + 2, py - th - 8));
      c.fillStyle = 'rgba(7,19,29,0.94)'; c.strokeStyle = '#3b5d70'; c.beginPath(); c.rect(bx, by, tw, th); c.fill(); c.stroke();
      c.fillStyle = '#e3f2f8'; c.textAlign = 'left'; c.textBaseline = 'top'; lines.forEach((t, i) => c.fillText(t, bx + 6, by + 5 + 15 * i));
    }
  }
  if (data.message) { c.fillStyle = COLORS.label; c.textAlign = 'center'; c.textBaseline = 'middle'; wrap(c, data.message, (L + R) / 2, (T + B) / 2, R - L - 20); }
  // legend: whole labels, in rows; a label longer than the card wraps onto its own lines
  c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '400 12px Inter, Arial, sans-serif';
  for (const it of leg.items) {
    const s = it.s, x = it.x, y = 8 + 15 * it.row;
    c.strokeStyle = s.color; c.fillStyle = s.color; c.lineWidth = 1.5; c.setLineDash(s.dash || []);
    if (s.type === 'points') { c.beginPath(); if (s.square) c.rect(x + 4.5, y - 2.5, 5, 5); else c.arc(x + 7, y, 2.6, 0, 2 * Math.PI); c.fill(); } else { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 14, y); c.stroke(); }
    c.setLineDash([]); c.fillStyle = COLORS.label;
    it.lines.forEach((t, k) => c.fillText(t, x + 19, y + 15 * k));
  }
}
/** Words of text in lines no wider than w. */
function wrapWords(c, text, w) {
  const out = []; let line = '';
  for (const word of String(text).split(' ')) { const t = line ? line + ' ' + word : word; if (c.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line); return out;
}
/** Legend items placed left to right in rows of 15 px; a label too long for one row takes rows of its own. */
function legendLayout(c, series, x0, width) {
  const items = []; let x = x0, row = 0, rowsUsed = 0;
  for (const s of series) {
    const one = c.measureText(s.label).width + 19 + 14;
    if (one <= width) { if (x > x0 && x + one > x0 + width) { x = x0; row = rowsUsed; } items.push({ s, x, row, lines: [s.label] }); x += one; rowsUsed = Math.max(rowsUsed, row + 1); }
    else { const lines = wrapWords(c, s.label, width - 19); row = rowsUsed; items.push({ s, x: x0, row, lines }); rowsUsed = row + lines.length; x = x0 + width + 1; }
  }
  return { items, rows: Math.max(1, rowsUsed) };
}
function wrap(c, text, x, y, w) {
  const words = text.split(' '), lines = []; let line = '';
  for (const word of words) { const t = line ? line + ' ' + word : word; if (c.measureText(t).width > w && line) { lines.push(line); line = word; } else line = t; }
  lines.push(line);
  lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * 15));
}

/** The manager: cards in the bottom panel; cached data per card; counters for the tests. */
export class PlotManager {
  constructor(container) {
    this.container = container; this.cards = new Map(); this.cache = new Map(); this.computeCount = {}; this.drawCount = {};
  }
  has(kind) { return this.cards.has(kind); }
  add(kind) {
    if (this.cards.has(kind)) { this.cards.get(kind).el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; }
    const def = PLOTS[kind], el = document.createElement('figure');
    el.className = 'plot-card managed'; el.dataset.kind = kind;
    el.innerHTML = `<div class="card-head"><figcaption></figcaption><button class="card-btn" data-act="up" aria-label="Move plot earlier" title="Move earlier">↑</button><button class="card-btn" data-act="down" aria-label="Move plot later" title="Move later">↓</button><button class="card-btn" data-act="fold" aria-expanded="true">Fold</button><button class="card-btn" data-act="close" aria-label="Remove plot">×</button></div><canvas role="img"></canvas>`;
    el.querySelector('figcaption').textContent = def.title; el.querySelector('canvas').setAttribute('aria-label', def.title);
    el.querySelector('.card-head').addEventListener('click', ev => {
      const act = ev.target.dataset?.act; if (!act) return;
      if (act === 'close') this.remove(kind);
      if (act === 'fold') { const f = el.classList.toggle('folded'); ev.target.textContent = f ? 'Show' : 'Fold'; ev.target.setAttribute('aria-expanded', String(!f)); this.cards.get(kind).drawnKey = ''; }
      if (act === 'up' && el.previousElementSibling?.classList.contains('managed')) this.container.insertBefore(el, el.previousElementSibling);
      if (act === 'down' && el.nextElementSibling) this.container.insertBefore(el.nextElementSibling, el);
      this.onChange?.();
    });
    this.container.append(el);
    const card = { el, canvas: el.querySelector('canvas'), drawnKey: '', hover: null };
    card.canvas.addEventListener('pointermove', ev => { card.hover = { x: ev.offsetX, y: ev.offsetY }; card.drawnKey = ''; this.onHover?.(); });
    card.canvas.addEventListener('pointerleave', () => { card.hover = null; card.drawnKey = ''; this.onHover?.(); });
    this.cards.set(kind, card);
    this.onChange?.();
  }
  remove(kind) { const c = this.cards.get(kind); if (!c) return; c.el.remove(); this.cards.delete(kind); this.onChange?.(); }
  foldAll(fold = true) { for (const c of this.cards.values()) if (c.el.classList.contains('folded') !== fold) c.el.querySelector('[data-act="fold"]').click(); }
  order() { return [...this.container.querySelectorAll('.plot-card.managed')].map(el => el.dataset.kind); }

  /** Data for a kind: recomputed only when its dependency key changes (never on fold, hide or resize). */
  data(kind, S) {
    const key = PLOTS[kind].deps(S), hit = this.cache.get(kind);
    if (hit && hit.key === key) return hit;
    const entry = { key, data: PLOTS[kind].compute(S) };
    this.computeCount[kind] = (this.computeCount[kind] || 0) + 1;
    this.cache.set(kind, entry);
    return entry;
  }
  render(S, dpr) {
    for (const [kind, card] of this.cards) {
      if (card.el.classList.contains('folded') || !card.canvas.clientWidth) continue;
      const entry = this.data(kind, S), drawKey = `${THEME.version}/${entry.key}/${card.canvas.clientWidth}x${card.canvas.clientHeight}/${dpr}/${card.hover ? card.hover.x + ',' + card.hover.y : ''}`;
      if (drawKey === card.drawnKey) continue;
      drawPlot(card.canvas, dpr, PLOTS[kind], entry.data, card.hover);
      card.drawnKey = drawKey; this.drawCount[kind] = (this.drawCount[kind] || 0) + 1;
    }
  }
}
