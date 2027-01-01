import { describe, expect, it } from "vitest";
import type { AiProfile } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";
import { runHands } from "../src/headless/stats";
import type { SeatStats } from "../src/headless/stats";

describe("the three knobs change behaviour measurably", () => {
  // One probe seat against three balanced seats, the same seeded hands each
  // time. Seeded, so these numbers are the same on every run: the tests are
  // measurements, not chance.
  const HANDS = 1000;
  const cache = new Map<string, SeatStats>();

  function probe(knobs: Partial<AiProfile>): SeatStats {
    const profile: AiProfile = { id: "probe", name: "Probe", defence: 50, speedOverValue: 60, claimAppetite: 60, ...knobs };
    const key = JSON.stringify(profile);
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const swept = defaultCatalog();
    swept.ai.profiles.push(profile);
    const stats = runHands(swept, ["probe", "balanced", "balanced", "balanced"], HANDS, 1);
    expect(stats.hands).toBe(HANDS);
    cache.set(key, stats.seats[0]);
    return stats.seats[0];
  }

  it("defence: the deal-in rate falls as defence rises", () => {
    const low = probe({ defence: 0 });
    const mid = probe({});
    const high = probe({ defence: 100 });
    expect(low.dealIns).toBeGreaterThan(mid.dealIns);
    expect(mid.dealIns).toBeGreaterThanOrEqual(high.dealIns);
    // At least a fifth fewer deal-ins from no defence to full defence.
    expect(high.dealIns * 5).toBeLessThan(low.dealIns * 4);
  });

  it("speedOverValue: low speed wins more flushes and all-pongs hands, for more tai", () => {
    const value = probe({ speedOverValue: 0 });
    const speed = probe({ speedOverValue: 100 });
    // Share of wins that are value hands, compared by cross-multiplying.
    expect(value.valueWins * speed.wins).toBeGreaterThan(2 * speed.valueWins * value.wins);
    // Average tai per win is higher.
    expect(value.taiTotal * speed.wins).toBeGreaterThan(speed.taiTotal * value.wins);
    // And speed wins more often.
    expect(speed.wins).toBeGreaterThan(value.wins);
  });

  it("claimAppetite: claims per hand rise with appetite", () => {
    const shy = probe({ claimAppetite: 0 });
    const mid = probe({});
    const keen = probe({ claimAppetite: 100 });
    expect(mid.claims).toBeGreaterThan(shy.claims * 3);
    expect(keen.claims).toBeGreaterThan(mid.claims * 2);
    expect(keen.wins).toBeGreaterThan(shy.wins);
  });

  it("the three characters play differently from each other", () => {
    const stats = runHands(defaultCatalog(), ["balanced", "kai", "ah-ma", "pak-rahim"], HANDS, 1);
    const kai = stats.seats[1];
    const ahMa = stats.seats[2];
    const rahim = stats.seats[3];
    // Kai calls everything; Ah Ma almost never calls.
    expect(kai.claims).toBeGreaterThan(rahim.claims * 2);
    expect(rahim.claims).toBeGreaterThan(ahMa.claims * 3);
    // Pak Rahim's wins are the biggest and most often value hands.
    expect(rahim.valueWins * kai.wins).toBeGreaterThan(kai.valueWins * rahim.wins);
    expect(rahim.taiTotal * kai.wins).toBeGreaterThan(kai.taiTotal * rahim.wins);
    // Kai wins most often.
    expect(kai.wins).toBeGreaterThan(rahim.wins);
    expect(kai.wins).toBeGreaterThan(ahMa.wins);
  });
});
