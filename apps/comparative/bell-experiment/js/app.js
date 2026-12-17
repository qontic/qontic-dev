// Bell Experiment: adapter between the shared Q-Ontic template and the scene.
import '../../../../shared/qontic-controls.js?v=3.2';
import { mountQonticShell } from '../../../../shared/qontic-shell.js?v=3.7';
import { mountQonticMedia } from '../../../../shared/qontic-media.js?v=3.0';
import { mountQonticShortcuts } from '../../../../shared/qontic-shortcuts.js?v=1';
import { mountQonticDefaults } from '../../../../shared/qontic-defaults.js?v=2';
import { APP_RELEASE } from './release.js?v=2.22.0';
import { conditionalPacket, MAG_OFFSET } from './bell-engine.js?v=2.22.0';
import { Z_DET, Z_DET_FAR, DIST_MIN, DIST_MAX, clamp, singletProbs, correlationQM, correlationObserved, correlationError, chshFromRecords, sampleRun, firstSide } from './bell-engine.js?v=2.22.0';
import { createBellScene, axisColors } from './scene.js?v=2.22.0';
import { mountQonticQuiz } from '../../../../shared/qontic-quiz.js?v=14';
import { bellQuestions, QUIZ_INTRO } from './quiz.js?v=2.22.0';

mountQonticShell({
  title: 'Bell Experiment',
  eyebrow: 'Q-Ontic · Entanglement',
  navigation: 'breadcrumbs',
  purpose: 'Two entangled spin-½ particles fly apart to two Stern–Gerlach magnets set at adjustable angles. Count the joint results, compare them with the quantum prediction, and see how the Orthodox and Pilot Wave views describe a run.',
  badge: 'Entanglement',
  version: `Bell Experiment · Version ${APP_RELEASE.version} · ${APP_RELEASE.date}`,
  homeHref: '../../../index.html',
});

const $ = (sel) => document.querySelector(sel);
const controlsEl = $('qontic-controls');
const VIEW_OF = { cpn: 'orthodox', pw: 'pilot-wave', mw: 'many-worlds' };
const ID_OF = { orthodox: 'cpn', 'pilot-wave': 'pw', 'many-worlds': 'mw' };
const VIEW_NAME = { orthodox: 'Orthodox', 'pilot-wave': 'Pilot Wave', 'many-worlds': 'Many Worlds' };
const PRESETS = [0, 45, 90, 135];

const state = {
  phiA: 0, phiB: 60,
  detDistA: Z_DET, detDistB: Z_DET_FAR,
  interp: 'orthodox',
  speed: 1, running: false, autoRun: true, finished: false,
  showWave: true, showParticles: true, showNLCue: false, waveBright: 1, showSplit: true, mwFollow: 'random', keepHits: false, hold: false,
  tick: 0,
  counts: null, // the counts of the current pair of angles (see useRecord)
};
readUrl();

// One set of counts per pair of angles, so that settings can be compared (Bell test).
const records = new Map();
let recordSeq = 0;
function useRecord() {
  const key = `${state.phiA}|${state.phiB}`;
  if (state.counts && state.counts !== records.get(key)) lastOutcome = null; // the last pair was at other angles
  if (!records.has(key)) records.set(key, { pp: 0, pm: 0, mp: 0, mm: 0, phiA: state.phiA, phiB: state.phiB, used: 0 });
  state.counts = records.get(key);
  state.counts.used = ++recordSeq;
}
const total = (c) => c.pp + c.pm + c.mp + c.mm;
useRecord();

// ---------------------------------------------------------------- scene
const isLight = () => document.body.classList.contains('qontic-light');
const tagA = $('#tagA'), tagB = $('#tagB'), cue = $('#cue');
const host = $('#stageHost');
let lastOutcome = null;
let tilesDescription = ''; // Many Worlds pictures, for the text description of the canvas
// Screen readers: a few events are announced (a pair counted when the run stops after it, a
// branch to choose or chosen, pairs added). Not every pair while running.
function announce(text) { const el = document.getElementById('announce'); if (!el) return; el.textContent = ''; setTimeout(() => { el.textContent = text; }, 30); }
let introDone = false; // the plain introduction shows until the first pair is counted

const scene = createBellScene({
  host, state, theme: isLight() ? 'light' : 'dark',
  hooks: {
    onCounts: (counts) => { renderResults(); noteOutcome(counts); },
    onDistances: () => { syncControls(); renderResults(); },
    onFinished: () => { controlsEl.setAttribute('running', 'false'); },
    onFrame: placeLabels,
    onTiles: renderTiles,
  },
});
// the canvas goes under the labels
host.prepend(scene.canvas);

// ---------------------------------------------------------------- Many Worlds: one picture per branch
// The scene draws each branch in its own part of the canvas; these are their labels.
const tilesEl = document.createElement('div');
tilesEl.className = 'mw-tiles';
tilesEl.setAttribute('aria-hidden', 'true');
host.append(tilesEl);
const sign = (r) => (r === 1 ? '+' : '−');
const pct = (w) => (w > 0 && w < 0.001 ? '<0.1%' : `${(Math.round(w * 1000) / 10).toString()}%`);
function renderTiles(tiles) {
  // a branch's picture is veiled in proportion to how far its weight is below the largest
  const wmax = Math.max(0, ...tiles.map((t) => t.w));
  tiles.forEach((t) => { t.veil = wmax > 0 ? 0.6 * (1 - t.w / wmax) : 0; });
  const choosing = tiles.some((t) => t.choosable);
  if (choosing !== choosingBranch) {
    choosingBranch = choosing; renderStory();
    if (choosing) announce(`Both screens have fired. Choose the branch to follow: ${tiles.map((t) => `A ${sign(t.A)}, B ${sign(t.B)}, weight ${pct(t.w)}`).join('; ')}.`);
  }
  tilesDescription = tiles.length ? ` The picture shows ${tiles.length} branches: ${tiles.map((t) => `${['A', 'B'].filter((k) => t[k] !== null).map((k) => `${k} ${sign(t[k])}`).join(', ')} with weight ${pct(t.w)}${t.counted ? ', followed and counted' : ''}`).join('; ')}.` : '';
  describePicture();
  // while the pictures move only the frames and the fading of the labels change
  const kids = tilesEl.children;
  const narrow = phone();
  const idOf = (t) => `${t.A}${t.B}${t.counted ? '*' : ''}${t.choosable ? '?' : ''}${t.rect.w < 280 ? 's' : ''}${t.zoomed ? 'z' : t.offstage ? 'o' : ''}${narrow ? 'n' : ''}`;
  if (kids.length === tiles.length && tiles.every((t, i) => kids[i].dataset.id === idOf(t))) {
    tiles.forEach((t, i) => place(kids[i], t));
    return;
  }
  tilesEl.replaceChildren();
  tilesEl.hidden = !tiles.length;
  tilesEl.setAttribute('aria-hidden', String(!tiles.some((t) => t.choosable)));
  host.classList.toggle('mw-tiles-on', tiles.length > 0); // the stage hint makes room
  for (const t of tiles) {
    const el = document.createElement('div');
    if (t.offstage) { el.dataset.id = idOf(t); el.hidden = true; tilesEl.append(el); continue; }
    el.className = 'mw-tile' + (t.counted ? ' counted' : '') + (t.choosable ? ' choosable' : '') + (narrow && !t.zoomed ? ' enlargeable' : '') + (t.zoomed ? ' zoomed' : '');
    el.dataset.id = idOf(t);
    const parts = ['A', 'B'].filter((k) => t[k] !== null).sort((p, q) => (p === t.first ? -1 : q === t.first ? 1 : 0)).map((k) => `${k} ${sign(t[k])}`);
    // narrow pictures (phone, four at a time) get the short form
    const tail = t.counted ? (t.rect.w < 280 ? ' · <b>counted</b>' : ' · <b>followed, counted</b>') : narrow && !t.zoomed ? ' · <b>tap to enlarge</b>' : t.choosable && !narrow ? (t.rect.w < 280 ? ' · <b>tap</b>' : ' · <b>click to follow</b>') : '';
    el.innerHTML = t.zoomed
      ? `<span class="mw-tile-label">${parts.join(', ')} · weight ${pct(t.w)}${t.counted ? ' · <b>followed, counted</b>' : ''}</span><span class="mw-zoom-bar">${t.choosable ? '<button type="button" data-follow>Follow this branch</button>' : ''}<button type="button" data-back>All branches</button></span>`
      : t.rect.w < 280
      ? `<span class="mw-tile-label">${parts.join(' ')} · ${pct(t.w)}${tail}</span>`
      : `<span class="mw-tile-label">${parts.join(', ')} · weight ${pct(t.w)}${tail}</span>`;
    if (narrow && !t.zoomed) {
      // phones: a tap enlarges the picture; a Manual choice is made from the enlarged picture
      Object.assign(el, { tabIndex: 0, role: 'button' });
      el.setAttribute('aria-label', `Enlarge the branch ${parts.join(', ')}, weight ${pct(t.w)}`);
      el.addEventListener('click', () => scene.setZoom(`${t.A}${t.B}`));
    } else if (t.zoomed) {
      el.querySelector('[data-back]').addEventListener('click', () => scene.setZoom(null));
      el.querySelector('[data-follow]')?.addEventListener('click', () => {
        if (!scene.chooseBranch({ A: t.A, B: t.B })) return;
        state.counts.manual = (state.counts.manual || 0) + 1;
        renderResults();
        announce(`Branch A ${sign(t.A)}, B ${sign(t.B)} followed and counted.`);
      });
    } else if (t.choosable) {
      // Manual: the user chooses the branch to follow
      Object.assign(el, { tabIndex: 0, role: 'button' });
      el.setAttribute('aria-label', `Follow the branch ${parts.join(', ')}, weight ${pct(t.w)}`);
      const pick = () => {
        if (!scene.chooseBranch({ A: t.A, B: t.B })) return;
        state.counts.manual = (state.counts.manual || 0) + 1; // chosen by hand: not a fair sample
        renderResults();
        announce(`Branch A ${sign(t.A)}, B ${sign(t.B)} followed and counted.`);
      };
      el.addEventListener('click', pick);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    }
    place(el, t);
    tilesEl.append(el);
  }
}
function phone() { return matchMedia('(max-width: 760px)').matches; }
function place(el, t) {
  if (t.offstage) return;
  const r = t.shown || t.rect;
  Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  el.firstChild.style.opacity = String(t.labelAlpha ?? 1);
  el.style.background = t.veil ? (isLight() ? `rgba(246,249,251,${t.veil})` : `rgba(4,10,20,${t.veil})`) : '';
}

function placeLabels({ xA, xB, flash, flashFrom, flashKind, run, travel, landedA, landedB }) {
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
  drawInsets({ run, travel, landedA, landedB });
  if (flash > 0.02) {
    const other = flashFrom === 'A' ? 'B' : 'A';
    cue.textContent = flashKind === 'split'
      ? `Screen ${flashFrom} fires: the world splits into a branch with ${flashFrom} + and one with ${flashFrom} −`
      : flashKind === 'detected'
      ? `Screen ${flashFrom} fires: the wave function is reduced on side ${other} at once`
      : `Particle ${flashFrom} has taken a branch at its magnet: the wave that guides ${other} changes at once`;
    cue.style.opacity = String(Math.min(0.96, flash));
  } else cue.style.opacity = '0';
}

// ---------------------------------------------------------------- Pilot Wave: the packet given the other particle
// Under each label, enlarged: the particle's packet given where the other particle is, along its
// magnet axis (up is +). The dashed line is the dividing point: the particle goes up at its
// magnet if it is above the line. Shown in Pilot Wave with "Particles and paths" on, until the
// particle reaches its screen.
const insets = { A: document.getElementById('insetA'), B: document.getElementById('insetB') };
function drawInsets({ run, travel, landedA, landedB }) {
  const show = state.interp === 'pilot-wave' && state.showParticles && run && !matchMedia('(max-width: 760px)').matches;
  for (const side of ['A', 'B']) {
    const cv = insets[side], tag = side === 'A' ? tagA : tagB, landed = side === 'A' ? landedA : landedB;
    const on = show && !landed;
    cv.style.display = on ? 'block' : 'none';
    if (!on) continue;
    cv.style.left = tag.style.left;
    cv.style.top = `${tag.offsetTop + tag.offsetHeight + 6}px`;
    const dist = side === 'A' ? run.detDistA : run.detDistB, zm = dist - MAG_OFFSET;
    const d = conditionalPacket(run, Math.min(travel, dist), side);
    paintInset(cv, d, side, travel < zm, axisColors(side === 'A' ? run.phiA : run.phiB));
  }
}
function paintInset(cv, d, side, beforeMagnet, colors) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, light = isLight();
  const ink = light ? '#183747' : '#e3f3ff', dim = light ? '#5f7684' : '#8fa9ba';
  g.clearRect(0, 0, W, H);
  g.fillStyle = light ? 'rgba(246,249,251,0.92)' : 'rgba(7,16,30,0.86)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = light ? '#c9d9e0' : '#24465b'; g.strokeRect(0.5, 0.5, W - 1, H - 1);
  const other = side === 'A' ? 'B' : 'A';
  g.fillStyle = dim; g.font = '10.5px Inter, Arial, sans-serif'; g.textAlign = 'left';
  g.fillText(`${side}'s packet, given where ${other} is`, 6, 13);
  // vertical: position along the axis (up = +), enlarged around the packet
  const top = 22, bot = H - 20, x0 = 14, xMax = W - 52;
  const half = Math.max(3.5 * d.sig, d.c + 3.5 * d.sig);
  const y = (u) => top + (bot - top) * (0.5 - (u - d.centre) / (2 * half));
  const gauss = (u, m) => Math.exp(-((u - m) ** 2) / (2 * d.sig * d.sig));
  const dens = (u) => d.up * gauss(u, d.centre + d.c) + d.down * gauss(u, d.centre - d.c);
  let peak = 0; for (let k = 0; k <= 120; k++) peak = Math.max(peak, dens(d.centre - half + 2 * half * k / 120));
  const hex = (c) => `#${c.getHexString()}`;
  // fill: above the dividing line in the up colour, below in the down colour (before the magnet);
  // after it, each branch in its own colour
  for (let k = 0; k < 120; k++) {
    const u0 = d.centre - half + 2 * half * k / 120, u1 = u0 + 2 * half / 120, um = 0.5 * (u0 + u1);
    const isUp = beforeMagnet ? um > d.divide : gauss(um, d.centre + d.c) * d.up >= gauss(um, d.centre - d.c) * d.down;
    g.fillStyle = hex(isUp ? colors.up : colors.dn); g.globalAlpha = 0.55;
    g.fillRect(x0, y(u1), (xMax - x0) * dens(um) / (peak || 1), Math.max(1, y(u0) - y(u1)));
  }
  g.globalAlpha = 1;
  // outline
  g.strokeStyle = ink; g.lineWidth = 1; g.beginPath();
  for (let k = 0; k <= 120; k++) { const u = d.centre - half + 2 * half * k / 120; const X = x0 + (xMax - x0) * dens(u) / (peak || 1); if (k) g.lineTo(X, y(u)); else g.moveTo(X, y(u)); }
  g.stroke();
  // the dividing line, while the particle has not yet reached its magnet
  if (beforeMagnet) {
    g.strokeStyle = ink; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x0 - 4, y(d.divide)); g.lineTo(xMax + 4, y(d.divide)); g.stroke(); g.setLineDash([]);
  }
  // the particle
  const yp = clamp(y(d.u), top, bot);
  g.fillStyle = ink; g.beginPath(); g.arc(x0 + 10, yp, 4, 0, Math.PI * 2); g.fill();
  // weights
  g.font = '10.5px Inter, Arial, sans-serif'; g.textAlign = 'left';
  g.fillStyle = hex(colors.up); g.fillText(`+ ${Math.round(d.up * 100)}%`, xMax + 6, top + 10);
  g.fillStyle = hex(colors.dn); g.fillText(`− ${Math.round(d.down * 100)}%`, xMax + 6, bot);
  g.fillStyle = dim; g.textAlign = 'left';
  g.fillText(beforeMagnet ? 'above the line: goes up' : (d.u > d.centre ? 'in the + branch' : 'in the − branch'), 6, H - 6);
}

// ---------------------------------------------------------------- results column
// label colours: light ones on the dark theme, darker ones (contrast 4.5:1 or more) on the light theme
const BARS = [
  { key: 'pm', label: 'A +, B −', color: '#55ddaa', light: '#08704e' },
  { key: 'mp', label: 'A −, B +', color: '#55aadd', light: '#1f6aa5' },
  { key: 'pp', label: 'A +, B +', color: '#ffaa44', light: '#9a5000' },
  { key: 'mm', label: 'A −, B −', color: '#ff4466', light: '#c0173f' },
];
$('#bars').innerHTML = BARS.map((b) => `<div class="bar" data-bar="${b.key}"><div class="bar-label"><span data-bar-name style="color:${b.color}">${b.label}</span><span data-count>0 · 0%</span></div><div class="bar-track"><div class="bar-fill" style="background:${b.color}"></div><div class="bar-mark"></div></div></div>`).join('');
const result = (name) => document.querySelector(`[data-result="${name}"]`);
const fmtC = (c) => (Math.abs(c) < 0.0005 ? 0 : c).toFixed(3);

const pctText = (x) => `${Math.round(x * 100)}%`;
const minus = (t) => t.replace('-', '−');
function renderResults() {
  const c = state.counts;
  const n = total(c);
  const p = singletProbs(state.phiA, state.phiB);
  const delta = Math.abs(state.phiA - state.phiB);
  result('n').textContent = String(n);
  BARS.forEach((b) => {
    const el = document.querySelector(`[data-bar="${b.key}"]`);
    el.querySelector('[data-bar-name]').style.color = isLight() ? b.light : b.color;
    el.querySelector('[data-count]').textContent = `${c[b.key]} · ${n ? pctText(c[b.key] / n) : '0%'} (predicted ${pctText(p[b.key])})`;
    el.querySelector('.bar-fill').style.width = `${n ? c[b.key] / n * 100 : 0}%`;
    el.querySelector('.bar-mark').style.left = `calc(${p[b.key] * 100}% - 1px)`;
  });
  // with the chance scatter of a fraction near one half: 50/sqrt(n) percentage points
  const sc = n ? Math.max(1, Math.round(50 / Math.sqrt(n))) : 0;
  result('margA').textContent = n ? `${pctText((c.pp + c.pm) / n)} ± ${sc}` : '—';
  result('margB').textContent = n ? `${pctText((c.pp + c.mp) / n)} ± ${sc}` : '—';
  const cObs = correlationObserved(c);
  result('cObs').textContent = cObs === null ? '—' : `${minus(fmtC(cObs))} ± ${correlationError(cObs, n).toFixed(2)}`;
  result('cQM').textContent = minus(fmtC(correlationQM(state.phiA, state.phiB)));
  // shown in the header when the panel is folded (phones): the essentials in one line
  $('#resultsSummary').textContent = n ? `${n} pair${n === 1 ? '' : 's'} · correlation ${minus(fmtC(cObs))} (predicted ${minus(fmtC(correlationQM(state.phiA, state.phiB)))})` : 'no pairs yet';
  const likely = delta === 0 ? 'Same axis: the results are always opposite.'
    : delta === 90 ? 'Axes at right angles: opposite and equal results are equally likely.'
    : delta === 180 ? 'Axes 180° apart: the results are always the same.'
    : delta < 90 ? 'Opposite results are more likely than equal ones.'
    : 'Equal results are more likely than opposite ones.';
  // chance scatter of one bar: at most 50 / sqrt(n) percentage points (one standard deviation)
  // the warning about hand-picked branches always shows; the rest only after "more"
  const detail = n && !c.manual ? `${likely} With ${n} pair${n === 1 ? '' : 's'}, a bar is off its mark by about ±${Math.max(1, Math.round(50 / Math.sqrt(n)))} points by chance.` : likely;
  result('note').innerHTML = (c.manual ? `${c.manual} of these ${n} pairs were counted in a branch chosen by hand, so the counts are not a fair sample and are left out of S. ` : '')
    + `<span class="mf" data-k="results">${detail} </span>${moreBtn('results', 'about these counts')}`;
  const zeroPairs = delta === 0 || delta === 180;
  const perPair = zeroPairs ? 2 : 4;
  result('branchesPair').textContent = String(perPair);
  const logB = n * Math.log10(perPair);
  result('branches').textContent = n === 0 ? '1' : logB < 6 ? String(Math.round(perPair ** n)) : `${perPair}^${n} ≈ 10^${Math.floor(logB)}`;
  renderBellTest();
}
// The counted correlation of every pair of angles tried, and S when four of them combine.
// one sentence on S: how far above the local limit, and whether it agrees with the quantum value
function sVerdict({ S, err, quantum }) {
  if (!(err > 0)) return '';
  const above = (S - 2) / err, off = Math.abs(S - quantum) / err;
  const local = above >= 2 ? `${above.toFixed(1)} errors above the local limit` : above > 0 ? 'above the local limit, but by less than two errors' : 'not above the local limit';
  const qm = off <= 2 ? 'agrees with the quantum value within its error' : `${off.toFixed(1)} errors from the quantum value`;
  return `S is ${local}; it ${qm}.`;
}
function renderBellTest() {
  const tried = [...records.values()].filter((r) => total(r) > 0).sort((x, y) => y.used - x.used);
  const list = tried.map((r) => ({ phiA: r.phiA, phiB: r.phiB, n: total(r), c: correlationObserved(r), manual: r.manual || 0 }));
  const box = $('#bellTest');
  if (list.length < 2) { box.innerHTML = ''; return; }
  // pairs counted in a branch chosen by hand are no fair sample: they stay out of S
  const chsh = chshFromRecords(list.filter((r) => !r.manual));
  const rows = list.slice(0, 5).map((r) => `<tr><td>${r.phiA}°, ${r.phiB}°${r.manual ? ' <span class="by-hand" title="Some pairs at these angles were counted in a branch chosen by hand; left out of S.">by hand</span>' : ''}</td><td>${r.n}</td><td>${minus(fmtC(r.c))}</td></tr>`).join('');
  const more = list.length > 5 ? `<p class="results-note">and ${list.length - 5} more</p>` : '';
  const sLine = chsh
    ? `<p class="bell-s" title="S for A at ${chsh.a}° and ${chsh.a2}°, B at ${chsh.b}° and ${chsh.b2}°. Accounts in which each result depends only on local things give S of 2 or less."><span>S = <b>${chsh.S.toFixed(2)} ± ${chsh.err.toFixed(2)}</b></span><span>local limit 2 · quantum ${chsh.quantum.toFixed(2)}</span></p><p class="results-note"><span class="mb" data-k="s">${(chsh.S - 2) / chsh.err >= 2 ? 'S is above 2: no local account can explain these counts.' : 'S is not yet clearly above 2; add more pairs.'} </span><span class="mf" data-k="s">S combines the correlations at four pairs of angles. If each result depended only on its own side's setting and on what the pair carries from the source, S could not exceed 2, the local limit. ${sVerdict(chsh)} </span>${moreBtn('s')}</p>`
    : '<p class="results-note">S appears when two angles of A have been combined with two angles of B, with 10 pairs or more each.</p>';
  box.innerHTML = `<p class="bell-title">Angles tried (A, B)</p><table><thead><tr><th>angles</th><th>pairs</th><th>correlation</th></tr></thead><tbody>${rows}</tbody></table>${more}<p class="results-note mf" data-k="results">The predicted correlation is −cos(φ<sub>A</sub> − φ<sub>B</sub>). It is negative when the axes are less than 90° apart, where opposite results are more likely. It is positive when they are more than 90° apart, as at 0°, 135°, where equal results are more likely.</p>${sLine}`;
}
function noteOutcome(counts) {
  const n = total(counts);
  if (!n) { lastOutcome = null; renderStory(); return; }
  const pair = scene.currentPair(), res = scene.pairResult();
  introDone = true;
  lastOutcome = { first: pair.first, tie: pair.detDistA === pair.detDistB, a: res.A === 1 ? '+' : '−', b: res.B === 1 ? '+' : '−' };
  renderStory(); describePicture();
  if (!state.autoRun) announce(`Pair counted: A ${lastOutcome.a}, B ${lastOutcome.b}.`);
}
(() => {
  const vis = $('.visualization');
  if (window.matchMedia('(max-width: 760px)').matches) {
    vis.classList.add('results-min');
    const b = $('[data-results-collapse]'); b.textContent = '+'; b.setAttribute('aria-label', 'Show results'); b.setAttribute('aria-expanded', 'false'); b.title = 'Show results';
  }
  $('[data-results-collapse]').addEventListener('click', (e) => {
    const min = vis.classList.toggle('results-min');
    e.currentTarget.textContent = min ? '+' : '−';
    e.currentTarget.setAttribute('aria-label', min ? 'Show results' : 'Minimise results');
    e.currentTarget.title = min ? 'Show results' : 'Minimise';
    e.currentTarget.setAttribute('aria-expanded', String(!min));
  });
})();

// ---------------------------------------------------------------- caption below the picture
const CAPTIONS = {
  orthodox: '<b>Orthodox</b> (the standard textbook account). The coloured shapes are the wave function: one packet (a lump of wave) on each side, which the magnet divides into two branches, one going up and one going down. When the first screen fires, the wave is reduced (collapses) on both sides at once: the far packet changes colour. The formalism gives no path between the source and the screens.',
  'many-worlds': '<b>Many Worlds.</b> The coloured shapes are the wave of the pair, which never collapses. When a screen fires, the world splits into two branches, one for each result, with their weights, and the picture divides; when the other screen fires, each branch splits again. All continue. In each, the far packet is the part of the wave that goes with the result seen there. To keep one record of counts, the app then follows one branch, at random with its weight or by your click. The theory itself picks none: the other branches go on, and are no longer drawn.',
  'pilot-wave': '<b>Pilot Wave.</b> Each dot is a particle with a definite position, guided by the wave of the pair. Both branches persist on each side; a particle is in one of them. When the first particle takes a branch at its magnet, the branches that guide the other particle change weight at once, however far away it is. The small plots show each packet given where the other particle is, enlarged: a particle goes up if it is above the dashed line.',
};
// Brief by default: each caption and note shows a short line; "more" opens the rest in place.
// The open blocks are kept as classes on <body> (more-caption, more-nosignal, ...), so text that
// is drawn again keeps its state.
const moreBtn = (k, more = 'more') => `<button type="button" class="more-link" data-more="${k}" aria-expanded="${document.body.classList.contains(`more-${k}`)}"><span class="mb" data-k="${k}">${more}</span><span class="mf" data-k="${k}">less</span></button>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-more]'); if (!b) return;
  const k = b.dataset.more, open = document.body.classList.toggle(`more-${k}`);
  document.querySelectorAll(`[data-more="${k}"]`).forEach((x) => x.setAttribute('aria-expanded', String(open)));
});
const BRIEF = {
  orthodox: '<b>Orthodox.</b> The wave only. The first hit collapses it on both sides.',
  'pilot-wave': '<b>Pilot Wave.</b> Each dot is a particle, guided by the wave of the pair.',
  'many-worlds': '<b>Many Worlds.</b> Nothing collapses. Each hit splits the world.',
};
const INTRO = [
  'A source in the middle sends out two particles at a time, one to each side. Each passes a magnet and reaches a screen, which fires (records the hit), with one of two results: up (+) or down (−).',
  'Press <b>Start</b> to send pairs. The bars in the results panel count the two results together and compare them with the prediction.',
];
let choosingBranch = false; // Many Worlds, Manual: the app waits for a click on a branch
function renderStory() {
  // the view's own caption shows from the start; before the first pair is counted the two
  // introduction lines stand above it
  $('#viewCaption').innerHTML = (introDone ? '' : `<span class="story-intro">${INTRO[0]} ${INTRO[1]}</span>`) + `<span class="story-view"><span class="mb" data-k="caption">${BRIEF[state.interp]} </span><span class="mf" data-k="caption">${CAPTIONS[state.interp]} </span>${moreBtn('caption')}</span>`;
  if (choosingBranch) { $('#liveLine').innerHTML = phone() ? '<b>Tap a picture to enlarge it, then “Follow this branch”.</b> Its results are then counted.' : '<b>Click the picture of the branch to follow.</b> Its results are then counted.'; return; }
  if (!introDone) { $('#liveLine').textContent = ''; return; }
  $('#liveLine').textContent = lastOutcome
    ? `Last pair: ${lastOutcome.tie ? 'both screens fired together' : `screen ${lastOutcome.first} fired first`}. Results: A ${lastOutcome.a}, B ${lastOutcome.b}.`
    : total(state.counts) ? 'Pairs added to the counts without being shown.' : 'No pair counted at these angles yet.';
}

// ---------------------------------------------------------------- labels on the picture
function legend(el, colors) {
  const hex = (c) => `#${c.getHexString()}`;
  el.innerHTML = `<span><i style="background:${hex(colors.up)}">+</i><span class="lg-word">branch</span></span><span><i style="background:${hex(colors.dn)}">−</i><span class="lg-word">branch</span></span>`;
}
function renderTags() {
  const tie = state.detDistA === state.detDistB;
  const first = tie ? null : firstSide(state.detDistA, state.detDistB);
  // .wide parts are dropped on phones (css)
  $('#tagAText').innerHTML = `A  φ = ${state.phiA}°<span class="wide">  distance ${state.detDistA.toFixed(1)}</span>`;
  $('#tagBText').innerHTML = `B  φ = ${state.phiB}°<span class="wide">  distance ${state.detDistB.toFixed(1)}</span>`;
  const order = (isFirst) => (tie ? 'same time' : isFirst ? '★ <span class="wide">fires </span>first' : '<span class="wide">fires </span>second');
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
  useRecord();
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

function describePicture() {
  const tie = state.detDistA === state.detDistB;
  const first = tie ? 'Both screens are at the same distance.' : `Screen ${firstSide(state.detDistA, state.detDistB)} is closer and fires first.`;
  const last = lastOutcome ? ` Last pair: A gave ${lastOutcome.a}, B gave ${lastOutcome.b}.` : '';
  $('#stageHost').setAttribute('aria-label', `${VIEW_NAME[state.interp]} view. Magnet A at ${state.phiA}°, magnet B at ${state.phiB}°. Screen A at distance ${state.detDistA.toFixed(1)}, screen B at ${state.detDistB.toFixed(1)}. ${first}${last}${tilesDescription}`);
}
function syncControls() {
  $('#phiA').value = state.phiA; $('#phiAOut').textContent = `${state.phiA}°`;
  $('#phiA').setAttribute('aria-valuetext', `${state.phiA} degrees`); $('#phiB').setAttribute('aria-valuetext', `${state.phiB} degrees`);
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
  $('#resultsTitle').textContent = state.interp === 'many-worlds' ? 'Record of the branch followed' : 'Joint results';
  controlsEl.setAttribute('interpretation', ID_OF[state.interp]);
  controlsEl.setAttribute('accent', { orthodox: '#ff9966', 'pilot-wave': '#44ddff', 'many-worlds': '#c39bff' }[state.interp]);
  renderTags(); renderStory(); describePicture();
}

function start() {
  if (state.finished) scene.nextPair();
  state.running = true;
  controlsEl.setAttribute('running', 'true');
}
function stop() { state.running = false; controlsEl.setAttribute('running', 'false'); }
function reset() {
  stop();
  records.clear(); useRecord();
  scene.reset();
  lastOutcome = null;
  renderResults(); renderStory();
}
// Statistics only: pairs sampled by the same model, added to the counts without being drawn.
// 100 pairs added to the counts of the present angles without being shown
function addPairs() {
  lastOutcome = null; // the last pair shown is no longer the last pair counted
  for (let i = 0; i < 100; i++) {
    state.counts[sampleRun({ phiA: state.phiA, phiB: state.phiB, detDistA: state.detDistA, detDistB: state.detDistB, dz: 0.02 }).key]++;
  }
  introDone = true;
}
$('#addPairs').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  if (button.disabled) return;
  const label = button.textContent, rec = state.counts;
  const args = { phiA: state.phiA, phiB: state.phiB, detDistA: state.detDistA, detDistB: state.detDistB, dz: 0.02 };
  button.disabled = true; button.textContent = 'Adding…'; button.setAttribute('aria-busy', 'true');
  lastOutcome = null;
  for (let chunk = 0; chunk < 10; chunk++) {
    for (let i = 0; i < 10; i++) rec[sampleRun(args).key]++;
    await new Promise((r) => setTimeout(r, 0)); // let the page draw between chunks
    if (rec === state.counts) renderResults();
  }
  introDone = true;
  button.disabled = false; button.textContent = label; button.removeAttribute('aria-busy');
  renderResults(); renderStory();
  announce(`100 pairs added at magnet A ${args.phiA}°, magnet B ${args.phiB}°.`);
});
controlsEl.addEventListener('qontic:start', start);
controlsEl.addEventListener('qontic:stop', stop);
controlsEl.addEventListener('qontic:reset', reset);
const manualHint = () => document.getElementById('manualHint').classList.toggle('off', state.mwFollow !== 'manual');
document.getElementById('mwFollow').addEventListener('change', (e) => { state.mwFollow = e.target.value; manualHint(); });
manualHint();
controlsEl.addEventListener('qontic:autorun', (e) => { state.autoRun = e.detail.autoRun; controlsEl.setAttribute('auto-run', String(state.autoRun)); });
controlsEl.addEventListener('qontic:speed', (e) => { state.speed = e.detail.speed; });
controlsEl.addEventListener('qontic:interpretation', (e) => {
  // a view changes the picture and the wording, never the pair in flight or the record
  state.interp = VIEW_OF[e.detail.interpretation] || 'orthodox';
  introDone = true; // someone who changes the view wants the view's caption
  syncControls();
});
controlsEl.addEventListener('qontic:tab', (e) => {
  controlsEl.setAttribute('active-tab', e.detail.tab);
  document.querySelectorAll('[data-control-pane]').forEach((p) => p.classList.toggle('hidden', p.dataset.controlPane !== e.detail.tab));
});
controlsEl.addEventListener('qontic:theme', () => { scene.setTheme(isLight() ? 'light' : 'dark'); renderResults(); });
new MutationObserver(() => { scene.setTheme(isLight() ? 'light' : 'dark'); renderResults(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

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
// "Watch it in the simulation" opens the simulation with the question's settings and an empty
// record. Reading a question does not change the simulation.
function applySettings({ phiA, phiB, detDistA, detDistB, view, addPairsAt = [] }) {
  stop();
  state.detDistA = detDistA; state.detDistB = detDistB; state.interp = view;
  state.phiA = phiA; state.phiB = phiB;
  useRecord(); // the question starts from empty counts at its own angles; other angles keep theirs
  scene.resetCamera();
  scene.reset();
  // a question may ask for counts at several settings to compare (e.g. B at 0° and at 90°)
  for (const [a, b] of addPairsAt) { state.phiA = a; state.phiB = b; useRecord(); addPairs(); }
  state.phiA = phiA; state.phiB = phiB; useRecord();
  lastOutcome = null;
  syncControls(); renderResults();
}
mountQonticQuiz({
  panel: $('#quiz'), tab: $('.tabs [data-view="quiz"]'), simulationTab: $('.tabs [data-view="sim"]'),
  intro: QUIZ_INTRO, score: true, shareLink: true, shuffle: true,
  questions: bellQuestions(),
  onWatch: (q) => { applySettings(q.settings); if (!q.settings.addPairsAt) start(); else renderStory(); },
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
  togglePlayback: () => { if ($('[data-panel="sim"]').classList.contains('hidden')) return; if (state.running) stop(); else start(); },
  reset,
  screenshot: () => document.querySelector('.qontic-media-toolbar button[aria-label="Screenshot"]')?.click(),
});
// Restore default settings: the app keeps nothing between visits, so the plain address is the
// first-visit state (Orthodox, 0° and 60°, distances 7 and 14, stopped at the source).
mountQonticDefaults({ host: document.querySelector('.controls') });

syncControls();
renderResults();
scene.start();

// For automated checks only (tests drive the page with ?debug=1).
if (new URLSearchParams(location.search).has('debug')) window.qonticBell = { state, scene };

// ---------------------------------------------------------------- phones and the Physics tab
// When the layout stacks (narrow windows), the caption goes below the controls, so that Start
// sits right under the picture and the results.
(() => {
  const story = document.getElementById('story'), vis = document.querySelector('.visualization'), aside = document.querySelector('aside.controls');
  const narrow = matchMedia('(max-width: 1000px)');
  const place = () => { if (narrow.matches) { if (story.previousElementSibling !== aside) aside.after(story); } else if (story.parentElement !== vis) vis.append(story); };
  narrow.addEventListener('change', place); place();
})();
// A list of the sections at the top of the Physics tab, to jump to on a long page.
(() => {
  const panel = document.querySelector('[data-panel="physics"]');
  const heads = [...panel.querySelectorAll('h2')];
  if (heads.length < 4) return;
  const nav = document.createElement('nav');
  nav.className = 'physics-contents'; nav.setAttribute('aria-label', 'Sections');
  nav.innerHTML = '<span>Sections:</span> ' + heads.map((h, i) => {
    h.id ||= `sec-${i + 1}`;
    return `<a href="#${h.id}">${h.textContent}</a>`;
  }).join(' · ');
  heads[0].before(nav);
})();
