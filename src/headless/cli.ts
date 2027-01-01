// Headless play from the command line.
//
//   pnpm play --seed 7                       one hand, four AI seats, full transcript
//   pnpm play --seed 7 --mode round          a full round
//   pnpm play --seed 7 --seat0 tsumogiri     seat 0 answered by the simplest legal player
//   pnpm play --seed 7 --seat0 auto:kai      seat 0 asked like a human, answered by an AI profile
//   pnpm play --seed 7 --seat0 script:my-intents.json
//   pnpm play --scenario tests/scenarios/self-draw-win.json
//   pnpm play --seed 7 --view 0              what seat 0 is allowed to see
//   pnpm play --seed 7 --json                the raw event stream

import { readFileSync } from "node:fs";
import { findProfile } from "../core/config";
import type { GameConfig, GameEvent, Intent, SeatConfig } from "../core/types";
import { viewFor } from "../core/view";
import { DEFAULT_OPPONENTS, DEFAULT_RULES_ID, defaultCatalog } from "../data/catalog";
import { aiPolicy, playGame, scriptPolicy, tsumogiri } from "./play";
import type { Policy } from "./play";
import { runScenario } from "./scenario";
import type { Scenario } from "./scenario";
import { formatTranscript } from "./transcript";

const USAGE = `Usage: pnpm play [options]
  --seed <n>            game seed, 0 to 4294967295 (default 1)
  --mode hand|round     play one hand or a full round (default hand)
  --seat0 <who>         ai[:profile] | auto:<profile> | tsumogiri | script:<intents.json>  (default ai:balanced)
  --opponents <a,b,c>   AI profiles for seats 1, 2, 3 (default ${DEFAULT_OPPONENTS.join(",")})
  --dealer <seat>       first dealer, 0 to 3 (default 0)
  --view <seat|full>    print one seat's view of the stream (default full)
  --scenario <file>     run a golden scenario file instead
  --json                print events as JSON lines instead of a transcript
  --help`;

function fail(message: string): never {
  process.stderr.write(message + "\n\n" + USAGE + "\n");
  process.exit(2);
}

const VALUE_FLAGS = ["seed", "mode", "seat0", "opponents", "dealer", "view", "scenario"];
const SWITCH_FLAGS = ["json", "help"];

function parseArgs(argv: string[]): Map<string, string> {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) fail("Unexpected argument: " + arg);
    const key = arg.slice(2);
    // A mistyped flag must not be ignored: `--sed 7` would quietly play seed 1.
    if (!VALUE_FLAGS.includes(key) && !SWITCH_FLAGS.includes(key)) fail("Unknown option: " + arg);
    if (SWITCH_FLAGS.includes(key)) {
      args.set(key, "true");
    } else {
      if (i + 1 >= argv.length) fail("Missing value for --" + key);
      args.set(key, argv[++i]);
    }
  }
  return args;
}

/** Reads and parses a JSON file, or stops with a plain message. */
function readJson(path: string, what: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    fail("Cannot read " + what + ": " + path);
  }
  try {
    return JSON.parse(text);
  } catch {
    fail("Not valid JSON (" + what + "): " + path);
  }
}

/** A flag that must be a whole number in a range. */
function intArg(args: Map<string, string>, key: string, fallback: number, min: number, max: number): number {
  const raw = args.get(key);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isInteger(value) || value < min || value > max) {
    fail("--" + key + " must be a whole number from " + min + " to " + max);
  }
  return value;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.has("help")) {
    process.stdout.write(USAGE + "\n");
    return;
  }
  const catalog = defaultCatalog();
  let events: GameEvent[];

  const scenarioPath = args.get("scenario");
  if (scenarioPath !== undefined) {
    const scenario = readJson(scenarioPath, "scenario file") as Scenario;
    try {
      events = runScenario(scenario, catalog).events;
    } catch (error) {
      fail("Scenario could not be run: " + (error instanceof Error ? error.message : String(error)));
    }
  } else {
    const seed = intArg(args, "seed", 1, 0, 4294967295);
    const mode = args.get("mode") ?? "hand";
    if (mode !== "hand" && mode !== "round") fail("--mode must be hand or round");
    const dealer = intArg(args, "dealer", 0, 0, 3);
    const opponents = (args.get("opponents") ?? DEFAULT_OPPONENTS.join(",")).split(",");
    if (opponents.length !== 3) fail("--opponents needs three profile ids");

    const seat0 = args.get("seat0") ?? "ai:balanced";
    let seat0Config: SeatConfig;
    let policy: Policy | null = null;
    if (seat0 === "ai" || seat0.startsWith("ai:")) {
      seat0Config = { controller: "ai", profile: seat0 === "ai" ? "balanced" : seat0.slice(3) };
    } else if (seat0.startsWith("auto:")) {
      const profile = findProfile(catalog, seat0.slice(5));
      if (profile === null) fail("Unknown AI profile: " + seat0.slice(5));
      seat0Config = { controller: "human", profile: null };
      policy = aiPolicy(profile);
    } else if (seat0 === "tsumogiri") {
      seat0Config = { controller: "scripted", profile: null };
      policy = tsumogiri;
    } else if (seat0.startsWith("script:")) {
      const intents = readJson(seat0.slice(7), "intents file") as Intent[];
      if (!Array.isArray(intents)) fail("The intents file must hold a JSON array of intents: " + seat0.slice(7));
      seat0Config = { controller: "scripted", profile: null };
      policy = scriptPolicy(intents);
    } else {
      fail("Unknown --seat0 value: " + seat0);
    }

    const config: GameConfig = {
      rules: DEFAULT_RULES_ID,
      seed: seed,
      seats: [
        seat0Config,
        { controller: "ai", profile: opponents[0] },
        { controller: "ai", profile: opponents[1] },
        { controller: "ai", profile: opponents[2] },
      ],
      firstDealer: dealer,
      maxHands: mode === "hand" ? 1 : null,
    };
    try {
      events = playGame(config, catalog, [policy, null, null, null]).events;
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  }

  const view = args.get("view") ?? "full";
  if (view !== "full") {
    const seat = Number(view);
    if (!Number.isInteger(seat) || seat < 0 || seat > 3) fail("--view must be full or a seat from 0 to 3");
    events = viewFor(events, seat);
  }
  if (args.has("json")) {
    process.stdout.write(events.map((event) => JSON.stringify(event)).join("\n") + "\n");
  } else {
    process.stdout.write(formatTranscript(events) + "\n");
  }
}

main();
