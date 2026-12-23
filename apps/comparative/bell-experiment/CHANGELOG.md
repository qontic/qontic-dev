# Bell Experiment — changelog

## 2.23.0 — 2026-12-23
Pablo: the Many Worlds view should speak of the number of worlds; other names are confusing. 
- Results: "Worlds per pair" and "Worlds so far" (were "Branches…"), with one visible line: one world for each possible list of results. "World" added to the glossary; Physics says this is a definition; quiz question on Many Worlds reworded. "Branch" stays for parts of the wave and for the picture followed.
- No change to the model or the numbers.

## 2.22.0 — 2026-12-16
- Brief text by default (Pablo: "build A"). Each view caption, the no-signal note and the S sentence show one short line, with "more" to open the full text in place ("less" to close). The results notes and the Bell-table note open under "about these counts"; the control hints under "about these controls". The warning about hand-picked branches always shows. An open block stays open while the text is redrawn. The Physics tab is unchanged.
- Brief lines: Orthodox "The wave only. The first hit collapses it on both sides."; Pilot Wave "Each dot is a particle, guided by the wave of the pair."; Many Worlds "Nothing collapses. Each hit splits the world."; no signal "Each side alone gives + half the time, whatever the other side does."; S "S is above 2: no local account can explain these counts." (or "not yet clearly above 2; add more pairs" when it is within two errors).

## 2.21.0 — 2026-12-16
- Phones (≤ 760 px), Many Worlds: a tap enlarges a branch picture to the whole canvas, with "All branches" to go back and, in Manual, "Follow this branch". While a picture is enlarged the app does not move on. An enlargement ends when the second screen splits that picture again. Wide screens are unchanged.

## 2.20.0 — 2026-12-16
Text approved by Pablo (draft: context/2026-12-16-bell-experiment-2.20.0-text-draft.md).
- Words defined where they first appear: fires, Orthodox, packet, branch, reduced, the tick on the bars, S and the local limit, φ (label tooltip). New first Physics section, "Words used here", with nine entries.
- Bell table: a note on the sign of the correlation (−cos(φA − φB), positive beyond 90°). The single-side lines show their chance scatter ("57% ± 5") and the label says 50% is expected.
- Rules that were in tooltips only are now visible: the keep-hits default and the 60-pair limit; a Manual hint (Many Worlds, Manual only) that hand-picked branches are left out of S; auto rerun and Restore in the Core hint.

## 2.19.0 — 2026-12-16
- Pilot Wave: two small plots under the labels show each particle's packet given where the other particle is, enlarged, along its magnet axis. The dashed line is the dividing point: the particle goes up at its magnet if it is above it. After the first particle takes a branch, the other plot shows the weights change (e.g. 50/50 to 25/75 at 60°). Each plot disappears when its particle reaches the screen; none in Orthodox or Many Worlds, none on phones.
- Engine: `conditionalPacket(run, z, side)`; test: the particle goes up iff above the plotted line (200 cases).
- Caption and Physics text mention the plots.

## 2.18.0 · 2026-12-16
Phones and accessibility, from the second ten-student review (Hana, Omar, Ivy, Marcus).
- **Phones:**
  - Where the layout stacks (≤ 1000 px), the caption goes below the controls, so Start sits right under the picture. On a 390 × 844 phone it is now on the first screen, at about y = 590; before, it was below the caption, about 900 px down.
  - The folded results panel shows a one-line summary in its header: pairs, correlation, prediction.
  - The +/− legend on the picture tags is shown as swatches without the word "branch"; it was hidden.
  - Narrow Many Worlds labels say "counted" and "tap" in words; the ★ is gone.
- **Screen readers:**
  - A polite live region announces only events: a pair counted when automatic rerun is off, the branch choice in Manual (with all weights), the branch followed, and "100 pairs added". It does not announce every pair while running.
  - The canvas description lists the branches shown, with their weights and the one followed.
- **Reduced motion:** with the system setting "reduce motion", the branch pictures appear in place without the split and merge animation, and CSS transitions are off.
- **Add 100 pairs:** runs in 10 chunks, so the page no longer freezes for about 1.5 s; the button reads "Adding…" and is disabled meanwhile.
- **Light theme:** the + and − signs on the magnets are drawn dark on light. They were white with a dark outline and looked hollow (Omar).
- **Physics tab:** a list of its sections at the top, as jump links.
- **Checks:** a new 12-check script (phone order, legend, summary, wide layout unchanged, busy state and announcement, sections list, reduced motion, Manual announcement, canvas description) and all other suites pass. Tests now wait for "Add 100 pairs" to finish.

## 2.17.1 · 2026-12-16
Fairness text from Felix's review. Pablo read the draft (context/2026-12-16-bell-experiment-fairness-text-draft.md) and chose A for points 2 and 4; the rest as written.
1. **Orthodox (Physics):** when the screens are far apart, which fires first depends on the frame, so the reduction too needs a preferred frame, unless it is read as an update of knowledge.
2. **Pilot Wave (Physics):** "not local for any realistic theory" is now defined: any theory in which each measurement has a single result and the settings are chosen freely.
3. **Rationale, Pilot Wave box:** Bell's theorem applies to accounts that have definite results, treat the settings as freely chosen, and agree with the experiments.
4. **Simulation page, grey note:** "The app computes each pair once, with the pilot-wave paths, and the three views show the same results; they have the quantum probabilities."
5. **Many Worlds (Physics and Rationale):** why the weights should be read as probabilities is a debated question in this view.
6. **Bell's inequality (Physics):** Bell's 1964 proof took the results to be fixed in advance; the CHSH form also covers accounts in which they are random.
7. **New reference 9:** H. Everett III, Rev. Mod. Phys. 29, 454–462 (1957), doi:10.1103/RevModPhys.29.454, verified by search.

## 2.17.0 · 2026-12-16
Captions and Many Worlds wording, from the second ten-student review.
- **Caption:** each view's own caption shows from the start. Before, it appeared only after the first pair was counted, so nobody read it while watching the first pair (Ana, Nadia, Ivy, Leo). Before the first pair the introduction stands above it; on phones the introduction alone, so the controls do not move further down.
- **Introduction:** "the bars on the right" became "the bars in the results panel"; it was wrong on phones.
- **Manual (Many Worlds):** while the app waits for a click, the line under the caption says "Click the picture of the branch to follow." Before, it still said "Press Start".
- **Bell test:** a sentence under S, e.g. "S is 4.3 errors above the local limit; it agrees with the quantum value within its error." S = 2.96 ± 0.13 next to "quantum 2.83" had read as breaking quantum mechanics.
- **Many Worlds:**
  - Caption and Physics tab: the choice of a branch is the app's, made to keep one record of counts. The theory picks none, and the other branches go on. Grace: "followed at random" read as collapse by another name.
  - "Branches so far" became "Branches in all so far" (it read as part of the tally).
  - A branch's picture is veiled in proportion to how far its weight is below the largest: a 0.4 % branch no longer looks like a 49.6 % one.
- **Checks:** all suites pass; a new 5-check script covers the caption, the Manual prompt, the veil and the S sentence.

## 2.16.0 · 2026-12-16
Quiz revised after the second ten-student review (mean difficulty: Q4 4.2, Q7 4.7 of 5; both misses on Q7).
- Nine questions instead of seven, in this order:
  1. same axis
  2. 90°
  3. no signal
  4. 60° (with a hint)
  5. 120°: the real count
  6. the limit for carried answers (Challenge, with a hint)
  7. Orthodox reduction (Challenge)
  8. Pilot Wave quarter rule (Challenge)
  9. Many Worlds branches and weights (new)
- The old Q4 asked for the real count and gave the 25 + 25 argument in the question. It is now two questions:
  - Q5 asks the real count at 120°.
  - Q6 asks for the limit that carried answers allow, and offers the a, b, c argument as a hint.
- Q3 (no signal): "Watch it" adds 100 pairs with B at 0° and 100 with B at 90°, leaves B at 90° and stops, so "A alone gave +" can be compared.
- Q7: the answer options have similar lengths; the right one was the longest.
- Q8: the question states the rule (the top quarter of B's packet, given A, goes up). The explanation defines 0.67 widths and explains the order sentence.
- Shared quiz module (shared/qontic-quiz.js and .css, v14): optional `hint` (a "Show a hint" button) and `tag` (e.g. "Challenge" after the question number). Apps that do not use them are unchanged. Documented in shared/QONTIC_TEMPLATE.md.
- Checks: quiz suite (34 checks: each right answer accepted, hints and tags where planned, Watch for Q3 and Q9, phone) and all other suites pass; 30 engine tests.

## 2.15.2 · 2026-12-16
The nine bugs found by the second ten-student review (context/2026-12-16-bell-experiment-2.15.1-second-ten-student-review.md).
1. S could use a set that repeats an axis (A at 0° and 180°): with angles tried in the order 180°, 0°, 90° it printed S = 1.41. Such sets are skipped, and ties go to the larger quantum value. New engine test (fails on 2.15.1, passes now).
2. The second screen's hit was visible for about one frame: the screens were cleared at the next emission, right after it landed. With automatic rerun, both hits now stay about 0.6 s (36 frames at any speed) before the next pair.
3. Pairs counted in a branch chosen by hand (Many Worlds, Manual) went into S. They are now kept out of S. Their angles are marked "by hand" in the Bell table, and the note says the counts are not a fair sample instead of giving the chance scatter.
4. The "Last pair" line, and the picture's description, kept the previous pair after an angle change or "Add 100 pairs". They are now cleared.
5. Branches of weight below 0.05 % (e.g. at 0°/1°) were offered as "click to follow". They are left out unless they hold the sampled result. Weights under 0.1 % read "<0.1%".
6. A pair whose screen had already fired in another view could go through the Many Worlds choice after a view switch, so its marks and its count could disagree. Such a pair keeps its result; the next pair splits as usual.
7. Light theme: the four result labels used the dark-theme colours (contrast 1.7–3.4:1). They now use darker colours, at least 4.5:1 on every light panel shade.
8. Physics tab: "The results on one side therefore do not depend on the setting on the other" is false pair by pair (with B first, A's result changes with B's angle in about 24 % of identical starts; Felix). It now reads "The statistics on one side … do not depend …; the result of a single pair can depend on it."
9. Quiz Q7 picture: the label "particle B" overlapped "centre of the packet" (since 2.12.0). It now sits above the particle.
Checks: 30 engine tests; browser suites 22, 12, 8, 6, 21 (Many Worlds), 9 (hits) and a new 11-check suite for these fixes.

## 2.15.1 · 2026-12-16
The screens are cleared when a new pair is emitted (Pablo: otherwise confusing).
- With "Keep all hits on the screens" off (the default), each screen shows only the hit of the pair in flight: nothing until its particle lands. The hits are still kept, and turning the option on shows them all.
- Checks: 8-check hits script (landed pair shows its hits, cleared at the next emission, all five back with the option on, cleared again with it off, first screen only after it fires, counts unchanged) and all suites pass.

## 2.15.0 · 2026-12-16
Each screen shows only the hit of the last pair, by default (Pablo).
- New Display option "Keep all hits on the screens" (off by default): on, the hits of earlier pairs stay too (up to 60 per screen, as before). The hits are kept while it is off, so turning it on brings them back. Counts are unaffected.
- Many Worlds pictures: with the option off, a screen that has fired shows only that branch's new hit, not the previous pair's.
- Checks: new 6-check script (last hit only by default, all four back when on, last only again, counts unchanged, no errors) and all suites pass.

## 2.14.0 · 2026-12-16
Many Worlds: a pair is counted only when a branch is chosen, and the branch can be chosen by hand, as in N-Slits (Pablo).
- After both screens have fired the clock waits with the four (or two) pictures. Random (default): after 0.9 s of running, the branch of the sampled results is followed (a choice with the weights). Manual: each picture says "click to follow" (keyboard: Tab, Enter); the clicked branch is followed. Only then are its results added to the counts and marked on the screens; the picture is framed "followed, counted" for 0.65 s and grows to the whole canvas before the next pair.
- Before 2.14.0 the pair was counted when both screens fired, before any branch was chosen.
- "Branch to follow: Random, by weight / Manual" is back (Core, Many Worlds only). With Manual the counts are no longer a fair sample; the Physics text and the control's title say so.
- Results panel in Many Worlds: titled "Record of the branch followed", with the line "Every branch has its own record. This is the record of the branches followed …".
- Leaving Many Worlds or turning the splitting off while a branch is being chosen keeps the sampled results and counts the pair once.
- Checks: new 21-check Many Worlds suite with a controlled clock (nothing counted before the choice; Random waits while stopped and for the pause; counted once; merge; Manual waits and counts the clicked branch even when it is not the sampled one; view switch; same axis; splitting off; phone). Other suites and 29 node tests pass.

## 2.13.2 · 2026-12-16
- Fix for 2.13.1: when the branch pictures vanished during their animation (view switched, or the splitting turned off), their labels stayed on the picture. All 16 Many Worlds checks pass.

## 2.13.1 · 2026-12-16
Many Worlds: the split is animated, as in N-Slits (Pablo).
- Each new picture grows out of the picture it belongs to: first it peels a little away from its sibling (0.33 s), then spreads into its place with an eased motion (0.77 s); the camera of each picture moves smoothly between the fits of its start and end shapes; the labels fade in at the end. When the next pair starts, the counted picture grows back to the whole canvas (0.55 s). Real time, independent of the speed setting.
- Checked headless with a controlled clock (frames at 100–1150 ms for both splits and 100–600 ms for the merge) and the 16-check Many Worlds suite.

## 2.13.0 · 2026-12-16
Many Worlds shows every branch (Pablo's request), instead of following one.
- When the first screen fires, the picture divides into two live pictures (weight 50 % each); when the second fires, each divides again: four pictures with weights P(a,b), or two when the axes are the same or opposite. Rows: result of the first screen; columns: result of the second. Each picture is that branch's relative state (the Orthodox drawing with that branch's results) with its own mark on the screen; all are drawn in the one WebGL canvas with separate viewports, the camera refitted to each picture's shape.
- The counts follow one branch, chosen with its weight (the sampled pair's results), framed and labelled "counted". The pictures stay about 1.7 s after the last screen, then merge into that branch for the next pair; its marks join the record then (the earlier marks are the shared past of all branches).
- Removed: the clock stop at each screen, the fan-and-zoom overlay (js/mw-split.js) and the "Branch to follow" control (Random / Manual). Kept: "Show the world splitting" (off: one picture, the counted branch).
- Labels: "A +, B − · weight 37.5 % · counted"; in narrow pictures the short form "A+ B− · 37.5 % ★". The stage hint is hidden while the pictures are shown.
- Physics tab and caption updated.
- Checked headless (16 checks): one picture before the first screen, two after it, four after both (37.5/12.5 at 0°/60°), counted picture = pair result, stay then merge, one count per pair, two pictures for equal axes, straight to four for equal distances, phone layout, view switch mid-split, no errors.

## 2.12.0 · 2026-12-16
The two particles come from one decay point (Pablo's request).
- Position state of the pair: across the beam the decay point (midpoint) is spread over 0.12 and the separation of the two particles starts at 0.02; they leave back to back, so each beam is a narrow cone from the decay point. Each particle now moves in both directions across the beam (was: along its magnet axis only). For each transverse component the wave of each branch is an exact Gaussian in (x_A, x_B); free flight, the magnet kicks and a stopped particle change only its complex 2×2 matrix and centres.
- Consequence for Pilot Wave: each particle is guided by its conditional wave given the other particle's position, a narrow packet centred near the partner's position. The first particle goes up iff it is above the centre of that packet at its magnet (300 of 300 pairs, to 1 % of the packet width); its own side of the axis decides only about 60 %. The second goes up iff it is above the point that divides its conditional packet in the ratio of the branch weights (960 of 960 cases, both orders). Counts unchanged (Born statistics).
- Order of the magnets: the same starts give different results when the order is reversed in about one pair in five at 0°/60°.
- Python reference rewritten: closed form checked against an FFT solution of the Schrödinger equation for one branch (both kicks, one particle stopped; agreement 4e-14), and paths integrated with DOP853. Node tests: paths against Python (RK4 at dz 0.0025, < 3e-8), FFT velocity field, widths as masses 2m and m/2, continuity in four coordinates, both result rules, Born counts and KS on the beam and on the separation, beam inside the gap.
- "Add 100 pairs" integrates at dz 0.02 (was 0.04; at 0.04 one result in 400 differed from a fine step, all at the dividing point).
- Hit marks are mirrored across the axis plane when the counted branch differs from the path's end.
- Physics tab: source, wave of the pair, conditional wave, the two rules, order dependence, assumptions (motion in both directions; a screen records only + or −). Quiz Q7 reworded for the conditional packet.
- Tried and dropped: a ring at each particle's dividing point. The particle is a few hundredths from it, less than the size of its dot, so the ring could not be read.

## 2.11.0 · 2026-12-16
The beam passes through the middle of each magnet (Pablo: particles were drawn going through a pole).
- The magnet gap was 0.52 wide and the packet width at the magnet about 0.40, so about half the particles passed outside the gap. Packet width at the source 0.40 → 0.12; gap 0.52 → 1.0, which holds ±3.5 widths at the farthest magnet. Splitting at the screen unchanged (±1.6).
- Wave drawing: alpha proportional to |ψ|² (was its square), a faint halo three widths wide, twice as many slabs, and a packet length along the beam set for display (0.75) instead of tied to the width, so the narrow packet stays visible.
- With the narrower beam the branches separate sooner: the pilot-wave rules for the first and second particle now hold for every pair once the screens are 1 unit apart (were 3); equal axes gave opposite results in 4000 of 4000 pairs at 7/7 (12.4 % failed before). Physics text updated.
- Python reference regenerated at the new width; the order-swap test uses starts of 0.03 (0.25 widths).

## 2.10.0 · 2026-12-16
Many Worlds view, with the world splitting as in N-Slits (Pablo's request).
- Third view on the switch. When a screen fires, the clock stops and the picture divides into two pictures, one for each result, with its weight and the result marked on the screen; one branch is followed (chosen with its weight, or clicked with "Manual") and the view zooms into it. Each pair splits twice; the second split has the conditional weights sin²(Δφ/2) and cos²(Δφ/2).
- Within the branch followed, the far packet is the part of the wave that goes with the result seen, so the picture looks as in the Orthodox view.
- Core, Many Worlds only: "Show the world splitting" (on) and "Branch to follow: Random, by weight / Manual".
- Results, Many Worlds only: branches per pair (4, or 2 at 0° and 180°) and branches so far.
- Physics tab: Many Worlds paragraph; the three views give the same counts. Rationale: a Many Worlds box.
- The counts use the results of the branch followed. In Random mode they are the path results, so the statistics are unchanged.

## 2.9.0 · 2026-12-16
Physics and Rationale text, step 7 of 7 from the ten-student review (items 8, 13), as read and decided by Pablo.
- Where the half angle comes from, with bras and kets.
- Bell's theorem with its three assumptions (local results, free choice of settings, one result per measurement). The experiments of 1972, 1982 (settings switched at fixed frequencies, not at random) and 2015 described exactly.
- New section: is pilot-wave theory ruled out by Bell's theorem? No; how Bell came to the theorem; what Many Worlds and superdeterministic accounts give up.
- Orthodox reduction stated as not local either.
- Pilot Wave: the conditional wave function defined; why no signal can be sent; quantum equilibrium as a postulate; the preferred frame; "the violation of Bell's inequalities seems to indicate that nature is not local for any realistic theory" (Pablo's wording).
- Why the omitted spin term does not change the statistics.
- References added: Freedman and Clauser 1972; Bell 1966; Dürr, Goldstein and Zanghì 1992.

## 2.8.0 · 2026-12-15
Accessibility and phone, step 6 of 7 from the ten-student review (items 10, 11, 14). The text step (two views, what Bell excludes) follows as 2.9.0, after Pablo has read it.
- The colours at 90° are amber (+) and blue (−); they were lime and red, which readers with red-green colour vision confuse. Pablo's decision.
- The magnet poles carry + and − marks, and the legend swatches carry the signs, so no meaning rests on colour alone.
- The picture has a text description for screen readers (view, angles, distances, which screen fires first, last pair).
- The picture can be turned with the arrow keys (Shift for larger steps), zoomed with + and −, and returned to the first view with Home or a double-click.
- Text on the picture is larger (labels 13 px, hint 12 px) and lighter. The wave is stronger in the light theme.
- Sliders announce degrees; the results button says whether the column is open; toggle names match their visible labels.
- Phones: the results column starts minimised, so the controls follow the picture and the caption; the picture is shorter.

## 2.7.0 · 2026-12-15
Quiz, step 5 of 7 from the ten-student review (item 7).
- Seven questions in a new order: same axis; 90°; 60°; Bell's inequality (now straight after the 60° question it builds on); no signalling; Orthodox; Pilot Wave last.
- New Orthodox question: what the orthodox account says about B once screen A has given +. It is the counterpart of the Pilot Wave question and says that the reduction is not local either.
- Pilot Wave question: the question gives the probability ¼ and says that paths cannot cross; the picture marks the top quarter of the packet. Six reviewers found the old version impossible to answer from what was shown.
- No-signalling question: has a "Watch it" button, and the explanation says how to check it with "Add 100 pairs" and "A alone gave +".

## 2.6.0 · 2026-12-15
Steps 2–4 of 7 from the ten-student review (items 3–6). Built in one release; Pablo checks at this point.
- Results column: how often each side alone gave + ("A alone gave +", "B alone gave +"), in place of "Angle between magnets". It stays near one half at every setting, which is the fact behind quiz question 4.
- Each bar shows its predicted percentage in text (it was only in a hover title). The counted correlation has its ± chance scatter.
- One permanent sentence under the caption: neither side alone shows what was done on the other.
- "Add 100 pairs to the counts": pairs from the same model, added at once without being drawn. Start still sends pairs one at a time to watch. New button, below Start; it does not replace a control.
- Each pair of angles keeps its own counts; changing an angle no longer clears them (Reset clears all). A table lists the angles tried with pairs and counted correlation, and S with its error appears when two angles of A have been combined with two of B (10 pairs or more each).
- Angle buttons are 0°, 45°, 90°, 135° (were 0°–150° in steps of 30°), so the standard Bell settings can be set with one click.
- Physics tab: how to measure S in the app, the four predicted correlations, the expected error.

## 2.3.0 · 2026-12-15
First minute. Step 1 of 7 from the ten-student review (items 1, 2, 9, 12); Pablo's decisions of 15 Dec.
- Opens stopped, with the pair at the source and the magnets at 0° and 60° (was running, at 0° and 90°, where there is no correlation to see).
- Until the first pair is counted, the strip below the picture says in two plain lines what the experiment is and what to press.
- One word for each thing: a screen "fires"; a "result" is + or −; a "packet" is the wave before the magnet and a "branch" one of its two parts after it; the column is "Joint results" (was "Coincidences"); "counts" (was "record").
- Results column: the line under the bars says which results are more likely, and a second line gives the chance scatter for the number of pairs counted.

## 2.2.1 · 2026-12-15
Bugs and wrong text from the ten-student review of 2.2.0. No design changes.
- Reading a quiz question no longer changes the simulation. The question's settings are applied only by "Watch it in the simulation".
- Quiz question 6 reworded: it says where the 25 comes from and asks about the real experiment. Its explanation gives the three-answer argument and names the free-choice assumption.
- Physics tab: the rules "first particle goes up if it starts above the axis" and "second particle goes up if it starts in the upper fraction" hold when one magnet is met well before the other; said so. With screens less than about 3 units apart they fail for up to one pair in eight (statistics unchanged).
- Physics tab: the 1982 and 2015 experiments described exactly (settings changed in flight; detection and locality loopholes closed together), and the free-choice assumption stated.
- Equal screen distances: the labels say "same time" instead of marking A as first.
- Dragging a screen now follows the pointer at every viewing angle (it ran up to three times ahead on a wide window), and the view is refitted after the drag.
- The mark of the non-local change fades also when the run is stopped, and is no longer shown late or twice.
- The picture is not redrawn while another tab is showing; the space bar no longer starts the hidden simulation.
- Zoom range covers the default distance on narrow screens.
- Labels on the picture lost their arrows, which pointed the wrong way after turning the view.
- The caption below the picture is no longer announced by screen readers after every pair.

## 2.2.0 · 2026-12-15
Quiz tab, on the shared quiz module.
- Six questions: same axis; axes at right angles; 60° (75 opposite, not 67); turning the far magnet changes nothing on the near side; in Pilot Wave, where the second particle goes given its own position; and Bell's inequality in its simplest form (0°, 60°, 120°).
- Each picture shows the settings only. After an answer, "Watch it in the simulation" opens the simulation with those settings and an empty record.
- `?quiz=1` opens on the quiz with the simulation locked until the first answer.

## 2.1.1 · 2026-12-15
Pablo: the picture was narrow and left the sides of the window empty.
- The simulation uses the full width of the window.
- The default view follows the shape of the picture: on a wide picture the camera looks more from the side, aims at the middle of the experiment and comes as close as it can with both screens in view. It also follows the screen distances set with the sliders. It stops adjusting once the user turns, moves or zooms the view; Restore default settings brings it back.

## 2.1.0 · 2026-12-15
New physics model. The paths and the results now come from the wave function of the pair.
- One wave for the pair: singlet amplitudes times, on each side, a Gaussian packet that the magnet splits into two branches (instantaneous kick, free spreading).
- Pilot Wave: the two paths are integrated together with the guidance law of that wave. Each velocity depends on the position of the other particle. The second result is no longer a separate random draw: it follows from the second particle's own starting position.
- Starting positions are drawn from |Ψ|² (Gaussian). They were uniform.
- Paths separate at the magnet, where the wave separates. They used to separate half-way to the screen.
- Pilot Wave picture: both branches persist on both sides. The far branches change weight when the first particle takes a branch at its magnet (the conditional wave). The empty branch used to be removed as in Orthodox.
- The optional mark is now "Mark the non-local change": at the first screen in Orthodox, at the first magnet in Pilot Wave.
- A pair is counted when both particles have landed. It was counted when the first screen fired.
- Marks on the screens are where the paths end, in both views.
- Smallest screen distance is 4 (was 2): below 3 the magnet was on the wrong side of the source.
- Physics tab: the wave, the guidance law, why the second result follows from its own position, the dependence on the order of the magnets, and a new list of assumptions.
- Tests: independent Python reference (`tests/reference/bell_reference.py`); paths agree to 2e-8; continuity equation; equivariance; Born statistics; the quantile rule for the second result; order dependence. The comparison with the 1.0 bundle is dropped with the 1.0 model.

## 2.0.0 · 2026-12-15
Rebuilt on the shared Q-Ontic template. The model and the 3D scene are those of the published app (1.0, a compiled React bundle); the physics was not changed in this release.
- Shared header, breadcrumbs and footer; Simulation / Physics / Rationale tabs.
- Shared control panel: view switch (Orthodox, Pilot Wave), Start/Stop, Reset, automatic rerun, speed; Core (magnet angles), Advanced (screen distances), Display (wave, brightness, particles, mark of the first detection); light and dark themes, also in the 3D picture.
- Results in a column to the right of the picture, as tall as the picture, and minimisable: the four joint counts with the predicted fraction marked on each bar, the counted and the predicted correlation.
- Screenshot, share link (view, angles, distances), expanded view, video; keyboard shortcuts; Restore default settings.
- The view labelled “Collapse/Copenhagen” is now “Orthodox”; “Pilot-Wave” is “Pilot Wave”. The two text tabs named after the views became Physics and Rationale, rewritten. The Physics tab lists what the model simplifies.
- The engine is in `js/bell-engine.js` with tests (`tests/engine.test.mjs`), including a check that the port gives the same paths and probabilities as the published bundle.
- Source recovered from `bell.jsx` (March 2026) and from the published bundle, which was newer.

Behaviour that differs from 1.0:
- Switching the view no longer draws a new pair in mid-flight. The pair in flight and the record are kept.
- Changing an angle or a distance starts a new pair from the source. It used to replace the pair in mid-flight.
- With automatic rerun off, one pair is sent per Start.
- Screen distances also have sliders (Advanced). Dragging a screen still works.
- The animation runs at the same speed on every display. It used to advance once per screen refresh.
- The magnet poles follow the colours of their angle; only their edges did.
- The wave is drawn up to the largest screen distance (20); it stopped at 14.
- Text corrected: the settings that give S = 2√2 for spin ½ are 0°, 90°, 45°, 135°. The old text gave the photon-polarisation settings (0°, 45°, 22.5°, 67.5°), which give 2.39 here.
- The reference to Aspect's 1982 experiment with time-varying analyzers is Phys. Rev. Lett. 49, 1804, not 49, 91.

## 1.0 · 2026-03
First version: React and three.js bundle with its own controls.
