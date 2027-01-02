import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createGame } from "../src/core/engine";
import { EVENT_FIELDS } from "../src/core/schema";
import type { SeatConfig } from "../src/core/types";
import { viewFor } from "../src/core/view";
import { defaultCatalog } from "../src/data/catalog";
import { aiPolicy, playGame, scriptPolicy, tsumogiri } from "../src/headless/play";
import { formatEvent, formatIntent, formatTranscript } from "../src/headless/transcript";
import { all, send, start } from "./helpers/driver";
import { JUNK } from "./helpers/fixtures";

const ROOT = resolve(__dirname, "..");
const catalog = defaultCatalog();
const AI_TABLE: SeatConfig[] = [
  { controller: "ai", profile: "balanced" },
  { controller: "ai", profile: "kai" },
  { controller: "ai", profile: "ah-ma" },
  { controller: "ai", profile: "pak-rahim" },
];

function cli(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(resolve(ROOT, "node_modules/.bin/tsx"), ["src/headless/cli.ts", ...args], { cwd: ROOT, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("transcript", () => {
  it("prints one readable entry per event", () => {
    const events = createGame({ rules: "sg-v1", seed: 7, seats: AI_TABLE, maxHands: 1 }, catalog).events;
    const text = formatTranscript(events);
    expect(text).toContain("gameStarted     rules sg-v1, seed 7, seats S0=ai(balanced) S1=ai(kai) S2=ai(ah-ma) S3=ai(pak-rahim)");
    expect(text).toContain("handStarted     hand 0, E round, dealer S0");
    expect(text).toMatch(/S\d discards [A-Z][A-Z0-9], wall \d+/);
    expect(text).toMatch(/S\d draws [A-Z][A-Z0-9] \(front, turn\), wall \d+/);
    expect(text).toContain("gameEnded");
    // Every event starts its own line with its sequence number.
    for (const event of events) expect("\n" + text).toContain("\n" + String(event.seq).padStart(4, " ") + "  " + event.type);
  });

  it("has a line for every event type", () => {
    const seen = new Set<string>();
    const note = (events: { type: string }[]) => events.forEach((event) => seen.add(event.type));
    for (let seed = 1; seed <= 30 && seen.size < EVENT_FIELDS.length - 2; seed++) {
      const events = createGame({ rules: "sg-v1", seed: seed, seats: AI_TABLE, maxHands: 2 }, catalog).events;
      note(events);
      for (const event of events) expect(formatEvent(event).length).toBeGreaterThan(10);
    }
    const d = start({ wall: { hands: JUNK, front: "C9" } });
    send(d, { type: "pass", seat: 0 });
    note(d.events);
    for (const event of d.events) expect(formatEvent(event)).toContain(event.type);
    expect(formatEvent(all(d.events, "intentRejected")[0])).toContain("S0 rejected (notOffered): pass");
    expect([...seen].sort()).toEqual(EVENT_FIELDS.map((entry) => entry.type).sort());
  });

  it("prints hidden tiles as ?? in a seat's view", () => {
    const events = createGame({ rules: "sg-v1", seed: 7, seats: AI_TABLE, maxHands: 1 }, catalog).events;
    const full = formatTranscript(events);
    const seat2 = formatTranscript(viewFor(events, 2));
    expect(full).not.toContain("??");
    expect(seat2).toContain("S0: ?? ?? ??");
    expect(seat2).toMatch(/S0 draws \?\? \(front, turn\)/);
    expect(seat2).toMatch(/S2 draws [A-Z][A-Z0-9] \(front, turn\)/);
  });

  it("shows a request's options by tile face, with the discards gathered", () => {
    const d = start({
      wall: { hands: [JUNK[0], "C1 C2 C4 C5 D2 D5 D8 B2 B5 B8 HE HS HW", "C3 C3 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN", JUNK[3]], front: "C3" },
    });
    send(d, d.events.flatMap((e) => (e.type === "intentRequested" ? e.options : [])).find((o) => o.type === "discard" && o.tileId === 52)!);
    const text = formatTranscript(d.events);
    expect(text).toContain("S0 to answer (turn): discard one of C1 C3 C4 C7 D1 D4 D7 B1 B4 B7 HE HS HW HN");
    expect(text).toContain("S1 to answer (claim) on C3: chow with C1 C2 | chow with C2 C4 | chow with C4 C5 | pass");
    expect(text).toContain("S2 to answer (claim) on C3: pong | pass");
  });

  it("names every kind of intent", () => {
    expect(formatIntent({ type: "discard", seat: 0, tileId: 12 })).toBe("discard #12");
    expect(formatIntent({ type: "chow", seat: 0, tileIds: [3, 9] })).toBe("chow with #3 #9");
    const known = new Map([[3, "C2"], [9, "C4"], [12, "HN"]]);
    expect(formatIntent({ type: "discard", seat: 0, tileId: 12 }, known)).toBe("discard HN");
    expect(formatIntent({ type: "chow", seat: 0, tileIds: [3, 9] }, known)).toBe("chow with C2 C4");
    expect(formatIntent({ type: "kong", seat: 0, kongType: "added", kind: "HZ" })).toBe("kong HZ (added)");
    for (const type of ["pong", "win", "pass", "nextHand"] as const) expect(formatIntent({ type: type, seat: 0 })).toBe(type);
  });
});

describe("play loop", () => {
  it("plays a hand with seat 0 scripted and the rest AI", () => {
    const seats: SeatConfig[] = [{ controller: "scripted" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]];
    const played = playGame({ rules: "sg-v1", seed: 3, seats: seats, maxHands: 1 }, catalog, [tsumogiri, null, null, null]);
    expect(played.events[played.events.length - 1].type).toBe("gameEnded");
    expect(played.intents.every((intent) => intent.seat === 0)).toBe(true);
    expect(played.intents.length).toBeGreaterThan(1);
    // The recorded intents, fed back as a script, give the same game.
    const replay = playGame({ rules: "sg-v1", seed: 3, seats: seats, maxHands: 1 }, catalog, [scriptPolicy(played.intents), null, null, null]);
    expect(replay.events).toEqual(played.events);
  });

  it("stops early when asked to", () => {
    const seats: SeatConfig[] = [{ controller: "human" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]];
    const policy = aiPolicy(catalog.ai.profiles[0]);
    const played = playGame({ rules: "sg-v1", seed: 3, seats: seats }, catalog, [policy, null, null, null], (events) => events.some((e) => e.type === "handEnded"));
    expect(all(played.events, "handEnded").length).toBe(1);
    expect(all(played.events, "gameEnded")).toEqual([]);
  });

  it("says so when a seat has no policy, a script runs out, or a policy cheats", () => {
    const seats: SeatConfig[] = [{ controller: "scripted" }, AI_TABLE[1], AI_TABLE[2], AI_TABLE[3]];
    const config = { rules: "sg-v1", seed: 3, seats: seats, maxHands: 1 };
    expect(() => playGame(config, catalog, [null, null, null, null])).toThrow(/no policy for seat 0/);
    expect(() => playGame(config, catalog, [scriptPolicy([]), null, null, null])).toThrow(/ran out of intents/);
    expect(() => playGame(config, catalog, [() => ({ type: "win", seat: 0 }), null, null, null])).toThrow(/rejected intent/);
  });
});

describe("command line", () => {
  it("plays one AI hand from a seed and prints the transcript, the same every time", () => {
    const a = cli(["--seed", "7"]);
    const b = cli(["--seed", "7"]);
    expect(a.status).toBe(0);
    expect(a.stdout).toBe(b.stdout);
    const expected = formatTranscript(createGame({ rules: "sg-v1", seed: 7, seats: AI_TABLE, maxHands: 1 }, catalog).events);
    expect(a.stdout).toBe(expected + "\n");
  });

  it("plays a full round, with a scripted seat 0, as one seat's view, as JSON", () => {
    const round = cli(["--seed", "11", "--mode", "round", "--seat0", "tsumogiri", "--view", "0", "--json"]);
    expect(round.status).toBe(0);
    const events = round.stdout.trim().split("\n").map((line) => JSON.parse(line));
    expect(events[0]).toMatchObject({ type: "gameStarted", seed: 11 });
    expect(events[0].seats[0]).toEqual({ seat: 0, controller: "scripted", profile: null });
    expect(events[events.length - 1].type).toBe("gameEnded");
    expect(events.filter((e) => e.type === "handEnded" && !e.dealerStays).length).toBe(4);
    // It is seat 0's view: someone else's draw is hidden.
    expect(events.some((e) => e.type === "drew" && e.seat === 1 && e.tile.kind === null)).toBe(true);
    expect(events.some((e) => e.type === "intentRequested" && e.seat === 0)).toBe(true);
  });

  it("plays seat 0 from a file of intents", () => {
    // Record what the tsumogiri seat did, then feed it back as a script.
    const seats: SeatConfig[] = [{ controller: "scripted" }, { controller: "ai", profile: "kai" }, { controller: "ai", profile: "ah-ma" }, { controller: "ai", profile: "pak-rahim" }];
    const played = playGame({ rules: "sg-v1", seed: 19, seats: seats, firstDealer: 0, maxHands: 1 }, catalog, [tsumogiri, null, null, null]);
    const dir = mkdtempSync(join(tmpdir(), "hh-script-"));
    const file = join(dir, "intents.json");
    writeFileSync(file, JSON.stringify(played.intents));
    try {
      const scripted = cli(["--seed", "19", "--seat0", "script:" + file]);
      expect(scripted.status).toBe(0);
      expect(scripted.stdout).toBe(formatTranscript(played.events) + "\n");
      expect(scripted.stdout).toBe(cli(["--seed", "19", "--seat0", "tsumogiri"]).stdout);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("runs a scenario file", () => {
    const run = cli(["--scenario", "tests/scenarios/self-draw-win.json"]);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("S0 WINS (selfDraw) on D1");
    expect(run.stdout).toContain("S0 scores 1 tai: dragonPong 1");
  });

  it("explains itself on bad input", () => {
    const bad = cli(["--mode", "marathon"]);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain("--mode must be hand or round");
    expect(bad.stderr).toContain("Usage: pnpm play");
    expect(cli(["--help"]).stdout).toContain("Usage: pnpm play");
    expect(cli(["--seat0", "ai:nobody"]).status).toBe(2);
  });

  it("refuses a flag it does not know instead of ignoring it", () => {
    // `--sed 7` must not quietly play seed 1.
    const typo = cli(["--sed", "7"]);
    expect(typo.status).toBe(2);
    expect(typo.stdout).toBe("");
    expect(typo.stderr).toContain("Unknown option: --sed");
    expect(cli(["--seed", "seven"]).stderr).toContain("--seed must be a whole number from 0 to 4294967295");
    expect(cli(["--seed", "1.5"]).status).toBe(2);
    expect(cli(["--dealer", "4"]).stderr).toContain("--dealer must be a whole number from 0 to 3");
    expect(cli(["--seed"]).stderr).toContain("Missing value for --seed");
  });

  it("says plainly when a file is missing or is not JSON, with no stack trace", () => {
    const missingScenario = cli(["--scenario", "tests/scenarios/no-such-file.json"]);
    expect(missingScenario.status).toBe(2);
    expect(missingScenario.stderr).toContain("Cannot read scenario file: tests/scenarios/no-such-file.json");
    expect(missingScenario.stderr).not.toMatch(/\n\s+at /);
    const missingScript = cli(["--seat0", "script:no-such-intents.json"]);
    expect(missingScript.status).toBe(2);
    expect(missingScript.stderr).toContain("Cannot read intents file: no-such-intents.json");
    expect(missingScript.stderr).not.toMatch(/\n\s+at /);
    const notJson = cli(["--scenario", "README.md"]);
    expect(notJson.status).toBe(2);
    expect(notJson.stderr).toContain("Not valid JSON (scenario file): README.md");
    const notScenario = cli(["--scenario", "package.json"]);
    expect(notScenario.status).toBe(2);
    expect(notScenario.stderr).toContain("Scenario could not be run");
    expect(notScenario.stderr).not.toMatch(/\n\s+at /);
  });
});
