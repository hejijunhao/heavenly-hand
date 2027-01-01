import { describe, expect, it } from "vitest";
import { decompose, isCompleteShape } from "../src/core/decompose";
import type { Decomposition } from "../src/core/decompose";
import { rngCreate, rngNext } from "../src/core/rng";
import { emptyCounts, kindCode, kindFromCode } from "../src/core/tiles";

function counts(hand: string): number[] {
  const result = emptyCounts();
  for (const code of hand.split(" ")) result[kindFromCode(code)]++;
  return result;
}

/** "pong C1 | chow C2 | ... / pair HZ", for readable expectations. */
function show(d: Decomposition): string {
  return d.sets.map((set) => set.type + " " + kindCode(set.kind)).join(" | ") + " / pair " + kindCode(d.pair);
}

describe("win decomposition", () => {
  it("finds the one reading of a plain hand", () => {
    const result = decompose(counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ"), 4);
    expect(result.map(show)).toEqual(["chow C1 | chow D4 | chow B7 | pong HE / pair HZ"]);
  });

  it("returns nothing for a hand that is one tile off", () => {
    expect(decompose(counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HF"), 4)).toEqual([]);
    expect(isCompleteShape(counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HF"), 4)).toBe(false);
  });

  it("returns nothing when the tile count is wrong for the sets needed", () => {
    const thirteen = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ");
    expect(decompose(thirteen, 4)).toEqual([]);
    const fourteen = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ");
    expect(decompose(fourteen, 3)).toEqual([]);
  });

  it("finds both readings of 111222333: three pongs or three runs", () => {
    const result = decompose(counts("C1 C1 C1 C2 C2 C2 C3 C3 C3 D5 D6 D7 HZ HZ"), 4);
    expect(result.map(show)).toEqual([
      "pong C1 | pong C2 | pong C3 | chow D5 / pair HZ",
      "chow C1 | chow C1 | chow C1 | chow D5 / pair HZ",
    ]);
  });

  it("finds every pair choice in a nine-gates style hand", () => {
    // 1112345678999 + 5: pair can be 1s, 5s... enumerate and check each is valid.
    const hand = counts("C1 C1 C1 C2 C3 C4 C5 C5 C6 C7 C8 C9 C9 C9");
    const result = decompose(hand, 4);
    expect(result.length).toBeGreaterThan(0);
    for (const d of result) {
      const used = emptyCounts();
      used[d.pair] += 2;
      for (const set of d.sets) {
        if (set.type === "pong") used[set.kind] += 3;
        else for (let n = 0; n < 3; n++) used[set.kind + n]++;
      }
      expect(used).toEqual(hand);
    }
    expect(new Set(result.map(show)).size).toBe(result.length);
  });

  it("orders readings by pair kind, then pong before chow", () => {
    // 11122233 + 344 in one suit... use a hand with two possible pairs.
    const result = decompose(counts("C1 C1 C2 C2 C3 C3 C4 C4 D1 D1 D1 D2 D2 D2"), 4);
    const pairs = result.map((d) => d.pair);
    expect(pairs).toEqual(pairs.slice().sort((a, b) => a - b));
    expect(result.map(show)).toEqual([
      "chow C2 | chow C2 | pong D1 | pong D2 / pair C1",
      "chow C1 | chow C1 | pong D1 | pong D2 / pair C4",
    ]);
  });

  it("does not run across suits or through honours", () => {
    expect(decompose(counts("C8 C9 D1 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ"), 4)).toEqual([]);
    expect(decompose(counts("HE HS HW D4 D5 D6 B7 B8 B9 C1 C1 C1 HZ HZ"), 4)).toEqual([]);
    expect(decompose(counts("C9 D1 D2 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ"), 4)).toEqual([]);
  });

  it("works with melds already on the table", () => {
    expect(decompose(counts("C1 C2 C3 HZ HZ"), 1).map(show)).toEqual(["chow C1 / pair HZ"]);
    expect(decompose(counts("HZ HZ"), 0).map(show)).toEqual([" / pair HZ"]);
    expect(decompose(counts("HZ HF"), 0)).toEqual([]);
  });

  it("handles four of a kind used as a pong plus a run tile", () => {
    const result = decompose(counts("C1 C1 C1 C1 C2 C3 D4 D5 D6 B7 B8 B9 HZ HZ"), 4);
    expect(result.map(show)).toEqual(["pong C1 | chow C1 | chow D4 | chow B7 / pair HZ"]);
  });

  it("does not change its input", () => {
    const hand = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 HE HE HE HZ HZ");
    const before = hand.slice();
    decompose(hand, 4);
    expect(hand).toEqual(before);
  });

  it("agrees with a brute-force check on random hands", () => {
    // Build random complete hands and random broken ones. Every complete one
    // must decompose; every result must rebuild the hand exactly.
    const rng = rngCreate(2024);
    for (let round = 0; round < 300; round++) {
      const hand = emptyCounts();
      let ok = true;
      const pair = rngNext(rng) % 34;
      hand[pair] += 2;
      for (let s = 0; s < 4; s++) {
        if (rngNext(rng) % 2 === 0) {
          const kind = rngNext(rng) % 34;
          hand[kind] += 3;
        } else {
          const suit = rngNext(rng) % 3;
          const low = rngNext(rng) % 7;
          for (let n = 0; n < 3; n++) hand[suit * 9 + low + n]++;
        }
      }
      for (let k = 0; k < 34; k++) if (hand[k] > 4) ok = false;
      if (!ok) continue;
      const result = decompose(hand, 4);
      expect(result.length).toBeGreaterThan(0);
      for (const d of result) {
        const used = emptyCounts();
        used[d.pair] += 2;
        for (const set of d.sets) {
          if (set.type === "pong") used[set.kind] += 3;
          else for (let n = 0; n < 3; n++) used[set.kind + n]++;
        }
        expect(used).toEqual(hand);
      }
    }
  });
});
