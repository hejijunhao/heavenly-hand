import { describe, expect, it } from "vitest";
import { GROUP_HONOURS, clearShantenCache, shantenAllPongs, shantenMasked, shantenStandard } from "../src/core/ai/shanten";
import { isCompleteShape } from "../src/core/decompose";
import { rngCreate, rngNext } from "../src/core/rng";
import { emptyCounts, kindFromCode } from "../src/core/tiles";

function counts(hand: string): number[] {
  const result = emptyCounts();
  for (const code of hand.split(" ")) result[kindFromCode(code)]++;
  return result;
}

/** Ready: some fourteenth tile completes the hand. Copies beyond four are allowed, as the count ignores them too. */
function isReady(hand: number[], melds: number): boolean {
  for (let k = 0; k < 34; k++) {
    hand[k]++;
    const complete = isCompleteShape(hand, 4 - melds);
    hand[k]--;
    if (complete) return true;
  }
  return false;
}

/** Shanten by search, exact up to 1; returns 2 for "two or more". */
function bruteShanten(hand: number[], melds: number): number {
  if (isReady(hand, melds)) return 0;
  for (let draw = 0; draw < 34; draw++) {
    hand[draw]++;
    for (let drop = 0; drop < 34; drop++) {
      if (hand[drop] === 0 || drop === draw) continue;
      hand[drop]--;
      const ready = isReady(hand, melds);
      hand[drop]++;
      if (ready) {
        hand[draw]--;
        return 1;
      }
    }
    hand[draw]--;
  }
  return 2;
}

describe("standard shanten", () => {
  it("is -1 for a complete hand", () => {
    expect(shantenStandard(counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ"), 0)).toBe(-1);
    expect(shantenStandard(counts("C1 C1 C1 C2 C2 C2 C3 C3 C3 D7 D7 D7 HN HN"), 0)).toBe(-1);
  });

  it("is 0 for a ready hand", () => {
    expect(shantenStandard(counts("C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1"), 0)).toBe(0);
    expect(shantenStandard(counts("C1 C2 C3 D4 D5 D6 B7 B8 HE HE HE HZ HZ"), 0)).toBe(0);
  });

  it("counts known hands", () => {
    // Thirteen unrelated tiles: as far as a hand can be.
    expect(shantenStandard(counts("C1 C9 D1 D9 B1 B9 HE HS HW HN HZ HF HB"), 0)).toBe(8);
    // Six two-tile runs and no pair: only four of them count.
    expect(shantenStandard(counts("C1 C2 C4 C5 C7 C8 D1 D2 D4 D5 D7 D8 B1"), 0)).toBe(4);
    // Two sets, two partials, a pair.
    expect(shantenStandard(counts("C1 C2 C3 D4 D5 D6 B1 B2 B7 B8 HE HE HZ"), 0)).toBe(1);
    // Seven pairs is not a hand here: five sets' worth of pairs still need sets.
    expect(shantenStandard(counts("C1 C1 C3 C3 D5 D5 D7 D7 B2 B2 HE HE HZ"), 0)).toBe(3);
  });

  it("accounts for melds already on the table", () => {
    expect(shantenStandard(counts("C1 C2 C3 C4 C5 C6 D1"), 2)).toBe(0);
    expect(shantenStandard(counts("C1 C2 C3 C4 C5 C6 D1 D1"), 2)).toBe(-1);
    expect(shantenStandard(counts("HZ"), 4)).toBe(0);
    expect(shantenStandard(counts("HZ HZ"), 4)).toBe(-1);
    expect(shantenStandard(counts("C1 C5 C9 D3"), 3)).toBe(2);
  });

  it("says -1 exactly when the hand decomposes, on random hands", () => {
    const rng = rngCreate(77);
    let complete = 0;
    for (let round = 0; round < 1500; round++) {
      const hand = emptyCounts();
      // Three sets and a pair for certain, then either a fourth set or three loose tiles.
      hand[rngNext(rng) % 34] += 2;
      const sets = round % 2 === 0 ? 4 : 3;
      for (let s = 0; s < sets; s++) {
        if (rngNext(rng) % 3 === 0) hand[rngNext(rng) % 34] += 3;
        else {
          const base = (rngNext(rng) % 3) * 9 + (rngNext(rng) % 7);
          for (let n = 0; n < 3; n++) hand[base + n]++;
        }
      }
      for (let n = sets * 3 + 2; n < 14; n++) hand[rngNext(rng) % 34]++;
      if (hand.some((c) => c > 4)) continue;
      const isComplete = isCompleteShape(hand, 4);
      if (isComplete) complete++;
      expect(shantenStandard(hand, 0) === -1).toBe(isComplete);
    }
    expect(complete).toBeGreaterThan(300);
  });

  it("agrees with a search for ready and one-away hands", () => {
    // Complete hands with tiles knocked out and replaced, so most are 0, 1 or 2 away.
    const rng = rngCreate(4242);
    const seen = [0, 0, 0];
    for (let round = 0; round < 90; round++) {
      const hand = emptyCounts();
      hand[rngNext(rng) % 34] += 2;
      for (let s = 0; s < 4; s++) {
        if (rngNext(rng) % 3 === 0) hand[rngNext(rng) % 34] += 3;
        else {
          const base = (rngNext(rng) % 3) * 9 + (rngNext(rng) % 7);
          for (let n = 0; n < 3; n++) hand[base + n]++;
        }
      }
      // Down to thirteen, then swap out zero to two more tiles.
      const swaps = 1 + (round % 3);
      for (let n = 0; n < swaps; n++) {
        let out = rngNext(rng) % 34;
        while (hand[out] === 0) out = (out + 1) % 34;
        hand[out]--;
        if (n > 0) hand[rngNext(rng) % 34]++;
      }
      if (hand.some((c) => c > 4)) continue;
      const brute = bruteShanten(hand, 0);
      const fast = shantenStandard(hand, 0);
      seen[brute]++;
      expect(fast > 2 ? 2 : fast, "hand " + hand.join("")).toBe(brute);
    }
    expect(seen[0]).toBeGreaterThan(10);
    expect(seen[1]).toBeGreaterThan(10);
  });

  it("gives the same answers with a cold cache and a warm one", () => {
    const hands = [
      "C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1",
      "C1 C2 C4 C5 C7 C8 D1 D2 D4 D5 D7 D8 B1",
      "C1 C9 D1 D9 B1 B9 HE HS HW HN HZ HF HB",
    ].map(counts);
    clearShantenCache();
    const cold = hands.map((hand) => shantenStandard(hand, 0));
    const warm = hands.map((hand) => shantenStandard(hand, 0));
    expect(warm).toEqual(cold);
    expect(cold).toEqual([0, 4, 8]);
  });

  it("does not change its input", () => {
    const hand = counts("C1 C2 C3 C4 C5 C6 C7 C8 C9 HZ HZ HZ D1");
    const before = hand.slice();
    shantenStandard(hand, 0);
    shantenAllPongs(hand, 0);
    shantenMasked(hand, 0, 1);
    expect(hand).toEqual(before);
  });
});

describe("flush shanten", () => {
  it("counts only the tiles of the suit, and honours for a half flush", () => {
    const hand = counts("C1 C2 C3 C4 C5 C6 C7 C8 D1 D2 D3 HE HE");
    // Characters only: two sets and a partial.
    expect(shantenMasked(hand, 0, 1)).toBe(3);
    // Characters and honours: the pair of East counts as the head.
    expect(shantenMasked(hand, 0, 1 | GROUP_HONOURS)).toBe(2);
    // Dots only: one set.
    expect(shantenMasked(hand, 0, 2)).toBe(6);
    // Everything: the ordinary count.
    expect(shantenMasked(hand, 0, 15)).toBe(shantenStandard(hand, 0));
  });

  it("is -1 for a complete flush", () => {
    const hand = counts("C1 C2 C3 C4 C5 C6 C7 C8 C9 C1 C1 C9 C9 C9");
    expect(shantenMasked(hand, 0, 1)).toBe(-1);
  });
});

describe("all-pongs shanten", () => {
  it("is -1 for four triplets and a pair", () => {
    expect(shantenAllPongs(counts("C1 C1 C1 D2 D2 D2 B3 B3 B3 HE HE HE HZ HZ"), 0)).toBe(-1);
  });

  it("is 0 when one tile short", () => {
    expect(shantenAllPongs(counts("C1 C1 C1 D2 D2 D2 B3 B3 B3 HE HE HZ HZ"), 0)).toBe(0);
    expect(shantenAllPongs(counts("C1 C1 C1 D2 D2 D2 B3 B3 B3 HE HE HE HZ"), 0)).toBe(0);
  });

  it("counts a tile for each pair that must grow and two for each single", () => {
    // Six pairs and a single: four pairs must each find a third tile.
    expect(shantenAllPongs(counts("C1 C1 D2 D2 B3 B3 HE HE HZ HZ HF HF HB"), 0)).toBe(3);
    // Thirteen singles: four need two more each, one needs one more.
    expect(shantenAllPongs(counts("C1 C9 D1 D9 B1 B9 HE HS HW HN HZ HF HB"), 0)).toBe(8);
  });

  it("needs fewer triplets with melds on the table", () => {
    expect(shantenAllPongs(counts("C1 C1 C1 D2 D2 HZ HZ"), 2)).toBe(0);
    expect(shantenAllPongs(counts("HZ"), 4)).toBe(0);
    expect(shantenAllPongs(counts("HZ HZ"), 4)).toBe(-1);
  });
});
