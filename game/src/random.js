// A small seeded random number generator (mulberry32): the same seed gives
// the same pass, which is what makes the screenshot scenes repeatable and
// the playtests reproducible.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const random = createRandom(seed);
  return {
    random,
    /** Integer in [min, max). */
    int(min, max) {
      return min + Math.floor(random() * (max - min));
    },
    /** One element of `list`. */
    pick(list) {
      return list[Math.floor(random() * list.length)];
    },
    /** True with probability p. */
    chance(p) {
      return random() < p;
    },
    /** A shuffled copy of `list`. */
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
