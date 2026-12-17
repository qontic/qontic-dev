// Weak Position Measurement: the picture. Builds the drawing data from the model and the
// current run and hands it to the plane and perspective renderers.
import { X0, Y0, Z0, VX } from './engine.js?v=3.0.0';
import { ProjectionPanels } from './projection-panels.js?v=3.0.0';
import { XYZWebGL } from './xyz-webgl.js?v=3.0.0';

const WAVE = [77, 217, 192];
const LABEL_BOTTOM = 22, LABEL_RIGHT = 22;

/**
 * @param host   the positioned stage element (holds the views below)
 * @param model  engine model
 * @param state  { time, interp, projectionMode, particleCount, viewMode, labelScale,
 *                 collapseRecord, starts: [{x,y,z}], waveSeeds: [{nx,ny,nz}] }
 */
export function createStage({ host, model, state }) {
  const $ = (sel) => host.querySelector(sel);
  const over = $('.overlay'), oc = over.getContext('2d');
  const el = { projection: $('.projection-view'), all: $('.all-view'), three: $('.three-view'), help: $('.three-help') };
  const isLight = () => document.body.classList.contains('qontic-light');
  XYZWebGL.setBrightness(state.brightness ?? 0.65);

  const narrow = () => host.clientWidth < 600;
  /** Label size actually used: smaller on a phone so the plot keeps most of the picture. */
  const labelScale = () => state.labelScale * (narrow() ? 0.62 : 1);
  const projectionWidth = (w) => (state.viewMode === 'all' ? Math.min(135, Math.max(110, w * 0.13)) : narrow() ? Math.round(w * 0.34) : Math.min(270, Math.max(220, w * 0.26)));
  /** Orthodox after the readout: the wave is reduced to the records near the one drawn. */
  const collapsed = () => state.interp === 'orthodox' && state.time >= model.readoutEnd() && state.collapseRecord !== null;
  const collapseWindow = () => 0.08 * model.readingSpread() + 0.08;

  function sceneData() {
    const p = model.params, time = state.time, r = model.ranges(), cal = r.cal, G = p.coupling, Gz = p.gz;
    const samples = [], positions = [], colors = [], sizes = [];
    const xMid = (r.xmin + r.xmax) / 2, xSpan = r.xmax - r.xmin, scale3 = 5 / cal;
    const actual = model.config(time, state.starts[0]), planeBand = { x: xSpan * 0.045, y: 0.05 * cal, z: 0.05 * cal };
    const isCollapsed = collapsed(), win = collapseWindow(), col = WAVE.map((v) => v / 255);
    for (const seed of state.waveSeeds) {
      const c = model.config(time, model.initial(seed)), y = (c.y - Y0) / G, z = (c.z - Z0) / Gz;
      if (isCollapsed && Math.abs(z - state.collapseRecord) > win) continue;
      samples.push({ x: c.x, y, z, color: col, yBranch: 0, zBranch: 0 });
      const onPlane = Math.abs(c.x - actual.x) < planeBand.x || Math.abs(y - (actual.y - Y0) / G) < planeBand.y || Math.abs(z - (actual.z - Z0) / Gz) < planeBand.z;
      if (state.projectionMode === 'marginal' || onPlane) { positions.push((c.x - xMid) / xSpan * 9.4, y * scale3, z * scale3); colors.push(col[0], col[1], col[2], isCollapsed ? 0.09 : 0.045); sizes.push(15); }
    }
    const axisPositions = new Float32Array([-4.7, 0, 0, 4.7, 0, 0, 0, -3.6, 0, 0, 3.6, 0, 0, 0, -3.6, 0, 0, 3.6]), axisColors = new Float32Array(Array(6).fill([0.45, 0.72, 0.82, 0.8]).flat());
    const planePositions = [], planeColors = [];
    const quad = (x, c4) => { for (const v of [[x, -3.5, -3.5], [x, 3.5, -3.5], [x, 3.5, 3.5], [x, -3.5, -3.5], [x, 3.5, 3.5], [x, -3.5, 3.5]]) planePositions.push(...v); for (let i = 0; i < 6; i++) planeColors.push(...c4); };
    const sceneX = (t) => (X0 + VX * t - xMid) / xSpan * 9.4, readStart = model.readoutStart();
    const weakX = sceneX(p.tm), weakEndX = sceneX(p.tm + p.dur), strongX = sceneX(readStart), strongEndX = sceneX(model.readoutEnd());
    quad(weakX, [0.25, 0.85, 0.92, 0.10]); quad(weakEndX, [0.20, 0.70, 1, 0.28]); quad(strongX, [1, 0.72, 0.28, 0.10]); quad(strongEndX, [1, 0.38, 0.12, 0.22]);
    const single = state.particleCount === 1;
    const shown = state.interp === 'pilot-wave' ? state.starts.map((start) => model.config(time, start)) : [];
    const projectedParticles = shown.map((c) => ({ x: c.x, y: (c.y - Y0) / G, z: (c.z - Z0) / Gz }));
    const particlePositions = [], particleColors = [], particleSizes = [];
    projectedParticles.forEach((q) => { particlePositions.push((q.x - xMid) / xSpan * 9.4, q.y * scale3, q.z * scale3); particleColors.push(1, 228 / 255, 155 / 255, 0.98); particleSizes.push(single ? 22 : 13); });
    const ls = labelScale();
    return {
      mode: state.projectionMode, positions: new Float32Array(positions), colors: new Float32Array(colors), sizes: new Float32Array(sizes),
      particlePositions: new Float32Array(particlePositions), particleColors: new Float32Array(particleColors), particleSizes: new Float32Array(particleSizes),
      axisPositions, axisColors, planePositions: new Float32Array(planePositions), planeColors: new Float32Array(planeColors),
      detectorLabelPositions: new Float32Array([weakX, -3.5, 3.5, weakEndX, -3.5, 3.5, strongX, -3.5, 3.5, strongEndX, -3.5, 3.5]),
      detectorLabels: ['X–Y start', 'X–Y end', 'Y–Z start', 'Y–Z end'], detectorLabelColors: ['#65e3ec', '#35b9ff', '#ffc35d', '#ff7a35'], detectorLabelColorsLight: ['#0b7f8c', '#0a6fa8', '#9a6500', '#b8440a'], detectorLabelRows: [-3, -2, -1, 0], labelScale: ls,
      panels: {
        // the dashed line on the pointer and record axes marks <A>, the mean position of the system
        samples, particles: projectedParticles, mode: state.projectionMode, results: [p.offset], palette: [[1, 0.79, 0.38]], labels: ['⟨A⟩'], labelScale: ls,
        detectors: [{ x: X0 + VX * p.tm, label: 'X–Y start', color: '#55d8e6', lightColor: '#0b7f8c', labelRow: 0 }, { x: X0 + VX * (p.tm + p.dur), label: 'X–Y end', color: '#35b9ff', lightColor: '#0a6fa8', labelRow: 1 }, { x: X0 + VX * readStart, label: 'Y–Z start', color: '#ffba47', lightColor: '#9a6500', labelRow: 2 }, { x: X0 + VX * model.readoutEnd(), label: 'Y–Z end', color: '#ffba47', lightColor: '#9a6500', labelRow: 3 }],
        ranges: { x: [r.xmin, r.xmax], y: [-cal, cal], z: [-cal, cal] },
      },
    };
  }

  function drawSceneMarginals(W, H, data) {
    const ls = data.labelScale, PW = W - projectionWidth(W), PH = H - LABEL_BOTTOM, projection = projectionWidth(W), lane = (projection - LABEL_RIGHT) / 2;
    const p = data.panels.particles[0], ranges3 = data.panels.ranges, samples = data.panels.samples, conditional = data.mode === 'conditional' && p, light = isLight();
    const smooth = (input, r = 7, passes = 3) => { let src = Float64Array.from(input), dst = new Float64Array(input.length); for (let pass = 0; pass < passes; pass++) { let sum = 0; for (let i = -r; i <= r; i++) sum += src[Math.max(0, Math.min(src.length - 1, i))]; for (let i = 0; i < src.length; i++) { dst[i] = sum / (2 * r + 1); sum -= src[Math.max(0, i - r)]; sum += src[Math.min(src.length - 1, i + r + 1)]; } [src, dst] = [dst, src]; } return src; };
    const histogram = (dim, n, condition) => { const range = ranges3[dim], raw = new Float64Array(n); for (const s of samples) { if (condition && !condition(s)) continue; const u = (s[dim] - range[0]) / (range[1] - range[0]) * (n - 1), i = Math.floor(u), f = u - i; if (i >= 0 && i < n) raw[i] += 1 - f; if (i + 1 >= 0 && i + 1 < n) raw[i + 1] += f; } return dim === 'x' ? smooth(raw) : smooth(raw, 12); };
    const cal = ranges3.y[1], band = { x: (ranges3.x[1] - ranges3.x[0]) * 0.055, y: 0.06 * cal, z: 0.06 * cal }, near = (s, dim) => Math.abs(s[dim] - p[dim]) < band[dim];
    const conditionFor = (dim) => (conditional ? (s) => ['x', 'y', 'z'].filter((d) => d !== dim).every((d) => near(s, d)) : null);
    const hx = histogram('x', Math.max(2, Math.round(PW)), conditionFor('x')), hy = histogram('y', Math.max(2, Math.round(PH)), conditionFor('y')), hz = histogram('z', Math.max(2, Math.round(PH)), conditionFor('z'));
    const max = (a) => Math.max(...a, 1), xMax = max(hx), yMax = max(hy), zMax = max(hz), xBase = PH, xAmp = Math.min(92, PH * 0.18), gutter = 16 * ls;
    const yBase = PW + lane - 8 - gutter, zBase = W - LABEL_RIGHT - gutter, yAmp = Math.max(14, lane - 22 - gutter), zAmp = yAmp;
    const color = conditional ? (light ? '#8b278f' : '#f2a7ff') : (light ? '#244e66' : '#edf8ff'), text = light ? '#506f82' : '#a9c2d0';
    oc.fillStyle = conditional ? '#f2a7ff1f' : '#46d9e51f'; oc.beginPath(); oc.moveTo(0, xBase); for (let i = 0; i < hx.length; i++) oc.lineTo(i / (hx.length - 1) * PW, xBase - hx[i] / xMax * xAmp); oc.lineTo(PW, xBase); oc.closePath(); oc.fill();
    oc.strokeStyle = color; oc.lineWidth = 2.2; oc.beginPath(); for (let i = 0; i < hx.length; i++) { const x = i / (hx.length - 1) * PW, y = xBase - hx[i] / xMax * xAmp; i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke();
    const vertical = (a, base, amp, m) => { oc.beginPath(); for (let i = 0; i < a.length; i++) { const x = base - a[i] / m * amp, y = PH - i / (a.length - 1) * PH; i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke(); };
    vertical(hy, yBase, yAmp, yMax); vertical(hz, zBase, zAmp, zMax);
    const kind = conditional ? 'conditional slice' : 'marginal';
    oc.fillStyle = text; oc.font = `${10 * ls}px Arial`; oc.textAlign = 'center';
    oc.fillText(`X (system) ${kind}`, PW * 0.5, H - 6);
    const side = (label, base) => { oc.save(); oc.translate(base + 6 + 9 * ls, PH * 0.5); oc.rotate(-Math.PI / 2); oc.fillText(label, 0, 0); oc.restore(); };
    side(narrow() ? `Y ${kind}` : `Y (pointer) ${kind}`, yBase); side(narrow() ? `Z ${kind}` : `Z (record) ${kind}`, zBase);
  }

  function sizeOverlay() { const r = over.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)); if (over.width !== w || over.height !== h) { over.width = w; over.height = h; } }

  function render() {
    const is3d = state.viewMode === '3d', isAll = state.viewMode === 'all';
    host.style.fontSize = `${12 * labelScale()}px`;
    el.three.classList.toggle('show', is3d); el.projection.classList.toggle('show', !is3d && !isAll); el.all.classList.toggle('show', isAll); el.help.classList.toggle('show', is3d);
    over.style.display = is3d ? 'block' : 'none';
    sizeOverlay(); oc.clearRect(0, 0, over.width, over.height);
    const data = sceneData();
    if (is3d) {
      el.three.style.right = `${projectionWidth(over.width)}px`;
      drawSceneMarginals(over.width, over.height, data); XYZWebGL.update(el.three, data, { compact: narrow() });
      el.help.textContent = narrow() ? 'Drag to turn' : `${state.projectionMode === 'conditional' ? 'Planes through the actual configuration' : 'Joint density |Ψ(x,y,z)|²'} · drag to turn · scroll to zoom`;
    } else if (isAll) {
      ProjectionPanels.update($('.all-xy'), 'xy', data.panels); ProjectionPanels.update($('.all-xz'), 'xz', data.panels); ProjectionPanels.update($('.all-yz'), 'yz', data.panels); XYZWebGL.update($('.all-3d'), data, { compact: true });
    } else ProjectionPanels.update(el.projection, state.viewMode, data.panels);
  }

  const visibleCanvases = () => [...host.querySelectorAll('canvas')].filter((c) => c.offsetParent !== null && c.clientWidth > 0 && getComputedStyle(c).display !== 'none');
  new ResizeObserver(() => render()).observe(host);
  return { render, visibleCanvases, setBrightness: (v) => XYZWebGL.setBrightness(v), redraw3d: () => XYZWebGL.draw() };
}
