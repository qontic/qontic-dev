"""FFT backend (SciPy if present, else NumPy, which is what runs in the browser) and compact array packing."""
import base64, math
import numpy as np

try:
    import scipy.fft as _sfft

    def fft(a, axis=-1):
        return _sfft.fft(a, axis=axis, workers=-1)

    def ifft(a, axis=-1):
        return _sfft.ifft(a, axis=axis, workers=-1)

    def fft2(a):
        return _sfft.fft2(a, workers=-1)

    def ifft2(a):
        return _sfft.ifft2(a, workers=-1)
    BACKEND = 'scipy'
except ImportError:                         # pragma: no cover - the browser path
    fft, ifft, fft2, ifft2 = np.fft.fft, np.fft.ifft, np.fft.fft2, np.fft.ifft2
    BACKEND = 'numpy'


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')


def pack_field(F):
    """Complex field (frames × N) -> amplitude (uint8, per-frame maximum) and phase (uint8)."""
    a = np.abs(F)
    mx = a.max(axis=1, keepdims=True) + 1e-30
    amp = np.round(255 * a / mx).astype(np.uint8)
    ph = np.round((np.angle(F) + math.pi) / (2 * math.pi) * 255).astype(np.uint8)
    return {'shape': list(F.shape), 'amp': b64(amp), 'ph': b64(ph)}


def pack_density(R):
    """Density (frames × N) -> sqrt(R / robust frame maximum) as uint8 (a narrow, bright part saturates)."""
    R = np.asarray(R, dtype=np.float64)
    mx = np.percentile(R, 98, axis=1, keepdims=True) * 1.3 + 1e-30
    R = np.minimum(R, mx)
    return {'shape': list(R.shape), 'amp': b64(np.round(255 * np.sqrt(R / mx)).astype(np.uint8))}


def hyp1f1(a, b, z, tol=1e-15, nmax=500):
    """Kummer's confluent hypergeometric function ₁F₁(a; b; z) by its power series (|z| of order 10 or less)."""
    term, total = 1.0, 1.0
    for n in range(nmax):
        term *= (a + n) / (b + n) * z / (n + 1)
        total += term
        if abs(term) < tol * abs(total):
            break
    return total
