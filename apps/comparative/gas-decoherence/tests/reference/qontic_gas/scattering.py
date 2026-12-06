"""Gas collisions: how often they happen and how much coherence each one removes.

Three ways to set the collision rate (all scale with temperature and speed in the same way):
  measured  p₀ measured for each gas at 117 m/s and room temperature (Hackermüller et al. 2003, Table 1).
  theory    p₀ from the authors' full scattering theory (same table).
  vdw       p₀ computed here from the van der Waals constant C₆ alone (Hornberger et al. 2003, Eq. 6):
              σ(v_rel) = C_VDW (C₆/ħ v_rel)^(2/5)          eikonal total cross-section of V = −C₆/r⁶
              σ_eff = ⟨v_rel σ(v_rel)⟩ / v                 Maxwell average over the gas velocities
                    = C_VDW C_THERM (C₆/ħ)^(2/5) v_T^(3/5)/v · ₁F₁(−3/10; 3/2; −v²/v_T²),   v_T = √(2kT/m_gas)
              p₀ = k T / (2 L σ_eff)                       V/V₀ = exp(−p/p₀): p/p₀ collisions over the flight 2L

How much one collision decoheres: a collision at flight fraction s multiplies the coherence between the two paths that
form a fringe by η(ξ g(s)), where ξ = λL/d is their separation at G2 and g(s) = 2s before G2, 2(1 − s) after it
(the paths start together at G1 and meet again at G3). Over the flight this gives, for the n-th fringe harmonic,
    R_n = exp(−n̄ (1 − I_n)),   I_n = ∫₀¹ η(n ξ g(s)) ds.
  Gaussian teaching model  η(r) = exp(−r²/8ℓ²)  (kicks q with rms 1/2ℓ),  I = √(2π) ℓ erf(X/(2√2 ℓ)) / X,  X = nξ.
  van der Waals (eikonal)  η(r) = 1 − (1/σ) ∫ d²b [1 − cos(χ(b) − χ(b + r⊥))],  χ(b) = (3π/8) C₆ / (ħ v_rel b⁵),
                           averaged over the gas velocities; η falls to zero within a few nm, so I ≈ 0.002 and real
                           collisions are complete.
"""
import math
import numpy as np
from .params import HBAR, AMU, KB, MEV_NM6, H, M_C70_U, GASES, T_REF, V_REF, L_GRATING, ELL_REF, RATE_MODELS
from .numerics import hyp1f1

C_VDW = (4 * math.pi / 5) * (3 * math.pi / 8) ** 0.4 * math.gamma(0.6) * math.cos(0.2 * math.pi) / 0.4   # 8.0828
C_THERM = 2 / math.sqrt(math.pi) * math.gamma(1.8)            # ⟨|w|^(3/5)⟩ for a Maxwell gas, w in units of v_T: 1.0510
SIGMA_TILDE = (4 * math.pi / 5) * math.gamma(0.6) * math.cos(0.2 * math.pi) / 0.4   # σ / b_A², b_A = A^(1/5): 7.570


# ---------------------------------------------------------------- rates
def v_thermal(gas, T):
    """Most probable speed of the gas molecules √(2kT/m) (m/s)."""
    return math.sqrt(2 * KB * T / (GASES[gas]['m'] * AMU))


def sigma_vdw(gas, v_rel, strength=1.0):
    """Eikonal total cross-section (m²) of the C₇₀–gas van der Waals potential at relative speed v_rel
    (strength: a factor on C₆)."""
    return C_VDW * (strength * GASES[gas]['C6'] * MEV_NM6 / (HBAR * v_rel)) ** 0.4


def sigma_eff(gas, T=T_REF, v=V_REF, strength=1.0):
    """Effective cross-section ⟨v_rel σ⟩/v (m²): the Maxwell average whose two-term expansion is Hornberger et al.
    2003, Eq. 6 (closed form with ₁F₁)."""
    C6 = strength * GASES[gas]['C6'] * MEV_NM6
    vt = v_thermal(gas, T)
    u = v / vt
    return C_VDW * C_THERM * (C6 / HBAR) ** 0.4 * vt ** 0.6 / v * hyp1f1(-0.3, 1.5, -u * u)


def p0_vdw(gas, T=T_REF, v=V_REF, L=L_GRATING, strength=1.0):
    """1/e pressure from Eq. 6 in units of 10⁻⁶ mbar: p₀ = kT / (2 L σ_eff)."""
    return KB * T / (2 * L * sigma_eff(gas, T, v, strength)) * 1e4      # Pa -> 10⁻⁶ mbar


def p0_model(gas, T=T_REF, v=V_REF, model='measured', L=L_GRATING, strength=1.0):
    """1/e pressure (10⁻⁶ mbar) of a gas for the chosen rate model. 'measured' and 'theory' are the published values
    at 117 m/s, room temperature and L = 0.22 m; their change with T, v, L (and a C₆ factor) follows Eq. 6."""
    if model not in RATE_MODELS:
        raise ValueError('unknown rate model ' + str(model))
    if model == 'vdw':
        return p0_vdw(gas, T, v, L, strength)
    ref = GASES[gas]['p0'] if model == 'measured' else GASES[gas]['p0th']
    return ref * p0_vdw(gas, T, v, L, strength) / p0_vdw(gas, T_REF, V_REF)


def number_density(p, T):
    """Gas molecules per m³ at pressure p (10⁻⁶ mbar) and temperature T (K)."""
    return p * 1e-4 / (KB * T)


def collision_rate(gas, p, T, v, strength=1.0):
    """Collisions per second for one C₇₀ molecule: Γ = n ⟨v_rel σ(v_rel)⟩ = n σ_eff v (van der Waals cross-section)."""
    return number_density(p, T) * sigma_eff(gas, T, v, strength) * v


# ---------------------------------------------------------------- geometry of the two paths that form a fringe
def de_broglie(v, mass=M_C70_U):
    """de Broglie wavelength of the molecule (µm)."""
    return H / (mass * AMU * v) * 1e6


def path_separation(d, v, L=L_GRATING, mass=M_C70_U):
    """Separation ξ = λL/d (µm) at G2 of the two paths that form the first fringe harmonic at G3."""
    return de_broglie(v, mass) * L * 1e6 / d


def g_path(s):
    """Path separation along the flight in units of ξ: 2s before G2, 2(1 − s) after it."""
    s = np.asarray(s, dtype=float)
    return np.where(s < 0.5, 2 * s, 2 * (1 - s))


# ---------------------------------------------------------------- the Gaussian teaching model
def eta_gauss(r, ell):
    return np.exp(-np.asarray(r, dtype=float) ** 2 / (8 * ell ** 2))


def I_gauss(ell, X):
    """∫₀¹ η(X g(s)) ds for η(r) = exp(−r²/8ℓ²): the share of a collision that does not decohere."""
    if X <= 1e-12:
        return 1.0
    return math.sqrt(2 * math.pi) * ell * math.erf(X / (2 * math.sqrt(2) * ell)) / X


def kappa(d, v, L=L_GRATING, mass=M_C70_U):
    """Kicks of the teaching model (ℓ = 50 nm) per complete collision, for paths ξ = λL/d apart: 1 / (1 − I)."""
    return 1.0 / (1.0 - I_gauss(ELL_REF, path_separation(d, v, L, mass)))


# ---------------------------------------------------------------- the van der Waals (eikonal) decoherence function
_ETA_TABLE = {}


def eta_vdw_universal(h=0.01, rmax=4.0, nr=81, bcut=0.45):
    """η̃(r̃) for the eikonal phase χ̃ = 1/b̃⁵ (lengths in b_A = A^(1/5), A = (3π/8) C₆/ħv_rel).
    Where a phase exceeds 1/bcut⁵ (≈ 54) the cosine is averaged to 0. Returns (r̃, η̃, σ̃ computed on the grid)."""
    key = (h, rmax, nr, bcut)
    if key in _ETA_TABLE:
        return _ETA_TABLE[key]
    rr = np.linspace(0, rmax, nr)
    ext = 3.5
    xb = np.arange(-ext, ext + rmax + h / 2, h)
    yb = np.arange(0, ext + h / 2, h) + h / 2           # symmetric in y: integrate y > 0 and double
    B2 = xb[None, :] ** 2 + yb[:, None] ** 2
    with np.errstate(divide='ignore'):
        chi0 = np.where(B2 > bcut ** 2, B2 ** -2.5, np.inf)
    sig = 2 * 2 * float(np.sum(np.where(np.isfinite(chi0), 1 - np.cos(np.where(np.isfinite(chi0), chi0, 0)), 1.0))) * h * h
    eta = []
    for r in rr:
        if r < h:                                        # no separation: the gas cannot tell the two paths apart
            eta.append(1.0)
            continue
        B2r = (xb[None, :] - r) ** 2 + yb[:, None] ** 2
        with np.errstate(divide='ignore'):
            chir = np.where(B2r > bcut ** 2, B2r ** -2.5, np.inf)
        fin = np.isfinite(chi0) & np.isfinite(chir)
        f = np.where(fin, 1 - np.cos(np.where(fin, chi0, 0) - np.where(fin, chir, 0)), 1.0)
        # the far tail outside the box: 1 − cos(Δχ) ≈ Δχ²/2 is negligible beyond |b| = 3.5 (Δχ < 10⁻²)
        eta.append(1 - 2 * float(np.sum(f)) * h * h / sig)
    out = (rr, np.clip(np.array(eta), 0, 1), sig)
    _ETA_TABLE[key] = out
    return out


_IVDW = {}


def vdw_samples(gas, T, v, n=20000, seed=12345):
    """Gas velocities relative to the C₇₀ (moving along z at v), drawn from the Maxwell distribution and weighted by the
    collision rate v_rel σ(v_rel) ∝ v_rel^(3/5). Returns (v_rel, sinθ to the grating axis x, weights)."""
    rng = np.random.default_rng(seed)
    sd = v_thermal(gas, T) / math.sqrt(2)
    g = rng.normal(0, sd, (n, 3))
    g[:, 2] -= v
    vr = np.sqrt(np.sum(g * g, axis=1))
    sin = np.sqrt(np.clip(1 - (g[:, 0] / vr) ** 2, 1e-12, 1))
    w = vr ** 0.6
    return vr, sin, w / w.sum()


def sigma_eff_mc(gas, T=T_REF, v=V_REF, n=200000):
    """Monte Carlo value of ⟨v_rel σ(v_rel)⟩ / v (checks the closed form of Eq. 6)."""
    rng = np.random.default_rng(7)
    sd = v_thermal(gas, T) / math.sqrt(2)
    g = rng.normal(0, sd, (n, 3))
    g[:, 2] -= v
    vr = np.sqrt(np.sum(g * g, axis=1))
    return float(np.mean(vr * sigma_vdw(gas, vr)) / v)


def I_vdw(gas, T, v, X, strength=1.0):
    """∫₀¹ η_vdw(X g(s)) ds averaged over the collisions (X in µm): the share of a real collision that does not
    decohere paths X apart at G2."""
    key = (gas, round(T, 2), round(v, 3), round(X, 5), round(strength, 4))
    if key in _IVDW:
        return _IVDW[key]
    rr, eta, _ = eta_vdw_universal()
    cum = np.concatenate([[0], np.cumsum(0.5 * (eta[1:] + eta[:-1]) * np.diff(rr))])
    vr, sin, w = vdw_samples(gas, T, v)
    A = (3 * math.pi / 8) * strength * GASES[gas]['C6'] * MEV_NM6 / (HBAR * vr)
    bA = A ** 0.2 * 1e6                                  # µm
    R = X * 1e0 * sin / bA                               # the path separation in units of b_A
    # (1/X) ∫₀^X η̃(r sinθ / b_A) dr = (b_A / (X sinθ)) C(R),  C(R) = ∫₀^R η̃,  C = C(r̃_max) beyond the table
    C = np.interp(R, rr, cum, right=cum[-1])
    val = float(np.sum(w * np.minimum(1.0, bA * C / (X * sin))))
    _IVDW[key] = val
    return val


def b_A(gas, v_rel):
    """Length scale (nm) of the van der Waals eikonal phase, A^(1/5)."""
    return ((3 * math.pi / 8) * GASES[gas]['C6'] * MEV_NM6 / (HBAR * v_rel)) ** 0.2 * 1e9


# ---------------------------------------------------------------- collisions per molecule for the simulation
def rate_info(gas, p, T, v, d, model='measured', v_I=None, L=L_GRATING, mass=M_C70_U, strength=1.0):
    """Everything the page reports about the collisions of one molecule at speed v.
    n_complete = p/p₀: collisions per molecule if each removed the coherence completely (what V/V₀ = e^(−p/p₀) means);
    n_eff: the same corrected for the small part a real collision leaves (rate model 'vdw' only);
    n_sim = κ n_eff: kicks of the teaching model (ℓ = 50 nm) that remove the same coherence.
    rate_model_per_ms: complete collisions per ms in the chosen model (n_complete over the flight time 2L/v);
    rate_vdw_per_ms: all collisions per ms with the Eq. 6 cross-section. v_I: the speed at which the tiny I_vdw is
    evaluated (the mean speed, so that a spread of speeds does not need one Monte Carlo average per speed)."""
    if gas == 'none' or p <= 0:
        return {'p0': None, 'n_complete': 0.0, 'n_eff': 0.0, 'n_sim': 0.0, 'kappa': kappa(d, v, L, mass), 'I_vdw': 0.0,
                'density_m3': 0.0, 'rate_model_per_ms': 0.0, 'rate_vdw_per_ms': 0.0}
    p0 = p0_model(gas, T, v, model, L, strength)
    nc = p / p0
    vI = v if v_I is None else v_I
    iv = I_vdw(gas, T, vI, path_separation(d, vI, L, mass), strength) if model == 'vdw' else 0.0
    ne = nc * (1 - iv)
    k = kappa(d, v, L, mass)
    return {'p0': p0, 'n_complete': nc, 'n_eff': ne, 'n_sim': k * ne, 'kappa': k, 'I_vdw': iv,
            'density_m3': number_density(p, T), 'rate_model_per_ms': nc / (2 * L / v * 1e3),
            'rate_vdw_per_ms': collision_rate(gas, p, T, v, strength) * 1e-3, 'flight_ms': 2 * L / v * 1e3}


def gas_table(T=T_REF, v=V_REF):
    """p₀ of every gas: measured, the authors' theory, and Eq. 6 computed here (10⁻⁶ mbar)."""
    rows = []
    for k, g in GASES.items():
        rows.append({'gas': k, 'name': g['name'], 'm': g['m'], 'C6': g['C6'], 'p0': g['p0'], 'dp0': g['dp0'], 'p0th': g['p0th'],
                     'p0vdw': p0_vdw(k, T, v), 'sigma_nm2': sigma_eff(k, T, v) * 1e18, 'vT': v_thermal(k, T),
                     'p0_T': p0_model(k, T, v, 'measured'), 'p0th_T': p0_model(k, T, v, 'theory')})
    return rows
