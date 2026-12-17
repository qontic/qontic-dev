"""Independent reference for the photon-scattering app (numpy/scipy only, no shared code with the JS engine).

Model: a sodium atom in a three-grating Mach-Zehnder interferometer (Chapman et al., PRL 75, 3783 (1995);
Kokorowski et al., PRL 86, 2191 (2001)), paraxial: transverse coordinate x, time t = z / v.
Units: micrometre, millisecond. kappa = hbar / (2 m).

Route here: the transverse wave is propagated on a grid by exact Fourier steps; G2 is a position mask.
The JS engine uses closed-form Gaussian packets instead. Agreement of the two is the cross-check.
"""
import json, sys
import numpy as np
from scipy import integrate, optimize

HBAR = 1.054571817e-34
AMU = 1.66053906660e-27
M_NA = 22.98976928 * AMU
H = 2 * np.pi * HBAR

def params(v=1400.0, dg=0.2, L=0.65, lam=0.589, sigma0=2.4):
    kappa = HBAR / (2 * M_NA) * 1e12 * 1e-3          # um^2 / ms
    lam_db = H / (M_NA * v) * 1e6                   # um
    return dict(v=v, dg=dg, L=L, lam=lam, sigma0=sigma0, kappa=kappa, lam_db=lam_db,
                kg=2 * np.pi / dg, k0=2 * np.pi / lam, T=L / v * 1e3)   # T: ms between gratings

# ---------- decoherence function
def P_u(u):
    """x-component of the emitted photon, in units of k0, for sigma light with the laser along x."""
    return 0.375 * (1 + u * u)

def beta_quad(d_over_lam):
    a = 2 * np.pi * d_over_lam
    re = integrate.quad(lambda u: P_u(u) * np.cos(a * (1 - u)), -1, 1, epsabs=1e-13, epsrel=1e-13)[0]
    im = integrate.quad(lambda u: -P_u(u) * np.sin(a * (1 - u)), -1, 1, epsabs=1e-13, epsrel=1e-13)[0]
    return complex(re, im)          # beta = <exp(-i dk d)>, dk = k0 (1 - u)

def beta_closed(d_over_lam):
    a = 2 * np.pi * d_over_lam
    if abs(a) < 1e-4:
        g = 1 - a * a / 5
    else:
        g = 1.5 * (np.sin(a) / a + np.cos(a) / a**2 - np.sin(a) / a**3)
    return np.exp(-1j * a) * g

# ---------- grid propagation
def grid(N=2**15, dx=0.005, x0=-30.0):
    x = x0 + dx * np.arange(N)
    k = 2 * np.pi * np.fft.fftfreq(N, dx)
    return x, k

def free(psi, k, kappa, t):
    return np.fft.ifft(np.fft.fft(psi) * np.exp(-1j * kappa * k * k * t))

def run(p, zL, dK_list, X0=0.0, times=None):
    """Return psi at the requested times (ms). dK_list: momentum kicks (1/um) applied together at z = zL (m)."""
    x, k = grid()
    s = p['sigma0']
    env = (2 * np.pi * s * s) ** -0.25 * np.exp(-(x - X0) ** 2 / (4 * s * s))
    psi0 = env * (1 + np.exp(1j * p['kg'] * x)) / np.sqrt(2)            # orders 0 and +1 of G1, grating fixed in the lab
    tL = zL / p['v'] * 1e3
    T = p['T']
    dK = float(np.sum(dK_list))
    theta_sep = 2 * p['kappa'] * p['kg'] * T                            # separation at G2
    out = {}
    for t in times:
        if t <= tL:
            psi = free(psi0, k, p['kappa'], t)
        else:
            psi = free(psi0, k, p['kappa'], tL) * np.exp(1j * dK * x)
            if t <= T:
                psi = free(psi, k, p['kappa'], t - tL)
            else:
                psi = free(psi, k, p['kappa'], T - tL)
                shift = 2 * p['kappa'] * dK * (T - tL)
                mid = X0 + shift + theta_sep / 2
                psi = psi * np.where(x < mid, np.exp(1j * p['kg'] * x), np.exp(-1j * p['kg'] * x))
                psi = free(psi, k, p['kappa'], t - T)
        out[t] = psi
    return x, out

def fringe(x, rho, kg):
    """Complex fringe amplitude: rho ~ env (1 + V cos(kg x + phi)); returns V, phi."""
    w = np.sum(rho)
    c = np.sum(rho * np.exp(-1j * kg * x)) / w
    return 2 * abs(c), float(np.angle(c))

def quantiles(x, rho, q):
    cdf = np.concatenate([[0], np.cumsum(0.5 * (rho[1:] + rho[:-1]))]); cdf = cdf / cdf[-1]
    return np.interp(q, cdf, x)

def main():
    p = params()
    fx = {'params': p}
    # 1. beta: closed form against quadrature
    ds = [0.0, 0.05, 0.1, 0.2, 0.3, 0.437, 0.5, 0.7, 0.9, 1.2, 1.5, 2.0]
    fx['beta'] = [[d, beta_quad(d).real, beta_quad(d).imag] for d in ds]
    err = max(abs(beta_quad(d) - beta_closed(d)) for d in ds)
    # 2. first zero and first revival
    g = lambda a: 1.5 * (np.sin(a) / a + np.cos(a) / a**2 - np.sin(a) / a**3)
    a0 = optimize.brentq(g, 2.0, 3.5)
    a1 = optimize.minimize_scalar(g, bounds=(a0, 6.5), method='bounded', options={'xatol': 1e-12}).x
    fx['first_zero_d_over_lam'] = a0 / (2 * np.pi)
    fx['first_revival'] = [a1 / (2 * np.pi), abs(g(a1))]
    # 3. variance of the kick, Kokorowski Eq. (8)-(10) with detector correction
    var_u = integrate.quad(lambda u: P_u(u) * u * u, -1, 1)[0]
    fx['sigma_k2_over_k02'] = var_u
    kd = 3.3
    kap = lambda nbar, sn: np.sqrt(1 / (1 / (nbar * var_u + sn * sn) + 1 / kd**2))
    fx['kokorowski_kappa_prime'] = [kap(4.8, 1.8), kap(8.1, 3.5)]
    # 4. grid propagation
    T = p['T']
    cases = []
    for d_over_lam, us in [(0.25, [0.3]), (0.25, [-0.8]), (0.5, [0.9]), (0.25, []), (0.8, [0.1, -0.5])]:
        d = d_over_lam * p['lam']
        zL = d * p['dg'] / p['lam_db'] * 1e-6           # metres; d = zL lam_db / dg
        dKs = [p['k0'] * (1 - u) for u in us]
        tL = zL / p['v'] * 1e3
        times = [0.5 * tL, tL, 0.5 * (tL + T), T, 1.5 * T, 2 * T]
        x, out = run(p, zL, dKs, times=times)
        rho3 = np.abs(out[2 * T]) ** 2
        V, phi = fringe(x, rho3, p['kg'])
        qs = [0.05, 0.2, 0.35, 0.45, 0.55, 0.65, 0.8, 0.95]   # not 0.5: between G1 and G3 the median lies in the gap between the paths
        traj = [[float(v) for v in quantiles(x, np.abs(out[t]) ** 2, qs)] for t in times]
        trho = [[float(v) for v in np.interp(quantiles(x, np.abs(out[t]) ** 2, qs), x, np.abs(out[t]) ** 2)] for t in times]
        mean = [float(np.sum(x * np.abs(out[t]) ** 2) / np.sum(np.abs(out[t]) ** 2)) for t in times]
        # density samples at G3 around the packet centre
        xc = np.sum(x * rho3) / np.sum(rho3)
        i0 = int(np.argmin(np.abs(x - xc)))
        idx = i0 + np.arange(-600, 601, 29)             # grid points, so no interpolation error
        xs = x[idx]; dens = rho3[idx]
        cases.append(dict(d_over_lam=d_over_lam, us=us, zL=zL, times=times, V=V, phi=phi, q=qs, traj=traj, trho=trho, mean=mean,
                          xs=[float(v) for v in xs], dens=[float(v) for v in dens],
                          norm=float(np.sum(rho3) * (x[1] - x[0]))))
    fx['cases'] = cases
    json.dump(fx, open(sys.argv[1], 'w'), indent=1)
    print('beta closed-quad max err', err)
    print('first zero d/lam', fx['first_zero_d_over_lam'], 'first revival', fx['first_revival'])
    print('var u', var_u, 'kappa_prime', fx['kokorowski_kappa_prime'], '(paper: 1.8(1), 2.5(1) calculated; 1.71(5), 2.39(5) fitted)')
    print('lam_db um', p['lam_db'], 'kappa', p['kappa'], 'T ms', T, 'sep at G2 um', 2 * p['kappa'] * p['kg'] * T)
    for c in cases:
        ph_pred = -sum(p['k0'] * (1 - u) for u in c['us']) * c['d_over_lam'] * p['lam']
        dphi = np.angle(np.exp(1j * (c['phi'] - cases[3]['phi'] - ph_pred)))
        print('d/lam', c['d_over_lam'], 'us', c['us'], 'V', round(c['V'], 6), 'phase shift minus (-dK d):', dphi, 'norm', c['norm'])

if __name__ == '__main__':
    main()
