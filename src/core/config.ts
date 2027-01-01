// Checking config data before core trusts it. Config is JSON written by
// hand, so every number is checked to be an integer in range.

import { TAI_RULE_IDS } from "./tai";
import { WALL_SIZE } from "./tiles";
import type { AiConfig, AiProfile, AiWeights, Catalog, RulesConfig } from "./types";

function isInt(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value);
}

function isIntInRange(value: unknown, min: number, max: number): boolean {
  return isInt(value) && (value as number) >= min && (value as number) <= max;
}

/** An array of non-negative integers. `length` of -1 accepts any length from 1 up. */
function isIntArray(value: unknown, length: number): boolean {
  if (!Array.isArray(value) || (length >= 0 ? value.length !== length : value.length < 1)) return false;
  for (let i = 0; i < value.length; i++) {
    if (!isIntInRange(value[i], 0, 1000000)) return false;
  }
  return true;
}

/** Problems with a rules config. Empty when it is usable. */
export function rulesProblems(rules: RulesConfig): string[] {
  const problems: string[] = [];
  if (typeof rules.id !== "string" || rules.id.length === 0) problems.push("rules.id must be a non-empty string");
  // 52 dealt, plus the dealer's draw, must be left outside the dead wall.
  if (!isIntInRange(rules.deadWall, 0, WALL_SIZE - 53)) problems.push("rules.deadWall must be an integer from 0 to 95");
  if (!isIntInRange(rules.rounds, 1, 4)) problems.push("rules.rounds must be an integer from 1 to 4");
  if (!isIntInRange(rules.taiCap, 1, 100)) problems.push("rules.taiCap must be an integer from 1 to 100");
  if (!isIntInRange(rules.minTai, 0, 100)) problems.push("rules.minTai must be an integer from 0 to 100");
  if (isInt(rules.minTai) && isInt(rules.taiCap) && rules.minTai > rules.taiCap) {
    problems.push("rules.minTai must not exceed rules.taiCap");
  }
  if (!Array.isArray(rules.tai)) {
    problems.push("rules.tai must be an array");
  } else {
    for (let i = 0; i < rules.tai.length; i++) {
      const entry = rules.tai[i];
      if (TAI_RULE_IDS.indexOf(entry.rule) < 0) problems.push("rules.tai[" + i + "].rule is not a known rule id: " + String(entry.rule));
      if (!isIntInRange(entry.tai, 0, 100)) problems.push("rules.tai[" + i + "].tai must be an integer from 0 to 100");
      for (let j = 0; j < i; j++) {
        if (rules.tai[j].rule === entry.rule) problems.push("rules.tai lists " + entry.rule + " twice");
      }
    }
  }
  const pay = rules.payments;
  if (pay === null || typeof pay !== "object") {
    problems.push("rules.payments is missing");
  } else {
    if (!isInt(rules.taiCap) || !isIntArray(pay.pointsByTai, rules.taiCap + 1)) {
      problems.push("rules.payments.pointsByTai must hold taiCap + 1 non-negative integers");
    }
    if (!isIntInRange(pay.discardShooterMultiplier, 0, 1000)) problems.push("rules.payments.discardShooterMultiplier must be an integer from 0 to 1000");
    if (!isIntInRange(pay.selfDrawMultiplier, 0, 1000)) problems.push("rules.payments.selfDrawMultiplier must be an integer from 0 to 1000");
  }
  return problems;
}

interface NamedValue {
  name: string;
  value: unknown;
}

/** The single-number weights, by name. Spelled out field by field so nothing is looked up by string. */
function weightScalars(w: AiWeights): NamedValue[] {
  return [
    { name: "shantenCost", value: w.shantenCost },
    { name: "hopePenalty", value: w.hopePenalty },
    { name: "hopelessPenalty", value: w.hopelessPenalty },
    { name: "valuePerTai", value: w.valuePerTai },
    { name: "flushMinTiles", value: w.flushMinTiles },
    { name: "ukeirePerTile", value: w.ukeirePerTile },
    { name: "ukeireCap", value: w.ukeireCap },
    { name: "dangerScale", value: w.dangerScale },
    { name: "threatStrong", value: w.threatStrong },
    { name: "strongThreatPercent", value: w.strongThreatPercent },
    { name: "threatPerDiscard", value: w.threatPerDiscard },
    { name: "threatDiscardCap", value: w.threatDiscardCap },
    { name: "threatNoTaiPercent", value: w.threatNoTaiPercent },
    { name: "riskValueHonourBonus", value: w.riskValueHonourBonus },
    { name: "riskPerVisibleCopy", value: w.riskPerVisibleCopy },
    { name: "riskFlushSuitPercent", value: w.riskFlushSuitPercent },
    { name: "riskOffFlushPercent", value: w.riskOffFlushPercent },
    { name: "riskOwnDiscardPercent", value: w.riskOwnDiscardPercent },
    { name: "claimMinGain", value: w.claimMinGain },
    { name: "claimThreshold", value: w.claimThreshold },
    { name: "kongThreshold", value: w.kongThreshold },
    { name: "urgencyLate", value: w.urgencyLate },
    { name: "urgencyTenpai", value: w.urgencyTenpai },
    { name: "urgencySecuresTai", value: w.urgencySecuresTai },
  ];
}

/** Problems with the AI config. Empty when it is usable. */
export function aiProblems(ai: AiConfig): string[] {
  const problems: string[] = [];
  if (ai === null || typeof ai !== "object" || ai.weights === null || typeof ai.weights !== "object") {
    problems.push("ai.weights is missing");
    return problems;
  }
  const scalars = weightScalars(ai.weights);
  for (let i = 0; i < scalars.length; i++) {
    if (!isIntInRange(scalars[i].value, 0, 100000)) {
      problems.push("ai.weights." + scalars[i].name + " must be a non-negative integer");
    }
  }
  if (isInt(ai.weights.dangerScale) && ai.weights.dangerScale < 1) problems.push("ai.weights.dangerScale must be at least 1");
  if (!isIntArray(ai.weights.threatByMelds, 5)) problems.push("ai.weights.threatByMelds must hold 5 non-negative integers");
  if (!isIntArray(ai.weights.riskSuitByRank, 9)) problems.push("ai.weights.riskSuitByRank must hold 9 non-negative integers");
  if (!isIntArray(ai.weights.riskHonourByUnseen, 4)) problems.push("ai.weights.riskHonourByUnseen must hold 4 non-negative integers");
  if (!isIntArray(ai.weights.dangerByShanten, -1)) problems.push("ai.weights.dangerByShanten must hold at least one non-negative integer");
  if (!isIntArray(ai.weights.riskByPassAge, -1)) problems.push("ai.weights.riskByPassAge must hold at least one non-negative integer");
  if (!Array.isArray(ai.profiles) || ai.profiles.length === 0) {
    problems.push("ai.profiles must be a non-empty array");
    return problems;
  }
  for (let i = 0; i < ai.profiles.length; i++) {
    const profile = ai.profiles[i];
    const where = "ai.profiles[" + i + "]";
    if (typeof profile.id !== "string" || profile.id.length === 0) problems.push(where + ".id must be a non-empty string");
    if (typeof profile.name !== "string") problems.push(where + ".name must be a string");
    if (!isIntInRange(profile.defence, 0, 100)) problems.push(where + ".defence must be an integer from 0 to 100");
    if (!isIntInRange(profile.speedOverValue, 0, 100)) problems.push(where + ".speedOverValue must be an integer from 0 to 100");
    if (!isIntInRange(profile.claimAppetite, 0, 100)) problems.push(where + ".claimAppetite must be an integer from 0 to 100");
    for (let j = 0; j < i; j++) {
      if (ai.profiles[j].id === profile.id) problems.push("ai.profiles lists " + profile.id + " twice");
    }
  }
  return problems;
}

/** Problems anywhere in a catalog. Empty when it is usable. */
export function catalogProblems(catalog: Catalog): string[] {
  let problems: string[] = [];
  if (!Array.isArray(catalog.rules) || catalog.rules.length === 0) {
    problems.push("catalog.rules must be a non-empty array");
  } else {
    for (let i = 0; i < catalog.rules.length; i++) {
      problems = problems.concat(rulesProblems(catalog.rules[i]));
    }
  }
  problems = problems.concat(aiProblems(catalog.ai));
  return problems;
}

export function findRules(catalog: Catalog, id: string): RulesConfig | null {
  for (let i = 0; i < catalog.rules.length; i++) {
    if (catalog.rules[i].id === id) return catalog.rules[i];
  }
  return null;
}

export function findProfile(catalog: Catalog, id: string): AiProfile | null {
  for (let i = 0; i < catalog.ai.profiles.length; i++) {
    if (catalog.ai.profiles[i].id === id) return catalog.ai.profiles[i];
  }
  return null;
}

/** A copy of the weights, so a running game is not changed by later edits to the catalog. */
export function copyWeights(weights: AiWeights): AiWeights {
  const copy: AiWeights = { ...weights };
  copy.threatByMelds = weights.threatByMelds.slice();
  copy.riskSuitByRank = weights.riskSuitByRank.slice();
  copy.riskHonourByUnseen = weights.riskHonourByUnseen.slice();
  copy.dangerByShanten = weights.dangerByShanten.slice();
  copy.riskByPassAge = weights.riskByPassAge.slice();
  return copy;
}
