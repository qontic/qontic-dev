// Quiz tab (shared qontic-quiz.js): ten questions, asked before the student watches. Their text and numbers are in
// js/quiz-text.js (checked against the engine by tests/quiz-numbers.test.mjs); this module adds the pictures and the runs.
// Each still picture is drawn from the model (gratings, gas density ∝ pressure, predicted screen curves) and does not show the answer;
// the Many Worlds picture would (separate branches), so it appears only after an answer.
import { mountQonticQuiz } from '../../../../shared/qontic-quiz.js?v=10';
import { typesetLeaves } from './ui/math.js?v=2.14.1';
import { QUESTIONS, QUIZ_INTRO } from './quiz-text.js?v=2.14.1';

const light = () => document.body.classList.contains('qontic-light');
const ink = () => light()
  ? { bg: '#f4f7f9', grating: '#51697a', gas: '#b4691f', text: '#1d2a33', dim: '#5d7180', wave: '#11808f', curve: '#11808f', path: '#1d2a33' }
  : { bg: '#07131d', grating: '#b8cbd6', gas: '#e3a35a', text: '#e9f4f8', dim: '#8aa3b1', wave: '#55d8e6', curve: '#7cecff', path: '#ffffff' };

/** The apparatus seen from above: source, G1, G2, G3 and the screen box; gas molecules scattered with a density ∝ pressure (seeded). */
function apparatus(c, { p = 0, label = '' } = {}) {
  const k = ink(), W = c.canvas.width, H = c.canvas.height, x = { src: 22, g1: 70, g2: 160, g3: 250, scr: 268 };
  c.fillStyle = k.bg; c.fillRect(0, 0, W, H);
  c.strokeStyle = k.grating; c.lineWidth = 2;
  for (const gx of [x.g1, x.g2, x.g3]) for (let y = 40; y < 300; y += 14) { c.beginPath(); c.moveTo(gx, y); c.lineTo(gx, y + 8); c.stroke(); }
  c.fillStyle = k.dim; c.font = '500 12px Inter, sans-serif'; c.textAlign = 'center';
  c.fillText('G1', x.g1, 28); c.fillText('G2', x.g2, 28); c.fillText('G3', x.g3, 28); c.fillText('C₇₀', x.src, 176);
  c.fillRect(x.src - 6, 182, 12, 18);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  c.fillStyle = k.gas; for (let i = 0; i < Math.round(90 * p); i++) { c.beginPath(); c.arc(x.g1 + 6 + r() * (x.g3 - x.g1 - 12), 40 + r() * 260, 2, 0, 7); c.fill(); }
  c.fillStyle = k.text; c.textAlign = 'left'; c.font = '400 12.5px Inter, sans-serif';
  c.fillText(label || (p > 0 ? `methane, ${p} × 10⁻⁶ mbar` : 'no gas'), 12, 340);
  return { x, k };
}
/** The screen to the right of G3: a frame, and optional predicted curves (rows of the model's pattern, scaled to the box). */
function screen(c, { curves = [] } = {}) {
  const k = ink(), X0 = 272, X1 = 350, Y0 = 40, Y1 = 300;
  c.strokeStyle = k.dim; c.lineWidth = 1; c.strokeRect(X0, Y0, X1 - X0, Y1 - Y0);
  for (const { y, dash = [], color = k.curve } of curves) {
    const max = Math.max(...y); c.strokeStyle = color; c.lineWidth = 1.6; c.setLineDash(dash); c.beginPath();
    y.forEach((v, i) => { const yy = Y0 + (Y1 - Y0) * i / (y.length - 1), xx = X0 + 2 + (X1 - X0 - 4) * v / max; i ? c.lineTo(xx, yy) : c.moveTo(xx, yy); });
    c.stroke(); c.setLineDash([]);
  }
}
/** The central part of a predicted pattern (the counted window), resampled to n rows. */
const central = (arr, n = 90) => { const a = Array.from(arr), m = a.length, lo = Math.round(m * 0.3), hi = Math.round(m * 0.7); return Array.from({ length: n }, (_, i) => a[lo + Math.round((hi - lo - 1) * i / (n - 1))]); };

export function mountGasQuiz({ panel, tab, simulationTab, app }) {
  let watch = () => {};
  const dashedVac = () => ({ y: central(app.predict({ gas: 'none', p: 0 }).vac), dash: [4, 3] });
  const allClicks = () => ({ y: central(app.predict({ gas: 'CH4', p: 0.5 }).gas) });
  const plain = (p, label) => cv => { const c = cv.getContext('2d'); apparatus(c, { p, label }); screen(c); };
  const DRAW = {
    'no-gas': plain(0),
    'some-gas': plain(0.5),
    'four-times': cv => { const c = cv.getContext('2d'); apparatus(c, { p: 2 }); screen(c, { curves: [dashedVac()] }); },
    untouched: plain(0.5, 'methane, 0.5 × 10⁻⁶ mbar · 0.72 collisions per molecule'),
    subset: cv => { const c = cv.getContext('2d'); apparatus(c, { p: 0.5 }); screen(c, { curves: [allClicks()] }); },
    sort: cv => { const c = cv.getContext('2d'); apparatus(c, { p: 0.5 }); screen(c, { curves: [allClicks()] }); },
    count: plain(2),
    views: plain(0.5, 'Orthodox · Pilot Wave · Many Worlds'),
    pilot: cv => { const c = cv.getContext('2d'), { x, k } = apparatus(c, { p: 0.5, label: 'Pilot Wave · methane, 0.5 × 10⁻⁶ mbar' }); screen(c);
      c.strokeStyle = k.path; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x.src, 190); c.lineTo(x.g1, 186); c.lineTo(x.g2, 160); c.lineTo(205, 150); c.stroke();
      c.fillStyle = k.gas; c.beginPath(); c.arc(209, 146, 4, 0, 7); c.fill(); },
    outcome: cv => { const c = cv.getContext('2d'), { x, k } = apparatus(c, { p: 0.5, label: 'Many Worlds · methane, 0.5 × 10⁻⁶ mbar' }); screen(c);
      c.strokeStyle = k.wave; for (const [dy, w] of [[-40, 0.5], [0, 1], [40, 0.5]]) { c.globalAlpha = w; c.lineWidth = 1 + 2 * w; c.beginPath(); c.moveTo(205, 150); c.lineTo(x.g3, 150 + dy * 1.1); c.stroke(); }
      c.globalAlpha = 1; c.strokeStyle = k.path; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x.src, 190); c.lineTo(x.g1, 186); c.lineTo(x.g2, 160); c.lineTo(205, 150); c.stroke(); },
  };
  // Opening or answering a question changes nothing in the simulation; "Watch it in the simulation" sets the question's view,
  // gas, pressure and detector view, clears the screen and sends the molecules.
  const run = ({ view = 'orthodox', p, detView = 'all', sorted = false, send }) => {
    app.setView(view); app.setGas('CH4'); app.setPressure(p); app.setSorted(false); app.setDetView(detView); app.clear();
    if (send === 'start') app.start(); else app.send(send);   // 'start': one molecule after another, so a struck one is soon on the stage
    if (sorted) app.setSorted(true);
  };
  const questions = QUESTIONS.map(q => ({ ...q, prepare: () => { watch = () => run(q.setup); }, draw: DRAW[q.id] }));
  new MutationObserver(() => typesetLeaves(panel)).observe(panel, { childList: true, subtree: true, characterData: true });
  const api = mountQonticQuiz({ panel, tab, simulationTab, questions, score: true, shareLink: true, title: 'Quiz · predict before you watch',
    intro: QUIZ_INTRO, onWatch: () => { app.showPage(0); watch(); } });
  // the picture follows the theme: redraw it (unless it is still hidden until an answer)
  api.redraw = () => { const k = api.index, qq = questions[k], cv = panel.querySelector('canvas');
    if (qq && cv && !(qq.drawAfterAnswer && !panel.querySelector('.qontic-quiz-correct'))) qq.draw(cv); };
  return api;
}
