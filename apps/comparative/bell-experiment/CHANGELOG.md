# Bell Experiment — changelog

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
