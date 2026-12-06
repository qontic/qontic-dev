# Gas Decoherence: notes

The readouts, worked examples and glossary that go with the Physics tab.

## The readouts

p₀ and p/p₀ (Advanced)the 1/e pressure in the chosen rate model, and complete collisions per flight; V/V₀ = e−p/p₀.
Kicks of the teaching modeln̄ = κ neff, where neff = p/p₀, reduced in the van der Waals model by its small overlap I₁ (see the decoherence factor).
Γtotthe total collision rate n σeff v with the Eq. 6 cross-section, per ms.
z ÷ N (under the stage)how much the beam axis is compressed on the stage relative to the transverse axis (about 30,000; the flight 2L/v = 3.76 ms at 117 m/s is shown in 14 s at speed 1×).
λth(gas)the thermal wavelength of the gas, where the localisation rate turns from Δx² to saturation.
γ (Orthodox, under the stage); γ and purity (Molecule panel)the two-path record model of the molecule in view.
Detector Nclicks in the counted screen, for all molecules or the chosen record class; after a parameter change the previous histogram stays as a labelled ghost until Reset.
Computed / illustrativecomputed: the carpet, the wave of the molecule in view, its reduced state, the Pilot Wave positions, γ and the record weights. Drawn for orientation and named in the captions (Display → Labels): the gas atoms crossing the beam, the scattered atom or wavelets at a collision, the source dot.

Count positions in a conditional 3D slice
Pause after G2. The mesh follows one incident packet and its sampled gas kicks. The positions beyond G2 use the transmitted state T₂ψ divided by its norm. The selected gold molecule can stop at the grating even when that transmitted component has nonzero weight. Each cyan bar counts equal probability ranks in a group of spatial cells. Its gold reference is N times their conditional probability. A window holding 46.6% of the probability should contain about 46,600 of 100,000 positions. The plotted total retains the probability outside the window. The counted screen samples a separate set of grating and collision histories.

Read the wavefront and one gas record
For a known kick q the molecular state becomes exp(iqx)ψ(x). Its density is continuous at impact. Its phase gradient changes by q and the dimensionless transverse velocity changes by 2Dq. In Pilot Wave the narrow colored edge shows that phase and arrows give the local direction. The conditional wave in the teaching model corresponds to the observed momentum-transfer record. The soft G2 mask transmits with probability |T₂(X)|².

For unobserved kicks average the outer products over q. The off-diagonal entry acquires E[exp(iq(x−x′))] = exp[−(x−x′)²/(8ℓ²)] for a Gaussian with standard deviation 1/(2ℓ). The same factor is the amplitude overlap of the two pointer densities shown in the Molecule panel, each with rms width ℓ. At a path separation 2ℓ the overlap is exp(−1/2) ≈ 0.607. After two independent such collisions it is exp(−1) ≈ 0.368. The pointer coordinate is an illustrative Gaussian realization of this kernel.

The in-flight kick tree groups q into its lower quarter, middle half and upper quarter. Given the recorded collision times, a central then an upper kick has probability 0.5 × 0.25 = 0.125. The separate landed-tree of records groups detected molecules by collision count and screen bin. Its fork angle encodes fringe reduction. Different count records are orthogonal even at small pressure. The drawing of an incoming and outgoing atom marks the sampled interaction time and position. A real deflection estimated from ħ/bₐ can carry a molecule many detector windows away; the gentler teaching kick keeps conditional phase evolution visible.

## Worked examples

**1. How many methane molecules does a C₇₀ meet?** At p = 0.81 × 10⁻⁶ mbar = 8.1 × 10⁻⁵ Pa and 300 K, n = p/kBT = 1.96 × 10¹⁶ m⁻³. With σeff = 98.3 nm² (Eq. 6), nσeff·2L = 1.96 × 10¹⁶ × 9.83 × 10⁻¹⁷ × 0.44 = 0.85 collisions per flight, so V/V₀ = e−0.85 = 0.43 by Eq. 6. The measured p₀ = 0.81 gives exactly one collision and e−1 = 0.37.

**2. Does one collision tell the paths apart?** The paths that make the fringe are up to ξ = λL/d = 4.06 pm × 0.22 m / 0.991 µm = 0.90 µm apart. The van der Waals momentum transfer resolves about bA ≈ 1.6 nm: three orders of magnitude finer. Only a collision within about a tenth of a per cent of the flight from G1 or from G3 (where the paths are less than a few nm apart) leaves coherence behind; averaged over the flight that is I ≈ 0.002.

**3. A hotter gas.** At 600 K and the same pressure n halves and σeff grows by 20.3 = 1.23: 2−0.7 = 0.62 times as many collisions. At the methane p₀: V/V₀ = e−0.62 = 0.54 instead of 0.37.

**4. Why κ = 1.16?** For Gaussian kicks with ℓ = 50 nm, I₁ = √(2π) × 0.05 × erf(0.90/0.141)/0.90 = 0.139. So R₁ = e−n̄(1−0.139), and e−1 needs n̄ = 1/0.861 = 1.162.

**5. How many clicks for a 5 % measurement?** σV ≈ √(2/N). With V ≈ 0.2 (methane near p₀), 5 % of V is 0.01, so N ≈ 2/0.01² = 20 000 clicks, about 56 000 molecules launched (36 % pass G2).

## Glossary

Coherencethe off-diagonal part of the density matrix, ρ(x, x′) with x ≠ x′: what makes interference possible.
Decoherenceloss of that coherence for a system because its environment holds a record that distinguishes the alternatives.
Decoherence function η(r)the factor by which one collision multiplies coherence between points a distance r apart.
Density matrix ρthe state of a system that may be entangled with something else or prepared at random; ρ = |ψ⟩⟨ψ| for a pure state.
Reduced density matrixρ of a part, obtained by summing (tracing) over the rest.
Purity Tr ρ²1 for a pure state, ½ for a two-level system with no coherence.
Entanglement entropy−Tr ρ log₂ ρ of the reduced state of one part of a pure joint state; 1 bit for a complete two-path record.
Fringe visibility V2|c₁|/c₀, the relative size of the first harmonic of the pattern.
p₀the pressure at which V/V₀ = 1/e: one complete collision per flight.
σeffeffective cross-section ⟨vrelσ⟩/v.
C₆strength of the van der Waals attraction −C₆/r⁶ between C₇₀ and a gas molecule.
Talbot length LTd²/λ, where a periodic wave re-images itself.
Thermal wavelength λthh/√(2π mg kBT): the scale below which one gas collision hardly tells two places apart.
Flight fraction sz/2L: 0 at G1, ½ at G2, 1 at G3.
Conditional wavethe wave of one particle with the other particles' positions put in: ψ(x) = Ψ(x, Y).
EquivariancePilot Wave positions distributed as |ψ|² stay so distributed.
Branch(Many Worlds) a term of the wave function that no longer interferes with the others because of a record.
Seedthe number that fixes all random numbers of a run.


---
