"""One entry point for the local server and for the browser: handle(path, params) -> dict.

Paths
  info     constants, gases, limits, the published data
  predict  the pattern with and without gas, visibilities, the G3 scan, V against pressure and temperature
  field    the density of the beam along the flight (for the pictures; slower, cached)
  batch    molecules first … first+M−1 of run `seed` (with the followed molecule's frames)
  talbot   vacuum contrast against d or v
  collision  the microscopic collision laboratory (collisionlab.py; 'twobody' is an alias)
  records  the unitary path–gas model for a list of overlaps γ_j
"""
import json, math, time
import numpy as np
from .params import (VERSION, GASES, FIG2, FIG2_FIT, LIMITS, DEFAULTS, V_REF, T_REF, G2_REF, ELL_REF, L_GRATING,
                     RATE_MODELS, KB)
from .apparatus import Setup
from . import scattering as sc, predict as pr, simulate as sim, environment as env
from .numerics import pack_density, BACKEND

_SETUPS, _BEAMS, _FIELDS = {}, {}, {}


def _val(q, k, default):
    v = q.get(k, default)
    return v[0] if isinstance(v, list) else v


def _num(q, k, default, lo=None, hi=None):
    v = _val(q, k, default)
    if v in (None, '', 'none'):
        v = default
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise ValueError(f'{k} is not a number')
    if not math.isfinite(v):
        raise ValueError(f'{k} is not a number')
    if lo is not None and not lo <= v <= hi:
        raise ValueError(f'{k} = {v} outside {lo} … {hi}')
    return v


def setup_from(q):
    d = _num(q, 'd', DEFAULTS['d'], *LIMITS['d'])
    v = _num(q, 'v', DEFAULTS['v'], *LIMITS['v'])
    ell = _num(q, 'ell', DEFAULTS['ell'], *LIMITS['ell'])
    g2 = _num(q, 'g2', DEFAULTS['g2'], *LIMITS['g2'])
    screen = _num(q, 'screen', DEFAULTS['screen'], *LIMITS['screen'])
    npix = int(_num(q, 'npix', DEFAULTS['npix'], *LIMITS['npix']))
    L = _num(q, 'L', DEFAULTS['L'], *LIMITS['L'])
    a = _num(q, 'a', DEFAULTS['a'], *LIMITS['a'])
    mass = _num(q, 'mass', DEFAULTS['mass'], *LIMITS['mass'])
    if a > 0.8 * d or g2 / 0.991 * d > 0.8 * d:
        raise ValueError('a slit must be narrower than 0.8 d')
    key = (round(d, 4), round(v, 3), round(ell, 4), round(g2, 4), round(screen, 3), npix, round(L, 4), round(a, 4), round(mass, 2))
    S = _SETUPS.get(key)
    if S is None:
        S = Setup(d=d, v=v, ell=ell, g2_frac=g2 / 0.991, screen=screen, npix=npix, L=L, open_frac=a / d, mass=mass)
        if len(_SETUPS) > 24:
            _SETUPS.clear()
        _SETUPS[key] = S
    return S


class Phys:
    """The gas and the detector: everything that does not change the vacuum waves."""

    def __init__(self, q):
        self.gas = str(_val(q, 'gas', DEFAULTS['gas']))
        if self.gas not in GASES and self.gas != 'none':
            raise ValueError('unknown gas')
        self.p = 0.0 if self.gas == 'none' else _num(q, 'p', DEFAULTS['p'], *LIMITS['p'])
        self.T = _num(q, 'T', DEFAULTS['T'], *LIMITS['T'])
        self.model = str(_val(q, 'model', DEFAULTS['model']))
        if self.model not in RATE_MODELS:
            raise ValueError('unknown rate model')
        self.dv = _num(q, 'dv', 0.0, 0.0, 0.2)
        self.strength = _num(q, 'strength', DEFAULTS['strength'], *LIMITS['strength'])
        self.det = _num(q, 'det', DEFAULTS['det'], *LIMITS['det'])

    def with_(self, **kw):
        c = Phys.__new__(Phys)
        c.__dict__.update(self.__dict__)
        c.__dict__.update(kw)
        return c


def gas_from(q):
    """(gas, p, T, model, dv), kept for scripts written against version 6."""
    ph = Phys(q)
    return ph.gas, ph.p, ph.T, ph.model, ph.dv


def nsim_fn(S, ph, *legacy):
    """Kicks per molecule of the teaching model, as a function of the molecule's speed."""
    if legacy:                                            # version 6 call: nsim_fn(S, gas, p, T, model)
        ph = Phys({'gas': ph, 'p': legacy[0], 'T': legacy[1], 'model': legacy[2]})
    if ph.gas == 'none' or ph.p <= 0:
        return lambda v: 0.0
    return lambda v: sc.rate_info(ph.gas, ph.p, ph.T, v, S.d, ph.model, v_I=S.v, L=S.L, mass=S.mass, strength=ph.strength)['n_sim']


def beam(S, dv):
    key = (id(S), round(dv, 4))
    b = _BEAMS.get(key)
    if b is None:
        b = pr.Beam(S, dv)
        if len(_BEAMS) > 24:
            _BEAMS.clear()
        _BEAMS[key] = b
    return b


def predict(S, ph):
    """The predictions for the page.
    Screen (teaching detector): 'gas' and 'vac' are the densities of recorded clicks (with the screen's resolution
    blur), per µm, area 1 over the counted screen, i.e. per detected molecule; multiply by 'transmission_G2' for
    clicks per launched molecule. 'arrive' and 'arrive_vac' are the same without the blur (where molecules arrive).
    G3 scan (the 2003 detector): 'scan.gas' and 'scan.vac' are the fractions of the molecules reaching the G3 plane
    that pass the G3 mask, against the mask offset; Vs is the contrast of a fitted sine (first harmonic), Vmm is
    (max − min)/(max + min) of the curve itself."""
    B = beam(S, ph.dv)
    xs = np.linspace(-S.screen / 2, S.screen / 2, 801)
    nfun = nsim_fn(S, ph)
    cvac = B.vac()
    cg = B.coeffs(nfun, S.ell)
    bv, bg = pr.blur(S, cvac, ph.det), pr.blur(S, cg, ph.det)
    V0, V = pr.visibility(bv), pr.visibility(bg)
    phase = pr.fringe_phase(cg if pr.visibility(cg) > 1e-6 else cvac)
    offs, tr0, Vs0, Vmm0 = pr.g3_scan(S, cvac)
    _, tr, Vs, Vmm = pr.g3_scan(S, cg)
    info = sc.rate_info(ph.gas, ph.p, ph.T, S.v, S.d, ph.model, L=S.L, mass=S.mass, strength=ph.strength)
    xi = sc.path_separation(S.d, S.v, S.L, S.mass)
    r = lambda a, k=6: np.round(np.asarray(a, dtype=float), k).tolist()
    out = {'x': r(xs, 4), 'vac': r(pr.pattern(S, bv, xs)), 'gas': r(pr.pattern(S, bg, xs)),
           'arrive': r(pr.pattern(S, cg, xs)), 'arrive_vac': r(pr.pattern(S, cvac, xs)), 'det': ph.det,
           'V0': V0, 'V': V, 'ratio': V / V0 if V0 > 0 else 0.0, 'phase': phase, 'vwin': S.vis_window(),
           'V_arrive': pr.visibility(cg), 'V0_arrive': pr.visibility(cvac),
           'scan': {'off': r(offs / S.d, 4), 'vac': r(tr0), 'gas': r(tr), 'Vs0': Vs0, 'Vs': Vs, 'Vmm0': Vmm0, 'Vmm': Vmm},
           'lambda_pm': S.lam * 1e6, 'talbot_m': S.talbot_m, 'LoverLT': S.L / S.talbot_m, 'L': S.L, 'mass': S.mass,
           'transmission_G2': B.trans, 'xi': xi, 'I_ell': sc.I_gauss(S.ell, xi), 'I_ref': sc.I_gauss(ELL_REF, xi),
           'rate': info, 'nbar': info['n_sim'], 'model': ph.model, 'T': ph.T, 'dv': ph.dv, 'strength': ph.strength,
           'harm': {'vac': r(np.abs(cvac[:6]) / cvac[0].real), 'gas': r(np.abs(cg[:6]) / max(cg[0].real, 1e-30))}}
    # V/V₀ against the localization scale ℓ of the teaching kicks (the number of kicks kept) and against a factor on C₆
    ells = [0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0]
    out['lcurve'] = {'ell': ells, 'ratio': [round(pr.visibility(B.coeffs(nfun, e)) / pr.visibility(cvac), 5) for e in ells]}
    if ph.gas != 'none':
        out['p0'] = sc.p0_model(ph.gas, ph.T, S.v, ph.model, S.L, ph.strength)
        out['p0all'] = {m: sc.p0_model(ph.gas, ph.T, S.v, m, S.L, ph.strength) for m in RATE_MODELS}
        out['dp0rel'] = GASES[ph.gas]['dp0'] / GASES[ph.gas]['p0']
        V0a = pr.visibility(cvac)
        ps = np.linspace(0, 3, 31)
        curves = {m: [round(pr.visibility(B.coeffs(nsim_fn(S, ph.with_(p=pp, model=m)), S.ell)) / V0a, 5) for pp in ps] for m in RATE_MODELS}
        out['curve'] = {'p': r(ps, 3), 'ratio': curves[ph.model], 'models': curves}
        Ts = np.linspace(150, 600, 19)
        tcur = {m: [round(pr.visibility(B.coeffs(nsim_fn(S, ph.with_(p=max(ph.p, 1e-9), T=TT, model=m)), S.ell)) / V0a, 5) for TT in Ts]
                for m in RATE_MODELS}
        out['tcurve'] = {'T': r(Ts, 1), 'ratio': tcur[ph.model], 'models': tcur, 'p': ph.p}
        ss = [0.25, 0.35, 0.5, 0.7, 1.0, 1.4, 2.0, 2.8, 4.0]
        out['scurve'] = {'strength': ss, 'ratio': [round(pr.visibility(B.coeffs(nsim_fn(S, ph.with_(strength=x)), S.ell)) / V0a, 5) for x in ss]}
    else:
        out.update({'p0': None, 'curve': None, 'tcurve': None, 'scurve': None})
    return out


def fade(S, ph, nq=1201, ns=240, ncopy=(5, 3)):
    """Why fringes fade, from the engine's own pieces. One collision gives the molecule a kick q drawn exactly as
    simulate.draws does (q = N(0, 1)/2ℓ: the kick distribution whose characteristic function is η(r) = e^{−r²/8ℓ²})
    at a flight fraction s uniform on [0, 1] (collisions uniform along the flight). The kick multiplies the n-th
    harmonic of the screen pattern by e^{i n q ξ g(s)}: the whole pattern is translated by Δx = −(d/2π) q ξ g(s).
    Summing the translated vacuum patterns over the kick distribution gives the one-collision pattern; a Poisson
    number of collisions with mean n̄ gives harmonic factors exp(−n̄(1 − F₁)), F₁ = Σ w e^{iqξg(s)}."""
    pr0 = predict(S, ph)
    xi, d, ell = pr0['xi'], S.d, S.ell
    sq = 1 / (2 * ell)
    q = np.linspace(-7 * sq, 7 * sq, nq)
    wq = np.exp(-q ** 2 / (2 * sq ** 2))
    wq /= wq.sum()
    s = (np.arange(ns) + 0.5) / ns
    g = np.where(s < 0.5, 2 * s, 2 * (1 - s))
    phi = np.outer(q, xi * g)                                              # harmonic-1 phase of each (q, s)
    W = np.outer(wq, np.full(ns, 1 / ns))
    F = [complex(np.sum(W * np.exp(1j * n * phi))) for n in range(1, 6)]   # one-collision factor of harmonics 1…5
    # the vacuum pattern over three periods (first harmonics of the blurred vacuum pattern, as the screen shows it)
    xs = np.linspace(-1.5 * d, 1.5 * d, 361)
    P0 = np.asarray(pr.pattern(S, pr.blur(S, beam(S, ph.dv).vac(), ph.det), xs))
    V0, nbar = pr0['V0'], pr0['rate']['n_sim'] if pr0.get('rate') else 0.0
    # a few representative kicks to draw: equal-probability cells in q (ncopy[0]) and in g (ncopy[1])
    zq5, wq5 = np.polynomial.hermite_e.hermegauss(ncopy[0])               # kicks: 5 Gauss–Hermite nodes of N(0, sq²)
    wq5 = wq5 / wq5.sum()
    gc = [(k + 0.5) / ncopy[1] for k in range(ncopy[1])]                    # places: 3 equal cells of g(s)
    cells = sorted([(float(z * sq), float(w), gg) for z, w in zip(zq5, wq5) for gg in gc], key=lambda c: -c[1])
    # the vacuum pattern as harmonics (three whole periods), so that sums of translated copies are exact
    a_n = [complex(np.trapezoid(P0 * np.exp(-2j * math.pi * n * xs / d), xs) / (3 * d)) if hasattr(np, 'trapezoid')
           else complex(np.trapz(P0 * np.exp(-2j * math.pi * n * xs / d), xs) / (3 * d)) for n in range(6)]
    def pattern(fac):                                                      # fac[n-1]: factor of harmonic n
        out = np.full(xs.shape, a_n[0].real)
        for n in range(1, 6):
            out += 2 * np.real(a_n[n] * fac[n - 1] * np.exp(2j * math.pi * n * xs / d))
        return out
    absq = np.abs(q)
    copies, wcum = [], 0.0
    for qq, w, gg in cells:
        ph1 = qq * xi * gg
        wcum += w / len(gc)
        # the gold sum at this step: every kick of the engine's distribution with |q| up to this size, all places s
        Q = float(np.interp(min(wcum, 1.0), np.concatenate([[0], np.cumsum(wq[np.argsort(absq)])]), np.concatenate([[0], np.sort(absq)])))
        m = absq <= Q + 1e-12
        Wm = W[m]
        Fk = [complex(np.sum(Wm * np.exp(1j * n * phi[m])) / max(Wm.sum(), 1e-300)) for n in range(1, 6)]
        copies.append({'q': qq, 'g': gg, 's': gg / 2, 'w': w / len(gc), 'shift_um': -d * ph1 / (2 * math.pi),
                       'shift_periods': -ph1 / (2 * math.pi), 'Q': Q, 'share': min(wcum, 1.0), 'V_sum': V0 * abs(Fk[0]),
                       'sum': np.round(pattern(Fk), 6).tolist()})
    copies[-1]['sum'] = np.round(pattern(F), 6).tolist(); copies[-1]['V_sum'] = V0 * abs(F[0]); copies[-1]['share'] = 1.0
    eta_d = float(sc.eta_gauss(d, ell))
    out = {'x': np.round(xs, 4).tolist(), 'vac': np.round(pattern([1] * 5), 6).tolist(), 'd': d, 'xi': xi, 'ell': ell, 'sq': sq,
           'V0': V0, 'V_engine': pr0['V'], 'ratio_engine': pr0['ratio'], 'I1_engine': pr0['I_ell'], 'nbar': nbar,
           'F1': [F[0].real, F[0].imag], 'V_one_collision': V0 * abs(F[0]),
           'V_poisson_sum': V0 * abs(np.exp(-nbar * (1 - F[0]))),
           'V_of_N': [V0 * abs(F[0]) ** N for N in range(9)], 'copies': copies, 'eta_d': eta_d,
           'barely': 'A kick matters little when q ξ g(s) ≪ 2π: it shifts the pattern by much less than one period. '
                     'That happens near G1 or G3 (g(s) → 0) or when h/q is long compared with the path separation ξ g(s).'}
    return out


def handle(path, q):
    path = path.strip('/').split('/')[-1]
    t = time.perf_counter()
    if path == 'info':
        return {'engine': 'python', 'version': VERSION, 'numpy': np.__version__, 'fft': BACKEND, 'gases': GASES, 'fig2': FIG2,
                'fig2fit': FIG2_FIT, 'vref': V_REF, 'Tref': T_REF, 'g2ref': G2_REF, 'ellref': ELL_REF, 'limits': LIMITS,
                'defaults': DEFAULTS, 'models': RATE_MODELS, 'table': sc.gas_table(),
                'constants': {'C_VDW': sc.C_VDW, 'C_THERM': sc.C_THERM, 'kappa_ref': sc.kappa(0.991, V_REF)}}
    if path in ('collision', 'twobody'):
        from . import collisionlab
        return collisionlab.handle(q)
    if path == 'records':
        gs = [float(x) for x in str(_val(q, 'gammas', '')).split(',') if x.strip()]
        return env.unitary_records(gs)
    if path == 'gases':
        T = _num(q, 'T', T_REF, *LIMITS['T'])
        v = _num(q, 'v', V_REF, *LIMITS['v'])
        return {'T': T, 'v': v, 'rows': sc.gas_table(T, v)}
    S = setup_from(q)
    if path == 'talbot':
        kind = str(_val(q, 'kind', 'd'))
        kind = kind if kind in ('d', 'v', 'L') else 'd'
        return {'kind': kind, 'points': pr.talbot_scan(S, kind), 'ms': round((time.perf_counter() - t) * 1000, 1)}
    if path == 'coherence':
        out = pr.coherence_g1_g2(S)
        out['ms'] = round((time.perf_counter() - t) * 1000, 1)
        return out
    ph = Phys(q)
    if path == 'fade':
        out = fade(S, ph)
        out['ms'] = round((time.perf_counter() - t) * 1000, 1)
        return out
    if path == 'predict':
        out = predict(S, ph)
        out['ms'] = round((time.perf_counter() - t) * 1000, 1)
        return out
    if path == 'field':
        nbar = nsim_fn(S, ph)(S.v)
        key = S.key() + (round(nbar, 5),)
        F = _FIELDS.get(key)
        if F is None:
            F = pack_density(pr.ensemble_field(S, nbar).astype(np.float32))
            if len(_FIELDS) > 12:
                _FIELDS.clear()
            _FIELDS[key] = F
        return {'field': F, 'nbar': nbar, 'W': S.W, 'N': S.N, 'ms': round((time.perf_counter() - t) * 1000, 1)}
    if path == 'batch':
        fast = str(_val(q, 'fast', '0')) in ('1', 'true', 'True')
        M = int(_num(q, 'M', 1, *(LIMITS['M'] if not fast else (1, 4000))))
        seed = int(_num(q, 'seed', 1, 0, 2 ** 31))
        first = int(_num(q, 'first', 0, 0, 2 ** 40))
        g3 = _val(q, 'g3', None)
        g3 = None if g3 in (None, '', 'none') else _num(q, 'g3', 0, -5, 5)
        follow = M == 1 and str(_val(q, 'follow', '0')) in ('1', 'true', 'True')
        feat = _val(q, 'feat', None)
        feat = None if feat in (None, '', 'none') else int(_num(q, 'feat', 0, 0, M - 1))
        if fast:
            out = sim.hits(S, M, first, seed, nsim_fn(S, ph), dv=ph.dv, g3=g3, det=ph.det)
            out.update({'fast': True, 'vwin': S.vis_window(), 'version': VERSION})
            return out
        red = _val(q, 'reduced', None)
        red = None if red in (None, '', 'none') else str(red) in ('1', 'true', 'True')
        out = sim.run(S, M, first, seed, nsim_fn(S, ph), dv=ph.dv, g3=g3, follow=follow, feat=feat, reduced=red, det=ph.det)
        out.update({'d': S.d, 'W': S.W, 'N': S.N, 'slit': S.slit, 'g2': S.g2, 'ell': S.ell, 'lambda_pm': S.lam * 1e6,
                    'vwin': S.vis_window(), 'version': VERSION, 'L': S.L})
        return out
    raise ValueError('unknown request ' + path)


def handle_json(path, query_json):
    """For the browser: parameters as JSON in, JSON out (errors as {'error': ...})."""
    try:
        return json.dumps(handle(path, json.loads(query_json)), separators=(',', ':'), allow_nan=False)
    except Exception as exc:                              # noqa: BLE001 — every error goes back to the page
        return json.dumps({'error': f'{type(exc).__name__}: {exc}'})
