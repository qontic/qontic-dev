"""Mode B · the microscopic collision laboratory: one molecule and one gas particle as one wave Ψ(x, y, t).

A teaching model, reduced to one dimension each (x: the molecule's transverse position, y: the gas particle on the
same line), in units with ħ = 1 and the gas mass m = 1. It starts from the two-body Hamiltonian

    H = P²/2M + p²/2m + V(y − x),     V(r) = V_c exp(−r²/2r_c²) − C₆/(r⁶ + b⁶),

a regularised van der Waals interaction: the attractive −C₆/r⁶ tail of the real C₇₀–gas interaction, softened at
r ≲ b so that it stays finite in one dimension, plus a short-range repulsive core of finite height V_c (the overlap
of the electron clouds). The finite core lets the gas pass in one dimension when its energy is high enough, which a
three-dimensional collision does by going around. A 'contact' option replaces V by a narrow barrier with no tail.

The joint wave is evolved with the split-operator method (Strang splitting, exact kinetic step in momentum space,
second order in the time step) on a grid large enough that nothing reaches its edge: the evolution is unitary, the
total momentum is conserved because V depends only on y − x (to ~10⁻⁵ on the preview grid, where V(y − x) sampled with
dx ≠ dy breaks the symmetry slightly; ~10⁻¹⁰ on the full grid), and the energy to O(dt²).
The molecule starts in two packets at x = ±a (two paths) or in one packet; the gas particle as a packet coming from
the left. Everything shown is computed from Ψ:
  the joint density and phase, the probability current, the densities of each particle, the distribution of the
  separation r = y − x, the molecule's momentum distribution (the momentum transfer), its reduced density matrix
  ρ(x, x') = ∫ Ψ(x, y) Ψ*(x', y) dy (checked against the same trace taken in the gas's momentum space, Σ_k Ψ̃(x, k)Ψ̃*(x', k)),
  its eigenvalues from a Schmidt (singular-value) decomposition of Ψ, the coherence between the
  two packets γ = ‖ρ_LR‖₁ / √(Tr ρ_LL Tr ρ_RR), the purity and entanglement entropy, the norm, total momentum and energy;
  Pilot Wave pairs (X, Y) moved by dX/dt = Im(∂ₓΨ/Ψ)/M, dY/dt = Im(∂_yΨ/Ψ)/m (Heun steps, Ψ and ∇Ψ interpolated to
  the pair; no clipping), the molecule's conditional wave Ψ(x, Y(t)), and an equivariance check of 'ntraj' pairs
  drawn from |Ψ(0)|² against |Ψ(t)|² at the end.
"""
import math, json, os, time
import numpy as np
from .numerics import fft2, ifft2, b64

PRESETS = {
    'hard': {'label': 'hard collision: the gas bounces back from either packet (a complete record)',
             'Vc': 45.0, 'rc': 0.7, 'C6': 200.0, 'b': 1.5, 'two': True},
    'soft': {'label': 'soft collision: the gas is partly transmitted (a partial record)',
             'Vc': 30.0, 'rc': 0.7, 'C6': 200.0, 'b': 1.5, 'two': True},
    'single': {'label': 'one packet: the momentum transfer of a hard collision, no superposition to lose',
               'Vc': 45.0, 'rc': 0.7, 'C6': 200.0, 'b': 1.5, 'two': False},
    'contact': {'label': 'contact-like: a narrow barrier of the soft collision\'s height, no attractive tail',
                'Vc': 12.44, 'rc': 0.35, 'C6': 0.0, 'b': 1.5, 'two': True},
}
QUALITY = {'full': {'Nx': 256, 'Ny': 384, 'ntraj': 6000, 'dt': 0.004},
           'preview': {'Nx': 256, 'Ny': 256, 'ntraj': 3000, 'dt': 0.005}}     # 128 points in x are too few for the guidance
LIMITS = {'Vc': (0.0, 80.0), 'rc': (0.3, 1.5), 'C6': (0.0, 400.0), 'b': (0.8, 3.0), 'M': (5.0, 200.0), 'k0': (2.0, 7.0),
          'a': (1.5, 4.0), 'sy': (0.8, 2.5)}
_CACHE = {}


def potential(r, Vc, rc, C6, b):
    return Vc * np.exp(-r ** 2 / (2 * rc ** 2)) - C6 / (r ** 6 + b ** 6)


def simulate(Vc=30.0, rc=0.7, C6=60.0, b=1.5, M=40.0, m=1.0, a=2.5, sx=0.4, y0=-10.0, sy=1.2, k0=5.0, two=True,
             Nx=256, Ny=384, X=6.0, Y=32.0, t_end=4.4, dt=0.004, nsamp=61, ntraj=6000, nshow=8, seed=5, label=''):
    t_start = time.perf_counter()
    x = np.linspace(-X, X, Nx, endpoint=False)
    y = np.linspace(-Y, Y, Ny, endpoint=False)
    dx, dy = x[1] - x[0], y[1] - y[0]
    kx = 2 * math.pi * np.fft.fftfreq(Nx, dx)
    ky = 2 * math.pi * np.fft.fftfreq(Ny, dy)
    xx, yy = np.meshgrid(x, y, indexing='ij')
    if two:
        phi = np.exp(-(x - a) ** 2 / (4 * sx ** 2)) + np.exp(-(x + a) ** 2 / (4 * sx ** 2))
    else:
        phi = np.exp(-(x + a) ** 2 / (4 * sx ** 2))
    chi = np.exp(-(y - y0) ** 2 / (4 * sy ** 2) + 1j * k0 * y)
    psi = np.outer(phi, chi).astype(complex)
    psi /= math.sqrt(np.sum(np.abs(psi) ** 2) * dx * dy)
    V = potential(yy - xx, Vc, rc, C6, b)
    Tk = kx[:, None] ** 2 / (2 * M) + ky[None, :] ** 2 / (2 * m)
    K = np.exp(-1j * dt * Tk)
    Vh = np.exp(-0.5j * dt * V)
    nsteps = int(round(t_end / dt))
    samp = sorted(set(np.round(np.linspace(0, nsteps, nsamp)).astype(int).tolist()))
    rng = np.random.default_rng(seed)
    p0 = (np.abs(psi) ** 2).ravel()
    idx = rng.choice(p0.size, ntraj, p=p0 / p0.sum())
    PX = x[idx // Ny] + (rng.random(ntraj) - 0.5) * dx
    PY = y[idx % Ny] + (rng.random(ntraj) - 0.5) * dy

    def interp(f, PX, PY):
        # cubic (4 × 4 point Lagrange) interpolation on the periodic grid; bilinear interpolation of a carrier
        # e^{ik₀y} with a few points per wavelength is not accurate enough for the guidance equation
        tx, ty = (PX - x[0]) / dx, (PY - y[0]) / dy
        i0, j0 = np.floor(tx).astype(int), np.floor(ty).astype(int)
        u, w = tx - i0, ty - j0

        def lag(t):
            return [-t * (t - 1) * (t - 2) / 6, (t + 1) * (t - 1) * (t - 2) / 2, -(t + 1) * t * (t - 2) / 2, (t + 1) * t * (t - 1) / 6]
        cu, cw = lag(u), lag(w)
        out = 0
        for a_ in range(4):
            ii = (i0 + a_ - 1) % Nx
            row = 0
            for b_ in range(4):
                row = row + cw[b_] * f[ii, (j0 + b_ - 1) % Ny]
            out = out + cu[a_] * row
        return out

    def grads(ps):
        F = fft2(ps)
        return ifft2(1j * kx[:, None] * F), ifft2(1j * ky[None, :] * F)

    def vel(ps, PX, PY):
        gx, gy = grads(ps)
        p_, gx_, gy_ = interp(ps, PX, PY), interp(gx, PX, PY), interp(gy, PX, PY)
        den = np.maximum(np.abs(p_) ** 2, np.abs(ps).max() ** 2 * 1e-12)       # a floor against 0/0, not a clip
        return np.imag(np.conj(p_) * gx_) / den / M, np.imag(np.conj(p_) * gy_) / den / m

    # the display grid: 64 points in x, 144 in y (|y| ≤ 24)
    xd = np.linspace(-X, X, 64, endpoint=False) + X / 64
    yd = np.linspace(-24, 24, 144, endpoint=False) + 24 / 144
    ix = np.clip(np.round((xd - x[0]) / dx).astype(int), 0, Nx - 1)
    iy = np.clip(np.round((yd - y[0]) / dy).astype(int), 0, Ny - 1)
    kd = np.linspace(-20, 20, 81)
    rbins = np.linspace(-26, 26, 105)
    L, R = x < 0, x >= 0
    rec = {k: [] for k in ('t', 'amp', 'ph', 'jx', 'jy', 'mol', 'gas', 'rdist', 'pk', 'rho', 'gamma', 'purity', 'entropy',
                           'norm', 'P', 'E', 'Emol', 'Egas', 'Epot', 'pmol', 'pgas', 'rmean', 'cond', 'trajX', 'trajY', 'ptrace')}
    show = np.arange(nshow) * (ntraj // nshow)
    vx, vy = vel(psi, PX, PY)
    for n in range(nsteps + 1):
        if n in samp:
            den = np.abs(psi) ** 2
            F = fft2(psi)
            pk2 = np.abs(F) ** 2
            pk2 /= pk2.sum()
            norm = float(np.sum(den) * dx * dy)
            rec['t'].append(round(n * dt, 4))
            sub = den[np.ix_(ix, iy)]
            rec['amp'].append(np.round(255 * np.sqrt(sub / max(sub.max(), 1e-300))).astype(np.uint8))
            rec['ph'].append(np.round((np.angle(psi[np.ix_(ix, iy)]) + math.pi) / (2 * math.pi) * 255).astype(np.uint8))
            gx, gy = grads(psi)
            jx = np.imag(np.conj(psi) * gx) / M
            jy = np.imag(np.conj(psi) * gy) / m
            cx, cy = ix[::4], iy[::6]
            rec['jx'].append(np.round(jx[np.ix_(cx, cy)], 5))
            rec['jy'].append(np.round(jy[np.ix_(cx, cy)], 5))
            mol = den.sum(axis=1) * dy
            gas = den.sum(axis=0) * dx
            rec['mol'].append(np.round(mol[ix] / max(mol.max(), 1e-300), 4))
            rec['gas'].append(np.round(gas[iy] / max(gas.max(), 1e-300), 4))
            h = np.histogram((yy - xx).ravel(), bins=rbins, weights=den.ravel() * dx * dy)[0]
            rec['rdist'].append(np.round(h / max(h.max(), 1e-300), 4))
            rec['rmean'].append(float(np.sum(np.abs(yy - xx) * den) * dx * dy / norm))
            pkx = pk2.sum(axis=1)
            ks = np.fft.fftshift(kx)
            rec['pk'].append(np.round(np.interp(kd, ks, np.fft.fftshift(pkx)) / max(pkx.max(), 1e-300), 4))
            # momentum and energy (closed system: both conserved)
            Pm = float(np.sum(pk2 * kx[:, None]))
            Pg = float(np.sum(pk2 * ky[None, :]))
            Em = float(np.sum(pk2 * kx[:, None] ** 2 / (2 * M)))
            Eg = float(np.sum(pk2 * ky[None, :] ** 2 / (2 * m)))
            Ep = float(np.sum(den * V) * dx * dy / norm)
            rec['norm'].append(norm)
            rec['P'].append(Pm + Pg)
            rec['pmol'].append(Pm)
            rec['pgas'].append(Pg)
            rec['E'].append(Em + Eg + Ep)
            rec['Emol'].append(Em)
            rec['Egas'].append(Eg)
            rec['Epot'].append(Ep)
            # the molecule alone: partial trace over the gas, and the same from a Schmidt (singular value) decomposition
            rho = psi @ psi.conj().T * dy * dx
            rho = rho / np.real(np.trace(rho))
            # the same partial trace done independently, over the gas's momentum (Parseval: FFT along y)
            Fy = np.fft.fft(psi, axis=1)
            rho2 = Fy @ Fy.conj().T
            rho2 = rho2 / np.real(np.trace(rho2))
            rec['ptrace'].append(float(np.abs(rho - rho2).max()))
            sv = np.linalg.svd(psi, compute_uv=False)                  # Schmidt coefficients: purity and entropy
            if two:
                tn = float(np.sum(np.linalg.svd(rho[np.ix_(L, R)], compute_uv=False)))
                tl, tr_ = float(np.real(np.trace(rho[np.ix_(L, L)]))), float(np.real(np.trace(rho[np.ix_(R, R)])))
                rec['gamma'].append(tn / math.sqrt(max(tl * tr_, 1e-300)))
            else:
                rec['gamma'].append(None)
            rec['purity'].append(float(np.sum(sv ** 4) / np.sum(sv ** 2) ** 2))
            lam = sv ** 2 / np.sum(sv ** 2)
            rec['entropy'].append(float(-np.sum(lam[lam > 1e-14] * np.log2(lam[lam > 1e-14]))))
            rs = np.abs(rho[np.ix_(ix, ix)])
            rec['rho'].append(np.round(255 * rs / max(rs.max(), 1e-300)).astype(np.uint8))
            jy_ = np.clip(np.round((PY[show] - y[0]) / dy).astype(int), 0, Ny - 1)
            cw = np.abs(psi[:, jy_].T) ** 2
            cw = cw[:, ix]
            rec['cond'].append(np.round(255 * cw / np.maximum(cw.max(axis=1, keepdims=True), 1e-300)).astype(np.uint8))
            rec['trajX'].append(np.round(PX[show], 4))
            rec['trajY'].append(np.round(PY[show], 4))
        if n == nsteps:
            break
        psi = Vh * psi
        psi = ifft2(K * fft2(psi))
        psi = Vh * psi
        PXp, PYp = PX + dt * vx, PY + dt * vy
        vx2, vy2 = vel(psi, PXp, PYp)
        PX = PX + 0.5 * dt * (vx + vx2)
        PY = PY + 0.5 * dt * (vy + vy2)
        vx, vy = vel(psi, PX, PY)
    # equivariance: the moved pairs against |Ψ(t_end)|²
    den = np.abs(psi) ** 2

    def ks(samples, grid, w):
        cw = np.cumsum(w) / w.sum()
        s = np.sort(samples)
        Fv = np.interp(s, grid + (grid[1] - grid[0]) / 2, cw)
        e = np.arange(1, len(s) + 1) / len(s)
        return float(max(np.max(np.abs(e - Fv)), np.max(np.abs(e - 1 / len(s) - Fv))))
    eq = {'n': ntraj, 'ks_y': ks(PY, y, den.sum(axis=0)), 'ks_x': ks(PX, x, den.sum(axis=1)), 'ks_95': 1.36 / math.sqrt(ntraj),
          'right_share_traj': float(np.mean(PX > 0)), 'right_share_psi': float(den[x >= 0].sum() / den.sum())}
    pack = lambda arr: {'shape': list(np.asarray(arr).shape), 'amp': b64(np.asarray(arr, dtype=np.uint8))}
    rr = np.linspace(-8, 8, 321)
    E_rel = (m * M / (m + M)) * (k0 / m) ** 2 / 2                 # relative kinetic energy (molecule at rest)
    out = {'params': {'Vc': Vc, 'rc': rc, 'C6': C6, 'b': b, 'M': M, 'm': m, 'a': a, 'sx': sx, 'y0': y0, 'sy': sy, 'k0': k0,
                      'two': two, 'dt': dt, 'Nx': Nx, 'Ny': Ny, 'X': X, 'Y': Y, 't_end': t_end},
           'label': label, 'x': [float(xd[0]), float(xd[1] - xd[0]), 64], 'y': [float(yd[0]), float(yd[1] - yd[0]), 144],
           'kd': kd.tolist(), 'rbins': [float(rbins[0]), float(rbins[1] - rbins[0]), len(rbins) - 1],
           'pot': {'r': rr.tolist(), 'V': np.round(potential(rr, Vc, rc, C6, b), 4).tolist(), 'E_rel': E_rel,
                   'Vmin': float(potential(rr, Vc, rc, C6, b).min()), 'Vmax': float(potential(rr, Vc, rc, C6, b).max())},
           't': rec['t'], 'img': pack(rec['amp']), 'phase': pack(rec['ph']), 'rho': pack(rec['rho']), 'cond': pack(rec['cond']),
           'jx': np.array(rec['jx']).tolist(), 'jy': np.array(rec['jy']).tolist(), 'jgrid': [ix[::4].size, iy[::6].size],
           'mol': np.array(rec['mol']).tolist(), 'gas': np.array(rec['gas']).tolist(), 'rdist': np.array(rec['rdist']).tolist(),
           'pk': np.array(rec['pk']).tolist(), 'gamma': rec['gamma'], 'purity': np.round(rec['purity'], 6).tolist(),
           'entropy': np.round(rec['entropy'], 6).tolist(), 'norm': rec['norm'], 'P': rec['P'], 'E': rec['E'],
           'Emol': rec['Emol'], 'Egas': rec['Egas'], 'Epot': rec['Epot'], 'pmol': rec['pmol'], 'pgas': rec['pgas'],
           'rmean': rec['rmean'], 'ptrace_max': float(max(rec['ptrace'])),
           'trajX': np.array(rec['trajX']).tolist(), 'trajY': np.array(rec['trajY']).tolist(), 'equivariance': eq,
           'conservation': {'norm_drift': float(max(abs(n - rec['norm'][0]) for n in rec['norm'])),
                            'P_drift': float(max(abs(p - rec['P'][0]) for p in rec['P'])),
                            'E_drift_rel': float(max(abs(e - rec['E'][0]) for e in rec['E']) / abs(rec['E'][0]))},
           'seconds': round(time.perf_counter() - t_start, 2)}
    # when the two are closest: for 'just before', 'during' and 'after' the collision
    out['t_closest'] = rec['t'][int(np.argmin(rec['rmean']))]
    return out


def _num(q, k, default, lo, hi):
    v = q.get(k, default)
    v = v[0] if isinstance(v, list) else v
    v = float(default if v in (None, '') else v)
    if not math.isfinite(v) or not lo <= v <= hi:
        raise ValueError(f'{k} = {v} outside {lo} … {hi}')
    return v


def handle(q):
    """preset (hard, soft, single, contact) and quality (preview, full); any of Vc, rc, C6, b, M, k0, a, sy overrides
    the preset. A preset at full quality comes from data/collisionlab.json when that file exists (computed by this
    function at build time; 'source' says so); live=1 always computes."""
    q = q or {}
    name = str(q.get('preset', 'hard'))
    name = name if name in PRESETS else 'hard'
    quality = str(q.get('quality', 'preview'))
    quality = quality if quality in QUALITY else 'preview'
    pr = dict(PRESETS[name])
    custom = False
    for k in ('Vc', 'rc', 'C6', 'b', 'M', 'k0', 'a', 'sy'):
        if k in q and q[k] not in (None, ''):
            pr[k] = _num(q, k, 0, *LIMITS[k])
            custom = True
    live = str(q.get('live', '0')) in ('1', 'true', 'True')
    key = json.dumps([name, quality, sorted((k, v) for k, v in pr.items() if k != 'label')])
    if key in _CACHE and not live:
        return _CACHE[key]
    here = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'collisionlab.json')
    if not custom and not live and quality == 'full' and os.path.exists(here):
        with open(here) as f:
            data = json.load(f)
        if name in data:
            out = data[name]
            out['source'] = 'file'
            _CACHE[key] = out
            return out
    kw = {k: v for k, v in pr.items() if k != 'label'}
    out = simulate(label=pr['label'], **kw, **QUALITY[quality])
    out['source'] = 'live'
    out['preset'] = name
    out['quality'] = quality
    if len(_CACHE) > 8:
        _CACHE.clear()
    _CACHE[key] = out
    return out
