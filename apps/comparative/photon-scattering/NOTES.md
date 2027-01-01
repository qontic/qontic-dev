# Photon scattering in an atom interferometer: notes (physics and interface stages, 8 Dec 2026)

Status: draft 0.13.0, checked against the 1995 and 2001 Letters (checks/PAPER_CHECK.md) and audited against the App Standard on 11 Dec 2026. Not reviewed by a person. Nothing pushed.

## Model
Sodium atom in a three-grating Mach-Zehnder interferometer, paraxial (x transverse, t = z/v). One coherent cell of
the beam is a Gaussian packet (rms sigma0) split by G1 into orders 0 and +1; G2 sends the two packets back together;
at G3 they overlap and give fringes of period d_g. A laser along x at z_L, where the paths are d = z_L lambda_dB / d_g
apart, makes the atom scatter n photons. Each photon transfers dk = k0 (1 - u), u the x-component of the emitted
photon's direction, P(u) = (3/8)(1 + u^2). The atom's wave given the photon record is exp(i dK x) psi, so its
fringes keep V = 1 and shift by -dK d. One photon: beta(d) = <exp(-i dk d)>; many: beta_total = sum_n P(n) beta^n.
Pilot Wave: dx/dt = (hbar/m) Im(psi'/psi) on that conditional wave, integrated with adaptive Dormand-Prince.

## Parameters and where they come from
| quantity | value | source |
|---|---|---|
| atom | 23Na | both papers |
| photon | 589 nm (590 nm in Kokorowski), circular, along x, closed F=2,mF=2 to F'=3,mF'=3 | Kokorowski et al. 2001 (read in full on ar5iv) |
| grating period | 200 nm | Chapman et al. 1995, p. 3784 (read in full, 8 Dec) |
| grating spacing | 0.65 m | same |
| beam speed | 1400 m/s default (k = 5.09e11 1/m in Davidovic et al.); 3000 m/s in Kokorowski | Chapman 1995: 1400 m/s for cases I, II and the beam-profile inset, 3200 m/s for case III; the speed of the Fig. 2 runs is not stated |
| sigma_k^2 | (2/5) k0^2 | derived from P(u); the page text of Kokorowski Eq. 8 was read as "(2/5) k0", check the PDF |

## Assumptions not in the papers
1. One coherent cell is a Gaussian of rms 2.4 um at G1; the beam is an incoherent mixture of cells.
2. G1 and G2 keep only the two interfering orders, with equal weight (the real gratings are amplitude gratings with many orders).
3. All photons are scattered at one plane z_L (the laser has zero width along the beam).
4. Pilot Wave uses the atom's wave conditioned on the photon directions. This is exact once the photons are absorbed
   far away; before that it stands in for the full atom-plus-field guidance. Say so on the stage.
5. Poisson photon numbers are an option of the app, not a statement of either paper. Kokorowski fit a Gaussian P(n).
6. Ideal contrast 1 with the laser off; the experiment had about 20 % (Davidovic et al. quoting Chapman).

## Checked (tests/engine.test.mjs, 23 checks pass; reference tests/reference/reference.py)
- derived: beta closed form = quadrature (1e-15); first zero d/lambda = 0.4367; first revival |beta| = 0.3355 at d/lambda = 0.6737.
- published number: Kokorowski's calculated kappa' = 1.8(1) k0 and 2.5(1) k0; engine gives 1.87 and 2.53.
- second method: closed-form Gaussian wave = grid Fourier propagation with a position mask at G2 (density at G3 to 1e-6).
- numerical: velocity = (hbar/m) Im(psi'/psi) by finite difference (2.5e-8); continuity equation (1e-7).
- numerical: guidance trajectories stay on their |psi|^2 quantile (2 nm, 4e-5 in probability; fringe period 200 nm).
- numerical: fringes of atoms with a given photon record have V = 1, shift -dK d, independent of the cell position.
- Monte Carlo, 4000 guided atoms at d/lambda = 0.25, one photon: V = 0.542 +/- 0.022 against 0.568; sorted by photon direction V = 0.965 +/- 0.103.

## Open (all versions; brought up to date 11 Dec 2026, 0.9.2)
- Size of the deflection: the printed numbers of 1995 give 27.4 um per hbar k0 at the third grating, the inset of Fig. 3 reads nearer 24 (checks/PAPER_CHECK.md).
- The fitted decay constants of 2001 lie below the app's (1.71(5), 2.39(5) against 1.88, 2.54 k0); the paper's calculated ones agree.
- Findings of the audit of 0.9.1 left for Ajit: AUDIT_photon-scattering_2026-12-11/after_0.9.1/AUDIT.md, listed in STATE.md.
- Closed: Chapman 1995 read in full (8 Dec, checks/PAPER_CHECK.md); the two scales of the stage (teaching and lab scale); the detector acceptance of 2001 (0.9.0).

## Interface stage (8 Dec 2026)
engine.js: original lines unchanged (diff against the pre-stage copy); appended recoilCdf(u) and fieldColumn(). All display
logic is in js/model.js (no DOM), tested by tests/model.test.mjs (54 checks); quiz numbers by tests/quiz-numbers.test.mjs.

Decisions
- Teaching scale by default: real Na, 200 nm gratings, 589 nm light, 1400 m/s, but grating spacing 5.2 cm and coherent
  cell 0.4 um, so the two paths at G2 are 8 cell widths apart and the 200 nm fringes resolve on the stage. Lab scale
  (0.65 m, 2.4 um) is a control at Expert; its fringes do not resolve on the stage. This answers the two-scale item of Open.
- The wave on the stage is |psi|^2 of the conditional wave from engine.fieldColumn, with crests drawn from a display
  carrier (true crests are 12 pm apart); the status line states the stretch factor. Crests move at half the packet speed.
- Orthodox shows the mixture over photon records after the laser (the followed atom's conditional wave only when sorting);
  the text says the wave gives click probabilities and the atom alone has no single wave. Pilot Wave shows the guided
  ensemble from engine.trajectory on the conditional wave (assumption 4). Many Worlds bins the total recoil dK/k0 into
  M ranges (default 9): a bar whose widths are the Born weights, branch-coloured waves, count after the laser and after the screen.
- One record per atom from (seed, index); the landing point is the guided trajectory's end in all three views. Verified in
  the browser: switching views leaves the 1,000 recorded landings identical.
- Sorting uses 6 groups of fringe shift; lined up, the ideal contrast is sinc(pi/6) = 0.955.
- Observation (numerical, in the app): on the screen the fringes stay locally visible, because the recoil also moves the
  atom; the folded plot over all atoms gives |beta|. A paragraph in the Physics tab says so.

Checked in the browser (1440x1000, 1280x720, 375x812; dark and light; 2D and 3D)
- No console error in any view; every control swept through its range without error; model V at d/lambda = 0.1, 0.25,
  0.437, 0.5, 0.674: 92, 57, 1, 15, 34 %.
- Monte Carlo, 1,000 atoms at d = 0.5 lambda: V = 16 +/- 4 % against 15 %; lined up 97 +/- 4 % against 95.5 %.
- First screen at Basic, 1440x1000: 104 words, stage canvas 42 % of the window (Gas Decoherence 2.2.x, same measure: 100 words, 46 %).
- Quiz question 1 answered and scored; Physics tab: 73 typeset formulas, 0 KaTeX errors.
- Not measured: frame rate (the Browser pane throttles animation); real phone; screen reader.

## Second pass, 0.2.0 (8 Dec 2026)
Ajit's review of 0.1.0: everything seemed to come from one angle, the atoms had one speed, the 1,000-atom run and the controls
were not shown to work, and the testing was not a proper test. engine.js is unchanged in this pass.

Decisions
- One laser beam, as in the experiment: its absorbed photon gives every atom the same known push, which moves all fringes
  together and costs no contrast (derived; Physics tab, "One laser, photons in every direction"). The scattered photon leaves
  in a direction drawn from the dipole pattern, and that direction is now drawn for every atom.
- Speeds: Gaussian of rms dv (default 4 %, an assumed value for a supersonic beam, not taken from the papers), cut at 2.5 sigma.
  Every atom meets the laser at the same plane, so its path separation there is d v/v'. V = |sum_j w_j beta_tot(d/(1 + dv z_j))|
  on 41 nodes. With the laser off the three-grating fringes do not depend on the speed (numerical: 10 % spread, V = 1.014).
- Beam width 1.2 um by default (assumed): atoms start in different coherent cells. The fringes are fixed by the gratings, so
  the width changes where atoms land and leaves V unchanged (numerical).
- Teaching scale: the grating spacing stays 5.2 cm when the speed or the slit distance is changed (0.1.0 rescaled it, which
  left those two controls with no visible effect).
- Send N: a stream on a simulated clock (launch over 2.8 s, flight 2.6 s times v/v'), records enter the screen on arrival.
  The wave drawn during a stream is the mixture for a centre cell, shifted by whole grating periods across the beam.
- 3D: one sheet whose height and brightness are |psi|^2, anti-aliased grid, bloom pass, linear-light output.

Checked (numerical unless marked)
- tests/quiz-numbers.test.mjs now compares the quoted V with the value the page shows (beam with the 4 % speed spread): the revival at
  0.67 lambda is 0.327 (0.335 for one speed), so the guide and the quiz say 33 %.
- tests/model.test.mjs, 69 checks: d = 1.2 lambda with 8 % speed spread, 4,000 atoms: V = 0.151 +/- 0.022, model 0.146
  (one speed 0.194); d = 0.25: 0.580 against 0.559; lined up > 0.9; flight path ends at the landing point (1e-6 um).
- The landing point records the kick (20,000 atoms, d = 0.5 lambda, defaults): all atoms V = 0.153 (model 0.150); the atoms of
  each fifth of the screen alone give 0.95, 0.72, 0.60, 0.61, 0.89, with mean kick 0.23, 0.53, 0.99, 1.48, 1.76 hbar k0 and
  a fringe phase that advances by 1.15, 1.30, 1.66, 0.91 rad from one fifth to the next. The screen therefore shows strong
  local fringes while the folded plot gives |beta|; the two-humped envelope on the screen is the dipole pattern.
- checks/full.cjs in headless Chromium, 92 checks, 0 failed (checks/REPORT.md, sheets in checks/shots/):
  1,000 atoms against the model at d/lambda = 0.1, 0.25, 0.44, 0.5, 0.67, 1.0, 1.5: 91/92, 59/57, 6/1, 17/15, 31/33, 5/4, 6/2 %
  (one standard error 4.5 %; at the zero the 6 % is the sampling floor sqrt(pi/N) = 5.6 % of 1,000 atoms); laser off 101.5 %;
  sorted and lined up 90 % (ideal for six groups 95.5 %).
  Photons per atom 0 to 3; slit distance 100, 200, 400 nm (fringes at that period only); atom speed 800, 1400, 3000 m/s (path
  separation at G2 proportional to the de Broglie wavelength); photon wavelength; speed spread; beam width; photon-number
  distributions; seed; lab scale; particles, paths, crests, brightness, record resolution, bins.
  One atom live in three views, 2D and 3D: nothing moves before Start, 6 to 26 % of pixels change in every second of the
  flight, Stop freezes the picture, the speed slider gives a factor 4.0 between 0.5x and 2x, 61 frames/s, and the Pilot Wave atom
  at G2 is on the engine trajectory (0.00 nm). Send 1,000 in three views, 2D and 3D: up to about 900 atoms in flight, all
  1,000 land; photons along the laser 394, sideways 246, against it 360; starting cells -0.60 to 0.60 um; speeds 1263 to 1539 m/s.
  Many Worlds: 3, 9, 15 branches counted, weights sum to 1, widths in the bar equal the Born weights to 0.08 % of the bar.
  Records identical in the three views; Basic 9, Standard 15, Expert 20 controls; both themes; five cameras; 390 x 844 and
  1280 x 720 without sideways scroll; 85 formulas typeset; Quiz, nine questions; no console error.
- First screen at Basic (checks/first.cjs, every visible word counted, header included): 1440 x 1000: 144 words, stage 41.9 % of
  the window; Gas Decoherence in this copy of the site by the same count: 133 words, 45.6 %. At 1280 x 720: 32.6 % against 37.3 %.
- Not measured: a real phone, a screen reader, Safari and Firefox.

## Third pass, 0.3.0 (8 Dec 2026)
Ajit's review of 0.2.0: Start sent one atom and stopped; no moving wave during the 1,000-atom run; the oven sat in the lower
left; too many gratings compared with a two-slit picture.
- Source checked by search (abstract of Phys. Rev. Lett. 75, 3783 and the reanalysis arXiv:1006.0450): the experiment is a
  three-grating Mach-Zehnder interferometer with the photon scattered behind the first grating. The paper itself is still unread.
  Decision: keep the three gratings (a two-slit stage would be a different, thought experiment), draw them symmetrically and
  label them by function. A two-slit teaching mode is open for Ajit to decide.
- Display frame: x_display = x - (sep / 2L) max(z, 0). Both paths shift alike, so d, the fringes and every record are unchanged;
  the carpet phase is taken in the same moving frame (factor exp(-i k_g x / 2)) so that the crests of the two paths look alike.
- Start = send(Infinity) at 45 atoms per simulated second, every atom with its own guided path.

Open after the second pass
- Audit against the Q-Ontic App Standard (stage A) not done; no app.json, no "Under the hood" dock, no help popovers.
- Internal imports carry no ?v= version query.
- Restore default settings reloads the page (shared template behaviour) and returns to Basic.
- The stage is 4 points of the window smaller than in Gas Decoherence, and the first screen has 11 more words.
- The predicted curve on the screen is for the central speed; the atoms have the speed spread (a 4 % effect on the envelope).
- The 3D cameras "laser" and "screen" show the wave only while it is near that element.
- Chapman 1995 still unread; detector acceptance not modelled; the default speed spread and beam width are assumed values.

## Fourth pass, 0.4.0 (8 Dec 2026): two slits by default
Ajit's review of 0.3.0: why gratings and not two slits; the run "only sends 45"; the 3D view does not show the screen collecting;
the source still sends at an angle. Decision (Ajit, through the coordinator): a plain two-slit stage is the default, the
three-grating layout stays as an option.

Model (engine.deriveSlits, makeSlitWave; model.setupSlits). psi(x,0) = [phi_s(x - a/2) + phi_s(x + a/2)]/sqrt2, free flight,
kick exp(i dK x) at t_L, screen at 2T. theta = kappa 2T / s^2. Fringe wave number on the screen, exact: kg = (a/2s^2) theta/(1+theta^2).
A kick moves the pattern by 2 kappa dK (2T - t_L), so its phase changes by dK d with d = kg 2 kappa (2T - t_L)
= a (1 - z_L/Z) theta^2/(1+theta^2). derived.
- V = |beta(d)| times the overlap exp(-a^2/8 sigma^2): numerical, quadrature over u at theta = 120: 0.5660, 0.0009, 0.3343, 0.0379
  at d = 0.25, 0.437, 0.674, 1.0 lambda against |beta| = 0.5679, 0.0009, 0.3355, 0.0380 (ratio 0.9965 = overlap).
- Defaults a = 1.3 um, s = 0.108 um, theta = 24 (Z = 28.4 cm): sigma on the screen 2.59 um, period 2.71 um, overlap 0.969.
  theta is limited by the drawing: the crest spacing along the beam in pixels goes as 1/theta.
- Speed spread: d' = d v/v' and kg' = kg v'/v (two slits are not a white-light interferometer); each speed loses
  exp(-(kg'-kg)^2 sigma^2/2). derived. Model V is quoted relative to the laser off (su.norm = 0.963 at 2 %).
  numerical (tests, 6,000 atoms): d = 0.25: 0.559 +/- 0.019 against 0.567; 0.4367: 0.026 against 0.001; 0.674: 0.355 against 0.333;
  laser off 1.010 relative.
- Laser off: no guided path crosses the middle line (6,000 records). finite check.
- Display only: each column behind the slits is scaled by 0.42 sigma(t)/s; in front of the slits a broad flat beam is drawn.
- Not modelled: the shape of a real slit, coherence of the source across the slits (taken as full), diffraction orders.

Caching: python http.server sends no Cache-Control, so Chrome may reuse module files for a while after they change; a page could
run new main.js with old model.js. Now every import carries ?v= and serve.py sends no-store.

Open after the fourth pass: the audit stage against the App Standard; phone check of the two-slit stage (crests are not drawn below
about 4 px spacing); the quiz "Watch it" runs were not re-recorded one by one.

## Handoff for the review round (written 8 Dec 2026, after 0.4.1)
State: draft 0.4.1. Default layout = three gratings (Chapman 1995 is a three-grating Mach-Zehnder; Ajit: keep the original). Two slits
= option (geom: 'slits'). engine.js appended only. Node tests pass (engine 25, model, quiz 10 numbers). checks/full.cjs: 107 of 108
on the last full run; the one failure was a race in the test (dots drawn at the last frame against atoms counted now), the test
line is corrected and confirmed by hand (408 dots for 408 atoms after Stop) but the full run was not repeated. Server:
python3 QOntic_Decoherence_Nine/serve.py. Nothing pushed.

Ajit's request of 8 Dec 16:32Z, to do in a new thread, in this order:
1. Review pass in three roles with many screenshots (every view, 2D and 3D, each level, phone): code reviewer (main.js, model.js,
   renderers, tests), expert physicist (what is shown against Chapman 1995 and Kokorowski 2001, every number), student (first screen).
   Write the findings before fixing.
2. Pilot Wave: guidance shown more accurately. Known approximations to state or remove: after the scattering the guiding wave is the
   atom's wave conditional on the photon direction (exact only once the photon is absorbed far away); the laser acts at one plane;
   particles in a bulk run are drawn on 40-step paths. Consider showing the velocity field or the bend of the paths at the laser.
3. Photon and atom: a better picture of the scattering event (absorption from the laser beam, emission in the recorded direction,
   the kick on the wave).
4. Laser at several positions: e.g. preset planes or two runs side by side, so V(d) builds up as the laser is moved.
5. Fringe build-up, 2D and 3D: the pattern forming as atoms collect should be the centre of the picture (accumulating screen,
   smooth histogram, the 3D panel).
6. Collapsible plots: V and D against d (V^2 + D^2 = 1 exists only as the quarter circle; add V(d) and D(d) curves together), open
   at Basic too.
7. Many Worlds: a collapsible branching tree (one branch, split at the laser into the photon-record branches, each splitting again
   at the screen), widths = Born weights, with a short explanation. A rectangle flowchart was rejected before (LESSONS).
8. Controls an expert expects: detector slit width or acceptance (the 1995 recovery of contrast used it), laser on one path or both,
   photon polarisation or pattern, grating open fraction; decide which are worth adding and say why for the rest.
9. Seen in the 0.4.1 screenshot: with the laser on, the pattern on the three-grating stage sits in the upper half (the kicks push one
   way and the view is symmetric about the oven); the lower half of the stage is empty.
10. Next app: recommend one, not C70 (Gas Decoherence covers that apparatus). Earlier agreement in the project chat: the cavity cat
   (Brune et al. 1996).

## Review round, 0.5.0 (8 Dec 2026)
Findings before the fixes: checks/REVIEW.md (code reviewer C1-C11, physicist P1-P12, student S1-S8), screenshots checks/review/before_*.png;
after the fixes checks/review/after_*.png. engine.js unchanged.

Decisions
- Window (item 9): su.view = [-(sep/2 + 4 sigma(T)) - beam/2, max(sep/2 + 4 sigma(T) + kick at G2, 4 sigma_G3 + largest push) + beam/2].
  The oven stays on the middle line of the two paths (they still meet on it at G3 without a photon) but is no longer at half height:
  the push of the absorbed photon is real and drawn to scale. Not chosen: a frame that follows the mean push, which would hide it.
- Pilot Wave (item 2): arrows = engine.velocity(x, t) minus the frame's drift, at points of the packet where |psi|^2 > 5 % of the
  reference. Bulk paths: model.flightGrid (64 equal steps plus z_L/2L and 1/2). Left as stated approximations: the conditional
  wave is used from the laser plane on (exact only once the photon is absorbed far away); the laser has zero width.
- Photon event (item 3): 2D only. The 3D stage keeps shells and beads.
- Laser positions (item 4): a scan in time, not two stages side by side: one stage keeps the wave large, and V(d) fills in on the plot.
- Detector (item 8): a slit on the screen in position (what Chapman's regained contrast used). Model value in the slit:
  V = 2 |int rho exp(-i kg x)| / int rho over the slit, rho the mixture density at the mean speed (model.windowV).
  Not added, with reasons: laser on one path (not the experiment: the beam is far wider than the path distance wherever V > 0);
  emission pattern or polarisation and grating open fraction (both change engine functions or the two-order assumption: a physics
  stage, not interface work); Kokorowski's kappa_d in the many-photon plot (engine.kappaOverK0 takes it; needs a check against the
  paper's figure first).
- Tree (item 7): ribbons whose widths are Born weights (not rectangles joined by arrows, which was rejected before). Twig weights
  inside branch b: (1 + sinc(pi/K) cos(theta_j + phi0 + phase_b)) / K, K = 8 parts of one fringe period. derived.
- D on the plot is sqrt(1 - V^2) with the beam-averaged V. V^2 + D^2 = 1 holds atom by atom; with a 2 % speed spread the plotted D
  differs from the per-atom D by less than 0.01. Not corrected.

Checked (numerical, in the browser unless marked)
- Detector slit a fifth of the screen wide, 5,000 atoms at d = 0.5 lambda: at 20, 50, 80 % of the screen V = 102 +/- 18, 40 +/- 3,
  85 +/- 4 % against the model 101, 42, 84 %; whole screen 18 % (first run by hand; the recorded run is in checks/REPORT.md).
- Scan, 400 atoms a position: 0.1 to 1.75 lambda gave 97, 76, 40, 8, 29, 47, 17, 7, 22, 0, 13 % against 92, 71, 41, 1, 24, 33, 19, 4,
  18, 2, 13 % (one standard error 7 %).
- Node tests: engine 25, model (flight path ends at the landing point on the new grid), quiz numbers: all pass.
- checks/full.cjs, headless Chromium, 17:27 UTC: 123 checks, 0 failed (108 earlier ones, two reworded for the fitted window, and 15 new).
  New: 98 % of 1,000 clicks span the screen with 29 % of the height empty below and 16 % above; stored paths equal an independent
  integration at the laser plane, G2 and G3 (5e-6 um); detector slit at 20, 50, 80 %: 100 +/- 17, 43 +/- 3, 82 +/- 4 % against 102, 42,
  84 % (whole screen 16 %); scan of twelve positions within 1.9 standard errors of the model; guidance velocity equals the slope of
  the guided paths to 0.43 % of the splitting speed at 12 points; tree widths add to 1, contrast inside a branch at least 90 %,
  collected column 14 % against |beta| = 15 %. An intermediate run had one failure, in the test (a folded <details> keeps
  offsetParent in Chromium); the test line was corrected, the app was not changed.
- First screen at Basic (checks/first.cjs), worse than 0.4.1: 1440 x 1000: 181 words and stage 37.5 % of the window (0.4.1: 144 words,
  41.9 %; Gas Decoherence 133 words, 45.6 %); 1280 x 720: 178 words, 27.9 % (Gas 37.3 %). Cause: the screen column widened from 250 to
  300 px, and the presets, the Scan button and the plot title added words.

Open after the review round
- Chapman 1995 still unread (P11); everything quoted from it is second-hand.
- P7, P9, P10 above. C10: the density curve beside the clicks is for the mean speed.
- 3D: no velocity arrows and no in/out/net arrows; the tree is not drawn in 3D.
- Phone: the tree caption is five lines at 390 px; the scan was not watched on a phone.
- The audit stage against the App Standard is still to do (app.json, "Under the hood" dock, help popovers).
- Basic now has 7 controls on the Core tab (was 5): presets and Scan were added, and the first screen moved away from the Gas
  Decoherence reference (numbers above). Ajit to say whether Scan and the presets belong at Basic or at Standard.

## Paper check, 0.6.0 (8 Dec 2026)
Chapman 1995 and arXiv:0905.2405 (Arsenovic, Bozic, Sanz, Davidovic) read in full; PDFs and text in QOntic_Decoherence_Nine/papers/.
The comparison is checks/PAPER_CHECK.md. This closes "Open: read Chapman 1995" above and P9, P10, P11 of the review round.

From the Letter, now on the page: fringes read by scanning the third grating (the app's screen stands in for it); laser 15 um
FWHM along the beam, 1 mm tall, pi pulse, optical pumping about 95 %; speed spread < 4 % rms; laser-off contrast typically 20 %;
collimating slits 85 cm apart, 40 um (10 um for the correlation runs), third grating 50 um wide (10 um slit); best fit of Fig. 2
with 5 % zero-photon and 18 % two-photon atoms; over 60 % of the lost contrast regained at lambda/2.

Decisions (Ajit, 8 Dec: "decide the open questions yourself; keep the Basic first screen clean"):
- Presets and Scan live at Standard. The V and D plot is folded at Basic, open at Standard and Expert, until the user touches it.
- The 1995 fit is a photon-number option (Expert), built from the engine's Gaussian P(n): n-bar 1.152936, sigma 0.488660 gives
  P(0..3) = 0.0500, 0.7695, 0.1799, 0.0006. engine.js was not touched.
- Default speed spread stays 2 %.

Checked: node tests pass (engine 25, model with 8 new paper checks, quiz numbers); full browser run in checks/REPORT.md.

Open after 0.6.0
- Case I, II, III of the correlation experiment as detector presets: needs the collimator's trapezoidal beam profile.
- Kokorowski 2001 PDF unread: kappa_d (P7) and Eq. 8.
- C10: the density curve beside the clicks is for the mean speed. 3D: no velocity or momentum arrows, no tree.
- Phone: tree caption long; scan not watched on a phone.
- The audit stage against the App Standard (app.json, "Under the hood" dock, help popovers).

## Third review, stage 1 (8 Dec 2026, after Ajit's request of 18:26Z)
No app file changed; the version stays 0.6.0. Findings (student S1-S9, code C1-C8, physicist P1-P8) and the design of the fixes:
checks/REVIEW3.md. Screenshots: checks/review3/before_*.png (script checks/review3.cjs, 44 shots, no console error).
Answers already fixed by the review: the incoming wave is a collimated Gaussian beam with its waist at grating 1 (flat wavefront), not a
spherical wave; the gratings keep two orders (assumption 2); the oven is off the middle line because the window was fitted to the one-way
push in 0.5.0, and a frame that also follows the mean push n-bar hbar k0 / m centres it without changing any record (the laser-off axis is
then drawn as a dashed line bending away). Correction to "Third pass": the continuous run sends 120 atoms a second (BULK.rate), not 45.
Next: stage 2 = REVIEW3.md, "Design of the fixes", items 1 to 7, in a new thread. Read first: REVIEW3.md, then model.js, stage2d.js,
main.js; stage3d.js, plots.js and detector.js were not read in stage 1.

## Third review, stage 2: draft 0.7.0 (8 Dec 2026)
All seven items of checks/REVIEW3.md, "Design of the fixes", are done; engine.js untouched; nothing pushed. What changed: CHANGELOG.md, 0.7.0.
Where the new code is: model.frame (su.off, su.offRate, su.offEnd, su.bend, su.rKick), model.LEAD, buildCarpet({ lazy }) with c.step(ms),
model.liveBins / branchCount / historyWeight; main.ensureCarpet (draft, then full size), main.mwPass / mwLive; stage2d.drawStream (paths);
stage3d (axis, flights, label); js/ui/branchtree.js.
Departures from the design, decided here:
- Window half height uses 3.2 sigma (design: 4), so the wave fills more of the stage; all 4,000 test clicks still land inside it.
- No new colour control for the Pilot Wave run: the existing "Sort by photon record" button colours the paths (first screen unchanged).
- Tree: s = 0.42 across (design 0.5) and line width halved per generation, chosen by eye from screenshots.
- The tree counts every atom that passes the laser, also one that scatters no photon (Poisson, 1995 fit): its record is the range "no photon".
Checked (finite checks unless marked): node tests 25 + 106 + 10 pass; checks/plots6.mjs 14 lines pass; checks/full.cjs 146 checks, 0 failed (checks/REPORT.md; the 0.6.0 report is kept as checks/REPORT_0.6.0.md); checks/first.cjs 139 words and 41.8 % stage at Basic, as in 0.6.0; checks/review3.cjs after: 44 shots, no console error.
One threshold of the recorded test was changed: "the stage and the screen change all through the run" now asks for 0.5 % of the pixels per 0.6 s (was 2 %). With the pulses gone a Send-1,000 run changed 1 to 5 %, and the old limit failed for the Orthodox view in 2D and 3D; the motion of the crests is measured in section 14 (16 % of the stage pixels in 0.43 s).
The checks take a port: PS_PORT=8766 node checks/full.cjs with python3 serve.py 8766 (the server on 8765 dropped during the first full run).
Measured: wave build 67 to 89 ms at draft size for the mixture of nine records (0.6.0: 241 ms at 820 x 640), frame 2.5 to 3 ms in 2D
at 728 x 718, 5.9 ms at device pixel ratio 2 (1456 x 924); a guided path costs 0.5 ms per atom.
Open:
- Not examined by eye among the 44 "after" shots: light theme, phone, two slits, laser off, the three first screens, plots_full.
  Examined: run_2d of each view, one_orthodox_0.2, one_pilot_0.5, 3D Orthodox run, 3D Pilot run and one atom.
- 3D: the stage fills about 60 % of the canvas in the wide camera, as before; the photon bubble is still a faint disc.
- The count on the tree changes 120 times a second in a run; it may read better updated a few times a second.
- P5 of the review stands: with V = 15 % the mixture drawn under the Pilot Wave paths has almost no fringes; sorting or the laser off shows the guidance.
- Audit stage (App Standard) not started.

## Wave drawing, draft 0.7.1 (8 Dec 2026, after Ajit's message of 19:29Z)
Request: the wave, above all the incoming one, did not read as a wave. Reasoning, findings and decisions: checks/REVIEW4.md. What changed: CHANGELOG.md, 0.7.1.
engine.js untouched; nothing pushed; no number on the page changed (V, clicks, plots as in 0.7.0).
Conventions now in the picture, all stated in the note under the stage (Standard and Expert):
- behind the laser the bright lines are the wavefronts of the two beams of the wave for a photon of average push; the brightness is the mixture;
- each distance along the beam is brightened so that the spreading wave stays visible;
- crests are in the frame of the stage and at right angles to the rays.
Checked: node tests 25 + 114 + 10 pass; checks/full.cjs 155 checks, 0 failed (section 15 and sheet_13_new_in_0_7_1.png are new); checks/first.cjs
139 words and 41.8 % stage at Basic, unchanged; checks/review3.cjs v071: 44 shots, no console error. Examined by eye: sheet_13 (eight views).
Measured: crest spacing 12.7 px at 1440 x 1000 (was 7); crest against trough 3.8 to 4.5 from the oven to the screen; 2D frame 9 ms at device pixel ratio 2.
Open:
- The note under the stage is now four lines long at Standard.
- Wider wavefronts as in the Double Slit app (about 25 px) are not possible without drawing only every second or third wavefront (REVIEW4, E6).
- The Basic level does not show the note, so a Basic viewer is not told the two conventions.
- Many Worlds: the coloured beams use the same crest convention; not looked at closely.

## Curved fronts and motion, draft 0.7.2 (8 Dec 2026, after Ajit's message of 21:45Z)
Request: "It is not looking like a moving wave. Maybe a colour choice. After going through the slits it should give a spherical kind of
wavefront, and that is not there: it looks like a flat plane wave all the time." Review and reasoning: checks/REVIEW5.md.
- Cause: the coherent cell (0.4 um) covers two grating periods and stays collimated (phase lag 0.32 rad at grating 2 at two widths
  from the axis), and the engine keeps two orders, so the model's wave has flat fronts behind a grating. That is the correct far field.
- Done: Huygens wavelets as a labelled construction (model.wavelets, waveletRadii; stage2d.drawWavelets; stage3d arcs), two colours for
  crest and trough (palette crest, trough, wavelet), crest speed = drawn atom speed, leading edge of a run (model.envelopeAt, f.front),
  bars moved to between the engine's openings. engine.js untouched (md5 dc013dfe861887a9fa9ce202ce0eac6f before and after).
- The wavelets have the wavenumber hypot(k_disp, kT) of the drawn beams, not k_disp: the 0.7.1 phase convention gives every beam the
  wavenumber k_disp along the axis, so a beam's crests are closer along its ray than the incoming crests.
- Not done: a narrower coherent cell (candidate 2; 0.15 um would give 0.85 rad at grating 2 and light one opening) and two slits as
  the opening layout (candidate 4).
- Open for Ajit: (a) extend the engine with more diffraction orders, or keep the arcs as a construction; (b) the arcs are explained in
  the note under the stage, shown from Standard, and on the Physics page, not at Basic; (c) every third opening is drawn.
- Tests: node 25 + 122 + 10; recorded browser test in checks/REPORT.md (section 16 is new: 13 checks; sheet_14_new_in_0_7_2.png).

## Stage 1 of the Dev plan: template gate, draft 0.7.3 (11 Dec 2026)
Plan: AUDIT_photon-scattering_2026-12-11/OPUS_PHOTON_SCATTERING_PLAN_2026-12-11.md (five stages, a stop after each). engine.js untouched
(md5 dc013dfe861887a9fa9ce202ce0eac6f, the same as 0.7.2).
- app.json: id photon-scattering, module measurement; the fields of gas-decoherence, and "paper" as in cavity-cat.
- Share link: main.js, the table LINK, read and written from one place. A value from a link goes through its own control, which applies
  its limits and step. d is carried as asked for (raw.d), not as limited by the geometry. A new control that is a parameter needs a row in LINK;
  the case "every control of the Core and Advanced tabs moved" in checks/probes.cjs fails without it.
- Restore needed no change: it already gave the first-visit state from Expert.
- Error found by the probes, present in 0.7.2: su.grid is made by the first flightPath of a run, and a frame drawn before that threw in
  Stage2D.drawStream (2D, Pilot Wave). Guarded there; stage3d reads the grid inside the loop over atoms and is not affected.
- serve.py resets a connection now and then (1 of 60 loads), which leaves a module missing and the page empty. checks/lib.cjs loads once
  more in that case only. Cause not confirmed; likely the short connection queue of Python's http.server. serve.py is outside the app folder and was not changed.

## Stage 2 of the Dev plan: first screen, levels, phone, draft 0.8.0 (11 Dec 2026)
engine.js untouched (md5 dc013dfe861887a9fa9ce202ce0eac6f).
Measured with run_check.cjs, this app and Gas Decoherence in one run (headless Chromium):
first screen 122 words (Gas 133); level Basic, measured in Many Worlds, 138 (Gas 138); stage 44.4 % at 1440 x 1000 (Gas 45.6) and
35.7 % at 1280 x 720 (Gas 37.3); Standard 36 controls, Expert 37; phone: Start and the view switch end at 767 of 844 px.
- main.look(): between runs the stage is drawn as in a run; idleWave() moves the crests before the first Start and after Reset only.
- A run still sets out from the oven with its leading edge (LESSONS, 8 Dec), so at Start the wave clears and fills the stage again.
- The strip under the stage has a fixed height (--strip-h) so that no text can shrink the stage.
- Phone: placeStrip() moves the tree and the fringe plot behind the controls; #stage itself stays whole, the expand and record
  buttons work on it.

Every control, its tab and the lowest level that shows it (Start/Stop, Reset, Speed, View and Level are shared and always shown):

| control | tab | from level |
|---|---|---|
| Path separation at the laser | core | basic |
| Laser at (four presets) | core | standard |
| Laser on | core | basic |
| Photons per atom | core | standard |
| Particles | core | standard |
| Follow one atom | core | basic |
| How many atoms to send | core | expert |
| Send 1,000 atoms | core | basic |
| Scan the laser along the beam | core | standard |
| Sort by photon record | core | basic |
| Line the groups up | core | basic |
| Layout | advanced | standard |
| Slit distance (grating period) | advanced | standard |
| Atom speed (wavelength) | advanced | standard |
| Speed spread (rms) | advanced | expert |
| Random seed | advanced | expert |
| Photon number | advanced | expert |
| Mean photons n̄ | advanced | expert |
| Spread σ of n | advanced | expert |
| Photon wavelength | advanced | expert |
| Beam width at G1 | advanced | expert |
| Branch resolution | advanced | expert |
| Scale | advanced | expert |
| Detector slit: count only atoms that land inside it | advanced | expert |
| Slit position | advanced | expert |
| Slit width | advanced | expert |
| Stage | display | basic |
| Camera | display | basic |
| Crests of the wave | display | basic |
| Huygens construction (not the computed wave) | display | basic |
| Velocity arrows of the guiding wave | display | basic |
| Wave brightness | display | basic |
| Paths drawn | display | basic |
| Fringe plot bins | display | expert |

## Stage 3 of the Dev plan: the detectors, draft 0.9.0 (11 Dec 2026)
- Both Open items of the physics stage are closed (Chapman read 8 Dec; Kokorowski read 11 Dec, LaTeX source of arXiv:quant-ph/0009044).
- engine.visibilityAccepted: a Gaussian acceptance in the push is a convolution of beta_total in d; engine.betaThrough: any acceptance, by a sum over
  the push. They agree to 2e-5 (tests/engine.test.mjs, 4b).
- The plan asked for the fitted constants of 2001 within the paper's errors. Not met, and not tuned: see checks/PAPER_CHECK.md. The app agrees with
  the paper's calculated constants.
- Cases I to III (model.CASES, COLLIMATOR, caseAcceptance, caseVof): three routes to V in the slit agree, acceptance in the push, density on the
  screen, atoms (tests/model.test.mjs, last block). They need the lab scale.
- The seven copies of the wave drawn for the wide beam are equal in weight, the beam itself is a trapezoid: the picture only.

## Audit of 0.9.1 and draft 0.9.2 (11 Dec 2026)
An agent that had not made the changes audited 0.9.1. It recomputed case I to III, kappa' and the 1995 fit with its own script and found the page's numbers.
Two blocking items in the app, both mended in 0.9.2: the phone at Standard and Expert in Many Worlds, and the module's primary app (modules/measurement.json of
qontic-dev: "Quantum Measurement", start with mach-zehnder-atom-simulation). The faults it found in the text and controls of 0.9.0 are mended too. The others are in STATE.md.

## Four statements in the text, draft 0.9.3 (11 Dec 2026, Ajit: "Correct them")
Shift on the screen by a push dk: 2 kappa dk (2T - tL). derived; two slits at d = lambda/2: dk = 2 k0 gives exactly one fringe period at any setting.
Three gratings, default settings: 10.4 periods (2.07 um) for the mean push k0, 20.7 (4.15 um) for 2 k0. numerical.
Returns of V for one photon: 0.194 at 1.21 lambda and 0.138 at 1.72 lambda for one speed; 0.190 and 0.131 at 1.2 and 1.7 lambda on the page (default spread of speeds).

## V on the plot it belongs to, draft 0.9.4 (11 Dec 2026, Ajit: "Fix the label")
V is the visibility of the whole screen folded onto the fringe period (or of the slit). The strip beside the screen has local fringes of 0.64 to 0.92 (audit of 0.9.1),
because the narrow teaching beam lets the landing place sort the pushes. So V is written on the folded plot only. Keep it there.

## The first screen, draft 0.10.0 (11 Dec 2026, Stage 1 of the next round)
Ajit's decision: the beam stays 1.2 um wide and the overlaid plot becomes the larger one. A beam of 5 um makes the screen itself go flat but pales the wave and merges the two paths.
Layout: the caption or the tree keeps 600 px (630 from Standard, for the count of branches), the plot takes the rest up to 560 px (css, --cap-w).
The dashed curve is 1 + V0 cos(kg x + phi0), V0 = su.norm; not drawn while the atoms are sorted or lined up. It is drawn over the bars, because behind them only specks showed.
Tree: only the children that leave are drawn behind a mask at the strip's edge (branchtree.js, draw). The recorded child and its subtree stay within 8 px of the edge during the move.

## The data of 1995, draft 0.11.0 (11 Dec 2026, Stage 2 of the next round)
Points of Fig. 2, upper panel: how they were read is in js/data/chapman1995_fig2.js and checks/PAPER_CHECK.md. Seven points with d < 0 are in the file and not drawn.
The dashed curve uses the page's default speed spread of 2 %; the paper says the averaging over speeds is minimal. With one speed: 1.06 error bars.
The lower panel of the figure (phase) was not read.
Not changed: the line in front of the 3D screen still has 96 steps, so its peaks are uneven, as those of the 2D strip were before 0.10.0.

## The guided run, draft 0.12.0 (11 Dec 2026, Stage 3 of the next round)
js/ui/guide.js holds the steps and their lines; main.js gives it the page (save, restore, set, view, sort, send, facts). A new setting that a student can change must be in
S.raw, S.det, S.kd or the LINK table, or the run will not put it back. The run uses the apparatus of the first visit with the student's own seed.
The order in which atoms reach the screen depends on the frames; the records do not. Compare landings by atom number, not by arrival.
The link in the address bar keeps the student's own settings while the run is on.

## The key and the fast slider, draft 0.13.0 (11 Dec 2026, Ajit: "Fix both")
Profile of a 3 s drag (Chromium, 0.12.1): 1.27 s building the stage, 0.64 s the density on the screen, almost all in engine.fieldColumn, once per range of the photon record.
Derived: with A, B the packets of the unpushed wave, the density for a push dK is |A|^2 + |B|^2 + 2 Re(A B* e^{i phi}) at x - s, s = 2 kappa dK (t - tL),
phi = 0 before grating 2 and 2 kg s(T) behind it. Cubic interpolation between rows, on rows r times finer where kg dx is above 0.8 (stage) or 0.2 (numbers).
MIX.fast = false gives the old route; tests/model.test.mjs compares the two in nine settings.
Frame rates measured headless: Chromium's software renderer holds it near 16 frames a second whatever the app does; with --use-angle=metal --enable-gpu it uses the
graphics card as a real browser does. Firefox is now limited by its JavaScript (about 40 ms a frame).
