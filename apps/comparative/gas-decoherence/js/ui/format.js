// One format for a fringe visibility on the page: whole per cent, so the same value reads the same everywhere
// (V₀ = 56.5 % shows as 57 % on the screen, in the readout, in the model row, the Physics tab and the quiz).
export const pct = x => `${Math.round(100 * x)} %`;
