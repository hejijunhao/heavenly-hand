import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { aiProblems, catalogProblems, copyWeights, findProfile, findRules, rulesProblems } from "../src/core/config";
import { createGame } from "../src/core/engine";
import type { AiConfig, Catalog, RulesConfig } from "../src/core/types";
import { DEFAULT_OPPONENTS, DEFAULT_RULES_ID, defaultCatalog } from "../src/data/catalog";

const CONFIG_DIR = resolve(__dirname, "../config");

function jsonFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...jsonFiles(path));
    else if (name.endsWith(".json")) out.push(path);
  }
  return out;
}

function nonIntegers(value: unknown, path: string, out: string[]): void {
  if (typeof value === "number" && !Number.isInteger(value)) out.push(path);
  else if (Array.isArray(value)) value.forEach((item, i) => nonIntegers(item, path + "[" + i + "]", out));
  else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) nonIntegers(item, path + "." + key, out);
  }
}

/** The files core is handed: rules and AI. The rest of config/ is the client's (feel, themes, layout, scenes). */
function isCoreConfig(name: string): boolean {
  return name === "ai.json" || name.startsWith("rules/");
}

describe("config files", () => {
  it("hold the rules, the tai table and the AI profiles as data", () => {
    const names = jsonFiles(CONFIG_DIR).map((path) => path.slice(CONFIG_DIR.length + 1)).sort();
    expect(names.filter(isCoreConfig)).toEqual(["ai.json", "rules/sg-v1.json"]);
    expect(names.filter((name) => !isCoreConfig(name))).toEqual([
      "feel.json",
      "layout.json",
      "opponents.json",
      "scenes.json",
      "themes/storm-lantern.json",
      "themes/sunshower.json",
      "tilesets/first-table-bone.json",
    ]);
  });

  it("contain only integers where core reads them: no floats anywhere near rules or AI", () => {
    const bad: string[] = [];
    for (const file of jsonFiles(CONFIG_DIR)) {
      const name = file.slice(CONFIG_DIR.length + 1);
      if (isCoreConfig(name)) nonIntegers(JSON.parse(readFileSync(file, "utf8")), name, bad);
    }
    expect(bad).toEqual([]);
  });

  it("load into a catalog with no problems", () => {
    const catalog = defaultCatalog();
    expect(catalogProblems(catalog)).toEqual([]);
    expect(findRules(catalog, DEFAULT_RULES_ID)?.id).toBe("sg-v1");
    expect(findRules(catalog, "nope")).toBeNull();
    expect(findProfile(catalog, "nobody")).toBeNull();
  });

  it("carry the spec's rules numbers", () => {
    const rules = defaultCatalog().rules[0];
    expect(rules.deadWall).toBe(15);
    expect(rules.taiCap).toBe(5);
    expect(rules.minTai).toBe(1);
    expect(rules.rounds).toBe(1);
  });

  it("define the three v1 opponents, each with three knobs from 0 to 100", () => {
    const catalog = defaultCatalog();
    expect(DEFAULT_OPPONENTS).toEqual(["kai", "ah-ma", "pak-rahim"]);
    for (const id of DEFAULT_OPPONENTS.concat(["balanced"])) {
      const profile = findProfile(catalog, id);
      expect(profile, id).not.toBeNull();
      for (const knob of [profile!.defence, profile!.speedOverValue, profile!.claimAppetite]) {
        expect(Number.isInteger(knob) && knob >= 0 && knob <= 100).toBe(true);
      }
    }
    // The characters as the cast describes them.
    const ahMa = findProfile(catalog, "ah-ma")!;
    const rahim = findProfile(catalog, "pak-rahim")!;
    const kai = findProfile(catalog, "kai")!;
    expect(ahMa.defence).toBeGreaterThan(kai.defence);
    expect(kai.defence).toBeGreaterThan(rahim.defence);
    expect(kai.speedOverValue).toBeGreaterThan(ahMa.speedOverValue);
    expect(ahMa.speedOverValue).toBeGreaterThan(rahim.speedOverValue);
    expect(kai.claimAppetite).toBeGreaterThan(rahim.claimAppetite);
    expect(rahim.claimAppetite).toBeGreaterThan(ahMa.claimAppetite);
  });

  it("give each caller its own copy", () => {
    const a = defaultCatalog();
    a.rules[0].taiCap = 99;
    a.ai.weights.riskSuitByRank[0] = 999;
    expect(defaultCatalog().rules[0].taiCap).toBe(5);
    expect(defaultCatalog().ai.weights.riskSuitByRank[0]).not.toBe(999);
    const copy = copyWeights(a.ai.weights);
    copy.threatByMelds[0] = 777;
    expect(a.ai.weights.threatByMelds[0]).not.toBe(777);
  });
});

describe("rules validation", () => {
  const edit = (change: (rules: RulesConfig) => void): string => {
    const rules = defaultCatalog().rules[0];
    change(rules);
    return rulesProblems(rules).join(" | ");
  };

  it("accepts the shipped rules", () => {
    expect(rulesProblems(defaultCatalog().rules[0])).toEqual([]);
  });

  it("rejects bad numbers", () => {
    expect(edit((r) => (r.deadWall = -1))).toContain("deadWall");
    expect(edit((r) => (r.deadWall = 96))).toContain("deadWall");
    expect(edit((r) => (r.deadWall = 1.5))).toContain("deadWall");
    expect(edit((r) => (r.rounds = 0))).toContain("rounds");
    expect(edit((r) => (r.taiCap = 0))).toContain("taiCap");
    expect(edit((r) => (r.minTai = -1))).toContain("minTai");
    expect(edit((r) => (r.minTai = 6))).toContain("minTai must not exceed");
    expect(edit((r) => (r.id = ""))).toContain("rules.id");
  });

  it("rejects a tai table with an unknown rule, a repeat or a bad value", () => {
    expect(edit((r) => r.tai.push({ rule: "thirteenWonders", tai: 5 }))).toContain("not a known rule id");
    expect(edit((r) => r.tai.push({ rule: "animal", tai: 1 }))).toContain("lists animal twice");
    expect(edit((r) => (r.tai[0].tai = -1))).toContain("tai[0].tai");
    expect(edit((r) => (r.tai[0].tai = 0.5))).toContain("tai[0].tai");
  });

  it("rejects a payment table that does not fit the cap", () => {
    expect(edit((r) => r.payments.pointsByTai.pop())).toContain("pointsByTai");
    expect(edit((r) => (r.payments.pointsByTai[2] = 1.5))).toContain("pointsByTai");
    expect(edit((r) => (r.payments.discardShooterMultiplier = -1))).toContain("discardShooterMultiplier");
    expect(edit((r) => (r.payments.selfDrawMultiplier = 2.5))).toContain("selfDrawMultiplier");
  });
});

describe("AI config validation", () => {
  const edit = (change: (ai: AiConfig) => void): string => {
    const ai = defaultCatalog().ai;
    change(ai);
    return aiProblems(ai).join(" | ");
  };

  it("accepts the shipped AI config", () => {
    expect(aiProblems(defaultCatalog().ai)).toEqual([]);
  });

  it("rejects knobs outside 0 to 100, and floats", () => {
    expect(edit((ai) => (ai.profiles[0].defence = 101))).toContain("defence");
    expect(edit((ai) => (ai.profiles[0].speedOverValue = -1))).toContain("speedOverValue");
    expect(edit((ai) => (ai.profiles[0].claimAppetite = 50.5))).toContain("claimAppetite");
  });

  it("rejects missing or repeated profiles and bad weights", () => {
    expect(edit((ai) => (ai.profiles = []))).toContain("non-empty");
    expect(edit((ai) => ai.profiles.push({ ...ai.profiles[0] }))).toContain("twice");
    expect(edit((ai) => (ai.weights.shantenCost = 0.5))).toContain("shantenCost");
    expect(edit((ai) => (ai.weights.dangerScale = 0))).toContain("dangerScale must be at least 1");
    expect(edit((ai) => (ai.weights.threatByMelds = [1, 2, 3]))).toContain("threatByMelds");
    expect(edit((ai) => (ai.weights.riskSuitByRank = [1, 2, 3]))).toContain("riskSuitByRank");
    expect(edit((ai) => (ai.weights.riskHonourByUnseen = []))).toContain("riskHonourByUnseen");
    expect(edit((ai) => (ai.weights.dangerByShanten = []))).toContain("dangerByShanten");
    expect(edit((ai) => (ai.weights.riskByPassAge = []))).toContain("riskByPassAge");
  });
});

describe("createGame and the catalog", () => {
  const seats = [0, 1, 2, 3].map(() => ({ controller: "ai" as const, profile: "balanced" }));

  it("refuses a catalog with problems, naming them", () => {
    const broken: Catalog = defaultCatalog();
    broken.rules[0].taiCap = 0;
    expect(() => createGame({ rules: "sg-v1", seed: 1, seats: seats }, broken)).toThrow(/Invalid catalog.*taiCap/);
  });

  it("is not affected by changes to the catalog after the game has started", () => {
    const catalog = defaultCatalog();
    const game = createGame({ rules: "sg-v1", seed: 1, seats: [{ controller: "human" }, seats[1], seats[2], seats[3]] }, catalog);
    catalog.rules[0].taiCap = 1;
    catalog.ai.weights.shantenCost = 1;
    catalog.ai.profiles[0].defence = 0;
    expect(game.state.rules.taiCap).toBe(5);
    expect(game.state.weights.shantenCost).toBe(100);
  });
});
