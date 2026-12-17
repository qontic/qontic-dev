# Photon Scattering: One Photon Against the Fringes

Draft for the Q-Ontic development site. The version is in `js/release.js`; what changed, and why, is in `CHANGELOG.md`.

## What it shows
A beam of sodium atoms crosses three gratings. Between its two paths a laser makes each atom scatter one photon. When the paths
are much closer than the wavelength of the light, the fringes stay. As the paths move apart the photon records which one the
atom took, the fringes fade, and near 0.67 wavelengths they come back in part. Sorting the atoms by their photon records brings
the fringes back. Orthodox, Pilot Wave and Many Worlds are drawn from one record and one seed, so the clicks are the same in
all three.

## Paper
M. S. Chapman et al., Phys. Rev. Lett. 75, 3783 (1995), doi:10.1103/PhysRevLett.75.3783. The other sources, and the
assumptions that are not in them, are listed in the app's Physics tab. `checks/PAPER_CHECK.md` compares the app with the paper.

## Run it
The page needs `shared/` three folders up, so serve the whole site folder (in the work folder: `python3 serve.py`, port 8765)
and open `/apps/comparative/photon-scattering/`. Nothing is loaded from the internet.

## Tests
- `for t in tests/*.test.mjs; do node "$t"; done`: engine, drawing model and quiz numbers, against a Python reference in `tests/reference/`.
- `node checks/full.cjs`: the recorded browser test (Playwright; the site on port 8765). It writes `checks/REPORT.md`.
- `node checks/probes.cjs`: only the Restore and share-link probes.

## Where things are
- `js/physics/engine.js`: the physics, with no page code. `js/model.js`: records, branches and what the stage draws.
- `NOTES.md`: model, parameters, decisions and open points. `checks/`: test reports, reviews and screenshots.
