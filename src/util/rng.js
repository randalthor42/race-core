// Seeded pseudo-random numbers (mulberry32). Logic never calls Math.random();
// generators receive an rng created here so the same seed gives the same data.

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  const text = String(seed);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed = 1) {
  let state = hashSeed(seed);
  let spareNormal = null;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function float(min = 0, max = 1) {
    return min + (max - min) * next();
  }

  function int(min, max) {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError(`int(min, max) needs integers with min <= max, got ${min}, ${max}`);
    }
    return min + Math.floor(next() * (max - min + 1));
  }

  function chance(p) {
    return next() < p;
  }

  function pick(list) {
    if (!list.length) throw new RangeError('pick() from an empty list');
    return list[Math.floor(next() * list.length)];
  }

  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Box-Muller; caches the second value so calls stay deterministic.
  function normal(mean = 0, sd = 1) {
    if (spareNormal !== null) {
      const v = spareNormal;
      spareNormal = null;
      return mean + sd * v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = next();
    while (v === 0) v = next();
    const mag = Math.sqrt(-2 * Math.log(u));
    spareNormal = mag * Math.sin(2 * Math.PI * v);
    return mean + sd * mag * Math.cos(2 * Math.PI * v);
  }

  /** Independent child stream; the parent's sequence is not affected. */
  function fork(label) {
    return createRng(`${state}:${label}`);
  }

  return { next, float, int, chance, pick, shuffle, normal, fork };
}
