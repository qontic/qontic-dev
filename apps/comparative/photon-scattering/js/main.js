// Photon Scattering: the page. Physics: js/physics/engine.js; what the page computes from it: js/model.js.
// This file holds the state, the controls, the run loop and the text.
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.8';
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticLevels } from '../../../../shared/qontic-levels.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { APP_RELEASE } from './release.js?v=0.14.1';
import * as E from './physics/engine.js?v=0.14.1';
import * as M from './model.js?v=0.14.1';
import { palette, branchColors, rgb } from './render/palette.js?v=0.14.1';
import { Stage2D } from './render/stage2d.js?v=0.14.1';
import { drawScreen, drawFringe } from './render/detector.js?v=0.14.1';
import { drawVd, drawPhase, drawBranches, drawDuality, drawPn, drawVn, drawTree } from './ui/plots.js?v=0.14.1';
import { BranchTree } from './ui/branchtree.js?v=0.14.1';
import { mountGuide } from './ui/guide.js?v=0.14.1';
import { mountPsQuiz } from './quiz.js?v=0.14.1';

mountQonticShell({ title: 'Photon Scattering', eyebrow: 'Q-Ontic · Comparative', navigation: 'breadcrumbs', badge: 'Experiment · Chapman et al. 1995', purpose: 'One scattered photon records which path the atom took, and the fringes fade.', version: `Photon Scattering · Draft ${APP_RELEASE.version} · ${APP_RELEASE.date}`, homeHref: '../../../index.html' });

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot', mw: 'mw' }, CODE_OF = { orthodox: 'cpn', pilot: 'pw', mw: 'mw' };
const VIEW_NAME = { orthodox: 'Orthodox', pilot: 'Pilot Wave', mw: 'Many Worlds' };
const FLIGHT = 7;                  // seconds from the oven to the screen at speed 1 (one followed atom)
const BULK = { launch: 2.8, flight: 2.6, tracers: 1200, rate: 120, cap: 20000 };   // a bulk run at speed 1: seconds over which the atoms leave, seconds of flight, most atoms drawn
const num = (k, lo, hi) => { const v = Number(params.get(k)); return params.has(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null; };

const S = {
  raw: { ...M.RAW_DEFAULTS }, su: null,
  view: ['orthodox', 'pilot', 'mw'].includes(params.get('view')) ? params.get('view') : 'orthodox',
  dim: params.get('dim') === '3d' ? '3d' : '2d',
  playing: false, speed: 1, mode: 'idle', single: false, bulk: 0, bulkTotal: 0,
  rec: null, ens: null, ensKey: '', flight: [], arrivals: [], clock: 0, launched: 0, zc: 0, crest: 0, laserPhase: 0, photonAge: -1, landed: false, flash: null, hold: 0,
  recs: [], runs: [], sort: false, lined: false, particles: 60, paths: 30, crests: true, wavelets: false, gain: 1, bins: 36, kd: 10,
  det: { on: false, pos: 0.5, width: 0.2 }, scan: null, arrows: true,
  carpet: null, carpetKey: '', fine: null, fineAt: 0, mw: { n: 0, logW: 0 }, density: null, densityKey: '', stats: null, statsN: -1, phase: 'ready', scene: null, sceneLoading: false,
};
// The settings a link carries beside d, the view, 2D or 3D and the level: name in the link, control, where the value lives,
// lowest level that shows the control, and the control's units per unit of the value. Read and written from this one table.
const LINK = [['n', 'n', S.raw, 'n', 'standard'], ['seed', 'seed', S.raw, 'seed', 'expert'], ['geom', 'geom', S.raw, 'geom', 'standard'], ['v', 'v', S.raw, 'v', 'standard'], ['dg', 'dg', S.raw, 'dg', 'standard'], ['dv', 'dv', S.raw, 'dv', 'expert'],
  ['photons', 'kind', S.raw, 'kind', 'expert'], ['nbar', 'nbar', S.raw, 'nbar', 'expert'], ['sigma', 'sigmaN', S.raw, 'sigmaN', 'expert'], ['lam', 'lam', S.raw, 'lam', 'expert'], ['beam', 'beam', S.raw, 'beam', 'expert'], ['M', 'M', S.raw, 'M', 'expert'], ['scale', 'scale', S.raw, 'scale', 'expert'],
  ['case', 'cas', S.raw, 'cas', 'expert'], ['kd', 'kd', S, 'kd', 'expert'], ['slit', 'detOn', S.det, 'on', 'expert'], ['slitpos', 'detPos', S.det, 'pos', 'expert', 100], ['slitwidth', 'detWidth', S.det, 'width', 'expert', 100]].map(([name, id, at, key, level, unit = 1]) => ({ name, id, at, key, level, unit, first: at[key] }));
const FIT = 'fit1995';             // the name of the 1995 photon-number fit in a link (the engine's 'chapman')
{ const d = num('d', 0.02, 2); if (d !== null) S.raw.d = d; if (params.get('laser') === '0') S.raw.laser = false;
  for (const { name, id, at, key, unit, first } of LINK) { if (!params.has(name)) continue; const el = $(id), text = params.get(name);
    if (typeof first === 'boolean') { at[key] = el.checked = text === '1'; continue; }
    if (typeof first === 'string') { const want = text === FIT ? 'chapman' : text; if ([...el.options].some((o) => o.value === want)) at[key] = el.value = want; continue; }
    const v = num(name, Number(el.min), Number(el.max)); if (v === null) continue; el.value = String(el.type === 'number' ? Math.round(v) : v); at[key] = Number(el.value) / unit; } }      // the control applies its own limits and step

const ctl = $('sharedControls'), stage = new Stage2D($('stage2d')), tree = new BranchTree($('mwLive'));
document.body.dataset.view = S.view; ctl.setAttribute('interpretation', CODE_OF[S.view]);

// ------------------------------------------------------------------ model state
function rebuild({ keepRuns = true, scanning = false } = {}) {
  if (!scanning) S.scan = null;
  S.rebuiltAt = S.lastRebuild ?? -1e9; S.lastRebuild = performance.now();      // the time of the rebuild before this one: two within 250 ms are a drag
  if (S.su && S.recs.length >= 50 && keepRuns) { const st = M.fringe(S.su, S.recs.map((r) => r.land)); S.runs = S.runs.filter((r) => Math.abs(r.d - S.su.d) > 1e-6); S.runs.push({ d: S.su.d, V: st.V, sigmaV: st.sigmaV, shift: -st.rel, key: runKey(S.su) }); }
  S.su = M.setup(S.raw); document.body.dataset.geom = S.su.geom;
  const key = runKey(S.su); S.runs = keepRuns ? S.runs.filter((r) => r.key === key) : [];
  S.recs = []; S.statsN = -1; S.bulk = 0; S.flight = []; S.arrivals = []; S.rec = M.recordAt(S.su, 0); S.ens = null; S.ensKey = ''; S.landed = false; S.photonAge = -1; S.flash = null; mwReset();
  const going = S.mode === 'beam' && S.bulkTotal === Infinity && S.playing;      // a continuous run goes on with the new setting
  if (S.mode === 'beam') S.mode = 'idle';
  if (going) send(Infinity);
  if (S.mode === 'atom') beginAtom();
  outputs(); status(); dirty();
}
const runKey = (su) => JSON.stringify({ ...su.raw, d: 0, seed: 0 });       // runs stay on the V(d) plot while only d or the seed change
// the atoms that count: all of them, or (Expert, detector slit on) those that land inside the slit
function stats() {
  const key = S.recs.length + (S.det.on ? `|${S.det.pos}|${S.det.width}` : '');
  if (S.statsN === key) return S.stats;
  const win = S.det.on ? M.detWindow(S.su, S.det) : null, rs = win ? S.recs.filter((r) => M.inWindow(S.su, win, r)) : S.recs;
  const st = M.fringe(S.su, rs.map((r) => r.land)); st.sorted = rs.length ? M.fringe(S.su, rs.map((r) => M.linedUp(S.su, r))) : null; st.recs = rs; st.win = win;
  S.stats = st; S.statsN = key; return st;
}
function modelV() { if (!S.det.on) return S.su.V; if (S.su.cas) return caseV(); ensureDensity(); return M.windowV(S.su, S.density, M.detWindow(S.su, S.det)).V; }
// Scan: the laser is set to one position after another and a counted run is sent at each, so V(d) fills in point by point.
const SCAN = [0.1, 0.2, 0.3, 0.44, 0.55, 0.67, 0.85, 1, 1.25, 1.5, 1.75, 2];
function scan() { const list = SCAN.filter((d) => d <= S.su.dMax); flushBulk(); S.runs = []; S.recs = []; S.statsN = -1; S.scan = { list, i: 0, n: 400 }; scanStep(); }
function scanStep() { const sc = S.scan; S.raw.d = sc.list[sc.i]; rebuild({ scanning: true }); S.scan = sc; send(sc.n, true); }
// The stage between runs (first visit, Reset, a counted run that has ended) is the stage of a run without atoms: the same wave,
// so that nothing but the atoms and photons comes and goes. Only the place where one followed atom has just landed stays dark.
const look = () => (S.mode === 'idle' && S.phase !== 'click' ? 'beam' : S.mode);
function carpetKind() { return look() === 'beam' ? (S.view === 'mw' ? 'branches' : 'mix') : S.view === 'pilot' ? 'followed' : S.view === 'mw' ? 'branches' : S.sort ? 'followed' : 'mix'; }
// The wave is built twice: at once at a draft size, so that a slider answers quickly, and 200 ms after the last change at
// the size of the canvas in device pixels (at most CARPET.full points), a few milliseconds of columns per frame.
const CARPET = { draft: [600, 460], drag: [320, 300], full: 2.2e6, full3d: 1.1e6 };
function carpetSize(full) {
  const P = stage.plot, dpr = full ? stage.dpr || 1 : 1; let NZ = P.w * dpr, NX = P.h * dpr;
  const moving = performance.now() - S.rebuiltAt < 250, draft = moving ? CARPET.drag : CARPET.draft;      // a setting that is being dragged gets a smaller draft; the full picture follows when it rests
  const cap = full ? Math.sqrt((S.dim === '3d' ? CARPET.full3d : CARPET.full) / (NZ * NX)) : Math.min(draft[0] / NZ, draft[1] / NX);
  if (cap < 1) { NZ *= cap; NX *= cap; }
  return [Math.max(120, Math.round(NZ)), Math.max(120, Math.round(NX))];
}
function ensureCarpet() {
  const P = stage.plot, pal = palette(), kind = carpetKind();
  const key = [S.su.key, kind, kind === 'followed' ? S.rec.index : 'centre', Math.round(P.w), Math.round(P.h), stage.dpr, S.dim, pal.light].join('|');
  const build = ([NZ, NX], lazy) => M.buildCarpet(S.su, kind === 'followed' ? S.rec : null, { NZ, NX, widthPx: P.w, heightPx: P.h, kind, lazy, colors: kind === 'branches' ? branchColors(S.su.bins.length, pal.light) : null });
  const use = (c) => { S.carpet = c; c.gz = M.columnGain(c); stage.setCarpet(c, pal); S.scene?.setCarpet(c, S.su, pal); scaleNote(); };
  if (key !== S.carpetKey) { S.carpetKey = key; S.fine = null; S.fineAt = performance.now() + 200; const t0 = performance.now(); use(build(carpetSize(false), false)); S.carpetMs = performance.now() - t0; return; }
  if (!S.fineAt || performance.now() < S.fineAt) return;
  if (!S.fine) { const size = carpetSize(true); if (size[0] <= S.carpet.NZ * 1.05) { S.fineAt = 0; return; } S.fine = build(size, true); }
  if (S.fine.step(9)) { use(S.fine); S.fine = null; S.fineAt = 0; }
}
function ensureDensity() { if (S.su.key !== S.densityKey) { S.densityKey = S.su.key; S.density = M.beamDensity(S.su); } }
// A cell that starts a whole number of grating periods higher gives the same wave moved by that much (the gratings and
// the laser look the same there), so the mixture carpet of the centre cell serves every atom, to within half a period.
const snap = (x) => Math.round(x / (2 * S.su.q.dg)) * 2 * S.su.q.dg;      // two periods: the crests of the two beams then also coincide (a beam's phase turns by pi per period)
function shifts() {
  if (S.carpet.kind === 'followed' || S.su.geom === 'slits') return [0];
  if (look() === 'beam') { const w = S.su.beamW, a = snap(w / 3); if (S.su.cas) return [0, -1, 1, -2, 2, -3, 3].map((k) => snap(k * w / 10));      // the wide beam of the 1995 slits: seven copies, closer than one cell is wide at the screen
    return w > 0.3 && a > 0 ? [0, -a, a] : [0]; }
  return [snap(S.rec.X0)];
}
function ensureEns() {
  const key = [S.su.key, S.rec.index, S.particles].join('|'); if (key === S.ensKey) return;
  S.ensKey = key; S.ens = M.ensemble(S.su, S.rec, S.particles, 200);
}

// ------------------------------------------------------------------ run loop
function beginAtom() {
  S.rec = M.recordAt(S.su, S.recs.length); S.mode = 'atom'; S.landed = false; S.photonAge = -1; S.flash = null; S.hold = 0;
  const zEnd = 2 * S.su.q.L; S.zc = -M.LEAD * zEnd; S.mwAtom = false; setPhase('toG1');
}
function setPlaying(on) { S.playing = on; ctl.setAttribute('running', String(on)); if (on) loop.kick(); }
// every atom already on its way lands at once (its record is fixed), the rest of the run is dropped
function flushBulk() { for (const fl of S.flight) { if (!fl.past) mwPass(fl.rec); S.recs.push(fl.rec); } S.flight = []; S.bulk = 0; }
// Many Worlds count: one more atom has passed the laser. The page keeps the number and the weight of the recorded history
// (log10); the tree draws the newest of them.
function mwReset() { S.mw = { n: 0, logW: 0 }; tree.reset(); lastMw = ''; }
function mwPass(rec) {
  if (!S.su.raw.laser) return;
  S.mw.n++; S.mw.logW += Math.log10(S.su.bins[rec.bin].w);
  const live = M.liveBins(S.su), k = live.findIndex((b) => b.index === rec.bin); if (k >= 0) tree.push(k);
}
let lastMw = '';
let guide = null;
function followOne() { S.scan = null; flushBulk(); S.single = true; beginAtom(); setPlaying(true); }
function send(n, scanning = false) {
  if (!scanning) S.scan = null;
  flushBulk(); S.bulk = n; S.bulkTotal = n; S.bulkBase = S.recs.length; S.bulkC0 = S.clock; S.bulkLast = performance.now(); S.launched = 0; S.arrivals = [];
  S.single = false; S.mode = 'beam'; S.flash = null; S.photonAge = -1; setPhase('beam'); setPlaying(true); bulkStep();
}
// A bulk run. Atoms leave one after another over BULK.launch seconds, each flies for BULK.flight seconds (longer if it is
// slower) and is counted when it reaches the screen. Each atom is a full guided trajectory from the engine. The run is
// advanced on a timer, so it takes the same time whatever the frame rate.
function bulkStep() {
  if (S.mode !== 'beam') return;
  const now = performance.now(), dtw = Math.min(0.1, (now - S.bulkLast) / 1000); S.bulkLast = now;
  if (S.playing) {
    S.clock += dtw * S.speed;
    // N = Infinity is the continuous run of Start: a steady BULK.rate atoms a second until Stop
    const su = S.su, N = S.bulkTotal, cont = N === Infinity, launchDur = BULK.launch * Math.max(1, Math.sqrt(N / 1000)), stride = cont ? 1 : Math.ceil(N / BULK.tracers);
    const target = cont ? Math.ceil(BULK.rate * (S.clock - S.bulkC0)) : Math.min(N, Math.ceil(N * (S.clock - S.bulkC0) / launchDur));
    while (S.launched < target && performance.now() - now < 11) {
      const rec = M.recordAt(su, S.bulkBase + S.launched);
      S.flight.push({ rec, t0: S.clock, dur: BULK.flight * su.raw.v / rec.v, path: S.launched % stride === 0 ? M.flightPath(su, rec) : null });      // path in laboratory x; the stage shifts it
      S.launched++;
    }
    { const zEnd = 2 * su.q.L, pL = (su.zL + M.LEAD * zEnd) / ((1 + M.LEAD) * zEnd); for (const fl of S.flight) if (!fl.past && S.clock - fl.t0 >= pL * fl.dur) { fl.past = true; mwPass(fl.rec); } }
    if (S.flight.length && S.flight.some((fl) => S.clock >= fl.t0 + fl.dur)) {
      const keep = []; for (const fl of S.flight) { if (S.clock >= fl.t0 + fl.dur) { S.recs.push(fl.rec); if (fl.path) S.arrivals.push({ x: fl.rec.land, t: S.clock }); } else keep.push(fl); }
      S.flight = keep; if (S.arrivals.length > 60) S.arrivals.splice(0, S.arrivals.length - 60);
    }
    S.bulk = N - (S.recs.length - S.bulkBase);
    if (cont && S.recs.length >= BULK.cap) S.bulk = 0;      // the screen is full enough: the run ends by itself
    if (S.bulk <= 0) {
      S.mode = 'idle'; S.flight = [];
      if (S.scan && S.scan.i + 1 < S.scan.list.length) { S.scan.i++; scanStep(); return; }
      const scanned = !!S.scan; S.scan = null; S.rec = M.recordAt(su, S.recs.length); setPlaying(false); setPhase(scanned ? 'scanned' : 'sent'); dirty(); return;
    }
  }
  dirty(); setTimeout(bulkStep, 16);
}
function clearScreen() { S.scan = null; S.runs = []; S.recs = []; S.statsN = -1; S.bulk = 0; S.flight = []; S.arrivals = []; S.mode = 'idle'; S.rec = M.recordAt(S.su, 0); S.photonAge = -1; S.flash = null; S.landed = false; mwReset(); setPlaying(false); setPhase('ready'); dirty(); }
function moveWave(sd) { S.crest += sd * (S.carpet ? S.carpet.kPx : 1) * stage.plot.w / FLIGHT; S.laserPhase += sd * 1.4; }
function land() {
  S.landed = true; S.recs.push(S.rec); S.flash = { x: S.rec.land, age: 0 }; setPhase('click');
}
// Before the first Start, and again after Reset, the wave moves and no atom has left the oven. Stop freezes the picture as it is.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('autoplay') === '0';
const idleWave = () => !still && !S.playing && S.phase === 'ready' && S.mode === 'idle' && !$('pageSimulation').hidden;
function tick(dt) {
  const su = S.su, q = su.q, zEnd = 2 * q.L, span = (1 + M.LEAD) * zEnd, sd = dt * S.speed;
  moveWave(sd);      // the crests travel at the drawn speed of a followed atom (the phase velocity of a matter wave is a convention)
  if (S.flash) S.flash.age += dt;
  if (S.mode === 'atom') {
    S.zc += sd * span / FLIGHT * (S.rec.v / su.raw.v);
    if (!S.mwAtom && S.zc >= su.zL) { S.mwAtom = true; mwPass(S.rec); }
    if (S.photonAge < 0 && su.raw.laser && S.rec.n > 0 && S.zc >= su.zL) { S.photonAge = 0; setPhase('laser'); }
    else if (S.photonAge >= 0) S.photonAge += sd;
    if (!S.landed) {
      if (S.zc >= zEnd) land();
      else if (su.geom === 'slits') { if (S.phase === 'laser' && S.zc > su.zL + 0.1 * zEnd) setPhase('toG2'); else if (S.zc > 0 && S.phase === 'toG1') setPhase('split'); }
      else if (S.zc > q.L && S.phase !== 'toG3') setPhase('toG3');
      else if (S.zc > su.zL + 0.12 * zEnd && S.zc <= q.L && S.phase === 'laser') setPhase('toG2');
      else if (S.zc > 0 && S.zc < su.zL && S.phase === 'toG1') setPhase('split');
    } else {
      S.hold += dt * Math.max(1, S.speed);
      if (S.hold > 1.3) { if (S.single) { S.single = false; S.mode = 'idle'; setPlaying(false); } else beginAtom(); }
    }
  } else if (S.mode !== 'beam') setPlaying(false);
}
const loop = (() => {
  let raf = 0, last = 0, need = true;
  function frame(t) {
    raf = 0; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    const idle = idleWave(); if (S.playing && !$('pageSimulation').hidden) tick(dt); else if (idle) moveWave(dt * S.speed);
    if (S.playing || idle || need || S.fineAt || treeBusy() || (S.flash && S.flash.age < 0.7)) { need = false; const t1 = performance.now(); render(); S.frameMs = 0.9 * (S.frameMs || 0) + 0.1 * (performance.now() - t1); }
    if (S.playing || idleWave() || S.fineAt || treeBusy() || (S.flash && S.flash.age < 0.7) || S.scene?.moving()) raf = requestAnimationFrame(frame); else last = 0;
  }
  return { kick() { if (!raf) raf = requestAnimationFrame(frame); }, dirty() { need = true; this.kick(); } };
})();
const dirty = () => loop.dirty();
const treeShown = () => S.view === 'mw' && $('mwTree').open && $('mwLive').offsetParent !== null && !$('pageSimulation').hidden;
const treeBusy = () => treeShown() && tree.busy();

// ------------------------------------------------------------------ drawing
let lastDet = '';
function render() {
  if ($('pageSimulation').hidden) return;
  const su = S.su, pal = palette();
  ensureCarpet();
  if (S.view === 'pilot' && S.mode === 'atom') ensureEns();
  ensureDensity();
  const zSpan = S.carpet.z1 - S.carpet.z0, oneBranchPhoton = su.dist.kind === 'fixed' && su.dist.n === 1 && S.view === 'mw', cols = oneBranchPhoton ? branchColors(su.bins.length, pal.light) : null;
  // a run begins with the front of the beam leaving the oven, at the speed of the run's atoms
  const front = S.mode === 'beam' ? S.carpet.z0 + (S.clock - S.bulkC0) * zSpan / BULK.flight : Infinity, frontW = 0.014 * zSpan;
  const sh = shifts();
  const f = { su, pal, view: S.view, mode: look(), rec: S.rec, zc: S.zc, sigZ: 0.055 * zSpan, front: front > S.carpet.z1 + 7 * frontW ? Infinity : front, frontW, wavelets: S.crests && S.wavelets ? M.wavelets(su, S.carpet, sh) : null, crestPhase: S.crest, laserPhase: S.laserPhase, crests: S.crests, gain: S.gain,
    shifts: sh, stream: S.mode === 'beam' ? { list: S.flight, clock: S.clock, arrivals: S.arrivals, particles: S.view === 'pilot', byGroup: S.sort, colorOf: S.view === 'mw' ? (rec) => branchColors(su.bins.length, pal.light)[rec.bin] : null } : null,
    ens: S.view === 'pilot' && S.mode === 'atom' ? S.ens : null, vel: S.view === 'pilot' && S.mode === 'atom' && S.arrows ? guideOf() : null, marks: su.raw.laser ? S.runs.map((r) => ({ z: su.geom === 'slits' ? E.slitLaserPosition(su.q, r.d) : E.laserPosition(su.q, r.d), V: r.V })) : [], density: S.density, recs: S.recs, sort: S.sort, nShow: S.particles, pathsDrawn: S.paths, flash: S.flash,
    photon: S.mode === 'atom' && S.photonAge >= 0 ? { age: S.photonAge, n: S.rec.n, kick: S.rec.dK / su.q.k0, showDot: S.view !== 'orthodox' || S.sort, colorOf: cols ? (u) => cols[M.binOf(su, { n: 1, dK: (1 - u) * su.q.k0 })] : null } : null };
  if (S.dim === '3d' && S.scene) S.scene.render(f); else stage.draw(f);
  // the screen and the plots change only with the records, the settings and the theme
  const key = [su.key, S.recs.length, S.det.on, S.det.pos, S.det.width, $('mwWeights').open, S.mode === 'beam' ? S.flight.length >> 3 : 0, S.sort, S.lined, pal.light, S.view, S.bins, stage.plot.h, $('plots').classList.contains('collapsed'), S.runs.length, S.mode, S.mode === 'atom' && S.photonAge >= 0 ? S.rec.index : -1, document.body.dataset.qonticLevel].join('|');
  if (key !== lastDet) { lastDet = key; drawPanels(pal); }
  if (S.view === 'mw') mwLive(pal);
}
let guideKey = '', guideFn = null;
function guideOf() { const k = S.su.key + '|' + S.rec.index; if (k !== guideKey) { guideKey = k; guideFn = M.guidance(S.su, S.rec); } return guideFn; }
// width of the heading's words (its box is as wide as the plot)
let headKey = '', headW = 0;
function headWidth(el) { if (headKey !== el.textContent) { headKey = el.textContent; const r = document.createRange(); r.selectNodeContents(el); headW = r.getBoundingClientRect().width; } return headW; }
function drawPanels(pal) {
  const su = S.su, st = stats(), n = S.recs.length;
  ensureDensity();
  const phone = matchMedia('(max-width: 900px)').matches, sc = $('screen').getBoundingClientRect();
  const mW = S.det.on ? M.windowV(su, S.density, st.win) : null, mV = modelV(), shown = st.recs;
  drawScreen($('screen'), { su, pal, recs: S.recs, sort: S.sort, density: S.density, win: st.win, plot: phone || S.dim === '3d' ? { y: 24, h: sc.height - 44 } : { y: stage.plot.y, h: stage.plot.h } });
  $('detHead').textContent = S.lined ? `Groups lined up: V = ${pc(Math.sin(Math.PI / M.GROUPS) / (Math.PI / M.GROUPS))}` : `${S.det.on ? 'Slit, fringes' : 'Fringes'} overlaid: V = ${pc(mV)}`;      // stands on the plot it belongs to: V of the model for the whole screen (or the slit) folded onto three fringes
  const head = $('detHead');
  drawFringe($('fringe'), { su, pal, headW: head.offsetParent ? headWidth(head) : 0, recs: shown, sort: S.sort, lined: S.lined, bins: S.bins, V: mV, phase: mW && !S.lined ? mW.phi : undefined, atomsV: shown.length >= 30 ? `atoms ${pc(S.lined ? st.sorted.V : st.V).replace(' %', '')} ± ${pc(st.sigmaV)}` : null, slit: S.det.on });
  const live = shown.length >= 30 ? { N: shown.length, V: st.V, sigmaV: st.sigmaV, sorted: S.sort || S.lined ? st.sorted : null, slit: S.det.on } : null;
  if ($('vdCard').offsetParent && $('vdCard').closest('details').open) drawVd($('vdCard'), { su, pal, runs: S.runs, live });
  if (!$('plots').classList.contains('collapsed') && $('plots').offsetParent) {
    const open = (id) => $(id).offsetParent !== null && $(id).closest('details').open;
    if (open('plotVd')) drawVd($('plotVd'), { su, pal, runs: S.runs, live, paper: true });
    if (open('plotPhase')) drawPhase($('plotPhase'), { su, pal, runs: S.runs, live: live && !S.det.on ? { ...live, shift: -st.rel } : null });
    if (open('plotBranch')) drawBranches($('plotBranch'), { su, pal, recs: S.recs, followed: S.mode === 'atom' && S.photonAge >= 0 ? S.rec.bin : -1 });
    if (open('plotDuality')) drawDuality($('plotDuality'), { su, pal, live });
    if (open('plotPn')) drawPn($('plotPn'), { su, pal, recs: S.recs });
    if (open('plotVn')) drawVn($('plotVn'), { su, pal, kd: S.kd < 10 ? S.kd : Infinity });
  }
  drawMw(pal);
  $('runStatus').textContent = S.mode === 'beam' ? (S.bulkTotal === Infinity ? `${n.toLocaleString('en-US')} atoms on the screen, ${S.flight.length.toLocaleString('en-US')} in flight.` : `${(n - S.bulkBase).toLocaleString('en-US')} of ${S.bulkTotal.toLocaleString('en-US')} atoms have landed; ${S.flight.length.toLocaleString('en-US')} are in flight.`) : n ? `${n.toLocaleString('en-US')} atoms on the screen.` + (S.sort ? (S.lined ? ` Lined up: V = ${pc(st.sorted.V)}.` : ' Each colour is one range of fringe shift.') : '') : '';
}
const pc = (v) => `${Math.round(100 * Math.min(1, v))} %`;      // the estimate from a finite run can come out above 1; a visibility cannot
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sci = (x) => { const e = Math.floor(Math.log10(x)), m = Math.round(x / 10 ** e); return (m === 1 ? '' : m === 10 ? '' : `${m} × `) + '10' + String(m === 10 ? e + 1 : e).split('').map((ch) => SUP[+ch]).join(''); };
function drawMw(pal) {
  const show = S.view === 'mw'; $('mwBar').hidden = !show; if (!show) return; const tk = [S.su.key, S.bins, S.mode !== 'atom' || S.photonAge >= 0].join('|'); if (!$('mwWeights').open && S.mwTextKey === tk) return; S.mwTextKey = tk;      // folded: only its text is kept up to date
  const su = S.su, cv = $('mwCanvas'), r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const split = S.mode !== 'atom' || S.photonAge >= 0, bins = su.bins, cols = branchColors(bins.length, pal.light);
  g.fillStyle = rgb(pal.bg); g.fillRect(0, 0, r.width, r.height);
  if (!split || bins.length === 1) { g.fillStyle = rgb(pal.wave, 0.85); g.fillRect(0, 0, r.width, r.height); }
  else { let x = 0; bins.forEach((b, i) => { const w = b.w * r.width; g.fillStyle = rgb(cols[i]); g.fillRect(x, 0, Math.max(0, w - 1), r.height); if (S.mode === 'atom' && i === S.rec.bin) { g.strokeStyle = pal.text; g.lineWidth = 2; g.strokeRect(x + 1, 1, w - 3, r.height - 2); } x += w; }); }
  const b = M.branchSummary(su, S.bins);
  $('mwText').textContent = !split || bins.length === 1 ? 'One branch: no photon has left yet, so nothing records the path.'
    : `${b.afterLaser} branches after the laser at this resolution, widths = Born weights (sum ${Math.round(b.total * 100)} %); ${b.afterScreen.toLocaleString('en-US')} after a screen of ${S.bins} bins. Finer division gives more branches with the same total weight.`;
  if ($('mwWeights').open && $('mwTreeCanvas').offsetParent) drawTree($('mwTreeCanvas'), { su, pal, tree: M.branchTree(su, 8), split, followed: S.mode === 'atom' && split ? S.rec.bin : -1, landed: S.mode === 'atom' && S.landed });
}

// The live tree and its counter. Number of branches: M^n at the resolution drawn (M ranges of the photon record), exact up to
// a million and as a power of ten beyond; weight of the recorded history: the product of the Born weights of the n recorded ranges.
const sup = (n) => String(n).split('').map((ch) => (ch === '-' ? '⁻' : SUP[+ch])).join('');
const pow10 = (lg) => { if (Math.abs(lg) < 1e-9) return '1'; let e = Math.floor(lg), m = Math.round(10 ** (lg - e)); if (m === 10) { m = 1; e++; } return (m === 1 ? '' : `${m} × `) + '10' + sup(e); };
function mwLive(pal) {
  const su = S.su, live = M.liveBins(su), Mb = live.length, n = su.raw.laser ? S.mw.n : 0;
  const key = [su.key, n, pal.light].join('|');
  if (key !== lastMw) {
    lastMw = key; const lg = M.branchCount(Mb, n);
    $('mwCountN').textContent = Mb < 2 ? '1 branch' : n === 0 ? '1 branch' : lg < 6 ? `${Math.round(10 ** lg).toLocaleString('en-US')} branches` : `${pow10(lg)} branches`;
    $('mwCountText').textContent = Mb < 2 ? 'With the laser off no photon leaves, so nothing records the path and the atom stays in one branch.'
      : n === 0 ? `No atom has passed the laser yet. Each one will divide every branch into ${Mb}, the ranges of the photon record told apart here.`
      : `${n.toLocaleString('en-US')} ${n === 1 ? 'atom has' : 'atoms have'} passed the laser: ${Mb}${sup(n)} branches (${Mb} ranges of the photon record told apart). Bold line: the history recorded here, weight ${pow10(S.mw.logW)}; all weights add to 100 %.`;
  }
  if (!treeShown()) return;
  tree.configure(live.map((b) => b.w), live.map((b) => branchColors(su.bins.length, pal.light)[b.index]), pal);
  tree.frame(performance.now());
}

// ------------------------------------------------------------------ words
const REAL = {
  orthodox: 'The wave gives the probability of each click; it is not a picture of what the atom does.',
  pilot: 'Each atom is a particle guided by its wave; where its path ends is the click.',
  mw: 'The wave never collapses; each photon direction is a branch with its Born weight.',
};
function eventText() {
  const su = S.su, r = S.rec, v = S.view, deg = (a) => `${Math.round(((a * 180 / Math.PI) % 360 + 360) % 360)}°`;
  switch (S.phase) {
    case 'toG1': return su.geom === 'slits' ? 'A sodium atom leaves the oven; its wave runs straight at the two slits.' : 'A sodium atom leaves the oven as one wave packet.';
    case 'split': if (su.geom === 'slits') return 'The wave goes through both slits and spreads from each; where the two parts overlap they make fringes.' + (su.raw.laser ? ` At the laser the two paths to a point of the screen are ${su.d.toFixed(2)} wavelengths of the light apart.` : '');
      return `The first grating splits the wave into two paths. At the laser they are ${su.d.toFixed(2)} wavelengths of the light apart.`;
    case 'laser': return r.n === 0 ? 'No photon is scattered.' : (v === 'mw' ? `The atom scatters ${r.n === 1 ? 'a photon' : r.n + ' photons'} in every direction at once: the wave splits into branches.`
      : v === 'pilot' ? (r.n === 1 ? `The atom takes a photon from the laser (push ħk₀ along the beam of light) and sends one out (recoil ${(-r.us[0]).toFixed(2)} ħk₀): net push ${(r.dK / su.q.k0).toFixed(2)} ħk₀. The guiding wave tilts and the particle turns with it.` : `The atom scatters ${r.n} photons: net push ${(r.dK / su.q.k0).toFixed(2)} ħk₀. The guiding wave tilts and the particle turns with it.`)
      : `The atom scatters ${r.n === 1 ? 'a photon' : r.n + ' photons'}. The light waves from the two paths ${su.V > 0.7 ? 'almost coincide' : su.V > 0.25 ? 'partly differ' : 'differ'}.`);
    case 'toG2': return r.n === 0 ? (su.geom === 'slits' ? 'The two parts of the wave fly on to the screen.' : 'The two paths fly on.') : (v === 'orthodox' && !S.sort ? `The photon carries path knowledge D = ${pc(su.D)}; the fringes that remain are V = ${pc(su.V)}.` : `This photon pushed the atom by ${(r.dK / su.q.k0).toFixed(2)} ħk₀; its fringes will be shifted by ${deg(r.phase)}.`);
    case 'toG3': return 'The second grating turns the two paths back toward each other.';
    case 'click': return `Atom ${r.index + 1} lands at x = ${r.land.toFixed(2)} µm` + (r.n ? `, fringe shift ${deg(r.phase)}.` : '.') + (S.recs.length < 30 ? ' One click shows no fringes; send many.' : '');
    case 'beam': return (S.scan ? `Laser position ${S.scan.i + 1} of ${S.scan.list.length}, d = ${su.d.toFixed(2)} λ: ${S.scan.n} atoms. They` : S.bulkTotal === Infinity ? 'Atoms keep coming until you press Stop. They' : `Sending ${S.bulkTotal.toLocaleString('en-US')} atoms. They`) + (su.geom === 'slits' ? ' leave the oven at slightly different speeds' : ' leave the oven at different points and speeds') + (su.raw.laser ? ', and each scatters its photon in its own direction.' : '.') + (v === 'pilot' ? (su.raw.laser ? ' Each line is one atom on its own guided path. Behind the laser every atom follows the wave that goes with its own photon; Sort by photon record colours the atoms that share one wave.' : ' With the laser off all atoms share one wave, and the paths gather in the bright fringes.') : v === 'mw' ? ' Every atom splits into all the branches; the colour of a photon tells which branch a click belongs to.' : '');
    case 'sent': if (S.det.on) return `${stats().recs.length.toLocaleString('en-US')} of ${S.recs.length.toLocaleString('en-US')} atoms went through the slit: V = ${pc(stats().V)} ± ${pc(stats().sigmaV)}, model ${pc(modelV())}; without the slit the model gives ${pc(su.V)}.`;
      return `${S.recs.length.toLocaleString('en-US')} atoms: V = ${pc(stats().V)} ± ${pc(stats().sigmaV)}, model ${pc(su.V)}.` + (S.sort ? '' : su.V < 0.6 && su.raw.laser ? ' Sort by photon record to find the fringes again.' : '');
    case 'scanned': return `The laser stood at ${S.runs.length + 1} positions. Each dot on the plot of V against d is the visibility of the fringes of ${400} atoms; the line is the model.`;
    default: return 'Press Start: atoms keep coming until you press Stop.';
  }
}
function setPhase(p) { S.phase = p; status(); }
function status() {
  if (guide?.on()) { $('realName').textContent = guide.label(); $('realText').textContent = guide.line(); $('eventText').hidden = true; return; }      // the guided run speaks in the place of the view
  $('realName').textContent = VIEW_NAME[S.view]; const ev = S.su ? eventText() : ''; $('eventText').textContent = ev; $('eventText').hidden = S.view === 'mw'; const told = S.mode === 'atom' && S.su && (S.view === 'mw' || document.body.dataset.qonticLevel === 'basic'); $('realText').textContent = told ? ev : REAL[S.view];      // one sentence under the stage: what the view takes as real, or, while one atom is followed, what it is doing
}
function scaleNote() {
  const su = S.su, q = su.q, c = S.carpet; if (!c) return;
  const wl = S.crests && S.wavelets ? M.wavelets(su, c, [0]) : null;
  const stretch = (2 * Math.PI / c.kPx) * ((c.z1 - c.z0) / stage.plot.w) / (q.lamDB * 1e-6);
  // at lab scale the reason for the plain teal band also stands under the stage, not only in the Display tab
  const lab = su.geom !== 'slits' && !su.teaching, px = (q.dg / (su.view.x1 - su.view.x0) * stage.plot.h).toFixed(1);
  $('labNote').hidden = !lab; if (lab) $('labNote').textContent = `Lab scale: one fringe is ${px} pixels here, too fine to draw, so the band shows only where the wave goes. The plot of the overlaid fringes collects them.`;
  $('scaleNote').textContent = (su.geom === 'slits' ? `Teaching scale: slits ${q.slit} µm apart, screen ${(2 * q.L * 100).toFixed(0)} cm behind them; the stage is stretched across the beam.` : su.teaching ? `Teaching scale: gratings ${(q.L * 100).toFixed(1)} cm apart, coherent cell ${q.sigma0} µm.` : `Lab scale: gratings ${(q.L * 100).toFixed(0)} cm apart; one fringe (${Math.round(q.dg * 1000)} nm) is ${px} pixels here, too small to draw wavefronts at their true angle, so the stage shows only where the wave is. The plot of the overlaid fringes shows them.`)
    + (su.geom === 'slits' ? '' : ' The atom enters as a collimated Gaussian beam (flat wavefronts). Each grating makes several beams; the two that meet at grating 3 are drawn.') + (su.raw.laser && su.bend > 0 ? ' The view follows the pushed beam.' : '') + (c.mixed ? ' Behind the laser the bright lines are the wavefronts of the two beams for a photon of average push; the brightness is the mixture over all photon directions.' : '') + ' Each distance along the beam is brightened so that the spreading wave stays visible.'
    + (c.crests ? ` Crests along the beam are drawn ${sci(stretch)} times farther apart than the real ${(q.lamDB * 1e6).toFixed(1)} pm and travel at the drawn speed of the atoms.` : '')
    + (wl ? ` The thin arcs behind gratings 1 and 2 are Huygens wavelets from ${wl.step > 1 ? `every ${['', '', 'second', 'third', 'fourth', 'fifth'][wl.step] || wl.step + 'th'} opening` : 'the openings'}: a construction, not part of the model, which keeps only the two beams.` : '');
}
function outputs() {
  const su = S.su, q = su.q, r = S.raw;
  $('d').max = String(su.dMax.toFixed(2)); $('d').value = String(su.d);
  $('dOut').textContent = `${su.d.toFixed(2)} λ`; $('nOut').textContent = r.kind === 'fixed' ? String(r.n) : '—'; $('particlesOut').textContent = String(S.particles);
  $('dgOut').textContent = `${Math.round(r.dg * 1000)} nm`; $('vOut').textContent = `${r.v} m/s`; $('lamOut').textContent = `${Math.round(r.lam * 1000)} nm`;
  $('nbarOut').textContent = r.nbar.toFixed(1); $('sigmaNOut').textContent = r.sigmaN.toFixed(1); $('beamOut').textContent = su.cas ? '10 to 41 µm' : `${r.beam.toFixed(1)} µm`; $('dvOut').textContent = `${r.dv} %`; $('MOut').textContent = String(r.M);
  $('detPosOut').textContent = `${Math.round(S.det.pos * 100)} %`; $('detWidthOut').textContent = `${((S.su.view.x1 - S.su.view.x0) * S.det.width).toFixed(2)} µm`; $('detPosRow').hidden = $('detWidthRow').hidden = !S.det.on || !!su.cas; $('kdOut').textContent = S.kd < 10 ? `${S.kd.toFixed(1)} ħk₀` : 'all atoms'; $('cas').value = r.cas; $('beam').disabled = !!su.cas;      // the 1995 slits have their own beam
 
  $('stage2d').setAttribute('aria-label', su.geom === 'slits' ? 'The experiment from above: the oven, two slits, the atom’s wave spreading from them, the laser and the screen' : 'The experiment from above: the oven, three gratings, the atom’s wave on its two paths, the laser and the screen');
  for (const b of $('dPresets').querySelectorAll('button[data-d]')) { b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.d) - su.d) < 0.005)); b.disabled = Number(b.dataset.d) > su.dMax; }
  $('pathsOut').textContent = String(S.paths); $('gainOut').textContent = `${S.gain.toFixed(1)}×`;
  $('n').disabled = r.kind !== 'fixed' || !r.laser; $('nbarRow').hidden = r.kind === 'fixed' || r.kind === 'chapman'; $('sigmaNRow').hidden = r.kind !== 'gaussian';
  $('apparatus').textContent = `de Broglie wavelength ${(q.lamDB * 1e6).toFixed(1)} pm at ${r.v} m/s` + (su.dv > 0 ? ` (speeds ${Math.round(r.v * (1 - 2 * su.dv))} to ${Math.round(r.v * (1 + 2 * su.dv))} m/s)` : '') + (su.geom === 'slits' ? `\nslits ${q.slit} µm apart, screen ${(2 * q.L * 100).toFixed(1)} cm behind them, fringes ${q.dg.toFixed(2)} µm apart\nlaser ${(su.zL * 100).toFixed(1)} cm behind the slits\n` : `\ngratings ${(q.L * 100).toFixed(1)} cm apart, paths ${q.sep.toFixed(1)} µm apart at G2\nlaser ${(su.zL * 1000).toFixed(2)} mm behind G1\n`) + `one photon changes the atom's speed by up to ${(2 * E.HBAR * q.k0 * 1e6 / E.M_NA * 100).toFixed(1)} cm/s` + (su.cas ? `\n1995 detector, case ${su.cas}: 10 µm slit ${M.CASES[su.cas].x} µm from the beam centre; it counts ${pc(caseShare())} of the atoms` : '');
  $('send').textContent = `Send ${Number($('sendCount').value).toLocaleString('en-US')} atoms`;
  $('lineBtn').hidden = !S.sort; $('sortBtn').setAttribute('aria-pressed', String(S.sort)); $('lineBtn').setAttribute('aria-pressed', String(S.lined));
  shareState();
}
function shareUrl() {
  if (guide?.on()) return location.href;      // during the guided run the address bar keeps the student's own setting
  const u = new URL(location.href), p = new URLSearchParams();
  p.set('view', S.view); p.set('d', S.raw.d.toFixed(2)); if (!S.raw.laser) p.set('laser', '0'); if (S.dim === '3d') p.set('dim', '3d');
  for (const { name, at, key, unit, first } of LINK) if (at[key] !== first) p.set(name, first === false ? '1' : typeof first === 'number' ? String(+(at[key] * unit).toFixed(4)) : at[key] === 'chapman' ? FIT : at[key]);
  const lvl = document.body.dataset.qonticLevel; if (lvl) p.set('level', lvl);      // Basic too: the other browser may remember another level
  u.search = p.toString(); return u.href;
}
function shareState() { if (!params.has('quiz') && !guide?.on()) try { history.replaceState(history.state, '', shareUrl()); } catch { /* file: pages */ } }

// ------------------------------------------------------------------ controls
function bind(id, key, parse = Number, target = S.raw, after = rebuild) { $(id).addEventListener('input', () => { target[key] = parse($(id).value); after(); }); }
bind('d', 'd'); bind('n', 'n'); bind('dg', 'dg'); bind('v', 'v'); bind('lam', 'lam'); bind('nbar', 'nbar'); bind('sigmaN', 'sigmaN'); bind('beam', 'beam'); bind('dv', 'dv'); bind('M', 'M');
bind('kind', 'kind', String); bind('scale', 'scale', String); bind('geom', 'geom', String);
bind('kd', 'kd', Number, S, () => { lastDet = ''; soft(); });
// The detector cases of the 1995 experiment set the apparatus they belong to; changing that apparatus by hand leaves the case, and "Off"
// puts back what was there before.
let beforeCase = null;
function caseV() { if (S.caseKey !== S.su.key) { S.caseKey = S.su.key; S.caseV = M.caseVof(S.su, S.su.d); } return S.caseV; }      // one value for the text, the plots and the heading of the fringe plot
const caseShare = () => E.betaThrough(S.su.d, S.su.dist, M.caseAcceptance(S.su), 0.02).share;
$('cas').addEventListener('input', () => {
  const c = $('cas').value, r = S.raw;
  if (c === 'none') { Object.assign(r, { cas: 'none' }, beforeCase?.raw ?? { scale: 'teaching', kind: 'fixed', v: 1400 }); S.det.on = beforeCase?.on ?? false; beforeCase = null; }
  else { beforeCase ??= { raw: { geom: r.geom, scale: r.scale, v: r.v, kind: r.kind }, on: S.det.on }; Object.assign(r, { cas: c, geom: 'gratings', scale: 'lab', v: M.CASES[c].v, kind: 'chapman' }); S.det.on = true; }
  for (const id of ['geom', 'scale', 'v', 'kind']) $(id).value = String(r[id]); $('detOn').checked = S.det.on; rebuild();
});
for (const id of ['geom', 'scale', 'v', 'kind', 'dg', 'lam', 'detOn']) $(id).addEventListener('input', () => { if (S.raw.cas !== 'none') { S.raw.cas = 'none'; beforeCase = null; rebuild(); } }, true);
$('seed').addEventListener('change', () => { S.raw.seed = Math.max(1, Math.round(Number($('seed').value) || 1)); rebuild(); });
$('laser').addEventListener('change', () => { S.raw.laser = $('laser').checked; rebuild(); });
const soft = () => { outputs(); dirty(); };
bind('particles', 'particles', Number, S, soft); bind('paths', 'paths', Number, S, soft); bind('gain', 'gain', Number, S, soft); bind('bins', 'bins', Number, S, () => { lastDet = ''; soft(); });
$('crests').addEventListener('change', () => { S.crests = $('crests').checked; scaleNote(); dirty(); });
$('wavelets').addEventListener('change', () => { S.wavelets = $('wavelets').checked; scaleNote(); dirty(); });
$('sendCount').addEventListener('change', outputs);
$('scanBtn').addEventListener('click', scan);
$('dPresets').addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; S.raw.d = Math.min(S.su.dMax, Number(b.dataset.d)); rebuild(); });
const softDet = () => { S.statsN = -1; lastDet = ''; outputs(); dirty(); };
$('detOn').addEventListener('change', () => { S.det.on = $('detOn').checked; softDet(); });
bind('detPos', 'pos', (x) => Number(x) / 100, S.det, softDet); bind('detWidth', 'width', (x) => Number(x) / 100, S.det, softDet);
$('arrows').addEventListener('change', () => { S.arrows = $('arrows').checked; dirty(); });
for (const id of ['mwTree', 'mwWeights', 'vdDetails']) $(id).addEventListener('toggle', () => { lastDet = ''; tree.stale = true; requestAnimationFrame(layout); });
// ------------------------------------------------------------------ the guided run (js/ui/guide.js)
// puts the value of every setting back into its control
function syncControls() { $('laser').checked = S.raw.laser; for (const { id, at, key, unit } of LINK) { const el = $(id); if (typeof at[key] === 'boolean') el.checked = at[key]; else el.value = String(typeof at[key] === 'number' ? +(at[key] * unit).toFixed(4) : at[key]); } }
function showRecords(recs, runs) { S.recs = recs; S.runs = runs; S.statsN = -1; mwReset(); for (const r of recs) mwPass(r); S.rec = M.recordAt(S.su, recs.length); lastDet = ''; setPhase(recs.length ? 'sent' : 'ready'); outputs(); dirty(); }
// what the page holds (settings, view, atoms), saved by the guided run and by the quiz and put back when the student leaves them
function saveState() { const going = S.mode === 'beam' && S.bulkTotal === Infinity && S.playing; flushBulk(); setPlaying(false); S.mode = 'idle'; S.scan = null; return { raw: { ...S.raw }, det: { ...S.det }, kd: S.kd, view: S.view, sort: S.sort, lined: S.lined, recs: S.recs, runs: S.runs, beforeCase, going }; }
function restoreState(s) { setPlaying(false); S.flight = []; S.bulk = 0; S.mode = 'idle'; Object.assign(S.raw, s.raw); Object.assign(S.det, s.det); S.kd = s.kd; beforeCase = s.beforeCase; rebuild({ keepRuns: false }); syncControls(); changeView(s.view); setSort(s.sort); S.lined = s.lined; showRecords(s.recs, s.runs); if (s.going) send(Infinity); }      // a continuous run goes on after the atoms it had sent
guide = mountGuide({ button: $('guideBtn'), bar: $('guideBar'), app: {
  save: saveState, restore: restoreState,
  // the apparatus of the first visit, with the student's own seed
  set(v) { setPlaying(false); S.mode = 'idle'; Object.assign(S.raw, M.RAW_DEFAULTS, { seed: S.raw.seed }, v); S.det.on = false; S.kd = 10; beforeCase = null; rebuild({ keepRuns: false }); syncControls(); },
  view(v) { if (v !== S.view) changeView(v); }, sort(on, lined = false) { setSort(on); S.lined = on && lined; lastDet = ''; outputs(); dirty(); },
  send: (n) => send(n), playing(on) { if (on) S.bulkLast = performance.now(); setPlaying(on); }, busy: () => S.mode === 'beam', away: () => $('pageSimulation').hidden,
  facts() { const st = stats(); return { N: S.recs.length, V: st.V, sig: st.sigmaV, model: S.su.V, sortedV: st.sorted?.V ?? 0, sortedSig: st.sorted?.sigmaV ?? 0, d: S.su.d, lands: [...S.recs].sort((a, b) => a.index - b.index).map((r) => r.land) }; },      // atom by atom: the order of arrival depends on the flight times and the frames
  changed() { document.body.classList.toggle('guided', guide?.on() ?? false); status(); outputs(); }, reveal() { if (narrow.matches) $('stage').scrollIntoView({ block: 'start' }); },
} });
// Any other control ends the guided run first, so that it acts on the student's own settings. Start, Stop, the speed and the theme do not.
for (const type of ['pointerdown', 'keydown']) $('controls').addEventListener(type, (e) => {
  if (!guide.on() || (type === 'keydown' && ['Tab', 'Shift', 'Escape'].includes(e.key))) return; const path = e.composedPath(), el = path.find((x) => x.matches?.('button, input, select, summary, label'));
  if (!el || el === $('guideBtn') || /^(Start|Stop)$/.test(el.textContent.trim()) || el.classList.contains('qontic-theme-toggle') || (el.type === 'range' && path.includes(ctl)) || el.tagName === 'SUMMARY') return;
  guide.stop();
}, true);
$('sendOne').addEventListener('click', followOne);
$('send').addEventListener('click', () => send(Number($('sendCount').value)));
function setSort(on) { S.sort = on; if (!on) S.lined = false; outputs(); status(); dirty(); }
$('sortBtn').addEventListener('click', () => setSort(!S.sort));
$('lineBtn').addEventListener('click', () => { S.lined = !S.lined; outputs(); dirty(); });
$('plotsToggle').addEventListener('click', () => { const c = $('plots').classList.toggle('collapsed'); $('plotsToggle').setAttribute('aria-expanded', String(!c)); requestAnimationFrame(layout); });
for (const d of document.querySelectorAll('#plotsBody details')) d.addEventListener('toggle', () => { lastDet = ''; dirty(); });

function changeView(v) { S.view = v; tree.stale = true; document.body.dataset.view = v; if (ctl.getAttribute('interpretation') !== CODE_OF[v]) ctl.setAttribute('interpretation', CODE_OF[v]); viewLabel.textContent = VIEW_NAME[v]; outputs(); status(); dirty(); }
ctl.addEventListener('qontic:interpretation', (e) => changeView(VIEW_OF[e.detail.interpretation] ?? 'orthodox'));
// Start is a continuous run: atoms keep leaving the oven and collecting on the screen until Stop. Start after Stop goes on.
ctl.addEventListener('qontic:start', () => { if (guide.on()) { if (guide.paused) guide.toggle(); else if (S.mode === 'idle') guide.forward(); return; } if (S.mode === 'idle') send(Infinity); else { S.bulkLast = performance.now(); setPlaying(true); } });
ctl.addEventListener('qontic:stop', () => { if (guide.on()) { if (!guide.paused) guide.toggle(); } else setPlaying(false); });
ctl.addEventListener('qontic:reset', () => { guide.stop(); quiz?.forget(); clearScreen(); });
ctl.addEventListener('qontic:speed', (e) => { S.speed = Math.max(0.05, Number(e.detail.speed) || 1); });
ctl.addEventListener('qontic:tab', (e) => { for (const t of document.querySelectorAll('.ps-tab')) t.hidden = t.dataset.tab !== e.detail.tab; });
ctl.addEventListener('qontic:theme', () => { S.carpetKey = ''; lastDet = ''; lastMw = ''; tree.stale = true; S.scene?.setTheme(palette()); dirty(); });

// 2D / 3D
const dimBox = document.createElement('div'); dimBox.className = 'dim-toggle'; dimBox.setAttribute('role', 'group'); dimBox.setAttribute('aria-label', 'Stage in two or three dimensions');
dimBox.innerHTML = '<button type="button" data-dim="2d" aria-pressed="true">2D</button><button type="button" data-dim="3d" aria-pressed="false">3D</button>';
$('stageBox').append(dimBox);
dimBox.addEventListener('click', (e) => { const b = e.target.closest('button[data-dim]'); if (b) setDim(b.dataset.dim); });
$('dim').addEventListener('change', () => setDim($('dim').value));
$('camera').addEventListener('change', () => S.scene?.setCamera($('camera').value));
async function setDim(dim) {
  if (dim === '3d' && !S.scene && !S.sceneLoading) {
    S.sceneLoading = true; $('note3d').hidden = false; $('note3d').textContent = 'Loading the 3D stage…';
    try { const { Scene3D } = await import('./render/stage3d.js?v=0.14.1'); S.scene = new Scene3D($('stage3d'), { onMove: dirty }); S.carpetKey = ''; $('note3d').hidden = true; }
    catch (err) { $('note3d').textContent = 'The 3D stage needs WebGL, which this browser did not provide. The 2D stage shows the same run.'; S.sceneLoading = false; dim = '2d'; console.warn(err); }
    S.sceneLoading = false;
  }
  if (dim === '3d' && !S.scene) dim = '2d';
  S.dim = dim; $('dim').value = dim; $('stage3d').hidden = dim !== '3d'; $('stage2d').hidden = dim === '3d'; $('cameraRow').hidden = dim !== '3d';
  for (const b of dimBox.children) b.setAttribute('aria-pressed', String(b.dataset.dim === dim));
  if (dim === '3d') { S.scene.resize(); S.scene.setCamera($('camera').value); }
  lastDet = ''; outputs(); layout();
}

// pages
const PAGES = ['pageSimulation', 'pagePhysics', 'pageRationale', 'quiz'];
let wasPlaying = false;
function showPage(i) {
  if (i !== 0 && !$('pageSimulation').hidden) { wasPlaying = S.playing; setPlaying(false); }
  PAGES.forEach((id, k) => { $(id).hidden = k !== i; });
  for (const b of document.querySelectorAll('button[data-page]')) { const on = Number(b.dataset.page) === i; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
  if (i === 1 || i === 2) typeset();
  if (i === 0) { requestAnimationFrame(() => { layout(); if (wasPlaying) { wasPlaying = false; setPlaying(true); } }); }
}
document.addEventListener('click', (e) => { const b = e.target.closest?.('button[data-page]'); if (b && !b.disabled) showPage(Number(b.dataset.page)); });
let katexLoading = null;
function loadKatex() {
  if (window.katex) return Promise.resolve();
  if (!katexLoading) katexLoading = new Promise((res, rej) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('./vendor/katex/katex.min.css', import.meta.url).href; document.head.append(l);
    const s = document.createElement('script'); s.src = new URL('./vendor/katex/katex.min.js', import.meta.url).href; s.onload = res; s.onerror = rej; document.head.append(s);
  });
  return katexLoading;
}
async function typeset() {
  try { await loadKatex(); } catch { return; }
  for (const el of document.querySelectorAll('.theory .tex:not([data-done])')) { try { window.katex.render(el.textContent, el, { displayMode: el.classList.contains('d'), throwOnError: false }); el.dataset.done = ''; } catch { /* leave the source */ } }
}

// Phone: the stage, the screen and one sentence, then the controls (Start, the view), then the tree and the fringe plot
const narrow = matchMedia('(max-width: 900px)');
function placeStrip() { if (narrow.matches) $('controls').after($('mwBar'), $('fringeCell')); else { $('stageStatus').append($('mwBar')); $('stripRow').append($('fringeCell')); } }
narrow.addEventListener('change', () => { placeStrip(); layout(); }); placeStrip();

// layout
function layout() {
  const top = $('pageSimulation').getBoundingClientRect().top + scrollY; document.documentElement.style.setProperty('--header-h', Math.round(top) + 'px');
  stage.resize(); S.scene?.resize(); S.carpetKey = S.carpetKey && stage.plot.w === layout.w && stage.plot.h === layout.h ? S.carpetKey : ''; layout.w = stage.plot.w; layout.h = stage.plot.h; lastDet = ''; tree.stale = true; dirty();
}
let layoutTimer = 0;
new ResizeObserver(() => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layout, 80); }).observe($('stageBox'));
addEventListener('resize', () => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layout, 80); });

// header tools, levels, defaults, shortcuts
const viewLabel = document.createElement('span'); viewLabel.className = 'view-label'; viewLabel.textContent = VIEW_NAME[S.view];
mountQonticMedia({ stage: $('stage'), controls: ctl, filename: 'photon-scattering', labelNode: viewLabel, getShareUrl: shareUrl,
  getCanvases: () => (S.dim === '3d' && S.scene ? [S.scene.canvas] : [$('stage2d')]), beginRecording: () => { const was = S.playing; ctl.dispatchEvent(new CustomEvent('qontic:start')); return was; }, endRecording: (was) => { if (!was) setPlaying(false); } });
const lv = (id, min, key, value, target = S.raw, apply = rebuild) => ({ id, min, get: () => target[key], set: (x) => { target[key] = x; if ($(id)) { if ($(id).type === 'checkbox') $(id).checked = x; else $(id).value = String(x); } apply(); }, value });
// The V and D plot under the controls is folded at Basic and open above it, until the user folds or opens it.
let vdUser = false; $('vdDetails').querySelector('summary').addEventListener('click', () => { vdUser = true; });
const levels = mountQonticLevels({ controls: ctl, storageKey: 'qontic-photon-scattering',
  settings: [lv('n', 'standard', 'n', 1), lv('dg', 'standard', 'dg', 0.2), lv('v', 'standard', 'v', 1400), lv('seed', 'expert', 'seed', 1), lv('dv', 'expert', 'dv', 2), lv('bins', 'expert', 'bins', 36, S, () => { lastDet = ''; soft(); }), { id: 'sendCount', min: 'expert', get: () => $('sendCount').value, set: (x) => { $('sendCount').value = x; outputs(); }, value: '1000' }, lv('geom', 'standard', 'geom', 'gratings'), lv('particles', 'standard', 'particles', 60, S, soft), lv('paths', 'standard', 'paths', 30, S, soft),
    lv('detOn', 'expert', 'on', false, S.det, softDet), lv('kind', 'expert', 'kind', 'fixed'), lv('lam', 'expert', 'lam', 0.589), lv('beam', 'expert', 'beam', 1.2), lv('M', 'expert', 'M', 9), lv('scale', 'expert', 'scale', 'teaching'), lv('cas', 'expert', 'cas', 'none'), lv('kd', 'expert', 'kd', 10, S, () => { lastDet = ''; soft(); })],
  minimumLevel: () => ['expert', 'standard'].find((level) => LINK.some((l) => l.level === level && params.has(l.name))) ?? 'basic',
  onChange: (level) => { status(); if (!vdUser) $('vdDetails').open = level !== 'basic'; lastDet = ''; shareState(); requestAnimationFrame(layout); } });
mountQonticDefaults({ host: $('controls'), clear: () => levels.forget?.(), title: 'Put every setting back to its first-visit value, the level (Basic) included' });
mountQonticShortcuts({ togglePlayback: () => (guide.on() ? guide.toggle() : S.playing ? setPlaying(false) : ctl.dispatchEvent(new CustomEvent('qontic:start'))), reset: () => { guide.stop(); quiz?.forget(); clearScreen(); },
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click() });

// quiz
const quiz = mountPsQuiz({ panel: $('quiz'), tab: $('quizTab'), simulationTab: document.querySelector('button[data-page="0"]'), back: $('quizBack'), app: {
  save: saveState, restore: restoreState, endGuide: () => guide.stop(),
  set(values) { guide.stop(); Object.assign(S.raw, values); for (const [k, v] of Object.entries(values)) { const el = $(k); if (el) { if (el.type === 'checkbox') el.checked = v; else el.value = String(v); } } rebuild({ keepRuns: false }); },
  setView: changeView, setSort, clear: clearScreen, send: (n) => send(n), followOne, palette,
  run: () => { const st = stats(); return { raw: S.raw, N: st.recs.length, V: st.V, sig: st.sigmaV, model: modelV(), sorted: st.sorted, slit: S.det.on }; },
} });

// start
$('d').value = String(S.raw.d); $('laser').checked = S.raw.laser;
rebuild(); layout();
if (S.dim === '3d') setDim('3d');
if (params.has('quiz')) showPage(3);
// pose: put the atom of the current run at a fraction p of the way from G1 to G3 (paused), for checks and screenshots
function pose(p) { setPlaying(false); flushBulk(); if (S.mode !== 'atom') beginAtom(); const su = S.su, zEnd = 2 * su.q.L; S.zc = p * zEnd; S.landed = false; S.flash = null; S.photonAge = su.raw.laser && S.rec.n > 0 && S.zc >= su.zL ? (S.zc - su.zL) / ((1 + M.LEAD) * zEnd) * FLIGHT : -1; setPhase(S.zc < 0 ? 'toG1' : S.zc < su.zL ? 'split' : S.zc < su.zL + 0.1 * zEnd && su.raw.laser && S.rec.n > 0 ? 'laser' : su.geom === 'slits' ? (su.raw.laser && S.rec.n > 0 ? 'toG2' : 'split') : S.zc < su.q.L ? 'toG2' : 'toG3'); render(); }
window.__ps = { S, M, E, guide, pose, render, scan, stats, modelV, tree, stage };      // for the browser checks in CHECKS/ and for the console
