import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { wallProblems } from "../src/core/wall";
import { defaultCatalog } from "../src/data/catalog";
import { runScenario } from "../src/headless/scenario";
import type { Scenario } from "../src/headless/scenario";
import { checkStream } from "./helpers/replay";

// The golden scenarios. Each file is language-neutral JSON: a config, an
// optional explicit wall and the intents to submit, with the exact event
// stream and final scores expected. A scenario fails if any event differs in
// any field. To change one on purpose, run `pnpm scenarios:record` and read
// the diff.

const DIR = resolve(__dirname, "scenarios");
const files = readdirSync(DIR).filter((file) => file.endsWith(".json")).sort();
const scenarios: Scenario[] = files.map((file) => JSON.parse(readFileSync(join(DIR, file), "utf8")));

describe("golden scenarios", () => {
  it("cover everything the spec asks for", () => {
    const names = scenarios.map((scenario) => scenario.name);
    for (const required of [
      "self-draw-win",
      "discard-win-shooter-pays",
      "drawn-hand",
      "claim-chow",
      "claim-pong",
      "claim-kong-exposed",
      "kong-concealed",
      "kong-added",
      "priority-pong-beats-chow",
      "priority-win-beats-pong",
      "priority-two-winners-nearest",
      "bonus-chain",
    ]) {
      expect(names, required).toContain(required);
    }
    expect(new Set(names).size).toBe(names.length);
  });

  for (let i = 0; i < scenarios.length; i++) {
    const scenario = scenarios[i];
    describe(scenario.name, () => {
      it("is well formed", () => {
        expect(scenario.schema).toBe(1);
        expect(files[i]).toBe(scenario.name + ".json");
        expect(scenario.description.length).toBeGreaterThan(20);
        expect(scenario.config.seats.length).toBe(4);
        if (scenario.wall !== null) expect(wallProblems(scenario.wall)).toEqual([]);
        expect(scenario.expect.events.length).toBeGreaterThan(0);
        expect(scenario.expect.scores.length).toBe(4);
      });

      it("produces exactly the expected events and scores", () => {
        const run = runScenario(scenario, defaultCatalog());
        expect(run.events.length).toBe(scenario.expect.events.length);
        for (let e = 0; e < run.events.length; e++) {
          expect(run.events[e], "event " + e).toEqual(scenario.expect.events[e]);
        }
        expect(run.scores).toEqual(scenario.expect.scores);
      });

      it("expects a stream that is consistent with itself", () => {
        const summary = checkStream(scenario.expect.events, defaultCatalog().rules[0]);
        const rejections = scenario.expect.events.filter((event) => event.type === "intentRejected").length;
        expect(summary.rejected).toBe(rejections);
      });
    });
  }

  it("fail when the engine's behaviour changes (the runner itself works)", () => {
    const scenario = scenarios.find((s) => s.name === "self-draw-win")!;
    const changed = defaultCatalog();
    changed.rules[0].payments.selfDrawMultiplier = 3;
    const run = runScenario(scenario, changed);
    expect(run.scores).not.toEqual(scenario.expect.scores);
    expect(run.events).not.toEqual(scenario.expect.events);
  });
});
