// Golden scenarios: language-neutral JSON files in tests/scenarios/. A
// scenario is a config, an optional explicit wall, and the intents to submit
// in order. It expects an exact event stream and exact final scores.
// The format is in docs/events.md.

import { createGame, submit } from "../core/engine";
import type { Catalog, GameConfig, GameEvent, Intent, SeatConfig } from "../core/types";

export interface ScenarioConfig {
  rules: string;
  seed: number;
  seats: SeatConfig[];
  firstDealer?: number | null;
  maxHands?: number | null;
}

export interface Scenario {
  schema: number;
  name: string;
  description: string;
  config: ScenarioConfig;
  wall: string[] | null;
  intents: Intent[];
  expect: {
    events: GameEvent[];
    scores: number[];
  };
}

export interface ScenarioRun {
  events: GameEvent[];
  scores: number[];
}

/** Runs a scenario's config, wall and intents. Does not look at `expect`. */
export function runScenario(scenario: Scenario, catalog: Catalog): ScenarioRun {
  const config: GameConfig = {
    rules: scenario.config.rules,
    seed: scenario.config.seed,
    seats: scenario.config.seats,
    firstDealer: scenario.config.firstDealer,
    maxHands: scenario.config.maxHands,
    wall: scenario.wall,
  };
  const game = createGame(config, catalog);
  const events = game.events.slice();
  for (let i = 0; i < scenario.intents.length; i++) {
    const out = submit(game.state, scenario.intents[i]);
    for (let j = 0; j < out.length; j++) events.push(out[j]);
  }
  return { events: events, scores: scoresFrom(events) };
}

/** The running totals after the last event: read from the stream, as a client would. */
export function scoresFrom(events: GameEvent[]): number[] {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type === "scored" || event.type === "gameEnded") return event.scores.slice();
  }
  return [0, 0, 0, 0];
}
