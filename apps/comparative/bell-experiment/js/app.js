// Bell Experiment: adapter between the shared Q-Ontic template and the scene.
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.0';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { APP_RELEASE } from './release.js?v=2.2.0';
import { Z_DET, Z_DET_FAR, DIST_MIN, DIST_MAX, clamp, singletProbs, correlationQM, correlationObserved, firstSide } from './bell-engine.js?v=2.2.0';
import { createBellScene, axisColors } from './scene.js?v=2.2.0';
import { mountQonticQuiz } from '../../../../shared/qontic-quiz.js?v=13';
import { bellQuestions, QUIZ_INTRO } from './quiz.js?v=2.2.0';

mountQonticShell({
  title: 'Bell Experiment',
  eyebrow: 'Q-Ontic · Entanglement',
  navigation: 'breadcrumbs',
  purpose: 'Two entangled spin-½ particles fly apart to two Stern–Gerlach magnets set at adjustable angles. Count the coincidences, compare with the quantum correlation, and see how the Orthodox and Pilot Wave views describe a run.',
  badge: 'Entanglement',
  version: `Bell Experiment · Version ${APP_RELEASE.version} · ${APP_RELEASE.date}`,
  homeHref: '../../../index.html',
});

const $ = (sel) => document.querySelector(sel);
const controlsEl = $('qontic-controls');
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot-wave', mw: 'many-worlds' };
const ID_OF = { orthodox: 'cpn', 'pilot-wave': 'pw', 'many-worlds': 'mw' };
const PRESETS = [0, 30, 60, 90, 120, 150];

const state = {
  phiA: 0, phiB: 90,
  detDistA: Z_DET, detDistB: Z_DET_FAR,
  interp: 'orthodox',
  speed: 1, running: true, autoRun: true, finished: false,
  showWave: true, showParticles: true, showNLCue: false, waveBright: 1,
  tick: 0,
  counts: { pp: 0, pm: 0, mp: 0, mm: 0 },
};
readUrl();

// ---------------------------------------------------------------- scene
const isLight = () => document.body.classList.contains('qontic-light');
const tagA = $('#tagA'), tagB = $('#tagB'), cue = $('#cue');
const host = $('#stageHost');
let lastOutcome = null;

const scene = createBellScene({
  host, state, theme: isLight() ? 'light' : 'dark',
  hooks: {
    onCounts: (counts) => { renderResults(); noteOutcome(counts); },
    onDistances: () => { syncControls(); renderResults(); },
    onFinished: () => { controlsEl.setAttribute('running', 'false'); },
    onFrame: placeLabels,
  },
});
// the canvas goes under the labels
host.prepend(scene.canvas);

function placeLabels({ xA, xB, flash, flashFrom, flashKind }) {
  // each tag sits above its screen; the two never overlap
  const w = host.clientWidth || 1, pad = 8, gap = 6;
  const tags = [{ el: tagA, x: xA }, { el: tagB, x: xB }].sort((p, q) => p.x - q.x);
  tags.forEach((t) => { t.w = t.el.offsetWidth || 150; t.left = clamp(t.x - t.w / 2, pad, Math.max(pad, w - t.w - pad)); });
  const [l, r] = tags;
  if (l.left + l.w + gap > r.left) {
    const mid = clamp((l.left + l.w + r.left) / 2, pad + l.w + gap / 2, Math.max(pad + l.w + gap / 2, w - pad - r.w - gap / 2));
    l.left = mid - gap / 2 - l.w; r.left = mid + gap / 2;
  }
  tags.forEach((t) => { t.el.style.left = `${Math.max(pad, t.left)}px`; });
  if (flash > 0.02) {
    const other = flashFrom === 'A' ? 'B' : 'A';
    cue.textContent = flashKind === 'detected'
      ? `Screen ${flashFrom} fires: the wave function is reduced on side ${other} at once`
      : `Particle ${flashFrom} has taken a branch at its magnet: the wave that guides ${other} changes at once`;
    cue.style.opacity = String(Math.min(0.96, flash));
  } else cue.style.opacity = '0';
}

// ---------------------------------------------------------------- results column
const BARS = [
  { key: 'pm', label: 'A +, B −', color: '#55ddaa' },
  { key: 'mp', label: 'A −, B +', color: '#55aadd' },
  { key: 'pp', label: 'A +, B +', color: '#ffaa44' },
  { key: 'mm', label: 'A −, B −', color: '#ff4466' },
];
$('#bars').innerHTML = BARS.map((b) => `<div class="bar" data-bar="${b.key}"><div class="bar-label"><span style="color:${b.color}">${b.label}</span><span data-count>0 · 0%</span></div><div class="bar-track"><div class="bar-fill" style="background:${b.color}"></div><div class="bar-mark"></div></div></div>`).join('');
const result = (name) => document.querySelector(`[data-result="${name}"]`);
const fmtC = (c) => (Math.abs(c) < 0.0005 ? 0 : c).toFixed(3);

function renderResults() {
  const c = state.counts;
  const n = c.pp + c.pm + c.mp + c.mm;
  const p = singletProbs(state.phiA, state.phiB);
  const delta = Math.abs(state.phiA - state.phiB);
  result('n').textContent = String(n);
  result('delta').textContent = `${delta}°`;
  BARS.forEach((b) => {
    const el = document.querySelector(`[data-bar="${b.key}"]`);
    const pct = n ? Math.round(c[b.key] / n * 100) : 0;
    el.querySelector('[data-count]').textContent = `${c[b.key]} · ${pct}%`;
    el.querySelector('.bar-fill').style.width = `${n ? c[b.key] / n * 100 : 0}%`;
    el.querySelector('.bar-mark').style.left = `calc(${p[b.key] * 100}% - 1px)`;
    el.querySelector('.bar-track').title = `Predicted: ${(p[b.key] * 100).toFixed(1)}%`;
  });
  const cObs = correlationObserved(c);
  result('cObs').textContent = cObs === null ? '—' : fmtC(cObs);
  result('cQM').textContent = fmtC(correlationQM(state.phiA, state.phiB));
  result('note').textContent = delta === 0 ? 'Same axis: the results are always opposite.'
    : delta === 90 ? 'Axes at right angles: no correlation.'
    : delta === 180 ? 'Opposite axes: the results are always the same.'
    : 'Partial correlation.';
}
function noteOutcome(counts) {
  const n = counts.pp + counts.pm + counts.mp + counts.mm;
  if (!n) { lastOutcome = null; renderStory(); return; }
  const pair = scene.currentPair();
  lastOutcome = { first: pair.first, a: pair.A.isUp ? '+' : '−', b: pair.B.isUp ? '+' : '−' };
  renderStory();
}
(() => {
  const vis = $('.visualization');
  $('[data-results-collapse]').addEventListener('click', (e) => {
    const min = vis.classList.toggle('results-min');
    e.currentTarget.textContent = min ? '+' : '−';
    e.currentTarget.setAttribute('aria-label', min ? 'Show results' : 'Minimise results');
    e.currentTarget.title = min ? 'Show results' : 'Minimise';
  });
})();

// ---------------------------------------------------------------- caption below the picture
const CAPTIONS = {
  orthodox: '<b>Orthodox.</b> The coloured clouds are the wave function, drawn on each side. When the first screen fires, the wave is reduced on both sides at once: the far packet changes colour. The formalism gives no path between the source and the screens.',
  'pilot-wave': '<b>Pilot Wave.</b> Each dot is a particle with a definite position, guided by the wave of the pair. Both branches persist on each side; a particle is in one of them. When the first particle takes a branch at its magnet, the branches that guide the other particle change weight at once, however far away it is.',
};
function renderStory() {
  $('#viewCaption').innerHTML = CAPTIONS[state.interp];
  $('#liveLine').textContent = lastOutcome
    ? `Last pair: ${lastOutcome.first} fired first. A gave ${lastOutcome.a}, B gave ${lastOutcome.b}.`
    : 'No pair counted yet.';
  const branchPanel = $('#mwBranches');
  if (branchPanel) {
    const probs = singletProbs(state.phiA, state.phiB);
    const entries = [['pp','A + / B +','A +','B +'],['pm','A + / B −','A +','B −'],['mp','A − / B +','A −','B +'],['mm','A − / B −','A −','B −']];
    const active = entries.filter(([key]) => probs[key] > 1e-10);
    branchPanel.hidden = state.interp !== 'many-worlds';
    branchPanel.innerHTML = `<div class="mw-branch-heading">Joint branches <span>${active.length} nonzero ${active.length === 1 ? 'branch' : 'branches'}</span></div><div class="mw-branch-list">${active.map(([key,label,a,b]) => `<div class="mw-branch-card"><strong>${label}</strong><span>${(100*probs[key]).toFixed(1)}%</span><small>${a} at A · ${b} at B</small></div>`).join('')}</div><small class="mw-branch-note">All listed branches persist. Weights are Born probabilities, not frequencies from a selected run.</small>`;
  }
}

// ---------------------------------------------------------------- labels on the picture
function legend(el, colors) {
  const hex = (c) => `#${c.getHexString()}`;
  el.innerHTML = `<span><i style="background:${hex(colors.up)}"></i>+ branch</span><span><i style="background:${hex(colors.dn)}"></i>− branch</span>`;
}
function renderTags() {
  const first = firstSide(state.detDistA, state.detDistB);
  // .wide parts are dropped on phones (css)
  $('#tagAText').innerHTML = `← A  φ = ${state.phiA}°<span class="wide">  distance ${state.detDistA.toFixed(1)}</span>`;
  $('#tagBText').innerHTML = `B  φ = ${state.phiB}°<span class="wide">  distance ${state.detDistB.toFixed(1)}</span> →`;
  const order = (isFirst) => (isFirst ? '★ <span class="wide">fires </span>first' : '<span class="wide">fires </span>second');
  $('#tagAOrder').innerHTML = order(first === 'A');
  $('#tagBOrder').innerHTML = order(first === 'B');
  tagA.classList.toggle('first', first === 'A');
  tagB.classList.toggle('first', first === 'B');
  legend($('#legendA'), axisColors(state.phiA));
  legend($('#legendB'), axisColors(state.phiB));
}

// ---------------------------------------------------------------- controls
document.querySelectorAll('[data-presets]').forEach((group) => {
  group.innerHTML = PRESETS.map((v) => `<button type="button" class="qontic-app-toggle" data-angle="${v}" aria-pressed="false">${v}°</button>`).join('');
  group.addEventListener('click', (e) => {
    const b = e.target.closest('[data-angle]');
    if (b) setAngle(group.dataset.presets, Number(b.dataset.angle));
  });
});
function setAngle(side, value) {
  const v = clamp(Math.round(value), 0, 180);
  const key = side === 'A' ? 'phiA' : 'phiB';
  if (state[key] === v) return;
  state[key] = v;
  scene.settingsChanged();
  syncControls(); renderResults();
}
$('#phiA').addEventListener('input', (e) => setAngle('A', Number(e.target.value)));
$('#phiB').addEventListener('input', (e) => setAngle('B', Number(e.target.value)));
$('#distA').addEventListener('input', (e) => scene.setDistance('A', Number(e.target.value)));
$('#distB').addEventListener('input', (e) => scene.setDistance('B', Number(e.target.value)));
$('#waveBright').addEventListener('input', (e) => { state.waveBright = Number(e.target.value); syncControls(); });
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
  state[b.dataset.toggle] = !state[b.dataset.toggle];
  syncControls();
}));

function syncControls() {
  $('#phiA').value = state.phiA; $('#phiAOut').textContent = `${state.phiA}°`;
  $('#phiB').value = state.phiB; $('#phiBOut').textContent = `${state.phiB}°`;
  $('#distA').value = state.detDistA; $('#distAOut').textContent = state.detDistA.toFixed(1);
  $('#distB').value = state.detDistB; $('#distBOut').textContent = state.detDistB.toFixed(1);
  $('#waveBright').value = state.waveBright; $('#waveBrightOut').textContent = state.waveBright.toFixed(2);
  document.querySelectorAll('[data-presets]').forEach((group) => {
    const cur = group.dataset.presets === 'A' ? state.phiA : state.phiB;
    group.querySelectorAll('[data-angle]').forEach((b) => { const on = Number(b.dataset.angle) === cur; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  });
  document.querySelectorAll('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(!!state[b.dataset.toggle])));
  document.querySelectorAll('[data-only]').forEach((el) => el.classList.toggle('hidden', el.dataset.only !== state.interp));
  controlsEl.setAttribute('interpretation', ID_OF[state.interp]);
  controlsEl.setAttribute('accent', state.interp === 'orthodox' ? '#ff9966' : state.interp === 'pilot-wave' ? '#44ddff' : '#c59cff');
  renderTags(); renderStory();
}

function start() {
  if (state.finished) scene.nextPair();
  state.running = true;
  controlsEl.setAttribute('running', 'true');
}
function stop() { state.running = false; controlsEl.setAttribute('running', 'false'); }
function reset() {
  stop();
  scene.reset();
  lastOutcome = null;
  renderResults(); renderStory();
}
controlsEl.addEventListener('qontic:start', start);
controlsEl.addEventListener('qontic:stop', stop);
controlsEl.addEventListener('qontic:reset', reset);
controlsEl.addEventListener('qontic:autorun', (e) => { state.autoRun = e.detail.autoRun; controlsEl.setAttribute('auto-run', String(state.autoRun)); });
controlsEl.addEventListener('qontic:speed', (e) => { state.speed = e.detail.speed; });
controlsEl.addEventListener('qontic:interpretation', (e) => {
  // a view changes the picture and the wording, never the pair in flight or the record
  state.interp = VIEW_OF[e.detail.interpretation] || 'orthodox';
  syncControls();
});
controlsEl.addEventListener('qontic:tab', (e) => {
  controlsEl.setAttribute('active-tab', e.detail.tab);
  document.querySelectorAll('[data-control-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.controlPane !== e.detail.tab));
});
controlsEl.addEventListener('qontic:theme', () => scene.setTheme(isLight() ? 'light' : 'dark'));
new MutationObserver(() => scene.setTheme(isLight() ? 'light' : 'dark')).observe(document.body, { attributes: true, attributeFilter: ['class'] });

let wasRunning = false;
document.querySelector('.tabs').addEventListener('click', (event) => {
  const button = event.target.closest('[data-view]');
  if (!button) return;
  document.querySelectorAll('.tabs [data-view]').forEach((b) => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); });
  document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== button.dataset.view));
  if (button.dataset.view !== 'sim') { if (state.running) { wasRunning = true; stop(); } } else if (wasRunning) { wasRunning = false; start(); }
});
// reference numbers on the Physics tab point to the list on the Rationale tab
document.querySelectorAll('[data-panel="physics"] a[href^="#ref-"]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelector('.tabs [data-view="rationale"]').click();
  const target = document.querySelector(a.getAttribute('href'));
  if (target) { target.scrollIntoView({ block: 'center' }); target.classList.add('ref-flash'); setTimeout(() => target.classList.remove('ref-flash'), 1600); }
}));

// ---------------------------------------------------------------- URL state
function readUrl() {
  const q = new URLSearchParams(location.search);
  const num = (name) => (q.has(name) ? parseFloat(q.get(name)) : NaN);
  const a = num('a'); if (Number.isFinite(a)) state.phiA = clamp(Math.round(a), 0, 180);
  const b = num('b'); if (Number.isFinite(b)) state.phiB = clamp(Math.round(b), 0, 180);
  const da = num('da'); if (Number.isFinite(da)) state.detDistA = clamp(Math.round(da * 10) / 10, DIST_MIN, DIST_MAX);
  const db = num('db'); if (Number.isFinite(db)) state.detDistB = clamp(Math.round(db * 10) / 10, DIST_MIN, DIST_MAX);
  const v = q.get('view'); if (v === 'orthodox' || v === 'pilot-wave' || v === 'many-worlds') state.interp = v;
}
function shareUrl() {
  const u = new URL(location.href);
  u.search = new URLSearchParams({ view: state.interp, a: String(state.phiA), b: String(state.phiB), da: state.detDistA.toFixed(1), db: state.detDistB.toFixed(1) }).toString();
  return u.href;
}

// ---------------------------------------------------------------- quiz
// A question puts the simulation in its own state, stopped, with an empty record.
function prepareFor({ phiA, phiB, detDistA, detDistB, view }) {
  stop();
  state.phiA = phiA; state.phiB = phiB; state.detDistA = detDistA; state.detDistB = detDistB; state.interp = view;
  scene.resetCamera();
  scene.reset();
  lastOutcome = null;
  syncControls(); renderResults();
}
mountQonticQuiz({
  panel: $('#quiz'), tab: $('.tabs [data-view="quiz"]'), simulationTab: $('.tabs [data-view="sim"]'),
  intro: QUIZ_INTRO, score: true, shareLink: true, shuffle: true,
  questions: bellQuestions({ prepare: prepareFor }),
  onWatch: () => start(),
});

mountQonticMedia({
  stage: $('.visualization'),
  controls: controlsEl,
  getCanvases: () => [scene.canvas],
  filename: 'bell-experiment',
  getShareUrl: shareUrl,
  beginRecording: () => { const was = state.running; if (!was) start(); return was; },
  endRecording: (was) => { if (!was) stop(); },
});
mountQonticShortcuts({
  togglePlayback: () => (state.running ? stop() : start()),
  reset,
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});
// Restore default settings: the app keeps nothing between visits, so the plain address is the
// first-visit state (Orthodox, 0° and 90°, distances 7 and 14, running).
mountQonticDefaults({ host: document.querySelector('.controls') });

syncControls();
renderResults();
scene.start();

// For automated checks only (tests drive the page with ?debug=1).
if (new URLSearchParams(location.search).has('debug')) window.qonticBell = { state, scene };
