// Weak Position Measurement: questions for the Quiz tab (shared/qontic-quiz.js) and their still
// pictures. A picture shows where the pointer ends for each region in that setting, never a
// record. The numbers in the answers are computed from the model when the page loads.
import { createModel, waveSeeds, channelLetter, Y0 } from './engine.js?v=2.4.2';
import { regionColors } from './view.js?v=2.4.2';

export const QUIZ_INTRO = 'A system moves through four position regions, which hold equal shares of its wave packet. A first interaction shifts a pointer by an amount set by the region. A second interaction copies the pointer into a record, one channel for each region. "The region" below is the one a sharp position measurement would find at the middle of the first interaction.';

const pct = (x) => Math.round(x * 100);
const agree = (over) => pct(createModel(over).agreementProbability());
export const SETTINGS = {
  weak: {},                               // the settings the app opens with: strength 1, interaction lasts 1.5
  strong: { coupling: 3 },                // three times stronger, same duration
  sharp: { coupling: 3, dur: 0 },         // and instant
};
const COUNT_HINT = ' In the simulation, press “Add 100 runs” and read “Record names the region”.';

// app: { prepare({ model: {...}, view, plane }) } puts the simulation in that state at t = 0, stopped.
export function measurementQuestions(app) {
  const setup = (model, view = 'pilot-wave', plane = 'xy') => () => app.prepare({ model, view, plane });
  const picture = (model) => (canvas) => drawPointer(canvas, model);
  const nWeak = agree(SETTINGS.weak), nStrong = agree(SETTINGS.strong), nSharp = agree(SETTINGS.sharp);
  const wSharp = createModel(SETTINGS.sharp).readoutWeights(), wDefault = createModel().readoutWeights();
  const list = (w) => w.map((v, q) => `${channelLetter(q)} ${(100 * v).toFixed(1)}%`).join(', ');
  return [
    {
      question: 'The interaction is weak: the pointer positions for neighbouring regions overlap strongly. Out of 100 runs, in about how many does the record name the region?',
      answer: 'half', caption: 'Where the pointer ends, for each region. Strength 1; the interaction lasts 1.5.',
      answers: [{ id: 'all', label: 'In nearly all' }, { id: 'half', label: 'In a little more than half' }, { id: 'chance', label: 'In about one out of four' }, { id: 'none', label: 'In none' }],
      prepare: setup(SETTINGS.weak), draw: picture(SETTINGS.weak),
      plain: `In about ${nWeak}. The record is right more often than a guess (25), but far from always.`,
      explain: `The record tells which interval the pointer is in. When the pointer positions for two regions overlap, a pointer that goes with one region is often found in the interval of its neighbour. This is what makes the measurement weak.${COUNT_HINT}`,
    },
    {
      question: 'The interaction is made three times stronger. Nothing else changes. Out of 100 runs, in about how many does the record now name the region?',
      answer: 'most', caption: 'Where the pointer ends, for each region. Strength 3; the interaction lasts 1.5.',
      answers: [{ id: 'every', label: 'In every run' }, { id: 'most', label: 'In about five out of six' }, { id: 'same', label: 'In a little more than half, as before' }, { id: 'chance', label: 'In about one out of four' }],
      prepare: setup(SETTINGS.strong), draw: picture(SETTINGS.strong),
      plain: `In about ${nStrong}, up from ${nWeak}. Better, but not every run.`,
      explain: `The pointer positions are now three times farther apart, so they overlap much less. Some weight is left between the peaks: the next question is about where it comes from.${COUNT_HINT}`,
    },
    {
      question: 'In the last question the interaction lasted 1.5 time units while the system kept moving. It is now made instant, with the same strength. What happens to the number of runs in which the record names the region?',
      answer: 'up', caption: 'Where the pointer ends, for each region. Strength 3; instant interaction.',
      answers: [{ id: 'up', label: 'It rises: nearly every run' }, { id: 'same', label: 'It stays about the same' }, { id: 'down', label: 'It falls' }, { id: 'exact', label: 'It becomes exactly 100, in every set of 100 runs' }],
      prepare: setup(SETTINGS.sharp), draw: picture(SETTINGS.sharp),
      plain: `It rises to about ${nSharp}, from ${nStrong}.`,
      explain: `During a long interaction a part of the wave can cross a region boundary. It is then shifted by an average of two values and its pointer ends between two peaks, where the pointer width can carry it into the neighbour's interval. An instant interaction leaves nothing between the peaks. The last few runs out of 100 are the tails of the pointer packets.${COUNT_HINT}`,
    },
    {
      question: 'Same sharp, instant measurement. Out of 100 runs, about how many records are in channel A, the one for the first region?',
      answer: 'q25', caption: 'Where the pointer ends, for each region. Strength 3; instant interaction.',
      answers: [{ id: 'q25', label: 'About 25' }, { id: 'q50', label: 'About 50' }, { id: 'q10', label: 'About 10' }, { id: 'q0', label: 'None: A is at the edge' }],
      prepare: setup(SETTINGS.sharp, 'orthodox', 'xz'), draw: picture(SETTINGS.sharp),
      plain: `About ${pct(wSharp[0])}. Each channel gets the share of the system packet that lies in its region.`,
      explain: `In a sharp measurement the weight of a channel is the integral of |Ψ|² over its region: ${list(wSharp)}. All three views give these numbers. In a weak or a long interaction the weights shift a little between neighbours (${list(wDefault)} with the starting settings).`,
    },
    {
      question: 'Pilot Wave view. The readout has ended and the configuration of system, pointer and record is in channel C. What has happened to the parts of the wave in channels A, B and D?',
      answer: 'empty', caption: 'Where the pointer ends, for each region. Starting settings.',
      answers: [{ id: 'empty', label: 'They are still there, with no configuration in them' }, { id: 'gone', label: 'They have disappeared' }, { id: 'split', label: 'The configuration is spread over all of them' }, { id: 'back', label: 'They have moved back into channel C' }],
      prepare: setup({}, 'pilot-wave', 'yz'), draw: picture({}),
      plain: 'They are still there. The wave is never reduced in this view; the other channels are empty.',
      explain: 'The record is the channel the configuration ends in. Because the channels no longer overlap, the empty ones do not affect what the system, pointer and record do next.',
    },
    {
      question: 'Many Worlds view. When the readout ends there are four branches, one for each record channel. What are their weights?',
      answer: 'born', caption: 'Where the pointer ends, for each region. Starting settings.',
      answers: [{ id: 'born', label: 'The same numbers the other views give as probabilities of the records' }, { id: 'one', label: 'Each has weight 1, because each one happens' }, { id: 'obtained', label: 'Weight 1 for the record that was obtained, 0 for the others' }, { id: 'count', label: 'Each has weight 1/4, whatever the settings' }],
      prepare: setup({}, 'many-worlds', 'yz'), draw: picture({}),
      plain: 'The same numbers: the integral of |Ψ|² over each branch.',
      explain: `Here they are ${list(wDefault)}. Every record occurs, each in its own branch; the weights are what the Orthodox and Pilot Wave views give as the probabilities of the records. They change with the settings.`,
    },
    {
      question: 'Orthodox view. The measurement is a chain: the system shifts the pointer, then the pointer is copied into the record. Where along this chain does the formalism say the wave function is reduced?',
      answer: 'open', caption: 'Where the pointer ends, for each region. Starting settings.', watch: false,
      answers: [{ id: 'open', label: 'It does not say; after the pointer or after the record gives the same statistics' }, { id: 'pointer', label: 'When the pointer has become correlated with the system' }, { id: 'record', label: 'When the record channels have separated' }, { id: 'person', label: 'When a person reads the record' }],
      prepare: setup({}, 'orthodox', 'xy'), draw: picture({}),
      plain: 'It does not say.',
      explain: 'Reducing the wave function after the first interaction or after the second gives the same statistics of records, so no experiment of this kind fixes the place. The app has to draw the reduction somewhere, and it draws it at the end of the readout.',
    },
  ];
}

/**
 * Still picture: the distribution of the pointer after the first interaction, one curve for each
 * region, from the model (20,000 carried points). With a long interaction the curves have weight
 * between the peaks; with a weak one they overlap.
 */
export function drawPointer(canvas, over) {
  const m = createModel(over), n = m.params.regionCount, c = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const light = document.body.classList.contains('qontic-light');
  const colors = regionColors(n).map((rgb) => `rgb(${(light ? rgb.map((v) => Math.round(v * 0.55)) : rgb).join(',')})`);
  c.fillStyle = light ? '#f7fbfd' : '#04101a'; c.fillRect(0, 0, W, H);
  const G = m.shiftScale(), sy = m.params.sy, centres = m.aq.map((a) => G * a), span = Math.max(...centres) + 3.2 * sy, left = 28, right = W - 28, base = H - 78, top = 70, bins = 150;
  const hist = Array.from({ length: n }, () => new Float64Array(bins)), t = m.readoutStart();
  for (const seed of waveSeeds(20000)) { const start = m.initial(seed), cfg = m.config(t, start), u = (cfg.y - Y0 + span) / (2 * span) * bins; const i = Math.floor(u); if (i >= 0 && i < bins) hist[cfg.systemRegion][i]++; }
  const smooth = (a) => { let s = a; for (let pass = 0; pass < 3; pass++) { const d = new Float64Array(bins); for (let i = 0; i < bins; i++) d[i] = (s[Math.max(0, i - 1)] + 2 * s[i] + s[Math.min(bins - 1, i + 1)]) / 4; s = d; } return s; };
  const curves = hist.map(smooth), peak = Math.max(...curves.map((a) => Math.max(...a)));
  const px = (y) => left + (y + span) / (2 * span) * (right - left), py = (v) => base - v / peak * (base - top) * 0.92;
  c.setLineDash([5, 5]); c.strokeStyle = light ? '#7692a4' : '#55748a'; c.lineWidth = 1;
  for (let q = 0; q < n - 1; q++) { const x = px((centres[q] + centres[q + 1]) / 2); c.beginPath(); c.moveTo(x, top - 8); c.lineTo(x, base + 6); c.stroke(); }
  c.setLineDash([]);
  c.strokeStyle = light ? '#7692a4' : '#7195aa'; c.beginPath(); c.moveTo(left, base); c.lineTo(right, base); c.stroke();
  curves.forEach((a, q) => {
    c.beginPath(); for (let i = 0; i < bins; i++) { const x = left + (i + 0.5) / bins * (right - left), v = py(a[i]); i ? c.lineTo(x, v) : c.moveTo(x, v); }
    c.strokeStyle = colors[q]; c.lineWidth = 2.4; c.stroke();
    c.lineTo(right, base); c.lineTo(left, base); c.closePath(); c.globalAlpha = 0.16; c.fillStyle = colors[q]; c.fill(); c.globalAlpha = 1;
    c.fillStyle = colors[q]; c.font = '600 14px Inter, Arial, sans-serif'; c.textAlign = 'center'; c.fillText(channelLetter(q), px(centres[q]), base + 22);
  });
  c.fillStyle = light ? '#294a60' : '#c7dce8'; c.font = '600 14px Inter, Arial, sans-serif'; c.textAlign = 'left';
  c.fillText('Pointer after the first interaction', left, 30);
  c.fillStyle = light ? '#44606f' : '#8faebe'; c.font = '12px Inter, Arial, sans-serif';
  c.fillText('one curve for each region of the system', left, 50);
  c.textAlign = 'center'; c.fillText('dashed: boundaries of the readout intervals', W / 2, H - 22);
}
