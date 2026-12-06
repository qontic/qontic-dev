"""The molecule's transverse density matrix ρ(x, x′, s) and its master equation: the reference for js/physics/master.js.

    python3 tests/reference/master.py

Molecules entering one G1 slit (all entry places, incoherent): ρ₀ = Σ_u w_u ψ_u ψ_u† / Σ_u w_u. Between the gratings

    ∂ρ/∂s = −i D (−∂²ₓ + ∂²ₓ′) ρ − n̄ [1 − η(x − x′)] ρ,   η(r) = exp(−r²/8ℓ²),

with n̄ collisions per flight, and G2 multiplies ρ by T₂(x) T₂(x′) at s = ½. Strang splitting: ½ flight (exact, FFT),
the localisation factor exp(−n̄ Δs [1 − η]) (exact in x), ½ flight. The same scheme is written independently in NumPy
here and in JavaScript in the app; tests/master-equation.test.mjs compares them through
apps/comparative/gas-decoherence/tests/fixtures/master-reference.json.
"""
import json, math, sys
from pathlib import Path
import numpy as np
from numpy.fft import fft, ifft

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from qontic_gas.apparatus import Setup  # noqa: E402

OUT = HERE.parent / 'fixtures/master-reference.json'

# Three parameter sets: vacuum; methane-like decoherence with the default kicks; strong, gentle kicks at another d and v.
CASES = [
    {'name': 'vacuum', 'setup': {'N': 256, 'W': 5.45}, 'nbar': 0.0, 'ell': 0.05},
    {'name': 'default-kicks', 'setup': {'N': 256, 'W': 5.45}, 'nbar': 0.8, 'ell': 0.05},
    {'name': 'gentle-kicks', 'setup': {'N': 256, 'W': 5.45, 'd': 0.9, 'v': 140.0}, 'nbar': 2.0, 'ell': 0.2},
]
STEPS, STRIDE = 60, 16


def initial_rho(S):
    rho, wsum = np.zeros((S.N, S.N), complex), 0.0
    for u in S.u_grid:
        psi, w = S.packet(0, u)
        rho += w * np.outer(psi, psi.conj())
        wsum += w
    return rho / wsum


def flight(S, rho, ds):
    ph = np.exp(-1j * S.D * S.kx ** 2 * ds)
    rho = ifft(fft(rho, axis=0) * ph[:, None], axis=0)
    return ifft(fft(rho, axis=1) * np.conj(ph)[None, :], axis=1)


def evolve(S, nbar, ell, steps=STEPS, snapshots=()):
    """ρ at s = 1 (unnormalised after G2), the G2 transmission, and ρ at the requested snapshot steps."""
    rho, ds, trans, snaps = initial_rho(S), 1.0 / steps, 1.0, {}
    r = S.x[:, None] - S.x[None, :]
    dec = np.exp(-nbar * ds * (1 - np.exp(-r ** 2 / (8 * ell ** 2))))
    for n in range(steps):
        rho = flight(S, rho, ds / 2)
        rho = rho * dec
        rho = flight(S, rho, ds / 2)
        if n + 1 == steps // 2:
            rho = (S.T2[:, None] * rho) * S.T2[None, :]
            trans = float(np.real(np.trace(rho)) * S.dx)
        if n + 1 in snapshots:
            snaps[n + 1] = rho.copy()
    return rho, trans, snaps


def pack(rho):
    sub = rho[::STRIDE, ::STRIDE]
    g = lambda a: [float(f'{v:.10g}') for v in np.asarray(a).ravel()]   # 10 significant digits: far below the 1e-4 test
    return {'diag': g(np.real(np.diag(rho))), 'sub_re': g(np.real(sub)), 'sub_im': g(np.imag(sub))}


def main():
    out = {'generator': 'tests/reference/master.py', 'steps': STEPS, 'stride': STRIDE, 'cases': []}
    for c in CASES:
        S = Setup(**c['setup'])
        rho, trans, snaps = evolve(S, c['nbar'], c['ell'], snapshots=(STEPS // 4,))
        out['cases'].append({**c, 'trans': trans, 'quarter': pack(snaps[STEPS // 4]), 'end': pack(rho)})
        print(f"{c['name']}: G2 transmission {trans:.6f}, trace at s = 1/4 {np.real(np.trace(snaps[STEPS // 4])) * S.dx:.12f}")
    OUT.write_text(json.dumps(out, separators=(',', ':')))
    print('wrote', OUT.relative_to(HERE.parents[1]), f'{OUT.stat().st_size / 1e3:.0f} kB')


if __name__ == '__main__':
    main()
