import { describe, expect, it } from "vitest";
import { TAI_RULE_IDS, bestWin, honourTai, paymentsFor, scoreHand, taiOf } from "../src/core/tai";
import type { ScoreInput, ScoredSet } from "../src/core/tai";
import { emptyCounts, kindFromCode } from "../src/core/tiles";
import type { RulesConfig, WinType } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";

const rules: RulesConfig = defaultCatalog().rules[0];

function k(code: string): number {
  return kindFromCode(code);
}

function counts(hand: string): number[] {
  const result = emptyCounts();
  for (const code of hand.split(" ")) result[k(code)]++;
  return result;
}

/** "chow C1", "pong HZ", "kong D5" */
function set(text: string): ScoredSet {
  const [type, code] = text.split(" ");
  return { type: type as ScoredSet["type"], kind: k(code) };
}

function input(sets: string[], pair: string, extra: Partial<ScoreInput> = {}): ScoreInput {
  return {
    sets: sets.map(set),
    pair: k(pair),
    bonus: [],
    seatWind: 1,
    roundWind: 0,
    winType: "discard",
    ...extra,
  };
}

function items(score: { items: { rule: string; count: number; tai: number }[] }): string[] {
  return score.items.map((item) => item.rule + ":" + item.count + ":" + item.tai);
}

const PLAIN = ["chow C1", "chow D4", "chow B7", "pong C9"];

describe("the starter tai table", () => {
  it("is the table in the spec, in config", () => {
    expect(rules.tai).toEqual([
      { rule: "seatFlower", tai: 1 },
      { rule: "animal", tai: 1 },
      { rule: "dragonPong", tai: 1 },
      { rule: "seatWind", tai: 1 },
      { rule: "prevailingWind", tai: 1 },
      { rule: "replacementWin", tai: 1 },
      { rule: "allPongs", tai: 2 },
      { rule: "halfFlush", tai: 2 },
      { rule: "fullFlush", tai: 4 },
    ]);
    expect(rules.taiCap).toBe(5);
    expect(rules.minTai).toBe(1);
    expect(rules.tai.map((entry) => entry.rule).sort()).toEqual(TAI_RULE_IDS.slice().sort());
  });
});

describe("tai counting", () => {
  it("gives a plain hand nothing", () => {
    const score = scoreHand(input(PLAIN, "D2"), rules);
    expect(score).toEqual({ items: [], taiUncapped: 0, tai: 0 });
  });

  it("counts a flower or season only when it matches the seat", () => {
    // Seat wind 1 is South: F2 and S2 match.
    const score = scoreHand(input(PLAIN, "D2", { bonus: [k("F2"), k("S2"), k("F1"), k("S4")] }), rules);
    expect(items(score)).toEqual(["seatFlower:2:2"]);
    expect(scoreHand(input(PLAIN, "D2", { bonus: [k("F1"), k("S3")] }), rules).tai).toBe(0);
    expect(scoreHand(input(PLAIN, "D2", { bonus: [k("F1")], seatWind: 0 }), rules).tai).toBe(1);
  });

  it("counts every animal, whatever the seat", () => {
    const score = scoreHand(input(PLAIN, "D2", { bonus: [k("AC"), k("AM"), k("AR"), k("AP")] }), rules);
    expect(items(score)).toEqual(["animal:4:4"]);
  });

  it("counts one tai per pong or kong of a dragon", () => {
    const score = scoreHand(input(["pong HZ", "kong HF", "chow C1", "chow D4"], "B2"), rules);
    expect(items(score)).toEqual(["dragonPong:2:2"]);
  });

  it("does not count a dragon pair", () => {
    expect(scoreHand(input(PLAIN, "HZ"), rules).tai).toBe(0);
  });

  it("counts the seat wind and the prevailing wind, and both when they are the same tile", () => {
    // Seat South, round East.
    expect(items(scoreHand(input(["pong HS", "chow C1", "chow D4", "chow B7"], "D2"), rules))).toEqual(["seatWind:1:1"]);
    expect(items(scoreHand(input(["pong HE", "chow C1", "chow D4", "chow B7"], "D2"), rules))).toEqual(["prevailingWind:1:1"]);
    expect(scoreHand(input(["pong HW", "chow C1", "chow D4", "chow B7"], "D2"), rules).tai).toBe(0);
    // East seat in the East round: one pong of East is two tai.
    const double = scoreHand(input(["kong HE", "chow C1", "chow D4", "chow B7"], "D2", { seatWind: 0 }), rules);
    expect(items(double)).toEqual(["seatWind:1:1", "prevailingWind:1:1"]);
    expect(double.tai).toBe(2);
  });

  it("counts a win on a replacement tile", () => {
    expect(items(scoreHand(input(PLAIN, "D2", { winType: "replacement" }), rules))).toEqual(["replacementWin:1:1"]);
    expect(scoreHand(input(PLAIN, "D2", { winType: "selfDraw" }), rules).tai).toBe(0);
  });

  it("counts all pongs, with kongs allowed", () => {
    const score = scoreHand(input(["pong C1", "kong D4", "pong B7", "pong C9"], "D2"), rules);
    expect(items(score)).toEqual(["allPongs:1:2"]);
    expect(scoreHand(input(["pong C1", "kong D4", "pong B7", "chow C7"], "D2"), rules).tai).toBe(0);
  });

  it("counts a half flush: one suit plus honours", () => {
    expect(items(scoreHand(input(["chow C1", "chow C4", "pong C9", "pong HW"], "C5"), rules))).toEqual(["halfFlush:1:2"]);
    // The honour can be just the pair.
    expect(items(scoreHand(input(["chow C1", "chow C4", "pong C9", "chow C2"], "HN"), rules))).toEqual(["halfFlush:1:2"]);
    // Two suits is not a flush.
    expect(scoreHand(input(["chow C1", "chow C4", "pong D9", "pong HW"], "C5"), rules).tai).toBe(0);
  });

  it("counts a full flush: one suit and nothing else", () => {
    const score = scoreHand(input(["chow C1", "chow C4", "pong C9", "chow C2"], "C5"), rules);
    expect(items(score)).toEqual(["fullFlush:1:4"]);
  });

  it("gives an all-honours hand neither flush", () => {
    const score = scoreHand(input(["pong HW", "pong HN", "pong HB", "pong HF"], "HZ"), rules);
    expect(items(score)).toEqual(["dragonPong:2:2", "allPongs:1:2"]);
  });

  it("stacks rules and lists them in table order", () => {
    const score = scoreHand(
      input(["pong HZ", "pong C1", "pong C5", "pong C9"], "HS", { bonus: [k("AC"), k("S2")], winType: "replacement" }),
      rules,
    );
    expect(items(score)).toEqual([
      "seatFlower:1:1",
      "animal:1:1",
      "dragonPong:1:1",
      "replacementWin:1:1",
      "allPongs:1:2",
      "halfFlush:1:2",
    ]);
    expect(score.taiUncapped).toBe(8);
  });

  it("caps tai at five and keeps the uncapped total", () => {
    const score = scoreHand(input(["pong C1", "pong C3", "pong C5", "pong C9"], "C7"), rules);
    expect(items(score)).toEqual(["allPongs:1:2", "fullFlush:1:4"]);
    expect(score.taiUncapped).toBe(6);
    expect(score.tai).toBe(5);
  });

  it("follows the config: a changed table changes the score", () => {
    const custom: RulesConfig = JSON.parse(JSON.stringify(rules));
    custom.tai = [
      { rule: "allPongs", tai: 3 },
      { rule: "animal", tai: 2 },
    ];
    custom.taiCap = 10;
    custom.payments.pointsByTai = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const score = scoreHand(input(["pong HZ", "pong C1", "pong C5", "pong C9"], "HS", { bonus: [k("AC")] }), custom);
    expect(items(score)).toEqual(["allPongs:1:3", "animal:1:2"]);
    expect(score.tai).toBe(5);
    expect(taiOf("dragonPong", custom)).toBe(0);
    expect(taiOf("allPongs", custom)).toBe(3);
  });

  it("knows what a value honour is worth to a seat", () => {
    expect(honourTai(k("HZ"), 1, 0, rules)).toBe(1);
    expect(honourTai(k("HS"), 1, 0, rules)).toBe(1);
    expect(honourTai(k("HE"), 0, 0, rules)).toBe(2);
    expect(honourTai(k("HN"), 1, 0, rules)).toBe(0);
  });
});

describe("the best win", () => {
  const ctx = (winType: WinType, bonus: string[] = [], melds: string[] = []) => ({
    melds: melds.map(set),
    bonus: bonus.map(k),
    seatWind: 1,
    roundWind: 0,
    winType: winType,
  });

  it("is null for a complete hand with no tai: the one-tai minimum", () => {
    const hand = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 C9 C9 C9 D2 D2");
    expect(bestWin(hand, ctx("discard"), rules)).toBeNull();
    expect(bestWin(hand, ctx("selfDraw"), rules)).toBeNull();
  });

  it("is allowed as soon as one tai is there", () => {
    const hand = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 C9 C9 C9 D2 D2");
    expect(bestWin(hand, ctx("discard", ["AC"]), rules)?.score.tai).toBe(1);
    expect(bestWin(hand, ctx("replacement"), rules)?.score.tai).toBe(1);
  });

  it("is null for a hand that is not complete, whatever the bonus tiles", () => {
    const hand = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 C9 C9 C9 D2 D3");
    expect(bestWin(hand, ctx("discard", ["AC", "AM"]), rules)).toBeNull();
  });

  it("picks the reading with the most tai", () => {
    // 111222333 reads as three pongs (all pongs) or three runs (nothing).
    const hand = counts("C1 C1 C1 C2 C2 C2 C3 C3 C3 D7 D7 D7 HN HN");
    const win = bestWin(hand, ctx("discard"), rules);
    expect(win).not.toBeNull();
    expect(win?.decomposition.sets.every((s) => s.type === "pong")).toBe(true);
    expect(items(win!.score)).toEqual(["allPongs:1:2"]);
  });

  it("takes the first reading when tai is tied", () => {
    const hand = counts("C1 C1 C2 C2 C3 C3 C4 C4 D1 D1 D1 D2 D2 D2");
    const win = bestWin(hand, ctx("discard", ["AC"]), rules);
    expect(win?.decomposition.pair).toBe(k("C1"));
  });

  it("scores melds on the table together with the concealed tiles", () => {
    const hand = counts("C1 C2 C3 C5 C5");
    const win = bestWin(hand, ctx("discard", [], ["pong HZ", "chow C4", "kong C9"]), rules);
    expect(items(win!.score)).toEqual(["dragonPong:1:1", "halfFlush:1:2"]);
  });

  it("respects a different minimum from config", () => {
    const hand = counts("C1 C2 C3 D4 D5 D6 B7 B8 B9 C9 C9 C9 D2 D2");
    const none: RulesConfig = { ...rules, minTai: 0 };
    expect(bestWin(hand, ctx("discard"), none)?.score.tai).toBe(0);
    const two: RulesConfig = { ...rules, minTai: 2 };
    expect(bestWin(hand, ctx("discard", ["AC"]), two)).toBeNull();
    expect(bestWin(hand, ctx("discard", ["AC", "AM"]), two)?.score.tai).toBe(2);
  });
});

describe("payments", () => {
  it("has the shooter pay alone for a win on a discard", () => {
    expect(paymentsFor(2, "discard", 0, 1, rules)).toEqual([{ from: 0, to: 2, amount: 4 }]);
    expect(paymentsFor(2, "discard", 3, 3, rules)).toEqual([{ from: 3, to: 2, amount: 16 }]);
    expect(paymentsFor(2, "discard", 3, 5, rules)).toEqual([{ from: 3, to: 2, amount: 64 }]);
  });

  it("has all three pay for a self-drawn win, in turn order after the winner", () => {
    expect(paymentsFor(2, "selfDraw", null, 1, rules)).toEqual([
      { from: 3, to: 2, amount: 2 },
      { from: 0, to: 2, amount: 2 },
      { from: 1, to: 2, amount: 2 },
    ]);
    expect(paymentsFor(0, "selfDraw", null, 4, rules).map((p) => p.amount)).toEqual([16, 16, 16]);
  });

  it("treats a replacement win as self-drawn", () => {
    expect(paymentsFor(1, "replacement", null, 2, rules)).toEqual([
      { from: 2, to: 1, amount: 4 },
      { from: 3, to: 1, amount: 4 },
      { from: 0, to: 1, amount: 4 },
    ]);
  });

  it("doubles with each tai, from config", () => {
    expect(rules.payments.pointsByTai).toEqual([0, 1, 2, 4, 8, 16]);
    expect(rules.payments.discardShooterMultiplier).toBe(4);
    expect(rules.payments.selfDrawMultiplier).toBe(2);
  });
});
