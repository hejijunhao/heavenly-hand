// Streams for the client tests: what seat 0 is shown, from the golden
// scenarios and from seeded games played through the app's own session.

import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { viewFor } from "../../src/core/index";
import type { GameEvent, Intent } from "../../src/core/index";
import { createSession } from "../../src/app/session";
import type { SceneData, Session } from "../../src/app/session";
import { defaultCatalog } from "../../src/data/catalog";
import type { Scenario } from "../../src/headless/scenario";

const SCENARIO_DIR = resolve(__dirname, "../scenarios");

export interface NamedStream {
  name: string;
  /** Seat 0's view. */
  view: GameEvent[];
  /** The full stream, when there is one to compare against. */
  full: GameEvent[] | null;
  scores: number[] | null;
}

export function scenarioStreams(): NamedStream[] {
  const out: NamedStream[] = [];
  for (const file of readdirSync(SCENARIO_DIR).filter((name) => name.endsWith(".json")).sort()) {
    const scenario = JSON.parse(readFileSync(join(SCENARIO_DIR, file), "utf8")) as Scenario;
    out.push({ name: scenario.name, view: viewFor(scenario.expect.events, 0), full: scenario.expect.events, scores: scenario.expect.scores });
  }
  return out;
}

export function newSession(seed: number, scene: SceneData | null = null): Session {
  return createSession({ seed: seed, catalog: defaultCatalog(), opponents: ["kai", "ah-ma", "pak-rahim"], hintProfile: "balanced", scene: scene });
}

export interface PlayedGame {
  view: GameEvent[];
  /** The intents the player sent, in order. */
  sent: Intent[];
  finished: boolean;
}

/**
 * Plays a session with the hint AI answering for the player, the way
 * window.__hh.step() does. Stops after `maxHands` hands or when the game ends.
 */
export function playSession(session: Session, maxHands: number): PlayedGame {
  const view = session.start();
  const sent: Intent[] = [];
  let hands = 0;
  for (let guard = 0; guard < 100000; guard++) {
    if (session.over()) return { view: view, sent: sent, finished: true };
    const intent = session.suggest();
    if (intent === null) throw new Error("playSession: nothing to answer and the game is not over");
    if (intent.type === "nextHand") {
      hands++;
      if (hands >= maxHands) return { view: view, sent: sent, finished: false };
    }
    sent.push(intent);
    for (const event of session.send(intent)) view.push(event);
  }
  throw new Error("playSession: no end");
}

export function seededStream(seed: number, maxHands: number): NamedStream {
  const game = playSession(newSession(seed), maxHands);
  return { name: "seed " + seed, view: game.view, full: null, scores: null };
}
