// Weak Position Measurement: adapter between the shared Q-Ontic template, the model and the picture.
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.0';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { mountQonticCanvasResize } from '../../../../shared/qontic-canvas-resize.js?v=1';
import { APP_RELEASE } from './release.js?v=3.0.0';
import { createModel, DEFAULTS, LIMITS, X0, VX, HOLD_AFTER_RUN_MS, clamp, sampleBornSeed, waveSeeds, regimeLabel } from './engine.js?v=3.0.0';
import { createStage } from './view.js?v=3.0.0';

mountQonticShell({
  title: 'Weak Position Measurement',
  eyebrow: 'Q-Ontic · Measurement',
  navigation: 'breadcrumbs',
  purpose: 'A position measurement in two steps, solved exactly: the system shifts a pointer by an amount proportional to its position, and the pointer is then read sharply. With a weak coupling one reading says little, but the mean of many readings is the mean position of the system.',
  badge: 'Measurement',
  version: `Weak Position Measurement · Version ${APP_RELEASE.version} · ${APP_RELEASE.date}`,
  homeHref: '../../../index.html',
});

const $ = (sel) => document.querySelector(sel);
const controlsEl = $('qontic-controls');
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot-wave', mw: 'many-worlds' };
const ID_OF = { orthodox: 'cpn', 'pilot-wave': 'pw', 'many-worlds': 'mw' };
const PLANES = ['xy', 'xz', 'yz', '3d', 'all'];

const model = createModel();
const state = {
  time: 0, interp: 'orthodox', projectionMode: 'marginal', particleCount: 1, viewMode: 'xy',
  labelScale: 1.3, brightness: 0.65, showNumbers: false, collapseRecord: null,
  speed: 1, running: true, autoRun: true, finished: false, runNumber: 1,
  seed: sampleBornSeed(), starts: [], waveSeeds: waveSeeds(),
  counted: false,                          // this run's record is already counted
  records: [],                             // the record readings of the runs so far, at the current settings
};
readUrl();
state.starts = model.ensemble(state.seed, state.particleCount, state.runNumber);

const stage = createStage({ host: $('#stageHost'), model, state });

// ---------------------------------------------------------------- run
// ---------------------------------------------------------------- records of the runs
function emptyRecord() { state.records = []; renderResults(); }
/** Count the records of the given starting configurations (each is one run of the experiment). */
function tally(starts) { const t = model.readoutEnd(); for (const s of starts) state.records.push(model.config(t, s).record); }
const result = (name) => document.querySelector(`[data-result="${name}"]`);
/** Mean and standard error of the records so far. */
function recordStats() {
  const r = state.records, n = r.length; if (!n) return { n, mean: NaN, se: NaN };
  const mean = r.reduce((a, v) => a + v, 0) / n, sd = n > 1 ? Math.sqrt(r.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : NaN;
  return { n, mean, se: sd / Math.sqrt(n) };
}
const fmt = (v) => (Number.isFinite(v) ? (v < 0 ? '−' : '') + Math.abs(v).toFixed(2) : '–');
/** Histogram of the readings, drawn vertically so that its axis runs like the record axis Z̃ of the picture. */
function renderResults() {
  const st = recordStats(), p = model.params, light = document.body.classList.contains('qontic-light');
  result('n').textContent = String(st.n);
  result('mean').textContent = st.n > 1 ? `${fmt(st.mean)} ± ${st.se.toFixed(2)}` : st.n ? fmt(st.mean) : '–';
  result('a').textContent = fmt(p.offset);
  const cv = document.querySelector('#histogram'), box = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  const W = Math.max(2, Math.round(box.width * dpr)), H = Math.max(2, Math.round(box.height * dpr));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'); c.clearRect(0, 0, W, H);
  if (box.height < 20) return;
  const s = model.readingSpread(), lo = p.offset - 3.4 * s, hi = p.offset + 3.4 * s, bins = 17, w = (hi - lo) / bins;
  const counts = new Array(bins).fill(0); let outside = 0;
  for (const v of state.records) { const i = Math.floor((v - lo) / w); if (i >= 0 && i < bins) counts[i]++; else outside++; }
  const padT = 14 * dpr, padB = 14 * dpr, left = 34 * dpr, plotW = W - left - 6 * dpr, plotH = H - padT - padB;
  const yOf = (v) => padT + (hi - v) / (hi - lo) * plotH;
  const peak = 1 / (Math.sqrt(2 * Math.PI) * s), scale = (plotW * 0.92) / Math.max(peak, ...counts.map((k) => (st.n ? k / (st.n * w) : 0)));
  // bars: counted share per unit of reading
  c.fillStyle = light ? 'rgba(10,111,168,.55)' : 'rgba(77,217,192,.55)';
  counts.forEach((k, i) => { if (!k) return; const y0 = yOf(lo + (i + 1) * w), y1 = yOf(lo + i * w); c.fillRect(left, y0 + 0.5 * dpr, k / (st.n * w) * scale, y1 - y0 - dpr); });
  // predicted distribution of one record
  c.strokeStyle = light ? '#183747' : '#e8f2ff'; c.lineWidth = 1.4 * dpr; c.beginPath();
  for (let j = 0; j <= 80; j++) { const v = lo + (hi - lo) * j / 80, x = left + model.recordDensity(v) * scale, y = yOf(v); j ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  // <A> (dashed) and the running mean with its standard error
  const line = (v, color, dash) => { c.strokeStyle = color; c.setLineDash(dash); c.lineWidth = 1.6 * dpr; c.beginPath(); c.moveTo(left - 4 * dpr, yOf(v)); c.lineTo(W - 4 * dpr, yOf(v)); c.stroke(); c.setLineDash([]); };
  line(p.offset, light ? '#9a6500' : '#ffc95f', [5 * dpr, 4 * dpr]);
  if (st.n > 1) { c.fillStyle = light ? 'rgba(139,39,143,.18)' : 'rgba(242,167,255,.22)'; c.fillRect(left - 4 * dpr, yOf(st.mean + st.se), W - left, Math.max(dpr, yOf(st.mean - st.se) - yOf(st.mean + st.se))); }
  if (st.n) line(st.mean, light ? '#8b278f' : '#f2a7ff', []);
  // reading axis
  c.fillStyle = light ? '#55707f' : '#8fa9b9'; c.font = `${10 * dpr}px Arial`; c.textAlign = 'right';
  const step = s > 4 ? 5 : s > 1.6 ? 2 : s > 0.7 ? 1 : 0.5;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) c.fillText(fmt(v).replace('.00', ''), left - 6 * dpr, yOf(v) + 3.5 * dpr);
  if (outside) { c.textAlign = 'left'; c.fillText(`${outside} off the scale`, left, H - 2 * dpr); }
}
document.querySelector('#addRuns').addEventListener('click', () => { tally(Array.from({ length: 100 }, () => model.initial(sampleBornSeed()))); renderResults(); });
document.querySelector('[data-results-collapse]').addEventListener('click', (e) => {
  const min = document.querySelector('.visualization').classList.toggle('results-min');
  e.currentTarget.textContent = min ? '+' : '−';
  e.currentTarget.setAttribute('aria-label', min ? 'Show the records' : 'Minimise the records'); e.currentTarget.title = min ? 'Show the records' : 'Minimise';
});

function rebuildRun() { state.starts = model.ensemble(state.seed, state.particleCount, state.runNumber); }
/** Back to the start of the same run, stopped. */
function rewind() {
  state.time = 0; state.collapseRecord = null; state.finished = false; state.counted = false; holdUntil = 0;
  rebuildRun(); setRunning(false); draw();
}
function newRun() {
  state.runNumber += 1; state.seed = sampleBornSeed();
  state.time = 0; state.collapseRecord = null; state.finished = false; state.counted = false; holdUntil = 0;
  rebuildRun();
}
function setRunning(on) { state.running = on; controlsEl.setAttribute('running', String(on)); }
function start() { if (state.finished) newRun(); setRunning(true); draw(); }
function stop() { setRunning(false); }

let last = performance.now(), holdUntil = 0;
/** Advance the clock by dt seconds of real time (the animation loop and the tests both use it). */
function advance(dt, now = performance.now()) {
  if (!state.running) return;
  if (holdUntil) {
    // the final state is held, then a new run starts (rerun on)
    if (now >= holdUntil) { newRun(); draw(); }
    return;
  }
  state.time += dt * state.speed;
  // a run's record is counted when its readout ends (every drawn run, when several are drawn)
  if (!state.counted && state.time >= model.readoutEnd()) { state.counted = true; tally(state.starts); renderResults(); }
  if (state.time >= model.tmax()) {
    state.time = model.tmax(); state.finished = true;
    if (state.autoRun) holdUntil = now + HOLD_AFTER_RUN_MS; else setRunning(false);
  }
  draw();
}
function loop(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (simVisible) advance(dt, now); requestAnimationFrame(loop); }

// ---------------------------------------------------------------- picture and caption
const CAPTIONS = {
  orthodox: '<b>Orthodox.</b> The shading is the probability density of system, pointer and record together. It gives the probabilities of the readings. When the Y–Z interaction ends, one reading is drawn with those probabilities and the wave function is reduced to the part that goes with it. The formalism gives no picture of what happens before.',
  'pilot-wave': '<b>Pilot Wave.</b> The dot is the actual configuration of system, pointer and record, guided by the wave (the shading). The whole wave remains after the readout; the reading is where the configuration ends on the record axis.',
  'many-worlds': '<b>Many Worlds.</b> Only the wave exists (the shading) and it is never reduced. After the readout every reading occurs, each in its own branch, with the weight given by |Ψ|² (the curve in the Records column).',
};
const PHASES = [
  'Before the interactions: system, pointer and record are uncorrelated',
  'X–Y interaction: the pointer is shifted in proportion to the position of the system',
  'Between the interactions: the pointer is correlated with the system',
  'Y–Z interaction: the pointer reading is copied into the record',
];
function afterText() {
  if (state.interp === 'orthodox') return 'Readout finished: one reading is drawn and the wave function is reduced to it';
  if (state.interp === 'many-worlds') return 'Readout finished: every reading occurs, each in its own branch';
  return 'Readout finished: the whole wave remains';
}
function draw() {
  if (state.time >= model.readoutEnd() && state.interp === 'orthodox' && state.collapseRecord === null) {
    // the reading drawn in the Orthodox view is the record of this run's Born-sampled configuration
    state.collapseRecord = model.config(model.readoutEnd(), state.starts[0]).record;
  }
  stage.render();
  renderStory();
}
function renderStory() {
  const p = model.params, phase = model.phase(state.time);
  $('#viewCaption').innerHTML = CAPTIONS[state.interp];
  $('#liveLine').textContent = `${phase < 4 ? PHASES[phase] : afterText()} · t = ${state.time.toFixed(2)}`;
  let outcome = '';
  if (phase === 4) {
    const c = model.config(state.time, state.starts[0]);
    if (state.interp === 'many-worlds') {
      outcome = `The readings spread around ⟨A⟩ = ${fmt(p.offset)} with a standard deviation of ${model.readingSpread().toFixed(2)}. Their mean, weighted by |Ψ|², is ⟨A⟩.`;
    } else if (state.interp === 'orthodox') {
      outcome = `Reading: ${fmt(c.record)}. One reading of this measurement is uncertain by about ${model.readingSpread().toFixed(2)}; the mean of many readings is ⟨A⟩ = ${fmt(p.offset)}.`;
    } else if (state.particleCount === 1) {
      outcome = `Reading ${fmt(c.record)} = the system's value A = ${fmt(c.a)} at the middle of the X–Y interaction, plus ${fmt(c.reading - c.a)} from where the pointer started in its packet, plus ${fmt(c.record - c.reading)} from where the record started in its packet.`;
    } else {
      const cs = state.starts.map((s) => model.config(state.time, s)), mr = cs.reduce((a, q) => a + q.record, 0) / cs.length, ma = cs.reduce((a, q) => a + q.a, 0) / cs.length;
      outcome = `${state.particleCount} runs: mean reading ${fmt(mr)}; mean of the systems' values A ${fmt(ma)}; ⟨A⟩ = ${fmt(p.offset)}.`;
    }
  }
  $('#outcomeLine').textContent = outcome;
  const numbers = $('#numbersLine');
  numbers.classList.toggle('hidden', !state.showNumbers);
  if (state.showNumbers) {
    numbers.textContent = `Pointer width in units of A: σy/G = ${model.pointerSpread().toFixed(2)} · spread of one reading √(σx² + (σy/G)² + (σz/Gz)²) = ${model.readingSpread().toFixed(2)} · ⟨A⟩ = ${fmt(p.offset)} · detector reference x_d = ${model.xRef().toFixed(2)}`;
  }
}

// ---------------------------------------------------------------- controls
const sliders = [
  // id, read, write, format
  ['coupling', () => model.params.coupling, (v) => model.set('coupling', v), (v) => v.toFixed(2)],
  ['dur', () => model.params.dur, (v) => model.set('dur', v), (v) => (v === 0 ? 'Instant' : v.toFixed(2))],
  ['sx', () => model.params.sx, (v) => model.set('sx', v), (v) => v.toFixed(2)],
  ['sy', () => model.params.sy, (v) => model.set('sy', v), (v) => v.toFixed(2)],
  ['sz', () => model.params.sz, (v) => model.set('sz', v), (v) => v.toFixed(2)],
  ['weakX', () => X0 + VX * model.params.tm, (v) => model.set('tm', (v - X0) / VX), (v) => v.toFixed(2)],
  ['strongX', () => model.params.strongDetectorX, (v) => model.set('strongDetectorX', v), (v) => v.toFixed(2)],
  ['post', () => model.params.postMeasurementTime, (v) => model.set('postMeasurementTime', v), (v) => v.toFixed(1)],
];
sliders.forEach(([id, , write]) => $(`#${id}`).addEventListener('input', (e) => { write(Number(e.target.value)); syncControls(); rewind(); emptyRecord(); }));
$('#particleCount').addEventListener('input', (e) => {
  state.particleCount = Math.round(Number(e.target.value));
  state.projectionMode = state.particleCount === 1 && state.interp === 'pilot-wave' ? 'conditional' : 'marginal';
  syncControls(); rewind(); emptyRecord();   // otherwise the rewound run would be counted twice
});
$('#labelScale').addEventListener('input', (e) => { state.labelScale = Number(e.target.value); syncControls(); draw(); });
$('#brightness').addEventListener('input', (e) => { state.brightness = Number(e.target.value); stage.setBrightness(state.brightness); syncControls(); });
document.querySelectorAll('[data-axis]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; state.projectionMode = b.dataset.axis; syncControls(); draw(); }));
document.querySelectorAll('[data-plane]').forEach((b) => b.addEventListener('click', () => { state.viewMode = b.dataset.plane; syncControls(); draw(); }));
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => { state[b.dataset.toggle] = !state[b.dataset.toggle]; syncControls(); renderStory(); }));

function pressed(selector, attr, value) { document.querySelectorAll(selector).forEach((b) => { const on = b.dataset[attr] === value; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); }
function syncControls() {
  sliders.forEach(([id, read, , format]) => { const v = read(); $(`#${id}`).value = v; $(`#${id}Out`).textContent = format(v); });
  $('#particleCount').value = state.particleCount; $('#particleCountOut').textContent = String(state.particleCount);
  $('#labelScale').value = state.labelScale; $('#labelScaleOut').textContent = `${Math.round(state.labelScale * 100)}%`;
  $('#brightness').value = state.brightness; $('#brightnessOut').textContent = `${Math.round(state.brightness * 100)}%`;
  const ps = model.pointerSpread();
  $('#regime').textContent = `Pointer width σy/G = ${ps.toFixed(2)} against system width σx = ${model.params.sx.toFixed(2)}: ${regimeLabel(ps, model.params.sx)}`;
  pressed('[data-axis]', 'axis', state.projectionMode);
  const conditional = $('[data-axis="conditional"]');
  conditional.disabled = state.particleCount > 1;
  conditional.title = state.particleCount > 1 ? 'Available with one run.' : 'The density on the slice through the actual configuration.';
  pressed('[data-plane]', 'plane', state.viewMode);
  document.querySelectorAll('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(!!state[b.dataset.toggle])));
  document.querySelectorAll('[data-only]').forEach((el) => el.classList.toggle('hidden', el.dataset.only !== state.interp));
  controlsEl.setAttribute('interpretation', ID_OF[state.interp]);
}

controlsEl.addEventListener('qontic:start', start);
controlsEl.addEventListener('qontic:stop', stop);
controlsEl.addEventListener('qontic:reset', () => { rewind(); emptyRecord(); });
controlsEl.addEventListener('qontic:autorun', (e) => {
  state.autoRun = e.detail.autoRun; controlsEl.setAttribute('auto-run', String(state.autoRun));
  if (!state.autoRun && holdUntil) { holdUntil = 0; setRunning(false); }
});
controlsEl.addEventListener('qontic:speed', (e) => { state.speed = e.detail.speed; });
controlsEl.addEventListener('qontic:interpretation', (e) => {
  // a view changes the picture and the wording, never the run or its clock
  state.interp = VIEW_OF[e.detail.interpretation] || 'orthodox';
  state.collapseRecord = null;
  state.projectionMode = state.interp === 'pilot-wave' && state.particleCount === 1 ? 'conditional' : 'marginal';
  syncControls(); draw();
});
controlsEl.addEventListener('qontic:tab', (e) => {
  controlsEl.setAttribute('active-tab', e.detail.tab);
  document.querySelectorAll('[data-control-pane]').forEach((pane) => pane.classList.toggle('hidden', pane.dataset.controlPane !== e.detail.tab));
});
controlsEl.addEventListener('qontic:theme', () => { draw(); stage.redraw3d(); renderResults(); });
new MutationObserver(() => { draw(); stage.redraw3d(); renderResults(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

let simVisible = true;
document.querySelector('.tabs').addEventListener('click', (event) => {
  const button = event.target.closest('[data-view]');
  if (!button) return;
  document.querySelectorAll('.tabs [data-view]').forEach((b) => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); });
  document.querySelectorAll('[data-panel]').forEach((panel) => panel.classList.toggle('hidden', panel.dataset.panel !== button.dataset.view));
  simVisible = button.dataset.view === 'sim';   // the clock waits while a reading tab is open
  if (simVisible) draw();
});

// ---------------------------------------------------------------- URL state
function readUrl() {
  const q = new URLSearchParams(location.search);
  const num = (name, lo, hi, step) => { if (!q.has(name)) return null; const v = parseFloat(q.get(name)); return Number.isFinite(v) ? clamp(Math.round(v / step) * step, lo, hi) : null; };
  const put = (name, key, lim, step) => { const v = num(name, lim[0], lim[1], step); if (v !== null) model.set(key, v); };
  put('g', 'coupling', LIMITS.coupling, 0.05); put('tau', 'dur', LIMITS.dur, 0.05);
  put('sx', 'sx', LIMITS.sx, 0.02); put('sy', 'sy', LIMITS.sy, 0.02); put('sz', 'sz', LIMITS.sz, 0.01); put('post', 'postMeasurementTime', LIMITS.postMeasurementTime, 0.5);
  put('x2', 'strongDetectorX', LIMITS.strongDetectorX, 0.1);
  const x1 = num('x1', LIMITS.weakDetectorX[0], LIMITS.weakDetectorX[1], 0.1); if (x1 !== null) model.set('tm', (x1 - X0) / VX);
  const runs = num('runs', 1, 500, 1); if (runs !== null) state.particleCount = runs;
  const v = q.get('view'); if (ID_OF[v]) state.interp = v;
  if (PLANES.includes(q.get('plane'))) state.viewMode = q.get('plane');
  state.projectionMode = state.interp === 'pilot-wave' && state.particleCount === 1 && q.get('density') !== 'marginal' ? 'conditional' : 'marginal';
}
function shareUrl() {
  const p = model.params, u = new URL(location.href);
  u.search = new URLSearchParams({
    view: state.interp, plane: state.viewMode, density: state.projectionMode, g: p.coupling.toFixed(2), runs: String(state.particleCount),
    tau: p.dur.toFixed(2), sx: p.sx.toFixed(2), sy: p.sy.toFixed(2), sz: p.sz.toFixed(2), x1: (X0 + VX * p.tm).toFixed(1), x2: p.strongDetectorX.toFixed(1), post: p.postMeasurementTime.toFixed(1),
  }).toString();
  return u.href;
}

mountQonticMedia({
  stage: $('.visualization'),
  controls: controlsEl,
  getCanvases: () => stage.visibleCanvases(),
  dynamicCanvases: true,
  filename: 'weak-position-measurement',
  getShareUrl: shareUrl,
  beginRecording: () => { const was = state.running; if (!was) start(); return was; },
  endRecording: (was) => { if (!was) stop(); },
});
mountQonticShortcuts({
  togglePlayback: () => (state.running ? stop() : start()),
  reset: () => { rewind(); emptyRecord(); },
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});
// The picture can be resized with the grip at its lower right corner; the size is remembered.
const resize = mountQonticCanvasResize({ stage: $('.visualization'), canvas: $('#stageHost'), storageKey: 'qontic-weak-position-measurement-picture-size' });
// Restore default settings: the plain address is the first-visit state (Orthodox, X–Y,
// strength 0.4, running); the remembered picture size is dropped too.
mountQonticDefaults({ host: document.querySelector('.controls'), clear: () => resize?.forget() });

syncControls();
emptyRecord();
new ResizeObserver(() => renderResults()).observe(document.querySelector('#histogram'));
draw();
requestAnimationFrame((now) => { last = now; requestAnimationFrame(loop); });

// For automated checks only (tests drive the page with ?debug=1).
if (new URLSearchParams(location.search).has('debug')) window.qonticMeasurement = { tally, emptyRecord, resize, state, model, stage, draw, advance, rewind, newRun, shareUrl, DEFAULTS };
