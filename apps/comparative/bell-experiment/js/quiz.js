// Bell Experiment: questions for the Quiz tab (shared/qontic-quiz.js) and their still pictures.
// A picture shows the settings only, never a result.
import { singletProbs, SIG } from './bell-engine.js?v=2.15.0';

export const QUIZ_INTRO = 'A source sends out pairs of spin-½ particles in the singlet state. Each particle passes a magnet set at an angle and gives one of two results, + or −.';

const pct = (x) => Math.round(x * 100);
const opposite = (a, b) => { const p = singletProbs(a, b); return pct(p.pm + p.mp); };

// Each question carries `settings`: the state "Watch it in the simulation" opens. Looking at a
// question does not touch the simulation.
export function bellQuestions() {
  const setup = (s) => ({ detDistA: 7, detDistB: 14, view: 'orthodox', ...s });
  return [
    {
      question: 'Both magnets are set at 0°. Particle A gives +. What does particle B give?',
      answer: 'minus', caption: 'Magnet A at 0°, magnet B at 0°.',
      answers: [{ id: 'minus', label: 'Always −' }, { id: 'plus', label: 'Always +' }, { id: 'half', label: '+ or −, half the time each' }, { id: 'mostly', label: '− three times out of four' }],
      settings: setup({ phiA: 0, phiB: 0 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 0 }),
      plain: 'Always −. With the same axis on both sides, the two results are always opposite.',
      explain: 'In the singlet state the total spin is zero along every axis, so P(+,+) = P(−,−) = ½ sin²(Δφ/2) = 0 for Δφ = 0. Either side alone still gives + half the time.',
    },
    {
      question: 'Magnet A is at 0°, magnet B at 90°. Particle A gives +. What does particle B give?',
      answer: 'half', caption: 'Magnet A at 0°, magnet B at 90°.',
      answers: [{ id: 'minus', label: 'Always −' }, { id: 'plus', label: 'Always +' }, { id: 'half', label: '+ or −, half the time each' }, { id: 'mostly', label: '− three times out of four' }],
      settings: setup({ phiA: 0, phiB: 90 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 90 }),
      plain: 'Half and half. With the axes at right angles, A\'s result says nothing about B\'s.',
      explain: 'All four joint results have probability ¼ at Δφ = 90°, and the correlation −cos Δφ is zero.',
    },
    {
      question: 'Magnet A is at 0°, magnet B at 60°. Out of 100 pairs, in about how many are the two results opposite?',
      answer: 'q75', caption: 'Magnet A at 0°, magnet B at 60°.',
      answers: [{ id: 'q100', label: 'About 100' }, { id: 'q75', label: 'About 75' }, { id: 'q67', label: 'About 67' }, { id: 'q50', label: 'About 50' }],
      settings: setup({ phiA: 0, phiB: 60 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 60 }),
      plain: `About ${opposite(0, 60)}. The fraction of opposite results is cos²(Δφ/2), not a straight line between 100 at 0° and 0 at 180°.`,
      explain: 'P(+,−) + P(−,+) = cos²(30°) = 0.75. The straight line would give 67. The difference between 75 and 67 is where Bell\'s inequality comes from: see the next question.',
    },
    {
      question: 'Suppose each particle left the source already carrying a fixed answer, + or −, for every angle, opposite to its partner\'s. With magnets 60° apart the results are the same in 25 of 100 pairs (previous question: 75 of 100 are opposite). Then with magnet A at 0° and magnet B at 120° the results could be the same in at most 25 + 25 = 50 of 100 pairs. In the real experiment, in about how many of 100 pairs are they the same?',
      answer: 's75', caption: 'Magnet A at 0°, magnet B at 120°.',
      answers: [{ id: 's25', label: 'About 25' }, { id: 's50', label: 'About 50' }, { id: 's75', label: 'About 75' }, { id: 's100', label: 'About 100' }],
      settings: setup({ phiA: 0, phiB: 120 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 120 }),
      plain: `About ${100 - opposite(0, 120)}: more than the 50 that carried answers allow.`,
      explain: 'P(same) = sin²(60°) = 0.75. Why carried answers allow at most 50: call a, b, c the answers particle A carries for 0°, 60° and 120°; its partner carries the opposite ones. The results at 0° and 120° are the same when a and c differ. Then b, which can only be + or −, differs from a or from c, so that pair would also give the same results at 0° and 60° or at 60° and 120°: at most 25 + 25. Quantum mechanics and the experiments exceed the limit. This is Bell\'s inequality in its simplest form; the argument assumes that the magnet angles are chosen freely, independently of what the pair carries. The inequality in the Physics tab (CHSH) is the same idea with four angles.',
    },
    {
      question: 'While the pairs are in flight, magnet B is turned from 0° to 90°. Magnet A stays at 0°. What happens to the fraction of + results on side A?',
      answer: 'same', caption: 'Magnet A at 0°. Magnet B is turned to 90°.',
      answers: [{ id: 'same', label: 'Nothing: it stays at one half' }, { id: 'up', label: 'It goes up' }, { id: 'down', label: 'It goes down' }, { id: 'flip', label: 'Every + on side A becomes a −' }],
      settings: setup({ phiA: 0, phiB: 0 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 90, turning: true }),
      plain: 'Nothing. Side A gives + half the time whatever is done on side B.',
      explain: 'P(A = +) = P(+,+) + P(+,−) = ½ for every Δφ. The setting of one magnet cannot be read from the results on the other side, so the pair cannot carry a signal. The correlation shows only when the two lists of results are compared. In the simulation: press “Add 100 pairs” at 0°, turn magnet B to 90° and add pairs again; “A alone gave +” stays near one half.',
    },
    {
      question: 'Orthodox view. Screen A fires first and gives + with magnet A at 0°. Particle B has not reached its magnet, which is at 60°. What does the orthodox account say about particle B now?',
      answer: 'reduced', caption: 'Screen A has fired: A gave +. B is still in flight.',
      answers: [
        { id: 'reduced', label: 'B is now spin down along 0°: + with probability ¼ at 60°' },
        { id: 'unchanged', label: 'Nothing changes until B reaches its magnet: + with probability ½' },
        { id: 'fixed', label: 'B is now certain to give − at its 60° magnet' },
        { id: 'signal', label: 'A signal is now on its way from A to B' },
      ],
      settings: setup({ phiA: 0, phiB: 60 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 60, firedA: true }),
      plain: 'The wave function of the pair is reduced at once: B is now spin down along 0°, and at 60° that gives + with probability ¼.',
      explain: 'In the orthodox account the state (|↑↓⟩ − |↓↑⟩)/√2, with A written first and spin measured along 0°, becomes |↑↓⟩ when A gives +. Along an axis 60° away, spin down gives + with probability sin²(30°) = ¼. The reduction is instantaneous and does not depend on the distance, so it is not local either. Nothing travels: B\'s own results stay half + and half − when A\'s results are not known.',
    },
    {
      question: 'Pilot Wave view. Particle A reaches its magnet, at 0°, first and goes up (+). Magnet B is at 60°, so B now goes up with probability ¼. B is guided by its packet given where A is, and for a given position of A the paths of B cannot cross. Particle B arrives just above the centre of that packet. Which way does it go?',
      answer: 'down', caption: 'Particle B at its magnet, in its packet given where A is. The dashed line marks the top quarter of that packet.',
      answers: [{ id: 'up', label: 'Up: it is above the centre' }, { id: 'down', label: 'Down' }, { id: 'half', label: 'Up or down at random, half the time each' }, { id: 'three', label: 'Up or down at random, down three times out of four' }],
      settings: setup({ phiA: 0, phiB: 60, view: 'pilot-wave' }), draw: (c) => drawPacket(c),
      plain: 'Down. The particles that go up are those in the top quarter of the packet, and B is below that line.',
      explain: 'Given A = +, the up branch on side B has weight sin²(30°) = ¼. B goes up only if it lies in the upper ¼ of its packet given where A is, which starts 0.67 widths above the centre of that packet. Nothing is random at the magnet: the result follows from where B is, where A is, and what happened on side A. Had B reached its magnet well before A, the same particle could have gone up.',
    },
  ];
}

// ---------------------------------------------------------------- pictures
function theme() {
  const light = document.body.classList.contains('qontic-light');
  return light
    ? { bg: '#f6f9fb', ink: '#183747', dim: '#5f7684', a: '#0a6f86', b: '#a3501c', line: '#9fb4c0' }
    : { bg: '#07101e', ink: '#d9edf7', dim: '#8299aa', a: '#44ddff', b: '#ff9966', line: '#2b4e63' };
}
function magnetDial(g, x, y, phiDeg, color, label, t) {
  g.strokeStyle = t.line; g.lineWidth = 1;
  g.beginPath(); g.arc(x, y, 46, 0, Math.PI * 2); g.stroke();
  g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x, y + 46); g.lineTo(x, y - 46); g.stroke(); g.setLineDash([]);
  const p = phiDeg * Math.PI / 180, dx = Math.sin(p), dy = -Math.cos(p); // 0 deg is up, angles turn clockwise
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x - dx * 40, y - dy * 40); g.lineTo(x + dx * 40, y + dy * 40); g.stroke();
  g.beginPath(); g.moveTo(x + dx * 46, y + dy * 46); g.lineTo(x + dx * 32 - dy * 7, y + dy * 32 + dx * 7); g.lineTo(x + dx * 32 + dy * 7, y + dy * 32 - dx * 7); g.closePath(); g.fill();
  g.font = '600 15px Inter, Arial, sans-serif'; g.textAlign = 'center';
  g.fillText(label, x, y + 74);
  g.font = '14px Inter, Arial, sans-serif'; g.fillText(`${phiDeg}°`, x, y + 94);
}
// The two magnets seen along the beam, with their axes; the source between them.
export function drawSetup(canvas, { phiA, phiB, turning = false, firedA = false }) {
  const g = canvas.getContext('2d'), t = theme();
  g.fillStyle = t.bg; g.fillRect(0, 0, 360, 360);
  g.strokeStyle = t.line; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(96, 150); g.lineTo(264, 150); g.stroke();
  g.fillStyle = t.ink; g.beginPath(); g.arc(180, 150, 6, 0, Math.PI * 2); g.fill();
  g.font = '13px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = t.dim;
  g.fillText('source', 180, 176);
  g.fillText('← particle A', 136, 138); g.fillText('particle B →', 226, 138);
  magnetDial(g, 62, 150, phiA, t.a, 'Magnet A', t);
  magnetDial(g, 298, 150, phiB, t.b, 'Magnet B', t);
  if (firedA) {
    g.fillStyle = t.a; g.font = '600 14px Inter, Arial, sans-serif'; g.textAlign = 'center';
    g.fillText('A gave +', 62, 70);
    g.fillStyle = t.dim; g.font = '13px Inter, Arial, sans-serif';
    g.fillText('B in flight', 298, 70);
  }
  if (turning) {
    g.strokeStyle = t.b; g.lineWidth = 2; g.setLineDash([5, 4]);
    g.beginPath(); g.arc(298, 150, 56, -Math.PI / 2, 0); g.stroke(); g.setLineDash([]);
    g.fillStyle = t.b; g.beginPath(); g.moveTo(354, 150); g.lineTo(348, 138); g.lineTo(360, 140); g.closePath(); g.fill();
  }
  g.fillStyle = t.dim; g.font = '12.5px Inter, Arial, sans-serif';
  g.fillText('Each arrow is the axis of a magnet, seen along the beam.', 180, 300);
  g.fillText('A particle goes up (+) or down (−) along that axis.', 180, 320);
}
// Side B at its magnet: its packet given where A is, and the particle just above its centre.
export function drawPacket(canvas) {
  const g = canvas.getContext('2d'), t = theme();
  g.fillStyle = t.bg; g.fillRect(0, 0, 360, 360);
  const x0 = 70, yAxis = 185, scale = 132 / (3 * SIG); // 3 widths = 132 px
  g.strokeStyle = t.line; g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(40, yAxis); g.lineTo(330, yAxis); g.stroke(); g.setLineDash([]);
  g.fillStyle = t.dim; g.font = '12.5px Inter, Arial, sans-serif'; g.textAlign = 'left';
  g.fillText('centre of the packet', 222, yAxis + 16);
  // density of the packet, drawn sideways
  g.beginPath(); g.moveTo(x0, yAxis - 3 * SIG * scale);
  for (let i = -60; i <= 60; i++) { const u = i / 20 * SIG; g.lineTo(x0 + 110 * Math.exp(-u * u / (2 * SIG * SIG)), yAxis - u * scale); }
  g.lineTo(x0, yAxis + 3 * SIG * scale); g.closePath();
  g.fillStyle = t.b + '33'; g.fill(); g.strokeStyle = t.b; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = t.dim; g.fillText('packet of B, given where A is', x0 + 4, yAxis + 3 * SIG * scale + 18);
  // the top quarter of the packet: above 0.674 widths
  const yq = yAxis - 0.6745 * SIG * scale;
  g.strokeStyle = t.a; g.lineWidth = 1.5; g.setLineDash([6, 4]);
  g.beginPath(); g.moveTo(x0, yq); g.lineTo(x0 + 175, yq); g.stroke(); g.setLineDash([]);
  g.fillStyle = t.a; g.font = '12.5px Inter, Arial, sans-serif'; g.textAlign = 'left';
  g.fillText('top quarter of the packet', x0 + 120, yq - 6);
  // the particle, 0.2 widths above the axis
  const yp = yAxis - 0.2 * SIG * scale;
  g.fillStyle = t.ink; g.beginPath(); g.arc(x0 + 60, yp, 6, 0, Math.PI * 2); g.fill();
  g.fillText('particle B', x0 + 124, yp + 22);
  g.strokeStyle = t.dim; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 120, yp + 16); g.lineTo(x0 + 68, yp + 2); g.stroke();
  g.fillStyle = t.dim; g.textAlign = 'center';
  g.fillText('up (+)', 300, 60); g.fillText('down (−)', 300, 330);
  g.fillStyle = t.a; g.font = '600 13px Inter, Arial, sans-serif';
  g.fillText('A has gone up (+). B goes up with probability ¼.', 180, 28);
}
