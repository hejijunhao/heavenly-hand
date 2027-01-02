import { describe, expect, it } from "vitest";
import { handSeed, mix32, rngCreate, rngNext, shuffleInPlace } from "../src/core/rng";
import {
  KIND_CODES,
  KIND_COUNT,
  WALL_SIZE,
  bonusWind,
  idiv,
  isAnimal,
  isBonus,
  isDragon,
  isFlowerOrSeason,
  isHonour,
  isSuited,
  isWind,
  kindCode,
  kindFromCode,
  orderedWallKinds,
  rankOf,
  suitOf,
  windOfSeat,
} from "../src/core/tiles";
import { dealSeat, shuffledWall, wallFromCodes, wallProblems } from "../src/core/wall";
import { buildWall } from "./helpers/wall-builder";

function countByCode(kinds: number[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(KIND_CODES[kind], (counts.get(KIND_CODES[kind]) ?? 0) + 1);
  return counts;
}

describe("tile table", () => {
  it("has 46 kinds with unique codes in table order", () => {
    expect(KIND_CODES.length).toBe(KIND_COUNT);
    expect(new Set(KIND_CODES).size).toBe(46);
    expect(KIND_CODES.slice(0, 9)).toEqual(["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9"]);
    expect(KIND_CODES.slice(9, 18).every((code) => code[0] === "D")).toBe(true);
    expect(KIND_CODES.slice(18, 27).every((code) => code[0] === "B")).toBe(true);
    expect(KIND_CODES.slice(27, 34)).toEqual(["HE", "HS", "HW", "HN", "HZ", "HF", "HB"]);
    expect(KIND_CODES.slice(34, 46)).toEqual(["F1", "F2", "F3", "F4", "S1", "S2", "S3", "S4", "AC", "AM", "AR", "AP"]);
  });

  it("round-trips codes and rejects unknown ones", () => {
    for (let kind = 0; kind < KIND_COUNT; kind++) expect(kindFromCode(kindCode(kind))).toBe(kind);
    expect(kindFromCode("X9")).toBe(-1);
    expect(kindFromCode("")).toBe(-1);
  });

  it("classifies every kind exactly once", () => {
    for (let kind = 0; kind < KIND_COUNT; kind++) {
      const groups = [isSuited(kind), isWind(kind), isDragon(kind), isFlowerOrSeason(kind), isAnimal(kind)];
      expect(groups.filter(Boolean).length).toBe(1);
      expect(isHonour(kind)).toBe(isWind(kind) || isDragon(kind));
      expect(isBonus(kind)).toBe(isFlowerOrSeason(kind) || isAnimal(kind));
    }
  });

  it("knows suits, ranks and which wind a flower belongs to", () => {
    expect(suitOf(kindFromCode("C9"))).toBe(0);
    expect(suitOf(kindFromCode("D1"))).toBe(1);
    expect(suitOf(kindFromCode("B5"))).toBe(2);
    expect(rankOf(kindFromCode("B5"))).toBe(4);
    expect(["F1", "F2", "F3", "F4"].map((code) => bonusWind(kindFromCode(code)))).toEqual([0, 1, 2, 3]);
    expect(["S1", "S2", "S3", "S4"].map((code) => bonusWind(kindFromCode(code)))).toEqual([0, 1, 2, 3]);
  });

  it("derives the seat wind from the dealer", () => {
    expect([0, 1, 2, 3].map((seat) => windOfSeat(seat, 0))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((seat) => windOfSeat(seat, 2))).toEqual([2, 3, 0, 1]);
  });

  it("divides like C#: truncating toward zero", () => {
    expect(idiv(7, 2)).toBe(3);
    expect(idiv(-7, 2)).toBe(-3);
    expect(idiv(6, 3)).toBe(2);
  });
});

describe("wall composition", () => {
  it("has exactly 148 tiles: four of each playing kind and one of each bonus kind", () => {
    const kinds = orderedWallKinds();
    expect(kinds.length).toBe(WALL_SIZE);
    const counts = countByCode(kinds);
    expect(counts.size).toBe(46);
    for (const [code, count] of counts) {
      expect(count, code).toBe(isBonus(kindFromCode(code)) ? 1 : 4);
    }
    expect(kinds.filter(isSuited).length).toBe(108);
    expect(kinds.filter(isHonour).length).toBe(28);
    expect(kinds.filter(isBonus).length).toBe(12);
  });

  it("starts in table order", () => {
    const kinds = orderedWallKinds();
    expect(kinds.slice(0, 8)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(kinds.slice(136)).toEqual([34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45]);
  });

  it("keeps the same 148 tiles after a shuffle, for many seeds", () => {
    const expected = countByCode(orderedWallKinds());
    for (let seed = 0; seed < 200; seed++) {
      const wall = shuffledWall(seed, seed % 5);
      expect(wall.length).toBe(148);
      expect(countByCode(wall)).toEqual(expected);
    }
  });
});

describe("random numbers", () => {
  // The textbook mulberry32, written the usual way, as an independent reference.
  function reference(seed: number): () => number {
    let a = seed;
    return () => {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (t ^ (t >>> 14)) >>> 0;
    };
  }

  it("matches the reference mulberry32 for many seeds", () => {
    for (const seed of [0, 1, 2, 7, 12345, 0x7fffffff, 0x80000000, 0xffffffff]) {
      const rng = rngCreate(seed);
      const ref = reference(seed);
      for (let i = 0; i < 50; i++) expect(rngNext(rng)).toBe(ref());
    }
  });

  it("produces these exact values (pinned for a port)", () => {
    const first4 = (seed: number): number[] => {
      const rng = rngCreate(seed);
      return [rngNext(rng), rngNext(rng), rngNext(rng), rngNext(rng)];
    };
    expect(first4(0)).toEqual([1144304738, 1416247, 958946056, 627933444]);
    expect(first4(1)).toEqual([2693262067, 11749833, 2265367787, 4213581821]);
    expect(first4(12345)).toEqual([4207900869, 1317490944, 2079646450, 3513001552]);
    expect(first4(4294967295)).toEqual([3850105811, 813802916, 3073704848, 4054706436]);
  });

  it("returns unsigned 32-bit integers", () => {
    const rng = rngCreate(99);
    for (let i = 0; i < 1000; i++) {
      const value = rngNext(rng);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(4294967295);
    }
  });

  it("mixes and derives hand seeds to these exact values (pinned for a port)", () => {
    expect([mix32(0), mix32(1), mix32(0xdeadbeef)]).toEqual([0, 1364076727, 233162409]);
    expect([handSeed(0, 0), handSeed(12345, 0), handSeed(12345, 1), handSeed(4294967295, 7)]).toEqual([
      2856213345, 2496925220, 1489057045, 1399489094,
    ]);
  });

  it("shuffles by Fisher-Yates from the last index down", () => {
    const items = [0, 1, 2, 3, 4, 5, 6, 7];
    const rng = rngCreate(5);
    const expected = items.slice();
    const check = rngCreate(5);
    for (let i = expected.length - 1; i > 0; i--) {
      const j = rngNext(check) % (i + 1);
      [expected[i], expected[j]] = [expected[j], expected[i]];
    }
    shuffleInPlace(items, rng);
    expect(items).toEqual(expected);
    expect(items.slice().sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("shuffled wall", () => {
  it("is the same for the same seed and hand, every time", () => {
    expect(shuffledWall(42, 0)).toEqual(shuffledWall(42, 0));
    expect(shuffledWall(42, 3)).toEqual(shuffledWall(42, 3));
  });

  it("differs between seeds and between hands of one game", () => {
    expect(shuffledWall(42, 0)).not.toEqual(shuffledWall(43, 0));
    expect(shuffledWall(42, 0)).not.toEqual(shuffledWall(42, 1));
  });

  it("is this exact wall for seed 12345, hand 0 (pinned for a port)", () => {
    const wall = shuffledWall(12345, 0).map(kindCode);
    expect(wall.slice(0, 16).join(" ")).toBe("HN HS B5 B4 C4 C2 D3 D1 C5 C8 B6 C1 HB AM D9 AR");
    expect(wall.slice(132).join(" ")).toBe("HE D8 B4 C1 F1 B4 B5 C6 C7 B9 C1 B5 HN B2 S4 D9");
  });
});

describe("explicit walls", () => {
  it("accepts a wall that is exactly the 148-tile set", () => {
    const wall = orderedWallKinds().map(kindCode);
    expect(wallProblems(wall)).toEqual([]);
    expect(wallFromCodes(wall)).toEqual(orderedWallKinds());
  });

  it("reports a wrong length, an unknown code and a wrong count", () => {
    const wall = orderedWallKinds().map(kindCode);
    expect(wallProblems(wall.slice(1)).join(" ")).toContain("147 tiles");
    const unknown = wall.slice();
    unknown[5] = "ZZ";
    expect(wallProblems(unknown).join(" ")).toContain("unknown tile code at 5");
    const fiveOfAKind = wall.slice();
    fiveOfAKind[147] = "C1";
    const problems = wallProblems(fiveOfAKind).join(" ");
    expect(problems).toContain("C1 appears 5 times");
    expect(problems).toContain("AP appears 0 times");
  });

  it("is built by the test helper with hands, front and back where asked", () => {
    const wall = buildWall({
      hands: [
        "C1 C1 C1 C2 C2 C2 C3 C3 C3 C4 C4 C4 C5",
        "D1 D1 D1 D2 D2 D2 D3 D3 D3 D4 D4 D4 D5",
        "B1 B1 B1 B2 B2 B2 B3 B3 B3 B4 B4 B4 B5",
        "HE HE HE HS HS HS HW HW HW HN HN HN HZ",
      ],
      front: "C5 D5",
      back: "F1 AC",
    });
    expect(wallProblems(wall)).toEqual([]);
    expect([wall[0], wall[4], wall[8], wall[12]]).toEqual(["C1", "D1", "B1", "HE"]);
    expect([wall[52], wall[53]]).toEqual(["C5", "D5"]);
    expect([wall[147], wall[146]]).toEqual(["F1", "AC"]);
  });
});

describe("deal order", () => {
  it("gives three passes of four tiles from the dealer, then one each", () => {
    const seats = Array.from({ length: 52 }, (_, i) => dealSeat(i, 0));
    expect(seats.slice(0, 16)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
    expect(seats.slice(16, 32)).toEqual(seats.slice(0, 16));
    expect(seats.slice(48)).toEqual([0, 1, 2, 3]);
    for (let seat = 0; seat < 4; seat++) expect(seats.filter((s) => s === seat).length).toBe(13);
  });

  it("starts with whoever is dealer", () => {
    const seats = Array.from({ length: 52 }, (_, i) => dealSeat(i, 2));
    expect(seats.slice(0, 8)).toEqual([2, 2, 2, 2, 3, 3, 3, 3]);
    expect(seats.slice(48)).toEqual([2, 3, 0, 1]);
  });
});
