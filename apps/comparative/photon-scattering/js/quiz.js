// Quiz tab (shared qontic-quiz.js). Text and numbers: js/quiz-text.js. The still pictures show the apparatus and the
// setting, never the answer; the Many Worlds picture would, so it appears after the answer.
import { mountQonticQuiz } from '../../../../shared/qontic-quiz.js?v=10';
import { QUESTIONS, QUIZ_INTRO } from './quiz-text.js?v=0.14.1';
import * as M from './model.js?v=0.14.1';
import { rgb, branchColors } from './render/palette.js?v=0.14.1';

function picture(canvas, q, pal) {
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height, s = q.setup;
  c.fillStyle = rgb(pal.bg); c.fillRect(0, 0, W, H);
  const gx = [60, 180, 300], y0 = 250, y1 = 130, yTop = 60, yBot = 300;
  c.strokeStyle = pal.grating; c.lineWidth = 2.2; c.setLineDash([5, 5]);
  for (const x of gx) { c.beginPath(); c.moveTo(x, yTop); c.lineTo(x, yBot); c.stroke(); }
  c.setLineDash([]);
  c.fillStyle = pal.text; c.font = '500 13px Inter, sans-serif'; c.textAlign = 'center';
  ['G1', 'G2', 'G3'].forEach((t, i) => c.fillText(t, gx[i], 48)); c.fillText('Na', 22, y0 - 16); c.fillStyle = pal.dim; c.fillRect(17, y0 - 9, 10, 18);
  // the two paths
  c.strokeStyle = rgb(pal.wave); c.lineWidth = 5; c.lineCap = 'round'; c.globalAlpha = 0.85;
  c.beginPath(); c.moveTo(28, y0); c.lineTo(gx[0], y0); c.lineTo(gx[1], y0); c.lineTo(gx[2], y1 + 10); c.stroke();
  c.beginPath(); c.moveTo(gx[0], y0); c.lineTo(gx[1], y1); c.lineTo(gx[2], y1 + 10); c.stroke(); c.globalAlpha = 1;
  // the laser: where the paths are d apart (position not to scale; the label gives d)
  if (s.laser) {
    const xl = gx[0] + 18 + 80 * Math.min(1, s.d), ya = y0, yb = y0 - (xl - gx[0]) * (y0 - y1) / (gx[1] - gx[0]);
    c.strokeStyle = rgb(pal.photon); c.lineWidth = 3; c.beginPath(); c.moveTo(xl, yBot + 6); c.lineTo(xl, yTop + 4); c.stroke();
    c.beginPath(); c.moveTo(xl - 5, yTop + 12); c.lineTo(xl, yTop + 2); c.lineTo(xl + 5, yTop + 12); c.stroke();
    c.lineWidth = 1.2; for (const yc of [ya, yb]) for (const r of [14, 24]) { c.globalAlpha = r === 14 ? 0.8 : 0.45; c.beginPath(); c.arc(xl, yc, r, 0, 7); c.stroke(); } c.globalAlpha = 1;
    c.fillStyle = rgb(pal.photon); c.textAlign = 'left'; c.fillText(`laser · d = ${s.d} λ`, Math.min(W - 130, xl + 10), yBot + 22);
    if (s.n > 1) c.fillText(`${s.n} photons per atom`, Math.min(W - 150, xl + 10), yBot + 40);
  } else { c.fillStyle = pal.dim; c.textAlign = 'left'; c.fillText('laser off', gx[0] + 30, yBot + 22); }
  // the screen
  c.strokeStyle = pal.dim; c.lineWidth = 1; c.strokeRect(308, yTop, 40, yBot - yTop);
  c.fillStyle = pal.text; c.textAlign = 'center';
  if (q.id === 'branches') {                              // after the answer: branches by weight
    const su = M.setup({ ...M.RAW_DEFAULTS, ...s }), cols = branchColors(su.bins.length, pal.light); let y = yTop + 1;
    su.bins.forEach((b, i) => { const h = b.w * (yBot - yTop - 2); c.fillStyle = rgb(cols[i]); c.fillRect(309, y, 38, h - 1); y += h; });
    c.fillStyle = pal.text; c.fillText('weights', 328, yBot + 22);
  } else { c.font = '600 26px Inter, sans-serif'; c.fillText('?', 328, (yTop + yBot) / 2 + 9); }
}

// The first question the student opens saves what was on the page (settings, view, atoms), as the guided run does; the stage
// then offers it back until it is used or the page is reset.
export function mountPsQuiz({ panel, tab, simulationTab, app, back }) {
  let saved = null;
  const offer = (on) => { back.parentElement.hidden = !on; };
  back.addEventListener('click', () => { if (saved) app.restore(saved); saved = null; offer(false); });
  const questions = QUESTIONS.map((q) => ({ ...q,
    prepare() { if (!saved) { app.endGuide(); saved = app.save(); offer(true); } app.setSort(false); app.set(q.setup); app.setView(q.view || 'orthodox'); app.clear(); },
    draw(canvas) { picture(canvas, q, app.palette()); },
    caption: q.setup.laser ? 'The apparatus from above. The rings are the light leaving the two paths; the laser position is not to scale.' : 'The apparatus from above.' }));
  let watched = null;
  const quiz = mountQonticQuiz({ panel, tab, simulationTab, questions, intro: QUIZ_INTRO, score: true, shareLink: true,
    onWatch(q) { watched = q.id; app.setView(q.view || 'orthodox'); if (q.view === 'pilot') app.followOne(); else { app.send(1000); if (q.sort) app.setSort(true); } } });
  // Back on the quiz after "Watch it": the explanation adds what the student's own atoms gave, as long as the page still has
  // the setting of the question. Read from the atoms on the screen, with the standard error.
  tab.addEventListener('click', () => {
    const q = questions[quiz.index], box = panel.querySelector('.qontic-quiz-feedback'); if (!box.firstChild || watched !== q.id || q.watch === false || q.ownV === false) return;
    box.querySelector('[data-own]')?.remove();
    const r = app.run(); if (r.N < 30 || r.slit || Object.entries(q.setup).some(([k, v]) => r.raw[k] !== v)) return;
    const pc = (v) => Math.round(100 * Math.min(1, v)), p = document.createElement('p'); p.className = 'qontic-quiz-detail'; p.dataset.own = '';
    p.textContent = `Your run: ${r.N.toLocaleString('en-US')} atoms, V = ${pc(r.V)} ± ${pc(r.sig)} % (model ${pc(r.model)} %).` + (q.sort && r.sorted ? ` With the six groups lined up, V = ${pc(r.sorted.V)} ± ${pc(r.sorted.sigmaV)} % (model ${pc(Math.sin(Math.PI / M.GROUPS) / (Math.PI / M.GROUPS))} %).` : '');
    box.append(p);
  });
  quiz.forget = () => { saved = null; offer(false); };
  return quiz;
}
