# Changelog

## 2.14.2 — 2026-12-13

- **No strip of dots beside the screen's bars** (Pablo). It showed the same clicks a second time. The bars now take the panel's width. A new click flashes as a line across the bars at its height. Clicking the screen replays the molecule of the latest click at that height. The colour key now reads "Colour of a wave = gas hits"; the comparison "Compare struck and not struck" shows how hits split the clicks. The sorted and paired screens keep their dots.

## 2.14.1 — 2026-12-13

- **One screen resolution for every view (Pablo).** In Many Worlds the branches at the screen are the outcomes the screen tells apart, so they now use the screen panel's bins (100 by default, set by "Bins" at Standard). They used a fixed 16, which drew coarser boxes on the stage than the histogram beside it and made the branch numbers depend on a choice the student could not see. The branch counts in the Branching panel (Expert) follow the same bins.

## 2.14.0 — 2026-12-13

- **Fewer controls (Pablo approved the list).** Basic: pressure, show gas, send one molecule, add to the statistics, the two sorts and the contrast-versus-pressure plot. Standard adds the gas, how many to add, "Show molecules that G2 stops", four display options (colour by collisions, slow motion after a collision, dashed no-gas path, detector view, bins) and a Plots panel with two plots, contrast against pressure and the G3 mask scan, both compared with the 2003 data.
- **Moved to Expert:** gas temperature (now labelled "Gas temperature (pressure held fixed)"), rate model, random seed (the whole Advanced tab), scale, crests, wave trails, two paths at a collision, gas layer depth, gas speeds, colour pickers, paths drawn, the plot picker, the Branching panel and the 3D view.
- **Removed from the interface:** the Wigner function, guidance ensemble size, particle colour modes, the plots "Clicks vs time" and "Coherence along the flight", and the unused skip-animation rows. The code stays.
- Going down a level puts the settings it hides back to their defaults and closes the 3D view and the Branching panel.

## 2.13.0 — 2026-12-13

- **Two clearly different actions (Pablo).** "Send one molecule" follows one molecule, with its wave or particle. "Add 1,000 to the statistics" (was "Send 1,000 molecules") computes the clicks at once and adds them to the screen: no single wave, no particle paths, no animation to wait for. At Standard the number can be 100, 1,000 or 10,000.
- The animated Send is gone, with its "Skip to the end" button and the Expert option "Skip the animation". Pilot Wave no longer draws the paths of up to 40 particles in a Send.
- Clicks added to the statistics no longer flash as large white dots.
- To watch several molecules, use "Send one molecule" with Repeat (↻), which sends one after another.

## 2.12.0 — 2026-12-12

- **A Send shows the beam, not single waves.** Sending many molecules used to draw the waves of up to five of them as coloured blobs; they could not be tied to the clicks, and in the Orthodox view they suggested several things in flight (Pablo). Now no single wave is drawn in a Send. The stage shows the beam: the predicted density of all the molecules from G1 to the screen, at once. Its edge at the screen is the predicted curve of the screen panel, and its stripes there wash out as the pressure rises. In Pilot Wave the paths of up to 40 particles are drawn over it.
- A single molecule's wave and its collisions are shown by "Send one molecule", as before.

## 2.11.1 — 2026-12-12

- **Captions keep up with the flight.** What happens to the molecule in view (G1, a strike, G2, the click) is said at once and replaces whatever sentence was showing or waiting. Captions used to queue and run seconds behind (the G2 sentence could appear near the screen).
- **The finished flight stays on the stage.** After a molecule lands, its path, its collision marks and (in Pilot Wave) the dashed no-gas path with its ring stay until the next molecule is sent or a setting changes. The wave itself is gone, as before.

## 2.11.0 — 2026-12-12

- **The hit can be seen.** Right after a gas molecule strikes, time slows for a moment (to 0.3× and back within a twentieth of the flight), and the gas molecule that struck leaves as a larger dot with a short tail pointing back to the place of the strike. Reviewers could not see which gas molecule had hit, or see it leave.
- Nothing is drawn or slowed before a strike. "Slow motion after a collision" (Display, on by default) replaces "Slow motion at collisions", which also changed the pace at the gratings and between molecules.
- Not changed: the gas stands still while the app is not running (Pablo's request of 9 December), although a reviewer asked for it to move from the start.

## 2.10.0 — 2026-12-12

- **A first, simple sort: "Compare struck and not struck".** Two screens side by side: clicks of molecules that no gas molecule struck, and clicks of molecules struck at least once, each with its fringe contrast (about 57 % against a few per cent). Reviewers who found this split in the Display menu understood it at once. It then asks the question the second sort answers: are the fringes of the struck ones gone, or only shifted?
- **"Sort clicks by gas kick" is readable.** The four groups are labelled by their fringe shift, "0 · 54 %", "¼ · 51 %", "½", "¾" (it read "0/4", taken for "0 of 4 collisions", and mixed counts with percentages). The plot's axis is labelled "position within one fringe period (shown twice)". The note under it says what each side shows.
- **The conclusion is stated.** After "Line the groups up": "Every molecule still made fringes. The gas only shifted them, each by a different amount."
- Fixed: the click count no longer drops when the groups are lined up; Reset returns the screen to all clicks together.

## 2.9.1 — 2026-12-12

- **A colour key at Basic.** Under the screen: "Colour of a wave and of its click = gas hits: 0, 1, 2, 3, 4", each with its colour. Seven of ten reviewers could not tell what the pink, violet and blue waves and dots meant. At Standard and Expert the key is inside "What the colours mean". It follows the colours chosen in Display and hides when "Colour by collisions" is off.

## 2.9.0 — 2026-12-12

- **Plain words for what a collision does.** All ten reviewers of 2.8.1 could not read "After unread collisions the molecule alone has no wave of its own", "gas record" or "records the path". The Orthodox line now reads: "The standard quantum rule: the wave gives only the chance of each landing. A gas molecule that hits shifts the fringes by an amount nobody measures, so the stripes of all the molecules together fade." The collision caption: "A gas molecule strikes: its kick shifts this molecule's fringes. Nobody measures how the gas molecule flew off, so the shift stays unknown and the stripes of all the molecules together fade."
- "Sort clicks by gas record" is now "Sort clicks by gas kick".
- The first hit of each molecule says "A gas molecule strikes", later ones "Another". The notes on overlapping recoils and on the kick's drawn size appear at Standard and Expert only. "G2 stops 64 % of molecules" appears only when stopped molecules are shown. "State update…" is now "The click: the molecule is found at one place. The standard rule replaces the wave by that one result." The opening caption no longer names gas dots when there is no gas.

## 2.8.2 — 2026-12-12

- **The legend no longer covers the plot at Standard and Expert.** The legend added in 2.7.2 was printed over the bottom of the histogram and the click count at those levels (six reviewers in the second review; it had been checked at Basic only). At Standard and Expert it now sits inside "What the colours mean", with a line on the click-dot colours.

## 2.8.1 — 2026-12-12

- **Repeat (↻) is on by default** (Pablo). "Send one molecule" sends molecule after molecule until Stop; switch ↻ off to send a single one.

## 2.8.0 — 2026-12-12

- **Look ahead; show molecules that get through G2.** Since 2.5.1 the app followed molecules chosen to pass G2 without gas. That cannot be done in a laboratory, and it made a collision before G2 look like the cause of a stop (Pablo). Now no molecule is chosen by its no-gas fate. Before a molecule is shown, its flight from G1 to G2 is computed through the gas as it is on the stage; the first molecule that passes is shown, and its collisions before G2 happen at the computed moments with the same gas molecules. This is what the experiment's detector does: it only sees molecules that got through.
- Every followed molecule now reaches the screen, struck before G2 or not. Tick "Show molecules that G2 stops (64 %)" to see all of them, with no look-ahead.
- No gas molecule is steered: they fly on straight lines, so the computed flight and the shown flight are the same (the striking gas molecule is within half a pixel of the molecule at the strike).

## 2.7.3 — 2026-12-11

- **First-screen text.** The line above the stage at Basic now says what the experiment is and what to press first.
- **The gratings have names and jobs:** "Grating 1 · prepares the beam", "Grating 2 · the slits", "Grating 3 + screen" (G1, G2, G3 on a narrow stage).
- The plot under the controls is titled "Fringe contrast remaining, V / V₀" (was "Fringes left", read as left-hand side). The stage note at Basic reads "scaled model" without the Talbot ratio.

## 2.7.2 — 2026-12-11

- **The right panel says what it shows.** Heading "Fringe contrast V: how deep the stripes are"; "predicted: 30 %" and "without gas: 57 %" (then "your clicks: 33 % ± 8 %") in place of "predicted V" and "no gas: V₀"; a legend under the plot for the bars, the solid curve and the dashed curve, with the no-gas contrast and one line on why it is not 100 %; the count reads "348 clicks · 1,000 sent". Nine of ten reviewing students could not tell what V was.

## 2.7.1 — 2026-12-11

- **The gas is drawn as plain dots, at 50 %** (Pablo's decision after the review: students could not see the gas at 10 %, and the striped wavelets read as insects). The gas molecule that struck is a larger dot in its own colour.
- The "Show gas" help is three sentences (it was about 120 words).

## 2.7.0 — 2026-12-11

- **One molecule sent, one molecule counted.** One press of "Send one molecule" used to leave about 4 clicks: besides the molecule you watched, the app recorded molecules it did not show (stopped by G2, or entering near the edge of the window). Eight of ten reviewing students stopped trusting the counter. Now a molecule that is not followed leaves no trace. Each press adds one molecule and at most one click. The same holds for Repeat and Start.
- First step of the corrections from the ten-student review of 2.6.1.

## 2.6.1 — 2026-12-11

- **The collision label stands still.** "gas molecule with record" rode on the departing gas molecule and crossed the stage too fast to read. The label now reads "struck by a gas molecule" and stays at the place of the strike for about a second.

## 2.6.0 — 2026-12-11

- **The sorted view is readable.** The four overlaid histograms along the whole screen are replaced by one plot of where the clicks fall within a fringe period (two periods drawn). Each group, sorted by the shift its gas record wrote, is one smooth curve: the four curves keep their fringes and sit a quarter period apart. All clicks together (grey) are nearly flat. "Line the groups up" puts the four curves on top of each other and the grey bars show the fringes again.

## 2.5.2 — 2026-12-11

- **Repeat is the ↻ button beside Start and Reset**, as in N-Slits, and no longer a box beside "Send one molecule". Off by default: "Send one molecule" sends one. With ↻ on, a new molecule follows each one until Stop.

## 2.5.1 — 2026-12-11

- **Followed molecules mostly reach the screen again.** In 2.5.0 every followed molecule was shown, and G2 stops about 64 % of them, so runs of stopped molecules were common. Now only molecules that would pass G2 without gas are followed; the others are counted as stopped, not shown. A followed molecule can still be stopped when a collision moves it onto a bar.
- **Core → "Show molecules that G2 stops (64 %)"** brings them back.
- The choice uses the no-gas flight only, so it does not bias the collisions or the clicks.

## 2.5.0 — 2026-12-10

- **The gas on the stage makes the collisions.** Until now the app drew a molecule's collisions from the collision rate first and then steered a gas molecule to the chosen place and time. Now the molecule you follow (Send one molecule, Repeat, Start) starts with no collisions decided. The gas molecules fly freely, and a collision happens when one of them reaches the molecule. The wave, the path and the click are computed again from that moment.
- **How it is calibrated.** A gas molecule strikes when it passes within a capture distance of the molecule's place; that distance is set from the gas as drawn so that the mean number of collisions per flight is the model's (about 0.7 at 0.5 × 10⁻⁶ mbar), and it follows the pressure. It is far larger, relative to the stage, than a real collision distance. The direction of the kick is the gas molecule's; its size comes from the model's kick distribution.
- **Every followed molecule is shown**, also those that G2 stops (64 %): whether a molecule passes G2 can depend on its collisions, so the app no longer picks the ones that pass in advance.
- **Unchanged:** molecules of a Send, replays, and the gas at true speeds take their collisions from the collision rate, with no gas molecule shown arriving.
- New test `tests/live-gas.test.mjs`: the strikes are Poisson with the model's mean and uniform over the flight; 3,000 clicks of molecules struck by the drawn gas show the predicted visibility.

## 2.4.4 — 2026-12-10

- **No track line for the gas molecule that struck.** The dotted line from the collision point to the departing gas molecule stayed on the stage after the molecule had left and read as a course drawn in advance. It is gone: the struck molecule turns green at the collision and flies away, nothing else.

## 2.4.3 — 2026-12-10

- **No gas-molecule track before or through the collision.** The dotted line of the gas molecule that struck ran on both sides of the collision point, so it read as a course drawn in advance. It now runs only from the collision point to where the struck molecule is.
- **Repeat.** A box beside "Send one molecule": when ticked, a new molecule is sent after each one, until Stop or until the box is cleared.

## 2.4.2 — 2026-12-10

- **The gas molecule that strikes is one of the gas molecules on the stage.** It flies in on a straight course like every other one, at the same brightness, and nothing marks it before the collision. At the collision it turns green and flies on along the same line. In 2.4.1 it appeared from nowhere at the collision; before that, it was drawn brighter than the rest as it approached.

## 2.4.1 — 2026-12-10

- **No sign of a collision before it happens.** The gas molecule that will strike is no longer drawn approaching (a bright dot gave it away). It appears at the collision, struck, and flies on.
- **A dashed no-gas path that G2 stops now ends at G2.** Before, the dashed path of the same molecule without gas was drawn on through the bar that stopped it.
- **The expected pattern keeps one size.** On the screen panel the curves no longer rescale with the number of clicks; the bars grow into them.
- **Many Worlds panel**: it now leads with the number of branches ("about 10^249 branches so far") and what each molecule multiplies it by, with the branching entropy as the explanation.

## 2.4.0 — 2026-12-10

After a collision every molecule has its own wave, so the waves of thousands of molecules cannot be drawn together. A Send now shows a few molecules truly and counts all of them.

- **A few waves, all the clicks.** During a Send the stage draws the waves of at most five molecules in flight, each its own (its packet takes the colour of its collisions), and in Pilot Wave the paths of up to 40. A line on the stage says so. The other molecules of the Send are computed at a steady rate and only leave their clicks, so 1,000 or 10,000 molecules take about half a minute. Sends of up to 100 are drawn in full as before.
- **Click a click to replay its molecule.** Every click on the screen is a molecule of this run. Clicking it replays its flight on the stage, with its own wave and its collisions; the record is unchanged.

## 2.3.2 — 2026-12-10

- **One molecule first.** The highlighted button is "Send one molecule" (before, "Follow one molecule", with "Send 1,000 molecules" highlighted).
- **The wave as a packet.** Only the packets of the molecules in flight are drawn, as in N-Slits: no wake behind the packet, no faint waves of earlier molecules, no accumulated beam during a Send. So there is no wave on the stage when no molecule is in flight. Display → Wave trails brings them back (from Standard). In Pilot Wave a Send now shows each particle's packet too.
- **The packet changes colour with the collisions**, like the particle, the path and the click.
- **More colours.** One to six or more collisions: magenta, violet, blue, cyan, red, yellow (before, blue from three on).
- **Show gas starts at 10 %.**
- **Colours** (Display): the colour of the molecule before any collision and the colour of the gas can be chosen.
- **A compact Display tab**: one line per control, with its help button on the same line.

## 2.3.1 — 2026-12-10

- **Colours by number of collisions** (on by default; Display, from Standard). The C₇₀ is white until a gas molecule strikes it, magenta after one collision, violet after two, blue after three or more. Its path changes colour at each collision, and the mark at the collision, the particle and its click on the screen take the same colours. Before, struck molecules and the collision marks were amber, the colour of the gas.
- **A gas molecule that has struck turns green** and flies on, carrying its record. Before, it kept the gas colour and faded at once.

## 2.3.0 — 2026-12-10

Pablo could not follow the app and expected it to work like N-Slits. Four changes in that direction.

- **Send shows the molecules.** "Send 1,000 molecules" now animates them, many in flight at once, as in N-Slits: their waves (Orthodox, Many Worlds) or their particles and paths (Pilot Wave), with the struck ones marked, and each click added to the screen when its molecule lands. Before, 1,000 or more were computed without any animation. "Skip to the end" (shown during a run) computes the rest at once; the speed control speeds the flights up.
- **The expected pattern on the screen from the start.** The right panel shows the expected pattern with gas (solid) and without gas (dashed) before any click, and the clicks build up against them.
- **No blue and pink lines.** The two paths of one fringe at a collision are no longer drawn unless Display → Two paths at a collision is on (from Standard).
- **Steady time.** The followed molecule and the gas no longer slow down and speed up on their own; Display → Slow motion at G2 and at collisions brings that back (from Standard).

## 2.2.5 — 2026-12-09

- **The gas stands still when the app is stopped.** It moved even when nothing was running.
- **Gas molecules as wavelets.** Each gas molecule is drawn as a small wave packet with crests across its direction of motion; the round blobs of 2.2.2 still read as little balls. In Pilot Wave the particle is the dot inside.
- **Gas layer** (Display, from Standard): the depth of the layer of gas drawn, 2, 7 or 20 nm. The number of molecules is the real one for that depth; if it would exceed what can be drawn, a thinner layer is shown and the distance scale says which. The molecules are drawn as moving within the layer.
- **Gas speeds** (Display, from Standard): "slowed across" (as before) or "true". With true speeds a molecule stays in the drawn layer for about 20 ps, so each frame shows other molecules.
- **The distance scale can be dragged** anywhere on the stage.

## 2.2.4 — 2026-12-09

- **The real number of gas molecules.** The gas drawn is now the gas of a layer 7 nm deep: its number is the real density p/k_BT times the drawn region (0.44 m long, 10 µm high, 7 nm deep), about 370 molecules at 0.5 × 10⁻⁶ mbar and 300 K. Before, the number followed the pressure only in proportion and changed with the size of the canvas.
- **Distance scale.** The template's scale button at the top right shows or hides a scale on the stage: a bar along the beam (10 cm), a bar across it (2 µm), how much the height is magnified against the length, and how deep the gas layer is.

## 2.2.3 — 2026-12-09

- **"Show gas" slider in Core.** The slider that fades the gas in or out moved from the Display tab to Core, under the pressure, and is now labelled "Show gas".

## 2.2.2 — 2026-12-09

- **A molecule that G2 stops is shown.** "Follow one molecule" (and Send 1) now follows whatever the next molecule does. If G2 stops it, its wave is followed to G2 and a red mark shows the bar that absorbs it, with a sentence for the view in use; no wave is drawn beyond G2 and there is no click. Before, such a molecule was recorded without being drawn, and only a sentence said so.
- **Gas molecules as small wave packets.** Each gas molecule is drawn as a soft blob, its own small wave packet; in Pilot Wave the particle is the dot inside. Before, the gas was drawn as dots in every view, while the C₇₀ was a wave. The blobs are enlarged: a real packet is about 0.03 nm across.
- Display → Gas particles fades the gas in or out, as before.

## 2.2.1 — 2026-12-07

From Pablo's look at 2.2.0: it was not clear how molecules are fired, and the striking gas molecule showed up before the strike.

- **Follow one molecule.** A new button sends a single C₇₀ and follows it to its click, then stops. The app now opens paused, with a line saying what each button does: Follow one molecule, Send 1,000 molecules, or Start for one molecule after another (`?run=1` opens running, as before).
- **No glimpse of the future.** Before, the gas molecule that was going to strike the followed C₇₀ was drawn bright, with its track ahead of it, and the two paths lit up about a tenth of the flight before the strike. Now it looks like any other gas molecule until the strike; its track and the two paths appear at the strike.
- **The gas flows again**, as before 2.0.4. Display → Gas particles tunes it from full (100 %) down to off, at every level (the Display tab at Basic was empty).

## 2.2.0 — 2026-12-07

Sorting made visible: in the review no student could see the fringes come back after sorting.

- **The groups on one axis.** The four groups of clicks (by the fringe shift their gas records wrote) are drawn over each other in four colours, each on its own scale, with the visibility of its own clicks above the screen. Grey: all the clicks together. Before, four narrow screens of about 90 clicks each showed no fringes by eye.
- **Line the groups up.** A new button, shown while the clicks are sorted, moves each group back by its shift (k·d/4). The grey bars then show the fringes again, with their visibility ("all clicks: V = 4 %" becomes "lined up: V = 53 %" at 2 × 10⁻⁶ mbar methane). A second press puts the groups back.
- **Enough clicks.** Sorting with fewer than 2,500 clicks sends 10,000 more molecules (about 3,600 clicks), so each group has hundreds of clicks.
- **What sorting is.** The sentence line says that the 2003 experiment never read the gas and that in practice the records are lost; the app can sort because it keeps every record. The sentence that the first group is the largest, false at high pressure, is gone.

## 2.1.0 — 2026-12-07

The Basic level rebuilt around one question, after a five-student review in which no student could tell at a first look what to do.

- **One question over the stage**: "Gas molecules bump the C₇₀ on its way. Do the fringes survive?", with what to do: set the pressure, send molecules, sort the clicks.
- **Three controls at Basic**: pressure, Send and Sort. The gas is methane at Basic; the choice of gas is at Standard.
- **Fringes left against pressure**, under the controls at Basic: the law V/V₀ = e^(−p/p₀) for the chosen gas, the 2003 measurements for methane and the student's own runs, one point per pressure, each the visibility of that run's clicks with its error. The result of the paper is now on the first screen, and the student can test it.
- **A short Physics page at Basic** (the experiment; why the fringes fade and how sorting brings them back; the three views). The full Standard text is at Standard, the derivations at Expert. Help links at Basic open the matching Basic section.
- **Clicks sooner**: a batch Send computes its molecules 250 at a time, so the screen fills while the rest is computed.

## 2.0.4 — 2026-12-07

- **A cleaner stage.** The gas is a faint, still haze whose density follows the pressure; only the gas particle that strikes the followed molecule moves and is drawn bright, with the record it carries away. Before, about a thousand moving dots covered the stage and the molecule was hard to find.
- **Pilot Wave: possible positions off by default.** The cloud of possible positions (white dots in the wave) is now an option at Expert level, off at first; the stage shows the molecule, its path and the dashed path it would have taken without its kicks.

## 2.0.3 — 2026-12-07

Fixes from Pablo's look at the app and a five-student review; nothing new on the first screen.

- **Pilot Wave: no second screen.** The "no collisions" screen beside the clicks is gone. Its twins were drawn only for molecules that clicked with gas, so it showed a selected subset and fewer clicks than were sent, against the Physics text and the quiz. The dashed path of the same molecule without its kicks stays on the stage.
- **The screen at the height of the stage's screen.** Beside the stage, the histogram in the right column now spans exactly the height of the screen drawn on the stage: a click at a given height on the stage is at the same height in the histogram. The sentence line moved under the stage to make room.
- **3D view** is a button with the template's buttons at the top right (as in N-Slits), not a switch in the controls.
- **Predicted and measured V.** The heading over the screen says "predicted V"; once there are 200 clicks it also shows the visibility of the clicks themselves, ± its statistical error. Each sorted group shows the visibility of its own clicks. The fixed sentence "Group 0/4 holds most clicks", false at high pressure, is replaced.
- **Collisions per molecule.** The line under the screen (Standard and Expert; no longer at Basic) says that 0.72 is the model's number of collisions and that real collisions number 0.62, each a complete record. The Physics page explains why: the app's collisions are coarser than real ones, so it needs a few more of them to give the measured visibility (before, it gave a wrong reason about G1 and G3).
- **Wording.** Orthodox: after unread collisions the molecule has a reduced density matrix, an improper mixture, not a list of waves one of which it has. Many Worlds: a branch's weight is the squared norm of its part of the wave. Decoherence and outcomes: in Pilot Wave the click is fixed by the starting point, not random. The kick and the record are one event. "Four times the gas": the factor V/V₀ is raised to the fourth power. Kicks and G2: a kick can move one molecule onto a bar and another off one; on average as many pass. The Physics page no longer names a test file.

## 2.0.2 — 2026-12-05

- **One molecule at a time.** When a molecule sent alone is stopped by G2 (64 % are) or enters too near the edge of the window, the status line says so and suggests sending another or pressing Start; before, it only said "Done". Molecules recorded but not shown are counted when the run ends.
- **Quiz.** "Watch it in the simulation" for the Pilot Wave and Many Worlds questions starts one molecule after another, so a struck molecule is soon on the stage; before, it could show a single molecule that G2 stopped, and nothing to watch.
- **Help links.** Below Expert level, "More on the Physics page" and the status line's link open the Physics section that covers the same idea; before, links to sections of the Expert notes opened the top of the page.
- **New settings.** When a new pressure, gas or other setting clears the screen, the status line says so and points to the faint outline of the previous run. The guide's step 3 says the same.

## 2.0.1 — 2026-12-04

- **Physics, Standard level.** Rewritten for a student who knows the double slit and the wave function but not density matrices: one idea per paragraph, each new term defined where it first appears, each formula followed by a sentence in words. New: the fringe visibility defined, the chance that a molecule meets no gas (49 % at 0.5 × 10⁻⁶ mbar methane), entanglement and decoherence named, and a section on what decoherence does not do (it removes no molecules and picks no outcome). The Expert derivations are unchanged.
- **Quiz.** Ten questions instead of six: predict an outcome, read a number off the screen, explain why sorting brings the fringes back, compare the three views on the same clicks, and two common misconceptions. Each answer says why the right option is right and why each other option is tempting. Every number comes from the model.
- **How to use this app**, in the Rationale tab: six steps, each with what to look for and why it matters.
- **Detector views.** "No collision" and "At least one collision" show their own fringe visibility (57 % and 6 % at 0.5 × 10⁻⁶ mbar methane).

## 2.0.0 — 2026-11-30

A simpler page with the controls, tabs and themes of the other Q-Ontic apps. The physics is unchanged: the page shows the same numbers as 1.3.0 (V₀ 56.5 %, V 30.5 % at 0.5 × 10⁻⁶ mbar methane, p₀ 0.81 × 10⁻⁶ mbar), pinned by `tests/recorded-numbers.test.mjs`; the one addition is a readout, the branching entropy split (below).

**Controls and tabs.**
- Three levels (Basic, Standard, Expert). Basic shows four controls: pressure, gas, Send and "Sort clicks by gas record". Model parameters are in Advanced (from Standard; the apparatus at Expert), appearance in Display. Restore default settings returns the page to its first visit, level and panel sizes included. Keyboard shortcuts.
- Tabs Simulation, Physics, Rationale and Quiz. The Physics tab holds a Standard summary (the experiment, the gratings, every exaggeration with its factor, collisions and records, the fraction of collisions that wash the fringes out, the three views) and the full derivations at Expert. Readouts, worked examples and the glossary are in `NOTES.md`. The Rationale tab says what the experiment decides, what it can test (spontaneous-collapse theories such as GRW and CSL) and why there are three views. The Quiz tab asks six predictions, each with a picture drawn from the model; answering a question leaves the run as it is, and "Watch it in the simulation" sets up the question's run.
- The share link carries the model (pressure, gas, temperature, rate model, apparatus), the seed, the scale, the level and the view; a link opens at the level that shows its settings, and values out of range are clamped.
- Light and dark themes, canvas included: the stage, the screen, the plots, Under the hood and the 3D view all follow the theme. In the light theme the wave's crests stay deep teal, and the 3D view has a light background, floor and grid with dark ink for the particle, trails and labels; the wave's colour map and the 3D screen plate are the same in both themes.
- A "2D | 3D" switch, first in Display at every level and in Core from Standard; while three.js loads it reads "3D loading…".

**Removed.** The 20,000 earlier molecules on the screen and the three side-by-side screens (they were separate random draws, not molecules of the run); the pressure ladder (the visibility plot shows the same); Custom number, Next molecule, Clear the screen, More labels and the magnified window; the opening caption, the About card, the walk-through card and the buttons on the stage. Every count on the page now comes from molecules of the run. The page no longer sends a request to an analytics site.

**Layout.** The sentence line, the screen, the gas line, the model row and the legend are in the column right of the stage; nothing is drawn over the stage. Under the hood runs the full height right of the screen, and from 1360 px the screen stays in view beside it. The bottom panel's buttons wrap on a phone; slider values and the Pilot Wave screen headings fit a narrow panel.

**Physics and wording.**
- Orthodox is "the standard formalism": it gives the probability of each click and makes no claim about what happens in between. Pilot Wave names the conditional wave; Many Worlds the joint wave of molecule and gas.
- "gas molecule" for CH₄, N₂, H₂, D₂ and "gas atom" for He, Ne, Ar, Kr, Xe; "gas particle" where the gas is not known. The gas is amber everywhere.
- "fringes" and "fringe visibility V" everywhere a student reads; one format for a visibility (V₀ = 57 %).
- The Physics tab gives the fraction of collisions that wash the fringes out (0.86 at 0.5 × 10⁻⁶ mbar methane).
- Many Worlds: the branching entropy is split into the gas records (the decoherence) and G2 plus the screen (present without gas as well). After a batch Send the Branching panel shows the rings and the entropy of the last molecules recorded.
- Pilot Wave: the twin screen says the twin is the same molecule from the same start without collisions, and why there are fewer of them.
- "Skip the animation" replaces "fast-forward"; the first such Send says that these clicks are molecules of this run computed without drawing each flight.
- After "Sort clicks by gas record" is turned off, the status line gives the visibility of all clicks together.
- Every formula a student reads is typeset, in the quiz and the Under the hood captions too.

**Fixed.** The default mass 840.77 u was snapped to 840 u at a level change (V₀ showed 56 %); Under the hood threw an error at Expert; its headings now run 1 to 4; text overlapped in the right column and the Core panel.

## 1.3.0 — 2026-11-30

- **Walk-through:** six steps, each with a one-click prediction: no gas, some gas, four times the gas, sorting by the gas record, Pilot Wave, Many Worlds.
- **Opening:** a two-line caption on the stage that fades at the first collision or click; "About this app" under Display.
- **"?" help** on every control and on the stage's words a first-year student may not know (Talbot ratio, γ): one sentence, one formula and a link to the Physics page.
- **Model against measurement**, under the screens: with no gas, the model's 57 % against the 39 % measured in 2003, because the experiment read the fringes through G3's mask.
- **Softened kicks:** at the first collision the status line says the kick is drawn 30–50 times softer than a real one, and why.
- "Clear the screen" beside Temperature; the current point of the plots is ringed in gold.
- **Fixed:** the title in the header no longer spills out of its box; the opening caption gives way to any action; select rows keep their width beside their "?".

## 1.2.1 — 2026-11-17

- **Text and layout.** No sentence, heading or legend is cut at any size: the box under the stage holds three to five whole lines, long sentences are split, and short variants are used where space is tight. Under the hood takes the screens' column on a wide page and opens under the stage on a phone. The stage keeps at least 55 % of the workspace. Plot legends wrap.
- **Fixed.** The Physics tab no longer fails without a network: KaTeX is kept with the app, and without it the page shows the TeX source and says why. The footer shows the version and date. Every file is loaded with the version in its URL, so a returning visitor never mixes old and new files.
- **The 2D wave.** One smooth packet with a soft front and back, no vertical bands; this molecule's carpet fades in behind it; a kick no longer leaves a dark column in the packet.
- **Pilot Wave.** Guidance arrows show what the wave adds to free flight; a magnified window on the last part of the flight shows the paths bending into the bright fringes. In 3D the particle is a bead on a pin with a short trail.
- **3D.** The screen plate glows with the clicks' density; the G2 shot waits for the molecule at G2; the camera stays above the floor. γ is named in the 3D caption with its value; labels keep one readable size and are drawn only where they fit.
- **Many Worlds.** Each molecule is a ring of the same thickness, the newest outside, each the followed branch of the one before scaled up to the whole circle. The entropy is given with its resolution (16 screen bins, 5 kick bins).
- **Under the hood.** ρ(x, x′) just before and just after the latest collision, side by side with the path ridges marked; the γ gauge shows only collisions that have happened.
- **Words.** "the two recoils overlap 5 %" instead of "recoils alike: 0.05"; "841 clicks" instead of "N 841"; a struck molecule that greys in the phase colouring is explained.
- **Pace.** The first molecule of a run flies slowly (about 12 s); the later ones about 2.4 times faster, slowed only at G2 and at their collisions.

## 1.2.0 — 2026-11-16

- **3D works offline.** three.js is kept with the app, so 3D no longer needs the network; without WebGL the page says why and stays in 2D.
- **3D tells the same story** as the 2D stage: one seed gives the same molecule, collisions and clicks; the wave as a surface of height |ψ|, the gratings, the screen filling with clicks, the gas, the γ ribbon; the Pilot Wave particle, Many Worlds branch layers and the Orthodox state update. Camera shots and free orbit.
- **Orthodox:** colour modes for the wave (crests, phase as hue, interference over the G2 openings).
- **Pilot Wave:** velocity arrows of the guidance field and the whole paths of the possible positions, bunching in the bright fringes after G2.
- **Many Worlds:** the branch stopped at G2 stays with its weight; the bottom panel shows the growing branches and the entropy account, the record tree one click away.
- **Under the hood:** the joint state Ψ(x, q) at the last collision, ρ(x, x′) losing its off-diagonal ridges at each collision, γ and the visibility V₀γ, and the Wigner function at Expert.
- **Plots:** hover readouts, a faint grid, new plots of γ after k collisions and of the branching entropy. The 2003 data are grey squares.
- **Physics page:** new sections on the colouring, the 3D stage, Pilot Wave, Under the hood, the branches and the limits of the grid.

## 1.1.1 — 2026-11-16

- A line over the screens gives their units: gas pressure and fringe visibility.
- The sort button states its result before it is pressed ("→ fringes 54 %") and is disabled without gas; each sorted group shows, dashed, the no-gas pattern shifted by its quarter period.
- Pilot Wave: the two screens carry their visibilities, "no gas (twins) · 57 %" and "with gas · 30 %".
- Sentences that must be read stay up for 4 to 6 s; the opening says what C₇₀ is, the G2 sentence why fringes form; Reset says how many clicks it cleared; a temperature change says why the fringes change.
- Many Worlds: the count of branches fits on one line and is given once; the note beside the rings is never cut off.

## 1.1.0 — 2026-11-16

- **One molecule at a time:** the molecule leaves the oven, enters one G1 slit and travels as a packet with moving crests, in slow motion near G1, G2, the screen and its collisions.
- **Collisions you see:** the gas particle arrives at the computed time and place, crosses the two paths that make one fringe and leaves as two packets whose overlap is the computed η.
- **Each view draws what it takes to be real:** Orthodox greys to the reduced density; Pilot Wave shows the particle, its possible positions and its vacuum twin; Many Worlds fans into kicked branches with the entropy of this molecule's records.
- **Screen:** prediction with and without gas, and "Sort clicks by gas record".
- **Gas:** temperature as a main control, collisions per molecule, gas particles in number ∝ p/k_BT and with their true speed ratio. Amber is the gas and its records, and nothing else.
- **Status line** under the stage: what the view takes to be real, and one sentence per event linked to the Physics page.

## 1.0.0 — 2026-11-10

First release as a Q-Ontic app, running in the browser with no server.

- **One history per molecule:** entry place, Pilot Wave position, collisions and kicks, G2 pass and click are fixed by the seed, so a seed gives the same clicks in every view.
- **Three views:** Orthodox (reduced state, path coherence γ), Pilot Wave (guiding wave, trajectory, no-gas path), Many Worlds (kick branches and a record tree).
- **Screen** in the G3 plane with its histogram and the prediction, and the subsets with no collision and with at least one.
- **Plots:** nine plots, among them the localisation rate Γ(Δx) and the 2003 data.
- **Two-body collision model (1-D):** a molecule and a gas particle as one wave, with the molecule's reduced density matrix, γ, purity and entropy.
- **3D view**, picture and video recording, replay files, and a video render mode (`?renderer=video`) that gives the same frames for the same seed.
- **Many Worlds record tree:** the last molecules' histories as a growing stem with side branches, and the number of branches at the tree's resolution, with the note that Born weights, not counts, give the probabilities.
