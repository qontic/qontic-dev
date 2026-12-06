"""Decoherence by Gas Collisions: the Python physics engine of the Q-Ontic Lab simulation.

Modules
  params       constants, gas data (Hornberger et al. 2003; Hackermüller et al. 2003), limits, defaults
  numerics     FFT backend and compact packing of arrays for the browser
  apparatus    the three-grating geometry, the grid, gratings and the molecules entering G1
  scattering   collision rates (calibrated and van der Waals predictive), temperature, kicks, decoherence function
  simulate     one history per molecule: waves, kicks, equal-quantile Bohmian positions, detections
  predict      ensemble predictions: density matrix expanded in the number of collisions, G3 scan, visibility
  environment  exact two-path system–environment quantities (overlap, purity, entropy) for one molecule
  collisionlab the microscopic collision laboratory: joint wave Ψ(x, y, t) of a molecule and one gas particle,
               regularised van der Waals interaction, diagnostics and Pilot Wave pairs (a 1D teaching model)
  analysis     the estimators: visibility from clicks with its error, the sine fit of a G3 scan, KS distances
  api          one entry point, handle(path, params), used by the local server and by the browser (Pyodide)
"""
from .params import VERSION  # noqa: F401
