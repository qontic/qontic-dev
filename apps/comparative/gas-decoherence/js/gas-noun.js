// The noun for the gas in the chamber: methane, nitrogen, hydrogen and deuterium are molecules; helium, neon, argon,
// krypton and xenon are atoms. Text that cannot know which gas is chosen says "gas particle".
const ATOMIC = new Set(['He', 'Ne', 'Ar', 'Kr', 'Xe']);
export function gasNoun(gas, { plural = false } = {}) {
  const n = !gas || gas === 'none' ? 'particle' : ATOMIC.has(gas) ? 'atom' : 'molecule';
  return `gas ${n}${plural ? 's' : ''}`;
}
