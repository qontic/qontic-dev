# Stern–Gerlach Experiment — changelog

## 2.0.0 — 2027-01-02

Rebuilt on the shared Q-Ontic template. The equations of the model are those of 1.1.1.

- Shared header, breadcrumbs, footer, controls (Core / Advanced / Display), toolbar (screenshot, video, share link, expand), keyboard shortcuts, light theme, Restore default settings, resizable picture. Tabs: Simulation, Physics, Rationale.
- The React bundle and its build step are gone: plain modules, with the model in `js/sg-engine.js` (no page code) and the picture in `js/scene.js`.
- The results are in a column beside the picture, no longer over it. The points of view (3D, Side, Top, Screen) are in a bar above it.
- Opens in Orthodox, like the other apps (1.1.1 opened in Pilot Wave).
- Changing the view keeps the packet in flight, the hits and the worlds. Changing the spin or the magnet empties the record and sends a new packet from the source.
- With rerun off, Start sends one packet. The speed no longer depends on the display.
- The dividing line in the magnet shows only in Pilot Wave, where it has a meaning.
- The start of each particle is drawn from |Ψ|² and fixes its path and its result. In 1.1.1 the result was drawn first and a matching start was then looked for. The probabilities are the same.
- Paths are integrated with fourth-order steps. The first-order steps of 1.1.1 were off by up to 0.09 units, which would have shifted the fraction of + results by about half a point now that the start decides it.
- Finite magnet: the + arm of the wave was drawn on the axis until just behind the magnet while the − arm already moved. Both now move together. The arms were also drawn with extra widening that the model does not have.
- “σ” of the wave packet is now called Drawn wave width and is under Display, because it never changed the model.
- Theory text rewritten as Physics and Rationale, without an external formula library. It now states that the spots overlap for short magnets, that the packet is drawn about twice as wide as the distribution of the particles, and where the arms start to separate.
- Tests: `node tests/engine.test.mjs` and `node tests/worlds.test.mjs`.

## 1.1.1 — 2026-12-23

- In Many Worlds each picture zooms in on the magnet and the screen, so the hits are easier to see.
- The number of worlds is written in full up to 8,192 (128, not 1.28 × 10²).

## 1.1.0 — 2026-12-23

- **Many Worlds: the canvas splits.** At each detection every world divides in two pictures, one with an "up" hit and one with a "down" hit. Before, the app counted worlds but showed both packets in one scene with a single record. Every world is drawn up to 16; after that the count goes on doubling and each picture follows one of its two copies, drawn with the Born weights. The outlined world is the one counted in the Detector panel.
- **No split when the result is certain.** With P(+) = 1 or 0 the count of worlds stays the same (before, it doubled anyway).
- **One particle per packet by default** (was 6), so each arrival leaves one hit. The slider still goes to 20.
- Clearing the hits, or changing the spin or the magnet, also restarts the worlds.
- Bookkeeping in `worlds.js`, checked by `node tests/worlds.test.mjs`.
- Known: all pictures have the same size whatever their weight (stated in Theory). The app is not yet on the shared template, and on a phone the controls cover most of the canvas, as before.
