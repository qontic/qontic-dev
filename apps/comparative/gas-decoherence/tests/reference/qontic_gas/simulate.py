"""One history per molecule, the same for all three interpretations.

The beam is broad and lights G1 incoherently, so a molecule from G1 slit n is the molecule from slit 0 moved by n·d.
Every molecule is therefore computed from slit 0 (well inside the grid) and shown moved by a whole number of periods,
chosen uniformly among those that put it on the screen. This gives the pattern of a broad beam exactly.

A history, given its random numbers (a generator seeded by (run seed, molecule number), so any molecule can be replayed
on its own):
  entry place u in the slit (accepted with the probability of passing G1), its wave ψ = Gaussian (rms σ₀) × G1;
  its Pilot Wave position from a quantile u_q of |ψ|² (the equal-quantile rule: in one dimension Bohmian trajectories
  never cross, so ∫_{-∞}^{X(s)} |ψ(x, s)|² dx stays u_q; this is the guidance equation dX/ds = 2D Im(∂ₓψ/ψ) solved
  exactly, with no time steps);
  collisions: their number from Poisson(n̄), times uniform over the flight, kicks q from N(0, (1/2ℓ)²). At each one the
  wave is propagated exactly to that time and multiplied by e^(iqx) (|ψ|² unchanged, so X does not jump);
  G2 at s = 1/2: the molecule passes with probability T₂(X)²; then ψ -> T₂ψ (normalised) and the quantile is
  recomputed at the same X;
  the click at X(1); with the G3 mask, an ion with probability T₃(X − x_s)².
"""
import math, time
import numpy as np
from .numerics import fft, ifft, pack_field, pack_density, b64


# ---------------------------------------------------------------- random numbers of one molecule
def draws(S, seed, index, nbar_of_v, dv=0.0):
    """All random numbers of molecule `index` of run `seed` (independent of the other molecules)."""
    rng = np.random.default_rng([int(seed), int(index)])
    cand = (rng.random(64) - 0.5) * S.d
    acc = rng.random(64)
    ok = np.nonzero(acc < S.g1_pass(cand))[0]
    u = float(cand[ok[0]]) if len(ok) else 0.0
    uq, ug2, ug3, udisp, zv, zdet = rng.random(), rng.random(), rng.random(), rng.random(), rng.standard_normal(), rng.standard_normal()
    v = S.v * (1 + dv * float(np.clip(zv, -3, 3)))
    nbar = float(nbar_of_v(v))
    k = int(rng.poisson(nbar)) if nbar > 0 else 0
    times = np.sort(rng.random(k))
    q = rng.standard_normal(k) / (2 * S.ell)
    return {'index': int(index), 'u': u, 'uq': uq, 'ug2': ug2, 'ug3': ug3, 'udisp': udisp, 'v': v, 'nbar': nbar,
            'times': times, 'q': q, 'zdet': zdet}


# ---------------------------------------------------------------- the equal-quantile positions
def cdf_rows(S, rho):
    """Normalised cumulative distribution at the right edges of the grid cells (rows = molecules)."""
    c = np.cumsum(rho, axis=-1)
    return c / np.maximum(c[..., -1:], 1e-300)


def position_of_quantile(S, c, u):
    """X with F(X) = u for each row (F linear inside a cell: the density is constant over a cell)."""
    c = np.atleast_2d(c)
    u = np.atleast_1d(u)
    k = np.clip((c < u[:, None]).sum(axis=1), 0, S.N - 1)
    r = np.arange(c.shape[0])
    lo = np.where(k > 0, c[r, np.maximum(k - 1, 0)], 0.0)
    hi = c[r, k]
    f = np.clip((u - lo) / np.maximum(hi - lo, 1e-300), 0, 1)
    return S.x[0] - S.dx / 2 + (k + f) * S.dx


def cell_of(S, X):
    """Index of the grid cell that holds X (the wave is a value per cell, so a mask acts per cell)."""
    return np.clip(np.floor((np.asarray(X) - (S.x[0] - S.dx / 2)) / S.dx).astype(int), 0, S.N - 1)


def quantile_of_position(S, c, X):
    c = np.atleast_2d(c)
    X = np.atleast_1d(X)
    t = (X - (S.x[0] - S.dx / 2)) / S.dx
    k = np.clip(np.floor(t).astype(int), 0, S.N - 1)
    r = np.arange(c.shape[0])
    lo = np.where(k > 0, c[r, np.maximum(k - 1, 0)], 0.0)
    return lo + np.clip(t - k, 0, 1) * (c[r, k] - lo)


# ---------------------------------------------------------------- the record of one collision (Many Worlds branches)
def kick_bins(S, prob_x, q, ell, full=True):
    """Branches of one gas record: kick bins Δq = 2/w wide (w: rms width of the molecule's wave at the collision; kicks
    closer than that hardly change its state), with their Born weights (Gaussian P(q), rms 1/2ℓ).
    Returns (bins [[q, weight], ...] with weight ≥ 10⁻³ plus ours, K, index of ours, Δq)."""
    p = prob_x / max(prob_x.sum(), 1e-300)
    mu = float(np.sum(p * S.x))
    w = max(math.sqrt(float(np.sum(p * (S.x - mu) ** 2))), S.dx)
    sq, dq = 1 / (2 * ell), 2 / w
    n = int(math.ceil(4 * sq / dq))
    edges = (np.arange(-n, n + 1) - 0.5) * dq
    cdf = np.array([0.5 * (1 + math.erf(z / (sq * math.sqrt(2)))) for z in edges])
    wts = np.diff(cdf)
    ours = int(np.clip(round(q / dq) + n, 0, len(wts) - 1))
    keep = [i for i in range(len(wts)) if wts[i] >= 1e-3 or i == ours]
    if not full:
        return None, len(keep), None, round(dq, 4)
    bins = [[round(float((i - n) * dq), 3), round(float(wts[i]), 5)] for i in keep]
    return bins, len(keep), keep.index(ours), round(dq, 4)


# ---------------------------------------------------------------- a run of M molecules
def _propagators(S, vs):
    """Free-flight phase over one frame for each speed (D ∝ 1/v) and the edge absorption over one frame."""
    ds = 1.0 / S.frames
    if np.allclose(vs, S.v):
        ph = np.exp(-1j * S.D * S.kx ** 2 * ds)[None, :]
    else:
        ph = np.exp(-1j * (S.D * S.v / vs)[:, None] * S.kx[None, :] ** 2 * ds)
    return ph, np.exp(-S.absorb * ds)


def _step_row(S, psi, D, ds):
    return ifft(fft(psi) * np.exp(-1j * D * S.kx ** 2 * ds)) * np.exp(-S.absorb * ds)


def display_shift(S, Xrel, udisp):
    """Whole number of periods that puts the molecule at Xrel inside the screen window [−w, w), chosen uniformly."""
    w = S.vis_window()
    m = max(1, int(round(2 * w / S.d)))
    n0 = math.ceil((-w - Xrel) / S.d - 1e-9)
    return (n0 + min(m - 1, int(udisp * m))) * S.d


def run(S, M, first, seed, nbar_of_v, dv=0.0, g3=None, follow=False, feat=None, fields=True, ell=None, reduced=None, det=0.0):
    """Molecules first … first+M−1 of run `seed`. follow (M = 1): molecules are sent until one passes G2; the ones
    stopped before it are reported in 'stoppedBefore' and skipped in the numbering."""
    t0 = time.perf_counter()
    ell = S.ell if ell is None else ell
    reduced = (M == 1) if reduced is None else reduced
    if follow and M == 1:
        stopped, idx = 0, first
        for _ in range(40):
            out = _run(S, 8, idx, seed, nbar_of_v, dv, g3, None, False, ell, False, det)
            k = next((i for i, m in enumerate(out['mols']) if m['stop'] is None), None)
            if k is not None:
                stopped += k
                idx += k
                break
            stopped += 8
            idx += 8
        out = _run(S, 1, idx, seed, nbar_of_v, dv, g3, 0, fields, ell, reduced, det)
        out['stoppedBefore'] = stopped
        out['first'] = idx
        out['ms'] = round((time.perf_counter() - t0) * 1000, 1)
        return out
    out = _run(S, M, first, seed, nbar_of_v, dv, g3, feat, fields, ell, reduced, det)
    out['stoppedBefore'] = 0
    out['ms'] = round((time.perf_counter() - t0) * 1000, 1)
    return out


def _run(S, M, first, seed, nbar_of_v, dv, g3, feat, fields, ell, reduced, det=0.0):
    dr = [draws(S, seed, first + m, nbar_of_v, dv) for m in range(M)]
    vs = np.array([d['v'] for d in dr])
    Ds = S.D * S.v / vs
    psi = np.array([S.packet(0, d['u'])[0] for d in dr])
    uq = np.array([d['uq'] for d in dr])
    X = position_of_quantile(S, cdf_rows(S, np.abs(psi) ** 2), uq)
    traj = np.zeros((M, S.frames + 1))
    traj[:, 0] = X
    alive = np.ones(M, bool)
    stop = [None] * M
    cols = [[] for _ in range(M)]
    ph, edge = _propagators(S, vs)
    ens = np.zeros((S.frames + 1, S.N))
    ens[0] = np.sum(np.abs(psi) ** 2, axis=0)
    ci = [0] * M
    ds = 1.0 / S.frames
    for f in range(S.frames):
        s0, s1 = f * ds, (f + 1) * ds
        special = [m for m in range(M) if alive[m] and ci[m] < len(dr[m]['times']) and dr[m]['times'][ci[m]] < s1]
        if not special:
            psi = ifft(fft(psi, axis=1) * ph, axis=1) * edge[None, :]
        else:
            rest = np.ones(M, bool)
            rest[special] = False
            if rest.any():
                psi[rest] = ifft(fft(psi[rest], axis=1) * (ph if ph.shape[0] == 1 else ph[rest]), axis=1) * edge[None, :]
        for m in special:                            # collisions inside this frame, at their exact times
            t = s0
            while ci[m] < len(dr[m]['times']) and dr[m]['times'][ci[m]] < s1:
                sc_, q = float(dr[m]['times'][ci[m]]), float(dr[m]['q'][ci[m]])
                psi[m] = _step_row(S, psi[m], Ds[m], sc_ - t)
                rho = np.abs(psi[m]) ** 2
                xc = float(position_of_quantile(S, cdf_rows(S, rho[None, :]), np.array([uq[m]]))[0])
                _, K, _, dq = kick_bins(S, rho, q, ell, full=False)
                cols[m].append({'s': round(sc_, 5), 'xc': xc, 'q': round(q, 4), 'K': K, 'dq': dq})
                psi[m] = psi[m] * np.exp(1j * q * S.x)
                t = sc_
                ci[m] += 1
            psi[m] = _step_row(S, psi[m], Ds[m], s1 - t)
        if f + 1 == S.frames // 2:                   # G2: pass with probability T₂(X)², then recompute the quantile
            Xg = position_of_quantile(S, cdf_rows(S, np.abs(psi) ** 2), uq)
            T2X = S.T2[cell_of(S, Xg)] ** 2
            for m in range(M):
                if alive[m] and not dr[m]['ug2'] < T2X[m]:
                    alive[m] = False
                    stop[m] = {'s': 0.5, 'x': float(Xg[m])}
            psi = psi * S.T2[None, :]
            psi[~alive] = 0
            if alive.any():
                c = cdf_rows(S, np.abs(psi[alive]) ** 2)
                uq[alive] = quantile_of_position(S, c, Xg[alive])
        rho = np.abs(psi) ** 2
        if alive.any():
            X = X.copy()
            X[alive] = position_of_quantile(S, cdf_rows(S, rho[alive]), uq[alive])
        traj[:, f + 1] = X
        ens[f + 1] = rho.sum(axis=0)
    # where each molecule is shown: moved by whole periods so that its click (or its stop at G2) is on the screen
    Xrec = X + det * np.array([d['zdet'] for d in dr])        # what the screen records (resolution blur)
    shifts = np.array([display_shift(S, Xrec[m] if alive[m] else stop[m]['x'], dr[m]['udisp']) for m in range(M)])
    hits = np.where(alive, Xrec, np.nan)
    ions = None
    if g3 is not None:
        ions = [bool(alive[m] and dr[m]['ug3'] < float(np.interp(((X[m] - g3 + S.d / 2) % S.d) - S.d / 2, S.x, S.grating(S.x, 0.0))) ** 2)
                for m in range(M)]
    if feat is None:
        al = np.nonzero(alive)[0]
        feat = int(al[0]) if len(al) else 0
    mols = []
    for m in range(M):
        sh = shifts[m]
        for c in cols[m]:
            c['xc'] = round(c['xc'] + sh, 4)
        mols.append({'i': dr[m]['index'], 'u': round(dr[m]['u'], 4), 'v': round(dr[m]['v'], 2), 'shift': round(float(sh), 4),
                     'stop': None if stop[m] is None else 0.5,
                     'hit': None if not alive[m] else round(float(hits[m] + sh), 4), 'arrive': None if not alive[m] else round(float(X[m] + sh), 4),
                     'X': np.round(traj[m] + sh, 3).tolist() if stop[m] is None else
                          np.round(np.where(np.arange(S.frames + 1) <= S.frames // 2, traj[m] + sh, traj[m, S.frames // 2] + sh), 3).tolist(),
                     'cols': cols[m], 'ion': None if ions is None else ions[m]})
    out = {'M': M, 'first': first, 'seed': seed, 'feat': feat, 'frames': S.frames, 'mols': mols,
           'nbar': float(np.mean([d['nbar'] for d in dr]))}
    # the density of this run's molecules, each from every G1 slit (an estimate of the broad-beam density)
    out['ensemble'] = pack_density(periodize(S, ens).astype(np.float32)) if M > 1 else None
    if fields:
        out.update(featured(S, dr[feat], shifts[feat], ell, alive[feat], reduced))
        out['featArrive'] = None if not alive[feat] else round(float(X[feat] + shifts[feat]), 4)
    return out


def hits(S, M, first, seed, nbar_of_v, dv=0.0, g3=None, ell=None, det=0.0):
    """The same histories without pictures: only the click (or the stop at G2), the ion and the records. Because the
    quantile of the Pilot Wave position does not change between events, the waves are propagated exactly from event to
    event (collisions, G2, the G3 plane) and nothing else is computed. Same random numbers, same clicks as run()."""
    t0 = time.perf_counter()
    ell = S.ell if ell is None else ell
    dr = [draws(S, seed, first + m, nbar_of_v, dv) for m in range(M)]
    vs = np.array([d['v'] for d in dr])
    Ds = S.D * S.v / vs
    psi = np.array([S.packet(0, d['u'])[0] for d in dr])
    uq = np.array([d['uq'] for d in dr])
    K = [[] for _ in range(M)]
    DQ = [[] for _ in range(M)]

    def segment(psi, a, b, alive):
        # rows without collisions in [a, b) together, the others event by event (a stopped molecule has no more)
        late = [m for m in range(M) if alive[m] and np.any((dr[m]['times'] >= a) & (dr[m]['times'] < b))]
        ph = np.exp(-1j * Ds[:, None] * S.kx[None, :] ** 2 * (b - a))
        e = np.exp(-S.absorb * (b - a))[None, :]
        free = np.ones(M, bool)
        free[late] = False
        if free.any():
            psi[free] = ifft(fft(psi[free], axis=1) * ph[free], axis=1) * e
        for m in late:
            t = a
            for sc_, q in zip(dr[m]['times'], dr[m]['q']):
                if not a <= sc_ < b:
                    continue
                psi[m] = _step_row(S, psi[m], Ds[m], sc_ - t)
                _kb = kick_bins(S, np.abs(psi[m]) ** 2, q, ell, full=False)
                K[m].append(_kb[1])
                DQ[m].append(_kb[3])
                psi[m] = psi[m] * np.exp(1j * q * S.x)
                t = sc_
            psi[m] = _step_row(S, psi[m], Ds[m], b - t)
        return psi

    psi = segment(psi, 0.0, 0.5, np.ones(M, bool))
    Xg = position_of_quantile(S, cdf_rows(S, np.abs(psi) ** 2), uq)
    T2X = S.T2[cell_of(S, Xg)] ** 2
    alive = np.array([dr[m]['ug2'] < T2X[m] for m in range(M)])
    psi = psi * S.T2[None, :]
    psi[~alive] = 0
    if alive.any():
        uq[alive] = quantile_of_position(S, cdf_rows(S, np.abs(psi[alive]) ** 2), Xg[alive])
    psi = segment(psi, 0.5, 1.0 + 1e-12, alive)
    X = Xg.copy()
    if alive.any():
        X[alive] = position_of_quantile(S, cdf_rows(S, np.abs(psi[alive]) ** 2), uq[alive])
    out_hit, out_ion, shifts = [], [], []
    for m in range(M):
        xr = X[m] + det * dr[m]['zdet']                       # what the screen records (resolution blur)
        sh = display_shift(S, xr if alive[m] else Xg[m], dr[m]['udisp'])
        shifts.append(sh)
        out_hit.append(round(float(xr + sh), 4) if alive[m] else None)
        if g3 is None:
            out_ion.append(None)
        else:
            out_ion.append(bool(alive[m] and dr[m]['ug3'] < float(np.interp(((X[m] - g3 + S.d / 2) % S.d) - S.d / 2, S.x, S.grating(S.x, 0.0))) ** 2))
    return {'M': M, 'first': first, 'seed': seed, 'hit': out_hit, 'ion': out_ion, 'stop': [None if a else round(float(Xg[m] + shifts[m]), 4) for m, a in enumerate(alive)],
            'ncol': [len(k) for k in K], 'K': K, 'dq': DQ, 'v': [round(d['v'], 2) for d in dr],
            'nbar': float(np.mean([d['nbar'] for d in dr])), 'ms': round((time.perf_counter() - t0) * 1000, 1)}


def periodize(S, F):
    """Σ_n F(x − n d) over every slit whose copy reaches the grid: the density of a broad, incoherent beam."""
    F = np.atleast_2d(F)
    out = np.zeros_like(F, dtype=float)
    nmax = int(math.ceil(2 * S.W / S.d)) + 1
    for n in range(-nmax, nmax + 1):
        sh = n * S.d
        out += np.array([np.interp(S.x - sh, S.x, row, left=0, right=0) for row in F])
    return out / (2 * nmax + 1)


# ---------------------------------------------------------------- the molecule we follow, frame by frame
def _coh_image(x2, rho, centre, half=3.0, n=72):
    xs = centre + np.linspace(-half, half, n)
    i = np.clip(np.round((xs - x2[0]) / (x2[1] - x2[0])).astype(int), 0, len(x2) - 1)
    a = np.abs(rho[np.ix_(i, i)])
    a = a / (a.max() + 1e-30)
    return {'x0': round(float(xs[0]), 3), 'x1': round(float(xs[-1]), 3), 'n': n, 'amp': b64(np.round(255 * a).astype(np.uint8))}


def pack_current(S, frames, D):
    """Probability current j = 2D Im(ψ* ∂ψ/∂x) of the followed molecule on every frame (per unit flight fraction s),
    as uint8 with 128 = 0, scaled by each frame's largest |j|."""
    F = np.asarray(frames, dtype=complex)
    dpsi = ifft(fft(F, axis=1) * (1j * S.kx)[None, :], axis=1)
    j = 2 * D * np.imag(np.conj(F) * dpsi)
    mx = np.abs(j).max(axis=1, keepdims=True) + 1e-30
    return {'shape': list(j.shape), 'amp': b64(np.round(127.5 + 127 * j / mx).astype(np.uint8)), 'max': np.round(mx[:, 0], 6).tolist()}


def collision_snapshot(S, psi, q, s, shift, half=3.0, n=192):
    """What one collision does to the molecule's wave (effective model): the wave just before the collision near the
    molecule (|ψ|², phase), its momentum distribution, and |χ(Δq)| = |∫|ψ|² e^(iΔq x) dx|, the overlap of two
    states that differ by kicks Δq apart (how distinguishable two gas records are). After the collision the wave is
    exactly e^(iqx) ψ: the same |ψ|², the phase tilted by q x, the momentum distribution shifted by q."""
    p = np.abs(psi) ** 2
    pn = p / max(p.sum(), 1e-300)
    mu = float(np.sum(pn * S.x))
    xs = mu + np.linspace(-half, half, n)
    i = np.clip(np.round((xs - S.x[0]) / S.dx).astype(int), 0, S.N - 1)
    amp = np.abs(psi[i]) ** 2
    amp = amp / (amp.max() + 1e-300)
    ph = np.angle(psi[i] * np.exp(-1j * np.angle(psi[i[n // 2]])))
    kk = np.fft.fftshift(S.kx)
    pk = np.fft.fftshift(np.abs(fft(psi)) ** 2)
    sel = np.abs(kk) <= 45
    dqs = np.linspace(0, 60, 61)
    chi = np.abs(np.exp(1j * dqs[:, None] * S.x[None, :]) @ pn)
    return {'s': round(float(s), 5), 'q': round(float(q), 4), 'x0': round(float(xs[0] + shift), 4), 'x1': round(float(xs[-1] + shift), 4),
            'dens': np.round(amp, 4).tolist(), 'phase': np.round(ph, 4).tolist(), 'k': np.round(kk[sel], 3).tolist(),
            'pk': np.round(pk[sel] / pk[sel].max(), 5).tolist(), 'dq': dqs.tolist(), 'chi': np.round(chi, 5).tolist(),
            'width': round(math.sqrt(float(np.sum(pn * (S.x - mu) ** 2))), 4)}


def featured(S, d, shift, ell, alive, reduced=True):
    """The followed molecule: its own wave on every frame (pure: its conditional wave, our branch), its reduced
    density if the gas is not read (from the first collision on; every second grid point), |ρ(x, x')| before and after
    the first collision and in the G3 plane, the record branches of each collision, and the Born weights of the
    screen pixels for its click (Many Worlds)."""
    from .environment import two_path
    D = S.D * S.v / d['v']
    psi = S.packet(0, d['u'])[0]
    frames = np.zeros((S.frames + 1, S.N), np.complex64)
    frames[0] = psi
    times, qs = d['times'], d['q']
    x2, dx2 = S.x[::2], 2 * S.dx
    kx2 = 2 * math.pi * np.fft.fftfreq(len(x2), dx2)
    eta = rho = red = None
    T2h = S.T2[::2]
    coh, bins, inspect = [], [], []
    ci = 0
    ds = 1.0 / S.frames
    mean = lambda p, x: float(np.sum(p * x) / max(np.sum(p), 1e-30))

    def step_rho(r, dt):
        ph = np.exp(-1j * D * kx2 ** 2 * dt)
        e2 = np.exp(-S.absorb[::2] * dt)
        r = ifft(fft(r, axis=0) * ph[:, None], axis=0)
        r = ifft(fft(r, axis=1) * np.conj(ph)[None, :], axis=1)
        return (e2[:, None] * r * e2[None, :]).astype(np.complex64)

    uq = d['uq']
    for f in range(S.frames):
        s0, s1 = f * ds, (f + 1) * ds
        t = s0
        while ci < len(times) and times[ci] < s1:
            sc_, q = float(times[ci]), float(qs[ci])
            psi = _step_row(S, psi, D, sc_ - t)
            if rho is not None:
                rho = step_rho(rho, sc_ - t)
            b, K, ours, dq = kick_bins(S, np.abs(psi) ** 2, q, ell)
            bins.append({'bins': b, 'ours': ours, 'K': K, 'dq': dq})
            inspect.append(collision_snapshot(S, psi, q, sc_, shift))
            if not coh:                                  # |ρ(x, x')| just before and just after the first collision
                p2 = psi[::2].astype(np.complex64)
                r0 = np.outer(p2, p2.conj())
                eta = np.exp(-((x2[:, None] - x2[None, :]) ** 2) / (8 * ell ** 2)).astype(np.float32)
                ctr = mean(np.abs(p2) ** 2, x2)
                coh.append(dict(_coh_image(x2, r0, ctr), s=round(sc_, 3), label='before'))
                coh.append(dict(_coh_image(x2, r0 * eta, ctr), s=round(sc_, 3), label='after'))
                if reduced:                              # and from then on the reduced density, for the pictures
                    rho = r0
                    red = np.zeros((S.frames + 1, len(x2)), np.float32)
                    red[:f + 1] = np.abs(frames[:f + 1, ::2]) ** 2
            if rho is not None:
                rho = rho * eta
            psi = psi * np.exp(1j * q * S.x)
            t = sc_
            ci += 1
        psi = _step_row(S, psi, D, s1 - t)
        if rho is not None:
            rho = step_rho(rho, s1 - t)
        if f + 1 == S.frames // 2:
            psi = psi * S.T2
            nn = math.sqrt(float(np.sum(np.abs(psi) ** 2) * S.dx))
            psi = psi / nn if nn > 0 else psi
            if rho is not None:
                rho = (T2h[:, None] * rho) * T2h[None, :]
                tr = float(np.real(np.trace(rho))) * dx2
                rho = rho / tr if tr > 0 else rho
        frames[f + 1] = psi
        if rho is not None:
            red[f + 1] = np.maximum(np.real(np.diag(rho)), 0)
    p2 = psi[::2]
    if rho is None and len(times):
        pass                                             # collided, but the reduced density was not asked for
    elif rho is None:
        coh.append(dict(_coh_image(x2, np.outer(p2, p2.conj()), mean(np.abs(p2) ** 2, x2), 4.0), s=1.0, label='G3, no collision'))
    else:
        coh.append(dict(_coh_image(x2, rho, mean(red[-1], x2), 4.0), s=1.0, label='G3, gas not read'))
    env = two_path(S, list(times), ell, D_ratio=S.v / d['v'])
    if 0 < len(times) <= 10:
        from .environment import unitary_records
        u = unitary_records([q['gj'] for q in env['steps']])
        env['unitary'] = {'n': u['n'], 'purity': u['purity'], 'entropy_bits': u['entropy_bits'], 'overlap': u['overlap']}
    out = {'featWave': pack_field(frames), 'featCurrent': pack_current(S, frames, D), 'featCollisions': inspect,
           'featReduced': pack_density(red) if red is not None else None, 'redN': len(x2),
           'featKept': round(env['gamma'], 6) if len(times) else None, 'coh': coh, 'featBins': bins, 'featShift': round(float(shift), 4),
           'featEnv': env}
    # Many Worlds: the Born weights of the screen pixels for our molecule (its wave moved by the display shift)
    if alive:
        w = S.vis_window()
        edges = np.linspace(-w, w, S.npix + 1)
        p = np.abs(frames[-1]).astype(float) ** 2
        wt = np.histogram(S.x + shift, bins=edges, weights=p)[0]
        tot = p.sum()
        out['featPix'] = {'w': np.round(wt / tot, 6).tolist(), 'out': round(float(1 - wt.sum() / tot), 6), 'half': w}
    else:
        out['featPix'] = None
    return out
