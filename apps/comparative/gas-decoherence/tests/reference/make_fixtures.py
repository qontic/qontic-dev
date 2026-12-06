"""Python reference numbers for the gas-decoherence app's JS engine (js/physics/).

    python3 tests/reference/make_fixtures.py

Writes apps/comparative/gas-decoherence/tests/fixtures/python-reference.json: rate-model numbers for every gas,
the decoherence functions, the vacuum harmonics of the Talbot–Lau beam, predicted patterns and visibilities with gas,
a Talbot scan, and the environment-record summary.
"""
import json, math, sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from qontic_gas import scattering as sc, predict as pr, environment as env, api  # noqa: E402
from qontic_gas.apparatus import Setup  # noqa: E402
from qontic_gas.params import GASES  # noqa: E402

OUT = HERE.parent / 'fixtures/python-reference.json'
fl = lambda a: [float(v) for v in np.asarray(a, dtype=float).ravel()]


def main():
    out = {'generator': 'tests/reference/make_fixtures.py'}
    out['hyp1f1'] = [[a, b, z, sc.hyp1f1(a, b, z)] for a, b, z in [(-0.3, 1.5, -0.5), (-0.3, 1.5, -4.0), (-0.3, 1.5, -12.0), (0.5, 1.5, 2.0)]]
    out['gases'] = {}
    for g in GASES:
        out['gases'][g] = {
            'vT': sc.v_thermal(g, 300.0), 'sigma_eff': sc.sigma_eff(g, 300.0, 117.0), 'sigma_eff_T200_v140': sc.sigma_eff(g, 200.0, 140.0),
            'p0': {m: sc.p0_model(g, 300.0, 117.0, m) for m in ('measured', 'theory', 'vdw')},
            'p0_T450_v95_L030': {m: sc.p0_model(g, 450.0, 95.0, m, 0.30) for m in ('measured', 'theory', 'vdw')},
            'rate_per_ms': sc.collision_rate(g, 0.5, 300.0, 117.0) * 1e-3, 'bA_nm': sc.b_A(g, 117.0),
        }
    out['I_gauss'] = [[ell, X, sc.I_gauss(ell, X)] for ell in (0.05, 0.2) for X in (0.0, 0.01, 0.1, 0.24, 1.0, 3.0)]
    out['kappa'] = sc.kappa(0.991, 117.0)
    out['xi'] = sc.path_separation(0.991, 117.0)
    rr, eta, sig = sc.eta_vdw_universal()
    out['eta_vdw'] = {'r': fl(rr), 'eta': fl(eta), 'sigma': float(sig)}
    out['I_vdw_CH4'] = sc.I_vdw('CH4', 300.0, 117.0, out['xi'])
    for name, q in {'default': {}, 'narrow': {'d': 1.1, 'v': 140.0, 'g2': 0.3}}.items():
        S = api.setup_from(q)
        f, trans = pr.vacuum_slit(S)
        c = pr.harmonics(S, f)
        o = {'N': S.N, 'W': S.W, 'dx': S.dx, 'D': S.D, 'lam_um': S.lam, 'trans': trans, 'c_re': fl(c.real), 'c_im': fl(c.imag),
             'V0': pr.visibility(c), 'vac_slit_density': fl(f[::8])}
        for gq in ({'gas': 'CH4', 'p': 0.5}, {'gas': 'Ar', 'p': 1.2, 'model': 'vdw'}, {'gas': 'He', 'p': 2.0, 'model': 'theory', 'det': 0.1, 'dv': 0.05}):
            ph = api.Phys({**q, **gq})
            pred = api.predict(S, ph)
            o[f"{gq['gas']}_{gq['p']}"] = {'q': gq, 'V0': pred['V0'], 'V': pred['V'], 'ratio': pred['ratio'], 'phase': pred['phase'],
                                         'x': pred['x'][::10], 'vac': pred['vac'][::10], 'gas': pred['gas'][::10], 'nbar': pred['nbar'],
                                         'Vs': pred['scan']['Vs'], 'Vs0': pred['scan']['Vs0']}
        out[name] = o
    S = api.setup_from({})
    out['talbot_d'] = pr.talbot_scan(S, 'd')
    out['records'] = env.unitary_records([0.9, 0.5, 0.2])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(',', ':')))
    print(f'wrote {OUT.relative_to(HERE.parents[1])} ({OUT.stat().st_size / 1024:.0f} kB)')


if __name__ == '__main__':
    main()
