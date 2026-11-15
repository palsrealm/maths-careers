import type { Item, Rng, Skill } from './types';

/** mulberry32: small, fast, seedable PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a string hash to a 32-bit unsigned integer. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function makeRng(seed: number): Rng {
  const next = mulberry32(seed);
  const rng: Rng = {
    next,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(arr) {
      if (arr.length === 0) throw new Error('pick from empty array');
      return arr[Math.floor(next() * arr.length)];
    },
    shuffle(arr) {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
    chance(p) {
      return next() < p;
    },
  };
  return rng;
}

/** Every item is reproducible from (skillId, difficulty, seed). */
export function generateItem(skill: Skill, difficulty: number, seed: number): Item {
  const d = Math.max(1, Math.min(skill.difficultyLevels, difficulty));
  const rng = makeRng(hashString(`${skill.id}|${d}|${seed}`));
  const body = skill.generate(d, rng);
  return { ...body, skillId: skill.id, difficulty: d, seed };
}

/** Pick a seed this child has never seen for this skill. */
export function freshSeed(seen: readonly number[], rng: Rng): number {
  const set = new Set(seen);
  for (let i = 0; i < 1000; i++) {
    const s = rng.int(1, 2_000_000_000);
    if (!set.has(s)) return s;
  }
  throw new Error('could not find a fresh seed');
}
