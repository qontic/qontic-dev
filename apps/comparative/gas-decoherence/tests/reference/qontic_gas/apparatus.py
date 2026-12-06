"""The three-grating Talbot–Lau apparatus and the numerical grid.

Lengths in µm; s = z / 2L is the flight fraction: G1 at s = 0, G2 at s = 1/2, the G3 plane at s = 1.
Paraxial transverse wave: i ∂ψ/∂s = −D ∂²ψ/∂x², D = L/k, solved exactly by FFT on a periodic grid of whole periods.
"""
import math
import numpy as np
from .params import H, AMU, M_C70_U, L_GRATING, V_REF, G2_REF, ELL_REF


class Setup:
    """Geometry, grid, gratings and the molecules entering G1."""

    def __init__(self, d=0.991, v=V_REF, L=L_GRATING, open_frac=475 / 991, g2_frac=G2_REF / 0.991, W=16.0, N=768,
                 frames=120, src_sigma=0.05, nsrc=6, ell=ELL_REF, smooth=0.03, screen=10.0, npix=100, mass=M_C70_U):
        # the openings scale with the period: a grating with another period keeps its open fractions
        # the grid is periodic and spans a whole number of periods, so a wave tail that leaves one side and comes back on
        # the other is exactly a copy from another slit (harmless for a broad, incoherent beam); there is no absorber,
        # and the free flight between events is exactly unitary
        W = round(2 * W / d) * d / 2
        self.d, self.v, self.L, self.W, self.N = d, v, L, W, N
        self.open_frac, self.g2_frac = open_frac, g2_frac
        self.slit, self.g2 = open_frac * d, g2_frac * d
        self.frames, self.src_sigma, self.nsrc, self.ell, self.smooth = frames, src_sigma, nsrc, ell, smooth
        self.screen, self.npix = screen, npix
        self.mass = mass
        self.lam = H / (mass * AMU * v) * 1e6                # de Broglie wavelength (µm)
        self.k = 2 * math.pi / self.lam
        self.D = L * 1e6 / self.k                            # µm²
        self.x = np.linspace(-W, W, N, endpoint=False)
        self.dx = self.x[1] - self.x[0]
        self.kx = 2 * math.pi * np.fft.fftfreq(N, self.dx)
        self.T1 = self.grating(self.x, 0.0)                  # G1 amplitude transmission (475 nm slits)
        self.T2 = self.grating(self.x, 0.0, self.g2)         # G2 amplitude transmission (effective width g₂)
        self.absorb = np.zeros(N)                            # no absorbing edges (see above)
        self.u_grid = np.linspace(-d / 2, d / 2, 49, endpoint=False) + d / 98   # entry places in a G1 slit
        # probability that a packet entering at u passes G1, on a fine table (used to draw the entry places)
        self._u_tab = np.linspace(-d / 2, d / 2, 201)
        self._g1_tab = np.array([self._g1_weight(u) for u in self._u_tab])

    @property
    def talbot_m(self):
        return (self.d * 1e-6) ** 2 / (self.lam * 1e-6)

    def free(self, ds):
        """Free-flight propagator over Δs in momentum space, and the edge absorption over Δs."""
        return np.exp(-1j * self.D * self.kx ** 2 * ds), np.exp(-self.absorb * ds)

    def grating(self, x, shift=0.0, width=None):
        """Amplitude transmission 0..1, period d, slits `width` wide (default 475 nm × d/0.991), 30 nm soft edges."""
        w = self.slit if width is None else width
        q = ((x - shift + self.d / 2) % self.d) - self.d / 2
        return 0.5 * (1 - np.tanh((np.abs(q) - w / 2) / self.smooth))

    def _g1_weight(self, u):
        g = np.exp(-((self.x - u) / self.src_sigma) ** 2 / 2)
        return float(np.sum(g * (self.T1 * (np.abs(self.x) < self.d / 2)) ** 2) / np.sum(g))

    def g1_pass(self, u):
        """Probability that a molecule aimed at x = u (inside slit 0) passes G1."""
        return np.interp(u, self._u_tab, self._g1_tab)

    def packet(self, n, u):
        """A molecule entering G1 slit n at x = n·d + u: Gaussian packet (rms σ₀) times the G1 transmission.
        Returns the normalised wave and the fraction that passed G1."""
        c = n * self.d + u
        psi = np.exp(-((self.x - c) / self.src_sigma) ** 2 / 4) * self.T1 * (np.abs(self.x - n * self.d) < self.d / 2)
        w = float(np.sum(psi ** 2) * self.dx / (math.sqrt(2 * math.pi) * self.src_sigma))
        return (psi / math.sqrt(np.sum(psi ** 2) * self.dx)).astype(complex), w

    def vis_window(self):
        """Half-width of the visibility window: the largest whole number of periods inside the screen."""
        return math.floor(self.screen / self.d) * self.d / 2

    def key(self):
        """Everything that changes a computed wave or density (used as a cache key)."""
        return (round(self.d, 6), round(self.v, 6), round(self.ell, 6), self.N, round(self.W, 6), self.nsrc, round(self.slit, 6),
                round(self.g2, 6), round(self.src_sigma, 6), round(self.smooth, 6), self.frames, round(self.L, 6), round(self.mass, 4))
