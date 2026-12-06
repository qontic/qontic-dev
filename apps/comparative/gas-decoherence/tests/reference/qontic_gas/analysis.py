"""Turning clicks into numbers: the same estimators the page uses."""
import math
import numpy as np


def visibility_from_clicks(x, d, phase=None):
    """First-harmonic visibility of clicks x on whole periods of d, and its standard error σ ≈ √(2/N).
    With the fringe phase φ known (it is fixed by the gratings; the prediction gives it): V = (2/N) Re(Σ e^(2πix/d) e^(−iφ)),
    unbiased even when V is small. Without it: V = (2/N) √(|Σ e^(2πix/d)|² − N), the magnitude with the shot-noise
    floor removed (cut at 0, so biased low when V is comparable to √(2/N))."""
    x = np.asarray(x, dtype=float)
    n = len(x)
    if n == 0:
        return float('nan'), float('nan')
    c = np.sum(np.exp(2j * math.pi * x / d))
    if phase is not None:
        return 2 * float(np.real(c * np.exp(-1j * phase))) / n, math.sqrt(2 / n)
    return 2 * math.sqrt(max(0.0, abs(c) ** 2 - n)) / n, math.sqrt(2 / n)


def sine_fit(offsets, fractions, se):
    """Weighted least squares f = a + b cos 2πo + c sin 2πo (offsets o in periods). Returns (a, b, c, contrast)."""
    o = np.asarray(offsets, dtype=float)
    f = np.asarray(fractions, dtype=float)
    w = 1 / np.maximum(np.asarray(se, dtype=float) ** 2, 1e-12)
    A = np.stack([np.ones_like(o), np.cos(2 * math.pi * o), np.sin(2 * math.pi * o)], axis=1)
    sol = np.linalg.solve(A.T @ (w[:, None] * A), A.T @ (w * f))
    return float(sol[0]), float(sol[1]), float(sol[2]), float(math.hypot(sol[1], sol[2]) / sol[0])


def ks_distance(samples, cdf_x, cdf_y):
    """Kolmogorov–Smirnov distance between samples and a tabulated cumulative distribution."""
    s = np.sort(np.asarray(samples, dtype=float))
    F = np.interp(s, cdf_x, cdf_y)
    e = np.arange(1, len(s) + 1) / len(s)
    return float(max(np.max(np.abs(e - F)), np.max(np.abs(e - 1 / len(s) - F))))
