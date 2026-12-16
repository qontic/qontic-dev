// Weak Position Measurement: the picture. Builds the drawing data from the model and the
// current run and hands it to the plane and perspective renderers. Ported from release 1.74.
import { X0, Y0, Z0, VX, channelLetter } from './engine.js?v=2.4.6';
import { ProjectionPanels } from './projection-panels.js?v=2.4.6';
import { XYZWebGL } from './xyz-webgl.js?v=2.4.6';

const COLOR_STOPS = [[255, 111, 145], [255, 209, 102], [77, 217, 192], [105, 167, 255]];
const NEUTRAL_WAVE = [77, 217, 192];
const LABEL_BOTTOM = 22, LABEL_RIGHT = 22, CAL_RANGE = 3.5, POINTER_SCALE = 1.45;
const mixColor = (t) => { const u = Math.max(0, Math.min(1, t)) * 3, i = Math.min(2, Math.floor(u)), f = u - i; return COLOR_STOPS[i].map((v, k) => Math.round(v + (COLOR_STOPS[i + 1][k] - v) * f)); };
const blendRgb = (a, b, f) => { const u = Math.max(0, Math.min(1, f)); return a.map((v, i) => Math.round(v + (b[i] - v) * u)); };
export const regionColors = (n) => Array.from({ length: n }, (_, i) => mixColor(n === 1 ? 0.5 : i / (n - 1)));
export const regionCss = (n) => regionColors(n).map((c) => `rgb(${c.join(',')})`);

/**
 * @param host   the positioned stage element (holds the views below)
 * @param model  engine model
 * @param state  { time, interp, projectionMode, waveColorMode, particleCount, viewMode, labelScale,
 *                 collapseRegion, starts: [{x,y,z}], waveSeeds: [{nx,ny,nz}] }
 */
export function createStage({ host, model, state }) {
  const $ = (sel) => host.querySelector(sel);
  const over = $('.overlay'), oc = over.getContext('2d');
  const el = { projection: $('.projection-view'), all: $('.all-view'), three: $('.three-view'), worlds: $('.many-worlds-view'), help: $('.three-help') };
  const isLight = () => document.body.classList.contains('qontic-light');
  XYZWebGL.setBrightness(state.brightness ?? 0.65);

  const narrow = () => host.clientWidth < 600;
  /** Label size actually used: smaller on a phone so the plot keeps most of the picture. */
  const labelScale = () => state.labelScale * (narrow() ? 0.62 : 1);
  const projectionWidth = (w) => (state.viewMode === 'all' ? Math.min(135, Math.max(110, w * 0.13)) : narrow() ? Math.round(w * (state.viewMode === '3d' ? 0.22 : 0.34)) : w < 900 ? 176 : Math.min(270, Math.max(220, w * 0.26)));
  const collapsed = () => state.interp === 'orthodox' && state.time >= model.readoutEnd() && state.collapseRegion !== null;

  function sceneData() {
    const p = model.params, time = state.time, aq = model.aq, n = p.regionCount, C = regionColors(n);
    const r = model.ranges(), samples = [], positions = [], colors = [], sizes = [], labels = aq.map((_, q) => channelLetter(q));
    const xMid = (r.xmin + r.xmax) / 2, xSpan = r.xmax - r.xmin, G = model.shiftScale(), Gz = model.strongReadoutScale();
    // The pointer axis has a fixed unit U, the same for every strength: a stronger interaction moves the
    // pointer positions apart on the screen. U keeps the outermost packet inside the plot at the
    // largest strength (slider maximum 3).
    const U = (1.5 * 3 * 1.15 * model.zoneCountScale() + 2.6 * p.sy) / CAL_RANGE;
    const colorProgress = state.waveColorMode === 'start' ? 1 : state.waveColorMode === 'emerge' ? model.couplingProgress(time) : 0;
    const wavePalette = C.map((c) => blendRgb(NEUTRAL_WAVE, c, colorProgress));
    const actual = model.config(time, state.starts[0]), planeBand = { x: (r.xmax - r.xmin) * 0.045, y: 0.18, z: 0.18 };
    const isCollapsed = collapsed(), readStart = model.readoutStart();
    for (const seed of state.waveSeeds) {
      const c = model.config(time, model.initial(seed)), yBranch = c.systemRegion, zBranch = time < readStart ? null : c.readoutRegion;
      if (isCollapsed && zBranch !== state.collapseRegion) continue;
      const col = wavePalette[yBranch], y = (c.y - Y0) / U, z = (c.z - Z0) / Gz;
      samples.push({ x: c.x, y, z, color: col.map((v) => v / 255), yBranch, zBranch });
      const onPlane = Math.abs(c.x - actual.x) < planeBand.x || Math.abs(y - (actual.y - Y0) / U) < planeBand.y || Math.abs(z - (actual.z - Z0) / Gz) < planeBand.z;
      if (state.projectionMode === 'marginal' || onPlane) { positions.push((c.x - xMid) / xSpan * 9.4, y * POINTER_SCALE, z * POINTER_SCALE); colors.push(col[0] / 255, col[1] / 255, col[2] / 255, 0.045); sizes.push(15); }
    }
    const axisPositions = new Float32Array([-4.7, 0, 0, 4.7, 0, 0, 0, -3.6, 0, 0, 3.6, 0, 0, 0, -3.6, 0, 0, 3.6]), axisColors = new Float32Array(Array(6).fill([0.45, 0.72, 0.82, 0.8]).flat());
    const planePositions = [], planeColors = [];
    const quad = (x, col) => { for (const v of [[x, -3.5, -3.5], [x, 3.5, -3.5], [x, 3.5, 3.5], [x, -3.5, -3.5], [x, 3.5, 3.5], [x, -3.5, 3.5]]) planePositions.push(...v); for (let i = 0; i < 6; i++) planeColors.push(...col); };
    const sceneX = (t) => (X0 + VX * t - xMid) / xSpan * 9.4;
    const weakX = sceneX(p.tm), weakEndX = sceneX(p.tm + p.dur), strongX = sceneX(readStart), strongEndX = sceneX(model.readoutEnd());
    quad(weakX, [0.25, 0.85, 0.92, 0.10]); quad(weakEndX, [0.20, 0.70, 1, 0.28]); quad(strongX, [1, 0.72, 0.28, 0.10]); quad(strongEndX, [1, 0.38, 0.12, 0.22]);
    const single = state.particleCount === 1;
    const shown = state.interp === 'pilot-wave' ? state.starts.map((start) => model.config(time, start)) : [];
    const projectedParticles = shown.map((c) => ({ x: c.x, y: (c.y - Y0) / U, z: (c.z - Z0) / Gz }));
    const particlePositions = [], particleColors = [], particleSizes = [];
    shown.forEach((c, i) => { const q = projectedParticles[i], col = single ? [255, 228, 155] : C[c.readoutRegion]; particlePositions.push((q.x - xMid) / xSpan * 9.4, q.y * POINTER_SCALE, q.z * POINTER_SCALE); particleColors.push(col[0] / 255, col[1] / 255, col[2] / 255, 0.98); particleSizes.push(single ? 22 : 13); });
    const ls = labelScale();
    return {
      mode: state.projectionMode, positions: new Float32Array(positions), colors: new Float32Array(colors), sizes: new Float32Array(sizes),
      particlePositions: new Float32Array(particlePositions), particleColors: new Float32Array(particleColors), particleSizes: new Float32Array(particleSizes),
      axisPositions, axisColors, planePositions: new Float32Array(planePositions), planeColors: new Float32Array(planeColors),
      detectorLabelPositions: new Float32Array([weakX, -3.5, 3.5, weakEndX, -3.5, 3.5, strongX, -3.5, 3.5, strongEndX, -3.5, 3.5]),
      detectorLabels: [] /* the four planes are named in the legend line above the picture, not in the scene */, detectorLabelColors: ['#65e3ec', '#35b9ff', '#ffc35d', '#ff7a35'], detectorLabelColorsLight: ['#0b7f8c', '#0a6fa8', '#9a6500', '#b8440a'], detectorLabelRows: [-3, -2, -1, 0], labelScale: ls,
      panels: {
        samples, particles: projectedParticles, mode: state.projectionMode, results: aq, resultsY: aq.map((a) => a * G / U), palette: wavePalette.map((c) => c.map((v) => v / 255)), labels, labelScale: ls,
        detectors: [{ x: X0 + VX * p.tm, label: 'shift starts', color: '#55d8e6', lightColor: '#0b7f8c', labelRow: 0 }, { x: X0 + VX * (p.tm + p.dur), label: 'shift ends', color: '#35b9ff', lightColor: '#0a6fa8', labelRow: 1 }, { x: X0 + VX * readStart, label: 'readout starts', color: '#ffba47', lightColor: '#9a6500', labelRow: 2 }, { x: X0 + VX * model.readoutEnd(), label: 'readout ends', color: '#ffba47', lightColor: '#9a6500', labelRow: 3 }],
        ranges: { x: [r.xmin, r.xmax], y: [-CAL_RANGE, CAL_RANGE], z: [-CAL_RANGE, CAL_RANGE] },
      },
    };
  }

  function drawManyWorlds(data) {
    // All 4 has no room in a branch panel: the branches are then shown in the Y–Z plane, where they are apart
    const n = model.params.regionCount, weights = model.readoutWeights(), plane = state.viewMode === 'all' ? 'yz' : state.viewMode, css = regionCss(n);
    const small = n > 4, planeName = { xy: 'X–Y', xz: 'X–Z', yz: 'Y–Z', '3d': '3D' }[plane];
    const columns = n === 2 ? 2 : Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / columns);
    el.worlds.style.setProperty('--world-cols', columns); el.worlds.style.setProperty('--world-rows', rows);
    if (el.worlds.dataset.worldCount !== String(n)) {
      el.worlds.replaceChildren(); el.worlds.dataset.worldCount = String(n);
      for (let q = 0; q < n; q++) {
        const card = document.createElement('section'), head = document.createElement('div'), body = document.createElement('div');
        card.className = 'world-card'; card.style.setProperty('--world-color', css[q]); head.className = 'world-head'; body.className = 'world-body';
        head.innerHTML = '<span class="world-name"></span><span class="world-weight"></span>'; card.append(head, body); el.worlds.append(card);
      }
    }
    [...el.worlds.children].forEach((card, q) => {
      const body = card.querySelector('.world-body');
      card.querySelector('.world-name').textContent = small ? `Branch ${channelLetter(q)} · ${planeName}` : `Branch ${channelLetter(q)} · record in channel ${channelLetter(q)} · ${planeName}`;
      body.classList.toggle('world-compact', small);
      card.querySelector('.world-weight').textContent = `weight ${(100 * weights[q]).toFixed(1)}%`;
      if (plane === '3d') {
        // each branch keeps the wave samples whose record is in its channel
        const keep = []; data.panels.samples.forEach((s, i) => { if (s.zBranch === q) keep.push(i); });
        XYZWebGL.update(body, { ...data, positions: pick(data.positions, keep, 3, data), colors: pick(data.colors, keep, 4, data), sizes: pick(data.sizes, keep, 1, data), particlePositions: new Float32Array(), particleColors: new Float32Array(), particleSizes: new Float32Array() }, { compact: true });
      } else ProjectionPanels.update(body, plane, { ...data.panels, labelScale: Math.min(data.panels.labelScale, 1.3) * (small ? 0.72 : 1), mode: 'marginal', activeResult: q, particles: [], samples: data.panels.samples.filter((s) => s.zBranch === q) });
    });
  }
  // In Many Worlds the display is marginal, so the point arrays and the samples have the same order.
  function pick(array, keep, stride, data) {
    if (array.length / stride !== data.panels.samples.length) return array;
    const out = new Float32Array(keep.length * stride);
    keep.forEach((i, k) => { for (let s = 0; s < stride; s++) out[k * stride + s] = array[i * stride + s]; });
    return out;
  }

  function drawSceneMarginals(W, H, data) {
    const ls = data.labelScale, PW = W - projectionWidth(W), PH = H - LABEL_BOTTOM, projection = projectionWidth(W), lane = (projection - LABEL_RIGHT) / 2;
    const p = data.panels.particles[0], ranges3 = data.panels.ranges, samples = data.panels.samples, conditional = data.mode === 'conditional' && p, light = isLight();
    const smooth = (input, r = 7, passes = 3) => { let src = Float64Array.from(input), dst = new Float64Array(input.length); for (let pass = 0; pass < passes; pass++) { let sum = 0; for (let i = -r; i <= r; i++) sum += src[Math.max(0, Math.min(src.length - 1, i))]; for (let i = 0; i < src.length; i++) { dst[i] = sum / (2 * r + 1); sum -= src[Math.max(0, i - r)]; sum += src[Math.min(src.length - 1, i + r + 1)]; } [src, dst] = [dst, src]; } return src; };
    const histogram = (dim, n, condition) => { const range = ranges3[dim], raw = new Float64Array(n); for (const s of samples) { if (condition && !condition(s)) continue; const u = (s[dim] - range[0]) / (range[1] - range[0]) * (n - 1), i = Math.floor(u), f = u - i; if (i >= 0 && i < n) raw[i] += 1 - f; if (i + 1 >= 0 && i + 1 < n) raw[i + 1] += f; } return dim === 'z' ? smooth(raw, 2, 1) : smooth(raw); };
    const band = { x: (ranges3.x[1] - ranges3.x[0]) * 0.055, y: 0.22, z: 0.22 }, near = (s, dim) => Math.abs(s[dim] - p[dim]) < band[dim];
    const conditionFor = (dim) => (conditional ? (s) => ['x', 'y', 'z'].filter((d) => d !== dim).every((d) => near(s, d)) : null);
    const hx = histogram('x', Math.max(2, Math.round(PW)), conditionFor('x')), hy = histogram('y', Math.max(2, Math.round(PH)), conditionFor('y')), hz = histogram('z', Math.max(2, Math.round(PH)), conditionFor('z'));
    const max = (a) => Math.max(...a, 1), xMax = max(hx), yMax = max(hy), zMax = max(hz), xBase = PH, xAmp = Math.min(92, PH * 0.18), gutter = 16 * ls;
    const yBase = PW + lane - 8 - gutter, zBase = W - LABEL_RIGHT - gutter, yAmp = Math.max(14, lane - 22 - gutter), zAmp = yAmp;
    const color = conditional ? (light ? '#8b278f' : '#f2a7ff') : (light ? '#244e66' : '#edf8ff'), text = light ? '#506f82' : '#a9c2d0';
    oc.fillStyle = conditional ? '#f2a7ff1f' : '#46d9e51f'; oc.beginPath(); oc.moveTo(0, xBase); for (let i = 0; i < hx.length; i++) oc.lineTo(i / (hx.length - 1) * PW, xBase - hx[i] / xMax * xAmp); oc.lineTo(PW, xBase); oc.closePath(); oc.fill();
    oc.strokeStyle = color; oc.lineWidth = 2.2; oc.beginPath(); for (let i = 0; i < hx.length; i++) { const x = i / (hx.length - 1) * PW, y = xBase - hx[i] / xMax * xAmp; i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke();
    const vertical = (a, base, amp, m) => { oc.beginPath(); for (let i = 0; i < a.length; i++) { const x = base - a[i] / m * amp, y = PH - i / (a.length - 1) * PH; i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke(); };
    vertical(hy, yBase, yAmp, yMax); vertical(hz, zBase, zAmp, zMax);
    // one coloured curve for each region (X and Y) or record channel (Z), scaled like the sum
    const pal = data.panels.palette.map((c) => `rgba(${c.map((u) => Math.round(u * 255)).join(',')},.9)`);
    const part = (dim, n, key, q) => { const keep = (s) => s[key] === q && (!conditionFor(dim) || conditionFor(dim)(s)); const range = ranges3[dim], raw = new Float64Array(n); for (const s of samples) { if (!keep(s)) continue; const u = (s[dim] - range[0]) / (range[1] - range[0]) * (n - 1), i = Math.floor(u), f = u - i; if (i >= 0 && i < n) raw[i] += 1 - f; if (i + 1 >= 0 && i + 1 < n) raw[i + 1] += f; } return dim === 'z' ? smooth(raw, 2, 1) : smooth(raw); };
    oc.lineWidth = 1.6;
    pal.forEach((c, q) => {
      oc.strokeStyle = c;
      const px = part('x', hx.length, 'yBranch', q); if (px.some((u) => u > 0)) { oc.beginPath(); for (let i = 0; i < px.length; i++) { const x = i / (px.length - 1) * PW, y = xBase - px[i] / xMax * xAmp; i ? oc.lineTo(x, y) : oc.moveTo(x, y); } oc.stroke(); }
      const py = part('y', hy.length, 'yBranch', q); if (py.some((u) => u > 0)) vertical(py, yBase, yAmp, yMax);
      const pz = part('z', hz.length, 'zBranch', q); if (pz.some((u) => u > 0)) vertical(pz, zBase, zAmp, zMax);
    });
    oc.lineWidth = 2.2; oc.strokeStyle = color;
    const kind = conditional ? 'conditional slice' : 'marginal';
    oc.fillStyle = text; oc.font = `${10 * ls}px Arial`; oc.textAlign = 'center';
    oc.fillText(`X (system) ${kind}`, PW * 0.5, H - 6);
    const side = (label, base) => { oc.save(); oc.translate(base + 6 + 9 * ls, PH * 0.5); oc.rotate(-Math.PI / 2); oc.fillText(label, 0, 0); oc.restore(); };
    side(narrow() ? `Y ${kind}` : `Y (pointer) ${kind}`, yBase); side(narrow() ? `Z ${kind}` : `Z (record) ${kind}`, zBase);
  }

  function sizeOverlay() { const r = over.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)); if (over.width !== w || over.height !== h) { over.width = w; over.height = h; } }

  function render() {
    const is3d = state.viewMode === '3d', isAll = state.viewMode === 'all';
    const split = state.interp === 'many-worlds' && state.time >= model.readoutEnd();
    host.style.fontSize = `${12 * labelScale()}px`;
    host.classList.toggle('many-worlds-split', split);
    el.worlds.classList.toggle('show', split);
    el.three.classList.toggle('show', is3d && !split); el.projection.classList.toggle('show', !is3d && !isAll && !split); el.all.classList.toggle('show', isAll && !split); el.help.classList.toggle('show', is3d && !split);
    over.style.display = is3d && !split ? 'block' : 'none';
    if (!split && el.worlds.childElementCount) { el.worlds.replaceChildren(); delete el.worlds.dataset.worldCount; }
    sizeOverlay(); oc.clearRect(0, 0, over.width, over.height);
    const data = sceneData();
    if (split) { drawManyWorlds(data); return; }
    if (is3d) {
      el.three.style.right = `${projectionWidth(over.width)}px`;
      drawSceneMarginals(over.width, over.height, data); XYZWebGL.update(el.three, data, { compact: narrow() });
      el.help.style.right = `${projectionWidth(over.width) + 8}px`;
      const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
      el.help.innerHTML = narrow() ? 'Drag to turn' : `${sw('#65e3ec', 'shift starts')}${sw('#35b9ff', 'shift ends')}${sw('#ffc35d', 'readout starts')}${sw('#ff7a35', 'readout ends')}<span>${state.projectionMode === 'conditional' ? 'cloud: slices of the wave through the actual configuration' : 'cloud: |Ψ(x,y,z)|²'} · drag or arrow keys to turn · scroll to zoom</span>`;
    } else if (isAll) {
      ProjectionPanels.update($('.all-xy'), 'xy', data.panels); ProjectionPanels.update($('.all-xz'), 'xz', data.panels); ProjectionPanels.update($('.all-yz'), 'yz', data.panels); XYZWebGL.update($('.all-3d'), data, { compact: true });
    } else ProjectionPanels.update(el.projection, state.viewMode, data.panels);
  }

  const visibleCanvases = () => [...host.querySelectorAll('canvas')].filter((c) => c.offsetParent !== null && c.clientWidth > 0 && getComputedStyle(c).display !== 'none');
  new ResizeObserver(() => render()).observe(host);
  return { render, visibleCanvases, setBrightness: (v) => XYZWebGL.setBrightness(v), redraw3d: () => XYZWebGL.draw() };
}
