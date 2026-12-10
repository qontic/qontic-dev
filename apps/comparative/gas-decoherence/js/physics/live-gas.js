// The gas on the stage makes the collisions of the molecule in view (pure; no DOM).
// The drawn gas is an ideal gas of points in the stage rectangle W × H (px), with periodic edges: positions x, y as fractions of
// W and H, velocities vx, vy in px/s. The molecule's place moves on a straight line during one step. A gas molecule that passes
// within the capture distance R of that place strikes it. For an ideal gas the strikes are a Poisson process with rate
//   (2R / (W H)) Σ_i |v_i − v_molecule|,
// so R is set from the gas as drawn to make the mean number of strikes in the flight time T equal the model's n̄.
// R is far larger, relative to the stage, than a real collision distance: the stage's height is magnified and only a thin layer
// of the gas is drawn. What is kept: the mean number of strikes, their Poisson statistics and their uniform spread over the flight.

/** Capture distance (px) for a mean of `nbar` strikes in a flight of T seconds; the molecule moves at (pvx, pvy) px/s. */
export function captureRadius(G, W, H, pvx, pvy, nbar, T) {
  let sum = 0; for (let i = 0; i < G.n; i++) sum += Math.hypot(G.vx[i] - pvx, G.vy[i] - pvy);
  return sum > 0 ? nbar * W * H / (2 * T * sum) : 0;
}

/**
 * The gas molecules that pass within R of the molecule during a step of dt seconds that the gas has ALREADY made (G holds the
 * positions at the end of the step). (px0, py0): the molecule's place at the start of the step; (pvx, pvy) its velocity.
 * Returns [[t, i], …] sorted by the time t of closest approach within the step. Molecules in `skip` (a Set) are left out.
 * A gas molecule that crossed edges during the step is tested in every copy of the stage it passed through.
 */
export function sweep(G, W, H, dt, px0, py0, pvx, pvy, R, skip = null) {
  const hits = [], R2 = R * R;
  if (!(dt > 0) || !(R > 0)) return hits;
  for (let i = 0; i < G.n; i++) {
    if (skip?.has(i)) continue;
    const ux = G.vx[i] - pvx, uy = G.vy[i] - pvy, uu = ux * ux + uy * uy; if (!(uu > 0)) continue;
    const gx = G.x[i] * W - G.vx[i] * dt, gy = G.y[i] * H - G.vy[i] * dt;   // where it was at the start of the step (outside the stage if it crossed an edge)
    // every edge it crossed during the step: its straight path is tested against each copy of the stage it passed through
    const kx0 = Math.min(0, Math.floor(gx / W)), kx1 = Math.max(0, Math.floor(gx / W)), ky0 = Math.min(0, Math.floor(gy / H)), ky1 = Math.max(0, Math.floor(gy / H));
    let best = -1;
    for (let a = kx0; a <= kx1; a++) for (let b = ky0; b <= ky1; b++) {
      const rx = gx - a * W - px0, ry = gy - b * H - py0;
      const t = Math.max(0, Math.min(dt, -(rx * ux + ry * uy) / uu)), dx = rx + ux * t, dy = ry + uy * t;
      if (dx * dx + dy * dy < R2 && (best < 0 || t < best)) best = t;
    }
    if (best >= 0) hits.push([best, i]);
  }
  return hits.sort((p, q) => p[0] - q[0]);
}
