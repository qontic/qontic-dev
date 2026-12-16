# Independent reference for the Bell app model (numpy/scipy). Units: lengths in scene units,
# "time" is the distance z flown along the beam (both particles fly at the same speed).
#
# Part 1: the closed-form Gaussian pair wave, checked against a numerical solution of the
#         Schroedinger equation on a grid (FFT), for one branch and one transverse component,
#         with both kicks and with one particle stopped at its screen. Test parameters are
#         coarser than the app's so that a 512 x 512 grid resolves them; the formulas are the
#         same for any parameters.
# Part 2: paths of the pair for the app's parameters, integrated with DOP853 from the
#         closed form (written here independently of the JS engine).
import numpy as np, json
from scipy.integrate import solve_ivp

def A0(sig, srel):
    a, b = 2*sig**2 + srel**2/2, 2*sig**2 - srel**2/2
    return np.array([[a, b], [b, a]], complex)

def Mof(zA, zB, p):
    return np.linalg.inv(A0(p['sig'], p['srel']) + 1j*p['beta']*np.diag([zA, zB]))

def centres(z, p):
    """branch shift per unit of a (A) and b (B), along each axis; flights while free."""
    zA, zB = min(z, p['dA']), min(z, p['dB'])
    cA = p['kappa']*max(0., zA-(p['dA']-p['mag'])); cB = p['kappa']*max(0., zB-(p['dB']-p['mag']))
    return zA, zB, cA, cB

# ---------- Part 1: FFT check ----------
T = dict(sig=0.30, srel=0.15, beta=0.02, kappa=0.25, mag=3.0, dA=4.0, dB=6.0)
nAx, nBx, a, b = 0.8, 0.6, 1, -1
N, L = 512, 8.0
x = (np.arange(N)-N/2)*(L/N); XA, XB = np.meshgrid(x, x, indexing='ij')
k = 2*np.pi*np.fft.fftfreq(N, L/N); KA, KB = np.meshgrid(k, k, indexing='ij')
M0 = np.linalg.inv(A0(T['sig'], T['srel']))
psi = np.exp(-0.5*(M0[0, 0]*XA**2 + 2*M0[0, 1]*XA*XB + M0[1, 1]*XB**2))
def free(psi, dz, liveA, liveB):
    ph = np.exp(-0.5j*T['beta']*dz*((KA**2 if liveA else 0) + (KB**2 if liveB else 0)))
    return np.fft.ifft2(np.fft.fft2(psi)*ph)
events = [(T['dA']-T['mag'], 'kickA'), (T['dB']-T['mag'], 'kickB'), (T['dA'], 'stopA')]
checks = [2.0, 3.5, 5.0]
zc, liveA, out = 0.0, True, []
pts = [(-0.3, 0.2), (0.0, 0.0), (0.4, -0.1), (0.7, 0.3), (0.2, -0.5)]
for zt, what in sorted(events + [(c, 'check') for c in checks]):
    psi = free(psi, zt-zc, liveA, True); zc = zt
    if what == 'kickA': psi = psi*np.exp(1j*a*T['kappa']*nAx/T['beta']*XA)
    elif what == 'kickB': psi = psi*np.exp(1j*b*T['kappa']*nBx/T['beta']*XB)
    elif what == 'stopA': liveA = False
    else:
        fk = np.fft.fft2(psi)
        dA = np.fft.ifft2(1j*KA*fk); dB = np.fft.ifft2(1j*KB*fk)
        vA = T['beta']*np.imag(dA/psi) if liveA else 0*psi.real
        vB = T['beta']*np.imag(dB/psi)
        zA, zB, cA, cB = centres(zt, T)
        rows = []
        for (ua, ub) in pts:
            # points relative to the branch centres
            xa, xb = ua + a*cA*nAx, ub + b*cB*nBx
            ia, ib = int(round(xa/(L/N) + N/2)), int(round(xb/(L/N) + N/2))
            xa, xb = x[ia], x[ib]
            # closed form for comparison (printed only)
            M = Mof(zA, zB, T); w = np.array([xa - a*cA*nAx, xb - b*cB*nBx])
            kA = a*T['kappa']*nAx if (liveA and zt >= T['dA']-T['mag']) else 0.
            kB = b*T['kappa']*nBx if zt >= T['dB']-T['mag'] else 0.
            cf = -T['beta']*np.imag(M) @ w + np.array([kA, kB])
            if not liveA: cf[0] = 0.
            rows.append(dict(xA=float(xa), xB=float(xb), vA=float(vA[ia, ib]), vB=float(vB[ia, ib]), cfA=float(cf[0]), cfB=float(cf[1])))
        out.append(dict(z=zt, liveA=liveA, pts=rows))
vals = [(r['vA'], r['cfA'], r['vB'], r['cfB']) for c in out for r in c['pts']]
assert all(np.isfinite(v).all() for v in np.array(vals)), 'NaN at a check point'
worst = max(abs(va-ca) + abs(vb-cb) for va, ca, vb, cb in vals)
print('FFT vs closed form, worst |dv|:', worst, ' typical |v|:', np.mean([abs(v[0])+abs(v[2]) for v in vals]))
for c in out: print(c['z'], c['liveA'], [(round(r['vA'],5), round(r['vB'],5)) for r in c['pts']])

# ---------- Part 2: paths for the app's parameters ----------
P = dict(sig=0.12, srel=0.02, beta=1.6e-4, kappa=1.6/3.0, mag=3.0)
def W(phiA, phiB):
    d = np.radians(phiA-phiB); pp = .5*np.sin(d/2)**2; pm = .5*np.cos(d/2)**2
    return {(1, 1): pp, (1, -1): pm, (-1, 1): pm, (-1, -1): pp}
def nhat(phi): r = np.radians(phi); return np.array([np.sin(r), np.cos(r)])
def rhs(z, s, w, nA, nB, dA, dB, zflag):
    p = dict(P, dA=dA, dB=dB)
    zA, zB, cA, cB = centres(z, p)
    M = Mof(zA, zB, P); Re, Im = M.real, M.imag
    liveA, liveB = zflag < dA, zflag < dB
    kickA = P['kappa'] if (liveA and zflag >= dA-P['mag']) else 0.
    kickB = P['kappa'] if (liveB and zflag >= dB-P['mag']) else 0.
    rA, rB = s[:2], s[2:]
    qs, vs, ws = [], [], []
    for (aa, bb), wt in w.items():
        wA, wB = rA - aa*cA*nA, rB - bb*cB*nB          # 2-vectors
        q = sum(np.array([wA[i], wB[i]]) @ Re @ np.array([wA[i], wB[i]]) for i in range(2))
        v = np.zeros(4)
        for i in range(2):
            g = -P['beta']*(Im @ np.array([wA[i], wB[i]]))
            v[i] = g[0] if liveA else 0.; v[2+i] = g[1] if liveB else 0.
        v[:2] += aa*kickA*nA; v[2:] += bb*kickB*nB
        qs.append(q); vs.append(v); ws.append(wt)
    qs = np.array(qs); g = np.array(ws)*np.exp(-(qs-qs.min()))
    return (g[:, None]*np.array(vs)).sum(0)/g.sum()
def run(start, phiA, phiB, dA, dB, zs=()):
    w = W(phiA, phiB); nA, nB = nhat(phiA), nhat(phiB)
    marks = sorted(set([0., dA-P['mag'], dB-P['mag'], dA, dB] + list(zs)))
    marks = [m for m in marks if m <= max(dA, dB)]
    y = np.array(start, float); out = {}
    for z0, z1 in zip(marks[:-1], marks[1:]):
        zf = 0.5*(z0+z1)
        sol = solve_ivp(lambda z, s: rhs(z, s, w, nA, nB, dA, dB, zf), (z0, z1), y, rtol=1e-11, atol=1e-13, method='DOP853')
        y = sol.y[:, -1]; out[z1] = y.copy()
    return y, out
cases = [
    ((0.093, 0.05, 0.090, 0.06), 0, 90, 7, 14),
    ((0.0, 0.03, 0.0, 0.03), 0, 60, 7, 14),
    ((0.0, 0.03, 0.0, 0.03), 0, 60, 14, 7),
    ((-0.075, 0.11, -0.07, 0.135), 30, 150, 7, 7),
    ((0.015, -0.18, 0.02, -0.16), 10, 135, 6, 8),
    ((0.18, 0.09, 0.17, 0.10), 0, 0, 9, 12),
    ((-0.006, 0.099, 0.004, 0.08), 0, 22.5, 12, 5),
]
res = []
for c in cases:
    y, got = run(*c, zs=[5., 9.])
    res.append(dict(start=list(c[0]), args=list(c[1:]), end=[float(v) for v in y], at5=[float(v) for v in got[5.]], at9=([float(v) for v in got[9.]] if 9. in got else None)))
json.dump(dict(fft=dict(params=T, nAx=nAx, nBx=nBx, a=a, b=b, checks=out), traj=res), open('../python-reference.json', 'w'), indent=1)
print(json.dumps(res[1]))
