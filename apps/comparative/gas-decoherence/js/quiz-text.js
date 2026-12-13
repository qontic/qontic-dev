// The quiz questions as text: no pictures and no page code, so tests/quiz-numbers.test.mjs can read them in node.
// js/quiz.js adds the pictures and the run each question sets up. Every question is for methane at room temperature.
// facts: each number the text takes from the model, as written, with the name of the quantity it shows; the test recomputes
// each from the engine. setup: the run that "Watch it in the simulation" starts (view, pressure, detector view, sorting,
// molecules sent, or 'start' for one molecule after another, as the Start button). explain: why the right answer is right, then why each wrong answer is tempting, one per line.

export const QUIZ_INTRO = 'C₇₀ molecules at 117 m/s through three gratings; the gas is methane at room temperature.';

export const QUESTIONS = [
  {
    id: 'no-gas', kind: 'predict',
    question: 'No gas in the chamber. C₇₀ molecules fly one at a time through G1, G2 and G3 to the screen. Will the clicks make fringes?',
    caption: 'The empty apparatus; the screen has no clicks yet.',
    answers: [{ id: 'yes', label: 'Yes, fringes' }, { id: 'no', label: 'No, an even spread' }],
    answer: 'yes',
    plain: 'Fringes: each molecule’s wave passes several G2 slits at once.',
    explain: 'The parts of each molecule’s wave overlap behind G2 and interfere, so some places on the screen get many clicks and others almost none. The model’s screen shows a fringe visibility of 57 %; the 2003 experiment measured 39 %, because it read the fringes through G3’s mask.\n'
      + 'Why “an even spread” is tempting: each molecule makes a single click, like a small ball. But where the clicks fall is set by the wave, and the wave went through several slits.',
    facts: [['57 %', 'V0']],
    setup: { p: 0, send: 1000 },
  },
  {
    id: 'some-gas', kind: 'predict',
    question: 'Now 0.5 × 10⁻⁶ mbar of methane: on average less than one collision per molecule. The fringes will…',
    caption: 'The same apparatus with the gas; the screen has no clicks yet.',
    answers: [{ id: 'same', label: 'stay as they were' }, { id: 'weaker', label: 'get weaker' }, { id: 'gone', label: 'vanish completely' }],
    answer: 'weaker',
    plain: 'Weaker: about 30 % visibility instead of 57 %.',
    explain: 'A collision writes a record of the molecule’s path into the gas molecule and shifts that molecule’s fringes. The shifted patterns of the struck molecules wash out; the molecules no gas molecule struck keep their fringes.\n'
      + 'Why “stay as they were” is tempting: the kicks are tiny and the molecules still arrive. But the record, not the size of the kick, is what removes the interference.\n'
      + 'Why “vanish completely” is tempting: a single collision is a complete record. But about half the molecules meet no gas at all at this pressure.',
    facts: [['30 %', 'V@0.5'], ['57 %', 'V0']],
    setup: { p: 0.5, send: 1000 },
  },
  {
    id: 'four-times', kind: 'predict',
    question: 'Four times the gas, 2 × 10⁻⁶ mbar. The fringe visibility V will be about…',
    caption: 'Dashed: the predicted screen without gas (57 %).',
    answers: [{ id: 'quarter', label: '14 % (a quarter of 57 %)' }, { id: 'five', label: '5 %' }, { id: 'zero', label: '0 %' }],
    answer: 'five',
    plain: 'About 5 %: the visibility falls exponentially with the pressure, not in proportion to it.',
    explain: 'The visibility follows $V = V_0\\,e^{-p/p_0}$ with $p_0 = 0.81 \\times 10^{-6}$ mbar. Each further $p_0$ of pressure multiplies V by $1/e$. Four times the pressure raises the factor $V/V_0$ to the fourth power, so V falls from 30 % to about 5 %, far more than a factor of four.\n'
      + 'Why “a quarter of 57 %” is tempting: four times the gas sounds like four times less fringe. That would be true if V fell in proportion to 1/p; the measured law is exponential.\n'
      + 'Why “0 %” is tempting: most molecules are struck now. But 6 % of them still meet no gas, and they keep their full fringes.',
    facts: [['5 %', 'V@2'], ['30 %', 'V@0.5'], ['14 %', 'V0/4'], ['57 %', 'V0'], ['6 %', 'P0@2'], ['0.81', 'p0']],
    setup: { p: 2, send: 1000 },
  },
  {
    id: 'untouched', kind: 'read',
    question: 'At 0.5 × 10⁻⁶ mbar the app gives each molecule 0.72 collisions on average. What fraction of the molecules meet no gas molecule at all?',
    caption: 'Methane at 0.5 × 10⁻⁶ mbar.',
    answers: [{ id: 'half', label: 'About 49 %' }, { id: 'rest', label: 'About 28 % (1 − 0.72)' }, { id: 'none', label: 'None: every molecule is struck' }],
    answer: 'half',
    plain: 'About 49 %: collisions are random, and the chance of none is $e^{-0.72}$.',
    explain: 'Collisions are independent, rare events, so their number follows the Poisson distribution, and the chance of none is $e^{-\\bar n}$ with $\\bar n = 0.72$. These untouched molecules carry the fringes that remain.\n'
      + 'Why “1 − 0.72” is tempting: 0.72 sounds like the chance of being struck. But it is an average number: some molecules meet two or three gas molecules, so fewer are struck than 72 %.\n'
      + 'Why “none” is tempting: 0.72 is close to 1. But an average of 0.72 leaves many molecules with zero.',
    facts: [['0.72', 'nbar@0.5'], ['49 %', 'P0@0.5'], ['28 %', '1-nbar@0.5'], ['72 %', 'nbar%@0.5']],
    setup: { p: 0.5, send: 1000 },
  },
  {
    id: 'subset', kind: 'read',
    question: 'At 0.5 × 10⁻⁶ mbar, set Display → Detector to “No collision”: the screen keeps only the molecules that met no gas. Their fringe visibility is…',
    caption: 'All clicks together show 30 %.',
    answers: [{ id: 'full', label: '57 %, as without gas' }, { id: 'same', label: '30 %, as all clicks' }, { id: 'none', label: 'close to 0 %' }],
    answer: 'full',
    plain: '57 %: a molecule nothing struck has the same fringes as in an empty chamber.',
    explain: 'No collision means no record and no shift, so these molecules interfere exactly as without gas. The struck ones (“At least one collision”) show only about 6 %. The 30 % of all clicks is a mixture of the two groups.\n'
      + 'Why “30 %” is tempting: it is the number in the screen’s heading. But it belongs to all clicks together, struck and untouched.\n'
      + 'Why “close to 0 %” is tempting: with gas in the chamber everything seems disturbed. But these molecules never met it.',
    facts: [['57 %', 'Vk0@0.5'], ['30 %', 'V@0.5'], ['6 %', 'Vk1@0.5']],
    setup: { p: 0.5, detView: 'k0', send: 2000 },
  },
  {
    id: 'sort', kind: 'explain',
    question: 'At 0.5 × 10⁻⁶ mbar, “Sort clicks by gas kick” splits the clicks into four groups by the fringe shift each molecule’s records wrote, and each group shows fringes again. Why?',
    caption: 'The predicted screen at 0.5 × 10⁻⁶ mbar, all clicks together (weak fringes).',
    answers: [{ id: 'shift', label: 'Each group holds molecules whose fringes were shifted by about the same amount' }, { id: 'untouched', label: 'Sorting keeps only the molecules no gas struck' }, { id: 'undo', label: 'Reading the record undoes the kicks' }],
    answer: 'shift',
    plain: 'Molecules with similar shifts have fringes in the same places, so their clicks add up to fringes.',
    explain: 'All clicks together are a sum of patterns shifted by different amounts, and those wash out. The record tells how far each molecule’s fringes moved; within one group the shifts are within a quarter period, so the fringes line up again. The four groups together give back the faded pattern.\n'
      + 'Why “only the molecules no gas struck” is tempting: those do keep full fringes. But every click lands in one of the four groups, struck or not.\n'
      + 'Why “undoes the kicks” is tempting: the fringes come back. But the clicks have already landed and none moves; sorting only chooses which clicks are counted together.',
    facts: [],
    setup: { p: 0.5, sorted: true, send: 2000 },
  },
  {
    id: 'count', kind: 'misconception',
    question: 'Compared with an empty chamber, how many clicks does the screen get from 1,000 molecules at 2 × 10⁻⁶ mbar, where most molecules are struck?',
    caption: 'Methane at 2 × 10⁻⁶ mbar.',
    answers: [{ id: 'same', label: 'About the same number' }, { id: 'fewer', label: 'Far fewer: the gas knocks them out of the beam' }, { id: 'more', label: 'More: the kicks push molecules through G2' }],
    answer: 'same',
    plain: 'About the same: decoherence changes where the clicks fall, not how many there are.',
    explain: 'About 36 % of the molecules pass G2 at every pressure. A kick can move one molecule’s wave onto a bar and another’s off one, but on average as many pass as without gas. Add 1,000 with no gas and 1,000 at 2 × 10⁻⁶ mbar and compare the counts under the screen.\n'
      + 'Why “far fewer” is tempting: in everyday life a gas scatters a beam away. The real decoherence effect is invisible in the count and shows only in the pattern.\n'
      + 'Why “more” is tempting: a kick can indeed let a molecule through G2 that would otherwise have hit a bar. But it sends as many others onto a bar, so the total does not change.',
    facts: [['36 %', 'T2']],
    setup: { p: 2, send: 1000 },
  },
  {
    id: 'views', kind: 'compare',
    question: 'Add 1,000 molecules to the statistics at 0.5 × 10⁻⁶ mbar in Orthodox, then switch to Pilot Wave and to Many Worlds. The number of clicks and the fringe visibility…',
    caption: 'One run, three views.',
    answers: [{ id: 'same', label: 'stay the same in all three views' }, { id: 'pilot', label: 'get sharper in Pilot Wave: each molecule has a definite path' }, { id: 'mw', label: 'grow in Many Worlds: one click per branch' }],
    answer: 'same',
    plain: 'The same clicks and V = 30 % in all three: the views differ in what they say is real, not in what they predict.',
    explain: 'The app computes the waves, kicks and clicks once; a view changes only the drawing. Orthodox gives probabilities, Pilot Wave adds definite positions guided by the wave, Many Worlds keeps every branch, and all three predict the same clicks.\n'
      + 'Why “sharper in Pilot Wave” is tempting: a definite path sounds like more information. But the paths start spread as $|\\psi|^2$ and are guided by the same kicked wave, so the clicks are the same.\n'
      + 'Why “one click per branch” is tempting: Many Worlds has many branches. But each screen shows one click per molecule; the branches’ weights, not their number, set how often each click is seen.',
    facts: [['30 %', 'V@0.5']],
    setup: { p: 0.5, send: 1000 },
  },
  {
    id: 'pilot', kind: 'predict',
    question: 'Pilot Wave view. A gas molecule strikes the molecule between G2 and G3. The molecule lands…',
    caption: 'The path up to the collision.',
    answers: [{ id: 'same', label: 'where it would have landed anyway' }, { id: 'shifted', label: 'shifted by the kick' }],
    answer: 'shifted',
    plain: 'Shifted: the kick acts on the wave that guides the particle.',
    explain: 'The kick tilts the conditional wave, the wave that guides this particle given where the gas molecule actually is, and the particle follows it. Each struck molecule is shifted by a different amount, so together they wash the fringes out. The ring on the stage shows the same molecule without gas.\n'
      + 'Why “where it would have landed anyway” is tempting: the particle already has a definite position, so a small change to the wave seems not to matter. But in Pilot Wave the wave sets the particle’s velocity at every moment.',
    facts: [],
    setup: { view: 'pilot', p: 0.5, send: 'start' },
  },
  {
    id: 'outcome', kind: 'misconception',
    question: 'Many Worlds view. The gas now holds a complete record of the molecule’s path, and nobody ever reads it. What has decoherence done?',
    caption: 'After one collision: the joint wave of molecule and gas, one branch per gas record.',
    answers: [{ id: 'branches', label: 'Stopped the branches from interfering; all of them are still there' }, { id: 'picked', label: 'Picked one branch, which becomes the real one' }, { id: 'nothing', label: 'Nothing yet, since nobody has looked' }],
    answer: 'branches',
    plain: 'The branches no longer interfere, but decoherence does not pick one of them.',
    explain: 'Each branch is tied to a different state of the gas, so the branches no longer overlap and cannot interfere. All of them remain, each with its Born weight. Decoherence by itself never picks an outcome, in any of the three views. In Orthodox and Many Worlds the clicks follow the probabilities the wave gives; in Pilot Wave each click is fixed by where the molecule started, and the starting points are spread so that the clicks follow the same probabilities.\n'
      + 'Why “picked one branch” is tempting: after decoherence the world looks as if one result happened. But that look comes from the branches no longer interfering, not from the others disappearing.\n'
      + 'Why “nothing, since nobody has looked” is tempting: in the double slit a measurement seems to need an observer. But the record exists in the gas whether or not anyone reads it, and the fringes fade either way.',
    facts: [],
    setup: { view: 'mw', p: 0.5, send: 'start' },
    drawAfterAnswer: true,
  },
];
