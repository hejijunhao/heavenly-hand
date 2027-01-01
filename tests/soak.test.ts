import { describe, expect, it } from "vitest";
import { createGame } from "../src/core/engine";
import { EVENT_FIELDS, INTENT_FIELDS } from "../src/core/schema";
import type { GameEvent, SeatConfig } from "../src/core/types";
import { defaultCatalog } from "../src/data/catalog";
import { aiPolicy, playGame, tsumogiri } from "../src/headless/play";
import { checkStream } from "./helpers/replay";

const catalog = defaultCatalog();
const rules = catalog.rules[0];
const PROFILES = catalog.ai.profiles.map((profile) => profile.id);

/** A different mix of the AI profiles for each game. */
function table(seed: number): SeatConfig[] {
  return [0, 1, 2, 3].map((seat) => ({ controller: "ai", profile: PROFILES[(seed + seat * (1 + (seed % 3))) % PROFILES.length] }));
}

describe("four AIs, headless", () => {
  it("play more than 1,000 seeded hands with no illegal intent, no stuck state and no crash", () => {
    let hands = 0;
    let wins = 0;
    let draws = 0;
    let games = 0;
    const types = new Set<string>();
    // Full rounds, so dealer rotation and game end are soaked too.
    for (let seed = 1; hands < 1100; seed++) {
      // An AI that chose an intent core had not offered would throw here.
      const events = createGame({ rules: "sg-v1", seed: seed, seats: table(seed), firstDealer: seed % 4 }, catalog).events;
      // Every event consistent with every other; every hand ends; the game ends.
      const summary = checkStream(events, rules);
      expect(summary.finished).toBe(true);
      expect(summary.rejected).toBe(0);
      expect(events[events.length - 1].type).toBe("gameEnded");
      hands += summary.hands;
      wins += summary.wins;
      draws += summary.draws;
      games++;
      for (const event of events) types.add(event.type);
    }
    expect(hands).toBeGreaterThanOrEqual(1000);
    expect(wins + draws).toBe(hands);
    expect(games).toBeGreaterThan(100);
    // The soak reaches every kind of event except the two that need a non-AI seat.
    const expected = EVENT_FIELDS.map((entry) => entry.type).filter((type) => type !== "intentRequested" && type !== "intentRejected");
    expect([...types].sort()).toEqual(expected.sort());
    // Most hands are won, and some are drawn.
    expect(wins).toBeGreaterThan(hands / 2);
    expect(draws).toBeGreaterThan(0);
  });

  it("play the same way with a human seat answered from outside, for 200 more hands", () => {
    const profile = catalog.ai.profiles.find((p) => p.id === "balanced")!;
    let hands = 0;
    const offered = new Set<string>();
    for (let seed = 5001; hands < 200; seed++) {
      const seats = table(seed);
      seats[seed % 4] = { controller: "human" };
      const policies = [null, null, null, null].map((_, seat) => (seat === seed % 4 ? aiPolicy(profile) : null));
      const played = playGame({ rules: "sg-v1", seed: seed, seats: seats, maxHands: 4 }, catalog, policies);
      const summary = checkStream(played.events, rules);
      expect(summary.rejected).toBe(0);
      expect(summary.finished).toBe(true);
      hands += summary.hands;
      for (const event of played.events) {
        if (event.type === "intentRequested") event.options.forEach((option) => offered.add(option.type));
      }
    }
    // Every kind of intent was offered to the outside seat at some point.
    expect([...offered].sort()).toEqual(INTENT_FIELDS.map((entry) => entry.type).sort());
  });

  it("survive a seat that only ever throws its drawn tile", () => {
    for (let seed = 9001; seed < 9021; seed++) {
      const seats = table(seed);
      seats[0] = { controller: "scripted" };
      const played = playGame({ rules: "sg-v1", seed: seed, seats: seats, maxHands: 2 }, catalog, [tsumogiri, null, null, null]);
      const summary = checkStream(played.events, rules);
      expect(summary.finished).toBe(true);
      expect(summary.rejected).toBe(0);
    }
  });
});

describe("every emitted event matches the schema", () => {
  function shapeProblems(events: GameEvent[]): string[] {
    const problems: string[] = [];
    for (const event of events) {
      const entry = EVENT_FIELDS.find((e) => e.type === event.type);
      if (entry === undefined) {
        problems.push("unknown event type " + event.type);
        continue;
      }
      const keys = Object.keys(event);
      const expected = ["seq", "type"].concat(entry.fields);
      if (keys.join(",") !== expected.join(",")) problems.push(event.type + " has fields " + keys.join(",") + ", expected " + expected.join(","));
      if (event.type === "intentRequested") {
        for (const option of event.options) {
          const intent = INTENT_FIELDS.find((e) => e.type === option.type);
          const optionKeys = Object.keys(option).join(",");
          if (intent === undefined || optionKeys !== ["type"].concat(intent.fields).join(",")) {
            problems.push("intent " + option.type + " has fields " + optionKeys);
          }
        }
      }
    }
    return problems;
  }

  it("with exactly the fields listed, in the listed order", () => {
    const profile = catalog.ai.profiles.find((p) => p.id === "kai")!;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const seats = table(seed);
      seats[0] = { controller: "human" };
      const played = playGame({ rules: "sg-v1", seed: seed, seats: seats, maxHands: 3 }, catalog, [aiPolicy(profile), null, null, null]);
      expect(shapeProblems(played.events)).toEqual([]);
      played.events.forEach((event) => seen.add(event.type));
    }
    // Everything but a rejection turns up in ordinary play.
    expect(seen.size).toBe(EVENT_FIELDS.length - 1);
    expect(seen.has("intentRejected")).toBe(false);
  });
});
