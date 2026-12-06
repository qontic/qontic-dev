"""Constants, data from the papers, parameter limits and defaults (one place for every number)."""
VERSION = '9.1'

H = 6.62607015e-34              # J s
HBAR = H / (2 * 3.141592653589793)
AMU = 1.66053906660e-27         # kg
KB = 1.380649e-23               # J/K
MEV_NM6 = 1.602176634e-22 * 1e-54   # 1 meV nm⁶ in J m⁶
M_C70_U = 840.77                # u (70 × 12.011 u)
M_C70 = M_C70_U * AMU           # kg
L_GRATING = 0.22                # m, G1–G2 = G2–G3 (Hornberger et al. 2003)
V_REF = 117.0                   # m/s, the speed of the 2003 measurements
T_REF = 300.0                   # K, room temperature of the 2003 measurements
G2_REF = 0.382                 # µm, effective G2 slit at d = 0.991 µm (fitted: vacuum G3-scan contrast 39.2 %, Fig. 2 fit)
ELL_REF = 0.05                  # µm, the default (and finest resolved) kick length ℓ

# Gas, mass (u), C₆ (meV nm⁶; Hornberger et al., PRL 90, 160401 (2003), Table I), measured p₀ ± error and the
# authors' full numerical theory (10⁻⁶ mbar; Hackermüller et al., Appl. Phys. B 77, 781 (2003), Table 1;
# L = 0.22 m, v = 117 m/s, room temperature).
GASES = {
    'H2': {'name': 'Hydrogen H₂', 'short': 'H₂', 'm': 2.016, 'C6': 0.80, 'p0': 0.46, 'dp0': 0.07, 'p0th': 0.73},
    'D2': {'name': 'Deuterium D₂', 'short': 'D₂', 'm': 4.028, 'C6': 0.77, 'p0': 0.80, 'dp0': 0.12, 'p0th': 0.92},
    'He': {'name': 'Helium', 'short': 'He', 'm': 4.003, 'C6': 0.31, 'p0': 1.07, 'dp0': 0.16, 'p0th': 1.38},
    'CH4': {'name': 'Methane CH₄', 'short': 'CH₄', 'm': 16.043, 'C6': 3.3, 'p0': 0.81, 'dp0': 0.12, 'p0th': 0.79},
    'Ne': {'name': 'Neon', 'short': 'Ne', 'm': 20.180, 'C6': 0.71, 'p0': 1.32, 'dp0': 0.20, 'p0th': 1.60},
    'N2': {'name': 'Nitrogen N₂', 'short': 'N₂', 'm': 28.014, 'C6': 2.1, 'p0': 1.15, 'dp0': 0.17, 'p0th': 1.13},
    'Ar': {'name': 'Argon', 'short': 'Ar', 'm': 39.948, 'C6': 2.3, 'p0': 1.08, 'dp0': 0.16, 'p0th': 1.18},
    'Kr': {'name': 'Krypton', 'short': 'Kr', 'm': 83.798, 'C6': 3.4, 'p0': 1.29, 'dp0': 0.19, 'p0th': 1.24},
    'Xe': {'name': 'Xenon', 'short': 'Xe', 'm': 131.293, 'C6': 5.1, 'p0': 1.06, 'dp0': 0.16, 'p0th': 1.15},
}

# Hornberger et al. 2003, Fig. 2 (CH₄, 117 m/s): [p (10⁻⁶ mbar), V (%), V_hi, V_lo], read off the published figure
# (error bars only where they show beyond the marker). An exponential fitted to these points: V₀ = 39.2 %, p₀ = 0.80.
FIG2 = [[0.029, 37.2], [0.103, 33.7], [0.155, 32.8], [0.194, 31.0], [0.307, 26.3], [0.355, 24.9], [0.439, 22.8],
        [0.561, 20.35], [0.651, 16.7, 18.3, 15.5], [0.740, 16.9], [0.834, 12.9, 14.7, 11.7], [0.947, 10.4, 11.6, 9.2],
        [1.126, 9.55, 10.9, 8.2], [1.329, 6.3, 8.1, 4.6], [1.626, 4.1, 6.1, 2.1], [1.921, 4.1, 6.1, 2.2], [2.375, 2.45, 5.1, 0.5]]
FIG2_FIT = {'V0': 39.2, 'p0': 0.80}

# Collision-rate models (see scattering.py)
RATE_MODELS = {
    'measured': 'measured p₀ (Hackermüller et al. 2003, Table 1): data-calibrated',
    'theory': "the authors' full scattering theory (Table 1, p₀ theory): predictive",
    'vdw': 'van der Waals formula from C₆ (Hornberger et al. 2003, Eq. 6), computed here: predictive',
}

# L: grating separation (m); a: open width of G1 and G3 (µm); mass: molecule mass (u; the C₆ values are those of C₇₀);
# det: rms position resolution of the teaching screen (µm); strength: factor on C₆ (a 'what if' on the interaction)
LIMITS = {'d': (0.7, 1.3), 'v': (90, 160), 'ell': (0.05, 1.0), 'g2': (0.2, 0.475), 'screen': (4, 12), 'npix': (10, 400),
          'p': (0, 3), 'T': (150, 600), 'M': (1, 2000), 'L': (0.10, 0.40), 'a': (0.20, 0.70), 'mass': (300, 2000),
          'det': (0, 0.3), 'strength': (0.25, 4.0)}
DEFAULTS = {'d': 0.991, 'v': V_REF, 'ell': ELL_REF, 'g2': G2_REF, 'screen': 10.0, 'npix': 100, 'gas': 'CH4', 'p': 0.5,
            'T': T_REF, 'model': 'measured', 'L': L_GRATING, 'a': 0.475, 'mass': M_C70_U, 'det': 0.0, 'strength': 1.0}
