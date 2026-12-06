"""Checks of the physics engine.  python check.py  (fast checks)  ·  python check.py --all  (also the slow ones)
pytest works too:  pytest -m "not slow"  ·  pytest
"""
import math, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    import pytest
    slow = pytest.mark.slow
except ImportError:                                    # check.py runs without pytest
    def slow(f):
        f.slow = True
        return f

from qontic_gas import scattering as sc, predict as pr, simulate as sim, environment as env, analysis as an, api
from qontic_gas.apparatus import Setup
from qontic_gas.params import GASES, FIG2_FIT, ELL_REF
from qontic_gas.numerics import fft, ifft

Q = dict(d=0.991, v=117, ell=0.05, g2=0.382, screen=10, npix=100, T=300, model='measured', dv=0)
_trapz = getattr(np, 'trapezoid', None) or np.trapz                 # NumPy 2 renamed trapz


def handle(path, **kw):
    q = dict(Q)
    q.update(kw)
    return api.handle(path, q)


# ---------------------------------------------------------------- collision rates and cross-sections
def test_eq6_constants():
    assert abs(sc.C_VDW - 8.0828) < 1e-3                       # eikonal van der Waals cross-section coefficient
    assert abs(sc.C_VDW * sc.C_THERM - 8.4946) < 1e-3          # Hornberger et al. 2003, Eq. 6
    assert abs(sc.sigma_eff('CH4') * 1e18 - 98.3) < 0.2        # nm²
    assert abs(sc.p0_vdw('CH4') - 0.958) < 0.005
    for g, row in GASES.items():                               # Eq. 6 is 18–25 % above the authors' full theory
        r = sc.p0_vdw(g) / row['p0th']
        assert 1.15 < r < 1.30, (g, r)


def test_eq6_closed_form_matches_monte_carlo():
    for g in ('H2', 'CH4', 'Xe'):
        for T in (150, 300, 600):
            a, b = sc.sigma_eff(g, T, 117), sc.sigma_eff_mc(g, T, 117)
            assert abs(a / b - 1) < 0.006, (g, T, a, b)


def test_eikonal_decoherence_function():
    rr, eta, sig = sc.eta_vdw_universal()
    assert abs(sig / sc.SIGMA_TILDE - 1) < 0.005               # optical theorem on the grid
    assert eta[0] == 1.0 and np.all(np.diff(eta) <= 1e-9) and eta[-1] < 0.005
    xi = sc.path_separation(0.991, 117)
    for g in GASES:
        assert 0 < sc.I_vdw(g, 300, 117, xi) < 0.005          # real collisions are complete


def test_temperature_and_speed_scaling():
    for g in GASES:                                            # every model scales with T and v as Eq. 6
        for m in ('measured', 'theory'):
            assert abs(sc.p0_model(g, 450, 130, m) / sc.p0_model(g, 300, 117, m) - sc.p0_vdw(g, 450, 130) / sc.p0_vdw(g, 300, 117)) < 1e-12
    # a light gas: collisions per flight ∝ T^(−7/10) at fixed pressure
    n = lambda T: 1 / sc.p0_model('H2', T, 117)
    assert abs(n(600) / n(300) - 2 ** -0.7) < 0.01
    # and the flight time: ∝ 1/v when v ≪ v_T
    assert abs(sc.p0_model('H2', 300, 150) / sc.p0_model('H2', 300, 100) - 1.5) < 0.01


def test_rate_numbers():
    r = sc.rate_info('CH4', 0.81, 300, 117, 0.991, 'measured')
    assert abs(r['n_complete'] - 1.0) < 1e-12
    assert abs(r['density_m3'] - 0.81e-4 / (1.380649e-23 * 300)) < 1e6
    assert abs(r['kappa'] - 1 / (1 - sc.I_gauss(ELL_REF, sc.path_separation(0.991, 117)))) < 1e-12
    v = sc.rate_info('CH4', 0.81, 300, 117, 0.991, 'vdw')
    assert abs(v['n_complete'] - 0.81 / sc.p0_vdw('CH4')) < 1e-12 and v['n_eff'] < v['n_complete']


# ---------------------------------------------------------------- the decoherence factor of a fringe
def test_I_gauss_formula():
    for ell in (0.05, 0.2, 0.8):
        for X in (0.3, 0.9, 1.8):
            s = np.linspace(0, 1, 200001)
            num = _trapz(sc.eta_gauss(X * sc.g_path(s), ell), s)
            assert abs(num - sc.I_gauss(ell, X)) < 1e-6
    assert sc.I_gauss(0.05, 0.0) == 1.0


def test_visibility_ratio_is_exp_minus_p_over_p0():
    for g in ('CH4', 'H2', 'Xe'):
        p0 = GASES[g]['p0']
        for p in (0.5 * p0, p0, 2 * p0):
            o = handle('predict', gas=g, p=p)
            assert abs(o['ratio'] - math.exp(-p / p0)) < 1e-9, (g, p, o['ratio'])
            assert abs(o['scan']['Vs'] / o['scan']['Vs0'] - math.exp(-p / p0)) < 1e-6
    o = handle('predict', gas='CH4', p=1.0, v=140)             # at another speed: p₀ scaled with Eq. 6
    assert abs(o['ratio'] - math.exp(-1.0 / sc.p0_model('CH4', 300, 140))) < 1e-9


def test_speed_spread_quadrature():
    """The prediction averages over the same clipped Gaussian the simulation draws speeds from."""
    S = Setup()
    z, w = pr.SPEED_NODES
    assert abs(w.sum() - 1) < 1e-10 and abs(np.sum(w * z)) < 1e-12 and abs(np.sum(w * z * z) / (1 - 2 * 0.5 * math.erfc(3 / math.sqrt(2))) - 1) < 0.01
    fine = []
    zz = np.linspace(-3, 3, 241)
    ww = np.exp(-zz ** 2 / 2)
    ww /= ww.sum()
    for zi, wi in zip(zz[::4], ww[::4] * 4):                        # a plain Riemann sum over 61 speeds
        Sv = Setup(v=117 * (1 + 0.2 * zi))
        fine.append(wi * pr.harmonics(Sv, pr.vacuum_slit(Sv)[0]))
    V_fine = pr.visibility(sum(fine))
    V = pr.visibility(pr.Beam(S, 0.2).vac())
    assert abs(V - V_fine) < 0.01, (V, V_fine)


def test_vacuum_contrast_matches_the_fit():
    o = handle('predict', gas='none')
    assert abs(o['scan']['Vs0'] - FIG2_FIT['V0'] / 100) < 0.002   # the effective G2 slit was fitted to this
    assert abs(o['transmission_G2'] - 0.355) < 0.005


def test_limits():
    assert handle('predict', gas='CH4', p=0.0)['ratio'] == 1.0
    assert handle('predict', gas='CH4', p=3.0)['ratio'] < 0.03
    soft = handle('predict', gas='CH4', p=1.0, ell=1.0)['ratio']      # gentle kicks cannot tell the paths apart
    assert soft > handle('predict', gas='CH4', p=1.0)['ratio'] + 0.2
    S = Setup()
    assert abs(0.22 / S.talbot_m - 0.909) < 0.002


@slow
def test_harmonic_factor_matches_density_matrix():
    """R₁ from the closed formula against the density matrix evolved with the collision map (K expansion, midpoint
    steps in s). The discretisation error falls about linearly with the step; at 160 steps it is below 2.5 %."""
    S = Setup(N=384, W=8.0)
    xi = sc.path_separation(S.d, S.v)
    errs = {}
    for steps in (80, 160):
        diags = pr.collision_patterns(S, steps=steps, K=6)
        c0 = pr.harmonics(S, diags[-1][0])
        e = []
        for nbar in (0.5, 1.2, 2.5):
            c = pr.harmonics(S, pr.slit_density(diags, steps, steps, nbar, K=6))
            R1 = abs(c[1] / c[0]) / abs(c0[1] / c0[0])
            e.append(abs(R1 / math.exp(-nbar * (1 - sc.I_gauss(S.ell, xi))) - 1))
        errs[steps] = e
    assert max(errs[160]) < 0.025, errs
    assert all(b < 0.7 * a for a, b in zip(errs[80], errs[160])), errs      # converges as the steps shrink


# ---------------------------------------------------------------- the collision map
def test_collision_map_is_completely_positive_and_trace_preserving():
    rng = np.random.default_rng(3)
    x = np.linspace(-2, 2, 64)
    ell = 0.1
    E = sc.eta_gauss(x[:, None] - x[None, :], ell)
    assert np.linalg.eigvalsh(E).min() > -1e-10              # η is a positive-definite kernel (Bochner)
    for _ in range(5):
        A = rng.normal(size=(64, 64)) + 1j * rng.normal(size=(64, 64))
        rho = A @ A.conj().T
        rho /= np.trace(rho)
        out = E * rho
        assert abs(np.trace(out) - 1) < 1e-12
        assert np.linalg.eigvalsh(out).min() > -1e-12
    # Kraus form: the average over kicks q ~ N(0, 1/(2ℓ)²) of e^(iqx) ρ e^(−iqx') is the same map
    # (Gauss–Hermite quadrature over q, on separations up to 0.6 µm where it converges)
    z, w = np.polynomial.hermite_e.hermegauss(120)
    q = z / (2 * ell)
    w = w / w.sum()
    xs = np.linspace(-0.3, 0.3, 41)
    K = sum(wi * np.exp(1j * qi * (xs[:, None] - xs[None, :])) for qi, wi in zip(q, w))
    assert np.abs(K - sc.eta_gauss(xs[:, None] - xs[None, :], ell)).max() < 1e-9


def test_kicks_keep_the_density_and_follow_p_of_q():
    S = Setup()
    psi = S.packet(0, 0.05)[0]
    k = psi * np.exp(1j * 7.0 * S.x)
    assert np.allclose(np.abs(k), np.abs(psi))
    d = sim.draws(S, 3, 0, lambda v: 0.0)
    qs = np.concatenate([sim.draws(S, 11, i, lambda v: 3.0)['q'] for i in range(4000)])
    assert abs(np.std(qs) * 2 * S.ell - 1) < 0.03 and abs(np.mean(qs)) < 0.03 / (2 * S.ell)


def test_poisson_number_of_collisions():
    S = Setup()
    n = np.array([len(sim.draws(S, 5, i, lambda v: 1.7)['times']) for i in range(6000)])
    assert abs(n.mean() - 1.7) < 3 * math.sqrt(1.7 / 6000)
    assert abs(n.var() / n.mean() - 1) < 0.06
    t = np.concatenate([sim.draws(S, 5, i, lambda v: 1.7)['times'] for i in range(3000)])
    assert abs(t.mean() - 0.5) < 0.01 and t.min() >= 0 and t.max() < 1      # uniform along the flight


# ---------------------------------------------------------------- waves, positions and runs
def test_free_flight_is_unitary_and_composes():
    S = Setup()
    psi = S.packet(0, 0.1)[0]
    a = sim._step_row(S, sim._step_row(S, psi, S.D, 0.23), S.D, 0.41)
    b = sim._step_row(S, psi, S.D, 0.64)
    assert np.abs(a - b).max() < 1e-12
    assert abs(np.sum(np.abs(b) ** 2) * S.dx - 1) < 1e-12


def test_equal_quantile_positions_follow_the_born_rule():
    """One entry place, 100 000 quantiles: X(1) follows |ψ(1)|² (KS distance at the statistical level)."""
    S = Setup()
    psi = S.packet(0, 0.05)[0]
    half = np.exp(-1j * S.D * S.kx ** 2 * 0.5)
    p1 = ifft(fft(psi) * half)
    rng = np.random.default_rng(2)
    N = 100000
    uq = rng.random(N)
    c1 = sim.cdf_rows(S, np.abs(p1) ** 2)[None, :]
    Xg = sim.position_of_quantile(S, np.repeat(c1, N, 0), uq)
    alive = rng.random(N) < S.T2[sim.cell_of(S, Xg)] ** 2
    p2 = p1 * S.T2
    assert abs(alive.mean() - np.sum(np.abs(p2) ** 2) / np.sum(np.abs(p1) ** 2)) < 3 * math.sqrt(0.25 / N)
    c2 = sim.cdf_rows(S, np.abs(p2) ** 2)[None, :]
    uq2 = sim.quantile_of_position(S, np.repeat(c2, alive.sum(), 0), Xg[alive])
    p3 = ifft(fft(p2) * half)
    c3 = sim.cdf_rows(S, np.abs(p3) ** 2)
    X1 = sim.position_of_quantile(S, np.repeat(c3[None, :], alive.sum(), 0), uq2)
    edges = S.x - S.dx / 2 + S.dx
    D = an.ks_distance(X1, edges, c3)
    assert D < 1.63 / math.sqrt(alive.sum()), D                  # 99 % level


def test_fast_runs_equal_animated_runs():
    for kw in (dict(gas='CH4', p=0.8), dict(gas='Xe', p=1.2, model='vdw', T=450, dv=0.1, g3=0.3), dict(gas='H2', p=2.5)):
        a = handle('batch', M=120, seed=7, first=500, **kw)
        b = handle('batch', M=120, seed=7, first=500, fast=1, **kw)
        for m, h, i, n in zip(a['mols'], b['hit'], b['ion'], b['ncol']):
            assert (m['hit'] is None) == (h is None)
            if h is not None:
                assert abs(m['hit'] - h) < 1e-9
            assert m['ion'] == i and len(m['cols']) == n


def test_seeds_replay_and_single_molecules():
    a = handle('batch', gas='CH4', p=1.0, M=40, seed=3, first=0, fast=1)
    b = handle('batch', gas='CH4', p=1.0, M=40, seed=3, first=0, fast=1)
    assert a['hit'] == b['hit']
    one = handle('batch', gas='CH4', p=1.0, M=1, seed=3, first=17)       # molecule 17 alone = molecule 17 of the run
    assert one['mols'][0]['hit'] == a['hit'][17] and one['mols'][0]['i'] == 17
    c = handle('batch', gas='CH4', p=1.0, M=40, seed=4, first=0, fast=1)
    assert c['hit'] != a['hit']


def test_views_do_not_enter_the_engine():
    a = handle('batch', gas='CH4', p=1.0, M=30, seed=9, first=0, fast=1)
    for view in ('orthodox', 'pilot', 'mw'):
        assert handle('batch', gas='CH4', p=1.0, M=30, seed=9, first=0, fast=1, view=view, readGas=1)['hit'] == a['hit']


def test_frames_do_not_change_the_clicks():
    S1, S2 = Setup(frames=120), Setup(frames=60)
    nb = lambda v: 1.5
    a = sim.run(S1, 60, 0, 5, nb, fields=False)
    b = sim.run(S2, 60, 0, 5, nb, fields=False)
    for m1, m2 in zip(a['mols'], b['mols']):
        assert (m1['hit'] is None) == (m2['hit'] is None)
        if m1['hit'] is not None:
            assert abs(m1['hit'] - m2['hit']) < 1e-9


def test_stopped_and_detected_shares():
    b = handle('batch', gas='none', M=4000, seed=1, first=0, fast=1)
    f = np.mean([h is not None for h in b['hit']])
    assert abs(f - handle('predict', gas='none')['transmission_G2']) < 3 * math.sqrt(0.25 / 4000)


# ---------------------------------------------------------------- the followed molecule and its records
def test_two_path_model_matches_the_state_vector():
    rng = np.random.default_rng(4)
    for n in range(1, 8):
        g = rng.random(n)
        u = env.unitary_records(list(g))
        s = env.summary(float(np.prod(g)))
        assert abs(u['purity'] - s['purity']) < 1e-9 and abs(u['entropy_bits'] - s['entropy_bits']) < 1e-9
        assert abs(u['overlap'] - np.prod(g)) < 1e-12


def test_average_record_overlap_is_the_fringe_factor():
    """⟨Π γ_j⟩ over Poisson collisions at uniform places = R₁ (Monte Carlo of the two-path model)."""
    S = Setup()
    nbar, rng = 1.3, np.random.default_rng(8)
    vals = []
    for _ in range(40000):
        t = rng.random(rng.poisson(nbar))
        vals.append(env.two_path(S, list(t), S.ell)['gamma'])
    R1 = env.ensemble_coherence(nbar, S.ell, sc.path_separation(S.d, S.v))
    assert abs(np.mean(vals) - R1) < 4 * np.std(vals) / math.sqrt(len(vals))


@slow
def test_single_molecule_fringe_factor_from_its_density_matrix():
    """One molecule, one unread collision: the first harmonic of its reduced density (full grid) is γ = η(ξ g(s))."""
    S = Setup(N=512, W=12.0)
    x, kx = S.x, S.kx
    psi = S.packet(0, 0.0)[0]
    eta = sc.eta_gauss(x[:, None] - x[None, :], S.ell)

    def step(r, dt):
        ph = np.exp(-1j * S.D * kx ** 2 * dt)
        r = ifft(fft(r, axis=0) * ph[:, None], axis=0)
        return ifft(fft(r, axis=1) * np.conj(ph)[None, :], axis=1)

    def final(sc_):
        r, t = np.outer(psi, psi.conj()), 0.0
        for tt, kind in sorted(([(sc_, 'c')] if sc_ is not None else []) + [(0.5, 'g')]):
            r = step(r, tt - t)
            t = tt
            r = r * eta if kind == 'c' else (S.T2[:, None] * r) * S.T2[None, :]
        return np.real(np.diag(step(r, 1 - t)))
    h = lambda dd: abs(np.sum(dd * np.exp(2j * math.pi * x / S.d))) / np.sum(dd)
    vac = h(final(None))
    xi = sc.path_separation(S.d, S.v)
    for s in (0.03, 0.1, 0.95):
        assert abs(h(final(s)) / vac - float(sc.eta_gauss(xi * sc.g_path(s), S.ell))) < 0.02


# ---------------------------------------------------------------- statistics of the clicks
def test_visibility_estimator():
    rng = np.random.default_rng(5)
    d = 1.0
    Vs = [an.visibility_from_clicks(rng.random(400) * 10 * d, d)[0] for _ in range(400)]
    assert np.mean(Vs) < 0.06                                  # no fringes: the floor is removed (√(2/N)·√(π/8) bias left)
    true = 0.4
    xs = []
    while len(xs) < 2000:                                      # clicks from 1 + V cos(2πx/d)
        x = rng.random() * 10
        if rng.random() < (1 + true * math.cos(2 * math.pi * x)) / (1 + true):
            xs.append(x)
    V, se = an.visibility_from_clicks(np.array(xs), d)
    assert abs(V - true) < 3 * se
    reps = [an.visibility_from_clicks(np.array(xs[i::4]), d)[0] for i in range(4)]
    assert 0.3 * math.sqrt(2 / 500) < np.std(reps) < 2.5 * math.sqrt(2 / 500)


def test_projected_estimator_is_unbiased_at_low_signal():
    """With the fringe phase known, V̂ = (2/N) Re(e^(−iφ) Σ e^(2πix/d)) is unbiased even for V ≈ √(2/N); the magnitude
    estimator (cut at 0) is biased high or low there."""
    rng = np.random.default_rng(6)
    true, N = 0.03, 1500
    est = []
    for _ in range(600):
        x = rng.random(4 * N) * 10
        keep = rng.random(4 * N) < (1 + true * np.cos(2 * math.pi * x)) / (1 + true)
        est.append(an.visibility_from_clicks(x[keep][:N], 1.0, phase=0.0)[0])
    assert abs(np.mean(est) - true) < 4 * math.sqrt(2 / N) / math.sqrt(len(est))
    assert 0.8 < np.std(est) / math.sqrt(2 / N) < 1.2


def test_sine_fit_recovers_contrast():
    o = np.arange(16) / 16
    f = 0.45 * (1 + 0.3 * np.cos(2 * math.pi * (o - 0.1)))
    assert abs(an.sine_fit(o, f, np.full(16, 0.01))[3] - 0.3) < 1e-9


@slow
def test_clicks_follow_the_prediction():
    for kw in (dict(gas='none'), dict(gas='CH4', p=0.81), dict(gas='Xe', p=1.5, model='vdw', T=450), dict(gas='CH4', p=0.81, dv=0.2),
               dict(gas='CH4', p=2.5)):
        o = handle('predict', **kw)
        pred, ph = o['V'], o['phase']
        Vs, n = [], 0
        for seed in (1, 2, 3, 4):
            h = []
            for k in range(5):
                b = handle('batch', M=2000, seed=seed * 101, first=2000 * k, fast=1, **kw)
                h += [x for x in b['hit'] if x is not None]
            Vs.append(an.visibility_from_clicks(h, 0.991, phase=ph)[0])
            n += len(h)
        assert abs(np.mean(Vs) - pred) < 3.5 * math.sqrt(2 / n), (kw, Vs, pred)


@slow
def test_ion_fractions_follow_the_g3_scan():
    pr_ = handle('predict', gas='CH4', p=0.5)
    off, tr = np.array(pr_['scan']['off']), np.array(pr_['scan']['gas'])
    for o in (0.0, 0.25, 0.5):
        n = ions = 0
        for k in range(5):
            b = handle('batch', gas='CH4', p=0.5, M=4000, seed=3 + int(o * 8), first=4000 * k, fast=1, g3=o * 0.991)
            for h, i in zip(b['hit'], b['ion']):
                if h is not None:
                    n += 1
                    ions += i
        f = ions / n
        assert abs(f - np.interp(((o + 0.5) % 1) - 0.5, off, tr, period=1)) < 3.5 * math.sqrt(f * (1 - f) / n)


# ---------------------------------------------------------------- convergence and the two-body model
@slow
def test_convergence_in_grid_size():
    a = pr.Beam(Setup()).vac()
    b = pr.Beam(Setup(N=1536, W=24.0)).vac()
    assert abs(pr.visibility(a) - pr.visibility(b)) < 0.003
    c = pr.Beam(Setup(N=1024)).vac()
    assert abs(pr.visibility(a) - pr.visibility(c)) < 0.003


@slow
def test_convergence_in_collisions_and_grating_edges():
    """The density-matrix check does not change when more collision orders are kept (K = 6 vs 9); the vacuum
    contrast changes by less than 5 % when the grating edges are drawn twice as sharp (a sensitivity that the fitted
    G2 slit absorbs)."""
    S = Setup(N=384, W=8.0)
    r = []
    for K in (6, 9):
        diags = pr.collision_patterns(S, steps=80, K=K)
        c = pr.harmonics(S, pr.slit_density(diags, 80, 80, 2.5, K=K))
        r.append(abs(c[1] / c[0]))
    assert abs(r[0] / r[1] - 1) < 0.003, r
    v = [pr.g3_scan(Sx, pr.harmonics(Sx, pr.vacuum_slit(Sx)[0]))[2] for Sx in (Setup(smooth=0.03), Setup(smooth=0.02), Setup(smooth=0.015, N=1024))]
    assert max(v) / min(v) - 1 < 0.05, v


# ---------------------------------------------------------------- Mode B: the collision laboratory
def _lab(name):
    import json
    return json.loads((Path(__file__).resolve().parents[2] / 'apps/comparative/gas-decoherence/data/collisionlab.json').read_text())[name]   # the downsampled file the app ships


def test_collisionlab_data_file():
    """The shipped presets: conservation, the partial trace (position vs momentum space), equivariance, physics."""
    for k in ('hard', 'soft', 'single', 'contact'):
        d = _lab(k)
        c, e = d['conservation'], d['equivariance']
        assert c['norm_drift'] < 1e-9 and c['P_drift'] < 1e-6 and c['E_drift_rel'] < 1e-3, (k, c)
        assert d['ptrace_max'] < 1e-10, k                                    # ∫ΨΨ*dy = Σ_k Ψ̃Ψ̃* (Parseval)
        assert e['ks_y'] < e['ks_95'] and e['ks_x'] < e['ks_95'], (k, e)
        assert d['entropy'][0] < 1e-6 and abs(d['purity'][0] - 1) < 1e-6     # a product state at t = 0
    assert _lab('hard')['gamma'][0] > 0.999 and _lab('hard')['gamma'][-1] < 0.01            # a complete record
    assert 0.35 < _lab('soft')['gamma'][-1] < 0.65                                          # a partial record
    s = _lab('single')
    assert s['gamma'][-1] is None and s['purity'][-1] > 0.85                                 # a kick alone: nearly pure
    assert abs(s['pmol'][-1] - _lab('hard')['pmol'][-1]) < 0.05 and s['pmol'][-1] > 9       # the same momentum transfer
    pot = _lab('hard')['pot']
    assert pot['Vmin'] < 0 < pot['Vmax'] and pot['Vmax'] > pot['E_rel']                   # attractive tail, core above E


def test_collisionlab_partial_trace_and_conservation_small_grid():
    from qontic_gas import collisionlab as cl
    o = cl.simulate(Nx=128, Ny=256, ntraj=300, nsamp=6, dt=0.005, t_end=3.0)       # the preview grid
    c = o['conservation']
    assert c['norm_drift'] < 1e-9 and c['P_drift'] < 1e-3 and o['ptrace_max'] < 1e-10, c
    # total momentum is shared: what the gas loses the molecule gains
    assert abs((o['pmol'][-1] + o['pgas'][-1]) - (o['pmol'][0] + o['pgas'][0])) < 1e-3


def test_collisionlab_energy_converges_with_time_step():
    from qontic_gas import collisionlab as cl
    e = [cl.simulate(Nx=128, Ny=256, ntraj=50, nsamp=3, dt=dt, t_end=3.0)['conservation']['E_drift_rel'] for dt in (0.01, 0.005)]
    assert e[1] < e[0] / 3, e                                               # second order in dt


def test_collisionlab_api_and_limits():
    from qontic_gas import collisionlab as cl
    import json
    o = json.loads(api.handle_json('collision', json.dumps({'preset': 'soft', 'quality': 'preview', 'live': 1, 'Vc': 31})))
    assert o['source'] == 'live' and o['params']['Vc'] == 31 and o['params']['Nx'] == 256 and o['params']['Ny'] == 256
    bad = json.loads(api.handle_json('collision', json.dumps({'preset': 'hard', 'Vc': 1e6})))
    assert 'error' in bad
    r = np.linspace(-6, 6, 1201)
    V = cl.potential(r, 45, 0.7, 200, 1.5)
    assert np.all(np.isfinite(V)) and V[np.argmin(np.abs(r - 3))] < 0                   # regularised, attractive tail


@slow
def test_collisionlab_equivariance_at_preview_quality():
    """Live runs use the preview grid: its Pilot Wave pairs must stay |Ψ|²-distributed too (6000 pairs, another seed)."""
    from qontic_gas import collisionlab as cl
    o = cl.simulate(Vc=45.0, C6=200.0, seed=21, ntraj=6000, nsamp=4, **{k: v for k, v in cl.QUALITY['preview'].items() if k != 'ntraj'})
    e = o['equivariance']
    assert e['ks_y'] < e['ks_95'] and e['ks_x'] < e['ks_95'], e


@slow
def test_collisionlab_equivariance_recomputed():
    from qontic_gas import collisionlab as cl
    o = cl.simulate(Vc=45.0, C6=200.0, seed=21, ntraj=4000)
    e = o['equivariance']
    assert e['ks_y'] < 1.63 / math.sqrt(e['n']) and e['ks_x'] < 1.63 / math.sqrt(e['n'])
    assert o['gamma'][-1] < 0.01


# ---------------------------------------------------------------- new controls of version 7
def test_new_parameters_enter_the_physics():
    base = api.handle('predict', dict(gas='CH4', p=1.0))
    longer = api.handle('predict', dict(gas='CH4', p=1.0, L=0.3))
    assert abs(longer['LoverLT'] / base['LoverLT'] - 0.3 / 0.22) < 1e-6                    # L/L_T ∝ L
    assert longer['rate']['n_complete'] > base['rate']['n_complete']                        # longer flight, more collisions
    heavy = api.handle('predict', dict(gas='none', mass=1200))
    assert abs(heavy['lambda_pm'] * 1200 - base['lambda_pm'] * 840.77) < 1e-6                # λ = h/Mv
    strong = api.handle('predict', dict(gas='CH4', p=1.0, strength=2.0))
    assert abs(strong['rate']['n_complete'] / base['rate']['n_complete'] - 2 ** 0.4) < 1e-3  # σ ∝ C6^(2/5)
    blur = api.handle('predict', dict(gas='none', det=0.1))
    assert blur['V0'] < base['V0'] and abs(blur['V0_arrive'] - base['V0_arrive']) < 1e-9     # resolution: screen only
    assert abs(blur['V0'] / blur['V0_arrive'] - math.exp(-0.5 * (2 * math.pi * 0.1 / 0.991) ** 2)) < 1e-3


def test_detector_resolution_blurs_recorded_clicks_only():
    a = api.handle('batch', dict(gas='none', M=400, seed=4, first=0, fast=1))
    b = api.handle('batch', dict(gas='none', M=400, seed=4, first=0, fast=1, det=0.2))
    assert a['stop'] == b['stop']                                                           # the same molecules
    dx = [hb - ha for ha, hb in zip(a['hit'], b['hit']) if ha is not None]
    assert 0.12 < np.std(np.remainder(np.array(dx) + 0.4955, 0.991) - 0.4955) < 0.28


def test_temperature_curve_is_computed_not_assumed():
    pr = api.handle('predict', dict(gas='CH4', p=1.0))
    r = pr['tcurve']['models']['vdw']
    # n ∝ T^-0.7 in this regime, so V/V0 rises with T here; the page reports the computed direction
    assert all(b > a for a, b in zip(r, r[1:]))
    big_ell = api.handle('predict', dict(gas='CH4', p=1.0, ell=0.9))
    assert big_ell['ratio'] > pr['ratio']                                                   # partial records decohere less


def test_coherence_after_g1():
    co = api.handle('coherence', {})
    dx, g1, g2 = np.array(co['dx']), np.array(co['mu_G1']), np.array(co['mu_G2'])
    assert g1[0] > 0.99 and g2[0] > 0.99
    assert g1[np.argmin(np.abs(dx - 0.6))] < 0.05                     # behind G1: coherent across one slit only
    assert g2[np.argmin(np.abs(dx - 0.991))] > 0.5                    # at G2: across neighbouring G2 slits
    assert abs(co['vcz_um'] - 4.056e-12 * 0.22 / 0.475e-6 * 1e6) < 0.01


def test_screen_and_prediction_share_bins_and_normalisation():
    """The histogram of many clicks, binned like the page does, converges to the bin-integrated prediction."""
    pr = api.handle('predict', dict(gas='CH4', p=0.8))
    hits = []
    for first in range(0, 60000, 4000):
        b = api.handle('batch', dict(gas='CH4', p=0.8, M=4000, seed=11, first=first, fast=1))
        hits += [x for x in b['hit'] if x is not None]
    w = pr['vwin']; nb = int(round(2 * w / (0.991 / 12)))
    H, _ = np.histogram(hits, bins=nb, range=(-w, w))
    xs, g = np.array(pr['x']), np.array(pr['gas'])
    h = (xs[-1] - xs[0]) / (len(xs) - 1)                                                # as app.js predCounts:
    C = np.concatenate([[0], np.cumsum(0.5 * (g[1:] + g[:-1]) * h)])                    # exact integral of the
    e = np.linspace(-w, w, nb + 1); tt = (e - xs[0]) / h; i = np.clip(np.floor(tt).astype(int), 0, len(xs) - 2); f = tt - i
    E = np.diff(C[i] + h * (g[i] * f + 0.5 * (g[i + 1] - g[i]) * f * f))              # piecewise-linear density
    E = E / E.sum() * len(hits)
    chi2 = float(np.sum((H - E) ** 2 / np.maximum(E, 1)))
    assert chi2 / nb < 1.4, (chi2, nb)


# ---------------------------------------------------------------- the interface
def test_api_rejects_bad_parameters():
    import json
    for bad in (dict(p=99), dict(d=5), dict(gas='Unobtainium'), dict(model='magic'), dict(T=10), dict(M=0), dict(dv=0.3)):
        q = dict(Q, gas='CH4', p=0.5)
        q.update(bad)
        out = json.loads(api.handle_json('batch', json.dumps(q)))
        assert 'error' in out, bad
    info = api.handle('info', {})
    assert info['version'] == '9.1' and len(info['table']) == 9


# ---------------------------------------------------------------- version 9: why fringes fade, and the screen
def test_fade_sum_of_shifted_patterns_reproduces_the_engine():
    """Translating the vacuum pattern by Δx = −(d/2π)qξg(s) for every kick of the engine's distribution and adding
    the copies gives the engine's one-collision and Poisson predictions (within 1 %; in fact < 10⁻⁵)."""
    for p in (0.4, 0.8, 1.6):
        o = api.handle('fade', dict(gas='CH4', p=p))
        assert abs(o['V_one_collision'] / (o['V0'] * o['I1_engine']) - 1) < 0.01
        assert abs(o['V_poisson_sum'] / o['V_engine'] - 1) < 0.01
        c = o['copies']
        assert abs(sum(q['w'] for q in c) - 1) < 1e-9 and abs(c[-1]['V_sum'] - o['V_one_collision']) < 1e-12
        # the drawn running sums: one more kick class each time, and the summed pattern's own contrast is its V
        xs, s = np.array(o['x']), np.array(c[-1]['sum'])
        Vpat = 2 * abs(np.trapezoid(s * np.exp(-2j * np.pi * xs / o['d']), xs)) / np.trapezoid(s, xs)
        assert abs(Vpat - c[-1]['V_sum']) < 0.01 * max(c[-1]['V_sum'], 0.01) + 2e-3


@slow
def test_screen_visibility_agrees_with_theory_at_several_pressures():
    """10⁵ molecules at 0.5, 1 and 2 p₀ (and 10⁴ in vacuum): the measured V of the clicks is within 2σ of theory."""
    p0 = api.handle('predict', dict(gas='CH4', p=1.0))['p0']
    for frac, M in ((0.0, 10000), (0.5, 100000), (1.0, 100000), (2.0, 100000)):
        q = dict(gas='CH4' if frac else 'none', p=frac * p0)
        pr = api.handle('predict', q)
        xs = []
        for first in range(0, M, 4000):
            b = api.handle('batch', dict(q, M=min(4000, M - first), seed=7, first=first, fast=1))
            xs += [x for x in b['hit'] if x is not None]
        X = np.array(xs)
        V = 2 * np.mean(np.cos(2 * np.pi * X / 0.991 - pr['phase']))
        se = math.sqrt(2 / len(X))
        target = pr['V'] if frac else pr['V0']
        assert abs(V - target) < 2 * se, (frac, V, target, se)
