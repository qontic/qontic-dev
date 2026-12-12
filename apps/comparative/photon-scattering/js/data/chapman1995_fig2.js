// The measured points of the upper panel of Fig. 2 of M. S. Chapman et al., Phys. Rev. Lett. 75, 3783 (1995), read from the
// page image (scan of 381 dots per inch). They are read from the figure, not supplied by the authors.
//
// Each row: path separation d / lambda; relative contrast (laser on / laser off); half length of the error bar in the figure.
// d < 0: the photon was scattered before the first grating.
//
// Axes, from the tick marks on both sides of the frame: 367.75 px per unit of d / lambda (2.5 px of shear over the figure
// corrected), 434 px per unit of contrast. Test: the dashed line of the figure, the one-photon curve, lies on the engine's
// |beta(d)| to 1.3 px rms (73 dashes).
// Every point was read twice: the centre of the round marker, and the midpoint of its error bar. The two differ by 0.004 rms
// in the contrast, 0.015 at most. 78 points: mean of the two. 14 points, where the solid curve runs through the marker or the
// bar, were settled at high magnification: 11 by the marker, 2 by the bar (d = 1.190 and 1.465), 1 by eye (d = 0.083).
// Reading error: 0.005 in the contrast, 0.003 in d / lambda. The paper's own error bars are about 0.03.
// Five places of the regular spacing (0.0227) carry no marker, between 1.47 and 1.57 and at 2.03; they are left empty.
export const FIG2 = Object.freeze({
  source: 'Chapman et al., Phys. Rev. Lett. 75, 3783 (1995), Fig. 2',
  readingV: 0.005, readingD: 0.003,
  points: Object.freeze([
  [-0.145, 1.017, 0.034], [-0.125, 1.070, 0.035], [-0.104, 0.963, 0.040], [-0.079, 0.953, 0.039], [-0.057, 1.072, 0.040], [-0.035, 0.953, 0.036],
  [-0.013, 1.003, 0.039], [0.012, 1.008, 0.041], [0.035, 0.939, 0.039], [0.056, 0.881, 0.037], [0.083, 0.881, 0.034], [0.101, 0.841, 0.036],
  [0.123, 0.837, 0.040], [0.148, 0.748, 0.029], [0.170, 0.705, 0.029], [0.192, 0.625, 0.031], [0.215, 0.502, 0.033], [0.238, 0.496, 0.032],
  [0.260, 0.369, 0.032], [0.283, 0.358, 0.035], [0.302, 0.304, 0.038], [0.329, 0.219, 0.029], [0.351, 0.164, 0.024], [0.373, 0.121, 0.025],
  [0.395, 0.080, 0.030], [0.419, 0.017, 0.028], [0.442, 0.076, 0.033], [0.465, 0.125, 0.028], [0.486, 0.190, 0.028], [0.512, 0.193, 0.028],
  [0.532, 0.199, 0.027], [0.557, 0.193, 0.024], [0.577, 0.287, 0.031], [0.602, 0.271, 0.028], [0.626, 0.280, 0.025], [0.646, 0.218, 0.032],
  [0.669, 0.266, 0.032], [0.694, 0.265, 0.030], [0.712, 0.216, 0.031], [0.738, 0.201, 0.032], [0.759, 0.172, 0.028], [0.784, 0.192, 0.025],
  [0.806, 0.154, 0.024], [0.827, 0.147, 0.024], [0.851, 0.143, 0.029], [0.872, 0.051, 0.030], [0.896, 0.026, 0.028], [0.917, 0.060, 0.028],
  [0.941, 0.084, 0.032], [0.963, 0.041, 0.025], [0.987, 0.075, 0.027], [1.013, 0.060, 0.018], [1.031, 0.105, 0.031], [1.054, 0.104, 0.028],
  [1.077, 0.114, 0.028], [1.099, 0.158, 0.029], [1.124, 0.141, 0.026], [1.144, 0.183, 0.027], [1.169, 0.166, 0.028], [1.190, 0.156, 0.029],
  [1.213, 0.146, 0.025], [1.236, 0.165, 0.031], [1.259, 0.163, 0.031], [1.283, 0.085, 0.028], [1.302, 0.136, 0.032], [1.326, 0.127, 0.032],
  [1.346, 0.101, 0.025], [1.370, 0.077, 0.026], [1.397, 0.092, 0.031], [1.418, 0.063, 0.025], [1.440, 0.089, 0.036], [1.465, 0.049, 0.028],
  [1.576, 0.140, 0.031], [1.599, 0.133, 0.029], [1.621, 0.106, 0.030], [1.645, 0.122, 0.031], [1.668, 0.141, 0.032], [1.693, 0.156, 0.029],
  [1.713, 0.089, 0.028], [1.735, 0.142, 0.028], [1.759, 0.049, 0.026], [1.783, 0.080, 0.026], [1.804, 0.122, 0.030], [1.826, 0.073, 0.029],
  [1.848, 0.081, 0.026], [1.871, 0.063, 0.026], [1.896, 0.066, 0.031], [1.918, 0.068, 0.024], [1.942, 0.074, 0.027], [1.964, 0.023, 0.030],
  [1.987, 0.090, 0.030], [2.011, 0.065, 0.024]
  ]) });
