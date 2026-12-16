# Independent reference for the Bell app model (numpy/scipy). Units: lengths in scene units,
# "time" is the distance z flown along the beam (both particles fly at the same speed).
import numpy as np, json
from scipy.integrate import solve_ivp
from scipy.stats import norm
SIG, KICK, MAG, ZR = 0.12, 1.6, 3.0, 30.0
KAPPA = KICK/MAG
def W(phiA, phiB):
    d = np.radians(phiA-phiB); pp = .5*np.sin(d/2)**2; pm = .5*np.cos(d/2)**2
    return dict(pp=pp, pm=pm, mp=pm, mm=pp)
def sig(z): return SIG*np.sqrt(1+(z/ZR)**2)
def side(z, d):
    zm = d-MAG; ze = min(z, d); live = z < d
    c = KAPPA*max(0., ze-zm)
    s = ze/(ZR**2+ze**2) if live else 0.
    k = KAPPA if (live and z >= zm) else 0.
    return c, sig(ze), s, k
def rhs(z, y, w, dA, dB):
    uA, uB = y
    cA, sA, rA, kA = side(z, dA); cB, sB, rB, kB = side(z, dB)
    aU, aD = np.exp(-(uA-cA)**2/(2*sA**2)), np.exp(-(uA+cA)**2/(2*sA**2))
    bU, bD = np.exp(-(uB-cB)**2/(2*sB**2)), np.exp(-(uB+cB)**2/(2*sB**2))
    vaU, vaD = kA+(uA-cA)*rA, -kA+(uA+cA)*rA
    vbU, vbD = kB+(uB-cB)*rB, -kB+(uB+cB)*rB
    tpp, tpm, tmp_, tmm = w['pp']*aU*bU, w['pm']*aU*bD, w['mp']*aD*bU, w['mm']*aD*bD
    rho = tpp+tpm+tmp_+tmm
    return [((tpp+tpm)*vaU+(tmp_+tmm)*vaD)/rho, ((tpp+tmp_)*vbU+(tpm+tmm)*vbD)/rho]
def run(x0A, x0B, phiA, phiB, dA, dB, zs=None):
    w = W(phiA, phiB); brk = sorted(set([0., dA-MAG, dB-MAG, dA, dB])); zend = max(dA, dB)
    y = np.array([x0A, x0B], float); out = {}
    marks = sorted(set(brk+[z for z in (zs or [])]))
    for z0, z1 in zip(marks[:-1], marks[1:]):
        zmid = .5*(z0+z1)
        # flags (kick on/off, frozen) are constant inside a segment: evaluate them at the midpoint
        f = lambda z, y: rhs(min(max(z, z0+1e-12), z1-1e-12), y, w, dA, dB)
        sol = solve_ivp(f, (z0, z1), y, rtol=1e-11, atol=1e-13, method='DOP853')
        y = sol.y[:, -1]; out[z1] = y.copy()
    return y, out
cases = [(0.093,-0.036,0,90,7,14),(0.03,0.03,0,60,7,14),(0.03,0.03,0,60,14,7),(-0.075,0.135,30,150,7,7),(0.015,-0.18,10,135,6,8),(0.18,0.09,0,0,9,12),(-0.006,0.099,0,22.5,12,5)]
res = []
for c in cases:
    y, out = run(*c, zs=[5., 9.])
    res.append(dict(args=c, end=[float(y[0]), float(y[1])], at5=[float(v) for v in out[5.]], at9=[float(v) for v in out[9.]]))
# analytic rule when A's magnet is well before B's: A up iff x0A > 0; given A's result,
# B goes up iff x0B lies in the upper fraction P(B up | A) of the Gaussian.
rule = []
for phiB in (30, 60, 90, 120):
    d = np.radians(0-phiB); pUpGivenUp = np.sin(d/2)**2
    thrUp = SIG*norm.ppf(1-pUpGivenUp); thrDn = SIG*norm.ppf(pUpGivenUp)  # A up / A down
    rule.append(dict(phiB=phiB, thrAup=float(thrUp), thrAdn=float(thrDn)))
json.dump(dict(traj=res, rule=rule), open('../python-reference.json', 'w'), indent=1)
print(json.dumps(res[1]), json.dumps(res[2])); print(rule)
# check the rule itself against the integration
for r in rule:
    for off in (-0.006, 0.006):
        y, _ = run(0.06, r['thrAup']+off, 0, r['phiB'], 7, 14); print(r['phiB'], off, 'B up' if y[1] > 0 else 'B down', end=' | ')
    print()
