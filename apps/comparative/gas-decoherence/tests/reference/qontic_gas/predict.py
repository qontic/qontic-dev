"""Predictions for the whole beam (what the clicks should build up to).

The beam lights G1 broadly and incoherently, so the pattern in the G3 plane is periodic with period d. Its n-th
harmonic is the vacuum one times the decoherence factor of that harmonic,
    P(x) = (1/d) Σ_n c_n R_n e^(2πinx/d),   R_n = exp(−n̄ (1 − I_n)),   I_n = ∫₀¹ η(n ξ g(s)) ds,
which is exact for this model (paraxial waves, Poisson collisions at uniform places, records not read): the only paths
that reach the n-th harmonic start together at G1 (the slit is lit incoherently), are nξ apart at G2 and meet at G3.
The vacuum harmonics c_n come from the waves of molecules entering slit 0 at 49 places, propagated exactly.
A spread of speeds is averaged over the same clipped Gaussian the simulation draws from (33 nodes).

The density of the beam along the flight (for the pictures) needs the density matrix itself: it is evolved with the
collision map, expanded in the number of collisions k (dρ_k/ds = L ρ_k + η ρ_(k−1)), from slit 0, and repeated over
every slit.
"""
import math
import numpy as np
from .numerics import fft, ifft, pack_density
from .apparatus import Setup
from . import scattering as sc

NH = 12                                    # harmonics kept (the grid has ≈ 21 points per period)



def _speed_nodes(n=31):
    """Quadrature for the speed spread exactly as the simulation draws it: z ~ N(0, 1) clipped to ±3, i.e. a Gaussian on
    [−3, 3] (Gauss–Legendre, n nodes) plus the clipped tails as two point masses at ±3."""
    x, w = np.polynomial.legendre.leggauss(n)
    z = 3 * x
    w = 3 * w * np.exp(-z ** 2 / 2) / math.sqrt(2 * math.pi)
    tail = 0.5 * math.erfc(3 / math.sqrt(2))
    return np.concatenate([z, [-3.0, 3.0]]), np.concatenate([w, [tail, tail]])


SPEED_NODES = _speed_nodes()
_CACHE = {}


def vacuum_slit(S):
    """Density in the G3 plane of the molecules entering G1 slit 0 (all entry places, weighted by passing G1), and the
    fraction that passes G2."""
    key = ('vac',) + S.key()
    if key in _CACHE:
        return _CACHE[key]
    ws = np.array([S.g1_pass(u) for u in S.u_grid])
    ws = ws / ws.sum()
    psi = np.array([S.packet(0, u)[0] for u in S.u_grid])
    ph, e = np.exp(-1j * S.D * S.kx ** 2 * 0.5), np.exp(-S.absorb * 0.5)
    psi = ifft(fft(psi, axis=1) * ph[None, :], axis=1) * e[None, :]
    before = np.sum(np.abs(psi) ** 2, axis=1) * S.dx
    psi = psi * S.T2[None, :]
    trans = float(np.sum(ws * np.sum(np.abs(psi) ** 2, axis=1) * S.dx / before))
    psi = ifft(fft(psi, axis=1) * ph[None, :], axis=1) * e[None, :]
    f = np.sum(ws[:, None] * np.abs(psi) ** 2, axis=0)
    _CACHE[key] = (f, trans)
    if len(_CACHE) > 200:
        _CACHE.clear()
    return f, trans


def harmonics(S, f, nh=NH):
    """c_n = ∫ f(x) e^(−2πinx/d) dx, n = 0 … nh."""
    n = np.arange(nh + 1)
    return np.array([np.sum(f * np.exp(-2j * math.pi * k * S.x / S.d)) * S.dx for k in n])


def R_factors(nsim, ell, xi, nh=NH):
    return np.array([math.exp(-nsim * (1 - sc.I_gauss(ell, k * xi))) for k in range(nh + 1)])


def _nodes(S, dv):
    if dv <= 0:
        return [(S.v, 1.0)]
    z, w = SPEED_NODES
    return [(S.v * (1 + dv * zi), wi / w.sum()) for zi, wi in zip(z, w)]


def setup_like(S, **change):
    """A setup equal to S except for the given fields."""
    kw = dict(d=S.d, v=S.v, L=S.L, open_frac=S.open_frac, g2_frac=S.g2_frac, ell=S.ell, screen=S.screen, npix=S.npix,
              mass=S.mass, smooth=S.smooth, src_sigma=S.src_sigma, N=S.N, W=S.W)
    kw.update(change)
    if 'd' in change and 'W' not in change:
        kw['W'] = 16.0
    return Setup(**kw)


def _setup_at(S, v):
    if abs(v - S.v) < 1e-9:
        return S
    return setup_like(S, v=v)


class Beam:
    """Vacuum harmonics of the broad beam for a setup and a speed spread (cached per setup)."""

    def __init__(self, S, dv=0.0):
        self.S, self.dv = S, dv
        self.nodes = []
        for v, w in _nodes(S, dv):
            Sv = _setup_at(S, v)
            f, tr = vacuum_slit(Sv)
            self.nodes.append({'v': v, 'w': w, 'c': harmonics(Sv, f), 'xi': sc.path_separation(S.d, v, S.L, S.mass), 'trans': tr})
        self.trans = sum(n['w'] * n['trans'] for n in self.nodes)

    def coeffs(self, nsim_of_v, ell):
        """Averaged harmonics with gas: Σ_v w_v c_n(v) R_n(v)."""
        c = np.zeros(NH + 1, complex)
        for n in self.nodes:
            c += n['w'] * n['c'] * R_factors(nsim_of_v(n['v']), ell, n['xi'])
        return c

    def vac(self):
        return sum(n['w'] * n['c'] for n in self.nodes)


def blur(S, c, det):
    """Harmonics of the pattern the screen records with an rms position resolution det (Gaussian): c_n e^(−(2πn det/d)²/2)."""
    if det <= 0:
        return c
    n = np.arange(len(c))
    return c * np.exp(-0.5 * (2 * math.pi * n * det / S.d) ** 2)


def pattern(S, c, xs):
    """Periodic density on xs from the harmonics c_0 … c_NH, normalised to unit area over whole periods."""
    k = 2 * math.pi * np.arange(len(c)) / S.d
    g = np.real(c[0] + 2 * np.sum(c[1:, None] * np.exp(1j * k[1:, None] * xs[None, :]), axis=0)) / S.d
    g = np.maximum(g, 0)
    return g / (c[0].real / S.d * 2 * S.vis_window())


def visibility(c):
    """First-harmonic visibility of the periodic pattern, 2|c₁|/c₀ (what a sine fit gives)."""
    return float(2 * abs(c[1]) / c[0].real)


def fringe_phase(c):
    """Phase of the first harmonic: the clicks satisfy E[e^(2πix/d)] = c₁*/c₀, so the fringe phase is −arg c₁."""
    return float(-np.angle(c[1]))


def g3_scan(S, c, n=40):
    """Ion counts against the G3 offset x_s (fraction of the molecules passing the mask) and their contrast:
    the sine-fit (first-harmonic) value, as in the experiment, and (max − min)/(max + min)."""
    xs = np.linspace(-S.d / 2, S.d / 2, 400, endpoint=False)
    P = pattern(S, c, xs)
    offs = np.linspace(-S.d / 2, S.d / 2, n, endpoint=False)
    tr = np.array([np.sum(P * S.grating(xs, o) ** 2) / P.sum() for o in offs])
    h1 = abs(np.sum(tr * np.exp(2j * math.pi * offs / S.d)))
    return offs, tr, float(2 * h1 / tr.sum()), float((tr.max() - tr.min()) / (tr.max() + tr.min()))


# ---------------------------------------------------------------- the density matrix, for the pictures and for checks
K_MAX = 5


def _initial_rho(S):
    cols = []
    for u in S.u_grid:
        psi, w = S.packet(0, u)
        cols.append(psi * math.sqrt(w))
    A = np.array(cols).T.astype(np.complex64)
    rho = A @ A.conj().T
    return rho / (np.real(np.trace(rho)) * S.dx)


def collision_patterns(S, steps=60, K=K_MAX):
    """Densities along the flight of the molecules from slit 0 with exactly k collisions (k < K) and with K or more,
    each averaged over the places of the collisions: with ρ = e^(−n̄s) Σ_k n̄^k ρ_k one has dρ_k/ds = L ρ_k + η ρ_(k−1)
    (L: free flight; midpoint rule in s), and ρ̂_k = k! ρ_k / s^k is the average over k uniform places."""
    key = ('pat', steps, K) + S.key()
    if key in _CACHE:
        return _CACHE[key]
    ph = np.exp(-1j * S.D * S.kx ** 2 / (2 * steps)).astype(np.complex64)
    edge = np.exp(-S.absorb / steps).astype(np.float32)
    eta = np.exp(-((S.x[:, None] - S.x[None, :]) ** 2) / (8 * S.ell ** 2)).astype(np.float32)
    T = S.T2.astype(np.float32)

    def half(r):
        r = ifft(fft(r, axis=0) * ph[:, None], axis=0)
        return ifft(fft(r, axis=1) * np.conj(ph)[None, :], axis=1).astype(np.complex64)

    rho = [_initial_rho(S)] + [np.zeros((S.N, S.N), np.complex64) for _ in range(K)]
    ds = 1.0 / steps
    diags = np.zeros((steps + 1, K + 1, S.N))
    diags[0] = [np.maximum(np.real(np.diag(r)), 0) for r in rho]
    for i in range(steps):
        A = [half(r) for r in rho]
        B = [A[0]] + [A[k] + ds * eta * A[k - 1] for k in range(1, K + 1)]
        rho = [(edge[:, None] * half(b) * edge[None, :]).astype(np.complex64) for b in B]
        if i + 1 == steps // 2:
            rho = [((T[:, None] * r) * T[None, :]).astype(np.complex64) for r in rho]
        diags[i + 1] = [np.maximum(np.real(np.diag(r)), 0) for r in rho]
    _CACHE[key] = diags
    return diags


def poisson_weights(m, K=K_MAX):
    if m <= 0:
        return [1.0] + [0.0] * K
    w = [math.exp(-m) * m ** k / math.factorial(k) for k in range(K)]
    w.append(max(0.0, 1.0 - sum(w)))
    return w


def slit_density(diags, i, steps, nbar, K=K_MAX):
    """Density of the slit-0 molecules at step i for a mean number n̄ of collisions over the whole flight."""
    sv = i / steps
    w = poisson_weights(nbar * sv, K)
    if sv <= 0:
        return diags[i][0]
    return sum(w[k] * diags[i][k] * math.factorial(k) / sv ** k for k in range(K + 1))


def ensemble_field(S, nbar, steps=60, K=K_MAX):
    """Density of the whole beam along the flight (gas not read), repeated over every slit."""
    from .simulate import periodize
    diags = collision_patterns(S, steps, K)
    F = np.array([slit_density(diags, i, steps, nbar, K) for i in range(steps + 1)])
    return periodize(S, F)


def talbot_scan(S, kind='d', values=None):
    """Vacuum contrast against the grating period d or the speed v (the Talbot–Lau resonance)."""
    if values is None:
        values = {'d': np.linspace(0.75, 1.25, 21), 'v': np.linspace(80, 200, 25), 'L': np.linspace(0.10, 0.40, 25)}[kind]
    out = []
    for val in values:
        Sv = setup_like(S, **{kind: float(val)})
        c = harmonics(Sv, vacuum_slit(Sv)[0])
        out.append({kind: round(float(val), 4), 'V': visibility(c), 'Vscan': g3_scan(Sv, c)[2], 'talbot': Sv.talbot_m,
                    'LoverLT': Sv.L / Sv.talbot_m})
    return out


def coherence_g1_g2(S, nd=161, dmax=4.0):
    """Degree of transverse coherence |μ(Δx)| = Σ_x |ρ(x, x−Δx)| / Σ_x √(ρ(x, x) ρ(x−Δx, x−Δx)) of the molecules from
    one G1 slit (all entry places): just behind G1 (s = 0) and arriving at G2 (s = ½, before the G2 mask).
    A narrow, incoherently lit slit gives coherence over about λL/a at G2 (van Cittert–Zernike), enough to span
    several G2 slits. Molecules from different G1 slits are not coherent with each other at all."""
    ws = np.array([S.g1_pass(u) for u in S.u_grid])
    ws = ws / ws.sum()
    psi0 = np.array([S.packet(0, u)[0] for u in S.u_grid])
    half = np.exp(-1j * S.D * S.kx ** 2 * 0.5)
    psi1 = ifft(fft(psi0, axis=1) * half[None, :], axis=1)
    k = np.arange(0, int(round(dmax / S.dx)) + 1, max(1, int(round(dmax / S.dx / (nd - 1)))))
    out = {}
    for name, ps in (('G1', psi0), ('G2', psi1)):
        rho_diag = np.sum(ws[:, None] * np.abs(ps) ** 2, axis=0)
        mu = []
        for kk in k:
            c = np.sum(ws[:, None] * ps * np.conj(np.roll(ps, kk, axis=1)), axis=0)       # ρ(x, x − Δx)
            den = np.sum(np.sqrt(rho_diag * np.roll(rho_diag, kk)))
            mu.append(float(np.sum(np.abs(c))) / max(den, 1e-300))
        out[name] = np.round(mu, 5).tolist()
    return {'dx': np.round(k * S.dx, 4).tolist(), 'mu_G1': out['G1'], 'mu_G2': out['G2'], 'vcz_um': S.lam * S.L * 1e6 / S.slit,
            'd': S.d}
