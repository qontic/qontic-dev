// Weak Position Measurement: adapter between the shared Q-Ontic template, the model and the picture.
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.0';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { mountQonticQuiz } from '../../../../shared/qontic-quiz.js?v=14';
import { measurementQuestions, QUIZ_INTRO } from './quiz.js?v=2.5.0';
import { mountQonticCanvasResize } from '../../../../shared/qontic-canvas-resize.js?v=1';
import { APP_RELEASE } from './release.js?v=2.5.0';
import { createModel, DEFAULTS, LIMITS, X0, VX, HOLD_AFTER_RUN_MS, clamp, sampleBornSeed, waveSeeds, regimeLabel, channelLetter } from './engine.js?v=2.5.0';
import { createStage } from './view.js?v=2.5.0';

mountQonticShell({
  title: 'Weak Position Measurement',
  eyebrow: 'Q-Ontic · Measurement',
  navigation: 'breadcrumbs',
  purpose: 'A position measurement in two steps, solved exactly: the system shifts a pointer, and the pointer is then recorded. Vary the coupling from weak to sharp and compare the Orthodox, Pilot Wave and Many Worlds views.',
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
  time: 0, interp: 'orthodox', projectionMode: 'marginal', waveColorMode: 'start', particleCount: 1, viewMode: 'xy',
  labelScale: 1.3, brightness: 0.65, showNumbers: false, collapseRegion: null,
  speed: 1, running: true, autoRun: true, finished: false, runNumber: 1,
  seed: sampleBornSeed(), starts: [], waveSeeds: waveSeeds(),
};
readUrl();
state.starts = model.ensemble(state.seed, state.particleCount, state.runNumber);

const stage = createStage({ host: $('#stageHost'), model, state });

// ---------------------------------------------------------------- run
function rebuildRun() { state.starts = model.ensemble(state.seed, state.particleCount, state.runNumber); }
/** Back to the start of the same run, stopped. */
function rewind() {
  state.time = 0; state.collapseRegion = null; state.finished = false; holdUntil = 0;
  rebuildRun(); setRunning(false); draw();
}
function newRun() {
  state.runNumber += 1; state.seed = sampleBornSeed();
  state.time = 0; state.collapseRegion = null; state.finished = false; holdUntil = 0;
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
  if (state.time >= model.tmax()) {
    state.time = model.tmax(); state.finished = true;
    if (state.autoRun) holdUntil = now + HOLD_AFTER_RUN_MS; else setRunning(false);
  }
  draw();
}
function loop(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; if (simVisible) advance(dt, now); requestAnimationFrame(loop); }

// ---------------------------------------------------------------- picture and caption
const CAPTIONS = {
  orthodox: '<b>Orthodox.</b> The shading is the probability density of system, pointer and record together. It gives the probabilities of the records. When the Y–Z interaction ends, one record is drawn with those probabilities and the wave function is reduced to it. The formalism gives no picture of what happens before.',
  'pilot-wave': '<b>Pilot Wave.</b> The dot is the actual configuration of system, pointer and record, guided by the wave (the shading). The whole wave remains after the readout; the record is the channel the configuration ends in.',
  'many-worlds': '<b>Many Worlds.</b> Only the wave exists (the shading) and it is never reduced. When the Y–Z interaction ends, each record channel is a branch, shown in its own panel with its weight.',
};
const PHASES = [
  'Before the interactions: system, pointer and record are uncorrelated',
  'X–Y interaction: the pointer packets move apart',
  'Between the interactions: the pointer is correlated with the system',
  'Y–Z interaction: the record channels move apart',
];
// why this run's record differs from the region (engine.mismatchCause)
const MISMATCH = {
  tail: 'the pointer packets overlap and the pointer was in the part of its packet that reaches the next interval',
  crossing: 'the system crossed a region boundary while the interaction was on',
  both: 'the system crossed a region boundary while the interaction was on, which left the pointer between two packets',
};
function afterText() {
  const n = model.params.regionCount;
  if (state.interp === 'orthodox') return 'Readout finished: the wave function is reduced to one record channel';
  if (state.interp === 'many-worlds') return `Readout finished: ${n} branches, one for each record channel`;
  return 'Readout finished: the whole wave remains';
}
function draw() {
  if (state.time >= model.readoutEnd() && state.interp === 'orthodox' && state.collapseRegion === null) {
    // the record drawn in the Orthodox view is the channel of this run's Born-sampled configuration
    state.collapseRegion = model.config(model.readoutEnd(), state.starts[0]).readoutRegion;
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
    const c = model.config(state.time, state.starts[0]), k = c.readoutRegion, j = c.systemRegion;
    if (state.interp === 'many-worlds') {
      const w = model.readoutWeights();
      outcome = `Weights of the branches: ${w.map((v, q) => `${channelLetter(q)} ${(100 * v).toFixed(1)}%`).join(', ')}.`;
    } else if (state.interp === 'orthodox') {
      outcome = `Record: channel ${channelLetter(k)}, the value a = ${model.aq[k].toFixed(2)}.`;
    } else if (state.particleCount === 1) {
      outcome = `Record: channel ${channelLetter(k)}, the value a = ${model.aq[k].toFixed(2)}. The system was in region ${channelLetter(j)} at the middle of the X–Y interaction${j === k ? '.' : `: the record does not match it, because ${MISMATCH[model.mismatchCause(state.starts[0])]}.`}`;
    } else {
      const match = state.starts.filter((s) => { const e = model.config(state.time, s); return e.readoutRegion === e.systemRegion; }).length;
      outcome = `${state.particleCount} runs: in ${match} the record matches the region the system was in at the middle of the X–Y interaction.`;
    }
  }
  $('#outcomeLine').textContent = outcome;
  const numbers = $('#numbersLine');
  numbers.classList.toggle('hidden', !state.showNumbers);
  if (state.showNumbers) {
    const G = model.shiftScale();
    numbers.textContent = `Pointer shifts G·a: ${model.aq.map((a) => (G * a).toFixed(2)).join(', ')} · separation of record channels: ${(model.strongReadoutScale() * 3 / (p.regionCount - 1)).toFixed(2)} · smearing of the region boundaries vτ = ${(VX * p.dur).toFixed(2)}`;
  }
}

// ---------------------------------------------------------------- controls
const sliders = [
  // id, read, write, format
  ['coupling', () => model.params.coupling, (v) => model.set('coupling', v), (v) => v.toFixed(2)],
  ['regionCount', () => model.params.regionCount, (v) => model.set('regionCount', Math.round(v)), (v) => String(v)],
  ['dur', () => model.params.dur, (v) => model.set('dur', v), (v) => (v === 0 ? 'Instant' : v.toFixed(2))],
  ['sx', () => model.params.sx, (v) => model.set('sx', v), (v) => v.toFixed(2)],
  ['sy', () => model.params.sy, (v) => model.set('sy', v), (v) => v.toFixed(2)],
  ['sz', () => model.params.sz, (v) => model.set('sz', v), (v) => v.toFixed(2)],
  ['weakX', () => X0 + VX * model.params.tm, (v) => model.set('tm', (v - X0) / VX), (v) => v.toFixed(2)],
  ['strongX', () => model.params.strongDetectorX, (v) => model.set('strongDetectorX', v), (v) => v.toFixed(2)],
  ['post', () => model.params.postMeasurementTime, (v) => model.set('postMeasurementTime', v), (v) => v.toFixed(1)],
];
sliders.forEach(([id, , write]) => $(`#${id}`).addEventListener('input', (e) => { write(Number(e.target.value)); syncControls(); rewind(); }));
$('#particleCount').addEventListener('input', (e) => {
  state.particleCount = Math.round(Number(e.target.value));
  state.projectionMode = state.particleCount === 1 && state.interp === 'pilot-wave' ? 'conditional' : 'marginal';
  syncControls(); rewind();
});
$('#labelScale').addEventListener('input', (e) => { state.labelScale = Number(e.target.value); syncControls(); draw(); });
$('#brightness').addEventListener('input', (e) => { state.brightness = Number(e.target.value); stage.setBrightness(state.brightness); syncControls(); });
document.querySelectorAll('[data-axis]').forEach((b) => b.addEventListener('click', () => { if (b.disabled) return; state.projectionMode = b.dataset.axis; syncControls(); draw(); }));
document.querySelectorAll('[data-spacing]').forEach((b) => b.addEventListener('click', () => { model.set('partitionMode', b.dataset.spacing); syncControls(); rewind(); }));
document.querySelectorAll('[data-colors]').forEach((b) => b.addEventListener('click', () => { state.waveColorMode = b.dataset.colors; syncControls(); draw(); }));
document.querySelectorAll('[data-plane]').forEach((b) => b.addEventListener('click', () => { state.viewMode = b.dataset.plane; syncControls(); draw(); }));
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => { state[b.dataset.toggle] = !state[b.dataset.toggle]; syncControls(); renderStory(); }));

function pressed(selector, attr, value) { document.querySelectorAll(selector).forEach((b) => { const on = b.dataset[attr] === value; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); }
function syncControls() {
  sliders.forEach(([id, read, , format]) => { const v = read(); $(`#${id}`).value = v; $(`#${id}Out`).textContent = format(v); });
  $('#particleCount').value = state.particleCount; $('#particleCountOut').textContent = String(state.particleCount);
  $('#labelScale').value = state.labelScale; $('#labelScaleOut').textContent = `${Math.round(state.labelScale * 100)}%`;
  $('#brightness').value = state.brightness; $('#brightnessOut').textContent = `${Math.round(state.brightness * 100)}%`;
  const ratio = model.separationRatio();
  $('#regime').textContent = `Packet separation / σy = ${ratio.toFixed(2)}: ${regimeLabel(ratio)}`;
  pressed('[data-axis]', 'axis', state.projectionMode);
  const conditional = $('[data-axis="conditional"]');
  conditional.disabled = state.particleCount > 1;
  conditional.title = state.particleCount > 1 ? 'Available with one run.' : 'The density on the slice through the actual configuration.';
  pressed('[data-spacing]', 'spacing', model.params.partitionMode);
  pressed('[data-colors]', 'colors', state.waveColorMode);
  pressed('[data-plane]', 'plane', state.viewMode);
  document.querySelectorAll('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(!!state[b.dataset.toggle])));
  document.querySelectorAll('[data-only]').forEach((el) => el.classList.toggle('hidden', el.dataset.only !== state.interp));
  controlsEl.setAttribute('interpretation', ID_OF[state.interp]);
}

controlsEl.addEventListener('qontic:start', start);
controlsEl.addEventListener('qontic:stop', stop);
controlsEl.addEventListener('qontic:reset', rewind);
controlsEl.addEventListener('qontic:autorun', (e) => {
  state.autoRun = e.detail.autoRun; controlsEl.setAttribute('auto-run', String(state.autoRun));
  if (!state.autoRun && holdUntil) { holdUntil = 0; setRunning(false); }
});
controlsEl.addEventListener('qontic:speed', (e) => { state.speed = e.detail.speed; });
controlsEl.addEventListener('qontic:interpretation', (e) => {
  // a view changes the picture and the wording, never the run or its clock
  state.interp = VIEW_OF[e.detail.interpretation] || 'orthodox';
  state.collapseRegion = null;
  state.projectionMode = state.interp === 'pilot-wave' && state.particleCount === 1 ? 'conditional' : 'marginal';
  syncControls(); draw();
});
controlsEl.addEventListener('qontic:tab', (e) => {
  controlsEl.setAttribute('active-tab', e.detail.tab);
  document.querySelectorAll('[data-control-pane]').forEach((pane) => pane.classList.toggle('hidden', pane.dataset.controlPane !== e.detail.tab));
});
controlsEl.addEventListener('qontic:theme', () => { draw(); stage.redraw3d(); });
new MutationObserver(() => { draw(); stage.redraw3d(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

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
  put('g', 'coupling', LIMITS.coupling, 0.05); put('n', 'regionCount', LIMITS.regionCount, 1); put('tau', 'dur', LIMITS.dur, 0.05);
  put('sx', 'sx', LIMITS.sx, 0.02); put('sy', 'sy', LIMITS.sy, 0.02); put('sz', 'sz', LIMITS.sz, 0.01); put('post', 'postMeasurementTime', LIMITS.postMeasurementTime, 0.5);
  put('x2', 'strongDetectorX', LIMITS.strongDetectorX, 0.1);
  const x1 = num('x1', LIMITS.weakDetectorX[0], LIMITS.weakDetectorX[1], 0.1); if (x1 !== null) model.set('tm', (x1 - X0) / VX);
  if (q.get('spacing') === 'width' || q.get('spacing') === 'probability') model.set('partitionMode', q.get('spacing'));
  const runs = num('runs', 1, 500, 1); if (runs !== null) state.particleCount = runs;
  const v = q.get('view'); if (ID_OF[v]) state.interp = v;
  if (PLANES.includes(q.get('plane'))) state.viewMode = q.get('plane');
  state.projectionMode = state.interp === 'pilot-wave' && state.particleCount === 1 && q.get('density') !== 'marginal' ? 'conditional' : 'marginal';
}
function shareUrl() {
  const p = model.params, u = new URL(location.href);
  u.search = new URLSearchParams({
    view: state.interp, plane: state.viewMode, density: state.projectionMode, g: p.coupling.toFixed(2), n: String(p.regionCount), runs: String(state.particleCount),
    tau: p.dur.toFixed(2), sx: p.sx.toFixed(2), sy: p.sy.toFixed(2), sz: p.sz.toFixed(2), x1: (X0 + VX * p.tm).toFixed(1), x2: p.strongDetectorX.toFixed(1), post: p.postMeasurementTime.toFixed(1), spacing: p.partitionMode,
  }).toString();
  return u.href;
}

// ---------------------------------------------------------------- quiz
// A question puts the simulation in its own setting, at the start of a new run, stopped.
function prepareFor({ model: over, view, plane }) {
  stop();
  for (const [name, value] of Object.entries({ ...DEFAULTS, ...over })) model.set(name, value);
  state.interp = view; state.viewMode = plane; state.particleCount = 1;
  state.projectionMode = view === 'pilot-wave' ? 'conditional' : 'marginal';
  newRun(); syncControls(); draw();
}
mountQonticQuiz({
  panel: $('#quiz'), tab: $('.tabs [data-view="quiz"]'), simulationTab: $('.tabs [data-view="sim"]'),
  intro: QUIZ_INTRO, score: true, shareLink: true, shuffle: true,
  questions: measurementQuestions({ prepare: prepareFor }),
  onWatch: () => start(),
});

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
  reset: rewind,
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});
// The picture can be resized with the grip at its lower right corner; the size is remembered.
const resize = mountQonticCanvasResize({ stage: $('.visualization'), canvas: $('#stageHost'), storageKey: 'qontic-weak-position-measurement-picture-size' });
// Restore default settings: the plain address is the first-visit state (Orthodox, X–Y, four
// regions, strength 1, running); the remembered picture size is dropped too.
mountQonticDefaults({ host: document.querySelector('.controls'), clear: () => resize?.forget() });

syncControls();
draw();
requestAnimationFrame((now) => { last = now; requestAnimationFrame(loop); });

// For automated checks only (tests drive the page with ?debug=1).
if (new URLSearchParams(location.search).has('debug')) window.qonticMeasurement = { resize, state, model, stage, draw, advance, rewind, newRun, shareUrl, DEFAULTS };
