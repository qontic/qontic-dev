// "?" help (Gas Decoherence): one plain sentence and one equation for every control and for the stage's words a first-year student has
// not met (γ, Talbot ratio, record). Opened by any element with class "help" and a data-help key: buttons beside
// the Advanced and Display controls, "?" marks inside the Core labels (so the Core tab keeps its seven controls), and the
// "?" overlays beside the stage's words. The equation is typeset by KaTeX (kept with the app) when it has loaded.
export const HELP = {
  twin: ['Each twin is the same molecule from the same start, quantile and G2 draw, without its collisions. Twins are drawn only for molecules that left a click, so there are fewer of them: without its kicks a molecule can reach G2 at a bar, or land outside the counted window, where its kicked self got through.', '', 'sec-pilot'],
  send: ['Send molecules: 1 is told as a story from the oven to the screen; 100 to 10,000 fly at once. Reset clears the clicks of this run.', '', 'sec-stage'],
  pressure: ['How much gas is in the chamber. More gas: more collisions per molecule, so fewer molecules keep their fringes.', String.raw`V = V_0\,e^{-p/p_0}`, 'sec-gas'],
  gas: ['Which gas fills the chamber. A gas whose particles pull harder on the C₇₀ (van der Waals) scatters it more often at the same pressure.', String.raw`p_0 = k_BT / (\sigma_{\text{eff}} L_{\text{flight}})`, 'sec-models'],
  temperature: ['The gas temperature. At the same pressure a hotter gas holds fewer particles, which move faster.', String.raw`n = p / k_BT`, 'sec-temperature'],
  modelrow: ['The model\'s screen has 57 % visibility without gas; the 2003 experiment measured 39 %. They are different quantities: the experiment saw the fringes through G3, a mask with 475 nm slits, which lowers every fringe by the same factor. The ratio V/V₀ is the same for both.', String.raw`V_{\text{G3 scan}} = c\,V_{\text{screen}},\quad V/V_0\ \text{unchanged}`, 'sec-qa'],
  talbot: ['The Talbot ratio L/L_T compares the grating distance with the distance at which a grating\'s pattern repeats itself. Keeping it the real 0.91 makes the scaled model show the same fringes.', String.raw`L_T = d^2/\lambda,\quad L/L_T = 0.91`, 'sec-talbot'],
  gamma: ['γ, the path coherence: how much of the molecule\'s wave can still make fringes, from 1 (all of it) down to 0. Each collision multiplies it by the overlap of the gas particle\'s two possible recoils (the strip under the flight shows it).', String.raw`\gamma \to \gamma\,\eta(\xi)`, 'sec-eta'],
  record: ['A record: after a collision the gas particle flies off differently for the two paths, so its direction tells where the molecule went. Nobody needs to read it for the fringes to fade.', String.raw`|\psi\rangle|g\rangle \to |A\rangle|g_A\rangle + |B\rangle|g_B\rangle`, 'sec-record'],
  softened: ['The kicks are drawn 30–50 times smaller than real ones, so that a kick moves the wave by a visible amount on this 10 µm window. A real kick (about ħ/3 nm) is far harder; both kinds tell the two paths apart completely, so the fringes fade the same.', String.raw`\hbar q_{\text{real}} \sim \hbar/3\,\mathrm{nm} \gg \hbar/\xi`, 'sec-kicks'],
  model: ['How the number of collisions is computed: from the measured p₀ of the 2003 paper, from the full scattering theory, or from the van der Waals formula of the paper (Eq. 6).', String.raw`\bar n = p/p_0`, 'sec-models'],
  fastForward: ['From 1,000 molecules on, the clicks are computed at once instead of flown one by one.', '', 'sec-numbers'],
  step: ['"Replay last" flies the last molecule again with the same collisions.', '', 'sec-stage'],
  d: ['The period of the three gratings.', String.raw`d = 991\ \mathrm{nm}`, 'sec-apparatus'],
  v: ['The molecules\' speed, which sets their de Broglie wavelength and the flight time.', String.raw`\lambda = h/mv`, 'sec-apparatus'],
  dv: ['The spread of speeds in the beam; a spread blurs the fringes a little.', String.raw`\Delta v / v`, 'sec-velocity'],
  L: ['The distance between neighbouring gratings.', String.raw`L = 0.22\ \mathrm{m}`, 'sec-apparatus'],
  a: ['The width of the slits in G1 and G3.', String.raw`a = 475\ \mathrm{nm}`, 'sec-g1'],
  g2: ['The effective width of the G2 slits (the bars are thicker for the molecules than drawn, because of the van der Waals pull).', String.raw`T_2(x)`, 'sec-g2'],
  ell: ['The teaching kick\'s length: a kick is a Gaussian of momenta with rms 1/2ℓ. Shorter ℓ: harder kicks.', String.raw`P(q) \propto e^{-2\ell^2 q^2}`, 'sec-kicks'],
  mass: ['The molecule\'s mass (C₇₀: 840.77 u).', String.raw`m`, 'sec-apparatus'],
  strength: ['Scales the van der Waals constant C₆ of the molecule–gas pull.', String.raw`V(r) = -C_6/r^6`, 'sec-models'],
  det: ['How sharply the detector places a click (0: ideal).', '', 'sec-g3'],
  screen: ['The width of the window on the screen.', '', 'sec-stage-screen'],
  seed: ['Fixes the random numbers: the same seed gives the same molecules and collisions.', '', 'sec-numerics'],
  replayfile: ['Save this run (parameters, seed, molecules, landing order, view) to a file, or load one.', '', 'sec-numerics'],
  scale: ['Teaching: a scaled model with the real Talbot ratio, so the crests are visible. Lab: the same, labelled in real units.', String.raw`L/L_T = 0.91`, 'sec-scales'],
  crests: ['Draw the wave\'s crests as bands.', '', 'sec-stage-wave'],
  colorMode: ['How the wave is coloured: brightness and crests, phase as hue, or by which G2 opening its parts came through.', '', 'sec-stage-colour'],
  cloud: ['Pilot Wave: draw the possible positions of the molecule in this wave.', '', 'sec-pilot'],
  detView: ['Which clicks the screen shows: all, those with no collision, with at least one, or sorted by the gas record.', '', 'sec-stage-screen'],
  bins: ['The number of histogram bins on the screen.', '', 'sec-stage-screen'],
  flowCount: ['Pilot Wave: how many possible positions are drawn.', '', 'sec-pilot'],
  drawn: ['Pilot Wave: how many earlier paths stay drawn.', '', 'sec-pilot'],
  pcolor: ['Pilot Wave: what colours a particle: the G2 opening it crossed, where it started, or whether a gas particle struck it.', '', 'sec-pilot'],
  vacuum: ['Pilot Wave: draw where the same molecule would have gone without gas (dashed), and where it would have landed (hollow ring).', '', 'sec-pilot'],
  ensemble: ['Pilot Wave: draw the whole paths of the possible positions.', '', 'sec-pilot'],
  arrows: ['Pilot Wave: arrows for the sideways guidance, beyond the straight ray.', '', 'sec-pilot'],
  colByCol: ['The C₇₀ takes a colour by the number of gas molecules that have struck it so far: white for none, then magenta, violet, blue, cyan, red and yellow for one to six or more. Its wave packet, its path, the mark at each collision and its click use the same colours. A gas molecule that has struck turns green: it carries a record. Off: struck molecules are amber, like the gas.', '', 'sec-kicks'],
  trailsOn: ['Draw where the waves have been: the wake behind the packet, the faint waves of the last molecules and, during a Send, the beam of all the molecules so far. Off: only the packets of the molecules in flight are drawn.', '', 'sec-stage'],
  slowMo: ['When one molecule is followed, time slows near G2, before the screen and at each collision, and the gas slows with it. Off: time runs steadily.', '', 'sec-stage'],
  pathsToggle: ['At a collision, draw the two paths that make one fringe (blue and pink): they leave one point of G1, pass two openings of G2 and meet at G3. The gas molecule recoils differently for each, which is how it records the path.', '', 'sec-record'],
  gasDepth: ['How deep, into the screen, the layer of gas drawn is. The number of molecules is the real one for that layer: density p/k_BT times 0.44 m × 10 µm × the depth. If a layer would hold more molecules than can be drawn, a thinner one is shown; the distance scale (top right) gives the depth in use. The molecules are drawn as if they moved only within the layer. A real one crosses it in about 20 ps.', '', 'sec-stage-gas'],
  gasSpeeds: ['“Slowed across”: the gas moves along the beam in the true ratio to the C₇₀ and equally fast on screen across it, so each molecule can be followed. “True”: across the beam the height is magnified 44,000 times, and a real molecule crosses the 10 µm window in about 25 ns and the layer in about 20 ps, so each frame shows other molecules at other places.', '', 'sec-stage-gas'],
  gasAtoms: ['Fade the gas in or out. Each gas molecule has its own small wave packet, drawn as a wavelet with its crests across its motion; in Pilot Wave its particle is the dot inside. A real packet is about 0.03 nm across, far less than a pixel, so the wavelets are drawn enlarged. Their number is the real one for a thin layer (7 nm deep at first; Display → Gas layer): the gas density p/k_BT times the drawn region, 0.44 m long and 10 µm high (the scale button at the top right shows it). Their speeds have the thermal spread; along the beam they are in the true ratio to the C₇₀, across it they are slowed, since the height is magnified.', '', 'sec-stage-gas'],
  hood: ['Under the hood: the molecule entangled with the gas, its density matrix ρ(x, x′) and the path coherence γ.', String.raw`\rho(x,x') \to \eta(x-x')\,\rho(x,x')`, 'sec-hood'],
  view3d: ['The same run in 3D, with camera shots (Auto follows the story).', '', 'sec-stage-3d'],
};

export function mountHelp({ pop, text, eq, more, onMore }) {
  let open = null;
  const render = tex => {
    eq.textContent = tex; eq.hidden = !tex;
    if (tex && window.katex) { try { window.katex.render(tex, eq, { throwOnError: false, output: 'html' }); eq.setAttribute('aria-label', tex); } catch { eq.textContent = tex; } }
  };
  const show = (key, rect) => {
    const h = HELP[key]; if (!h) return;
    text.textContent = h[0]; render(h[1]); more.onclick = e => { e.preventDefault(); hide(); onMore?.(h[2]); };
    pop.hidden = false; open = key;
    const W = innerWidth, H = innerHeight, r = pop.getBoundingClientRect();
    const x = Math.min(W - r.width - 8, Math.max(8, rect.left)); let y = rect.bottom + 6; if (y + r.height > H - 8) y = Math.max(8, rect.top - r.height - 6);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  };
  const hide = () => { pop.hidden = true; open = null; };
  const hit = e => e.target.closest?.('.help[data-help]');
  document.addEventListener('click', e => {
    const b = hit(e);
    if (b) { e.preventDefault(); e.stopPropagation(); if (open === b.dataset.help) hide(); else show(b.dataset.help, b.getBoundingClientRect()); return; }
    if (!pop.contains(e.target)) hide();
  }, true);
  addEventListener('keydown', e => {
    if (e.key === 'Escape') hide();
    const b = (e.key === 'Enter' || e.key === ' ') && document.activeElement?.matches?.('span.help[data-help]') ? document.activeElement : null;
    if (b) { e.preventDefault(); show(b.dataset.help, b.getBoundingClientRect()); }
  });
  return { show, hide, isOpen: () => open };
}
