// Weak Position Measurement: questions for the Quiz tab (shared/qontic-quiz.js) and their still
// pictures. A picture shows the pointer packets of the setting, never a record. The numbers in
// the answers are computed from the model when the page loads.
import { createModel, gauss, channelLetter } from './engine.js?v=2.6.1';
import { regionCss } from './view.js?v=2.6.1';

export const QUIZ_INTRO = 'A system moves through four position regions. A first interaction shifts a pointer by an amount set by the region. A second interaction copies the pointer into a record, one channel for each region. Afterwards a sharp measurement of the system\'s position tells which region it went through; some questions compare the record with that measurement.';

const pct = (x) => Math.round(x * 100);
const agree = (over) => pct(createModel(over).agreementProbability());
const SETTINGS = {
  weak: { coupling: 1, dur: 0 },
  sharp: { coupling: 3, dur: 0 },
  slow: { coupling: 3, dur: 1.5 },
};

// app: { prepare({ model: {...}, view, plane }) } puts the simulation in that state at t = 0, stopped.
export function measurementQuestions(app) {
  const setup = (model, view = 'pilot-wave', plane = 'xy') => () => app.prepare({ model, view, plane });
  const picture = (model, note) => (canvas) => drawPointerPackets(canvas, model, note);
  const nWeak = agree(SETTINGS.weak), nSharp = agree(SETTINGS.sharp), nSlow = agree(SETTINGS.slow);
  const wSharp = createModel(SETTINGS.sharp).readoutWeights(), wDefault = createModel().readoutWeights();
  const many = [{ id: 'all', label: 'In nearly all' }, { id: 'most', label: 'In about two out of three' }, { id: 'chance', label: 'In about one out of four' }, { id: 'none', label: 'In none' }];
  return [
    {
      question: 'The interaction is weak: neighbouring pointer packets overlap strongly. Out of 100 runs, in about how many does the record agree with the sharp position measurement?',
      answer: 'most', answers: many, caption: 'Pointer packets, one for each region. Strength 1, instant interaction.',
      prepare: setup(SETTINGS.weak), draw: picture(SETTINGS.weak),
      plain: `In about ${nWeak}. The two agree more often than a guess would (25), but far from always.`,
      explain: 'The record tells which interval the pointer is in. When the packets overlap, the pointer packet that goes with one region reaches into the interval of its neighbour, so the record often names the neighbouring channel. This is what makes the measurement weak.',
    },
    {
      question: 'The interaction is made three times stronger. The pointer packets no longer overlap. Out of 100 runs, in about how many does the record now agree with the sharp position measurement?',
      answer: 'all', answers: many, caption: 'Pointer packets, one for each region. Strength 3, instant interaction.',
      prepare: setup(SETTINGS.sharp), draw: picture(SETTINGS.sharp),
      plain: `In about ${nSharp}. With the packets apart, the pointer interval matches the region.`,
      explain: 'Nothing else changed: same system, same regions, same readout. The separation of the pointer packets compared with their width is what turns the interaction into a sharp measurement.',
    },
    {
      question: 'Same sharp measurement, with four regions that each hold a quarter of the system packet. Out of 100 runs, about how many records are in channel A?',
      answer: 'q25', caption: 'Pointer packets, one for each region. Strength 3, instant interaction.',
      answers: [{ id: 'q25', label: 'About 25' }, { id: 'q50', label: 'About 50' }, { id: 'q10', label: 'About 10' }, { id: 'q0', label: 'None: A is at the edge' }],
      prepare: setup(SETTINGS.sharp, 'orthodox', 'xz'), draw: picture(SETTINGS.sharp),
      plain: `About ${pct(wSharp[0])}. Each channel gets the share of the system packet that lies in its region.`,
      explain: `The weights of the channels are the integrals of |Ψ|² over the regions: ${wSharp.map((v, q) => `${channelLetter(q)} ${(100 * v).toFixed(1)}%`).join(', ')}. All three views give these numbers.`,
    },
    {
      question: 'The strong interaction now lasts 1.5 time units, and the system keeps moving while it is on. Does the record still agree with the sharp position measurement in nearly every run?',
      answer: 'less', caption: 'Pointer packets, one for each region. Strength 3; the interaction lasts 1.5.',
      answers: [{ id: 'less', label: 'No: clearly fewer runs' }, { id: 'same', label: 'Yes: nothing changes' }, { id: 'never', label: 'No: it is now a guess' }, { id: 'better', label: 'Yes, and more often than before' }],
      prepare: setup(SETTINGS.slow), draw: picture(SETTINGS.slow, 'interaction lasts 1.5'),
      plain: `They agree in about ${nSlow} runs out of 100, down from ${nSharp}.`,
      explain: 'A part of the wave that crosses a region boundary while the interaction is on is shifted by an average of two values. It ends between two pointer packets, and the record may name the neighbouring channel. The regions are those the system occupies at the middle of the interaction.',
    },
    {
      question: 'Pilot Wave view. The readout has ended and the configuration is in channel C. What has happened to the parts of the wave in channels A, B and D?',
      answer: 'empty', caption: 'Pointer packets, one for each region. Starting settings.',
      answers: [{ id: 'empty', label: 'They are still there, with no configuration in them' }, { id: 'gone', label: 'They have disappeared' }, { id: 'split', label: 'The configuration is spread over all of them' }, { id: 'back', label: 'They have moved back into channel C' }],
      prepare: setup({}, 'pilot-wave', 'yz'), draw: picture({}),
      plain: 'They are still there. The wave is never reduced in this view; the other channels are empty.',
      explain: 'The record is the channel the configuration ends in. Because the channels no longer overlap, the empty ones do not affect what the system, pointer and record do next.',
    },
    {
      question: 'Many Worlds view, starting settings. When the readout ends, how many branches are there, and do they have equal weights?',
      answer: 'four', caption: 'Pointer packets, one for each region. Starting settings.',
      answers: [{ id: 'four', label: 'Four, with nearly equal weights' }, { id: 'one', label: 'One: the record that was obtained' }, { id: 'fourEqual', label: 'Four, each with weight exactly 1/4 in every setting' }, { id: 'two', label: 'Two: recorded and not recorded' }],
      prepare: setup({}, 'many-worlds', 'yz'), draw: picture({}),
      plain: 'Four, one for each record channel, with nearly equal weights.',
      explain: `The weight of a branch is the integral of |Ψ|² over it: ${wDefault.map((v, q) => `${channelLetter(q)} ${(100 * v).toFixed(1)}%`).join(', ')} here. They are the probabilities of the records in the other two views. They change with the settings.`,
    },
    {
      question: 'Orthodox view. The X–Y interaction is over and the pointer is correlated with the system, but the readout has not started. In this app, has the wave function been reduced?',
      answer: 'notyet', caption: 'Pointer packets, one for each region. Starting settings.', watch: false,
      answers: [{ id: 'notyet', label: 'Not yet: the app places the reduction at the end of the readout' }, { id: 'yes', label: 'Yes: the pointer has measured the system' }, { id: 'never', label: 'It is never reduced in the Orthodox view' }, { id: 'start', label: 'Yes: it was reduced when the run started' }],
      prepare: setup({}, 'orthodox', 'xy'), draw: picture({}),
      plain: 'The reduction has not happened yet. In this app it comes when the readout ends.',
      explain: 'The formalism does not say where along the chain system, pointer, record the reduction belongs. Placing it after the pointer or after the record gives the same statistics of records. The app has to choose a place to draw it, and it chooses the end of the readout.',
    },
  ];
}

/** Still picture: the pointer packets after the X–Y interaction, in units of the pointer width. */
function drawPointerPackets(canvas, over, note = '') {
  const m = createModel(over), n = m.params.regionCount, css = regionCss(n), c = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const light = document.body.classList.contains('qontic-light');
  c.fillStyle = light ? '#f7fbfd' : '#04101a'; c.fillRect(0, 0, W, H);
  const G = m.shiftScale(), sy = m.params.sy, centres = m.aq.map((a) => G * a), span = Math.max(...centres) + 3.2 * sy, left = 28, right = W - 28, base = H - 78, top = 70;
  const px = (y) => left + (y + span) / (2 * span) * (right - left), peak = gauss(0, 0, sy), py = (v) => base - v / peak * (base - top) * 0.92;
  // boundaries of the readout intervals
  c.setLineDash([5, 5]); c.strokeStyle = light ? '#7692a4' : '#55748a'; c.lineWidth = 1;
  for (let q = 0; q < n - 1; q++) { const x = px((centres[q] + centres[q + 1]) / 2); c.beginPath(); c.moveTo(x, top - 8); c.lineTo(x, base + 6); c.stroke(); }
  c.setLineDash([]);
  c.strokeStyle = light ? '#7692a4' : '#7195aa'; c.beginPath(); c.moveTo(left, base); c.lineTo(right, base); c.stroke();
  centres.forEach((mu, q) => {
    c.beginPath(); for (let i = 0; i <= 200; i++) { const y = -span + 2 * span * i / 200, x = px(y), v = py(gauss(y, mu, sy)); i ? c.lineTo(x, v) : c.moveTo(x, v); }
    c.strokeStyle = css[q]; c.lineWidth = 2.4; c.stroke();
    c.lineTo(px(span), base); c.lineTo(px(-span), base); c.closePath(); c.globalAlpha = 0.16; c.fillStyle = css[q]; c.fill(); c.globalAlpha = 1;
    c.fillStyle = css[q]; c.font = '600 14px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.fillText(channelLetter(q), px(mu), base + 22);
  });
  c.fillStyle = light ? '#294a60' : '#c7dce8'; c.font = '600 14px Inter, Arial, sans-serif'; c.textAlign = 'left';
  c.fillText('Pointer Y after the first interaction', left, 30);
  c.fillStyle = light ? '#557286' : '#8faebe'; c.font = '12px Inter, Arial, sans-serif';
  c.fillText(`packet separation / width = ${m.separationRatio().toFixed(2)}${note ? ` · ${note}` : ''}`, left, 50);
  c.textAlign = 'center'; c.fillText('dashed: boundaries of the readout intervals', W / 2, H - 22);
}
