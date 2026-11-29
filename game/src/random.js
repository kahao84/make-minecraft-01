// Seeded randomness: one small PRNG plus helpers, so a seed always builds the same world and the
// screenshot scenes can be repeated.

/** Turn whatever the player typed in the seed field into a 32-bit world seed. */
export function seedFromText(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return (Math.random() * 0xffffffff) >>> 0;
  if (/^\d{1,10}$/.test(trimmed)) return Number(trimmed) >>> 0;
  let h = 2166136261;
  for (let i = 0; i < trimmed.length; i += 1) {
    h ^= trimmed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A tiny deterministic generator (mulberry32): same seed, same sequence. */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [min, max]. */
export function rngInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** True `chance` of the time. */
export function chance(rng, probability) {
  return rng() < probability;
}

/** One element of a non-empty array. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length) % list.length];
}

/** A stable 0..1 value from a tile coordinate, for texture speckles and sparkle phases. */
export function tileNoise(x, y, salt = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
