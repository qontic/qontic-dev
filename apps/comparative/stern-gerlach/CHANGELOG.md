# Stern–Gerlach Experiment — changelog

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
