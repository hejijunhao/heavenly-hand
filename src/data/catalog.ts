// Loads the JSON in config/ into the catalog that core is handed. Core never
// reads a file itself; a port loads the same JSON its own way.

import aiJson from "../../config/ai.json";
import sgV1 from "../../config/rules/sg-v1.json";
import type { AiConfig, Catalog, RulesConfig } from "../core/types";

export const DEFAULT_RULES_ID = "sg-v1";

/** The three v1 opponents, by seat around the player: right, across, left. */
export const DEFAULT_OPPONENTS: string[] = ["kai", "ah-ma", "pak-rahim"];

export function defaultCatalog(): Catalog {
  const ai: AiConfig = { weights: aiJson.weights, profiles: aiJson.profiles };
  const rules: RulesConfig[] = [sgV1];
  // A deep copy, so a caller can change its catalog without touching the imported JSON.
  return JSON.parse(JSON.stringify({ rules: rules, ai: ai })) as Catalog;
}
