// SKYWARD POST — deterministic randomness: a seeded generator plus the
// integer-hash value noise the terrain heightfield is built from. Fixed
// seeds keep the archipelago (and therefore every screenshot) identical
// from one run to the next.

// mulberry32: small fast seeded PRNG, returns floats in [0, 1).
export function createRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hash a pair of integer lattice coordinates to a value in [-1, 1).
// Pure integer arithmetic, so it never varies between engines or runs.
export function hashNoise2d(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}

function smoothstep01(t) {
  return t * t * (3 - 2 * t);
}

// Bilinear value noise at a continuous point, one octave.
export function valueNoise2d(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep01(x - ix);
  const fz = smoothstep01(z - iz);
  const a = hashNoise2d(ix, iz);
  const b = hashNoise2d(ix + 1, iz);
  const c = hashNoise2d(ix, iz + 1);
  const d = hashNoise2d(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// Fractal sum of value-noise octaves, roughly in [-1, 1).
export function fbmNoise2d(x, z, octaves) {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    total += valueNoise2d(x * frequency, z * frequency) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return total / norm;
}
