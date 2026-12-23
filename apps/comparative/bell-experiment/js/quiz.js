// Bell Experiment: questions for the Quiz tab (shared/qontic-quiz.js) and their still pictures.
// A picture shows the settings only, never a result.
import { singletProbs, SIG } from './bell-engine.js?v=2.23.0';

export const QUIZ_INTRO = 'A source sends out pairs of spin-½ particles in the singlet state. Each particle passes a magnet set at an angle and gives one of two results, + or −.';

const pct = (x) => Math.round(x * 100);
const opposite = (a, b) => { const p = singletProbs(a, b); return pct(p.pm + p.mp); };

// Each question carries `settings`: the state "Watch it in the simulation" opens. Looking at a
// question does not touch the simulation.
export function bellQuestions() {
  const setup = (s) => ({ detDistA: 7, detDistB: 14, view: 'orthodox', ...s });
  const same = (a, b) => 100 - opposite(a, b);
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
      question: 'Magnet A stays at 0°. Magnet B is first at 0°, then turned to 90°. What happens to the fraction of + results on side A?',
      answer: 'same', caption: 'Magnet A at 0°. Magnet B is turned from 0° to 90°.',
      answers: [{ id: 'same', label: 'Nothing: it stays at one half' }, { id: 'up', label: 'It goes up' }, { id: 'down', label: 'It goes down' }, { id: 'flip', label: 'Every + on side A becomes a −' }],
      // Watch: 100 pairs at 0°/0° and 100 at 0°/90°, so that "A alone gave +" can be compared
      settings: setup({ phiA: 0, phiB: 90, addPairsAt: [[0, 0], [0, 90]] }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 90, turning: true }),
      plain: 'Nothing. Side A gives + half the time whatever is done on side B.',
      explain: 'P(A = +) = P(+,+) + P(+,−) = ½ for every Δφ. The setting of one magnet cannot be read from the results on the other side, so the pair cannot carry a signal. The correlation shows only when the two lists of results are compared. “Watch it” adds 100 pairs with B at 0° and 100 with B at 90°, and leaves B at 90°: “A alone gave +” is near one half. Set B back to 0° to see that it was near one half there too.',
    },
    {
      question: 'Magnet A is at 0°, magnet B at 60°. Out of 100 pairs, in about how many are the two results opposite?',
      answer: 'q75', caption: 'Magnet A at 0°, magnet B at 60°.',
      hint: 'At 0° all 100 pairs give opposite results, at 90° half of them (questions 1 and 2), at 180° none. Between those angles the fraction does not fall along a straight line.',
      answers: [{ id: 'q100', label: 'About 100' }, { id: 'q75', label: 'About 75' }, { id: 'q67', label: 'About 67' }, { id: 'q50', label: 'About 50' }],
      settings: setup({ phiA: 0, phiB: 60 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 60 }),
      plain: `About ${opposite(0, 60)}. The fraction of opposite results is cos²(Δφ/2), not a straight line between 100 at 0° and 0 at 180°.`,
      explain: 'P(+,−) + P(−,+) = cos²(30°) = 0.75. A straight line would give 67. The difference matters for Bell\'s inequality: see the next two questions.',
    },
    {
      question: 'Magnet A is at 0°, magnet B at 120°. Out of 100 pairs, in about how many are the two results the same?',
      answer: 's75', caption: 'Magnet A at 0°, magnet B at 120°.',
      answers: [{ id: 's25', label: 'About 25' }, { id: 's50', label: 'About 50' }, { id: 's75', label: 'About 75' }, { id: 's100', label: 'About 100' }],
      settings: setup({ phiA: 0, phiB: 120 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 120 }),
      plain: `About ${same(0, 120)}. The fraction of equal results is sin²(Δφ/2) = sin²(60°) = ¾.`,
      explain: 'With the axes 120° apart, opposite results occur in cos²(60°) = ¼ of the pairs, so the results are the same in ¾. Keep the 75 in mind for the next question.',
    },
    {
      tag: 'Challenge',
      question: 'Suppose each particle left the source carrying a fixed answer, + or −, for every angle, opposite to its partner\'s. With magnets at 0° and 60°, and also at 60° and 120°, the results are the same in 25 of 100 pairs. What is the most that the results at 0° and 120° could then be the same?',
      answer: 'b50', caption: 'Three angles: 0°, 60° and 120°.',
      hint: 'Call a, b, c the answers particle A carries for 0°, 60° and 120°; its partner carries the opposite ones. The results at 0° and 120° are the same when a and c differ. Can b differ from neither of them?',
      answers: [{ id: 'b25', label: 'At most 25' }, { id: 'b50', label: 'At most 50' }, { id: 'b75', label: 'At most 75' }, { id: 'b100', label: 'Up to 100' }],
      settings: setup({ phiA: 0, phiB: 120 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 120 }),
      plain: 'At most 25 + 25 = 50. The real experiment gives 75 (previous question), so the particles cannot be carrying fixed answers.',
      explain: 'When a and c differ, b, which can only be + or −, differs from a or from c, so that pair also gives the same results at 0° and 60° or at 60° and 120°. Hence same(0°,120°) ≤ same(0°,60°) + same(60°,120°) = 50. Quantum mechanics and the experiments give 75. This is Bell\'s inequality in its simplest form. It assumes that the magnet angles are chosen freely, independently of what the pair carries. The inequality in the Physics tab (CHSH) is the same idea with four angles.',
    },
    {
      tag: 'Challenge',
      question: 'Orthodox view. Screen A fires first and gives + with magnet A at 0°. Particle B has not reached its magnet, which is at 60°. What does the orthodox account say about particle B now?',
      answer: 'reduced', caption: 'Screen A has fired: A gave +. B is still in flight.',
      answers: [
        { id: 'reduced', label: 'Spin down along 0°: + with probability ¼ at 60°' },
        { id: 'unchanged', label: 'Unchanged until it meets its magnet: + with probability ½' },
        { id: 'fixed', label: 'Spin down along 60°: certain to give − at its magnet' },
        { id: 'signal', label: 'Waiting for a signal from A, which is on its way' },
      ],
      settings: setup({ phiA: 0, phiB: 60 }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 60, firedA: true }),
      plain: 'The wave function of the pair is reduced at once: B is now spin down along 0°, and at 60° that gives + with probability ¼.',
      explain: 'In the orthodox account the state (|↑↓⟩ − |↓↑⟩)/√2, with A written first and spin measured along 0°, becomes |↑↓⟩ when A gives +. Along an axis 60° away, spin down gives + with probability sin²(30°) = ¼. The reduction is instantaneous and does not depend on the distance, so it is not local either. Nothing travels: B\'s own results stay half + and half − when A\'s results are not known.',
    },
    {
      tag: 'Challenge',
      question: 'Pilot Wave view. Particle A reaches its magnet, at 0°, first and goes up (+). Magnet B is at 60°, so B now goes up with probability ¼. B is guided by its packet given where A is: the particles of B that go up are those in the top quarter of that packet. Particle B arrives just above the centre of the packet. Which way does it go?',
      answer: 'down', caption: 'Particle B at its magnet, in its packet given where A is. The dashed line marks the top quarter of that packet.',
      answers: [{ id: 'up', label: 'Up: it is above the centre' }, { id: 'down', label: 'Down' }, { id: 'half', label: 'Up or down at random, half the time each' }, { id: 'three', label: 'Up or down at random, down three times out of four' }],
      settings: setup({ phiA: 0, phiB: 60, view: 'pilot-wave' }), draw: (c) => drawPacket(c),
      plain: 'Down. Only the top quarter of the packet goes up, and B is below that line.',
      explain: 'Given A = +, the up branch on side B has weight sin²(30°) = ¼. For a given position of A the paths of B cannot cross, so the top quarter of the packet goes up and the rest goes down. The top quarter starts 0.67 widths (standard deviations) above the centre, and B is below that. Nothing is random at the magnet: the result follows from where B is, where A is, and what happened on side A. Had B reached its magnet first, it would have been the first particle, which goes up if it is above the centre: the same particle could then have gone up.',
    },
    {
      question: 'Many Worlds view. Magnet A is at 0°, magnet B at 60°, and both screens have fired. How many worlds are there for this pair, counted by the results, and with what weights?',
      answer: 'four', caption: 'Magnet A at 0°, magnet B at 60°. Both screens have fired.',
      answers: [
        { id: 'one', label: 'One: the results that were seen' },
        { id: 'two', label: 'Two, one for each result of A, 50% each' },
        { id: 'equal', label: 'Four, 25% each' },
        { id: 'four', label: 'Four: 37.5%, 37.5%, 12.5%, 12.5%' },
      ],
      settings: setup({ phiA: 0, phiB: 60, view: 'many-worlds' }), draw: (c) => drawSetup(c, { phiA: 0, phiB: 60 }),
      plain: 'Four worlds, one for each pair of results, with weights equal to the quantum probabilities: 37.5% for (+,−) and (−,+), 12.5% for (+,+) and (−,−).',
      explain: 'In Many Worlds the wave never collapses. Each screen becomes entangled with its particle, so the state divides when the first screen fires and divides again when the second fires. The weights are |c_ab|² = P(a,b). Every branch has an observer who sees definite results; the weights are read as the probabilities that observer should use, a point that is still debated. The app shows all branches and then follows one, chosen with its weight, to keep a record of counts.',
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
  g.fillText('particle B', x0 + 124, yp - 8);
  g.strokeStyle = t.dim; g.lineWidth = 1; g.beginPath(); g.moveTo(x0 + 120, yp - 12); g.lineTo(x0 + 68, yp - 2); g.stroke();
  g.fillStyle = t.dim; g.textAlign = 'center';
  g.fillText('up (+)', 300, 60); g.fillText('down (−)', 300, 330);
  g.fillStyle = t.a; g.font = '600 13px Inter, Arial, sans-serif';
  g.fillText('A has gone up (+). B goes up with probability ¼.', 180, 28);
}
