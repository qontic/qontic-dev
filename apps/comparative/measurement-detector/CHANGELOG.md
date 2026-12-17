# Weak Position Measurement: changelog


## 3.0.0 — 2026-12-16
The app now measures the position itself, A(x) = x − x_d, instead of the region the system is in (Pablo's decision). The question it answers: a weak measurement says little in one run, so how does it give the mean position? Answer shown: the mean of many readings is ⟨A⟩ at every strength.
- Engine: A(x) = x − x_d with x_d placed so that the packet centre is at ⟨A⟩ = 0.6 at the middle of the X–Y interaction; linear readout B(y) = (y − y0)/G. Closed-form shift G[(ξ − x_d)P(t) + v_x M(t)]. The reading r has mean ⟨A⟩ and variance σx² + (σy/G)² + (σz/Gz)² exactly.
- Tests rewritten: shift against direct integration; reading = A + pointer offset/G; mean of 60,000 runs = ⟨A⟩ within 4 s.e. and spread within 2 % in 7 settings (coupling 0.1 to 3, τ = 0 to 2.5).
- Records column: histogram of the readings, the predicted distribution, the running mean ± standard error, and ⟨A⟩.
- Interaction strength 0.1–3, default 0.4 (weak). Regions, region spacing and region colours removed; one wave colour. The regime line compares σy/G with σx.
- Orthodox: after the readout the wave is reduced to readings near the one drawn. Many Worlds: the branch panels are removed for now (to return as panels for ranges of the reading).
- Quiz tab hidden until it is rewritten for this model. Physics text rewritten for A = x.

## 2.6.1 (2026-12-16): quiz wording that holds in every view

- Questions 1, 2 and 4 asked how often "the record names the region the system was in". That has a meaning only in Pilot Wave, where the system has an actual position; in Orthodox and Many Worlds there is no such fact before a measurement (Pablo). They now ask how often the record agrees with a sharp measurement of the system's position made afterwards, which the introduction describes. The interactions do not disturb X, so that measurement finds the region the system went through, and the numbers are unchanged (about 64, 97 and 84 out of 100).
- Quiz text only; nothing else changed.

## 2.6.0 (2026-12-16): Records column, bars only

- First change brought back after 2.5.0, on its own. A column to the right of the picture, as high as it and minimisable: the number of runs and one bar per record channel, with its count and percentage. A white mark on each bar shows the predicted share.
- A run is counted once, when its readout ends (every drawn run, when several are drawn in Pilot Wave). "Add 100 runs" adds a hundred runs without drawing them.
- Changing a setting or pressing Reset empties the records; changing the view keeps them.
- Not brought back: the line "Record names the region" (how often the record is the right channel), which sat next to the bars and answered a different question.

## 2.5.0 (2026-12-16): back to the 2.3.0 screen

Pablo found the app confusing after 2.4.0–2.4.6 ("I used to understand this app, now with all the changes I am confused"). Seven releases in one night changed too much at once. The screen, the quiz and the pictures are back to 2.3.0. Kept from later releases, because they correct errors and change nothing on the screen's layout:
- the exact weights of the record channels (2.3.1);
- the right reason when a record differs from the region (2.3.1);
- the readout formula in the Physics tab (2.3.1).
Shared fixes made in the same period stay, since they live outside the app: quiz feedback "Correct.", light-theme quiz contrast, scrolling expanded view on a phone.

Removed for now, to be brought back one at a time with Pablo's agreement: the Records column, the rewritten quiz, the line saying what the app is, the names "pointer shift" and "readout" on the screen, the fixed pointer axis, the 3D colour legend, the coloured side curves, the Many Worlds panel changes, the wording changes to the three views.

## 2.4.6 (2026-12-16)

- The curves beside the picture are split by colour in every picture: one curve for each region of the system along X and Y, one for each record channel along Z, under the white sum. In 3D all three curves were white, and in the flat pictures the X curve was. (Pablo's request.)
- Phone: the expanded view scrolls (it locked the page and hid everything below the picture). Fix in the shared media stylesheet, so it applies to every app.

## 2.4.5 (2026-12-15)

- Changing "Independent runs" empties the record, as the hint says. It rewound the same run and kept the record, so that run was counted twice.
- Phone, 3D: the side curves take less width, so the 3D picture is wider and the "X (system)" label is no longer cut off.

## 2.4.4 (2026-12-15): pointer axis and control fixes from the last three reviewers

- The pointer axis has a fixed scale. A stronger interaction now moves the pointer positions apart on the screen; before, the axis was rescaled with the strength, so the positions stayed on the same lines and the packets only became thinner, and at strength 0.25 they left the plot.
- The line under the strength slider says "pointer packets resolved" at large separation and no longer "a sharp measurement": with a long interaction the record names the region in only 84 runs out of 100.
- "Readout starts at x" shows the earliest possible start, marked "min", when the slider asks for less.
- The pointer width and "Time after readout" sliders can return to their starting values with the arrow keys (the values were off the slider steps).
- Pressing the region-spacing button that is already on no longer resets the run.
- The reason given for a wrong record says "another interval" (it said "the next interval" also when the record was several channels away).
- Many Worlds panels keep the label size at 130 % at most (at 180 % the plots shrank to nothing).

## 2.4.3 (2026-12-15): quiz readable in the light theme

- Quiz title, introduction, caption and explanation were pale grey on white in the light theme (1.95:1); they are now 5.9:1. After an answer the other options are dimmed, not faded out. The first part is a fix in the shared quiz stylesheet and applies to every app with a quiz.

## 2.4.2 (2026-12-15): clarity, pictures and wording from the student review

Clarity
- One line under the picture says what the app is, in every view.
- The two interactions have names on the screen: "pointer shift" and "readout". The lines in the picture read "shift starts", "shift ends", "readout starts", "readout ends" (they were "X–Y start" and so on, the same letters as the X–Y button). The Physics tab says what the lines mark.
- The line under the strength slider says when the setting is a weak or a sharp measurement.
- The record line no longer quotes "the value a", which the screen never defined. The Records column carries the letters A to D with their colours.
- Pilot Wave with the conditional density: the caption says the shading is a slice of the wave, and where to see the whole wave.

Pictures
- Many Worlds with more than four regions: the branch panels use the small-panel layout and smaller labels (they were strips about 20 px high). Each panel names the coordinates drawn.
- Many Worlds with All 4 selected shows the branches in the Y–Z plane (it showed the 3D panels).
- 3D: the four planes are named in a colour legend above the picture; the labels inside the scene, which the X curve ran through, are gone. The hint no longer describes the cloud as "planes".
- All 4: the name of the horizontal axis is inside each small plot (it sat on the curve below).
- The boxes behind the boundary labels are more transparent.

Keyboard
- The 3D picture can be turned with the arrow keys and zoomed with + and −.
- Space and R on the Physics, Rationale and Quiz tabs no longer start or reset the hidden simulation.

Wording (views)
- Orthodox: "one record occurs" (was "is drawn"); the formalism "predicts the probabilities of the records"; "nothing fixes the record before the reduction".
- Many Worlds: the moment the picture splits is stated as the app's choice; the weights line says what a weight is.
- Rationale: the views differ "in what they say happens, and in whether they say it at all"; "a sharp measurement".
- Physics: in this model the wave fixes only the distribution of the starting configurations.

## 2.4.1 (2026-12-15): quiz rewritten after the student review

- Question 1 now uses the settings the app opens with (the record names the region in about 58 runs out of 100; the old question used an instant interaction, 64, which a class at the starting settings could not reproduce). Question 2 makes the interaction three times stronger (84). Question 3 makes it instant (97) and asks what changes.
- "The region" is defined once, in the line under the title, as the one a sharp position measurement would find. The old wording, "the region the system was in", has a meaning only in Pilot Wave.
- The pictures are computed from the model: where the pointer ends, one curve for each region. The long interaction now shows the weight between the peaks; the old picture drew ideal packets and was the same for two different questions.
- Questions no longer give the answer in their own text; the options of the Many Worlds and Orthodox questions were rewritten so that none stands out. The Orthodox question asks what the formalism says, not what the app does.
- The explanation of the long interaction says both things that matter: a boundary crossing leaves the pointer between two peaks, and the pointer width carries it over.
- Explanations of questions 1–3 point to "Add 100 runs" in the simulation.
- The quiz picture follows the theme, including when the page opens on the quiz; its letters are dark in the light theme.

## 2.4.0 (2026-12-15): records column

- New column to the right of the picture, as high as the picture and minimisable: the number of runs, the records per channel with the predicted share marked, and how often the record names the region, with the predicted fraction.
- Every count is a run: a run is counted when its readout ends (all drawn runs, when several are drawn in Pilot Wave). "Add 100 runs" adds a hundred runs at once without drawing them.
- Changing a setting or pressing Reset empties the record. Changing the view keeps it.
- Reason: the review found that nothing on the screen showed the numbers the quiz asks about (64, 97, 84 out of 100), and that the one count line was wiped by the next run.

## 2.3.1 (2026-12-15): bugs from the student review

- The weights of the record channels were inaccurate for an instant interaction (3 regions, sharp: 34.4 / 31.3 / 34.4 %; exact 33.3 each). The integral over the system packet is now split at the region boundaries. Values at the starting settings are unchanged.
- The line below the picture gave a wrong reason when record and region differed at τ = 0 ("the system crossed a region boundary while the interaction was on"; nothing crosses in an instant interaction). The reason is now worked out for the run: the pointer in the tail of its packet, a boundary crossing, or both.
- Physics tab: the readout formula now includes the motion of the system during the readout, and says what t_r and T_r are.
- Quiz feedback opens with "Correct." where it said "Yes." (shared quiz module): after a yes-or-no question whose right answer is No, "Yes." read as the answer. The closing line no longer says "on the first try" (there is one try).

## 2.3.0 (2026-12-15): Quiz tab

- New Quiz tab on the shared quiz module: seven questions to answer before watching (weak against sharp, the weights of the records, a long interaction, and what each view says after the readout). The numbers in the answers are computed from the model. `?quiz=1` opens on the quiz.
- The line below the picture gave the wrong reason when the record did not match the region in a sharp measurement. It said the pointer packets overlap. With resolved packets the cause is the system crossing a region boundary while the interaction is on; the line and the Physics text now say so.

## 2.2.0 (2026-12-15): picture shape and resizable picture

- The picture is at most 1.8 times as wide as it is high. In 2.1.0 it took the whole window width, which was too wide on a large screen.
- The picture can be resized: drag the grip at its lower right corner. Double-click the grip to return to the starting size. The size is remembered; Restore default settings drops it. This is a new shared tool, `shared/qontic-canvas-resize.js`, for any app on the template.

## 2.1.0 (2026-12-15): opens in Orthodox; regions centred on the middle of the interaction

- The app opens in the Orthodox view (Pablo's decision; it opened in Pilot Wave).
- The region boundaries are centred on the system packet at the middle of the X–Y interaction. Before, they were centred at its start, and the packet moved on while the interaction was on: with the starting settings "equal probability" regions gave records of 8.2 %, 15.7 %, 30.1 % and 46.0 %. They now give 23.8 %, 26.2 %, 26.2 % and 23.8 %, symmetric for every duration. At τ = 0 nothing changes. The "region the system was in" is taken at the same moment.
- The picture uses the full width of the window. It was limited to a 3:2 shape, which left empty margins on a wide screen.
- The reference list and its citations are removed from the Physics and Rationale tabs (Pablo's decision: no paper is cited).

## 2.0.0 (2026-12-15): rebuilt on the shared template

The app was a compiled React bundle around a simulation in a frame, with a script that rewrote the page after it loaded. It is now a normal template app. The model is unchanged: the engine reproduces release 1.74 on 2,215 recorded numbers.

Structure
- `<qontic-controls>` with Orthodox, Pilot Wave, Many Worlds; Start/Stop, Reset, rerun, speed 0.25–3; Core, Advanced, Display.
- Tabs Simulation / Physics / Rationale. Shared shell, media toolbar (screenshot, share link, expand, video), keyboard shortcuts, Restore default settings.
- Share link carries the view, the coordinates drawn and the parameters.
- The model is in `js/engine.js` with no interface code; `tests/engine.test.mjs` checks it.
- The simulation is drawn in the page. The frame, the React bundle and the override script are gone.

Changed on purpose
- The coordinate switch (X–Y, X–Z, Y–Z, 3D, All 4) is a bar above the picture, not in the controls.
- The phase line and the result are below the picture, not over it. "Show annotations" became "Model numbers below the picture" (Display).
- After a run ends, the line below the picture says which record was obtained and, in Pilot Wave, whether it matches the region the system was in.
- Reset returns the same run to its start. Start after the end of a run draws a new run. With rerun on, a new run follows after 3 s, as before. The run menu (Restart same run / New run) is gone; the template has no such menu.
- "Axis display" is now "Density drawn" and is shown in Pilot Wave only, where it applies.
- "Show annotations" moved from Core to Display.
- Many Worlds in 3D: each branch panel shows its own part of the wave. Before, every panel showed the whole wave.
- 3D in the light theme: the brightness filter is not applied on the light background (it made it grey), and the boundary labels use dark colours.
- 3D: the labels of the interaction boundaries moved to the lower edge of the planes, where they do not cover the Y axis label; the duplicate axis captions over the side curves were removed.
- "Actual configuration" label moved to the lower left of the plot; in the All 4 view the small panels drop the boundary labels (the lines stay).
- Labels are smaller on a phone.
- Physics text edited for the project's wording (Orthodox, Pilot Wave, Many Worlds); a Rationale tab with references added.

Removed because they did nothing in 1.74
- "Trail length" (no trails were drawn), "3D wave visibility" (its shader was never used), "Color Pilot-wave runs by region" (the setting was not read).
- The status box and the "Version" badge over the picture.
