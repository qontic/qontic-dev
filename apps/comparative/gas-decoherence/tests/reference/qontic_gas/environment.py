"""The followed molecule and its gas records, as a small system–environment model.

Two paths that form a fringe (they start together at G1, are ξ = λL/d apart at G2, and meet again at G3) are the
system, |0⟩ and |1⟩. Each gas molecule that collides at flight fraction s_j is an environment particle; it ends in
|e₀ʲ⟩ or |e₁ʲ⟩ depending on the path, with overlap γ_j = ⟨e₁ʲ|e₀ʲ⟩ = η(ξ g(s_j)).
The joint state stays pure and evolves unitarily:
    (|0⟩ + |1⟩)/√2 ⊗ |E⟩  ->  (|0⟩|E₀⟩ + |1⟩|E₁⟩)/√2,   γ = ⟨E₁|E₀⟩ = Π_j γ_j.
The path state alone (trace over the gas) is ρ_S = ½[[1, γ*], [γ, 1]]: purity (1 + |γ|²)/2, entanglement entropy
H((1 + |γ|)/2) bits. The fringe this molecule can make is multiplied by |γ|.
Many Worlds reading: the two terms are relative states; when γ ≈ 0 they no longer interfere and behave as separate
branches. Counting them is a coarse-grained description, not a number of worlds.
"""
import math
import numpy as np
from .scattering import eta_gauss, g_path, path_separation


def h2(p):
    return 0.0 if p <= 0 or p >= 1 else float(-p * math.log2(p) - (1 - p) * math.log2(1 - p))


def summary(gamma):
    g = abs(gamma)
    return {'gamma': g, 'purity': (1 + g * g) / 2, 'entropy_bits': h2((1 + g) / 2), 'weights': [(1 + g) / 2, (1 - g) / 2]}


def two_path(S, times, ell, D_ratio=1.0):
    """γ after each collision of one molecule (teaching model η(r) = exp(−r²/8ℓ²)), and its summary."""
    xi = path_separation(S.d, S.v) * D_ratio
    steps, g = [], 1.0
    for s in times:
        gj = float(eta_gauss(xi * float(g_path(s)), ell))
        g *= gj
        steps.append({'s': round(float(s), 5), 'sep': round(xi * float(g_path(s)), 4), 'gj': round(gj, 6), 'gamma': round(g, 6)})
    out = summary(g)
    out.update({'xi': round(xi, 4), 'steps': steps})
    return out


def unitary_records(gammas):
    """The explicit unitary model: one qubit for the paths and one qubit per gas record, each record written by a
    controlled rotation with cos θ_j = γ_j. Returns the reduced path state, its purity and entropy, and the Schmidt
    weights, computed from the full state vector (at most 12 records)."""
    gammas = [float(min(1.0, max(0.0, g))) for g in gammas][:12]
    n = len(gammas)
    E0 = np.ones(1)
    E1 = np.ones(1)
    for g in gammas:
        e0 = np.array([1.0, 0.0])
        e1 = np.array([g, math.sqrt(max(0.0, 1 - g * g))])
        E0, E1 = np.kron(E0, e0), np.kron(E1, e1)
    psi = np.stack([E0, E1]) / math.sqrt(2)               # rows: path 0, 1; columns: environment basis
    rho = psi @ psi.conj().T
    ev = np.clip(np.linalg.eigvalsh(rho), 0, 1)
    ent = float(-sum(l * math.log2(l) for l in ev if l > 1e-15))
    return {'n': n, 'rho': np.round(rho, 6).tolist(), 'purity': float(np.real(np.trace(rho @ rho))), 'entropy_bits': ent,
            'schmidt': sorted(np.round(ev, 6).tolist(), reverse=True), 'overlap': float(E0 @ E1)}


def ensemble_coherence(nbar, ell, xi, n=1):
    """Average fringe factor over Poisson collisions at uniform places: ⟨Π γ_j⟩ = exp(−n̄(1 − I)), I = ∫η(nξ g(s)) ds."""
    from .scattering import I_gauss
    return math.exp(-nbar * (1 - I_gauss(ell, n * xi)))
