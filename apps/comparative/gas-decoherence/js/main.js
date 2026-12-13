import {drawKickPrefix,kickPrefix} from './render/kick-record.js?v=2.14.2';
import {drawPointers} from './render/pointers.js?v=2.14.2';
import { drawPositionHistogram, showPositionHistogram } from './render/position-histogram.js?v=2.14.2';
import {gasCohort,gasHistogram} from './render/guidance-cloud.js?v=2.14.2';
// Gas Decoherence: application state, controls, the stage and the animation loop.
// Physics: js/physics/. Every molecule has one history (entry place, Pilot Wave quantile, collisions and kicks, G2 pass,
// click) shared by the three views; switching view changes what is drawn, never the record.
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.8';
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticLevels } from '../../../../shared/qontic-levels.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { APP_RELEASE } from './release.js?v=2.14.2';
import { mountGasQuiz } from './quiz.js?v=2.14.2';
import { setMathText, typesetLeaves } from './ui/math.js?v=2.14.2';
import { pct } from './ui/format.js?v=2.14.2';
import { gasNoun } from './gas-noun.js?v=2.14.2';
import { GASES, DEFAULTS, FLIGHT_SECONDS_1X } from './physics/constants.js?v=2.14.2';
import { parseParams, setupFrom, predict, nsimFn, recordHarmonics, environmentSummary, binProbabilities } from './physics/engine.js?v=2.14.2';
import { draws, history, Flight } from './physics/simulate.js?v=2.14.2';
import { thermalWavelength, collisionRate, IGauss, pathSeparation, gPath, vThermal, numberDensity, etaGauss } from './physics/scattering.js?v=2.14.2';
import { visibility } from './physics/predict.js?v=2.14.2';
import { uniform, normal } from './physics/numerics.js?v=2.14.2';
import { captureRadius, sweep } from './physics/live-gas.js?v=2.14.2';
import { recordTree, branchCount, branchCountText } from './physics/record-tree.js?v=2.14.2';
import { MoleculeRecord, VIEW_LABEL } from './record.js?v=2.14.2';
import { drawStage, stageGeometry, Carpet, GasField, historyImage, column, clearSprites as clearStageSprites } from './render/stage.js?v=2.14.2';
import { jitter, DetectorView, renderScreens } from './render/detector.js?v=2.14.2';
import { COLORS, hexToRgb, applyTheme, THEME, OPT, collisionColor } from './render/palette.js?v=2.14.2';
import { ForkTreeView } from './render/fork-tree.js?v=2.14.2';
import { CollisionLab } from './render/lab.js?v=2.14.2';
import { storyMolecule, teachingScale, NS as STORY_NS, atS } from './physics/story.js?v=2.14.2';
import { openingParts, velocityFine, wigner } from './physics/fields.js?v=2.14.2';
import { drawJoint, drawRho, drawRhoPair, drawGauge, drawWigner } from './render/hood.js?v=2.14.2';
import { branchingModel, followedPath, screenProbs } from './physics/branching.js?v=2.14.2';
import { StoryStage, storyGeometry, carpetImage, densityCarpet, zoomImage, clearSprites as clearStorySprites } from './render/story-stage.js?v=2.14.2';
import { drawSunburst, drawBranchZoom } from './render/sunburst.js?v=2.14.2';
import { drawLegend } from './render/ladder.js?v=2.14.2';
import { LabelRegistry } from './ui/labels.js?v=2.14.2';
import { mountLayout } from './ui/layout.js?v=2.14.2';
import { mountMedia } from './ui/media.js?v=2.14.2';
import { drawVp } from './ui/vp-plot.js?v=2.14.2';
import { clickVisibility } from './ui/plots.js?v=2.14.2';
import { PlotManager, PLOTS, PLOT_ORDER, PLOT_DEFAULTS } from './ui/plots.js?v=2.14.2';
import { mountHelp } from './ui/help.js?v=2.14.2';

export const APP_VERSION = APP_RELEASE.version;   // js/release.js; also the ?v= of every app file the page loads (tests/versions.test.mjs --write sets them)
export const RELEASE_DATE = APP_RELEASE.date;
mountQonticShell({ title: 'Gas Decoherence', eyebrow: 'Q-Ontic · Comparative', navigation: 'breadcrumbs', badge: 'Experiment · Hornberger et al. 2003', purpose: 'Gas collisions record which way each molecule went, and the fringes fade.', version: `Gas Decoherence · Version ${APP_VERSION} · ${RELEASE_DATE}`, homeHref: '../../../index.html' });

const $ = id => document.getElementById(id);
const G = (plural = false) => gasNoun(S.prm?.gas, { plural });   // 'gas molecule' (CH₄, N₂, …) or 'gas particle' (He, Ar, …)
const params = new URLSearchParams(location.search);
const NF = 60, ROWS = 200;
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot', mw: 'mw' }, CODE_OF = { orthodox: 'cpn', pilot: 'pw', mw: 'mw' };
const PHYS = ['pressure:p', 'temperature:T', 'd:d', 'v:v', 'dv:dv', 'L:L', 'a:a', 'g2:g2', 'ell:ell', 'mass:mass', 'strength:strength', 'det:det', 'screen:screen'].map(s => s.split(':'));

const S = {
  view: ['orthodox', 'pilot', 'mw'].includes(params.get('view')) ? params.get('view') : 'orthodox',
  raw: { ...DEFAULTS }, seed: Number(params.get('seed')) || 1, prm: null, setup: null, pred: null, nfun: null,
  record: null, time: 0, playing: false, speed: 1, queue: 0, emitAcc: 0, instant: false, pending: 0,
  flights: new Map(), trails: [], focus: null, collapse: null, events: [], lastFocusS: 0, reduced: new Map(), images: new Map(),
  slowMo: true, bins: 100, detView: 'all', drawn: 40, pcolor: 'opening', countHistory: [], theory: new Map(), modelKey: '', ghost: null,
  carpet: new Carpet(ROWS, NF + 1), carpetC: null, gas: new GasField(4500), labelsOn: false, gasOn: true,
  dpr: Math.min(3, devicePixelRatio || 1), debug: params.get('debug') === '1', fps: 0, frames: 0,
  treeBins: 8, treeMolecules: 3, treeMode: 'followed', treeSel: null, bottom: null,
  carpetK0: new Carpet(ROWS, NF + 1), carpetK1: new Carpet(ROWS, NF + 1), mode3d: false, scene3d: null, renderMode: params.get('renderer') === 'video', rngState: 1,
  // the story: one molecule at a time, drawn from its computed wave (js/physics/story.js, js/render/story-stage.js)
  colorMode: 'crests', ensembleOn: false, arrowsOn: false, zoomOn: false, story: null, scale: params.get('scale') === 'lab' ? 'lab' : 'teaching', crests: true, cloudOn: false, twinOn: true, warp: 1, stopped: 0, skipped: 0,
  prefill: null, caption: null, pfOn: false,   // every click on the screen is from this run
};
// ------------------------------------------------------------------ the share link carries the model, the seed, the scale, the level
// and the view. Keys are those of DEFAULTS; parseParams clamps every value to LIMITS, so a bad link gives the
// nearest allowed setting. Only values that differ from the defaults are written, so a plain link stays plain.
const URL_KEYS = ['p', 'gas', 'T', 'model', 'd', 'v', 'dv', 'L', 'a', 'g2', 'ell', 'mass', 'strength', 'det', 'screen'];
const EXPERT_KEYS = ['d', 'v', 'dv', 'L', 'a', 'g2', 'ell', 'mass', 'strength', 'det', 'screen'];
const urlAsked = URL_KEYS.filter(k => params.has(k));
for (const k of urlAsked) S.raw[k] = k === 'gas' || k === 'model' ? params.get(k) : Number(params.get(k));
/** The address bar (and so the shared toolbar's link) after any change of the model, the seed, the scale or the level. */
function shareState() {
  if (S.renderMode || !S.prm) return;
  const u = new URL(location.href), q = u.searchParams, same = (a, b) => (typeof b === 'number' ? Math.abs(Number(a) - b) < 1e-9 : String(a) === String(b));
  for (const k of URL_KEYS) { const v = S.prm[k]; if (v === undefined || same(v, DEFAULTS[k])) q.delete(k); else q.set(k, typeof v === 'number' ? String(+v.toPrecision(6)) : v); }
  if (S.seed !== 1) q.set('seed', String(S.seed)); else q.delete('seed');
  if (S.scale === 'lab') q.set('scale', 'lab'); else q.delete('scale');
  const lv = document.body.dataset.qonticLevel; if (lv && lv !== 'basic') q.set('level', lv); else q.delete('level');
  if (u.href !== location.href) window.history.replaceState?.(null, '', u);
}
/** Seeded uniforms for the illustrative parts (scattered atoms), so render mode is deterministic. */
const rnd = () => { S.rngState = (Math.imul(S.rngState, 1664525) + 1013904223) >>> 0; return S.rngState / 4294967296; };

// ------------------------------------------------------------------ model
function rebuild({ keepRecord = false } = {}) {
  S.keptStory = null;   // a finished flight kept on the stage belongs to the settings it flew with
  const had = S.record?.detected > 0;
  if (had && !keepRecord) S.ghost = { counts: Array.from(S.record.histogram(S.bins, S.setup.visWindow())), n: S.record.detected, text: `previous: ${gasShort(S.prm)}` };
  S.prm = parseParams(S.raw); S.setup = setupFrom(S.prm); S.pred = predict(S.setup, S.prm); S.nfun = nsimFn(S.setup, S.prm);
  S.modelKey = JSON.stringify(S.prm); S.theory.clear(); S.recordH = null; S.treeKey = ''; S.reduced.clear(); S.images.clear();
  if (!keepRecord) resetRecord({ keepRunning: true });
  if (had && !keepRecord && S.uiBuilt) caption('New settings: the screen starts again, so every click shown has these settings. The faint outline is the previous run.', 'sec-gas');
  if (S.uiBuilt) shareState();
  S.carpetC = S.carpetVac = null; requestCarpet(); requestPrefill(); configureGas(); updateReadouts();
}
const gasShort = p => (p.gas === 'none' || !(p.p > 0) ? 'no gas' : `${GASES[p.gas].short ?? p.gas} ${p.p.toFixed(2)}`);
function resetRecord({ keepRunning = false } = {}) {
  activeReduced?.terminate();activeReduced=null;S.reduced.clear();S.images.clear();
  S.record = new MoleculeRecord({ seed: S.seed }); S.liveKicks = new Map(); S.captionUntil = -Infinity; S.captionNext = null; S.heldQ = []; S.offView = []; S.flights.clear(); S.trails = []; S.focus = null; S.collapse = null; S.events = []; S.story = null; S.keptStory = null; S.beamOn = false; S.stopped = 0; S.skipped = 0; S.storyCount = 0; S.kickNoted = false; S.caption = null; S.landings = 0; S.moreNoted = 0; S.mixNoted = 0; S.capRest = [];
  S.countHistory = []; S.pending = 0; S.batchId = (S.batchId || 0) + 1; S.carpet.reset(); S.carpetLate = 0; S.carpetK0.reset(); S.carpetK1.reset(); S.treeSel = null; S.rngState = (S.seed * 2654435761) >>> 0 || 1; S.mwHist = []; S.mwWeightLog = 0; S.mwDrawn = 0; S.surprisal = []; S.pastWakes = []; S.accountKey = '';
  if (S.renderMode) { const rec = S.record, land = rec.land.bind(rec); rec.land = (e, t) => { land(e, t); e.tWall = S.time; }; }   // flashes on the simulation clock
  S.bgQueue = 0;
  if (!keepRunning) { S.queue = 0; setPlaying(false); }
}
function recordH() { if (!S.recordH) S.recordH = recordHarmonics(S.setup, S.prm, 4); return S.recordH; }
/** The model's fringe visibility of the molecules with no collision (k0) and with at least one (k1): 2|c₁|/c₀ of their summed harmonics. */
function subsetVisibility() {
  const R = recordH(), vis = cls => { let c0 = 0, re = 0, im = 0; for (const r of cls) { c0 += r.c[0][0]; re += r.c[1][0]; im += r.c[1][1]; } return c0 > 0 ? 2 * Math.hypot(re, im) / c0 : 0; };
  return { k0: vis(R.filter(r => r.k === 0)), k1: vis(R.filter(r => r.k > 0)) };
}
function theoryBins(subset, bins) {
  const key = `${subset}/${bins}`;
  if (!S.theory.has(key)) S.theory.set(key, binProbabilities(S.setup, S.pred, recordH(), subset, bins));
  return S.theory.get(key);
}

// ------------------------------------------------------------------ workers: fast-forwarded clicks, reduced states, the carpet
const sim = new Worker(new URL('./physics/sim-worker.js?v=2.14.2', import.meta.url), { type: 'module' });
sim.onmessage = ({ data }) => {
  if (data.id !== S.batchId) return;
  S.pending = 0;
  if (data.error) { status('Simulation failed: ' + data.error); return; }
  for (let i = 0; i < data.count; i++) {
    const e = S.record.add({ index: data.first + i, alive: !!data.alive[i], hit: Number.isNaN(data.hit[i]) ? null : data.hit[i], ncol: data.ncol[i] }, { tEmit: S.time, flight: 0, view: S.view });
    if (data.twin) { e.twin = Number.isNaN(data.twin[i]) ? null : data.twin[i]; e.dx = data.dx[i]; }
    e.quiet = true;   // 2.13.0: a click added to the statistics does not flash on the screen (only a followed molecule's click does)
    S.record.land(e, S.time);
  }
  addEnsemble(data.count);
  noteCount();
};
const rhoW = new Worker(new URL('./physics/rho-worker.js?v=2.14.2', import.meta.url), { type: 'module' });
let rhoSeq = 0; const rhoWaiting = new Map();
rhoW.onmessage = ({ data }) => { const cb = rhoWaiting.get(data.id); rhoWaiting.delete(data.id); if (cb && !data.error) cb(data); };
const askRho = (msg, cb) => { const id = ++rhoSeq; rhoWaiting.set(id, cb); rhoW.postMessage({ id, ...msg }); };
function requestCarpet() {   // the ensemble carpet with gas, and without gas (n̄ = 0: the molecules with no record)
  const key = S.modelKey;
  askRho({ kind: 'carpet', params: S.prm, nbar: S.nfun(S.setup.v) }, d => { if (key === S.modelKey) { S.carpetC = d.c; addEnsemble(0); } });
  askRho({ kind: 'carpet', params: S.prm, nbar: 0 }, d => { if (key === S.modelKey) { S.carpetVac = d.c; addEnsemble(0); } });
}
/** The ensemble carpet of n fast-forwarded molecules; counts that arrive before the worker's carpet are added when it does. */
function addEnsemble(n) {
  if (!S.carpetC || !S.carpetVac) { S.carpetLate = (S.carpetLate || 0) + n; return; }
  const m = n + (S.carpetLate || 0); S.carpetLate = 0;
  if (!(m > 0)) return;
  const w = S.setup.visWindow(), R = recordH(), w0 = R[0].weight / R.reduce((a, r) => a + r.weight, 0);   // P(no gas record)
  S.carpet.addEnsemble(S.carpetC, m, S.setup, w);
  S.carpetK0.addEnsemble(S.carpetVac, m * w0, S.setup, w);   // no record: their waves are never kicked (the vacuum carpet)
  S.carpetK1.addEnsemble(S.carpetC, m, S.setup, w); S.carpetK1.addEnsemble(S.carpetVac, -m * w0, S.setup, w);   // with records: the rest
}
let activeReduced=null;
function requestReduced(e,dr){
  if(!dr.times.length)return;
  if(S.reduced.get(e.index)?.done)return;
  activeReduced?.terminate();
  const worker=new Worker(new URL('./physics/rho-worker.js?v=2.14.2',import.meta.url),{type:'module'});
  activeReduced=worker;
  const epoch=S.batchId, slot={frames:new Array(NF+1),last:-1,done:false};
  S.reduced.set(e.index,slot);
  if(S.reduced.size>32)S.reduced.delete(S.reduced.keys().next().value);
  function finish(error){slot.done=true;slot.error=error;if(error)status('Reduced density unavailable: '+error);worker.terminate();if(worker===activeReduced)activeReduced=null;}
  worker.onerror=ev=>finish(ev.message);
  worker.onmessage=({data})=>{
    if(epoch!==S.batchId||worker!==activeReduced){worker.terminate();return;}
    if(data.error){finish(data.error);return;}
    slot.grid={x:Float64Array.of(data.grid.x0),dx:data.grid.dx,N:data.grid.N};
    if(data.win){slot.win=data.win;slot.rho??=new Array(NF+1);}
    for(const [i,plane,rw,i0] of data.chunk){slot.frames[i]=plane;if(rw)slot.rho[i]={data:rw,M:data.win.M,x0:data.grid.x0+i0*data.grid.dx,h:data.grid.dx};slot.last=i;}
    if(data.done)finish(null);
  };
  worker.postMessage({kind:'molecule',params:S.prm,u:dr.u,times:dr.times,v:dr.v,w:S.setup.visWindow(),M:128});
}

function requestPrefill() { S.prefill = null; S.trio = null; }   // every click is from this run: nothing is prefilled
/** Screen theory per bin over the counted window: 'gas' (with this gas) or 'vac' (no gas), normalised to 1. */
function screenTheory(kind, bins) {
  if (kind === 'gas') return theoryBins('all', bins);
  if (kind.startsWith('shift')) { const k = Number(kind.slice(5)), key = `${kind}/${bins}`; if (!S.theory.has(key)) S.theory.set(key, screenProbs(S.setup, S.pred, k * S.setup.d / 4, bins)); return S.theory.get(key); }   // the sorted groups
  const key = `vac/${bins}`; if (!S.theory.has(key)) S.theory.set(key, binProbabilities(S.setup, S.pred, recordH(), S.pred.cvacBlur, bins));
  return S.theory.get(key);
}
function setPlaying(on) { S.playing = on; $('sharedControls')?.setAttribute('running', String(on)); }
function send(n, { instant = null } = {}) {
  if (!(n >= 1)) return;
  S.keptStory = null; S.beamOn = n > 1;
  if (!Number.isFinite(S.queue)) S.queue = 0;
  S.queue += n; S.unshown = null; S.instant = instant ?? n > 1; setPlaying(true);   // 2.13.0: more than one molecule is always statistics: computed at once, nothing single drawn S.pfHidden = false;
  if (!S.instant) S.mode = n === 1 && S.mode !== 'batch' ? 'story' : 'batch';   // one molecule: the story; more: many at once
  // 2.4.0: of a large Send, about 60 molecules are drawn on the stage (a few with their own wave); the others are computed in the
  // background at a steady rate and only leave their clicks. Every one is a molecule of this run and can be replayed from its click.
  if (!S.instant && S.mode === 'batch' && n > 100) { const bg = n - 60; S.queue -= bg; S.bgQueue = (S.bgQueue ?? 0) + bg; S.bgChunk = Math.max(10, Math.ceil(S.bgQueue / 50)); S.bgAcc = 0; }
  if (S.instant) { const first = !S.skipNoted; S.skipNoted = true;   // said once in full: these clicks are this run's molecules, not a separate sample
    caption(`${n.toLocaleString('en-US')} molecules added to the statistics: their clicks are computed at once, with no single molecule drawn.${first ? ` About ${pct(S.pred.transmission_G2)} pass G2 and leave a click.` : ''} The faint pattern on the stage is the beam: where the molecules are likely to be.`, 'sec-numbers'); }
  else if (S.mode === 'story') caption('One molecule: follow it from the oven to the screen.', 'sec-stage');
  else if (S.mode === 'batch') caption(`${n.toLocaleString('en-US')} molecules. The faint pattern on the stage is the beam: where they are likely to be${S.view === 'pilot' ? '; the lines are the paths of up to 40 of them' : ''}. Every click lands on the screen. Afterwards, click any click to replay its molecule.`, 'sec-stage');
}
/** Start (and the run on opening): the story, one molecule after another. */
/** Follow one molecule: one C₇₀ leaves the oven and is followed to its click, then the run stops. Molecules that G2 stops before it
 *  are recorded without a click, as in every run. */
function sendOne() {
  if (S.mode === 'batch' && S.queue > 0) return;
  S.oneShot = true; S.wasOne = true; S.queue = Infinity; S.mode = 'story'; S.instant = false; setPlaying(true);
  caption('One molecule: watch its wave pass the gratings, any gas molecule that strikes it, and its single click.', 'sec-kicks');
}
function runStory() { S.oneShot = false; S.wasOne = false; if (S.queue <= 0 || S.mode !== 'batch') { S.queue = Infinity; S.mode = 'story'; } S.instant = false; setPlaying(true); }
const flightSeconds = () => FLIGHT_SECONDS_1X / S.speed;
/** The vacuum twin's click (same start, quantile and G2 draw, no kicks) and the fringe shift the kicks wrote, Δx = Σ (q/k) L g(s). */
function twinOf(e, dr) {
  const t = history(S.setup, dr, { det: S.prm.det, kicks: [] }), k = 2 * Math.PI * dr.v / (S.setup.v * S.setup.lam);
  e.twin = t.hit; e.dx = dr.q.reduce((a, q, j) => a + q / k * S.setup.L * 1e6 * gPath(dr.times[j]), 0);
}
function emitOne() {
  // the click comes from the same computation as in the worker (bit for bit); the frames are only for drawing
  const index = S.record.next, dr = draws(S.setup, S.seed, index, S.nfun, S.prm.dv), h = history(S.setup, dr, { det: S.prm.det }), hf = history(S.setup, dr, { det: S.prm.det, nf: NF, keep: true });
  const e = S.record.add(h, { tEmit: S.time, flight: flightSeconds(), view: S.view });
  e.shift = h.shift; twinOf(e, dr);
  const F = { e, dr, rho: hf.frames.rho, X: hf.frames.X, flight: new Flight(S.setup, dr, { det: S.prm.det }), trail: [], dep: -1 };
  if (S.view === 'pilot') { const tw = history(S.setup, dr, { nf: NF, keep: true, kicks: [] }); F.twinX = tw.frames.X; F.twinAlive = tw.alive; F.twinXg = tw.Xg; }
  S.flights.set(e.id, F);
  S.queue--;
  if ((!S.focus || S.focus.landed || !S.flights.has(S.focus.id)) && (goodFocus(F) || S.queue <= 0)) setFocus(e, dr);
}
/** The molecule in view is chosen among those that leave G1 near the axis (|X| < 0.4 w) and whose path stays inside the window
 *  (|X| < 0.85 w; up to G2 if G2 stops it), so its wave and trajectory are on the stage; the last molecule of a run is taken in
 *  any case. The choice only decides what is drawn: every molecule's click is the same. A click can select any particle. */
const goodFocus = F => Math.abs(F.X[0] + F.e.shift) < 0.4 * S.setup.visWindow() && insideWindow(F);
function insideWindow(F) {
  const w = 0.85 * S.setup.visWindow(), n = F.e.alive ? F.X.length : (F.X.length >> 1) + 1;
  for (let f = 0; f < n; f++) if (!(Math.abs(F.X[f] + F.e.shift) < w)) return false;
  return true;
}
function setFocus(e, dr) { S.focus = e; S.lastFocusS = 0; S.collapse = null; requestReduced(e, dr); }
function noteCount() { const h = S.countHistory, n = S.record.detected; if (!h.length || h.at(-1)[1] !== n) { if (h.length && S.time - h.at(-1)[0] < 0.05) h.at(-1)[1] = n; else h.push([S.time, n]); } }
function advance(dt) {
  S.warp = S.playing && S.slowMo ? storyWarp(S.story) : 1; const dtw = dt * S.warp;   // 2.3.0: steady time unless Display → Slow motion. Slow motion: the molecule in view and the gas slow together (the run's clock does not)
  if (S.playing) S.gas.step(dtw * S.speed, ...gasRegion());   // the gas flows while the app runs and stands still when it is stopped; Core → Show gas fades it
  for (const ev of S.events) ev.age += dt; S.events = S.events.filter(ev => ev.age < (ev.kind === 'branches' ? 2.5 : 1.8));
  if (S.collapse && S.time - S.collapse.t0 > 0.9) S.collapse = null;
  if (!S.playing) return;
  S.time += dt;
  if (S.instant && S.queue > 0) {
    if (!S.pending) { const n = Math.min(S.queue, 1000); S.pending = n; S.queue -= n; sim.postMessage({ id: S.batchId, params: S.prm, seed: S.seed, first: S.record.next, count: n, extra: true }); }
    return;
  }
  if (S.instant && S.pending) return;
  if (S.instant) S.instant = false;
  if (S.mode === 'story') { if (S.queue > 0 && ![...S.flights.values()].some(F => F.story)) emitStory(); }
  else if (S.queue > 0) {
    const seeking = !Number.isFinite(S.queue) && !(S.focus && S.flights.has(S.focus.id));   // no molecule in view yet: the next one sooner
    const interval = (Number.isFinite(S.queue) && S.queue > 3 ? 0.35 : seeking ? 0.8 : 3.2) / S.speed;
    S.emitAcc = Math.min(S.emitAcc + dt / interval, 4);
    if (!S.flights.size && S.emitAcc < 1) S.emitAcc = 1;
    while (S.emitAcc >= 1 && S.queue > 0 && S.flights.size < 40 && !S.pending) { emitOne(); S.emitAcc -= 1; }
  }
  if (S.bgQueue > 0 && !S.instant) {
    // the molecules of this Send that are not drawn: a chunk every half second (no emission while a chunk is out, so the indices stay in order)
    S.bgAcc = (S.bgAcc ?? 0) + dt * S.speed;
    if (!S.pending && S.bgAcc >= 0.5) { S.bgAcc = 0; const n = Math.min(S.bgQueue, S.bgChunk || 20); S.pending = n; S.bgQueue -= n; sim.postMessage({ id: S.batchId, params: S.prm, seed: S.seed, first: S.record.next, count: n, extra: true }); }
  }
  const w = S.setup.visWindow();
  for (const [id, F] of S.flights) {   // every molecule in flight: its particle moves; on landing its wave deposits into the carpet
    if (F.story) { if (advanceStory(F, dtw * S.speed)) { S.flights.delete(id); if (S.story === F.story) { S.keptStory = F.story; S.story = null; } } continue; }   // 2.11.1: the finished flight stays on the stage (keptStory) until the next molecule or a change
    const p = Math.min(1, (S.time - F.e.tEmit) / F.e.flight), fNow = p >= 1 ? NF : -1;   // its wave joins the carpet when it lands (the molecule in view is drawn up to its front)
    while (F.dep < fNow) { F.dep++; if (F.rho[F.dep]) { S.carpet.deposit(S.setup, F.dep, F.rho[F.dep], F.e.shift, w); (F.e.ncol ? S.carpetK1 : S.carpetK0).deposit(S.setup, F.dep, F.rho[F.dep], F.e.shift, w); } }
    const X = F.flight.advanceTo(p), tr = F.trail, n = tr.length, sp = F.flight.passed && !F.flight.alive ? 0.5 : p;   // a particle stopped by G2 stays on the bar
    if (!n) F.x0 = X + F.e.shift;   // about 500 points per flight; the last one is the current position
    if (n > 1 && sp - tr[n - 2][0] < 1 / 500 && p < 1) tr[n - 1] = [sp, X + F.e.shift]; else if (!n || sp > tr[n - 1][0] || p >= 1) tr.push([sp, X + F.e.shift]);
    if (p >= 1) {
      S.flights.delete(id);
      if (!F.e.ghost) { S.record.land(F.e, F.e.tEmit + F.e.flight); noteCount(); S.carpet.count++; } else F.e.landed = true;
      if (S.view === 'mw' && F.e.alive && Number.isFinite(F.e.hit)) {   // Many Worlds: every screen bin becomes a branch (one flash at a time)
        const T = treeModel(), w = S.setup.visWindow(), K = S.treeBins;
        S.events = S.events.filter(ev => ev.kind !== 'branches');
        S.events.push({ kind: 'branches', age: 0, weights: T.marginal(), hit: Math.floor((F.e.hit + w) / (2 * w) * K) });
      }
      S.trails.push({ trail: F.trail, ncol: F.e.ncol, X: F.trail.at(-1)[1], alive: F.e.alive, open: openingOf(F), x0: F.x0 }); if (S.trails.length > 60) S.trails.shift();
      if (F.e === S.focus && S.view === 'orthodox' && F.e.alive) S.collapse = { t0: S.time };
      if (F.e === S.focus) { const all = [...S.flights.values()], next = all.reverse().find(goodFocus) ?? (S.queue <= 0 ? all[0] : null); if (next) setFocus(next.e, next.dr); }
    }
  }
  focusEvents();
  if (S.queue <= 0 && !S.flights.size && !S.pending && !(S.bgQueue > 0)) {
    // 2.5.2: Repeat is the template's ↻ button beside Start and Reset: after a single molecule the next one is sent, until Stop or ↻ is switched off
    if (S.wasOne && S.mode === 'story' && $('sharedControls')?.getAttribute('auto-run') === 'true') sendOne();
    else {
    const off = (S.offView ?? []).splice(0); for (const e of off) S.record.land(e, S.time); if (off.length) noteCount();   // recorded molecules that were not shown land now
    if (S.mode === 'story' && S.unshown) caption(S.unshown === 'stopped' ? `G2 stopped this molecule, as it stops ${pct(1 - S.pred.transmission_G2)} of them: it is recorded, but there is no click and no flight to follow. Send another, or press Start for one molecule after another.` : 'This molecule entered too near the edge of the drawn window to follow; its click is recorded. Send another, or press Start for one molecule after another.', 'sec-stage');
    else if (S.mode === 'batch' || S.instant === false && S.mode) caption('Done. Send another molecule, or add molecules to the statistics.', 'sec-stage'); S.queue = 0; setPlaying(false); S.mode = null; noteRun(); } }
}
/** A collision of the molecule in view has just happened: what each view draws there (illustrative). On the simulation clock. */
function focusEvents() {
  const F = S.focus && S.flights.get(S.focus.id); if (!F) return;
  const s = Math.min(1, (S.time - F.e.tEmit) / F.e.flight);
  for (const t of F.dr.times) if (t > S.lastFocusS && t <= s) {
    const u = t * NF, i = Math.min(NF - 1, Math.floor(u)), X = F.X[i] + (F.X[i + 1] - F.X[i]) * (u - i) + F.e.shift, xi = pathSeparation(S.setup.d, S.setup.v, S.setup.L, S.setup.mass) * gPath(t);
    S.events.push(S.view === 'pilot' ? { kind: 'atom', s: t, X, dx: rnd() - 0.5, dy: rnd() < 0.5 ? -1 : 1, age: 0 } : { kind: 'wavelets', s: t, X, sep: xi, age: 0 });
  }
  S.lastFocusS = s;
}


// ------------------------------------------------------------------ the story: one molecule at a time, from its computed wave
const STORY_SECONDS = 9;      // G1 → G3 plane at 1×; the clock slows near G1, at G2, before the screen and at the molecule's collisions
const LANDED_SECONDS = 1.8;   // the wave fades and the click stays, then the next molecule leaves the oven
/** Slow motion: the clock's rate (≤ 1) near G1, G2, the screen and each collision of the molecule in view. */
/** 2.11.0: slow motion only after a hit, so that the gas molecule that struck can be seen leaving: time runs at 0.3× at the hit and is
 *  back to normal 0.05 of the flight later. Nothing slows before a hit (that would announce it) or at the gratings (2.3.0: steady time). */
function storyWarp(st) {
  if (!st || st.phase === 'landed') return 1;
  let k = 1; for (const c of st.mol.collisions) { const a = (st.s - c.s) / 0.05; if (a >= 0 && a < 1) k = Math.min(k, 0.3 + 0.7 * a * a); }
  return k;
}
/** A molecule that G2 stops leaves no click: it is recorded at once (its outcome is in the record like every other). One whose path
 *  leaves the window lands together with the next molecule shown, and the sentence at the landing says so. The choice of the
 *  molecule shown never changes a click. */
function emitStory() {
  const w = S.setup.visWindow();
  for (let tries = 0; tries < 80 && S.queue > 0; tries++) {
    const index = S.record.next, drP = draws(S.setup, S.seed, index, S.nfun, S.prm.dv);
    let live = false; const showStops = !!$('showStops')?.checked;
    if (liveGas()) {
      // 2.5.0: whether a molecule is shown depends only on where it starts (its flight without gas), never on its collisions. A molecule
      // that is shown gets its collisions from the gas on the stage; one that is not shown gets them from the collision rate, as in a Send.
      const dr0 = { ...drP, times: [], q: [] }, h0 = history(S.setup, dr0, { det: S.prm.det }), f0 = history(S.setup, dr0, { nf: 24, keep: true }).frames.X;
      const w0 = S.setup.visWindow(), inView = Math.abs(h0.shift) <= 0.7 * w0 && Array.from(f0).every(X => Math.abs(X + h0.shift) < 0.95 * w0);
      // 2.5.1: molecules that G2 would stop without gas are shown only if Core → "Show molecules that G2 stops" is ticked. The choice uses
      // the no-gas flight only, so it does not bias the collisions; a shown molecule can still be stopped if a collision moves it onto a bar.
      live = true;
      // 2.7.0: one molecule sent, one molecule counted. A candidate that is not followed (G2 would stop it and the box is unticked, or it
      // enters near the window's edge) is passed over without a trace: no hidden clicks, no hidden stops. The choice still uses the no-gas
      // flight only, so the fringes of the followed molecules are not biased.
      // 2.8.0: no molecule is chosen by its no-gas fate any more. Unless "Show molecules that G2 stops" is ticked, each candidate is looked
      // ahead to G2 with its collisions (rehearse) and the first that passes is shown; the ones G2 stops are passed over without a trace.
      const plan = inView && !showStops ? rehearse(dr0, h0.shift) : null;
      if (!inView || (!showStops && !plan)) { S.record.next = index + 1; S.unshown = null; continue; }
      {
        const e = S.record.add(h0, { tEmit: S.time, flight: 0, view: S.view }); e.shift = h0.shift; twinOf(e, dr0);
        (S.liveKicks ??= new Map()).set(index, dr0);
        if (Number.isFinite(S.queue)) S.queue--;
        S.unshown = null; if (S.oneShot) { S.oneShot = false; S.queue = 0; }
        startStory(e, dr0, { stopped: !h0.alive, live: true, plan });
        return true;
      }
    }
    const dr = drP, h = history(S.setup, dr, { det: S.prm.det });
    {   // 2.7.0: the same rule without live gas (no gas, or gas at true speeds)
      const w1 = S.setup.visWindow(), near = Math.abs(h.shift) <= 0.7 * w1;
      const shown = h.alive ? near && history(S.setup, dr, { nf: 24, keep: true }).frames.X.every(X => Math.abs(X + h.shift) < 0.95 * w1) : showStops && near;
      if (!shown) { S.record.next = index + 1; S.unshown = null; continue; }
    }
    const e = S.record.add(h, { tEmit: S.time, flight: 0, view: S.view }); e.shift = h.shift; twinOf(e, dr);
    const single = S.oneShot || (S.mode === 'story' && Number.isFinite(S.queue));   // one molecule asked for: it is shown whatever happens to it
    if (Number.isFinite(S.queue)) S.queue--;
    if (!h.alive) { S.unshown = null; if (S.oneShot) { S.oneShot = false; S.queue = 0; } startStory(e, dr, { stopped: true }); return true; }   // 2.2.2: followed to the G2 bar that stops it
    if (!h.alive) { S.stopped++; S.record.land(e, S.time); noteCount(); S.unshown = 'stopped'; continue; }   // stopped by G2: no click
    const hf = history(S.setup, dr, { nf: 24, keep: true }), w = S.setup.visWindow();
    if (live || Math.abs(h.shift) > 0.7 * w || !hf.frames.X.every(X => Math.abs(X + h.shift) < 0.95 * w)) { (S.offView ??= []).push(e); S.unshown = 'edge'; continue; }   // it enters near the window's edge, or its path leaves the window: it lands with the next molecule shown
    S.unshown = null; if (S.oneShot) { S.oneShot = false; S.queue = 0; } startStory(e, dr);   // Follow one molecule: this is the one
    return true;
  }
  return false;
}
/** 2.14.1: the screen's resolution, one for every view: the bins of the screen panel. Many Worlds branches at the screen are the
 *  outcomes the screen tells apart, so its branches use the same bins (they used a fixed 16). */
const screenBins = () => Math.max(8, Number(S.bins) || 100);
/** Where a followed molecule starts, in flight units (negative: the approach from the oven to G1). */
function storyStart() { return geom ? -(geom.g1X - geom.sourceX - 14) / (geom.g3X - geom.g1X) : -0.08; }
/** Everything the stage needs for the molecule `dr` with the collisions it has had so far (dr.times, dr.q). */
function buildStory(e, dr, { replay = false, stopped = false } = {}, dirs = null) {
  const mol = storyMolecule(S.setup, dr, { seed: S.seed, ell: S.setup.ell, cloud: 120, siblings: true });
  const w = S.setup.visWindow(), Wf = geom ? geom.g3X - geom.g1X : 800, hf = history(S.setup, dr, { det: S.prm.det, nf: NF, keep: true });
  const sStart = storyStart();
  const colX = mol.collisions.map(c => atS(mol.track.X, c.s) + e.shift);
  const atomDir = dirs ?? mol.collisions.map((c, j) => { const a = 2 * Math.PI * uniform(S.seed, dr.index, 9000 + j); return [Math.cos(a), Math.sin(a)]; });
  const gasOn = S.prm.gas !== 'none';
  const st = { mol, e, dr, s: sStart, sStart, phase: 'approach', tLanded: 0, stopped, colX, atomDir, atomSpeed: gasOn ? vThermal(S.prm.gas, S.prm.T) / dr.v : 4.8, seen: 0, g2seen: false, replay,
    wake: carpetImage(S.setup, mol.wave, e.shift, w), sibWakes: mol.siblings.map(b => ({ s: b.s, img: carpetImage(S.setup, b.wave, e.shift, w, 220, { from: b.s }) })),
    incoming: { c: dr.u + e.shift, sig: S.setup.src_sigma }, model: branchingModel(S.setup, S.pred, dr.nbar ?? S.pred.nbar, { T: mol.g2pass, bins: screenBins() }) };
  const F = { e, dr, story: st, rho: hf.frames.rho, X: hf.frames.X, flight: new Flight(S.setup, dr, { det: S.prm.det }), trail: [], dep: NF + 1 };
  return [st, F];
}
/** 2.5.0: with `live`, the molecule starts with no collisions; a collision happens when a gas molecule on the stage reaches it
 *  (liveStrikes). Nothing about its collisions is decided beforehand. Without `live` (replays; gas at true speeds, where no gas
 *  molecule is seen arriving) its collisions are the ones in dr. */
function startStory(e, dr, { replay = false, stopped = false, live = false, plan = null } = {}) {
  const [st, F] = buildStory(e, dr, { replay, stopped });
  st.live = live; st.plan = plan; st.fresh = !!plan; S.keptStory = null; if (!replay) S.beamOn = false; st.steer = []; st.atomSpeeds = []; S.gas.hidden = new Set();
  if (replay) e.ghost = true;
  S.flights.set(e.id, F); S.story = st;
  setFocus(e, dr);
  st.first = S.storyCount === 0;   // the run's first molecule goes slowly (js/ui/pace.js)
  if (!S.storyCount++) captionHold('C₇₀ molecules (cages of 70 carbon atoms, 1 nm wide) fly one at a time from the oven through three gratings to the screen.' + (S.gas.n > 0 && S.prm.gas !== 'none' ? ' The small dots: ' + G(true) + '.' : ''), 'sec-paper', 4);
}
/** One plain sentence at the moment it applies, with a link to the paragraph of the Physics page that explains it. */
function caption(text, sec) { S.captionUntil = -Infinity; S.captionNext = null; S.heldQ = []; captionNow(text, sec); }   // a user's action speaks at once
/** Short sentences in order, each held for its reading time (empty ones skipped). A story event's sentences replace those of an
 *  earlier event still waiting; a {text} item (a hint) keeps its place; user = a user's action, which speaks at once. */
function captionSeqAll(list, sec, user = false) {
  const items = list.filter(Boolean).flatMap(it => { const keep = typeof it === 'object'; return packCaption(keep ? it.text : it).map(t => ({ text: t, sec, hold: readTime(t), ev: !keep, at: S.time })); });
  if (!items.length) return;
  if (user) { S.captionNext = null; S.heldQ = []; S.captionUntil = -Infinity; }
  S.heldQ = (S.heldQ ?? []).filter(h => !h.ev); S.captionNext = null;
  if (S.time < S.captionUntil && !S.holdEv) { S.heldQ.push(...items); return; }   // a held hint or note keeps its place; an earlier event's sentence gives way
  S.captionUntil = -Infinity; const [f, ...rest] = items; captionNow(f.text, sec); S.capRest = [];
  if (rest.length) { S.captionUntil = S.time + f.hold; S.heldQ.unshift(...rest); S.holdEv = f.ev; }
}
/** A sentence that must be read (hold, s of the run clock) keeps its place; sentences meanwhile wait, the latest shown when it ends. */
function captionHold(text, sec, hold) {   // held sentences queue in turn
  if (S.time < S.captionUntil) { (S.heldQ ??= []).push({ text, sec, hold }); return; }
  captionNow(text, sec); S.captionUntil = S.time + hold; S.holdEv = false;
  if (S.capRest?.length) { S.captionUntil = S.time + readTime(S.caption.text); (S.heldQ ??= []).unshift(...S.capRest.map(r => ({ ...r, hold: Math.max(hold, readTime(r.text)) }))); S.capRest = []; }
}
function captionFlush() {
  if (S.time < S.captionUntil) return;
  while (S.heldQ?.length && S.heldQ[0].ev && S.time - S.heldQ[0].at > 2.5) S.heldQ.shift();   // a story event's sentence that waited too long is stale: dropped, so the words never lag the picture
  const h = S.heldQ?.shift(); if (h) { captionNow(h.text, h.sec); S.captionUntil = S.time + h.hold; S.holdEv = !!h.ev; return; }
  if (S.captionNext) { const n = S.captionNext; S.captionNext = null; captionNow(n.text, n.sec); return; }
  if (S.capRest?.length && S.time >= S.capRestAt) { const n = S.capRest.shift(); showCaption(n.text, n.sec); S.capRestAt = S.time + readTime(n.text); }
}
/** A caption longer than the box under the stage is shown in pieces of whole sentences, one after another (never cut); a new caption
 *  replaces the pieces still waiting. */
function captionNow(text, sec) {
  if (S.time < S.captionUntil) { S.captionNext = { text, sec }; return; }
  const [first, ...rest] = packCaption(text);
  S.capRest = rest.map(t => ({ text: t, sec })); S.capRestAt = S.time + readTime(first); showCaption(first, sec);
}
function showCaption(text, sec) {
  S.caption = { text, sec, t: performance.now() }; const el = $('eventText'); if (!el || S.renderMode) return;
  el.textContent = text; el.dataset.sec = sec || ''; el.classList.remove('fresh'); void el.offsetWidth; el.classList.add('fresh');
  const box = $('stageStatus'); if (box.scrollHeight > box.clientHeight + 1) (S.capOverflow ??= []).push(text);   // a caption taller than its box is logged here
}
const readTime = t => Math.min(5, Math.max(1.8, 0.24 * t.split(' ').length));   // s of the run clock
let measureCtx = null;
/** Lines of text wrapped at width w (the first line indent px shorter), as the box under the stage wraps them. */
function wrapText(text, w, font, indent = 0) {
  measureCtx ??= document.createElement('canvas').getContext('2d'); measureCtx.font = font;
  const out = []; let line = '', avail = w - indent;
  for (const wd of text.split(' ')) { const t = line ? line + ' ' + wd : wd; if (measureCtx.measureText(t).width > avail && line) { out.push(line); line = wd; avail = w; } else line = t; }
  if (line) out.push(line); return out;
}
const realLines = st => wrapText(REAL[S.view].join(' '), st.w - 10, st.bold).length;
function packCaption(text) {
  const st = geom?.status; if (!st || !text) return [text];
  const L = Math.max(1, st.lines - realLines(st)), fits = t => wrapText(t, st.w - 10, st.font, 24).length <= L, pieces = [];
  let cur = '';
  for (const sn of text.split(/(?<=[.!?]\)?)\s+(?=[A-Z(])/)) {
    const t = cur ? cur + ' ' + sn : sn;
    if (fits(t)) { cur = t; continue; }
    if (cur) pieces.push(cur);
    cur = sn; if (!fits(sn)) (S.capOverflow ??= []).push(sn);
  }
  if (cur) pieces.push(cur);
  return pieces.length ? pieces : [text];
}
/** 2.5.0: the click record of molecules whose collisions came from the gas on the stage: number → { times, q }. Everything that
 *  recomputes a molecule from its number (replay, plots) takes its collisions from here. */
function drawsOf(index) {
  const dr = draws(S.setup, S.seed, index, S.nfun, S.prm.dv), k = S.liveKicks?.get(index);
  if (k) { dr.times = k.times.slice(); dr.q = k.q.slice(); }
  return dr;
}
const liveGas = () => S.prm.gas !== 'none' && S.gas.n > 0 && !S.gas.trueSpeeds && S.nfun(S.setup.v) > 0;
/** A hit recorded with the shift the molecule is drawn with; one that leaves the counted screen at one edge is counted at the other. */
function wrapHit(x) { const w = S.setup.visWindow(), P = Math.max(1, Math.round(2 * w / S.setup.d)) * S.setup.d; while (x >= w) x -= P; while (x < -w) x += P; return x; }
/**
 * 2.8.0: look ahead. The molecule's flight from G1 to G2 is computed before it is shown, through the gas exactly as it is on the stage
 * now: the gas molecules fly on straight lines, so where each will be is known, and the same rule as liveStrikes decides which strike.
 * Returns the strikes before G2, [{ s, i }] (flight position, number of the gas molecule), if the molecule then passes G2; null if G2
 * stops it. The app shows molecules that pass, as the detector of the experiment only ever sees those: post-selection on what
 * happened, collisions included. Nothing is steered: when the flight is shown, the same gas molecules arrive at the same moments.
 */
function rehearse(dr0, shift) {
  const G0 = S.gas, [GW, GH] = gasRegion(), w = S.setup.visWindow(), nbar = S.nfun(dr0.v), n = G0.n, NFR = 48;
  const dr = { ...dr0, times: [], q: [] }, plan = [], skip = new Set();
  let Xf = history(S.setup, dr, { nf: NFR, keep: true }).frames.X;
  const X = sv => { const u = Math.max(0, Math.min(1, sv)) * NFR, k = Math.min(NFR - 1, Math.floor(u)); return Xf[k] + (Xf[k + 1] - Xf[k]) * (u - k) + shift; };
  const tmp = { n, x: new Float32Array(n), y: new Float32Array(n), vx: G0.vx, vy: G0.vy }, wrap = v => ((v % 1) + 1) % 1;
  const tApproach = -storyStart() * STORY_SECONDS, ds = (1 / 20) / STORY_SECONDS, pvx = GW / STORY_SECONDS;
  for (let s0 = 0; s0 < 0.5 - 1e-12;) {
    const s1 = Math.min(0.5, s0 + ds), h = (s1 - s0) * STORY_SECONDS, tau = tApproach + s1 * STORY_SECONDS;
    for (let i = 0; i < n; i++) { tmp.x[i] = wrap(G0.x[i] + G0.vx[i] * tau / GW); tmp.y[i] = wrap(G0.y[i] + G0.vy[i] * tau / GH); }
    const px0 = s0 * GW, py0 = (0.5 - X(s0) / (2 * w)) * GH, pvy = ((0.5 - X(s1) / (2 * w)) * GH - py0) / h;
    const R = captureRadius(tmp, GW, GH, pvx, pvy, nbar, STORY_SECONDS);
    for (const [t, i] of sweep(tmp, GW, GH, h, px0, py0, pvx, pvy, R, skip)) {
      const j = dr.times.length, q = Math.abs(normal(S.seed, dr.index, 300 + 2 * j)) / (2 * S.setup.ell) * (G0.vy[i] < 0 ? 1 : -1);
      dr.times.push(Math.max(s0 + t / STORY_SECONDS, dr.times.at(-1) ?? 0)); dr.q.push(q); plan.push({ s: dr.times.at(-1), i, n }); skip.add(i);
      Xf = history(S.setup, dr, { nf: NFR, keep: true }).frames.X;
    }
    s0 = s1;
  }
  return history(S.setup, dr, { det: S.prm.det }).alive ? plan : null;
}
/**
 * The gas on the stage makes the collisions of the molecule in view. Over this step every drawn gas molecule and the molecule's place
 * (its Pilot Wave position, a |ψ|² sample: where the wave is dense in the other views) move on straight lines; a gas molecule that
 * passes within the capture distance R strikes. R is set from the gas as drawn so that the mean number of strikes per flight is the
 * model's n̄ for this molecule's speed: rate = (2R / area) Σ_i |v_i − v_molecule|, n̄ = rate × flight time. R is far larger, relative to
 * the stage, than a real collision distance (the stage's height is magnified, and only a thin layer of the gas is drawn).
 */
function liveStrikes(F, dtSim) {
  const st = F.story, G0 = S.gas, [GW, GH] = gasRegion(), w = S.setup.visWindow(), nbar = S.nfun(st.dr.v);
  if (!(G0.n > 0) || G0.trueSpeeds || !(nbar > 0)) return;
  // 2.8.0: before G2 the strikes of a molecule that was looked ahead (rehearse) happen at the moments computed there; live detection
  // takes over from G2 on. If the gas has been changed since (another pressure, gas or layer), the plan is dropped and all is live.
  if (st.plan && st.plan.some(p => p.n !== G0.n)) st.plan = null;
  if (st.plan) { const sEnd = st.s + dtSim / STORY_SECONDS; while (st.plan.length && st.plan[0].s <= sEnd) { const p = st.plan.shift();
    // how far (px) the gas molecule is from the molecule when its planned strike is shown (a check that the shown flight is the computed one)
    { const [GW1, GH1] = gasRegion(), back = (sEnd - p.s) * STORY_SECONDS, Xp = atS(st.mol.track.X, p.s) + st.e.shift;   // the gas has already made this step: wind it back to the moment of the strike
      const near = (v, P) => v - P * Math.round(v / P);   // the stage's edges are periodic for the gas
      S.planMiss = Math.max(S.planMiss ?? 0, Math.hypot(near(G0.x[p.i] * GW1 - G0.vx[p.i] * back - p.s * GW1, GW1), near(G0.y[p.i] * GH1 - G0.vy[p.i] * back - (0.5 - Xp / (2 * S.setup.visWindow())) * GH1, GH1))); }
    strikeStory(F, p.i, p.s); } }
  const s0 = Math.max(st.plan ? 0.5 : 0, st.s), s1 = Math.min(1, st.s + dtSim / STORY_SECONDS), dt = (s1 - s0) * STORY_SECONDS; if (!(dt > 0)) return;
  const X = s => (!st.mol.track.alive && s >= 0.5 ? st.mol.track.Xg : atS(st.mol.track.X, s)) + st.e.shift;
  const px0 = s0 * GW, py0 = (0.5 - X(s0) / (2 * w)) * GH, pvx = GW / STORY_SECONDS, pvy = ((0.5 - X(s1) / (2 * w)) * GH - py0) / dt;
  const R = captureRadius(G0, GW, GH, pvx, pvy, nbar, STORY_SECONDS); st.R = R;
  const hits = sweep(G0, GW, GH, dt, px0, py0, pvx, pvy, R, G0.hidden);
  for (const [t, i] of hits) strikeStory(F, i, Math.min(1, s0 + t / STORY_SECONDS));
}
/** A gas molecule (number i of the drawn gas) strikes the molecule in view now: the kick's size is drawn from the model's kick
 *  distribution and its direction is the gas molecule's; the wave, the path and the click are computed again from here on. */
function strikeStory(F, i, sNow) {
  const st = F.story, dr = st.dr, e = F.e, G0 = S.gas, [GW] = gasRegion(), j = dr.times.length;
  const t0 = performance.now();
  const vx = G0.vx[i], vy = G0.vy[i], sp = Math.hypot(vx, vy) || 1;
  const q = Math.abs(normal(S.seed, dr.index, 300 + 2 * j)) / (2 * S.setup.ell) * (vy < 0 ? 1 : -1);   // screen y runs down, x of the model up
  dr.times.push(Math.max(sNow, dr.times.at(-1) ?? 0)); dr.q.push(q);
  const h = history(S.setup, dr, { det: S.prm.det });
  e.alive = h.alive; e.ncol = h.ncol; e.hit = h.alive ? wrapHit(h.hit - h.shift + e.shift) : null; twinOf(e, dr);
  const [st2, F2] = buildStory(e, dr, { replay: st.replay, stopped: !h.alive }, [...st.atomDir, [vx / sp, vy / sp]]);
  for (const k of ['s', 'sStart', 'phase', 'tLanded', 'seen', 'g2seen', 'first', 'atG2', 'live', 'steer', 'atomSpeeds', 'R', 'plan']) st2[k] = st[k];
  st2.steer.push(i); st2.atomSpeeds.push(sp * STORY_SECONDS / GW); G0.hidden.add(i);
  for (const k of Object.keys(st)) if (!(k in st2)) delete st[k];
  Object.assign(st, st2);
  F2.flight.advanceTo(Math.max(0, st.s)); F2.trail = F.trail; F2.story = st; Object.assign(F, F2);
  S.strikeMs = performance.now() - t0;
}
function advanceStory(F, dtSim) {
  const st = F.story, prev = st.s;
  // 2.8.0: a molecule is emitted after the gas has made this frame's step, so its own clock starts with the next frame: the gas and the
  // molecule then keep the same time, which the look-ahead (rehearse) relies on
  if (st.fresh) { st.fresh = false; return false; }
  if (st.live && st.phase !== 'landed' && prev < 1 && dtSim > 0) liveStrikes(F, dtSim);
  const mol = st.mol;
  // 2.11.1: what happens to the molecule in view speaks at once: its sentence replaces a hint or an earlier event's sentences that are
  // still showing or waiting (captions used to run seconds behind the flight). A batch's sentence stays while it flies.
  const now = () => { S.captionUntil = -Infinity; S.captionNext = null; S.heldQ = []; S.capRest = []; };
  const caption = (t, sec) => { if (!(S.mode === 'batch' && S.flights.size > 1)) { now(); captionNow(t, sec); } };
  const captionSeq = (l, sec) => { if (!(S.mode === 'batch' && S.flights.size > 1)) { now(); captionSeqAll(l, sec); } };
  if (st.phase === 'landed') { st.tLanded += dtSim; return st.tLanded >= LANDED_SECONDS; }
  st.s = Math.min(1, st.s + dtSim / (STORY_SECONDS) );
  if (st.s >= 0 && st.phase === 'approach') { st.phase = 'flight'; caption('G1: the molecule enters one narrow slit, so its wave spreads over several G2 slits.', 'sec-broad'); }
  const s = Math.max(0, st.s);
  F.flight.advanceTo(s);
  const X = F.flight.X + F.e.shift, tr = F.trail;
  if (st.s >= 0) { if (!tr.length || s - tr.at(-1)[0] >= 1 / 400 || st.s >= 1) tr.push([F.flight.passed && !F.flight.alive ? 0.5 : s, X]); }
  while (st.seen < mol.collisions.length && mol.collisions[st.seen].s <= st.s) {
    // 2.9.0: plain words (ten of ten reviewers could not read "unread collisions", "gas record", "records the path"). The overlap of
    // the recoils and the note on the kick's size are for Standard and Expert; the first hit of a molecule says "A", later ones "Another".
    const c = mol.collisions[st.seen++], first = !S.kickNoted, basic = (document.body.dataset.qonticLevel ?? 'basic') === 'basic'; S.kickNoted = true;
    const ov = basic ? null : (c.eta < 0.005 ? 'The two recoils do not overlap: the gas molecule\'s flight tells the two paths apart fully. This molecule adds no fringes; those no ' + G() + ' struck still do.' : c.eta > 0.9 ? `The two recoils overlap ${pct(c.eta)}: the flight of the ${G()} tells almost nothing.` : `The two recoils overlap ${pct(c.eta)}: the flight of the ${G()} tells the paths apart in part.`) + (S.slowMo ? ' (Slow motion.)' : '');   // η, the overlap of the atom's recoil states for the two paths
    const soft = first && !basic ? { text: 'The kick is drawn 30–50 times softer than a real one, so that it moves the wave visibly in this 10 µm window.' } : null;
    const rec = (st.seen === 1 ? 'A ' : 'Another ') + G() + ' strikes: ';   // one sentence per view, so that it is read before the next event speaks
    const mixNote = S.view === 'orthodox' && S.colorMode !== 'crests' && !S.mixNoted++ ? { text: `Grey: a mixture has no single phase, so ${S.colorMode === 'phase' ? 'phase as hue' : 'the interference colouring'} has nothing to show on it.` } : null;
    const per = S.view === 'orthodox' ? 'its kick shifts this molecule\'s fringes by an amount nobody measures.' : S.view === 'pilot' ? 'its kick tilts the wave, and the particle bends with it.' : 'the wave gets a branch for each way the ' + G() + ' can fly off, each with its own shift of the fringes. We follow one.';
    captionSeq([rec + per, mixNote, ov, soft], 'sec-stage-gas');
  }
  if (st.stopped && st.s >= 0.5) {   // G2 absorbs it on a bar: the flight ends here, with no click
    st.s = 0.5; st.g2seen = true; st.phase = 'landed'; st.tLanded = -2.2; st.atG2 = true;   // the mark stays a little longer than a click's fade
    S.stopped++; if (!F.e.ghost) { S.record.land(F.e, S.time); noteCount(); }
    const share = pct(1 - S.pred.transmission_G2);
    captionSeq([S.view === 'pilot' ? `The particle reaches G2 at a bar and sticks to it (the red mark). No click. G2 stops ${share} of the molecules this way.`
      : S.view === 'mw' ? `In the branch we follow, a G2 bar absorbs the molecule (the red mark): no click. The branches in which it passes carry ${pct(S.pred.transmission_G2)} of the weight.`
      : `G2 absorbs the molecule on a bar (the red mark): the formalism gives ${share} for this outcome. No click on the screen.`,
      'Send another molecule to see one pass.'], 'sec-apparatus');
    return false;
  }
  if (!st.g2seen && prev < 0.5 && st.s >= 0.5) { st.g2seen = true; caption(($('showStops')?.checked ? `G2 stops ${pct(1 - S.pred.transmission_G2)} of molecules. ` : '') + (S.view === 'pilot' ? 'The wave passes several slits and its parts overlap into fringes. The particle goes through one slit, guided by the whole wave.' : mol.collisions.some(c => c.s < 0.5 && c.eta < 0.2) ? 'This one\'s wave passes several slits. A gas molecule has already struck it, so its fringes will be shifted.' : 'This one\'s wave passes several slits at once; the parts overlap and make fringes.'), 'sec-g2'); }
  if (st.s >= 1) {
    st.phase = 'landed'; st.tLanded = 0;
    { const w0 = S.setup.visWindow(), K = screenBins(), hb = Math.min(K - 1, Math.max(0, Math.floor((F.e.hit + w0) / (2 * w0) * K))); (S.mwHist ??= []).push({ id: F.e.id, model: st.model, fol: followedPath(st.model, mol.collisions, 1, mol.track.alive, mol.track.alive ? hb : null) }); if (S.mwHist.length > 12) S.mwHist.shift(); S.mwWeightLog = (S.mwWeightLog ?? 0) + Math.log10(Math.max(1e-300, S.mwHist.at(-1).fol.weight)); S.mwDrawn = (S.mwDrawn ?? 0) + 1; (S.surprisal ??= []).push([S.mwDrawn, -S.mwWeightLog / Math.log10(2)]); }
    S.pastWakes = [{ st, view: S.view }, ...(S.pastWakes ?? [])].slice(0, 4);
    if (!F.e.ghost) { S.record.land(F.e, S.time); noteCount(); } else F.e.landed = true;
    const off = (S.offView ?? []).splice(0); for (const e of off) S.record.land(e, S.time); if (off.length) noteCount();
    const more = off.length && !S.moreNoted++ ? `Meanwhile the oven sent ${off.length} more molecule${off.length > 1 ? 's' : ''} outside this window; ${off.length > 1 ? 'their clicks are' : 'its click is'} added, not drawn.` : '';   // said once
    const view = S.view, struck = mol.collisions.length > 0;
    const nLand = ++S.landings, first = nLand === 1 && !S.renderMode ? [{ text: 'One click is not a pattern: add 1,000 molecules to the statistics to see the fringes (stripes).' }] : [];   // the student's first minute: one click is not a pattern
    const hint = nLand === 2 && S.detView !== 'sorted' ? [{ text: 'With gas the fringes are weaker than without (the dashed curve).' }, { text: 'Sorting the clicks by the kick each molecule got (Core) brings them back.' }] : [];
    if (hint && !S.renderMode) { const b = $('sortBtn'); b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); }
    if (view === 'orthodox') { S.collapse = { t0: S.time }; captionSeq(['The click: the molecule is found at one place. The standard rule replaces the wave by that one result.', more, ...first, ...hint], 'sec-orthodox'); }
    else if (view === 'pilot') captionSeq([struck ? 'The particle lands where its path leads. The hollow ring: where it would have landed without the gas.' : 'No ' + G() + ' struck it: the particle lands on the fringes.', more, ...first, ...hint], 'sec-pilot');
    else {
      const w = S.setup.visWindow(), K = screenBins(), shift = mol.collisions.reduce((a, c) => a + c.shift, 0), hitBin = Math.min(K - 1, Math.max(0, Math.floor((F.e.hit + w) / (2 * w) * K)));
      S.events = S.events.filter(ev => ev.kind !== 'branches');
      S.events.push({ kind: 'branches', age: 0, p: Array.from(st.model.screenFor(shift)), hit: hitBin });
      st.hitBin = hitBin;
      captionSeq(['Every screen position happens, each in its own branch, weighted by |ψ|². We follow one.', more, ...first, ...hint], 'sec-mw');
    }
  }
  return false;
}
function nextStory() {
  if (S.queue > 0 && !S.instant) emitStory();
}

// ------------------------------------------------------------------ the molecule in view, per view
function focusState() {
  const e = S.focus; if (!e) return null;
  const F = S.flights.get(e.id), w = S.setup.visWindow(), s = F ? Math.min(1, (S.time - e.tEmit) / e.flight) : 1;
  const dr = F?.dr ?? drawsOf(e.index);
  let cache = S.images.get(e.index);
  if (!cache) {
    let h = F ? { rho: F.rho, X: F.X } : null;
    if (!h) { const hh = history(S.setup, dr, { det: S.prm.det, nf: NF, keep: true }); h = { rho: hh.frames.rho, X: hh.frames.X }; }
    cache = { h, cond: historyImage(S.setup, h.rho, e.shift, w, ROWS),
      follow: historyImage(S.setup, h.rho, e.shift, w, ROWS, hexToRgb(COLORS.pathA)), red: null };
    if (S.images.size > 30) S.images.delete(S.images.keys().next().value);
    S.images.set(e.index, cache);
  }
  const red = S.reduced.get(e.index);
  const f=Math.min(NF,Math.round(s*NF)),first=dr.times[0]??2;
  let image=cache.cond,followImg=null,slabRho=cache.h.rho[f],grid=S.setup;
  const pending=s>first && !red?.frames[f];
  if(S.view==='orthodox'||S.view==='mw'){
    if(red?.grid && cache.redLast!==red.last){
      const mixed=historyImage(red.grid,red.frames,e.shift,w,ROWS);
      // Columns still in flight use the explicitly identified pure-record preview.
      for(let k=red.last+1;k<=NF;k++)for(let y=0;y<ROWS;y++){
        const z=4*(y*(NF+1)+k);mixed.img.data.set(cache.cond.img.data.subarray(z,z+4),z);
      }
      mixed.getContext('2d').putImageData(mixed.img,0,0);cache.red=mixed;cache.redLast=red.last;
    }
    image=cache.red??cache.cond;
    if(red?.frames[f]){slabRho=red.frames[f];grid=red.grid;}
    if(S.view==='mw')followImg=cache.follow;
  }
  const Xat = t => { const u = t * NF, i = Math.min(NF - 1, Math.floor(u)); return cache.h.X[i] + (cache.h.X[i + 1] - cache.h.X[i]) * (u - i) + e.shift; };
  F_last = { e, cache, red, grid, view: S.view };
  const cohort=S.view==='pilot' && F ? gasCohort(F.flight,Number($('flowCount').value),e.shift,F.rho):null;
  let reference=null;
  if(S.view==='pilot' && $('vacuumPath').checked){
    if(!cache.vacuum){
      const v=history(S.setup,dr,{nf:NF,keep:true,kicks:[]});
      cache.vacuum=Array.from(v.frames.X,(X,i)=>[i/NF,X+e.shift]).slice(0,(v.alive?NF:NF/2)+1);
    }
    reference=cache.vacuum.filter(row=>row[0]<=s);
  }
  const phase=F && S.view==='pilot'?{re:F.flight.re,im:F.flight.im,x0:S.setup.x[0]+e.shift,dx:S.setup.dx}:null;
  const fade = F ? 1 : Math.max(0, 1 - (S.time - (e.tEmit + e.flight)) / 1.0);   // a landed molecule's wave fades out over 1 s, leaving the carpet
  return { s, reference, phase, cohort, pending, image, followImg, fade, slab: slabRho ? column(grid, slabRho, e.shift, w, ROWS) : null, trail: F?.trail ?? [], alive: e.alive, landed: !F, hit: e.hit,
    collisions: dr.times.map((t,i) => ({ s:t, X:Xat(t), q:dr.q[i], separation:pathSeparation(S.setup.d,S.setup.v,S.setup.L,S.setup.mass)*gPath(t) })), gamma: environmentSummary(S.setup, dr.times.filter(t => t <= s)).gamma };
}
let F_last = null;
/** The G2 opening a particle crossed (index n of the opening at n·d on the stage), or null before G2 or when G2 stopped it. */
const openingOf = F => F.flight.passed && F.flight.alive ? Math.round((F.flight.Xg + F.e.shift) / S.setup.d) : null;
const OPENING_COLORS = ['#1ca1f7', '#e9733d', '#3fcf8e', '#c46cf2', '#f2c230'];   // neighbouring openings in different colours
const hslHex = (h, sat, l) => { const a = sat * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const START_COLORS = Array.from({ length: 25 }, (_, k) => hslHex((190 + 200 * k / 24) % 360, 0.85, 0.6));   // cyan → blue → magenta → orange across the window
/** Particle colour (Display → Particle colour): by the G2 opening crossed (grey before G2), by start position across the window, or by gas records so far. */
function particleColor({ open, x0, ncol }) {
  if (S.pcolor === 'records') return ncol ? COLORS.pathB : COLORS.pathA;
  if (S.pcolor === 'start') { const w = S.setup.visWindow(), t = Math.min(1, Math.max(0, (x0 + w) / (2 * w))); return START_COLORS[Math.round(t * 24)]; }
  return open === null ? COLORS.dim : OPENING_COLORS[((open % 5) + 5) % 5];
}
function particles() {
  const out = [];
  for (const F of S.flights.values()) {
    if (F.e === S.focus || out.length >= S.drawn || !F.trail.length) continue;
    const [s, X] = F.trail.at(-1);
    out.push({ s, X, trail: F.trail, flying: true, id: F.e.id, color: particleColor({ open: openingOf(F), x0: F.x0, ncol: F.dr.times.filter(t => t <= s).length }) });
  }
  for (let i = S.trails.length - 1; i >= 0 && out.length < S.drawn; i--) { const t = S.trails[i]; if (t.alive) out.push({ s: 1, X: t.X, trail: t.trail, flying: false, color: particleColor(t) }); }
  return out;
}
/** The particle in flight nearest to a point of the stage (CSS px), within r px: Pilot Wave selection by a click. */
function particleAt(px, py, r = 14) {
  if (S.view !== 'pilot' || !geom) return null;
  const w = S.setup.visWindow(); let best = null, bd = r * r;
  for (const F of S.flights.values()) {
    if (!F.trail.length || F.e.ghost) continue;
    const [s, X] = F.trail.at(-1), dx = geom.sX(s) - px, dy = geom.mid - X / w * geom.half - py, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = F; }
  }
  return best;
}

// ------------------------------------------------------------------ interpretation (display only)
const viewLabel = document.createElement('span'); viewLabel.textContent = VIEW_LABEL[S.view];
function changeInterpretation(view) {
  if (!VIEW_LABEL[view]) return;
  S.view = view; S.collapse = null; S.events = []; if (S.uiBuilt) defaultPlots();
  document.body.dataset.view = view; viewLabel.textContent = VIEW_LABEL[view];
  if ($('sharedControls').getAttribute('interpretation') !== CODE_OF[view]) $('sharedControls').setAttribute('interpretation', CODE_OF[view]);
  const u = new URL(location.href); u.searchParams.set('view', view); window.history.replaceState?.(null, '', u);
  treeForView(view);
  const bt = document.querySelector('[data-bottom="tree"]'); if (bt) bt.textContent = view === 'mw' ? 'Branching' : 'Branching (Many Worlds)';
}
/** Many Worlds opens the record tree by default (0.46 of the workspace, 290 to 400 px); leaving Many Worlds closes it again if it was
 *  opened that way. A panel the user opened or closed is left as it is. */
function treeForView(view) {
  if (!S.uiBuilt) return;   // the first call comes after the panels exist (below)
  if (view === 'mw' && !S.bottom) {
    S.treeAuto = { height: layout.get().bottom }; setBottom('tree');
    const h = Math.round(Math.min(360, 0.42 * ($('workspace').clientHeight || window.innerHeight)));
    if (layout.get().bottom < h) layout.set({ bottom: h });
  } else if (view !== 'mw' && S.treeAuto && S.bottom === 'tree') { const h = S.treeAuto.height; S.treeAuto = null; setBottom('tree'); layout.set({ bottom: h }); }
  else if (view !== 'mw') S.treeAuto = null;
}

// ------------------------------------------------------------------ readouts and controls
function status(msg) { $('runStatus').textContent = msg; }
function updateReadouts() {
  const p = S.prm, r = S.pred.rate, out = {
    pressure: `${p.p.toFixed(2)} ×10⁻⁶ mbar`, temperature: `${p.T} K`, d: `${p.d.toFixed(3)} µm`, v: `${p.v} m/s`, dv: `${(100 * p.dv).toFixed(0)} %`, L: `${p.L.toFixed(2)} m`,
    a: `${(1000 * p.a).toFixed(0)} nm`, g2: `${(1000 * p.g2).toFixed(0)} nm`, ell: `${(1000 * p.ell).toFixed(0)} nm`, mass: `${Math.round(p.mass)} u`, strength: `× ${p.strength.toFixed(2)}`,
    det: p.det ? `${(1000 * p.det).toFixed(0)} nm` : 'ideal', screen: `${p.screen.toFixed(1)} µm`, drawn: String(S.drawn) };
  for (const [id, v] of Object.entries(out)) if ($(id + 'Out')) $(id + 'Out').textContent = v;
  $('gasReadout').textContent = p.gas === 'none' || !(p.p > 0) ? `V₀ ${pct(S.pred.V0)}` :
    `p₀ ${r.p0.toFixed(2)} ×10⁻⁶ mbar · p/p₀ ${r.n_complete.toFixed(2)}\nteaching kicks κ·p/p₀ = ${S.pred.nbar.toFixed(2)} (κ ${r.kappa.toFixed(2)})\nV/V₀ ${S.pred.ratio.toFixed(3)} · thermal λ ${(thermalWavelength(p.gas, p.T) * 1e3).toFixed(0)} pm`;
}
const GAS_LAYER_NM = 7;
/** Gas molecules in the drawn layer: number density p/k_BT (p in 10⁻⁶ mbar = 10⁻⁴ Pa) times its volume 2L × 2w × depth. */
function gasPerNm() { const p = S.prm; return (p.p * 1e-4 / (1.380649e-23 * p.T)) * (2 * S.setup.L) * (2 * S.setup.visWindow() * 1e-6) * 1e-9; }
/** The depth of the layer drawn (Display → Gas layer; 7 nm at first), reduced if it would hold more molecules than can be drawn. */
function gasDepth() { const per = gasPerNm(), want = S.gasDepthNm ?? GAS_LAYER_NM; return per > 0 ? Math.min(want, 4500 / per) : want; }
function gasInLayer() { return gasPerNm() * gasDepth(); }
/** The distance scale (header button): what the two axes of the stage measure in the real apparatus, and how deep the gas layer drawn is. */
function drawScale(c, g) {
  const light = document.body.classList.contains('qontic-light'), ink = light ? '#1d3442' : '#eaf4f8', back = light ? 'rgba(255,255,255,0.82)' : 'rgba(7,19,29,0.82)';
  const Ltot = 2 * S.setup.L, w = S.setup.visWindow(), Wpx = g.g3X - g.g1X, Hpx = g.bottom - g.top;
  const zBar = [0.1, 0.05, 0.02].find(v => v / Ltot * Wpx <= 0.4 * Wpx) ?? 0.02, xBar = [2, 1, 0.5].find(v => v / (2 * w) * Hpx <= 0.3 * Hpx) ?? 0.5;
  const off = S.scaleOff ?? [0, 0], zPx = zBar / Ltot * Wpx, xPx = xBar / (2 * w) * Hpx, x0 = g.g1X + 26 + off[0], y0 = g.bottom - 26 + off[1], mag = Math.round((Hpx / (2 * w * 1e-6)) / (Wpx / Ltot) / 1000) * 1000;
  const on = S.prm.gas !== 'none' && S.prm.p > 0, lines = [`height magnified ×${mag.toLocaleString('en-US')} against length`, ...(on ? [`gas: the ${Math.round(gasInLayer()).toLocaleString('en-US')} molecules of a layer ${gasDepth() >= 9.95 ? gasDepth().toFixed(0) : gasDepth().toFixed(1).replace(/\.0$/, '')} nm deep`] : [])];
  c.save(); c.font = '600 12px Inter, sans-serif'; const tw = Math.max(...lines.map(t => c.measureText(t).width));
  const box = [x0 - 20, y0 - xPx - 22, Math.max(zPx + 70, tw + 78), xPx + 22 + 20]; if (c === oc) S.scaleBox = box;   // the box can be dragged (pointer handlers on the overlay)
  c.fillStyle = back; c.fillRect(...box);
  c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y0 - xPx); c.lineTo(x0, y0); c.lineTo(x0 + zPx, y0);
  for (const [a, b, dx, dy] of [[x0, y0 - xPx, 4, 0], [x0 + zPx, y0, 0, 4]]) { c.moveTo(a - dx, b - dy); c.lineTo(a + dx, b + dy); } c.stroke();
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(`${xBar} µm`, x0 + 8, y0 - xPx + 2); c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(`${Math.round(zBar * 100)} cm`, x0 + zPx / 2, y0 + 4);
  c.font = '400 12px Inter, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; lines.forEach((t, i) => c.fillText(t, x0 + 58, y0 - xPx + 2 + 16 * i + (xPx > 40 ? 0 : 0)));
  c.restore();
}
function configureGas() {
  const p = S.prm, on = p.gas !== 'none' && p.p > 0, region = gasRegion();
  // 2.2.4: the true number. The gas molecules of a layer GAS_LAYER_NM deep (into the screen) over the drawn region, 2L long and
  // 2w high: N = (p / k_BT) · 2L · 2w · depth, about 370 at 0.5 × 10⁻⁶ mbar and 300 K. Speeds in the true ratio to the molecule's.
  S.gas.configure(on ? gasInLayer() : 0, on ? (vThermal(p.gas, p.T) / p.v) * region[0] / STORY_SECONDS : 0);
}
for (const [id, key] of PHYS) $(id).addEventListener('input', e => { S.raw[key] = Number(e.target.value); rebuild(); });
$('temperature').addEventListener('change', () => { if (S.prm.gas !== 'none' && S.prm.p > 0) caption(`At ${S.prm.T} K the same pressure holds ${S.prm.T > 300 ? 'fewer' : S.prm.T < 300 ? 'more' : 'the usual number of'} ${G(true)} (n = p/k_BT). That makes ${S.pred.nbar.toFixed(2)} collisions per molecule and fringes of ${pct(S.pred.V)}.`, 'sec-gas'); });
$('gas').append(...[['none', 'No gas'], ...Object.entries(GASES).map(([k, g]) => [k, g.name])].map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }));
$('gas').value = DEFAULTS.gas;
$('gas').addEventListener('change', e => { S.raw.gas = e.target.value; rebuild(); if (!(S.raw.p > 0) && e.target.value !== 'none') caption('Pressure 0: no gas particles in the chamber, whichever gas is chosen.', 'sec-gas'); });
$('model').addEventListener('change', e => { S.raw.model = e.target.value; rebuild(); });
$('drawn').addEventListener('input', e => { S.drawn = Number(e.target.value); updateReadouts(); });
$('pcolor').addEventListener('change', e => { S.pcolor = e.target.value; });
$('bins').addEventListener('change', e => { S.bins = Number(e.target.value); S.lastModel = null; S.mwHist = []; });   // 2.14.1: Many Worlds branches follow the screen's bins
$('seed').addEventListener('change', e => { S.seed = Math.max(0, Math.floor(Number(e.target.value) || 0)); resetRecord({ keepRunning: S.playing }); shareState(); });
$('detView').addEventListener('change', e => { S.detView = e.target.value; $('sortBtn').setAttribute('aria-pressed', String(S.detView === 'sorted')); $('splitBtn').setAttribute('aria-pressed', String(S.detView === 'split')); $('unshiftBtn').hidden = S.detView !== 'sorted'; });
$('scale').value = S.scale;
/** Fringe visibility of the earlier molecules' clicks (the screen's own data, first harmonic of the period d): all together, and the
 *  click-weighted mean over the four groups sorted by the fringe shift their gas records wrote. Measured, not predicted. */
function sortedContrast() {
  const pf = S.prefill; if (!pf?.dx || !pf.full) return null;   // the full screenful only, so the label changes once
  const key = `${pf.key}/${pf.count}`; if (S.sortedC?.key === key) return S.sortedC;
  const d = S.setup.d, w = S.setup.visWindow(), acc = Array.from({ length: 4 }, () => [0, 0, 0]), all = [0, 0, 0];
  for (let i = 0; i < pf.count; i++) {
    const x = pf.hit[i]; if (!pf.alive[i] || !(Math.abs(x) <= w)) continue;
    const a = 2 * Math.PI * x / d, f = ((pf.dx[i] / d) % 1 + 1) % 1, k = Math.floor(f * 4 + 0.5) % 4;
    for (const t of [acc[k], all]) { t[0] += Math.cos(a); t[1] += Math.sin(a); t[2]++; }
  }
  const V = t => (t[2] ? 2 * Math.hypot(t[0], t[1]) / t[2] : 0), n = acc.reduce((m, t) => m + t[2], 0);
  return (S.sortedC = { key, all: V(all), sorted: acc.reduce((m, t) => m + t[2] * V(t), 0) / Math.max(1, n) });
}
function sortLabel() {
  const gas = S.prm.gas !== 'none' && S.prm.p > 0;
  if (!gas && S.detView === 'sorted') setSorted(false);
  const b = $('sortBtn'); if (b.disabled === gas) { b.disabled = !gas; b.title = gas ? 'Sort the clicks by how far the gas kicks shifted each molecule\'s fringes' : 'No gas, no kicks: nothing to sort'; }
  const on = S.detView === 'sorted', sc = sortedContrast();
  const t = on ? 'Show all clicks together' : sc && S.prm.gas !== 'none' && S.prm.p > 0 ? `Sort by gas kick → fringes ${pct(sc.sorted)}` : 'Sort clicks by gas kick';
  if ($('sortBtn').textContent !== t) $('sortBtn').textContent = t;
}
function setSorted(on) {
  const was = S.detView === 'sorted';
  S.detView = on ? 'sorted' : 'all'; $('detView').value = S.detView; $('sortBtn').setAttribute('aria-pressed', String(on)); $('splitBtn').setAttribute('aria-pressed', 'false'); $('splitBtn').textContent = 'Compare struck and not struck'; sortLabel();
  const sc = sortedContrast(), more = on && S.record.detected < 2500 && S.prm.gas !== 'none' && S.prm.p > 0;
  $('unshiftBtn').hidden = !on; if (!on) { S.unshiftOn = false; $('unshiftBtn').setAttribute('aria-pressed', 'false'); $('unshiftBtn').textContent = 'Line the groups up'; }
  if (more) send(10000, { instant: true });   // four groups need a few thousand clicks to show their fringes
  if (on) captionSeqAll([`Sorted into four groups, one colour each, by how far the gas kicks shifted each molecule's fringes.${more ? ' Sorting needs many clicks, so 10,000 more molecules are sent.' : ''}`, sc ? `Each group has fringes again: ${pct(sc.sorted)} on average, against ${pct(sc.all)} for the same clicks together.` : 'Each group has fringes again.',
    'The groups are shifted from each other, so together they wash out. Press "Line the groups up" to move each group back by its shift.', 'The 2003 experiment never read the gas, and in practice the records are lost; the app can sort because it keeps every record.'], 'sec-record', true);
  else if (was) caption(`All clicks together again: fringe visibility V = ${pct(S.pred.V)}, as in the screen's heading.`, 'sec-record');   // replaces the sorting sentences
}
/** 2.10.0: the first sort: not struck against struck, side by side. Needs a few hundred clicks in each group. */
function setSplit(on) {
  if (S.detView === 'sorted') setSorted(false);
  S.detView = on ? 'split' : 'all'; $('detView').value = S.detView; $('splitBtn').setAttribute('aria-pressed', String(on)); $('splitBtn').textContent = on ? 'Show all clicks together' : 'Compare struck and not struck';
  const more = on && S.record.detected < 600 && S.prm.gas !== 'none' && S.prm.p > 0;
  if (more) send(3000, { instant: true });
  if (on) captionSeqAll([`Left: molecules that no ${G()} struck. Right: molecules struck at least once.${more ? ' 3,000 more molecules are sent so that both groups have enough clicks.' : ''}`,
    'The ones not struck keep the full fringes. The struck ones together show almost none.', 'Are the fringes of the struck ones gone, or only shifted? Press "Sort clicks by gas kick".'], 'sec-record', true);
  else caption('All clicks together again.', 'sec-record');
}
$('splitBtn').addEventListener('click', () => setSplit(S.detView !== 'split'));
$('sortBtn').addEventListener('click', () => setSorted(S.detView !== 'sorted'));
$('unshiftBtn').addEventListener('click', () => { S.unshiftOn = !S.unshiftOn; const b = $('unshiftBtn'); b.setAttribute('aria-pressed', String(S.unshiftOn)); b.textContent = S.unshiftOn ? 'Put the groups back' : 'Line the groups up';
  if (S.unshiftOn) captionSeqAll(['Each group moved back by its shift: the clicks together show fringes again.', 'So every molecule still made fringes. The gas only shifted them, each by a different amount, and nobody measured the amounts.'], 'sec-record', true);
  else caption('The groups back where the molecules landed: together the fringes wash out.', 'sec-record'); });
$('scale').addEventListener('change', e => { S.scale = e.target.value; shareState(); });
$('crests').addEventListener('change', e => { S.crests = e.target.checked; });
$('cloudToggle').addEventListener('change', e => { S.cloudOn = e.target.checked; });
$('vacuumPath').addEventListener('change', e => { S.twinOn = e.target.checked; });
/** The Physics section a link opens. Sections of the Expert notes are hidden below Expert level; there a link goes to the
 *  Standard section that covers the same idea. */
const STANDARD_SECTION = { 'sec-stage': 'sec-scales', 'sec-stage-wave': 'sec-scales', 'sec-stage-colour': 'sec-scales', 'sec-stage-gas': 'sec-scales',
  'sec-stage-3d': 'sec-scales', 'sec-numbers': 'sec-scales', 'sec-models': 'sec-gas', 'sec-temperature': 'sec-gas', 'sec-qa': 'sec-apparatus',
  'sec-talbot': 'sec-apparatus', 'sec-velocity': 'sec-apparatus', 'sec-g1': 'sec-apparatus', 'sec-g2': 'sec-apparatus', 'sec-g3': 'sec-apparatus',
  'sec-eta': 'sec-kicks', 'sec-hood': 'sec-kicks', 'sec-broad': 'sec-kicks', 'sec-stage-screen': 'sec-record', 'sec-theory': 'sec-record',
  'sec-numerics': 'sec-limits-short' };
const BASIC_SECTION = { 'sec-paper': 'sec-basic-exp', 'sec-apparatus': 'sec-basic-exp', 'sec-scales': 'sec-basic-exp', 'sec-gas': 'sec-basic-fade', 'sec-kicks': 'sec-basic-fade',
  'sec-record': 'sec-basic-fade', 'sec-fraction': 'sec-basic-fade', 'sec-not': 'sec-basic-fade', 'sec-views': 'sec-basic-views', 'sec-orthodox': 'sec-basic-views', 'sec-pilot': 'sec-basic-views', 'sec-mw': 'sec-basic-views', 'sec-limits-short': 'sec-basic-exp' };
function physicsSection(sec) {   // the section shown at this level: Expert's own, else the Standard one that covers it, else Basic's
  const vis = el => el && el.offsetParent !== null ? el : null, el = vis(document.getElementById(sec)); if (el) return el;
  const std = STANDARD_SECTION[sec] ?? (sec.startsWith('sec-basic') ? null : sec), st = std && vis(document.getElementById(std)); if (st) return st;
  return document.getElementById(BASIC_SECTION[std] ?? 'sec-basic-exp');
}
/** A run that ended with enough clicks becomes a point of the fringes-left plot: the clicks' visibility over the model's V0, at this pressure. */
function noteRun() {
  const p = S.prm; if (!(S.pred?.V0 > 0)) return;
  const xs = S.record.hits.map(id => S.record.events[id].hit).filter(Number.isFinite); if (xs.length < 200) return;
  const v = clickVisibility(xs, S.setup.d, S.pred.phase), key = `${p.gas}/${p.T}`, pp = p.gas === 'none' ? 0 : p.p;
  S.runs = (S.runs ?? []).filter(r => !(r.key === key && Math.abs(r.p - pp) < 1e-9)); S.runs.push({ key, p: pp, r: v.V / S.pred.V0, e: v.err / S.pred.V0 });
}
$('eventInfo').addEventListener('click', () => { const sec = $('eventText').dataset.sec; showPage(1); const go = () => physicsSection(sec)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(go, 400); setTimeout(go, 1500); });
$('gasDim').addEventListener('input', e => { const v = Number(e.target.value); S.gasOn = v > 0; S.gas.alpha = 0.55 * v / 100; $('gasDimOut').textContent = `${v} %`; });   // the moving gas, from full to off
$('gasDim').dispatchEvent(new Event('input'));   // the slider's starting value (50 %)
$('sendOne').addEventListener('click', () => sendOne());
// 2.4.0: every click on the screen is a molecule of this run: clicking one replays its flight, with its own wave and its collisions
$('detector').addEventListener('click', ev => {
  const p = detector.pick; if (!p || S.mode3d) return;
  const mid = (p.top + p.bottom) / 2, half = (p.bottom - p.top) / 2; let best = null, bd = 100;
  for (const id of S.record.hits) { const e = S.record.events[id], x = p.x0 + 3 + (p.stripW - 6) * jitter(e.id), y = mid - e.hit / p.w * half, d = p.stripW ? (x - ev.offsetX) ** 2 + (y - ev.offsetY) ** 2 : (y - ev.offsetY) ** 2 * 4; if (d < bd || (!p.stripW && d === bd && e.id > (best?.id ?? -1))) { bd = d; best = e; } }   // no strip: the latest click at that height
  if (!best) return;
  if (S.playing && S.mode === 'batch') { caption('Wait for this run to end, or press “Skip to the end”, then click a click to replay its molecule.', 'sec-stage'); return; }
  replayEvent(best);
  caption(`Replay of molecule ${(best.index + 1).toLocaleString('en-US')} of this run: ${best.ncol ? `struck ${best.ncol === 1 ? 'once' : best.ncol + ' times'}` : 'it met no gas'}. The record is unchanged.`, 'sec-stage');
});
$('detector').title = 'Click the screen to replay the molecule of a click at that height';
$('trailsOn').addEventListener('change', e => { S.trailsOn = e.target.checked; });
$('probeColor').addEventListener('input', e => { OPT.probe = e.target.value.toLowerCase(); detector.storyKey = null; detector.key = null; });
$('gasColor').addEventListener('input', e => { OPT.gas = e.target.value.toLowerCase(); });
$('colByCol').addEventListener('change', e => { OPT.byCollisions = e.target.checked; detector.storyKey = null; detector.key = null; });
$('pathsToggle').addEventListener('change', e => { S.pathsOn = e.target.checked; });
$('slowMo').addEventListener('change', e => { S.slowMo = e.target.checked; });
$('skipBtn').addEventListener('click', () => { if (S.bgQueue > 0) { S.queue = (Number.isFinite(S.queue) ? S.queue : 0) + S.bgQueue; S.bgQueue = 0; } if (S.queue > 0) { S.instant = true; setPlaying(true); caption('The rest of this run is computed without the animation: the same molecules, the same clicks.', 'sec-stage'); } });
$('gasDepth').addEventListener('change', e => { S.gasDepthNm = Number(e.target.value) || GAS_LAYER_NM; configureGas(); });
$('gasSpeeds').addEventListener('change', e => { S.gas.trueSpeeds = e.target.value === 'true'; });
$('colorMode').addEventListener('change', e => { S.colorMode = e.target.value; S.mixNoted = 0; });
$('ensemblePaths').addEventListener('change', e => { S.ensembleOn = e.target.checked; });
$('arrowsToggle').addEventListener('change', e => { S.arrowsOn = e.target.checked; });
$('camera3d').addEventListener('change', e => { S.scene3d?.setShot(e.target.value); sync3dControls(); });
function setHood(on) { $('moleculePanel').checked = on; $('dock').hidden = !on; document.body.classList.toggle('hood-open', on); if (on && innerWidth <= 900) setTimeout(() => $('dock').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 60); $('hoodBtn')?.setAttribute('aria-pressed', String(on)); requestAnimationFrame(layoutChanged); }
$('moleculePanel').addEventListener('change', e => setHood(e.target.checked));
$('dockClose').addEventListener('click', () => setHood(false));
$('hoodLab').addEventListener('click', () => { if (S.bottom !== 'lab') setBottom('lab'); });
const sendLabel = () => { const n = Number($('sendCount').value) || 1000; $('send').textContent = `Add ${n.toLocaleString('en-US')} to the statistics`; };
$('sendCount').addEventListener('change', sendLabel);
$('send').addEventListener('click', () => send(Number($('sendCount').value) || 1000, { instant: true }));
$('replay').addEventListener('click', () => {
  const last = [...S.record.events].reverse().find(e => e.landed && e.flight > 0 && !e.ghost); if (!last) { status('No animated molecule to replay yet.'); return; }
  replayEvent(last); status('Replaying the last molecule. The record is unchanged.');
});
function replayEvent(ev) {   // the molecule again, as a story; the record is unchanged
  const dr = drawsOf(ev.index), h = history(S.setup, dr, { det: S.prm.det });
  const g = { ...ev, id: -1 - ev.id, ghost: true, landed: false, tEmit: S.time, flight: 1, shift: h.shift };
  for (const [id, F] of S.flights) if (F.story) S.flights.delete(id);
  S.images.delete(ev.index); startStory(g, dr, { replay: true }); if (!Number.isFinite(S.queue)) S.queue = 0; S.mode = 'story'; setPlaying(true);
}
const ctl = $('sharedControls');
ctl.addEventListener('qontic:interpretation', e => changeInterpretation(VIEW_OF[e.detail.interpretation] ?? 'orthodox'));
ctl.addEventListener('qontic:start', () => { if (S.queue <= 0 && !S.flights.size) runStory(); else { S.instant = false; setPlaying(true); } });
ctl.addEventListener('qontic:stop', () => setPlaying(false));
function clearScreen() { const was = S.playing, nr = S.record.detected; S.ghost = null; resetRecord(); status('');
  // 2.10.0: Reset also returns the screen to all clicks together (it used to stay sorted, with nothing to sort)
  if (S.detView === 'sorted' || S.detView === 'split') { S.detView = 'all'; $('detView').value = 'all'; S.unshiftOn = false; for (const [id, t] of [['sortBtn', null], ['splitBtn', 'Compare struck and not struck'], ['unshiftBtn', 'Line the groups up']]) { const b = $(id); b.setAttribute('aria-pressed', 'false'); if (t) b.textContent = t; } $('unshiftBtn').hidden = true; sortLabel(); }
  if (was) runStory(); caption(`Reset: this run's ${nr.toLocaleString('en-US')} click${nr === 1 ? '' : 's'} cleared.`, 'sec-stage-screen'); }
ctl.addEventListener('qontic:reset', clearScreen);
ctl.addEventListener('qontic:speed', e => { S.speed = Math.max(0.1, Number(e.detail.speed) || 1); configureGas(); });
ctl.addEventListener('qontic:tab', e => { for (const t of document.querySelectorAll('.qapp-tab')) t.hidden = t.dataset.tab !== e.detail.tab; });

// ------------------------------------------------------------------ pages (Simulation | Physics | Rationale | Quiz)
let physicsLoaded = false;
document.addEventListener('click', e => { const b = e.target.closest?.('button[data-page]'); if (b) showPage(Number(b.dataset.page)); });
function showPage(i) {
  ['pageSimulation', 'pagePhysics', 'pageRationale', 'quiz'].forEach((id, k) => { $(id).hidden = k !== i; });
  if (i !== 0) setPlaying(false);
  for (const b of document.querySelectorAll('button[data-page]')) { const on = Number(b.dataset.page) === i; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
  if ((i === 1 || i === 2) && !physicsLoaded) loadPhysics();
  if (i === 0) requestAnimationFrame(layoutChanged);
}
/** The Physics tab: its text is in index.html; KaTeX is kept with the app (js/vendor/katex). The page always
 *  load, the formulas stay as TeX source and a line says why. */
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(`could not load ${src}`)); document.head.append(s); });
async function loadPhysics() {   // only KaTeX is loaded here
  physicsLoaded = true;
  const art = $('physicsContent');
  try {
    if (!document.querySelector('link[data-katex]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./vendor/katex/katex.min.css?v=2.14.2', import.meta.url).href; l.dataset.katex = ''; document.head.append(l); }
    if (!window.katex) await loadScript(new URL('./vendor/katex/katex.min.js?v=2.14.2', import.meta.url).href);
    for (const el of document.querySelectorAll('#physicsContent .tex, #pageRationale .tex')) { try { window.katex.render(el.textContent, el, { displayMode: el.classList.contains('d'), throwOnError: false }); } catch { /* leave the source */ } }
    document.body.dataset.math = 'rendered';
  } catch (err) {
    document.body.dataset.math = 'unavailable';
    const note = document.createElement('p'); note.className = 'math-note'; note.textContent = `The formulas are shown as TeX source: the maths typesetter (KaTeX) could not be loaded (${err instanceof Error ? err.message : String(err)}).`;
    art.prepend(note);
  }
}


// ------------------------------------------------------------------ the story stage: what each view draws of the molecule in view
const storyStage = new StoryStage();
const REAL = {
  orthodox: ['Orthodox', 'The standard quantum rule: the wave gives only the chance of each landing. A gas molecule that hits shifts the fringes by an amount nobody measures, so the stripes of all the molecules together fade.'],
  pilot: ['Pilot Wave', 'Each molecule has a position at all times, guided by the wave; a collision kicks the wave that guides it.'],
  mw: ['Many Worlds', 'The joint wave of molecule and gas never collapses; each collision splits it into branches, one for each way the gas molecule can fly off.'],
};
function teachScale() { const w = S.setup.visWindow(); return teachingScale(S.setup, (geom.bottom - geom.top) / (2 * w / S.setup.d), (geom.g3X - geom.g1X) / 2); }
function storyState() {
  const kept = !S.story && S.keptStory && S.flights.size === 0 ? S.keptStory : null, st = S.story ?? kept, w = S.setup.visWindow();   // kept: the last followed molecule, finished: its path and marks stay, its wave is gone
  const out = { gasNoun: G(), setup: S.setup, w, view: S.view, scale: S.scale, ts: teachScale(), crests: S.crests && S.scale === 'teaching', gas: S.gas, gasOn: S.gasOn && S.prm.gas !== 'none' && S.prm.p > 0,
    warp: S.warp, labelsOn: S.labelsOn, cloudOn: S.cloudOn, twinOn: S.twinOn, collapseK: null, branchFlash: null, batch: [], carpetImg: null, carpetAlpha: 0, fade: 1, mol: null, phase: 'none', sc: 0,
    colorMode: S.colorMode, hook: 0, trailsOn: !!S.trailsOn, backdrop: backdropImage(), backdropAlpha: 0.06, pastWakes: (S.pastWakes ?? []).map(pastWake), collapse: null };
  const others = [...S.flights.values()].filter(F => !F.story);
  if (others.length) { out.carpetImg = S.carpet.image(S.view === 'pilot'); out.carpetAlpha = (S.view === 'pilot' ? 0.35 : 0.45) * carpetWeight(); }
  out.trailsOn = !!S.trailsOn;
  // 2.3.2: every view; in Pilot Wave the packet that guides each particle
  out.inFlight = others.length; out.unseen = S.bgQueue > 0 || S.pending > 0;
  { // five molecules in flight are drawn with their own waves; when one lands or is stopped by G2, a newly sent one that starts inside the window takes its place
    const prog = F => (S.time - F.e.tEmit) / F.e.flight, live = F => !(!F.e.alive && prog(F) > 0.5);
    let nf = others.filter(F => F.featured && live(F)).length;
    for (const F of others) { if (nf >= 5) break; if (!F.featured && prog(F) < 0.2 && Math.abs(F.X[0] + F.e.shift) < 0.8 * w) { F.featured = true; nf++; } }
  }
  // 2.12.0: no single waves in a Send (they could not be tied to clicks, and in Orthodox suggested several things in flight). The stage
  // shows the beam instead: the predicted density of all the molecules (the backdrop), at once, from the Send until one molecule is followed.
  out.beamOn = !!S.beamOn && !st;
  out.slabs = [].map(F => { const p = Math.min(1, (S.time - F.e.tEmit) / F.e.flight), f = Math.min(NF, Math.round(p * NF)), stop = !F.e.alive && p > 0.5;   // each molecule in flight: its wave's plane at its front
    return stop ? null : { s: p, col: column(S.setup, F.rho[f], F.e.shift, w, 120), n: F.dr.times.filter(t => t <= p).length }; }).filter(Boolean);
  if (S.view === 'pilot') out.batch = others.filter(F => F.trail.length).slice(0, S.drawn).map(F => ({ trail: F.trail, twin: F.twinX ? Array.from(F.twinX.slice(0, Math.max(1, Math.min(F.twinAlive === false ? (NF >> 1) + 1 : NF + 1, Math.round(F.trail.at(-1)[0] * NF) + 1))), (X, f, a) => [f / NF, (F.twinAlive === false && f === (NF >> 1) ? F.twinXg : X) + F.e.shift]) : null, struck: F.dr.times.some(t => t <= F.trail.at(-1)[0]), n: F.dr.times.filter(t => t <= F.trail.at(-1)[0]).length, stopped: F.flight.passed && !F.flight.alive }));
  const fl = S.events.find(ev => ev.kind === 'branches'); if (fl && S.view === 'mw') out.branchFlash = { p: fl.p ?? fl.weights, hit: fl.hit, left: 2.5 - fl.age };
  if (!st) return out;
  const mol = st.mol, sc = st.s, e = st.e; out.stoppedAtG2 = !!st.atG2; out.pathsOn = !!S.pathsOn; out.nCol = mol.collisions.filter(q => q.s <= sc).length;
  Object.assign(out, { mol, e, sc, phase: st.phase, colX: st.colX, atomDir: st.atomDir, atomSpeed: st.atomSpeed, atomSpeeds: st.atomSpeeds, steer: st.steer, incoming: st.incoming, wake: st.wake, sibWakes: S.view === 'mw' ? st.sibWakes : [],
    fade: kept ? 0 : st.phase === 'landed' ? Math.max(0, 1 - st.tLanded / 1.0) : 1 });
  // the path coherence γ after the collisions passed, eased in over Δs = 0.03 after each
  let gam = 1; for (const c of mol.collisions) { if (c.s > sc) break; const k = Math.min(1, (sc - c.s) / 0.03); gam *= 1 - k * (1 - c.eta); }
  out.gammaNow = gam;
  if (S.view === 'orthodox') {
    const red = S.reduced.get(e.index), first = mol.collisions[0]?.s ?? 2;
    out.waves = [{ W: mol.wave, shift: e.shift, alpha: 1, crest: gam, sat: 0.15 + 0.85 * gam, red: red?.grid ? red : null, redFrom: first }];
    if (red?.grid && red.done && !st.wakeGrey) st.wakeGrey = densityCarpet(red.grid, red.frames, e.shift, w, 220, mol.wave);
    out.wakeSegments = [{ img: st.wake, s0: 0, s1: Math.min(first, 1) }, ...(st.wakeGrey ? [{ img: st.wakeGrey, s0: first, s1: 1 }] : [])];
    if (S.collapse) { out.collapseK = Math.min(1, (S.time - S.collapse.t0) / 0.6); const K = out.collapseK; if (e.hit != null) out.collapse = { hit: e.hit, K: K * K * (3 - 2 * K) }; }
  } else if (S.view === 'pilot') {
    out.waves = [{ W: mol.wave, shift: e.shift, alpha: 0.6, crest: 1, sat: 1 }];
    if (S.ensembleOn) out.ensemble = { paths: mol.cloud.X, alive: mol.cloud.alive, shift: e.shift };
    if (S.arrowsOn && st.phase !== 'landed' && sc > 0) { out.arrows = guidanceArrows(st, sc, w); out.arrowGain = st.arrowGain ?? (sc > 0.55 ? 1 : 0); }
    if (S.zoomOn && mol.track.alive && sc > 0.55) { if (!st.zoomData) { const ih = Math.min(0.46 * (geom.bottom - geom.top), 220), ppu = geom.half / w, half = Math.min(S.setup.d, ih / (2 * 2.5 * ppu)); st.zoomData = { ...zoomImage(S.setup, mol.wave, mol.track.X[STORY_NS], 0.62, 220, 160, half), mag: Math.round(ih / (2 * half) / ppu) }; } /* at least ×2.5 sideways, at most ±1 period */ out.zoomData = st.zoomData; out.zoomAlpha = Math.min(1, (sc - 0.55) / 0.08) * (st.phase === 'landed' ? Math.max(0, 1 - st.tLanded / 1.2) : 1); }
  } else {
    out.waves = [{ W: mol.wave, shift: e.shift, alpha: 1, crest: 1, sat: 1 }, ...mol.siblings.filter(b => b.s <= sc).map(b => ({ W: b.wave, shift: e.shift, alpha: 0.32 * Math.min(1, (sc - b.s) / 0.03 + 0.2), crest: 1, sat: 1, from: b.s }))];
  }
  if (S.colorMode === 'interference' && out.waves?.[0]) { st.parts ??= openingParts(S.setup, mol); out.waves[0].inc = st.parts.inc; }
  if (S.view === 'mw' && sc >= 0.5) out.stopped = st.stoppedCol ??= stoppedColumn(st, w);
  return out;
}
/** A landed molecule's wake: its |ψ|²; in Orthodox only up to its first collision (after it the molecule is a mixture, whose density
 *  comes from the ρ worker at its own pace, so the faint past wakes stay independent of timing and render mode stays deterministic). */
function pastWake({ st }) {
  const first = st.mol.collisions[0]?.s;
  return S.view === 'orthodox' && first !== undefined ? { segs: [{ img: st.wake, s0: 0, s1: Math.min(1, first) }] } : { img: st.wake };
}
/** The average of many molecules (the beam's density from the ρ worker, the same carpet as the batch), drawn faint behind the story. */
function backdropImage() {
  if (!S.carpetC) return null;
  if (S.backdropKey !== S.modelKey) { const C = new Carpet(ROWS, NF + 1); C.addEnsemble(S.carpetC, 1, S.setup, S.setup.visWindow()); S.backdrop = C.image(); S.backdropKey = S.modelKey; }
  return S.backdrop;
}
/** Many Worlds at G2: the density the bars stopped, |ψ_pre|²(1 − T₂²), on 120 window rows (scaled to its maximum), and its weight. */
function stoppedColumn(st, w) {
  const S0 = S.setup, pre = st.mol.wave.pre, rows = 120, col = new Float32Array(rows); let mx = 1e-30;
  for (let r = 0; r < rows; r++) { const x = w * (1 - 2 * (r + 0.5) / rows) - st.e.shift, t = (x - S0.x[0]) / S0.dx, i = Math.floor(t); if (i < 0 || i >= S0.N - 1) continue;
    const q = (pre.re[i] ** 2 + pre.im[i] ** 2) * (1 - S0.T2[i] ** 2); col[r] = q; mx = Math.max(mx, q); }
  for (let r = 0; r < rows; r++) col[r] = Math.sqrt(col[r] / mx);
  return { col, weight: 1 - st.mol.g2pass };
}
/** Pilot Wave: the guidance field dx/ds sampled inside the packet (columns ~22 px apart, rows ~15 px), from the stored planes. */
function guidanceArrows(st, sc, w) {
  const g = geom, mol = st.mol, Wf = g.g3X - g.g1X, cols = [], D = S.setup.D * S.setup.v / st.dr.v, sig = 0.045, Xs = S.setup.d * Math.round(mol.track.X[0] / S.setup.d);   // the particle's G1 slit
  st.vcache ??= new Map();
  // a free particle from the slit, kicked at s_k by Δv_k = 2Dq_k (the tilt e^{iqx} adds 2Dq to dX/ds): its velocity at (X, s) is (X − X_slit)/s + Σ Δv_k s_k/s
  const kickRay = s => mol.collisions.reduce((a, c) => (c.s < s ? a + 2 * D * c.q * c.s / s : a), 0);
  for (let s = Math.max(0.004, sc - 2.2 * sig); s <= Math.min(0.998, sc + 1.2 * sig); s += 22 / Wf) {
    const f = Math.round(s * STORY_NS); if (!mol.wave.re[f]) continue;
    let V = st.vcache.get(f); if (!V) { V = velocityFine(S.setup, mol.wave.re[f], mol.wave.im[f], D, 4); st.vcache.set(f, V); if (st.vcache.size > 60) st.vcache.delete(st.vcache.keys().next().value); }
    let pk = 0; for (const q of V.rho) pk = Math.max(pk, q);
    const env = Math.exp(-((s - sc) ** 2) / (2 * sig * sig)), pts = [], step = 15 * w / g.half, sf = f / STORY_NS;
    for (let X = -w + step / 2; X < w; X += step) { const xm = X - st.e.shift, t = (xm - V.x0) / V.dx, i = Math.round(t); if (i < 0 || i >= V.v.length) continue; const q = V.rho[i] / pk; if (q < 0.04 || !Number.isFinite(V.v[i])) continue; pts.push([X, V.v[i] - (xm - Xs) / sf - kickRay(sf), Math.min(1, Math.sqrt(q)) * env]); }   // sideways velocity beyond the straight ray from the slit (kinked by the kicks so far)
    cols.push({ s: sf, pts });
  }
  if (!st.arrowGain && sc > 0.55) {   // one exaggeration per molecule, from its guidance after G2: the 90th percentile drift reads about 14 px
    const us = cols.flatMap(c0 => c0.pts.map(p => Math.abs(p[1]))).sort((a, b) => a - b), u90 = us[Math.floor(0.9 * us.length)] || 0, pxPerUm = g.half / w;
    const want = u90 > 0 ? 14 / (u90 * 0.05 * pxPerUm) : 1; st.arrowGain = [1, 2, 5, 10, 20, 50, 100, 200, 500].reduce((b0, k) => (k <= want ? k : b0), 1);
  }
  return cols;
}
/** Render mode: the two status lines (they are DOM text on the page) drawn into the clip, under the flight region. */
function drawStatusOnCanvas(c, g) {
  const st = g.status, [name, real] = REAL[S.view];
  c.save(); c.textBaseline = 'middle'; c.textAlign = 'left';
  let y = st.top + st.lh / 2 + 1;
  const rl = wrapText(name + ' ' + real, st.w - 10, st.bold);
  rl.forEach((ln, i) => { c.font = st.font; c.fillStyle = '#c7dbe5'; if (!i) { c.font = st.bold; c.fillStyle = '#ffffff'; c.fillText(name, st.x, y); const w0 = c.measureText(name + ' ').width; c.font = st.font; c.fillStyle = '#c7dbe5'; c.fillText(ln.slice(name.length + 1), st.x + w0, y); } else c.fillText(ln, st.x, y); y += st.lh; });
  c.font = st.font; c.fillStyle = '#e9f4f8';
  for (const ln of wrapText(S.caption?.text || '', st.w - 10, st.font, 24)) { c.fillText(ln, st.x, y); y += st.lh; }
  c.restore();
}
/** The line under the stage: what this view takes to be real, and the sentence of the moment. */
function updateStatusLine() {
  captionFlush();
  const [name, real] = REAL[S.view];
  if ($('realName').textContent !== name) { $('realName').textContent = name; $('realText').textContent = real; }
}

// ------------------------------------------------------------------ rendering
const overlay = $('overlay'), oc = overlay.getContext('2d'), detector = new DetectorView($('detector'));
overlay.addEventListener('click', ev => { const F = particleAt(ev.offsetX, ev.offsetY); if (F && F.e !== S.focus) setFocus(F.e, F.dr); });   // Pilot Wave: a click selects a particle
const inScale = ev => { const b = S.scaleOn && !S.mode3d && S.scaleBox; return !!b && ev.offsetX >= b[0] && ev.offsetX <= b[0] + b[2] && ev.offsetY >= b[1] && ev.offsetY <= b[1] + b[3]; };
overlay.addEventListener('pointerdown', ev => { if (!inScale(ev)) return; const o = S.scaleOff ?? [0, 0]; S.scaleDrag = { x: ev.clientX, y: ev.clientY, o: [...o] }; overlay.setPointerCapture(ev.pointerId); ev.preventDefault(); });   // the distance scale is movable
overlay.addEventListener('pointermove', ev => {
  const d = S.scaleDrag;
  if (d) { const b = S.scaleBox, o = S.scaleOff ?? [0, 0]; let dx = d.o[0] + ev.clientX - d.x, dy = d.o[1] + ev.clientY - d.y;
    if (b && geom) { const bx = b[0] - o[0], by = b[1] - o[1]; dx = Math.max(-bx, Math.min(geom.W - b[2] - bx, dx)); dy = Math.max(-by, Math.min(geom.H - b[3] - by, dy)); }   // kept inside the stage
    S.scaleOff = [dx, dy]; return; }
  overlay.style.cursor = inScale(ev) ? 'move' : particleAt(ev.offsetX, ev.offsetY) ? 'pointer' : ''; });
for (const t of ['pointerup', 'pointercancel']) overlay.addEventListener(t, () => { S.scaleDrag = null; });
overlay.style.touchAction = 'pan-y';
const stageLabels = new LabelRegistry(), detLabels = new LabelRegistry();
let geom = null;
function gasRegion() { return geom ? [geom.g3X - geom.g1X, geom.bottom - geom.top] : [800, 600]; }
function layoutChanged() {
  const head = document.querySelector('main.shell > header')?.getBoundingClientRect();
  if (head) document.documentElement.style.setProperty('--header-h', Math.round(head.bottom + scrollY) + 'px');
  const box = $('stageBox'), W = box.clientWidth, H = box.clientHeight;
  if (!W || !H || R.out) return;   // render mode after setup: the frame size, not the page, sets the geometry and the gas particles
  overlay.width = Math.round(W * S.dpr); overlay.height = Math.round(H * S.dpr); geom = storyGeometry(W, H, false);
  
  if (S.prm) configureGas();
}
const layout = mountLayout({ workspace: $('workspace'), onChange: () => requestAnimationFrame(layoutChanged) });
const zFactor = () => { const g = geom; return g ? (2 * S.prm.L / (g.g3X - g.g1X)) / (2 * S.setup.visWindow() * 1e-6 / (g.bottom - g.top)) : 1; };

/** The carpet is drawn fainter while few molecules have contributed (one molecule's |ψ|², scaled to its maximum, is not an ensemble). */
const carpetWeight = () => Math.min(1, 0.3 + 0.7 * (S.carpet.count + S.flights.size) / 30);
function stageState(F) {
  return { gasNoun: G(), setup: S.setup, w: S.setup.visWindow(), view: S.view, carpetImg: S.carpet.count || S.flights.size ? S.carpet.image(S.view === 'pilot') : null, carpetCount: S.carpet.count, carpetK: carpetWeight(),
    focus: F, particles: S.view === 'pilot' ? particles() : [], collapseK: S.collapse ? Math.min(1, (S.time - S.collapse.t0) / 0.7) : null, events: S.events,
    lastHit:S.view==='mw' && S.record.hits.length?S.record.events[S.record.hits.at(-1)].hit:null,
    labelsOn: S.labelsOn, gasOn: S.gasOn && S.prm.gas !== 'none' && S.prm.p > 0, gas: S.gas, zFactor: zFactor() };
}
/** The Orthodox reduced density's plane scale (as the 2D stage: the pure wave's total probability over its peak), cached on the slot. */
function redPeaks(red, W) {
  if (!red.peakAt) { red.peaks ??= []; red.peakAt = f => { if (red.peaks[f] === undefined) { let nn = 0; for (const v of red.frames[f]) nn += v; const s = f / (red.frames.length - 1); red.peaks[f] = Math.max(1e-30, nn * red.grid.dx * atS(W.peak, s) / Math.max(1e-30, atS(W.norm, s))); } return red.peaks[f]; }; }
  return red;
}
/** Data for the 3D view: the 2D stage's own state (storyState), so 2D and 3D show the same molecule, collisions and clicks. */
function scene3dData() {
  const St = storyState(), smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  St.t = S.time; St.wfPx = geom ? geom.g3X - geom.g1X : 800; St.colorMode = S.colorMode;
  if (St.mol) { const sc = Math.max(0, Math.min(1, St.sc)), m = St.mol; St.focusX = (!m.track.alive && sc >= 0.5 ? m.track.Xg : atS(m.track.X, sc)) + St.e.shift; }
  for (const wv of St.waves ?? []) if (wv.red) redPeaks(wv.red, wv.W);
  if (St.view === 'mw' && St.waves) {   // the kicked branches of the latest collision as layers; earlier ones fade when the next split comes
    const sibs = St.mol.siblings.filter(b => b.s <= St.sc), latest = sibs.length ? Math.max(...sibs.map(b => b.at)) : -1;
    St.waves.forEach((wv, i) => { if (!i) return; const b = sibs[i - 1], next = St.mol.collisions[b.at + 1];
      wv.layer = 1 + sibs.filter(x => x.at === b.at).map(x => x.bin).indexOf(b.bin); wv.hScale = 0.55; wv.sat = 0.7;
      wv.fadeK = b.at === latest ? 1 : Math.max(0, 1 - (St.sc - next.s) / 0.06); }); }
  St.collapse = St.view === 'orthodox' && St.collapseK !== null && St.e?.hit != null ? { hit: St.e.hit, K: smooth(St.collapseK) } : null;
  const ev = S.record.events, hs = S.record.hits; St.hits = []; for (let i = Math.max(0, hs.length - 18000); i < hs.length; i++) { const e = ev[hs[i]]; St.hits.push({ X: e.hit, id: e.index }); }
  St.prefill = S.pfHidden ? null : S.prefill;
  const last = hs.length ? ev[hs.at(-1)] : null, age = last ? (S.renderMode ? S.time : performance.now() / 1000) - last.tWall : 9;
  St.flash = last && age < 0.6 ? { X: last.hit, id: last.index, k: 1 - age / 0.6 } : null;
  return St;
}
/** What the 3D director needs of the story (render mode steps the camera with the simulation). */
function camState() {
  const st = S.story; if (!st) return { w: S.setup.visWindow(), mol: null };
  const sc = Math.max(0, Math.min(1, st.s)), m = st.mol;
  return { w: S.setup.visWindow(), mol: m, sc: st.s, phase: st.phase, fade: st.phase === 'landed' ? Math.max(0, 1 - st.tLanded / 1.0) : 1, focusX: (!m.track.alive && sc >= 0.5 ? m.track.Xg : atS(m.track.X, sc)) + st.e.shift };
}
/** 3D on demand. three.js is loaded with a time limit; without WebGL or three.js the page says why and stays in 2D. */
async function setMode3d(on) {
  if (!on) { S.mode3d = false; S.scene3d?.show(false); overlay.hidden = false; sync3dControls(); return true; }
  if (!S.scene3d) {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return fail3d('3D needs WebGL, which this browser has switched off or does not offer. Showing the 2D stage.');
    S.loading3d = true; sync3dControls();
    try {
      const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000));
      const { createScene3D } = await Promise.race([import('./render/scene-3d.js?v=2.14.2'), timeout]);
      S.scene3d = await Promise.race([createScene3D($('stageBox'), { reducedMotion: !S.renderMode && matchMedia('(prefers-reduced-motion: reduce)').matches }), timeout]);
      S.scene3d.onFree(() => sync3dControls()); S.scene3d.setTheme(THEME.light);
      if (S.renderMode) S.scene3d.setShot(S.renderShot ?? 'auto', { snap: true });
    } catch (err) {
      S.loading3d = false;
      return fail3d(/timeout|fetch|import|module/i.test(String(err?.message)) ? '3D could not load its graphics library (three.js, kept with the app in js/vendor/three/). Reload the page; if it persists, the files may be missing from this copy. Showing the 2D stage.' : `3D could not start (${String(err?.message || err).slice(0, 80)}). Showing the 2D stage.`);
    }
    S.loading3d = false;
  }
  S.mode3d = true; S.scene3d.show(true); overlay.hidden = true; sync3dControls(); return true;
}
/** What the 3D picture encodes (one line, bottom left of the stage). */
const CAP3D = {   // longest first; the caption shows the first that fits on one line
  orthodox: ['Height: the wave\'s strength |ψ| · floor: where it has been · screen glow: the clicks so far', 'Height: the wave\'s strength |ψ| · floor: where it has been', 'Height: wave strength |ψ|'],
  pilot: ['Height: the wave\'s strength |ψ| · bead on a pin: the particle · dots: its possible positions · ring: without gas', 'Height: |ψ| · bead on a pin: the particle · dots: its possible positions', 'Height: |ψ| · bead: the particle'],
  mw: ['Height: the wave\'s strength |ψ| · raised layers: the kicked branches (lifted apart to show them) · bars: Born weights', 'Height: |ψ| · raised layers: the kicked branches (lifted apart)', 'Height: |ψ| · layers: branches'],
};
function caption3d(St) {
  const el = $('caption3d'); if (!el) return; const max = (el.clientWidth || 260) * 2, free = S.scene3d?.shot() === 'free' ? ' · camera free: drag to orbit' : '';
  const sc = S.story?.s ?? -1; if (S.scene3d?.shot() === 'g2' && !(sc > 0.3 && sc < 0.8 && S.story?.phase !== 'landed')) { const t = fitVariant(['G2 shot: waiting for the next molecule to reach G2', 'G2 shot: waiting for a molecule'], max, '400 12px Inter, sans-serif'); if (el.textContent !== t) el.textContent = t; return; }   // the shot waits for the molecule at G2
  const gm = S.scene3d?.gamma?.(), sup = k => String(k).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]), gt = gm == null ? '' : `${THEME.light ? 'dark' : 'white'} line along the near edge: path coherence γ = ${gm >= 0.01 ? gm.toFixed(2) : gm > 0 ? '10' + sup(Math.round(Math.log10(gm))) : '0'} · `;
  const t = fitVariant([...CAP3D[St.view].map(x => gt + x + free), ...CAP3D[St.view].map(x => gt + x), ...CAP3D[St.view]], max, '400 12px Inter, sans-serif'); if (el.textContent !== t) el.textContent = t;   // γ named in the caption, with its value
}

function draw3dCaptionOnCanvas(c, g) { c.save(); c.font = '400 11px Inter, sans-serif'; c.fillStyle = '#a9c4d2'; c.textBaseline = 'top'; c.fillText(fitVariant(CAP3D[S.view], g.W - 20, '400 11px Inter, sans-serif'), 10, 8); c.restore(); }
function fail3d(text) { S.mode3d = false; overlay.hidden = false; sync3dControls(); caption(text, 'sec-stage'); const n = $('note3d'); if (n) { n.textContent = text; n.hidden = false; clearTimeout(S.note3dT); S.note3dT = setTimeout(() => { n.hidden = true; }, 12000); } return false; }
function sync3dControls() {
  const want3d = S.mode3d || !!S.loading3d;   // while three.js loads the switch already shows 3D, disabled, 'loading…'
  const b3 = $('dim3d'); if (b3) { const t = S.loading3d ? '3D view loading…' : want3d ? 'Back to the 2D stage' : '3D view of the stage'; b3.setAttribute('aria-pressed', String(want3d)); b3.disabled = !!S.loading3d; b3.setAttribute('aria-label', t); b3.title = t; b3.dataset.tooltip = t; }
  $('cameraRow').hidden = !S.mode3d;
  const bar = $('shotBar'); if (bar) { bar.hidden = !S.mode3d; const cur = S.scene3d?.shot() ?? 'auto'; for (const b of bar.querySelectorAll('[data-shot]')) b.setAttribute('aria-pressed', String(b.dataset.shot === cur)); }
  if ($('camera3d') && S.scene3d) $('camera3d').value = S.scene3d.shot() === 'free' ? 'auto' : S.scene3d.shot();
  if ($('caption3d')) $('caption3d').hidden = !S.mode3d;
}
function render(now) {
  if ($('pageSimulation').hidden) return;
  if (!geom) layoutChanged();
  if (!geom) return;
  const F = focusState();
  if (S.mode3d && S.scene3d) { const St = scene3dData(); S.scene3d.update(St); S.scene3d.render(geom.W, Math.max(40, geom.H - geom.status.h - 4), S.dpr); caption3d(St); stageLabels.begin(); stageLabels.placed = []; }
  else {
  oc.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  storyStage.draw(oc, geom, storyState(), stageLabels, S.dpr); if (S.scaleOn) drawScale(oc, geom);
  }
  updateStatusLine(); sortLabel(); drawLegend($('legend'), S.colorMode, S.view, S.dpr);
  const gk = `${S.modelKey}/${S.prm.gas}/${S.prm.T}/${S.prm.p}`;
  if (gk !== S.gasLineKey) { S.gasLineKey = gk;
    const p = S.prm, on = p.gas !== 'none' && p.p > 0;
    $('gasLine').textContent = on ? `Model: ${S.pred.nbar.toFixed(2)} collisions per molecule (real: ${S.pred.rate.n_complete.toFixed(2)}, each a complete record) · kicks drawn 30–50× smaller than real` : 'No gas: no collisions';
    $('gasLine').title = 'Rate: the measured decoherence rate p₀ (Advanced tab). Each collision: the teaching kick, a Gaussian momentum kick 30 to 50 times softer than a real van der Waals collision, so the molecule stays in the 10 µm window; the fringes wash out just as completely. Physics page: Which interaction acts.'; }
  const sb = $('stageBox').getBoundingClientRect(), db = $('detector').getBoundingClientRect(), aligned = sb.right <= db.left + 1 && sb.top + geom.top - db.top >= 24 && db.bottom - (sb.top + geom.bottom) >= 24;   // beside the stage, the screen in the right column is the stage's screen turned sideways: same top, same bottom
  const top = aligned ? sb.top - db.top + geom.top : 30, bottom = aligned ? sb.top - db.top + geom.bottom : db.height - 30;
  drawDetector({ dpr: S.dpr, wallTime: now / 1000 }, top, bottom);
  if (!$('dock').hidden) renderHood();
  if (S.bottom === 'tree') {
    renderTree();
    renderBurst(now);
  }
  if (S.bottom === 'plots') renderPlots(now);
  if (S.bottom === 'lab') lab.render(S.dpr, now);
  { const cv = $('vpPlot'), q = S.prm;   // the fringes-left plot (Basic): redrawn when its inputs change
    if (cv && cv.offsetParent !== null) { const runs = (S.runs ?? []).filter(r => r.key === `${q.gas}/${q.T}` || r.key === `none/${q.T}`), key = JSON.stringify([cv.clientWidth, cv.clientHeight, S.dpr, THEME.version, q.gas, q.T, q.p, S.pred?.rate?.p0, runs]);
      if (key !== S.vpKey) { S.vpKey = key; drawVp(cv, S.dpr, { p0: q.gas === 'none' ? null : S.pred?.rate?.p0, p: q.gas === 'none' ? 0 : q.p, gas: q.gas, runs }); } } }
  { const show = S.mode === 'batch' && (S.queue > 0 || S.bgQueue > 0) && !S.instant, b = $('skipBtn'); if (b.hidden === show) b.hidden = !show; }
  S.frames++;
}
/** The screen column: the story screens (one screen; the Pilot Wave twins beside the real clicks; sorted by gas record), or the
 *  record-class histograms of the Display tab (no collision, at least one, the three side by side). */
function drawDetector(o, top, bottom) {
  const base = { record: S.record, w: S.setup.visWindow(), bins: S.bins, detView: S.detView, theoryBins, ghost: S.ghost, labelsOn: S.labelsOn, ...o };
  if (S.detView === 'all' || S.detView === 'sorted' || S.detView === 'split') {
    const mode = S.detView === 'sorted' ? 'sorted' : S.detView === 'split' ? 'split' : S.trio && !S.pfHidden ? 'trio' : 'single';   // 2.0.3: no Pilot Wave twin screen (its twins were post-selected); the dashed twin path stays on the stage
    // what the sorted screens show, in words under them: the two-way sort, the four groups, the four groups lined up
    { const sn = $('sortNote'), t = mode === 'split' ? 'Left: clicks of molecules that no gas molecule struck. Right: clicks of molecules struck at least once. Each heading gives the fringe contrast of its clicks.'
        : mode !== 'sorted' ? '' : S.unshiftOn ? 'Lined up: each group moved back by its shift. Every molecule still made fringes; the gas only shifted them, each by a different amount.'
        : 'Colours: how far the gas kicks shifted a molecule\'s fringes, in periods (0 includes those not struck); the % is that group\'s contrast. Right: each group\'s fringes. Grey: all clicks.';
      if (sn) { if (sn.hidden !== !t) sn.hidden = !t; if (t && sn.textContent !== t) sn.textContent = t; } document.body.classList.toggle('det-sorting', !!t); }   // the single screen's model line and colour legend make room for the note
    // 2.9.1: the colour key (number of gas hits), in the colours in use now
    { const k = [0, 1, 2, 3, 4].map(n => collisionColor(n)).join(); if (S.ckeyDone !== k) { S.ckeyDone = k; document.querySelectorAll('.ck').forEach(el => { el.style.background = collisionColor(+el.dataset.n); }); document.querySelectorAll('.ckey').forEach(el => { el.hidden = !OPT.byCollisions; }); } }
    // 2.7.2: the legend of the single screen, in words, with the no-gas contrast of the present apparatus
    { const lg = $('detLegend'); if (lg) { if (lg.hidden !== (mode !== 'single')) lg.hidden = mode !== 'single'; const v0 = `${Math.round(100 * S.pred.V0)} %`, el = $('legendV0'); if (el && el.textContent !== v0) el.textContent = v0; } }
    const trio = mode === 'trio' ? S.trio.map(col => ({ ...col, pf: col.current ? S.prefill : col.pf, theory: bins => trioTheory(col, bins) })) : null;
    S.unshift = (S.unshift ?? 0) + Math.sign((S.unshiftOn && mode === 'sorted' ? 1 : 0) - (S.unshift ?? 0)) * Math.min(Math.abs((S.unshiftOn && mode === 'sorted' ? 1 : 0) - (S.unshift ?? 0)), 0.03);   // the line-up slides over about half a second
    renderScreens(detector, { ...base, mode, trio, prefill: S.pfHidden ? null : S.prefill, d: S.setup.d, theory: screenTheory, V: S.pred.V, V0: S.pred.V0, phase: S.pred.phase, unshift: S.unshift }, top, bottom, detLabels);
    detHead(DET_HEAD[mode] ?? '', o);
  } else { detector.render({ ...base, subsetV: subsetVisibility() }, top, bottom, detLabels); detHead(["this run's clicks, by the number of collisions", "by number of collisions"], o); }
}
/** The line over the screens (a DOM line, so it counts as page words, not as a stage label; drawn on the canvas in render mode). */
const DET_HEAD = { single: ['Fringe contrast V: how deep the stripes are', 'Fringe contrast V'], trio: ['gas pressure (10⁻⁶ mbar) · fringe visibility', 'pressure (10⁻⁶ mbar) · visibility'], split: ['Fringe contrast: not struck against struck', 'not struck · struck'], pair: ['the same molecules from the same start, without collisions', 'same start, no collisions'], sorted: '' };   // the sorted view writes its own heading (one line per group)
/** The first of the variants that fits the width w at the given font (the last one otherwise). */
function fitVariant(list, w, font) { if (!Array.isArray(list)) return list; measureCtx ??= document.createElement('canvas').getContext('2d'); measureCtx.font = font; return list.find(t => measureCtx.measureText(t).width <= w) ?? list.at(-1); }
function detHead(text, o) {
  const el = $('detHead'); text = fitVariant(text, (o.cssW || el?.clientWidth || 270) - 12, '400 12px Inter, sans-serif');
  if (el && el.textContent !== text) el.textContent = text;
  if (!text || !o.cssW) return;   // render mode only: the output is the canvases
  const c = detector.c; c.save(); c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0); c.font = '400 11px Inter, sans-serif'; c.fillStyle = COLORS.dim; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(text, 6, 9); c.restore();
}
/** Many Worlds panel: the records of the molecule in view (sunburst, sector angle = Born weight) and the amount of branching. */
function renderBurst(now) {
  const st = S.story, cv = $('burst'); if (!cv) return;
  if (!st) {
    const last = mwFromRecord();
    if (!last) { drawSunburst(cv, S.lastModel ?? (S.lastModel = branchingModel(S.setup, S.pred, S.pred.nbar, { bins: screenBins() })), { path: [], rings: 0 }, S.dpr); $('burstNote').textContent = 'Waiting for a molecule.'; if (!$('branchCard').hidden) { drawBranchZoom($('branchZoom'), [], S.dpr); $('branchAccount').textContent = 'Waiting for a molecule.'; S.accountKey = ''; } return; }
    S.lastModel = last.model; drawSunburst(cv, last.model, last.fol, S.dpr, 1);
    if (!$('branchCard').hidden) { drawBranchZoom($('branchZoom'), S.mwHist, S.dpr); branchAccount(last, last.fol); }
    $('burstNote').innerHTML = `<b>Last molecule recorded:</b> ${last.fol.rings} rings written. Press Start to follow one molecule on the stage.`;
    return;
  }
  const sc = st.phase === 'landed' ? 1 : Math.max(0, st.s), fol = followedPath(st.model, st.mol.collisions, sc, st.mol.track.alive, st.phase === 'landed' ? st.hitBin ?? null : null);
  if (fol.rings !== st.rings) { st.rings = fol.rings; st.ringT = now; }
  S.lastModel = st.model;
  drawSunburst(cv, st.model, fol, S.dpr, Math.min(1, (now - (st.ringT ?? 0)) / 500));
  if (st !== S.mwLive) { S.mwLive = st; S.mwZoomT = now; }
  if (!$('branchCard').hidden) { drawBranchZoom($('branchZoom'), [...(S.mwHist ?? []), { model: st.model, fol }], S.dpr, { grow: Math.min(1, (now - (st.ringT ?? 0)) / 500), zoom: S.renderMode ? 1 : Math.min(1, (now - S.mwZoomT) / 1100) }); branchAccount(st, fol); }
  const H = st.model.H, Nmol = S.record.events.filter(e => !e.ghost).length, tot = Nmol * H;
  const key = `${fol.rings}/${Nmol}/${S.record.detected}/${H.toFixed(3)}`, pc = x => (x >= 0.995 ? '100' : x >= 0.01 ? (100 * x).toFixed(x >= 0.1 ? 0 : 1) : (100 * x).toPrecision(1));
  if (key !== st.noteKey) { st.noteKey = key;
    $('burstNote').innerHTML = `<b>This molecule:</b> ${fol.rings} of ${st.mol.track.alive ? 6 : 3} rings written (a quarter with no collision is a record too); the branch we follow has ${pc(fol.weight)} % of its weight.`;
    $('treeBits').textContent = `Branching entropy: ${H.toFixed(1)} bits per molecule (gas records ${st.model.Hgas.toFixed(1)}, G2 and the screen ${st.model.Hrest.toFixed(1)}) at ${screenBins()} screen bins (the screen's bins) and 5 kick bins; ${Nmol.toLocaleString('en-US')} sent, ${S.record.detected.toLocaleString('en-US')} on the screen: ${tot.toFixed(0)} bits.`; }
}
/** With no molecule on the stage (after a batch Send), the rings of the last 12 molecules of the record, rebuilt from their own
 *  draws as the stage would follow them; returns the newest, or null when the record is empty. */
function mwFromRecord() {
  const ev = S.record.events.filter(e => !e.ghost); if (!ev.length) return null;
  const key = `${S.batchId}/${ev.length}/${S.modelKey}`;
  if (S.mwRecKey !== key) { S.mwRecKey = key;
    if (S.mwHist?.at(-1)?.id !== ev.at(-1).id) {
      const w0 = S.setup.visWindow(), K = screenBins();
      S.mwHist = ev.slice(-12).map(e => {
        const dr = drawsOf(e.index), mol = storyMolecule(S.setup, dr, { seed: S.seed, ell: S.setup.ell, cloud: 1, siblings: false });
        const model = branchingModel(S.setup, S.pred, dr.nbar ?? S.pred.nbar, { T: mol.g2pass, bins: screenBins() }), alive = mol.track.alive;
        const hb = alive ? Math.min(K - 1, Math.max(0, Math.floor((e.hit + w0) / (2 * w0) * K))) : null;
        return { id: e.id, model, fol: followedPath(model, mol.collisions, 1, alive, hb) };
      });
    }
  }
  return S.mwHist?.at(-1) ?? null;
}
/** Many Worlds account: the entropy written so far (Born weights), 2^H, the followed branch, the allowed branches, a count at its resolution. */
function branchAccount(st, fol) {
  const Nmol = S.record.events.filter(e => !e.ghost).length, H = st.model.H, tot = Nmol * H, key = `${Nmol}/${H.toFixed(3)}/${S.mwDrawn ?? 0}/${fol.rings}`;
  if (key === S.accountKey) return; S.accountKey = key;
  const pow = x => { const e = Math.floor(x), m = 10 ** (x - e); return `${m.toFixed(1)} × 10<sup>${e.toLocaleString('en-US')}</sup>`; };
  const leaves = Math.log10(36 * (1 + 36 * screenBins())), T = st.model.g2.weights[0];
  $('branchAccount').innerHTML = `<p class="big">About 10<sup>${Math.round(tot * 0.30103).toLocaleString('en-US')}</sup> branches so far</p><p>Each molecule multiplies the number of branches by about ${Math.round(2 ** H).toLocaleString('en-US')}: about ${Math.round(2 ** st.model.Hgas).toLocaleString('en-US')} for the records its collisions leave in the gas, times about ${Math.round(2 ** st.model.Hrest).toLocaleString('en-US')} for G2 and the screen. Branches of unequal weight are counted by their weights (this is the branching entropy, ${tot.toLocaleString('en-US', { maximumFractionDigits: 0 })} bits: the number of branches is 2 to that power).</p><p>gas records: ${(Nmol * st.model.Hgas).toLocaleString('en-US', { maximumFractionDigits: 0 })} bits (the decoherence); G2 and the screen: ${(Nmol * st.model.Hrest).toLocaleString('en-US', { maximumFractionDigits: 0 })} bits (present without gas as well)</p><p class="dim">at ${screenBins()} screen bins (the screen's bins) and 5 kick bins</p>`
    + `<details><summary>What the rings and the numbers mean</summary>`
    + `<p>${S.record.detected.toLocaleString('en-US')} reached the screen, ${S.mwDrawn ?? 0} ${(S.mwDrawn ?? 0) === 1 ? 'was' : 'were'} drawn on the stage, the rest were stopped by G2 or recorded unseen. Each molecule's records: four quarters of the flight (neutral: no collision, amber: a kick), G2 (teal passed, grey stopped), the screen bin (of 16); each band is one molecule, drawn inside the followed branch of the one before.</p>`
    + `<p><b>2<sup>H</sup> ≈ ${Nmol ? pow(tot * Math.log10(2)) : '1'}</b> equally weighted branches would hold the same entropy; the branches are not equally weighted.</p>`
    + (S.mwDrawn ? `<p>The branch we follow through the ${S.mwDrawn} molecule${S.mwDrawn > 1 ? 's' : ''} drawn has weight ${pow(S.mwWeightLog)}; in Many Worlds the others are just as real.</p>` : '')
    + `<p class="dim">Allowed branches have nonzero Born weight; G2 stops ${pct((1 - T))} and that branch writes nothing more. Counting outcomes instead, 36 × (1 + 36 × ${screenBins()}) record sequences per molecule give 10<sup>${Math.round(leaves * Nmol).toLocaleString('en-US')}</sup> for ${Nmol.toLocaleString('en-US')} molecules: a number set by the bins chosen (the Tree of records uses coarser ones, 8 screen bins × 4 record classes), not a probability.</p></details>`
    + `<p>Each ring is one molecule, the newest outside. It fills the branch we followed through the molecule before, scaled up to the whole circle; sector angles are Born weights.</p>`
    + `<p>Written so far: ${Nmol.toLocaleString('en-US')} molecules sent, ${H.toFixed(1)} bits each. Probabilities come from the Born weights of the branches, never from counting them.</p>`;
}
/** Under the hood (the dock): joint state, ρ(x, x′) after the trace over the gas, γ and the fringes, the Wigner function. */
function renderHood() {
  const st = S.story, cap = (id, t) => setMathText($(id), t);   // formulas between $…$ typeset by KaTeX
  if (!st) { cap('hoodJointCap', 'Waiting for a molecule.'); return; }
  const mol = st.mol, S0 = S.setup, w = S0.visWindow(), sc = Math.max(0, Math.min(1, st.s)), M = 128;
  const at = (W, f, x) => { const t = (x - S0.x[0]) / S0.dx, i = Math.floor(t), a = t - i; if (i < 0 || i >= S0.N - 1 || !W.re[f]) return [0, 0]; return [(1 - a) * W.re[f][i] + a * W.re[f][i + 1], (1 - a) * W.im[f][i] + a * W.im[f][i + 1]]; };
  const passed = mol.collisions.filter(k => k.s <= sc), last = passed.at(-1), fNow = Math.round(sc * STORY_NS);
  const fj = last ? Math.max(0, Math.ceil(last.s * STORY_NS) - 1) : fNow, sq = 1 / (2 * S0.ell);
  // ρ: the ρ worker's unread state after a collision (its window, centred on the molecule); before it, ψψ* on the same spacing
  const red = S.reduced.get(st.e.index); let R = null, src = '';
  if (last && red?.rho) { let k = Math.round(sc * NF); while (k > 0 && !red.rho[k]) k--; R = red.rho[k] ?? null; if (R) src = 'after the trace over the gas'; }
  if (!R) { const h = S0.dx; let m0 = 0, m1 = 0; for (let i = 0; i < S0.N; i++) { const q = (mol.wave.re[fNow][i] ** 2 + mol.wave.im[fNow][i] ** 2); m0 += q; m1 += q * S0.x[i]; }
    const x0 = Math.max(-w, Math.min(w - M * h, m1 / Math.max(1e-30, m0) - M * h / 2)), data = new Float32Array(2 * M * M), v = Array.from({ length: M }, (_, k) => at(mol.wave, fNow, x0 + k * h));
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const [a, b] = v[i], [c2, d2] = v[j], o = 2 * (i * M + j); data[o] = a * c2 + b * d2; data[o + 1] = b * c2 - a * d2; }
    R = { data, M, x0, h }; src = last ? 'computing the traced state…' : 'a pure state, ψ(x)ψ*(x′)'; }
  const { x0, h } = R, rho = R.data, i0 = 0, i1 = M;
  drawJoint($('hoodJoint'), S.dpr, { psi: x => at(mol.wave, fj, x), xa: x0 + i0 * h, xb: x0 + i1 * h, sq, entangled: !!last });
  cap('hoodJointCap', last ? `At the last collision (s = ${last.s.toFixed(2)}): $\\Psi(x, q) = \\psi(x)\\,\\sqrt{p(q)}\\,e^{iqx}$, x the molecule, q the momentum the collision gives the molecule (the ${G()} carries −q). The phase bands tilt: each kick goes with its own tilt of the wave, so the two are entangled. Hue: phase.`
    : 'No collision yet: the molecule and a ' + G() + ' about to strike are independent, Ψ = ψ(x)·χ(q) (no tilt). Hue: phase, brightness: |Ψ|. The kick model is the teaching kick (Gaussian, 1/2ℓ).');
  // 2. ρ(x, x′): pure until the first collision, then the ρ worker's unread state (each collision: ρ → η(x − x′) ρ)
  const sep = mol.xi * gPath(sc);
  drawRho($('hoodRho'), S.dpr, { rho, M, i0, i1, h, x0, sep });
  const gNow = passed.reduce((g, k) => g * k.eta, 1);
  cap('hoodRhoCap', `s = ${sc.toFixed(2)}, ${src}. Blue and pink lines: |x − x′| = ${sep.toFixed(2)} µm, the two paths of one fringe. Each collision multiplies ρ by $\\eta(x - x') = e^{-(x - x')^2/8\\ell^2}$, ℓ = ${(S0.ell * 1000).toFixed(0)} nm: the ridges fade.`);
  // 2. ρ at the last collision's plane: just before (the ρ worker's state there, or ψψ* before the first collision) and just after (× η(x − x′))
  if (last) {
    const kk = last.s * NF; let RB = null; if (red?.rho && passed.length > 1) { let k = Math.floor(kk - 1e-9); while (k > 0 && !red.rho[k]) k--; if (k > passed.at(-2).s * NF) RB = red.rho[k] ?? null; }
    if (!RB) { const h2 = S0.dx, fb = fj; let m0 = 0, m1 = 0; for (let i = 0; i < S0.N; i++) { const q = mol.wave.re[fb][i] ** 2 + mol.wave.im[fb][i] ** 2; m0 += q; m1 += q * S0.x[i]; }
      const xs = m1 / Math.max(1e-30, m0) - M * h2 / 2, v = Array.from({ length: M }, (_, k) => at(mol.wave, fb, xs + k * h2)), data = new Float32Array(2 * M * M);
      for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const [a, b] = v[i], [c2, d2] = v[j], o = 2 * (i * M + j); data[o] = a * c2 + b * d2; data[o + 1] = b * c2 - a * d2; }
      RB = { data, M, x0: xs, h: h2 }; }
    const key = `${THEME.version}/${st.e.index}/${last.s}/${RB.data === S.pairSrc ? 1 : 0}`;
    if (key !== S.pairKey || RB.data !== S.pairSrc) { S.pairKey = key; S.pairSrc = RB.data;
      const Mb = RB.M, hb = RB.h, after = new Float32Array(RB.data.length), sep2 = mol.xi * gPath(last.s);
      for (let i = 0; i < Mb; i++) for (let j = 0; j < Mb; j++) { const e2 = Math.exp(-(((i - j) * hb) ** 2) / (8 * S0.ell * S0.ell)), o = 2 * (i * Mb + j); after[o] = RB.data[o] * e2; after[o + 1] = RB.data[o + 1] * e2; }   // the collision: ρ → η(x − x′) ρ
      let ip = 0, pk = -1; for (let i = 0; i < Mb; i++) { const q = RB.data[2 * (i * Mb + i)]; if (q > pk) { pk = q; ip = i; } }
      const n = Math.max(24, Math.min(Mb, Math.round(6 * sep2 / hb))), i0 = Math.max(0, Math.min(Mb - n, ip - Math.floor(n / 2)));
      S.pair = { before: RB.data, after, M: Mb, i0, n, h: hb, x0: RB.x0, sep: sep2 }; }
    drawRhoPair($('hoodRhoPair'), S.dpr, S.pair);
    cap('hoodPairCap', `At s = ${last.s.toFixed(2)} the two paths of one fringe are ${S.pair.sep.toFixed(2)} µm apart (blue, pink). The ${G()}'s record multiplies ρ by $\\eta(x - x') = e^{-(x - x')^2/8\\ell^2}$: the ridges between the paths fade${passed.length > 1 ? '' : ' (before it: the pure state ψψ*)'}; the diagonal, where it can land, stays.`);
  } else { $('hoodRhoPair').hidden = true; cap('hoodPairCap', 'No collision yet: ρ = ψ(x)ψ*(x′) keeps its coherence between the paths; the panel below shows it.'); }
  if (last) $('hoodRhoPair').hidden = false;
  // 3. γ along the flight and the fringes
  drawGauge($('hoodGauge'), S.dpr, { collisions: mol.collisions, sc, V0: S.pred.V0, V: S.pred.V });
  const sci = x => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${m.toFixed(1)} × 10${String(e).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`; };
  cap('hoodGaugeCap', `γ = ${gNow < 0.001 ? sci(gNow) : gNow.toFixed(3)} after ${passed.length} collision${passed.length === 1 ? '' : 's'}: this molecule's record history leaves fringes of ${(100 * S.pred.V0 * gNow).toFixed(gNow < 0.1 ? 1 : 0)} % (${(100 * S.pred.V0).toFixed(0)} % × γ). Averaged over all molecules at this pressure: ${(100 * S.pred.V).toFixed(0)} %.`);
  // 4. the Wigner function (experts)
  const on = $('hoodWigner').checked; $('hoodWignerCv').hidden = $('hoodWignerCap').hidden = !on;
  if (on) { const key = `${st.e.index}/${fNow}/${src}/${x0.toFixed(3)}`; if (key !== S.wigKey) { S.wigKey = key; S.wig = wigner(rho, M, h, { P: 112 }); }
    drawWigner($('hoodWignerCv'), S.dpr, { ...S.wig, M, i0, i1, x0, h });
    cap('hoodWignerCap', 'W(x, p) = (1/π)∫ρ(x+y, x−y) exp(−2ipy) dy, p in rad/µm. Violet: negative, the mark of the wave being in several places at once (after G2); a collision fades it, leaving the positive parts of a mixture.'); }
}
function setBottom(which) {
  S.bottom = S.bottom === which ? null : which;
  bottom.classList.toggle('collapsed', !S.bottom);
  for (const b of document.querySelectorAll('[data-bottom]')) b.setAttribute('aria-pressed', String(b.dataset.bottom === S.bottom));
  for (const el of bottom.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== S.bottom;
  if (S.bottom === 'plots') defaultPlots();
  const want = { tree: 340, plots: 330, lab: 330 }[S.bottom]; if (want && layout.get().bottom < want) layout.set({ bottom: want });   // room for the panel (the layout keeps the stage at 55 % or more)
  requestAnimationFrame(layoutChanged);
}
for (const b of document.querySelectorAll('[data-bottom]')) b.addEventListener('click', () => setBottom(b.dataset.bottom));
$('mwPanelMode').addEventListener('click', ev => { const m = ev.target.closest('[data-mwp]')?.dataset.mwp; if (!m) return; $('treeCard').hidden = m !== 'tree'; $('branchCard').hidden = m === 'tree'; $('treeTools').hidden = m !== 'tree';
  for (const b of $('mwPanelMode').querySelectorAll('[data-mwp]')) b.setAttribute('aria-pressed', String(b.dataset.mwp === m)); S.accountKey = ''; requestAnimationFrame(layoutChanged); });
for (const el of bottom.querySelectorAll('[data-for]')) el.hidden = true;

const plots = new PlotManager($('plotsBody'));
const PLOT_SHORT = { sampled: 'Predicted vs sampled pattern', visibility: 'Visibility vs pressure', decay: 'Path coherence γ vs collisions', entropy: 'Branching entropy', rate: 'Localisation rate Γ(Δx)', gases: 'p₀ for each gas', talbot: 'Talbot–Lau resonance', collisions: 'Gas records per molecule', coherence: 'Coherence along the flight', counts: 'Clicks vs time', g3scan: 'G3 mask scan' };   // the picker's short names; the card shows the full title
for (const kind of PLOT_ORDER) { const o = document.createElement('option'); o.value = kind; o.textContent = PLOT_SHORT[kind] ?? PLOTS[kind].title; o.title = PLOTS[kind].title; $('addPlot').append(o); }
plots.onChange = () => { for (const o of $('addPlot').options) o.disabled = plots.has(o.value); const free = [...$('addPlot').options].find(o => !o.disabled); if (free && $('addPlot').selectedOptions[0]?.disabled) $('addPlot').value = free.value; };
$('addPlotBtn').addEventListener('click', () => plots.add($('addPlot').value));
$('foldPlots').addEventListener('click', () => { const fold = [...plots.cards.values()].some(c => !c.el.classList.contains('folded')); plots.foldAll(fold); $('foldPlots').textContent = fold ? 'Show all' : 'Fold all'; });
$('closePlots').addEventListener('click', () => { for (const k of [...plots.cards.keys()]) plots.remove(k); });
plots.onHover = () => {};
function defaultPlots() { if (S.plotsTouched) return; for (const k of [...plots.cards.keys()]) plots.remove(k); for (const k of PLOT_DEFAULTS[S.view]) plots.add(k); S.plotsTouched = false; }
$('plotsBody').addEventListener('click', ev => { if (ev.target.dataset?.act) S.plotsTouched = true; });
$('addPlotBtn').addEventListener('click', () => { S.plotsTouched = true; }); $('closePlots').addEventListener('click', () => { S.plotsTouched = true; });
defaultPlots();
let plotT = 0;
/** γ = Π η(ξ g(s_j)) and the number of collisions of the run's molecules (the last 1,500), cached per molecule. */
function recordGammas() {
  const out = [], ev = S.record.events, xi = pathSeparation(S.setup.d, S.setup.v, S.setup.L, S.setup.mass), cache = S.gammaCache ??= new Map();
  if (S.gammaKey !== S.modelKey + '/' + S.seed) { cache.clear(); S.gammaKey = S.modelKey + '/' + S.seed; }
  for (let i = Math.max(0, ev.length - 1500); i < ev.length; i++) { const e = ev[i]; if (e.ghost) continue; let g = cache.get(e.index);
    if (!g) { const t = drawsOf(e.index).times; g = { k: t.length, g: t.reduce((a, s) => a * etaGauss(xi * gPath(s), S.setup.ell), 1) }; cache.set(e.index, g); }
    out.push(g); }
  return out;
}
function focusGamma() { const st = S.story; if (!st) return null; const sc = Math.min(1, Math.max(0, st.s)), p = st.mol.collisions.filter(c => c.s <= sc); return { k: p.length, g: p.reduce((a, c) => a * c.eta, 1) }; }
function renderPlots(now) {
  if (S.playing && now - plotT < 150) return;
  plotT = now;
  plots.render({ setup: S.setup, prm: S.prm, pred: S.pred, record: S.record, w: S.setup.visWindow(), bins: S.bins, theoryBins, countHistory: S.countHistory, focusTimes: S.focus ? drawsOf(S.focus.index).times : [], focusKey: S.focus?.index, modelKey: S.modelKey, xi: pathSeparation(S.setup.d, S.setup.v, S.setup.L, S.setup.mass), gammas: recordGammas, focusGamma: focusGamma(), surprisal: S.surprisal ?? [], H1: (S.lastModel ?? S.story?.model)?.H ?? 0 }, S.dpr);
}
const lab = new CollisionLab({ joint: $('labJoint'), rho: $('labRho'), readout: $('labReadout'), slider: $('labFrame'), play: $('labPlay'), presetButtons: [...document.querySelectorAll('[data-preset]')], status: t => { $('labReadout').textContent = t; } });

const tree = new ForkTreeView($('treeCanvas'));
const binText = b => { const w = S.setup.visWindow(), K = S.treeBins; return `x ${(-w + 2 * w * b / K).toFixed(1)}…${(-w + 2 * w * (b + 1) / K).toFixed(1)} µm`; };
tree.setBinText(binText);
function treeModel() {
  const key = `${S.modelKey}/${S.treeBins}/${S.treeMolecules}`;
  if (S.treeKey !== key) { S.treeT = recordTree(S.setup, S.pred, recordH(), { bins: S.treeBins, molecules: S.treeMolecules }); S.treeKey = key; tree.setTree(S.treeT); tree.setMolecules(S.treeMolecules); tree.zoomTo([]); S.followKey = ''; }
  return S.treeT;
}
/** The records of the last G detected molecules, [[gas-record class k, screen bin b], …], oldest first. */
function followedRecords() {
  const T = S.treeT, w = S.setup.visWindow(), hits = S.record.hits.slice(-S.treeMolecules);
  return hits.map(id => { const e = S.record.events[id]; return [Math.min(T.classes.length - 1, e.ncol), Math.min(S.treeBins - 1, Math.max(0, Math.floor((e.hit + w) / (2 * w) * S.treeBins)))]; });
}
const followed = () => followedRecords().flat();
function renderTree() {
  const T = treeModel(), recs = followedRecords(), fol = recs.flat(), stemMode = S.treeMode === 'followed' && S.treeSel === null && fol.length > 0;
  const sel = S.treeSel ?? (S.treeMode === 'followed' && fol.length ? fol : null);
  if (stemMode) {   // a detection grows a new generation at the tip over 0.6 s of wall-clock time (the run may stop at that hit)
    const hits = S.record.hits, last = hits.at(-1), now = performance.now();
    if (last !== S.stemLast) { S.stemSlid = S.stemLast !== undefined && hits.length > S.treeMolecules; S.stemLast = last; S.stemT0 = now; }
    const older = hits.length - recs.length;
    tree.setStem({ records: recs, grow: Math.min(1, (now - (S.stemT0 ?? 0)) / 600), slid: !!S.stemSlid, older, number: i => older + i + 1 });
  } else tree.setStem(null);
  tree.select(sel); tree.draw(S.dpr);
  const key = JSON.stringify([sel, tree.zoom, S.treeKey, stemMode]);
  if (key !== S.followKey) { S.followKey = key; updateTreeText(T, sel, stemMode ? recs : null); }
  const ck = `${S.treeKey}/${S.record.detected}`; if (ck !== S.countKey) { S.countKey = ck; updateBranchCount(T); }
}
/** The number of record branches so far, at the tree's resolution (record-tree.js, branchCount), in the tree's head. */
function updateBranchCount(T) {
  const n = S.record.detected, c = branchCount(T, n), K = S.treeBins;
  const t = branchCountText(c), num = t.exponent === null ? t.text : `${t.mantissa} × 10<sup>${t.exponent}</sup>`;
  $('branchCountNum').innerHTML = `<b>${num}</b> record branch${c.exact === 1n ? '' : 'es'}`;
  $('branchCountNote').textContent = `at ${K} screen bins × ${c.classes} record class${c.classes === 1 ? '' : 'es'} per click, after ${n.toLocaleString('en-US')} click${n === 1 ? '' : 's'}`;
}
function updateTreeText(T, node, stemRecs = null) {
  const w = S.setup.visWindow(), path = node ?? [], K = S.treeBins;
  const label = p => p.map((v, i) => (i % 2 === 0 ? `molecule ${i / 2 + 1}: ${v}${T.classes[v].last ? '+' : ''} record${v === 1 ? '' : 's'}` : `x ${(-w + 2 * w * v / K).toFixed(1)}…${(-w + 2 * w * (v + 1) / K).toFixed(1)} µm`));
  const crumbs = $('treeCrumbs'); crumbs.textContent = ''; crumbs.hidden = !!stemRecs || !path.length;   // shown for a selected branch; the stem names its molecules itself
  ['Global', ...label(path)].forEach((t, i, all) => {
    if (i) { const s = document.createElement('span'); s.textContent = '›'; crumbs.append(s); }
    const b = document.createElement('button'); b.textContent = t;
    if (i === all.length - 1) b.setAttribute('aria-current', 'location');
    else b.addEventListener('click', () => { S.treeSel = i ? path.slice(0, i) : null; tree.zoomTo(i ? path.slice(0, i - 1) : []); if (!i) { S.treeMode = 'global'; syncTreeMode(); } S.followKey = ''; });
    crumbs.append(b);
  });
  let weight = 1; path.forEach((v, i) => { weight *= i % 2 === 0 ? T.classes[v].weight : T.classes[path[i - 1]].bins[v]; });
  const R1 = T.recordOverlap, deg = (Math.acos(R1) * 180 / Math.PI).toFixed(0), pc = x => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)} %`;
  if (stemRecs) {   // the followed history, one line per molecule
    const older = S.record.hits.length - stemRecs.length, rec = (k, last) => `${k}${last ? '+' : ''} record${k === 1 && !last ? '' : 's'}`;
    $('branchPanel').innerHTML = '<h3>Followed history</h3>' + stemRecs.map(([k, b], i) => `<p><b>molecule ${(older + i + 1).toLocaleString('en-US')}:</b> ${rec(k, T.classes[k].last)} (${pc(T.classes[k].weight)}) → ${binText(b)} (${pc(T.classes[k].bins[b])})</p>`).join('')
      + `<p><b>Weight of this history:</b> ${(100 * weight).toPrecision(3)} % over these ${stemRecs.length} molecule${stemRecs.length === 1 ? '' : 's'}.</p>`
      + `<p>Each molecule splits every branch again: a gas-record fork that opens by arccos R₁ = ${deg}° (R₁ = ${R1.toFixed(3)}, the surviving fringe fraction), then a fan over the screen bins. The stem is the branch whose records are on the detector; the others are drawn dimmed and exist as well.</p>`;
  } else {
    const k = path.length ? path[path.length % 2 ? path.length - 1 : path.length - 2] : null, I1 = IGauss(S.setup.ell, pathSeparation(S.setup.d, S.setup.v, S.setup.L, S.setup.mass));
    $('branchPanel').innerHTML = `<h3>${path.length ? 'Branch' : 'Global state'}</h3><p><b>Weight:</b> ${(100 * weight).toPrecision(3)} %</p>`
      + (k !== null ? `<p><b>Records:</b> ${k}${T.classes[k].last ? ' or more' : ''}; fringe visibility ${(100 * visibility(recordH()[k].c)).toFixed(1)} %</p>` : '')
      + `<p><b>Fringe fraction:</b> R₁ = ${R1.toFixed(3)} (fork opening ${deg}°); one collision ⟨I₁⟩ = ${I1.toFixed(3)}</p>`;
  }
  $('treeFoot').textContent = `The count above multiplies the outcomes each click could have had at this resolution; finer bins give a larger count. It says nothing about probabilities: those are the Born weights (branch thickness). The tree draws the last ${S.treeMolecules === 1 ? 'click' : S.treeMolecules + ' clicks'}, ${((4 * K) ** S.treeMolecules).toLocaleString('en-US')} possible record histories at ${K} bins × 4 record classes.`;
}
function syncTreeMode() { for (const b of document.querySelectorAll('#treeMode [data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === S.treeMode)); }
for (const b of document.querySelectorAll('#treeMode [data-mode]')) b.addEventListener('click', () => { S.treeMode = b.dataset.mode; S.treeSel = null; tree.zoomTo([]); syncTreeMode(); S.followKey = ''; });
$('treeBins').addEventListener('change', e => { S.treeBins = Number(e.target.value); S.treeSel = null; });
$('treeDepth').addEventListener('change', e => { S.treeMolecules = Number(e.target.value); S.treeSel = null; });
$('treeCanvas').addEventListener('click', ev => {
  const r = $('treeCanvas').getBoundingClientRect(), hit = tree.hit(ev.clientX - r.left, ev.clientY - r.top);
  if (!hit) return; S.treeSel = hit.path; tree.zoomTo(hit.path.slice(0, Math.max(0, hit.path.length - 1))); S.followKey = '';
});

// ------------------------------------------------------------------ toolbar (shared icons) with our recording popover
const recDialog = document.createElement('dialog'); recDialog.className = 'qontic-record-dialog qapp-record';
recDialog.innerHTML = `<div class="qontic-record-heading"><h2>Record</h2><button type="button" data-close aria-label="Close">✕</button></div>
  <label>Region <select id="recRegion"><option value="experiment">Stage and detector</option><option value="dashboard">Full dashboard</option></select></label>
  <label>Frame rate <select id="recFps"><option>15</option><option selected>30</option><option>60</option></select></label>
  <label>Resolution <select id="recSize"><option value="native" selected>Native</option><option value="720">1280 × 720</option><option value="1080">1920 × 1080</option></select></label>
  <div class="run-row"><button type="button" class="qontic-app-toggle" id="picture">Picture</button><button type="button" class="qontic-app-toggle" id="record" aria-pressed="false">Record</button></div>
  <a class="qontic-app-toggle" id="saveVideo" hidden>Save video</a><p class="ctl-note" id="recStatus" role="status"></p>`;
document.body.append(recDialog);
recDialog.querySelector('[data-close]').addEventListener('click', () => recDialog.close());
mountMedia({ picture: $('picture'), record: $('record'), save: $('saveVideo'), region: $('recRegion'), fps: $('recFps'), size: $('recSize'), status: t => { $('recStatus').textContent = t; } });
mountQonticMedia({ stage: $('stage'), controls: ctl, filename: 'gas-decoherence', labelNode: viewLabel, scaleControl: { getVisible: () => !!S.scaleOn, setVisible: v => { S.scaleOn = !!v; } }, getCanvases: () => [overlay, $('detector')], onRecord: () => recDialog.showModal() });
{ // the 2D | 3D switch sits with the template's buttons at the top right (as in N-Slits), not in the controls
  const bar = document.getElementById('qontic-media-tools'), ref = bar?.querySelector('button');
  if (bar && ref) {
    const b = document.createElement('button'); b.type = 'button'; b.className = ref.className; b.id = 'dim3d'; b.dataset.levelMin = 'expert'; b.setAttribute('aria-pressed', 'false');   // 2.14.0: the 3D view is an Expert tool
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 15 6-5 5 3 7-6v9l-7 5-5-3-6 4z"/><path d="M3 15v7m6-12v8m5-5v8m7-14v9"/></svg>';
    b.addEventListener('click', () => { if (!S.loading3d) setMode3d(!S.mode3d); });
    bar.insertBefore(b, ref); sync3dControls();
  }
}

// ------------------------------------------------------------------ replay files
const REPLAY = 'qontic-gas-decoherence-replay';
function exportReplay() {
  return { schema: REPLAY, version: 1, app: APP_VERSION, created: new Date().toISOString(), interpretation: S.view, seed: S.seed, params: { ...S.prm },
    launched: S.record.events.filter(e => !e.ghost).map(e => e.index), landing_order: [...S.record.events].filter(e => e.landed && !e.ghost).sort((a, b) => a.landSeq - b.landSeq).map(e => e.id),
    expect: { hits: S.record.hits.length, x_um: Array.from(S.record.hitCoordinates(), v => +v.toFixed(6)) } };
}
async function importReplay(r) {
  if (!r || r.schema !== REPLAY) throw new Error('This file is not a gas-decoherence replay.');
  setPlaying(false); S.seed = r.seed; S.raw = { ...DEFAULTS, ...r.params }; syncControls(); rebuild(); S.ghost = null; resetRecord();
  const n = r.launched.length;
  if (r.launched.some((k, i) => k !== i)) throw new Error('Unsupported launch order.');
  const batch = await new Promise((res, rej) => { const id = `import-${Date.now()}`; const h = ({ data }) => { if (data.id !== id) return; sim.removeEventListener('message', h); data.error ? rej(new Error(data.error)) : res(data); }; sim.addEventListener('message', h); sim.postMessage({ id, params: S.prm, seed: S.seed, first: 0, count: n }); });
  for (let i = 0; i < n; i++) S.record.add({ index: i, alive: !!batch.alive[i], hit: Number.isNaN(batch.hit[i]) ? null : batch.hit[i], ncol: batch.ncol[i] }, { tEmit: 0, flight: 0, view: r.interpretation });
  r.landing_order.forEach((id, i) => S.record.land(S.record.events[id], i * 1e-3));
  S.countHistory = [[0, 0], [0.001, S.record.detected]];
  addEnsemble(n);
  const x = S.record.hitCoordinates(), ok = x.length === r.expect.hits && Array.from(x).every((v, i) => Math.abs(v - r.expect.x_um[i]) < 1e-6);
  changeInterpretation(r.interpretation);
  status(ok ? `Replay imported: ${S.record.detected.toLocaleString('en-US')} clicks reproduced exactly (seed ${r.seed}).` : 'Replay imported, but the clicks differ from the file.');
  return ok;
}
function syncControls() { for (const [id, key] of PHYS) $(id).value = S.raw[key]; $('gas').value = S.raw.gas; $('model').value = S.raw.model; $('seed').value = S.seed; }
function download(name, text) { const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
$('exportReplay').addEventListener('click', () => { const r = exportReplay(); download(`qontic-gas-decoherence-replay-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`, JSON.stringify(r)); status(`Replay exported: ${r.launched.length} molecules, ${r.expect.hits} clicks.`); });
$('importReplayBtn').addEventListener('click', () => $('importReplay').click());
$('importReplay').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await importReplay(JSON.parse(await f.text())); } catch (err) { status('Replay not imported: ' + err.message); } });

// ------------------------------------------------------------------ loop and start
let last = performance.now(), fpsT = last, fpsN = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  try { advance(dt); render(now); } catch (err) { if (!S.renderError) { S.renderError = true; console.error(err); } }
  fpsN++;
  if (now - fpsT > 1000) { S.fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; if (S.debug) viewLabel.textContent = `${VIEW_LABEL[S.view]} · ${S.fps.toFixed(0)} fps`; }
  requestAnimationFrame(frame);
}
rebuild();
if (urlAsked.length) { for (const k of urlAsked) S.raw[k] = S.prm[k]; syncControls(); updateReadouts(); }   // the link's values, as clamped
S.uiBuilt = true; changeInterpretation(S.view);
if (!S.renderMode) {
  if (params.get('run') === '1') runStory(); else caption('“Send one molecule” shows what happens to a single C₇₀. “Add 1,000 to the statistics” fills the screen at once.', 'sec-stage');   // 2.2.1: opens paused, so the student chooses: one molecule, a thousand, or Start for one after another; ?run=1 starts on opening
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ render mode (renderer=video): deterministic frames for clips
// Time comes from the frame index (fixed steps of 1/fps), random numbers from the seeded generators, nothing from the wall
// clock. The stage and the detector are drawn off screen at size × supersample and downsampled into one output canvas. A frame
// wider than 1920 px is laid out as the 1920 px page at a higher pixel density (3840 × 2160 looks like 1920 × 1080 at 2×), so
// text and lines keep their size relative to the frame.
// Canvas text is drawn at weight 400 in this mode (regularWeight). Inter is a variable font, and Chrome instantiates its
// weights 500 and 600 a few grey levels differently from page to page when the machine is busy: two pages then disagree
// in about 150 pixels of the labels, with every face loaded. Weight 400 is the font's default instance, the same everywhere.
const R = { out: null, stageC: null, detC: null, k: 0 };
function supportsWeight(descriptor, weight) {
  const [low, high = low] = String(descriptor).split(/\s+/).map(Number);
  return low <= weight && weight <= high;
}
function regularWeight(ctx) {
  const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font');
  Object.defineProperty(ctx, 'font', { get: () => d.get.call(ctx), set: v => d.set.call(ctx, String(v).replace(/^\s*(?:500|600|700|bold)\b/, '400')) });
  return ctx;
}
window.__qonticRender = {
  async setup(opts = {}) {
    const { width = 3840, height = 2160, supersample = 2, seed = 1, view = 'orthodox', mode3d = false, fps = 60, speed = 2, scenario = 'default', params = {}, prefill = 0, earlier = false, camera = 'auto' } = opts;
    S.renderShot = ['auto', 'wide', 'side', 'top', 'follow', 'g2', 'screen'].includes(camera) ? camera : 'auto'; S.scene3d?.setShot(S.renderShot, { snap: true });
    // physical parameters over the defaults (p in 10⁻⁶ mbar, gas, T, …); a change rebuilds the model as the controls do
    const {flowCount=100,vacuumPath=true,labels=false,showPositionCounts=true,earlier:earlierP=false,...physical}=params;
    $('flowCount').value=String(flowCount);
    $('vacuumPath').checked=vacuumPath; S.twinOn = vacuumPath;
    S.labelsOn=labels;
    const raw = { ...DEFAULTS, ...physical };
    if (JSON.stringify(raw) !== JSON.stringify(S.raw)) { S.raw = raw; rebuild(); syncControls(); }
    Object.assign(R, { opts, width, height, ss: supersample, fps, k: 0, stageW: Math.round(width * 0.8), scale: Math.max(1, width / 1920) });
    R.detW = width - R.stageW;
    R.out = Object.assign(document.createElement('canvas'), { width, height });
    R.stageC = Object.assign(document.createElement('canvas'), { width: R.stageW * supersample, height: height * supersample });
    R.detC = Object.assign(document.createElement('canvas'), { width: R.detW * supersample, height: height * supersample });
    regularWeight(R.stageC.getContext('2d')); regularWeight(R.detC.getContext('2d'));
    S.dpr = supersample * R.scale; S.seed = seed; S.speed = speed; S.gas.reset(seed); S.emitAcc = 0; S.instant = false; S.ghost = null; S.time = 0;
    if (scenario !== 'default') throw new Error('unknown scenario ' + scenario);
    // every glyph subset the canvases draw (Inter's Greek and symbol subsets load lazily), so frame 0 already has its final fonts
    await Promise.all([400, 500, 600].map(w => document.fonts.load(`${w} 12px Inter`, 'Aa0 γ µ ÷ − × ≥ κ η ρ ψ Γ ⟨⟩ ⁻¹²³⁴⁵⁶'))).catch(() => {});
    await document.fonts.ready;
    const inter = [...document.fonts].filter(f => f.family.replace(/["']/g, '') === 'Inter' && f.status === 'loaded');   // check() is also true when no Inter face exists
    const fonts = [400, 500, 600].every(w => inter.some(f => supportsWeight(f.weight, w)) && document.fonts.check(`${w} 12px Inter`, 'Aa0 γ µ ÷ −'));
    if (!fonts) console.error('render mode: the Inter font is not loaded, so text would be drawn in a fallback font');
    geom = storyGeometry(R.stageW / R.scale, height / R.scale); resetRecord(); changeInterpretation(view); configureGas();
    if (mode3d) await setMode3d(true); else if (S.mode3d) await setMode3d(false);
    if (prefill > 0) await prefillRecord(prefill);
    S.renderPrefill = false; S.prefill = null; S.caption = null;   // the screen's earlier molecules (computed in workers; awaited, so frame 0 is the same every time)
    for (let k = 0; !S.carpetC && k < 3000; k++) await new Promise(r => setTimeout(r, 10));   // the faint average of many molecules, before frame 0
    if (S.renderPrefill) { requestPrefill(); for (let k = 0; (!S.prefill || S.trio?.some(t => !t.current && !t.pf)) && k < 9000; k++) await new Promise(r => setTimeout(r, 10)); }
    S.time = 0; S.queue = Infinity; S.mode = 'story'; setPlaying(true);
    return { width, height, fps, fonts };
  },
  async frame(i) {   // any order: an earlier frame replays the run from its start (the run is deterministic)
    if (i < R.k) await window.__qonticRender.setup(R.opts);
    while (R.k < i) { advance(1 / R.fps); R.k++; if (S.mode3d && S.scene3d) S.scene3d.camStep(camState(), 1 / R.fps); }
    if (S.focus && S.reduced.has(S.focus.index) && !S.reduced.get(S.focus.index).done) await new Promise(res => { const t = setInterval(() => { if (!S.reduced.has(S.focus?.index) || S.reduced.get(S.focus.index).done) { clearInterval(t); res(); } }, 5); });   // the reduced state of the molecule in view, before drawing it
    const F2 = focusState(), g = geom, ss = R.ss * R.scale, sc = R.stageC.getContext('2d');
    if (S.mode3d && S.scene3d) { S.scene3d.update(scene3dData()); S.scene3d.render(g.W, g.H - g.status.h - 4, ss); sc.setTransform(1, 0, 0, 1, 0, 0); sc.fillStyle = COLORS.bg; sc.fillRect(0, 0, R.stageC.width, R.stageC.height); sc.drawImage(S.scene3d.canvas, 0, 0, R.stageC.width, R.stageC.height * (g.H - g.status.h - 4) / g.H);
      sc.setTransform(ss, 0, 0, ss, 0, 0); captionFlush(); drawStatusOnCanvas(sc, g); draw3dCaptionOnCanvas(sc, g);
    }
    else { sc.setTransform(ss, 0, 0, ss, 0, 0); storyStage.draw(sc, g, storyState(), stageLabels, ss); if (S.scaleOn) drawScale(sc, g); captionFlush(); drawStatusOnCanvas(sc, g); }
    detector.canvas = R.detC; detector.c = R.detC.getContext('2d');
    drawDetector({ dpr: ss, wallTime: S.time, cssW: R.detW / R.scale, cssH: R.height / R.scale }, g.top, g.bottom);
    const o = R.out.getContext('2d'); o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.fillStyle = COLORS.bg; o.fillRect(0, 0, R.width, R.height);
    o.drawImage(R.stageC, 0, 0, R.stageW, R.height); o.drawImage(R.detC, R.stageW, 0, R.detW, R.height);
  },
  canvas: () => R.out,
};
/** Render mode: n molecules through the worker before frame 0, as fast-forward does (same seed, same clicks). The ensemble carpet is
 *  awaited first, so the stage image does not depend on worker timing; the clicks are dated before the clip, so they do not flash. */
async function prefillRecord(n) {
  for (let k = 0; !(S.carpetC && S.carpetVac) && k < 3000; k++) await new Promise(r => setTimeout(r, 10));
  S.time = -60; S.queue = n; S.instant = true; setPlaying(true);
  while (S.queue > 0 || S.pending) { advance(0); await new Promise(r => setTimeout(r, 5)); }
  S.instant = false;
}

window.__deco = { runStory: () => runStory(),
  pickInfo: () => { const p = detector.pick, id = S.record.hits[Math.floor(S.record.hits.length / 2)]; if (!p || id === undefined) return null; const e = S.record.events[id]; return [p.x0 + 3 + (p.stripW - 6) * jitter(e.id), (p.top + p.bottom) / 2 - e.hit / p.w * (p.bottom - p.top) / 2, e.index]; },
  S, send, changeInterpretation, resetRecord: () => { S.ghost = null; resetRecord(); }, hits: () => Array.from(S.record.hitCoordinates()), detected: () => S.record.detected,
  ready: () => !!S.pred && S.frames > 1, idle: () => !S.playing && S.queue === 0 && !S.flights.size && !S.pending, layout: () => layout.get(),
  detectorData: () => detector.last, plotStats: () => ({ compute: { ...plots.computeCount }, draw: { ...plots.drawCount }, order: plots.order() }), plots,
  setBottom: which => { if (S.bottom !== which) setBottom(which); },   // opens that panel (Many Worlds may have opened the tree already); the buttons toggle
  showPage,
  exportReplay, importReplay, replayEvent, tree: () => ({ drawn: tree.segments.map(s => ({ path: s.path, depth: s.depth, weight: s.weight, p0: s.p0, p1: s.p1, aggregated: s.aggregated, stem: !!s.stem })), sel: S.treeSel, stem: tree.stem && { generations: tree.stem.records.length, grow: tree.stem.grow } }), treeModel: () => S.treeT,
};
window.__qonticAudit = {
  ready: () => !!S.pred && S.frames > 1,
  stage: () => $('stage'), detector: () => $('detectorCell'),
  flightRegion: () => { const r = overlay.getBoundingClientRect(), g = geom; return { x: r.left + g.g1X, y: r.top + g.top, w: g.g3X - g.g1X, h: g.bottom - g.top }; },
  labels: () => [...stageLabels.boxes(overlay), ...detLabels.boxes($('detector'))],
  insets: () => [],
  setView: v => changeInterpretation(v), run: n => send(n, { instant: true }),
};
window.__deco.setMode3d = setMode3d;

// ------------------------------------------------------------------ the "?" help pop-ups (KaTeX loaded on demand)
let katexLoading = null;
function loadKatexForHelp() {
  if (window.katex) return Promise.resolve();
  if (!document.querySelector('link[data-katex]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./vendor/katex/katex.min.css?v=2.14.2', import.meta.url).href; l.dataset.katex = ''; document.head.append(l); }
  return (katexLoading ??= loadScript(new URL('./vendor/katex/katex.min.js?v=2.14.2', import.meta.url).href));
}
const help = mountHelp({ pop: $('helpPop'), text: $('helpText'), eq: $('helpEq'), more: $('helpMore'), onMore: sec => { showPage(1); const go = () => physicsSection(sec)?.scrollIntoView({ block: 'start' }); setTimeout(go, 300); } });
if (!S.renderMode) loadKatexForHelp().then(() => typesetLeaves($('quiz'))).catch(() => {});

// ------------------------------------------------------------------ levels, Restore default settings, shortcuts (shared modules)
// Basic: pressure, gas, Send, Sort in Core; Display holds only the 3D view (off by default; the shared controls cannot hide the Display tab by level). Standard: the Advanced and Display tabs, the plots and the legend in the right
// column. Expert: the apparatus, replay, the Pilot Wave ensemble options, Under the hood, the collision lab, the derivations.
const ctlValue = el => el.type === 'checkbox' ? el.checked : el.value;
function levelSetting(id, min, value, event = null) {
  const el = $(id);
  return { id, min, value, get: () => ctlValue(el), set: v => {
    if (String(ctlValue(el)) === String(v)) return;
    if (el.type === 'range' && Math.abs(Number(el.value) - Number(v)) <= Number(el.step || 0) / 2 + 1e-9) return;   // the default lies between steps (mass 840.77 u): keep the model's value
    if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v);
    el.dispatchEvent(new Event(event ?? (el.type === 'range' ? 'input' : 'change')));
  } };
}
const levelSettings = [
  levelSetting('sendCount', 'standard', '1000'), levelSetting('gas', 'standard', DEFAULTS.gas), levelSetting('temperature', 'expert', String(DEFAULTS.T), 'input'), levelSetting('model', 'expert', DEFAULTS.model),
  levelSetting('seed', 'expert', '1'), levelSetting('scale', 'expert', 'teaching'),
  levelSetting('detView', 'standard', 'all'), levelSetting('bins', 'standard', '100'), levelSetting('trailsOn', 'expert', false), levelSetting('colByCol', 'standard', true), levelSetting('gasDepth', 'expert', '7'), levelSetting('gasSpeeds', 'expert', 'slow'), 
  levelSetting('crests', 'expert', true), levelSetting('drawn', 'expert', '40', 'input'), levelSetting('vacuumPath', 'standard', true),
  ...['d', 'v', 'dv', 'L', 'a', 'g2', 'ell', 'mass', 'strength', 'det', 'screen'].map(id => levelSetting(id, 'expert', String(DEFAULTS[id]), 'input')),
  levelSetting('fastForward', 'expert', false), levelSetting('pathsToggle', 'expert', false), levelSetting('slowMo', 'standard', true), levelSetting('colorMode', 'expert', 'crests'), levelSetting('cloudToggle', 'expert', false),
  levelSetting('pcolor', 'expert', 'opening'), levelSetting('ensemblePaths', 'expert', false), levelSetting('arrowsToggle', 'expert', false),
  levelSetting('moleculePanel', 'expert', false), levelSetting('showStops', 'standard', false), levelSetting('hoodWigner', 'expert', false), levelSetting('probeColor', 'expert', '#ffffff', 'input'), levelSetting('gasColor', 'expert', '#f0a24a', 'input'),
];
const levels = mountQonticLevels({
  controls: ctl, storageKey: 'qontic-gas-decoherence', settings: levelSettings,
  minimumLevel: () => EXPERT_KEYS.some(k => params.has(k)) ? 'expert' : params.get('scale') === 'lab' || ['seed', 'T', 'model'].some(k => params.has(k)) ? 'expert' : 'basic',   // a link opens at the level that shows its settings
  onChange: level => { shareState(); if (level === 'basic' && S.bottom) setBottom(S.bottom); if (level !== 'expert' && (S.bottom === 'lab' || S.bottom === 'tree')) setBottom(S.bottom); if (level !== 'expert' && S.mode3d) setMode3d(false); sendLabel(); requestAnimationFrame(layoutChanged); },
});
mountQonticDefaults({ host: $('controls'), clear: () => { levels.forget(); try { localStorage.removeItem('qontic-gas-decoherence-layout'); } catch { /* storage blocked */ } },
  title: 'Put every setting back to its first-visit value, the level (Basic) and the panel sizes included' });
mountQonticShortcuts({
  togglePlayback: () => (S.playing ? setPlaying(false) : ctl.dispatchEvent(new CustomEvent('qontic:start'))),
  reset: clearScreen,
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});

// ------------------------------------------------------------------ the Quiz tab (js/quiz.js)
const quiz = S.renderMode ? null : mountGasQuiz({ panel: $('quiz'), tab: $('quizTab'), simulationTab: document.querySelector('button[data-page="0"]'), app: {
  setView: v => { changeInterpretation(v); ctl.setAttribute('interpretation', CODE_OF[v]); },
  setGas: g => { S.raw.gas = g; $('gas').value = g; rebuild(); },
  setPressure: p => { S.raw.p = p; $('pressure').value = String(p); rebuild(); },
  setSorted, send: n => send(n), start: () => { runStory(); caption('One molecule after another: watch for a gas molecule striking it on the way to the screen.', 'sec-kicks'); }, showPage,
  setDetView: v => { S.detView = v; $('detView').value = v; $('sortBtn').setAttribute('aria-pressed', String(v === 'sorted')); $('splitBtn').setAttribute('aria-pressed', String(v === 'split')); },
  clear: () => { S.ghost = null; resetRecord(); S.queue = 0; setPlaying(false); },
  predict: q => predict(S.setup, parseParams({ ...S.prm, ...q }), 241),
} });

// ------------------------------------------------------------------ light and dark theme, canvas included (render/palette.js)
// The shell's switch (Display) puts qontic-light on html and body and fires qontic:theme. The palette changes, and every cached
// image or sprite built in the other theme is dropped or rebuilt; the next frame draws the stage, the screen, the plots,
// Under the hood and the 3D view in the new theme.
function themeChanged(light) {
  if (!applyTheme(light)) return;
  S.images.clear(); S.backdropKey = null; S.ladderDrawn = null; S.accountKey = ''; S.noteKey = '';
  for (const C of [S.carpet, S.carpetK0, S.carpetK1]) if (C) C.dirty = true;
  clearStageSprites(); clearStorySprites();
  const st = S.story;
  if (st?.mol && S.setup) { const w = S.setup.visWindow(); st.wake = carpetImage(S.setup, st.mol.wave, st.e.shift, w);
    st.sibWakes = st.mol.siblings.map(b => ({ s: b.s, img: carpetImage(S.setup, b.wave, st.e.shift, w, 220, { from: b.s }) })); st.wakeGrey = null; st.zoomData = null; }
  S.scene3d?.setTheme(light);
  quiz?.redraw?.();
}
ctl.addEventListener('qontic:theme', e => themeChanged(e.detail?.theme === 'light'));
themeChanged(document.body.classList.contains('qontic-light'));
