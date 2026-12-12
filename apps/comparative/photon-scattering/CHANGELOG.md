# Changelog

## 0.14.1 (2026-12-11), draft: three small items left from the audit of 0.12.0
engine.js as in 0.9.0; no number on the page changes.
- Pilot Wave: the whole guided path is drawn for at most one atom per 2,400 square pixels of stage, chosen by atom number so
  that no path flickers (on the phone about 50 of some 300 in flight, at 1440x1000 about half); every atom keeps its bright last
  tenth and its dot. The crowded mesh of paths on the phone and in the light theme is gone.
- 3D: the model curve along the screen is sampled at 384 points in place of 96 (four per column of atoms, in atoms per column),
  so the fringes are curves, not spikes; the columns of the atoms stand around it.
- The caption under the stage stands level with the middle of the plot beside it, not at the top of an empty strip.
- checks/full.cjs section 25.

## 0.14.0 (2026-12-11), draft: the remaining findings of the audit of 0.12.0 (items 4, 5, 7, 9, 10, 11)
engine.js as in 0.9.0; no number on the page changes.
- Quiz (item 4): the first question opened saves the student's setting, view and atoms, as the guided run does (one shared
  saveState/restoreState in main.js). Back on the simulation a button "Back to your setting before the quiz" puts them back;
  it goes away when used or on Reset. Opening the quiz during the guided run ends the run first, so the student's own setting is saved.
- Colour-blind (item 5), tests/palette.test.mjs, Machado 2009 deuteranopia and protanopia, CIE76:
  six sort groups, least difference over all pairs 14.1 / 13.2 (deuteranopes, dark / light) -> 46.8 / 44.5 for normal,
  deuteranope and protanope vision. Many Worlds branches: a ramp from blue to yellow (light theme navy to ochre) whose
  lightness rises from the first branch to the last; neighbours among ten branches 6.5 / 6.7 -> 10.6 / 7.7, four branches 35.7 / 24.9.
  The colours of the branches are kept per count (they were rebuilt for every atom in flight).
- Lab scale (item 7): the reason for the plain band ("one fringe is 0.7 pixels here, too fine to draw") stands under the stage
  in a 1995 case; hidden at teaching scale, so the Basic first screen does not change.
- Fig. 2 plot (item 9): the model at the page's settings is dashed and the paper's fit solid, as in the paper; caption rewritten.
- Label (item 10): "Detector acceptance κ<sub>d</sub>" in place of "κ_d".
- Quiz text (item 11): no own-run V under the Many Worlds question; question 5 speaks of the overlaid fringes.
- Not changed: crowded Pilot Wave paths on the phone, the curve in front of the 3D screen, the strip under the caption at Basic.
- checks/full.cjs section 24 (quiz back, Reset, lab note, label, caption); tests/palette.test.mjs with a control that the 0.13.0 colours fail.

## 0.13.0 (2026-12-11), draft: the key of the dashed curve, a fast slider (audit of 0.12.0, findings 1 and 2)
engine.js as in 0.9.0; no number on the page changes by more than 1e-5.
- The dashed curve in the plot "Fringes overlaid" carries the label "laser off" beside a crest, clear of the atoms' V.
- Dragging the path separation, 1440x1000, frames a second (0.12.1 -> 0.13.0, same machine): Chromium with its graphics path 10-11 -> 49-59, WebKit 15-17 -> 57-59,
  Firefox 6 -> 22-25. Three changes:
  1. The mixture over photon records is built from one wave: a push moves the wave sideways and grating 2 adds a known phase between the two
     packets, so each record's density is a shifted copy of the packets of the unpushed wave (derived; model.mixtureColumn). Two evaluations of the
     wave per column in the place of about twenty. Agrees with the wave of every record to 1e-5 on the screen and 3e-3 on the stage (tests/model.test.mjs).
  2. While a setting is dragged the stage is drawn from a smaller draft (320 x 300); the full picture follows when it rests.
  3. The stage keeps its off-screen canvas while the size stays.
- Tests: tests/model.test.mjs (nine settings), section 23 of checks/full.cjs.

## 0.12.1 (2026-12-11), draft: two faults of the guided run (audit of 0.12.0, AUDIT_photon-scattering_2026-12-11/after_0.12.0/AUDIT.md)
engine.js as in 0.9.0.
- "Leave" stopped a continuous run that was going before. It goes on now; the atoms that were in flight have landed, as with every other change during a run.
- The share link copied during the guided run carried the setting of the run. It carries the student's own.
- checks/REPORT.md names the version it tested.

## 0.12.0 (2026-12-11), draft: the guided run (next_round/PLAN_NEXT_ROUND_2026-12-11.md, Stage 3)
engine.js as in 0.9.0.
- "Guided run" (Basic, in the place of "Follow one atom", which is now at Standard): five steps on the simulation itself, one line each. Laser off; laser on at 0.5 lambda;
  the clicks sorted by photon record and lined up; laser at 0.1 lambda; the same 500 clicks in the three views. Pause, Next, Leave.
- Every number in its lines is read from the atoms on the screen. "The same clicks" is said only after the landing points have been compared atom by atom.
- "Leave", or any other control, puts back every setting, the view, the sorting and the atoms that were on the screen. Start and Stop go on and pause.
  With "reduce motion" the next step waits for Next. On the phone the plot of the overlaid fringes stands under the line during the run.
- Quiz: back from "Watch it", the explanation adds the visibility of the student's own atoms with its error, if the page still has the setting of the question.
- Tests: section 22 of checks/full.cjs.

## 0.11.0 (2026-12-11), draft: the data of 1995 (next_round/PLAN_NEXT_ROUND_2026-12-11.md, Stage 2)
engine.js as in 0.9.0.
- The plot "Fringes left against path separation" (Standard) shows the 84 measured points of Fig. 2 of the 1995 paper between 0 and 2 lambda, with the paper's error bars, and
  dashed the photon numbers fitted there (5 % none, 77 % one, 18 % two). The points are read from the figure, each twice (js/data/chapman1995_fig2.js).
  They lie 1.03 error bars (rms) from that curve and 2.10 from the curve for one photon. Nothing was fitted here.
- That plot shows V alone; V with D stands in the card under the controls, as before. With two slits the points are not drawn: it is another apparatus.
- Lab scale: the note says why no wavefronts are drawn (one fringe is 1.8 pixels there).
- 3D: the labels of grating 1 and of the laser no longer lie on the laser line; from above, "grating 3 · screen" is no longer cut.
- Tests: tests/paper-data.test.mjs, section 21 of checks/full.cjs.

## 0.10.0 (2026-12-11), draft: the first screen answers its question (next_round/PLAN_NEXT_ROUND_2026-12-11.md, Stage 1)
engine.js as in 0.9.0; no number changes.
- The plot of the overlaid fringes takes the empty strip under the stage: 468 px wide at 1440x1000 and 308 at 1280x720 (it was 240), one width in the three views.
- In that plot a dashed curve: the same setting with the laser off. The gap to the model curve is what the photons took away. Explained in the tooltip and the Physics tab.
  The atoms' V stands beside the heading where there is room.
- The density curve beside the screen has one point per device pixel (it had one per 3 px, so its peaks were triangles of uneven height).
- Many Worlds tree: the branches that leave fade out before the edge of the strip. In 0.9.4 they were cut off in 138 of 216 pictures of its moves, now in none.
- Two words fewer on the first screen: "Fringes overlaid", "Fringes V and path knowledge D".

## 0.9.4 (2026-12-11), draft: what V = 15 % measures (audit of 0.9.1, finding 6)
engine.js as in 0.9.0; no number changes.
- "model V = 15 %" stood above the screen, beside about 20 strong fringes. It now stands on the plot it belongs to, as "All fringes overlaid: V = 15 %";
  the value of the atoms, with its error, is inside that plot. With a detector slit "Slit, fringes overlaid", after lining up "Groups lined up: V = 95 %"
  (the line gave the model without lining up there). The plot's tooltip says why overlaid fringes fill each other's gaps.
- The same plot: room above the crests, so the line with the atoms' V no longer covers them; the word "atoms" on the axis keeps its style during a run.
- Basic and Physics text: the plot adds the clicks onto three fringes, as drawn (it said one).

## 0.9.3 (2026-12-11), draft: four statements in the text (audit of 0.9.1, findings 4, 5, 8 and 15)
engine.js as in 0.9.0; text only, no number or picture of the simulation changes.
- Quiz, Pilot Wave: the push adds the same sideways velocity at every position (it said one phase factor, the same everywhere).
- Quiz and Basic text: after 0.67 lambda the fringes return again, 19 % near 1.2 and 13 % near 1.7 lambda (it said they fade for good).
- Physics, Sorting: the shift by one photon at d = lambda/2 for each layout: about 10 fringe periods on average and 21 at most with three
  gratings at the default settings, half a period and one with two slits (it gave the two-slit number for both).
- Physics: guided paths stored at about 100 points (it said 64); the brightening along the beam as the code does it.
- Tests: the two returns in quiz-numbers, the shifts and the number of points in model.test.

## 0.9.2 (2026-12-11), draft: what the audit of 0.9.1 found (AUDIT_photon-scattering_2026-12-11/after_0.9.1/AUDIT.md)
engine.js as in 0.9.0.
- Phone, Many Worlds, Standard and Expert: the page was 144 px too wide and the count of branches off the screen. The count now stands under the tree.
- Rationale: the module (Quantum Measurement) and its primary app (Mach-Zehnder) named, as Part 1 of the standard asks.
- 1995 cases: one value of V in the text, the plot and above the screen (case I: 70 %; it said 69 % above the screen); the beam width control
  rests while a case is on; the page states the reading error of the slit's place, the assumed cell, and that the arrow of case II reads 31 um.
- A slit at the teaching scale: 97, 39 and 89 % by its place, instead of "nearly all".
- "Bold line" for the recorded history, which is black in the light theme. Where to set d to see the detector acceptance.

## 0.9.1 (2026-12-11), draft: the picture (audit of 11 Dec 2026, "Not checked"; checks/review6/)
engine.js as in 0.9.0; no number on the page changes.
- The stopped state, the labels and the Pilot Wave paths in front of grating 1 were mended with the layout in 0.8.0; this version adds
  the pictures before and after, and the wide beam of the 1995 slits drawn as one beam (seven copies of the wave) in 2D and 3D.
- 3D: the label of the beam axis stands beside the sheet instead of in the wave.

## 0.9.0 (2026-12-11), draft: the detectors of 1995 and 2001 (audit of 11 Dec 2026, items 8 to 10; checks/PAPER_CHECK.md, last section)
engine.js: visibilityAccepted and betaThrough added at the end, and an optional collimated beam in makeRecord. The records of the
default page and of five other settings are identical to 0.7.2 (1,800 atoms compared).
- "1995 detector slit" (Advanced, Expert): cases I, II and III of the second part of the 1995 experiment. Each switches to the lab scale and
  to the beam of the two 10 um slits, because the narrow teaching beam wins back nearly all the visibility. The plot of V shows the curve in the slit.
  Case I regains 64 % of what is lost at d = lambda/2 (the paper: over 60 %), with nothing fitted.
- "Detector acceptance" (Advanced, Expert): the acceptance kappa_d of the 2001 detector in the plot "Many photons".
  The decay constants come out as 1.88 and 2.54 k0: the paper's calculated 1.8(1) and 2.5(1), not its fitted 1.71(5) and 2.39(5).
- Rationale: "What the experiment decides". The three views give the same clicks, so it does not decide between them.
- The line under the stage compares atoms counted in a detector slit with the model for that slit (it gave the model for all atoms).
- The beam speed goes up to 3200 m/s (case III).

## 0.8.0 (2026-12-11), draft: first screen, levels, phone (audit of 11 Dec 2026, items 3 to 7; App Standard Part 5)
engine.js unchanged; no number on the page changes.
- The page opens with the wave moving and no atoms. Atoms leave the oven after Start, the one green button; "Send 1,000 atoms" is now
  an ordinary button. With "reduce motion" set in the system the wave stands still too.
- Between runs the stage shows the wave of a run. Before, when 1,000 counted atoms had landed, the wave lost its crests and colour.
- One sentence per view under the stage. What was said there about the setting moved to the Physics tab ("What is stretched on the
  stage", "Three views") and, with its numbers, to the Display tab.
- The stage has the same size in the three views. The Many Worlds tree stands in the strip under it; the count of branches is shown
  from Standard; the weights of one atom's branches moved to the plots column.
- Huygens arcs off by default (Display tab); when on, the stage says "Huygens construction (not the computed wave)".
- Phone: Start, the view switch and the level are on the first screen; the tree and the fringe plot follow the controls.
- Expert only: number of atoms to send, speed spread, random seed, plot bins.
- Labels stand clear of the wave: "Na oven", d with a line down to the paths, the beam axis in the key under the plot. In Pilot Wave the
  paths are drawn from grating 1 on; in front of it they are straight and lay on top of each other.
- Physics tab corrected: the crests move at the drawn speed of the atoms (since 0.7.2), not at half of it.
- Tests: checks/full.cjs section 18.

## 0.7.3 (2026-12-11), draft: template gate (audit of 11 Dec 2026, items 1, 11, 12; App Standard Part 2)
engine.js unchanged; no number on the page changes.
- app.json and README.md written: the site needs the first to list the app, and a reviewer opens the second first.
- Share link carries every parameter. 0.7.2 left out speed, speed spread, grating period, photon wavelength, beam width, branch
  resolution, the Poisson and Gaussian photon numbers and the detector slit, so a shared page opened with other numbers than the
  sender saw. It now also says "level=basic": a browser that remembered Expert opened a Basic link at Expert. Links of 0.7.2
  still work. The Display tab, the speed of the animation and "Sort" are appearance and are not carried.
- "Stripes" is now "fringes" and "contrast" is "visibility" in all visible text, as on the rest of the site; the Physics tab
  says once that the 1995 paper's word is "contrast".
- Fixed: moving a slider during a Pilot Wave run in 2D could throw for one frame, before the first atom of the new run had left.
- Tests: checks/probes.cjs (Restore from Expert, share link, change during a run), run by checks/full.cjs as section 17.

## 0.7.2 (2026-12-08), draft: curved fronts behind the gratings, two colours, a wave that sets out (checks/REVIEW5.md)
engine.js unchanged; no number on the page changes. Only the picture of the wave.
- Huygens wavelets behind grating 1 and grating 2: thin arcs about the openings, one a wavelength, fading over 6.5 wavelengths,
  in 2D and on the sheet in 3D. Each leaves with the strength and phase of the wave at its opening and has the wavenumber of the
  drawn beams, so the crests of the beams are the envelope of the arcs. A construction: the engine still keeps two beams.
  Drawn from every third opening at the default settings; not drawn with two slits or at lab scale. Display tab: a checkbox.
- Two colours across a wavelength: near-white crest, blue trough, both above the ground (light theme: dark crest, pale trough).
  Branch colours of Many Worlds are lightened at the crest and darkened at the trough.
- The crests travel at the drawn speed of a followed atom (twice the speed of 0.7.1).
- A run begins with the front of the beam leaving the oven and crossing the stage at the speed of the run's atoms.
- The bars of the gratings stand between the openings of the engine (laboratory x = m dg); in 0.7.1 they stood on them.
- Note under the stage and Physics page: one sentence each on the arcs.

## 0.7.1 (2026-12-08), draft: the wave drawn as wavefronts (checks/REVIEW4.md)
engine.js unchanged; no number on the page changes. Only the picture of the wave.
- Brightness = density x a crest curve of the phase (narrow bright wavefront on a dim beam), in 2D and 3D. The incoming beam shows
  flat wavefronts over 0.22 of the flight (was a saturated block over 0.18).
- Behind the laser the bright lines are the wavefronts of the two beams of the wave for a photon of average push, and the
  brightness is the mixture over all photon directions (0.7.0 added the crests of all photon records, which cancel). The note
  under the stage says so.
- The crests are computed in the frame of the stage (Galilean boost), stand at right angles to the rays (27.7 against 28.5 deg)
  and cross the laser plane unbroken. Crest spacing 12.7 px at 1440 x 1000 (was 7).
- Each distance along the beam is brightened by (reference / largest density)^0.85, so the wave is as bright at the screen as at
  the oven. Said in the note.
- Copies of the wave across the beam are two grating periods apart (one period put the crests of a beam in antiphase).
- Tests: tests/model.test.mjs, 8 new lines; checks/full.cjs section 15, 9 checks, and sheet_13.

## 0.7.0 (2026-12-08), draft: third review, the fixes (checks/REVIEW3.md, items 1 to 7)
engine.js unchanged. Findings and design: checks/REVIEW3.md. Screenshots before and after: checks/review3/before_*.png, after_*.png.
- The oven is on the middle line. The stage is drawn in a frame that follows the middle of the two paths and, behind the laser,
  the mean push of the photons: display x = x - off(z), off(z) = shear max(z, 0) + 2 kappa n-bar k0 max(t - tL, 0) (model.frame).
  The window is symmetric about the oven. The line the beam keeps with the laser off is drawn dashed and labelled, in 2D and 3D,
  and the note under the stage says "The view follows the pushed beam". No record, fringe phase or V depends on the frame
  (V at five d equals 0.6.0 to the last digit). Screen strip, detector slit, density curve and the 3D stage use the same frame.
- Orthodox wave: a steady beam from the oven to the screen (the pulses along the beam are gone), crests at 0.55 of the brightness
  (was 0.4), glow blur(3px) at 0.2 (was 6px at 0.5), the incoming beam drawn over 0.18 of the flight (was 0.1). The wave is built
  first at a draft size (about 70 ms) and, 200 ms after the last change, at the size of the canvas in device pixels (up to
  2.2 million points, 9 ms of columns per frame; the 820 x 640 cap is gone). The legend of the photon event has no box and sits in
  the corner in front of grating 1. The note names the incoming wave and the beams drawn.
- 3D: the same steady beam and crest weights; glow strength 0.4 (was 1); the photon shell is a thin bubble (opacity 0.006 to 0.3 at
  the rim, was 0.03 to 0.58); labels are as wide as their text (grating 2 was cut); the scene is kept when only the resolution
  of the wave changes.
- Pilot Wave run: every atom in flight is drawn with its whole guided path from the oven (98 nodes with the laser plane and
  grating 2 exact; the last tenth of the flight brighter), in 2D and on the floor of the 3D stage. "Sort by photon record" colours
  the paths behind the laser by their range of fringe shift. One atom: every node of the 30 paths is drawn, and the dots are
  kept inside the drawn packet (unit Gaussian cut at 1.6). Path tolerance 1e-7 (ends within 3e-4 um of the click; was 6e-3).
- Many Worlds: new panel "Branching tree, live" (js/ui/branchtree.js), open in this view and collapsible. One line at the start;
  each atom that passes the laser adds a generation of M children (M = the ranges of the photon record told apart), placed by
  cumulative Born weight, line width as the square root of the weight. At the depth G with M^G <= 6000 the view moves into the
  recorded child (self-similar picture), about four generations a second in a run. The recorded history is the white line.
  Counter: M^n branches for the n atoms past the laser, exact to a million and as a power of ten beyond, with the resolution M,
  the weight of the recorded history (product of the Born weights, as a power of ten) and "All the weights together are 100 %".
  Laser off: one branch. Reset clears it. The ribbon picture of 0.5.0 is the second panel, "Weights of one atom's branches", closed.
- Plots checked by a second route (checks/plots6.mjs): P(n), the density curve beside the clicks in the new frame, the folded
  histogram, V against n-bar. Two captions corrected: the dashed many-photon curve follows the line only for d well below a
  wavelength (at d = 0.5 lambda and n-bar = 2 it gives 1e-6 against 0.18); the atoms' dot on the duality plot has its D computed
  from its V.
- Tests: tests/model.test.mjs has 16 new lines (frame, lazy build, branch count); checks/full.cjs has section 14 (18 checks).
- First screen at Basic (checks/first.cjs, 1440 x 1000): 139 words and 41.8 % stage, as in 0.6.0.

## 0.6.0 (2026-12-08), draft: checked against the 1995 Letter and arXiv:0905.2405
Both papers were read in full; the comparison, number by number, is in checks/PAPER_CHECK.md.
- First screen at Basic cut back: laser presets and "Scan the laser" moved to Standard; the V and D plot is folded at Basic and
  open above it; the stage question is one sentence; screen strip 260 px (was 300), folded plot 150 px (was 172). By
  checks/first.cjs at 1440 x 1000: 139 words and 41.8 % stage (0.5.0: 181 and 37.5 %; Gas Decoherence: 133 and 45.6 %).
- New Expert option "Photon number: 1995 fit": 5 % of the atoms scatter no photon and 18 % two, the best fit of Fig. 2 of the
  Letter (model.CHAPMAN_FIT, through the engine's Gaussian P(n); engine.js unchanged). The fringes then never vanish (2.5 % at
  0.417 lambda) and the first return is 29.8 % at 0.641 lambda.
- New plot "Fringe shift against path separation" (Standard): the phase of the pattern, 2 pi d / lambda with a jump of pi at
  each zero, with the runs as dots (lower panel of Fig. 2 of the Letter). Each run now stores its shift.
- Physics page corrected from the Letter: the fringes were read by sliding the third grating and counting transmitted atoms, and
  the app's screen stands in for it; how one photon per atom was ensured (15 um focus, pi pulse, closed transition); speed spread
  under 4 % rms; laser-off contrast typically 20 %; the regained contrast in numbers (10 um slits, deflections 0 to 55 um, about
  0.6 at lambda/2); the relative contrast does not depend on the open fraction of the gratings; sources corrected.
- Tests: engine beta equals Eq. (29) of arXiv:0905.2405 to 9e-15; the 1995 fit weights; the fringe shift; the lab numbers quoted
  on the page (tests/model.test.mjs). checks/full.cjs: first-screen check, presets and scan at Standard, new section 13.
- URL: photons=fit1995 opens the 1995 fit at Expert.

## 0.5.0 (2026-12-08), draft: review round
Findings of the review in three roles are in checks/REVIEW.md (written before the fixes), screenshots in checks/review/.
- Stage window fitted to the beam. The photon kick is never negative, so with the laser on the wave and the clicks sat in the upper
  half of a window that was mirrored about the oven. The window now runs from the unpushed lower path to the largest push.
- Pilot Wave: velocity arrows of the guiding wave on the stage (one atom followed; Display tab, "Velocity arrows"), from
  engine.velocity in the frame of the stage. Paths of a run are stored on 65 nodes that include the laser plane and the second
  grating, so both bends are drawn where they happen (were 40 equal steps). The view's line and the Physics page state what the
  guiding wave is behind the laser and that the laser acts at one plane.
- Photon event: the emitted photon is a short wave train in its recorded direction, and three arrows give the momentum along the
  laser in units of hbar k0: in (+1, absorbed from the laser), out (-u, recoil of the emitted photon), net (1 - u, what the wave gets).
- Laser positions: preset buttons (0.1, 0.44, 0.67, 1.5 lambda) and "Scan the laser along the beam" (twelve positions, 400 atoms at
  each); every position already measured is marked on the stage with its V.
- Fringe build-up: the screen is a wide plate on which each click adds light (newest clicks bright), the folded plot is larger and
  carries V of the atoms; in 3D the screen is taller, faces the camera, and a line shows the predicted counts the columns grow toward.
- Plot of V and D against d, collapsible, at every level (was V only, Basic only). Curves from the same speed average as the quoted V.
- Many Worlds: collapsible branching tree (one branch; at the laser by photon record; at the screen by landing place; the last
  column gathers each landing place from all branches). Every width is a Born weight.
- Expert: detector slit (position, width) that counts only atoms landing inside it, with the model value from the density inside it.
- Fixed: folded-plot title cut off; 3D labels hidden behind the screen and the laser; aria-label of the 2D stage in the grating layout.
- engine.js unchanged. Tests: node tests pass; checks/full.cjs has a new section 12 (see checks/REPORT.md).

## 0.4.1 (2026-12-08), draft
- The three-grating interferometer of the 1995 experiment is the default layout again (Ajit: keep the original experiment as it was).
  Two slits is the option "Layout: Two slits (simplified)" (?geom=slits). The line above the stage says what the three gratings do.
- Physics page: the three-grating model first, the two-slit layout as its own section. Quiz intro back to three gratings.

## 0.4.0 (2026-12-08), draft
- The default stage is two slits and a screen: the oven sends atoms straight along the axis, the wave spreads from the two slits
  (1.3 um apart, rms width 0.108 um), the laser crosses behind them and the screen is 28 cm away (fringes 2.7 um apart). The laser
  slider moves the laser plane; d is the distance, at the laser, between the two straight lines from the slits to a screen point.
  V = |beta(d)| as before, quoted as a share of the contrast with the laser off (0.963 of full at the defaults).
- The three-grating interferometer of the 1995 experiment is kept as "Layout: Three gratings" (Advanced tab, Standard level; ?geom=gratings).
- engine.js: appended deriveSlits, slitLaserPosition, slitSeparationAt, makeSlitWave, sampleSlitStart, makeSlitRecord. No earlier line changed.
- 3D stage: the screen is a tall panel at the end of the stage, each atom a dot on it, the counts as columns in front of it; the
  wide camera looks from behind the oven so the face of the screen is in view.
- Continuous run: 120 atoms a second. Every module is imported with ?v=0.4.0 and QOntic_Decoherence_Nine/serve.py serves the site
  with Cache-Control: no-store, so a reload cannot mix old and new files (the likely cause of a run that stopped early in 0.3.0).
- Default speed spread 2 % (was 4 %). Physics, Rationale, guide and quiz intro rewritten for two slits.

## 0.3.0 (2026-12-08), draft
- Start is a continuous run: about 45 atoms a second leave the oven until Stop, the screen keeps collecting (the run ends by itself
  at 20,000 atoms), Start after Stop goes on, and a changed setting restarts the screen without stopping the run. The page opens running.
  "Follow one atom" and "Send N atoms" are unchanged.
- The stage is drawn in the frame that follows the middle of the two paths behind the first grating: the oven is on the middle line,
  the paths open and close symmetrically and meet on that line at the third grating. Display only; records and engine unchanged.
- Travelling wave packets along the beam during a run are narrower and stronger, so the motion of the wave is visible.
- Gratings are labelled by what they do (splits, turns back, screen); the Basic Physics page says why the experiment uses gratings and not two slits.
- checks/full.cjs: new group for the continuous run in 2D and 3D.

## 0.2.0 (2026-12-08), draft
- Beam: every atom has its own speed (Gaussian, rms 4 % by default, cut at 2.5 sigma; new Standard control "Speed spread") and its own
  starting cell (beam 1.2 um wide by default). An atom of speed v' meets the laser where its paths are d v/v' apart, so
  V = |sum over speeds of p(v') beta_tot(d v/v')|. engine.js unchanged.
- Photons: each scattered photon is drawn leaving in its recorded direction (dipole pattern), in 2D and 3D.
- "Send N atoms" is a stream: atoms leave over 2.8 s, each flies for 2.6 s times v/v', and they land one at a time. Pilot Wave
  draws each atom on its own guided path; Many Worlds colours each photon by its branch.
- Teaching scale keeps the grating spacing at 5.2 cm, so the atom speed and the slit distance change the path angle on the stage.
- 3D: the wave is one height-field sheet with a grid, glow and tone mapping in linear light; the camera is fitted to the stage for any window shape.
- Screen: the predicted curve keeps its own scale; on a screen too short to draw single fringes (phone) a band shows the range of the density.
- Fixed: 6 px sideways scroll at 390 and 1280 px; view name in the header unreadable in the light theme; "laser" label under the
  2D/3D switch on a phone; "atoms 102 %".
- Tests: tests/model.test.mjs has 69 checks (speed spread, fringes independent of speed with the laser off, flight path, landing point as a
  record of the kick). New checks/full.cjs: a recorded browser test, 92 checks, with screenshot sheets and checks/REPORT.md.

## 0.1.0 (2026-12-08), draft
- Physics stage: engine, Python reference, 23 checks.
- Interface stage: shared Q-Ontic shell; Basic, Standard, Expert; 2D and 3D stage with the moving wave computed from the engine;
  Orthodox, Pilot Wave (guided trajectories, particle-count slider), Many Worlds (branches by photon record, widths = Born weights);
  sort and line up by photon record; collapsible plots column; Quiz (9 questions), Physics and Rationale tabs; light and dark themes; phone layout.
