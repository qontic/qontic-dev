# Photon Scattering against the papers (8 Dec 2026, for 0.6.0)

Read in full: M. S. Chapman et al., Phys. Rev. Lett. 75, 3783 (1995) (`papers/Chapman1995_scattering_ifm_prl95.pdf`, text and
the three figures), and D. Arsenović, M. Božić, A. S. Sanz, M. Davidović, arXiv:0905.2405 (`papers/Arsenovic2009_arXiv0905.2405.pdf`).
Text copies are in `papers/text/`. Kokorowski et al. 2001 was not part of this check (its PDF is still unread).

Tags: derived, numerical, read from a figure (by eye), stated in the paper.

## Agrees with the app as it was (0.5.0)

| quantity | paper | app | tag |
|---|---|---|---|
| layout | three-grating Mach-Zehnder, orders 0 and +1 behind G1, laser between G1 and G2 (Fig. 1) | same; default layout | stated |
| grating period, spacing | 200 nm, 65 cm | 200 nm, 0.65 m (lab scale) | stated |
| atom, light | sodium; σ⁺ light on F=2, m_F=2 → F'=3, m_F'=3 | same closed transition | stated |
| path separation | d = z λ_dB / λ_g, z from G1 | same formula; 40.3 µm at G2, d = λ at z = 9.5 mm | derived (tests/model.test.mjs) |
| recoil | Δk_x from 0 to 2k, mean 1k; radiation pattern of a dipole (inset of Fig. 2, raised at both ends) | Δk = k0 (1 − u), P(u) = (3/8)(1 + u²) | stated; arXiv:0905.2405 Eq. (26) is the same function |
| contrast | modulus of the Fourier transform of P(Δk_x) | \|β(d)\| | engine β = Eq. (29) of arXiv:0905.2405 × exp(−i k0 d) to 9e-15 (300 points) |
| first zero | "about half the photon wavelength"; exactly λ/2 only for isotropic emission | 0.4367 λ | derived |
| phase | slope 2π per λ for small d (mean push 1ħk); Δφ = Δk_x d | pattern shift k0 d, jump π at each zero | derived; sign of φ in the app is −Δk d because the +1 packet carries e^{i k_g x} |
| push direction | laser along +x, atoms deflected toward the diffracted order (Fig. 1) | same | read from Fig. 1 |
| deflection at G3 | Δx = (2L − z) Δk_x / k_atom, "100–200 fringes" | 54.7 µm = 274 periods for 2ħk0 near G1, so 137 for the mean push | derived |
| one fixed push | pattern shifted, contrast unchanged (Eq. 1; arXiv:0905.2405 Eq. 24) | "Sort by photon record": V = 1 inside a record | numerical (tests) |
| regained contrast | by position at the third grating, which measures Δk_x | "Detector slit" (Expert) | stated |
| beam speed | 1400 m/s (cases I, II and the beam-profile inset); 3200 m/s for case III | 1400 m/s default, slider to 3000 | stated. The Letter does not give the speed of the Fig. 2 runs; arXiv:0905.2405 uses 1400 m/s (k = 5.09067e11 /m, 0.45 % above m v / hbar for the mass of 23Na, 5.068e11 /m) |

## Differed or was missing (fixed in 0.6.0)

1. **How the fringes were recorded.** The paper counts the atoms transmitted through the third grating while the gratings are
   moved; nothing in the experiment resolves 200 nm stripes on a screen. The Basic text said "the atoms land in fringes". Now it
   says how the experiment read the fringes and that the app's screen stands in for the third grating; the folded plot is the
   measured quantity. The label on the stage stays "grating 3 · screen".
2. **One photon per atom.** Stated in the paper: laser focused to 15 µm (FWHM of the field) along the beam, 1 mm tall; transit
   shorter than the excited-state lifetime; power at the first maximum of the Rabi oscillation (π pulse); optical pumping about 95 %.
   None of this was on the page. Added to the Physics page (Basic in words, Standard with numbers). Derived: transit 10.7 ns;
   during one 16.2 ns lifetime the atom travels 23 µm and d changes by 1.4 nm, so "all photons at one plane" is good to 0.002 λ.
3. **The data are not the one-photon curve.** The best fit of Fig. 2 has 5 % of the atoms scattering no photon and 18 % two.
   New Expert option "Photon number: 1995 fit". Numerical: minimum 2.5 % at 0.417 λ (one photon: zero at 0.437 λ), first
   return 29.8 % at 0.641 λ (one photon: 33.6 % at 0.674 λ). Read from Fig. 2: solid curve minimum near 0.42 λ, return about
   0.28 near 0.63 λ. The residual difference is within what the eye reads and the paper's velocity averaging.
4. **The phase was measured too** (lower panel of Fig. 2). New plot "Fringe shift against path separation" (Standard), with the
   runs as dots. With the 1995 fit the sawtooth is rounded, as the solid curve in the paper.
5. **Speed spread.** Paper: "< 4 % rms" (checked on the page image; the text layer loses the symbol). The page said the default
   2 % was "not from the papers". Now it quotes the bound; default stays 2 %.
6. **Laser-off contrast.** Paper: typically 20 %. Page said "well below 1". Now the number, and that every V on the page is relative.
7. **Open fraction of the gratings (was open item P10).** A third grating with slits of width w multiplies the contrast by
   sinc(π w / d_g) with the laser on and off alike, so the relative contrast does not depend on it (derived: convolution of
   1 + V cos(k_g x + φ) with a slit). arXiv:0905.2405 takes w = 100 nm and 24 illuminated slits. No change to the model is needed.
8. **Emission pattern (was open item P9).** σ⁺ light on the cycling transition, laser along x: the emitted photon is σ⁺ about x,
   pattern (3/16π)(1 + cos²θ) about x, which is P(u) = (3/8)(1 + u²). The engine's pattern is the experiment's. Closed.
9. **Regained contrast in numbers.** Paper: 10 µm collimating slits (85 cm apart) and a 10 µm slit at the third grating, in place
   of 40 µm slits and a 50 µm grating; "over 60 % of the lost contrast" regained at d ≈ λ/2; case I (forward) and II at
   1400 m/s, case III (backward) at 3200 m/s; phase slopes about 0, 3π, 4π per λ. Read from Fig. 3: case I contrast about 0.63
   at 0.5 λ; laser-off beam about 30 µm wide at G3, laser-on profile out to about 65 µm. The page now gives these numbers.
   The app's slit regains nearly all (model 102 % at 20 % of the screen) because its teaching-scale beam (1.2 µm) is narrow
   against the spread of deflections (4.1 µm); at the widest beam the control allows (3 µm) the model gives 92 %.
10. **Sources.** The grating numbers were credited to arXiv:1006.0450; they are in the 1995 Letter itself. Source list corrected.

## Not changed, and why

- **Case I, II, III presets**: done in 0.9.0, see the last section.
- **d < 0** (laser in front of G1): the paper shows no effect there. The slider stops at 0.02 λ; the page says so in a sentence.
- **Kokorowski 2001 detector acceptance κ_d**: done in 0.9.0, see the last section. The numbers 1.63 and 2.01 k0 that stood here were not the
  engine's result for the paper's inputs; those are 1.87 and 2.53 k0.
- **Default speed spread** stays 2 % (inside the paper's bound); all recorded checks of 0.5.0 were made with it.

## First screen (Basic), measured with checks/first.cjs at 1440 × 1000

| | words | stage share |
|---|---|---|
| Gas Decoherence (reference) | 133 | 45.6 % |
| Photon Scattering 0.4.1 | 144 | 41.9 % |
| Photon Scattering 0.5.0 | 181 | 37.5 % |
| Photon Scattering 0.6.0 | 139 | 41.8 % (stage and screen strip together 55.5 %) |

Laser presets and "Scan the laser" moved to Standard; the V and D plot is folded at Basic (one click opens it) and open at
Standard and Expert; the stage question is one sentence; the screen strip is 260 px wide (was 300) and the folded plot 150 px
high (was 172). Controls at Basic under the shared ones: path separation, laser on, follow one atom, send 1,000, sort, the
plot's title.

At 1280 × 720: 139 words, stage 32.6 % (0.5.0: 178 words, 27.9 %; Gas Decoherence 133 words, 37.3 %).

## Added in 0.9.0 (11 Dec 2026): the numbers new to the page

Kokorowski et al., PRL 86, 2191 (2001), read in full from the LaTeX source of arXiv:quant-ph/0009044 (v. Jan 2001; equation and figure
numbers of that source). The DOI resolves to this paper. "Text" below means the printed sentence, no equation.

| number on the page | value | source | tag |
|---|---|---|---|
| detector acceptance κ_d | 3.3(1) k0 | 2001, text after Fig. 3 | quoted |
| 1/κ'² = 1/κ² + 1/κ_d² | | 2001, same sentence | quoted; derived as the Gaussian limit of visibilityAccepted |
| n̄, σ_n of the two decays | 4.8(2), 1.8(1); 8.1(3), 3.5(1) | 2001, caption of Fig. 4 | quoted |
| κ' of the app | 1.88 and 2.54 k0 | engine, fit of exp(−κ'²d²/2) to the exact curve, 0 < d < 0.2 λ | numerical |
| κ' calculated in the paper | 1.8(1) and 2.5(1) k0 | 2001, text before Fig. 4 | quoted; the app agrees |
| κ' fitted in the paper | 1.71(5) and 2.39(5) k0 | 2001, same sentence | quoted; **the app is 0.17 and 0.15 k0 higher**, outside ±0.05, 1.6 and 1.4 times the two errors (0.1, 0.05) combined |
| slits 10 µm, 85 cm apart, gratings 65 cm | | 1995, p. 3784 and p. 3785 | quoted |
| beam at the third grating | trapezoid, 10 µm top, 40.6 µm foot | box·box from those slits, second slit at G1 (assumed) | derived; inset of Fig. 3 read: 10 and 37 |
| place of the slit, case I | 7.7 µm | arrow in the inset of Fig. 3, ±1 µm | read from a figure |
| V in case I at d = 0.25, 0.5, 0.75, 1 λ | 0.92, 0.70, 0.45, 0.26 | engine, nothing fitted | numerical; curve of Fig. 3 read 0.93, 0.71, 0.47, 0.28 (±0.02); data near 0.5 λ about 0.64 |
| regained at λ/2, case I | 64 % | (V_I − V)/(1 − V) with V = 0.171 (1995 fit) | numerical; 1995, p. 3785: "over 60%" |
| place of the slit, case II | 41 µm | mean accepted push 1.5 ħk0, 1995, p. 3786 | set to the text; the arrow II reads 31 µm, which gives 1.16 ħk0 |
| place of the slit, case III | 28 µm | not in the paper | fitted to V(λ/2) = 0.44 of the curve in Fig. 3; the app gives 0.41 |

- **Open: the size of the deflection.** The printed numbers give 27.4 µm per ħk0 at the third grating (1400 m/s). The two humps of the laser-on
  profile in the inset of Fig. 3 are about 24 µm apart, where the printed numbers give 31 µm; 24 µm per ħk0 would fit. The same 12 % would move
  the arrow II toward the 1.5 ħk0 of the text. The app keeps the printed numbers.
- **σ_k in the 2001 paper.** The text says "σ_k = (2/5) k0 is the rms transverse momentum". The dipole pattern gives the variance (2/5) k0², an rms of
  0.63 k0 (derived; the same pattern gives the single-photon curve both papers measured). With 2/5 read as the rms, κ' would be 1.71 and 2.46 k0,
  the first equal to the fit. The app keeps the derived variance.

## Added in 0.11.0 (11 Dec 2026): the points of Fig. 2
| number | value | source | tag |
|---|---|---|---|
| calibration | 367.75 px per unit of d / lambda, 434 px per unit of contrast, shear 2.5 px | tick marks on all sides of the frame, page image at 381 dots per inch | read from the figure |
| test of the calibration | the dashed line of the figure lies on the engine's one-photon curve to 1.3 px rms (73 dashes; 0.003 in contrast) | independent of the points | numerical |
| points | 92 (85 with d >= 0), spacing 0.0227 | upper panel of Fig. 2 | read from the figure, twice |
| two readings | marker centre against midpoint of the error bar: 0.004 rms, 0.015 at most | | numerical |
| distance from the 1995 fit | 1.03 error bars rms; 57 of 85 within one bar, 81 within two; mean offset -0.001 | photon numbers of the caption (5 %, 18 %) | numerical, nothing fitted here |
| distance from the one-photon curve | 2.10 error bars rms | | numerical |
The paper does not say what its error bars stand for; 57 of 85 within one bar (67 %) is what one standard deviation would give.
