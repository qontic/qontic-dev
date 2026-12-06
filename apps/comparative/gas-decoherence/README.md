# Decoherence by Gas Collisions

Part of the Q-Ontic Lab project: https://qonticlab.rice.edu/apps/comparative/gas-decoherence/

C₇₀ fullerene molecules cross a three-grating Talbot–Lau interferometer (G1, G2 and the G3 plane) through a dilute gas, as in Hornberger et al., Phys. Rev. Lett. 90, 160401 (2003). A gas particle that collides with a molecule ends in a state that depends on the molecule's path, so it holds path information. The app shows where each collision stores that information, why the fringe visibility falls as exp(−p/p₀) with the gas pressure p, and why Orthodox, Pilot Wave and Many Worlds predict the same clicks while drawing different things.

Location in the Q-Ontic repository: `apps/comparative/gas-decoherence/` (catalog id `gas-decoherence-simulation`). Everything runs in the browser in plain ES modules; there is no server and no Python at run time. The Physics tab typesets its formulas with KaTeX 0.16.9, kept with the app in `js/vendor/katex/` (checksum-verified, MIT; the page renders without it, showing the TeX source). three.js 0.160.0 is kept likewise in `js/vendor/three/`, so the app needs no network. Every app file is loaded with `?v=APP_VERSION` (the site's convention); after changing the version in `js/release.js`, run `node tests/versions.test.mjs --write`.

## Physics

The engine (`js/physics/`) is written in JavaScript. An independent Python implementation of the same model, the package `qontic_gas`, is kept in `tests/reference/qontic_gas/`, and `tests/engine.test.mjs` compares the two through `tests/fixtures/python-reference.json` (agreement to about 1e-15 for rates and p₀, 1e-13 for the van der Waals η table and 5e-6 for the predicted patterns).

**Collision rate and p₀.** For gas species g at pressure p and temperature T, a molecule of speed v meets n σ_eff v_rel collisions per unit time; over the flight time 2L/v this gives the mean number n̄ (0.72 at 0.5 × 10⁻⁶ mbar methane). Not every collision washes the fringes out: the visibility falls as exp(−p/p₀), and p/p₀ = 0.62 at that pressure, so a fraction 0.62/0.72 = 0.86 of the collisions decohere. Three models for p₀ are offered:
- **Measured p₀**, calibrated on the 2003 data;
- **Full theory p₀**, the authors' values;
- **van der Waals (Eq. 6)**, computed here from the C₆ coefficient of each gas with the confluent hypergeometric function ₁F₁ (a C₆ factor scales it).

The fringe visibility of the 2003 detector falls as V/V₀ = exp(−p/p₀).

**Teaching model of a collision.** Each collision kicks the molecule's transverse wave by a random wave-number transfer q drawn from a Gaussian of standard deviation 1/(2ℓ) (ℓ = 50 nm by default). Its number per molecule is Poisson with mean n_sim = κ n_eff, where n_eff is the number of collisions that resolve the path (n̄, reduced by the van der Waals overlap in that model) and κ = 1/(1 − I₁) makes the first fringe harmonic fall as exp(−n_eff). The fringe harmonic n is multiplied by R_n = exp(−n_sim (1 − I_n)), with I_n the kick overlap at the path separation of that harmonic.

**The wave of one molecule.** The vacuum harmonics come from 49 entry places across G1, propagated with an FFT on N = 768 points (a mixed-radix 3·2⁸ transform) through G2 to the G3 plane; a speed spread averages over 31 Gauss–Legendre speed nodes of a Gaussian clipped at ±3σ, plus two tail masses. The predicted pattern on the counted screen (± w, a whole number of periods) and the G3 mask scan follow from the harmonics, including the detector resolution.

**One history per molecule.** Each molecule k with seed s gets counter-based random numbers (seed, k, stream). They fix:
- the entry place and speed;
- its Pilot Wave quantile u (its position is the u-quantile of the band-limited |ψ|² at every plane: the 1D guidance law integrated exactly, frame by frame);
- the collision times and kicks;
- whether it passes G2 (decided at its Pilot Wave position, with the grating's transmission there);
- its click, shifted by a whole number of periods into the counted screen.

All three views read these same histories. A fixed seed gives the same clicks in every view (`tests/interpretations.test.mjs`). The histogram of 10,000 clicks passes χ² against the predicted pattern, separately for all molecules, those with no collision and those with at least one.

**Localisation rate.** The rate at which collisions destroy coherence between two positions Δx apart is F(Δx) = Γ_tot (1 − ⟨sinc²(kΔx)⟩) for isotropic scattering (Joos and Zeh 1985; Hornberger and Sipe 2003), averaged over the thermal gas momenta. For Δx much smaller than the gas thermal wavelength λ_th = h/√(2π m k_B T) it grows as Δx²; for large Δx it saturates at the total collision rate Γ_tot (`tests/decoherence.test.mjs` checks both limits for all nine gases). The plot also shows the Gaussian teaching model and the van der Waals eikonal.

**The molecule in view and its records.** Two paths that form a fringe are ξ = λL/d apart at G2. A collision at flight fraction s leaves the gas particle in states whose overlap for the two paths is γ_j = η(ξ g(s_j)) = exp(−(ξ g(s_j))²/8ℓ²), with g(s) = 2s before G2 and 2(1 − s) after it. With ξ ≈ 0.9 µm and ℓ = 50 nm a single collision away from G1 and G3 already gives γ ≈ 0. The molecule's path coherence is γ = Π γ_j, its purity (1 + γ²)/2.

**Density matrix and the carpet.** `js/physics/master.js` evolves the density matrix of the molecules from one G1 slit, ∂ρ/∂s = −iD(−∂²ₓ + ∂²ₓ′)ρ − n̄[1 − η(x − x′)]ρ, by Strang splitting (exact free flight by FFT, exact localisation factor), with the G2 mask at s = ½; for one molecule it applies ρ → η(x − x′)ρ at its own collision times instead (its records unread). `reference/decoherence/master.py` is the same scheme in NumPy; `tests/master-equation.test.mjs` checks the two against each other (1e-10), Hermiticity, trace and positivity, F(Δx), p₀ against Hornberger et al. 2003 (0.809 against 0.81 ± 0.12 × 10⁻⁶ mbar; the van der Waals Eq. 6 model gives 0.958, 1.24σ above) and 2,000 Poisson histories against ρ. `js/physics/carpet.js` gives the beam density along the flight (the Talbot–Lau carpet) from the same equation (`tests/propagation.test.mjs`).

**Pilot Wave in real time.** `Flight` (`js/physics/simulate.js`) advances a molecule frame by frame: its wave by FFT with its kicks and G2, its position by the exact integral of the 1D guidance law dX/ds = 2D Im(ψ′/ψ), X(s) = F_s⁻¹(u) with F the CDF of the band-limited |ψ|² (`js/physics/quantile.js`). Its click is identical to the history's; `js/physics/guidance.js` integrates the same law with RK4 and Dormand–Prince as an independent check (`tests/particles.test.mjs`).

**Two-body collision model (1-D).** One molecule (x) and one gas particle (y) as one two-body wave Ψ(x, y, t), computed by the Python reference with a split-operator method and shipped here as precomputed data (`data/collisionlab.json`, 2.8 MB: every third frame of the original 9 MB file, values rounded to 4 significant figures; `reference/decoherence/make_collisionlab_data.py` regenerates it). Four presets: hard collision, soft collision, one packet, contact-like. The card draws |Ψ|² with the phase as hue, the molecule's reduced density matrix, and the coherence γ of its two packets, purity and entropy.

## Pages

- **Simulation**: the experiment (below).
- **Physics**: a Standard text of about 2,000 words for a student who knows the double slit and the wave function (the experiment and the fringe visibility, the gratings, what is drawn to scale, how many collisions, what one collision does, why the fringes fade and how sorting brings them back, what decoherence does not do, the three views); the full derivations at Expert level. Notes for teachers in `NOTES.md`.
- **Rationale**: why this app, a six-step guide (How to use this app), what the experiment decides and what it can test, the three views.
- **Quiz**: ten questions (predict, read a number off the screen, explain, compare the views, misconceptions), each with why the right option is right and why each other option is tempting (`?quiz=1` opens it first). The text is in `js/quiz-text.js`.

## The stage

The stage follows **one molecule at a time** (`js/physics/story.js`, `js/render/story-stage.js`): it leaves the oven, enters one G1 slit as a narrow wave, spreads, crosses G2 and lands on the screen in the G3 plane, about 12 s for the first molecule of a run at 1×, slowed near G1, at G2, before the screen and at each of its collisions ("slow motion"); the molecules after it fly about 2.4 times faster, slowed only at G2 and at their collisions, never moving more than 1.5 px sideways per frame (`js/ui/pace.js`, display only; the gas keeps its true speed ratio). In the column right of the stage a longer caption is shown as whole sentences in turn. A molecule that G2 stops leaves no click and is recorded at once; one whose path leaves the window lands with the next molecule shown (the landing sentence says so); the choice never changes a click. At the top of that column one line says what the current view takes to be real, and one sentence describes the moment, with an ⓘ link to its paragraph on the Physics page.

- **The wave** is the molecule's computed ψ(x, s) (160 planes, with its kicks and the G2 mask) times a Gaussian packet along z whose length is illustrative. The crests are the phase of ψ e^{ikz} and move at half the packet's speed. In the default **Teaching** scale the stage is a scaled model of period 300 nm with the same Talbot ratio τ = λL/d², so ψ(x/d, s) is the same function (paraxial; `tests/story.test.mjs` P11-teach) and the crests (about 45 nm) can be drawn; a short stage compresses the height and says by how much ("height ÷2.1"). **Lab** scale (Display) labels the same picture in real units (z compressed about 40,000 times, no crests). Behind the packet its own carpet fades as a wake.
- **The gas**: amber dots whose number is proportional to p/k_BT and whose speeds have the true ratio v_T/v to the molecule's (places and directions illustrative). The gas particle that strikes the followed molecule arrives at the computed time and place, crosses the two paths that make one fringe (periwinkle and pink, ξ g(s) apart) and leaves as two packets whose overlap is the computed η = exp(−(ξg)²/8ℓ²). The strip under the stage marks the collisions and the path coherence γ.
- **The screen** (right column): dots at the true heights, bars, the prediction (solid) and the no-gas prediction (dashed); every click is a molecule of this run. In Pilot Wave a second screen beside it holds the clicks of the same molecules without collisions. **Sort clicks by gas record** splits the clicks by the fringe shift their gas records wrote (Δx mod d, four groups): each group has fringes (about 50 % visibility against 30 % together, P11-sorted), and each shows, dashed, the no-gas pattern shifted by its quarter period (`tests/story.test.mjs` P11-sorted-curve).
- **Also in the right column**: the collisions per molecule, the model-against-measurement row and a colour legend (Standard).
- **Many at once**: Send launches many molecules in parallel (the ensemble carpet forms; in Pilot Wave each particle with its dashed twin, amber once struck); 1,000 and more skip the animation (computed in a worker) unless that option is off (Advanced, Expert).

**3D** (the 2D | 3D switch, first in Display and, from Standard, in Core; `js/render/scene-3d.js`) draws the same story from the same state, so one seed gives the same molecule, collisions and clicks. The screen plate glows with the clicks' smoothed density so the fringes read from every shot; the Pilot Wave particle is a bead on a pin (pin at its place on the floor, bead held just above the wave, display only) with a short trail; the γ ribbon carries its value; the G2 shot waits for the molecule at G2; the free camera stays above the floor and on the beam's side of the plate. The rest: the wave as a surface whose height is |ψ| (each plane scaled to its peak) with its crests or phase in colour, the floor showing where it has been, the gratings as bars, the screen filling with clicks under a skyline of counts (a click's height on the plate is random: the model is one-dimensional), gas particles as amber points, the striking gas particle and its two record packets, the γ ribbon; Pilot Wave the particle riding the surface, its possible positions, path and twin without collisions; Many Worlds the kicked branches of the latest collision lifted into layers (a visual encoding) and the screen branches as bars; Orthodox the state update at the click. The 3D view stays dark in the light theme. Camera shots: Auto (a director that follows the story), Wide, Side, Top, Follow, G2, Screen; dragging frees the camera. three.js 0.160.0 is kept with the app (`js/vendor/three/`: the minified build and the two add-ons it uses, MIT, unchanged from the npm package; see its README), so 3D works offline and where a public CDN is blocked; if WebGL or three.js is unavailable the stage says why and stays in 2D. No bloom pass: 75 fps on this Mac's display at 1440 × 900.

**Colour of the wave** (Display): brightness and crests (default); phase as hue (domain colouring); interference, |ψ|² − Σₙ|ψₙ|² over the G2 openings' parts (white constructive, violet destructive; `js/physics/fields.js`). The packet has a soft front and back (its length is in its opacity only), each plane's display scale is its peak smoothed along the flight (no vertical bands), this molecule's carpet fades in behind it without seams, and the last two molecules' carpets stay, faint, over the average of many molecules.

**Under the hood** (Display, Expert; `js/render/hood.js`): the joint state of molecule and gas record at the last collision, Ψ(x, q) = ψ(x)√p(q)e^{iqx}; the molecule's ρ(x, x′) after the trace over the gas (the ρ worker: free flight, η(x − x′) at each collision, T₂T₂ at G2; a 128-point window at the grid's spacing, centred on the molecule), its diagonal and the ridges at |x − x′| = ξg(s), shown at the latest collision's plane just before and just after it (after = before × η), then live as the molecule flies on; the γ gauge shows only collisions that have happened; γ along the flight and the fringe visibility it leaves, V₀γ; for experts the Wigner function. The two-body collision model (1-D) stays the microscopic picture (1-D model named in its title).

**Many Worlds panel** (bottom panel, Standard, "Branching"): each molecule a ring of the same thickness, the newest outside, its six record rings inside it (angles = Born weights), each ring the followed branch of the molecule before scaled up to the whole circle, with a funnel between them, so the structure repeats as it grows; H is given with its resolution (16 screen bins, 5 kick bins); the account gives H = N·H₁ in bits, 2^H, the followed branch's weight, the allowed branches (nonzero Born weight) and a raw count only with its resolution. The broom tree is one click away ("Tree of records").

**Plots**: hover readouts with crosshair, the current value ringed; default sets per view (Orthodox and Pilot Wave: visibility vs pressure with the 2003 data, γ after k collisions, records per molecule; Many Worlds: branching entropy first). New: path coherence γ = Π η after k collisions with ⟨η⟩ᵏ, branching entropy written against molecules drawn.

## The three views

All three use the same model and the same records; switching view never changes a click.

| View | Real | What is drawn | A record is |
|---|---|---|---|
| Orthodox | the wave function only | the wave with its crests; after an unread collision the reduced density (master equation, worker), in grey, crests fading with γ; the collapse only at the screen | one Born-rule click per molecule |
| Pilot Wave | the wave and a particle | (Display: guidance arrows, the sideways velocity beyond the straight ray from the particle's G1 slit, ×gain stated on the stage; whole paths of the possible positions) the white particle inside its packet, 120 other possible positions of the same molecule each at its own place in the packet (the guidance at its own plane), the hollow twin without collisions; beside the screen the twins' clicks and the real ones | the landing point of a trajectory |
| Many Worlds | the wave function only | at each collision five kicked branches (equal-probability kick bins, ours bright); at the screen every bin with its Born weight; below, this molecule's records as a growing sunburst (angles = Born weights) with the entropy H in bits, beside the tree of records of the last clicks (a coarser resolution: screen bins × four classes of fringe shift) | the click in the branch you follow |

**Many Worlds bookkeeping** (`js/physics/branching.js`): the records of one molecule are four quarter-flight records (no collision, weight e^(−n̄/4), or a collision in kick bin b, weight (1 − e^(−n̄/4))/5), G2 (passed or stopped), and the screen bin of that branch's shifted pattern. H = −Σ w log₂ w is computed by enumerating every leaf (2.35 bits per molecule without gas, 5.13 bits at 0.5 × 10⁻⁶ mbar of methane); independent molecules add. The tree of records (bottom panel) still shows the count of record branches at its stated resolution, (4K)^N; the weights, not the count, give the probabilities.

**Computed versus illustrative.**
- **Computed:** the molecule's wave and phase, the crests in the scaled model, the reduced density, the particle, its possible positions and its twin, the kicked branches and their weights, the collision times, places and overlaps, the entropy, the clicks of this run and the predictions.
- **Illustrative** (said on the Physics page, "What the stage draws"): the packet's length along z, the gas atoms' places and directions, the drawing of the two record packets (their separation encodes the computed η), the oven.

## Video render mode

`?renderer=video` exposes `window.__qonticRender` for frame-exact clips at any resolution:

    await __qonticRender.setup({ width: 3840, height: 2160, supersample: 2, seed: 1, view: 'pilot', mode3d: false, fps: 60, speed: 2 });
    await __qonticRender.frame(i);           // advances the simulation clock to frame i (any order; an earlier i replays from setup)
    __qonticRender.canvas();                 // the frame: stage and detector, drawn at supersample × the size and scaled down

The simulation clock advances by exactly 1/fps per frame, and every random choice (molecules, gas atoms, the illustrative scattered atoms) comes from the seed, so the same options give the same pixels. `setup` can be called again in the same page. `view` is `orthodox`, `pilot` or `mw`. `params` sets physical parameters over the defaults, as the controls do (for example `{ p: 1 }`, the pressure in 10⁻⁶ mbar, or `{ gas: 'Ar' }`); `prefill: n` sends n molecules through the worker before frame 0, as a run with skipped animation does, so a clip can start with a filled detector.

Render mode draws every label at regular weight (400); the live page keeps its medium and semi-bold labels. Inter is a variable font, and on a busy machine Chrome draws its weights 500 and 600 a few grey levels differently from one page to the next, so only weight 400 gives the same pixels everywhere.

## Controls

- **Tabs.** Simulation, Physics, Rationale, Quiz. The share link carries the model settings, the seed, the scale, the level and the view.
- **Shared controls.** Level (Basic, Standard, Expert), the interpretation, Start/Stop, Reset (clears this run's clicks), Speed and the light theme. Restore default settings returns the page to its first visit (Basic level, default panel sizes). Keys: Space start/stop, R reset, S screenshot.
- **Core (Basic).** Pressure; gas (nine gases, or none); Send (1,000 molecules at Basic; 1, 100, 1,000 or 10,000 from Standard); Sort clicks by gas record. From Standard also the 2D | 3D switch.
- **Advanced (Standard).** Rate model and its readout (p₀, p/p₀, kicks, V/V₀, λ_th); temperature; random seed. **Expert:** skip the animation for 1,000 molecules or more, Replay last, Apparatus and model (grating period, speed and spread, grating distance, G1/G3 opening, G2 width, kick length ℓ, mass, C₆ factor, detector resolution, screen width), Recording and replay.
- **Display.** The 2D | 3D switch first (every level, 2D by default) and, in 3D, the camera; the 3D view follows the light theme (light background, floor and grid; the wave's colour map and the screen plate are the same in both themes). Standard: scale (Teaching or Lab), crests, detector view (all, no collision, at least one), bins, gas particles (positions illustrative), Pilot Wave paths drawn and the same molecule without collisions. Expert: wave colour, possible positions, guidance ensemble, particle colour, whole paths, guidance arrows, Under the hood.
- **Right column.** The sentence of the moment and what the view takes as real; the screen with its histogram, the prediction (solid) and the no-gas prediction (dashed); the model-against-measurement row and the colour legend (Standard); the collisions per molecule.
- **Bottom panel (Standard).** Plots (fringe visibility against pressure with the 2003 data, path coherence, records per molecule, and more at Expert), Branching (Many Worlds: branch weights by molecule, tree of records), Two-body collision model (1-D, Expert).

## Tests

All 16 test files run with plain `node` from the repository root, with no other files:

    for f in apps/comparative/gas-decoherence/tests/*.test.mjs; do node "$f" || exit 1; done

- `hornberger2003.test.mjs`: independent checks against Hornberger et al. 2003 (p₀ from the Fig. 2 points, V/V₀ with the authors' theory p₀, the 39 % G3-scan visibility).
- `recorded-numbers.test.mjs`: numbers the page shows, pinned (V₀ 56.5 %, V 30.5 % at 0.5 × 10⁻⁶ mbar methane, p₀ 0.81) and the fraction of collisions that wash the fringes out (0.86).
- `gas-noun.test.mjs`: "gas molecule" or "gas atom" for each of the nine gases.
- `quiz-numbers.test.mjs`: every number in the quiz recomputed from the engine; every percentage or decimal in a question is checked.
- `engine`, `master-equation`: the engine against the Python reference (`tests/reference/`, fixtures in `tests/fixtures/`).
- `decoherence`, `interpretations`, `particles`, `propagation`, `fork-tree`, `fields`, `flow`, `story` (with the branching-entropy split), `resize-state`, `versions`: the physics checks and the asset versions.

The Python reference (`tests/reference/`) regenerates the fixtures: `python3 tests/reference/make_fixtures.py`.

## Limitations

- The kick model is a teaching model: Gaussian kicks of one width ℓ, calibrated (κ) to the chosen p₀ model. The full van der Waals scattering enters p₀ and the localisation-rate plot, not the individual kicks.
- The Pilot Wave view guides each molecule by the conditional wave of the gas record that happened (the gas atoms have positions); the record-state form, which averages over unread records, is not drawn.
- A molecule enters G1 anywhere in the beam; the stage shows the counted window, so part of a molecule's wave can lie outside it.
- The counted screen is a teaching screen in the G3 plane; the 2003 experiment scanned the G3 mask, shown in its own plot.
- The two-body collision model is precomputed (every third frame of the reference run); it does not respond to the gas or apparatus controls.
- Velocity selection is modelled by a Gaussian speed spread (33 nodes), not the measured distribution.
- The engine's grid (768 points over 31.7 µm) carries much of the wave's power near its largest wavenumber after G2, and by the screen about 1 % of a wave reaches the periodic box's edges. The fields agree with an independent NumPy check on the same grid; the wrapping moves a Pilot Wave quantile by the flux through the box edge (about 0.02 µm at the screen for a strongly kicked molecule). A finer or wider grid would remove it.

## References

- K. Hornberger, S. Uttenthaler, B. Brezger, L. Hackermüller, M. Arndt and A. Zeilinger, Collisional decoherence observed in matter wave interferometry, Phys. Rev. Lett. 90, 160401 (2003).
- E. Joos and H. D. Zeh, The emergence of classical properties through interaction with the environment, Z. Phys. B 59, 223 (1985).
- K. Hornberger and J. E. Sipe, Collisional decoherence reexamined, Phys. Rev. A 68, 012105 (2003).
