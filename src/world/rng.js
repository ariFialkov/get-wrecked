// Deterministic hashing / PRNG for world generation (NOT used for bet results).
export const WORLD_SEED = 0x77ec4ed;

export function hash2(x, z, salt = 0) {
  let h = (Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(salt + WORLD_SEED, 2147483647)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}

export function rand2(x, z, salt = 0) {
  return hash2(x, z, salt) / 4294967296;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a2, b) => a2 + (b - a2) * f();
  f.int = (a2, b) => Math.floor(f.range(a2, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.weighted = (pairs) => {
    let total = 0;
    for (const p of pairs) total += p[1];
    let r = f() * total;
    for (const p of pairs) { r -= p[1]; if (r <= 0) return p[0]; }
    return pairs[pairs.length - 1][0];
  };
  return f;
}
