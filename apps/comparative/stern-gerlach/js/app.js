// Stern–Gerlach Experiment: adapter between the shared Q-Ontic template and the scene.
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.0';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { mountQonticCanvasResize } from '../../../../shared/qontic-canvas-resize.js?v=1';
import { APP_RELEASE } from './release.js?v=2.0.0';
import { DEFAULTS, LIMITS, clamp, probabilities } from './sg-engine.js?v=2.0.0';
import { createScene, formatWorlds } from './scene.js?v=2.0.0';

mountQonticShell({
  title: 'Stern–Gerlach Experiment',
  eyebrow: 'Q-Ontic · Spin',
  navigation: 'breadcrumbs',
  purpose: 'A spin-½ particle crosses the inhomogeneous field of a magnet and lands in one of two spots. Set the spin and the magnet, count the hits, and compare the Orthodox, Pilot Wave and Many Worlds views.',
  badge: 'Spin',
  version: `Stern–Gerlach Experiment · Version ${APP_RELEASE.version} · ${APP_RELEASE.date}`,
  homeHref: '../../../index.html',
});

const $ = (sel) => document.querySelector(sel);
const all = (sel) => document.querySelectorAll(sel);
const controlsEl = $('qontic-controls');
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot-wave', mw: 'many-worlds' };
const ID_OF = { orthodox: 'cpn', 'pilot-wave': 'pw', 'many-worlds': 'mw' };
const VIEW_NAME = { orthodox: 'Orthodox', 'pilot-wave': 'Pilot Wave', 'many-worlds': 'Many Worlds' };
const PRESETS = [0, 45, 90, 135, 180];

const state = {
  ...DEFAULTS, nPart: 1,
  interp: 'orthodox', speed: 1, running: true, autoRun: true, finished: false,
  showWave: true, showParticles: true, waveStyle: 'dense', waveWidth: 0.55, waveBright: 0.45, waveOpacity: 0.2,
  camera: '3d',
  counts: { up: 0, down: 0 }, splits: 0,
};
readUrl();

// ---------------------------------------------------------------- scene
const host = $('#stageHost');
const themeName = () => (document.body.classList.contains('qontic-light') ? 'light' : 'dark');
let lastPacket = null;           // results of the last packet: array of booleans
const scene = createScene({
  host, state, theme: themeName(),
  hooks: {
    onHits: (ups) => { lastPacket = ups; renderResults(); renderLive(); },
    onFinished: () => controlsEl.setAttribute('running', 'false'),
    onCameraMoved: () => { if (state.camera) { state.camera = ''; syncCamera(); } },
    onFirstView: () => setCamera('3d'),
  },
});
scene.setCamera(state.camera);

// ---------------------------------------------------------------- results and captions
const result = (name) => $(`[data-result="${name}"]`);
const pct = (x) => `${Math.round(x * 100)}%`;
function renderResults() {
  const { up, down } = state.counts, n = up + down, { pP, pM } = probabilities(state.theta, state.phi);
  result('n').textContent = n.toLocaleString('en-US');
  for (const [key, count, p] of [['up', up, pP], ['down', down, pM]]) {
    const bar = $(`[data-bar="${key}"]`), f = n ? count / n : 0;
    bar.querySelector('[data-count]').textContent = n ? `${count.toLocaleString('en-US')} · ${pct(f)}` : '—';
    bar.querySelector('.bar-fill').style.width = `${f * 100}%`;
    bar.querySelector('.bar-mark').style.left = `calc(${p * 100}% - ${(p * 2).toFixed(2)}px)`;
  }
  result('pP').textContent = `${(pP * 100).toFixed(1)}%`; result('pM').textContent = `${(pM * 100).toFixed(1)}%`;
  const scatter = n ? 100 * Math.sqrt(pP * pM / n) : 0;
  result('note').textContent = Math.min(pP, pM) < 1e-9 ? 'One result is certain at these angles.'
    : n ? `With ${n.toLocaleString('en-US')} hit${n === 1 ? '' : 's'}, chance scatter is about ±${scatter < 1 ? scatter.toFixed(1) : Math.round(scatter)} points.` : 'No hits yet at these settings.';
  result('worlds').textContent = formatWorlds(state.splits);
  $('#resultsSummary').textContent = n ? `+ ${pct(up / n)} · − ${pct(down / n)} of ${n.toLocaleString('en-US')}` : 'no hits yet';
}
const CAPTIONS = {
  orthodox: '<b>Orthodox.</b> The wave only. The magnet divides it into two parts, and a hit on the screen reduces it to one. The formalism gives no path between the source and the screen.',
  'pilot-wave': '<b>Pilot Wave.</b> Each dot is a particle, guided by the wave. Where it starts in the packet decides where it ends: the yellow line in the magnet divides the + paths from the − paths.',
  'many-worlds': '<b>Many Worlds.</b> Nothing collapses. Each hit splits every world in two: one records +, the other −. The outlined world is the one counted in the results.',
};
function renderLive() {
  let text = '';
  if (lastPacket?.length === 1) text = `Last hit: ${lastPacket[0] ? '+' : '−'}.`;
  else if (lastPacket) { const up = lastPacket.filter(Boolean).length; text = `Last packet: ${up} hit${up === 1 ? '' : 's'} +, ${lastPacket.length - up} −.`; }
  $('#liveLine').textContent = text;
  const n = state.counts.up + state.counts.down;
  host.setAttribute('aria-label', `${VIEW_NAME[state.interp]} view of the Stern–Gerlach experiment. Spin at ${state.theta}°, magnet at ${state.phi}°. ${n ? `${state.counts.up} hits + and ${state.counts.down} hits − so far.` : 'No hits yet.'}${state.interp === 'many-worlds' ? ` Worlds: ${formatWorlds(state.splits)}.` : ''}`);
}

// ---------------------------------------------------------------- controls
all('[data-presets]').forEach((group) => {
  const key = group.dataset.presets;
  group.innerHTML = PRESETS.map((v) => `<button type="button" class="qontic-app-toggle" data-angle="${v}" aria-pressed="false">${v}°</button>`).join('');
  group.addEventListener('click', (e) => { const b = e.target.closest('[data-angle]'); if (b) setModel(key, Number(b.dataset.angle)); });
});
/** A setting of the experiment: the record belongs to the old setting and is emptied. */
function setModel(key, value) {
  if (state[key] === value) return;
  state[key] = value; lastPacket = null;
  scene.settingsChanged();
  syncControls(); renderResults();
}
for (const key of ['theta', 'phi', 'magL']) $(`#${key}`).addEventListener('input', (e) => setModel(key, Number(e.target.value)));
$('#nPart').addEventListener('input', (e) => { state.nPart = Number(e.target.value); scene.settingsChanged({ keepRecord: true }); syncControls(); });
all('[data-field]').forEach((b) => b.addEventListener('click', () => setModel('field', b.dataset.field)));
all('[data-style]').forEach((b) => b.addEventListener('click', () => { state.waveStyle = b.dataset.style; syncControls(); }));
for (const key of ['waveWidth', 'waveBright', 'waveOpacity']) $(`#${key}`).addEventListener('input', (e) => { state[key] = Number(e.target.value); syncControls(); });
all('[data-toggle]').forEach((b) => b.addEventListener('click', () => { state[b.dataset.toggle] = !state[b.dataset.toggle]; syncControls(); }));
function setCamera(name) { state.camera = name; scene.setCamera(name); syncCamera(); }
function syncCamera() { all('[data-camera]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.camera === state.camera))); all('[data-camera]').forEach((b) => b.classList.toggle('active', b.dataset.camera === state.camera)); }
all('[data-camera]').forEach((b) => b.addEventListener('click', () => setCamera(b.dataset.camera)));

function syncControls() {
  const put = (id, text) => { $(`#${id}`).value = state[id]; $(`#${id}Out`).textContent = text; };
  put('theta', `${state.theta}°`); put('phi', `${state.phi}°`); put('nPart', String(state.nPart)); put('magL', state.magL.toFixed(1));
  put('waveWidth', state.waveWidth.toFixed(2)); put('waveBright', state.waveBright.toFixed(2)); put('waveOpacity', state.waveOpacity.toFixed(2));
  const press = (sel, on) => all(sel).forEach((b) => { const v = on(b); b.classList.toggle('active', v); b.setAttribute('aria-pressed', String(v)); });
  all('[data-presets]').forEach((g) => press(`[data-presets="${g.dataset.presets}"] [data-angle]`, (b) => Number(b.dataset.angle) === state[g.dataset.presets]));
  press('[data-field]', (b) => b.dataset.field === state.field);
  press('[data-style]', (b) => b.dataset.style === state.waveStyle);
  all('[data-toggle]').forEach((b) => b.setAttribute('aria-pressed', String(!!state[b.dataset.toggle])));
  all('[data-only]').forEach((el) => el.classList.toggle('hidden', el.dataset.only !== state.interp));
  all('[data-field-only]').forEach((el) => el.classList.toggle('hidden', el.dataset.fieldOnly !== state.field));
  $('#resultsTitle').textContent = state.interp === 'many-worlds' ? 'Hits in the outlined world' : 'Hits on the screen';
  $('#viewCaption').innerHTML = CAPTIONS[state.interp];
  controlsEl.setAttribute('interpretation', ID_OF[state.interp]);
  controlsEl.setAttribute('accent', { orthodox: '#ff9966', 'pilot-wave': '#44ddff', 'many-worlds': '#c39bff' }[state.interp]);
  renderLive();
}

function start() { if (state.finished) scene.newPacket(); state.running = true; controlsEl.setAttribute('running', 'true'); }
function stop() { state.running = false; controlsEl.setAttribute('running', 'false'); }
function reset() { stop(); lastPacket = null; scene.settingsChanged(); renderResults(); renderLive(); }
controlsEl.addEventListener('qontic:start', start);
controlsEl.addEventListener('qontic:stop', stop);
controlsEl.addEventListener('qontic:reset', reset);
controlsEl.addEventListener('qontic:autorun', (e) => { state.autoRun = e.detail.autoRun; controlsEl.setAttribute('auto-run', String(state.autoRun)); });
controlsEl.addEventListener('qontic:speed', (e) => { state.speed = e.detail.speed; });
// a view changes the picture and the wording, never the packet in flight or the record
controlsEl.addEventListener('qontic:interpretation', (e) => { state.interp = VIEW_OF[e.detail.interpretation] || 'orthodox'; syncControls(); renderResults(); });
controlsEl.addEventListener('qontic:tab', (e) => {
  controlsEl.setAttribute('active-tab', e.detail.tab);
  all('[data-control-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.controlPane !== e.detail.tab));
});
new MutationObserver(() => { if (theme !== themeName()) scene.setTheme(theme = themeName()); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
let theme = themeName();

// results column: minimised at first on phones
function minimise(min) {
  $('.visualization').classList.toggle('results-min', min);
  const b = $('[data-results-collapse]'), label = min ? 'Show results' : 'Minimise results';
  b.textContent = min ? '+' : '−'; b.title = label; b.setAttribute('aria-label', label); b.setAttribute('aria-expanded', String(!min));
}
$('[data-results-collapse]').addEventListener('click', () => minimise(!$('.visualization').classList.contains('results-min')));
if (matchMedia('(max-width: 760px)').matches) minimise(true);

// ---------------------------------------------------------------- tabs of the page
function showPanel(view) {
  all('.tabs [data-view]').forEach((b) => { const on = b.dataset.view === view; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  all('[data-panel]').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== view));
}
$('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) showPanel(b.dataset.view); });
// reference numbers point to the list on the Rationale tab
all('sup a[href^="#ref-"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); showPanel('rationale'); $(a.getAttribute('href')).scrollIntoView({ block: 'center' }); }));

// ---------------------------------------------------------------- address of the page
function readUrl() {
  const q = new URLSearchParams(location.search);
  const num = (name, lo, hi) => { const v = parseFloat(q.get(name)); return Number.isFinite(v) ? clamp(v, lo, hi) : null; };
  const theta = num('theta', 0, 180), phi = num('phi', 0, 180), n = num('n', ...LIMITS.nPart), L = num('L', ...LIMITS.magL);
  if (theta !== null) state.theta = Math.round(theta);
  if (phi !== null) state.phi = Math.round(phi);
  if (n !== null) state.nPart = Math.round(n);
  if (L !== null) state.magL = Math.round(L * 10) / 10;
  if (['thin', 'finite'].includes(q.get('magnet'))) state.field = q.get('magnet');
  if (ID_OF[q.get('view')]) state.interp = q.get('view');
}
function shareUrl() {
  const u = new URL(location.href);
  u.search = new URLSearchParams({ view: state.interp, theta: String(state.theta), phi: String(state.phi), n: String(state.nPart), magnet: state.field, L: state.magL.toFixed(1) }).toString();
  return u.href;
}

mountQonticMedia({
  stage: $('.visualization'),
  controls: controlsEl,
  getCanvases: () => scene.visibleCanvases(),
  dynamicCanvases: true,
  filename: 'stern-gerlach-experiment',
  getShareUrl: shareUrl,
  beginRecording: () => { const was = state.running; if (!was) start(); return was; },
  endRecording: (was) => { if (!was) stop(); },
});
mountQonticShortcuts({
  togglePlayback: () => { if ($('[data-panel="sim"]').classList.contains('hidden')) return; if (state.running) stop(); else start(); },
  reset,
  screenshot: () => $('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});
const resize = mountQonticCanvasResize({ stage: $('.visualization'), canvas: host, storageKey: 'qontic-stern-gerlach-picture-size' });
// The plain address is the first-visit state; the remembered picture size is dropped too.
mountQonticDefaults({ host: $('.controls'), clear: () => resize?.forget() });

syncControls(); syncCamera(); renderResults();

// For automated checks only (tests drive the page with ?debug=1).
if (new URLSearchParams(location.search).has('debug')) window.qonticSG = { state, scene, shareUrl };
