// Seeded random numbers. This file is the specification: a port must
// reproduce it bit for bit. Unsigned 32-bit integer arithmetic only.

export interface Rng {
  /** Unsigned 32-bit state. */
  state: number;
}

export function rngCreate(seed: number): Rng {
  return { state: seed >>> 0 };
}

/** mulberry32. Returns an unsigned 32-bit integer and advances the state. */
export function rngNext(rng: Rng): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = rng.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) | 0;
  return (t ^ (t >>> 14)) >>> 0;
}

/** The murmur3 32-bit finaliser. Spreads nearby inputs across the whole range. */
export function mix32(value: number): number {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Each hand has its own generator, derived from the game seed and the hand
 * number, so a single hand can be replayed without playing the ones before it.
 */
export function handSeed(gameSeed: number, hand: number): number {
  const handMix = mix32(Math.imul(hand + 1, 0x9e3779b9) >>> 0);
  return mix32(((gameSeed >>> 0) ^ handMix) >>> 0);
}

/**
 * Fisher-Yates from the last index down, taking `next() mod (i + 1)`.
 * Shuffles in place.
 */
export function shuffleInPlace(items: number[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rngNext(rng) % (i + 1);
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
}
