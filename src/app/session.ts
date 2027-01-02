// The game session: the one place in the client that holds core's state and
// calls core. Everything downstream is handed seat 0's view of the events.
//
// A normal game seats the player against three AI seats that core plays
// itself. A scene (config/scenes.json) is an explicit wall with a short
// script, like a golden scenario; there the opponents are seats core does not
// play, and this session answers for them with the script first and the AI's
// suggestion after, so a scene stays exact however the AI is tuned.

import { createGame, findProfile, isGameOver, pendingOptions, pendingSeats, submit, suggestIntent, viewFor } from "../core/index";
import type { AiProfile, Catalog, GameConfig, GameEvent, GameState, Intent, SeatConfig } from "../core/index";
import { PLAYER } from "../table/model";

export interface SceneData {
  id: string;
  description: string;
  seed: number;
  firstDealer: number;
  /** 148 kind codes, or null for a shuffled wall. */
  wall: string[] | null;
  /** Intents played before the player is handed control. */
  intents: Intent[];
}

export interface SessionOptions {
  seed: number;
  catalog: Catalog;
  /** AI profile ids for seats 1, 2 and 3. */
  opponents: string[];
  /** Profile used for suggestions to the player. */
  hintProfile: string;
  scene: SceneData | null;
}

export interface Session {
  seed: number;
  scene: string | null;
  /** Starts the game and returns the first events, as seat 0 sees them. */
  start(): GameEvent[];
  /** Sends one of the open request's options. Returns what followed, as seat 0 sees it. */
  send(intent: Intent): GameEvent[];
  /** What the hint AI would answer to the open request, or null. */
  suggest(): Intent | null;
  /** The options open for the player, or null. */
  options(): Intent[] | null;
  over(): boolean;
  /** Core's state, for the debug API only. */
  state(): GameState | null;
}

function sameIntent(a: Intent, b: Intent): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createSession(options: SessionOptions): Session {
  const scripted = options.scene !== null && options.scene.wall !== null;
  const profiles: (AiProfile | null)[] = [findProfile(options.catalog, options.hintProfile)];
  for (const id of options.opponents) profiles.push(findProfile(options.catalog, id));
  for (let seat = 0; seat < 4; seat++) {
    if (profiles[seat] === null || profiles[seat] === undefined) throw new Error("session: no AI profile for seat " + seat);
  }

  const seats: SeatConfig[] = [{ controller: "human" }];
  for (const id of options.opponents) {
    seats.push(scripted ? { controller: "scripted" } : { controller: "ai", profile: id });
  }
  const config: GameConfig = {
    rules: "sg-v1",
    seed: options.scene !== null ? options.scene.seed : options.seed,
    seats: seats,
    firstDealer: options.scene !== null ? options.scene.firstDealer : 0,
    maxHands: null,
    wall: options.scene !== null ? options.scene.wall : null,
  };
  const script: Intent[] = options.scene !== null ? options.scene.intents.slice() : [];
  let state: GameState | null = null;

  /** Plays the script, then the opponents, until only the player is left to answer. */
  const settle = function (out: GameEvent[]): void {
    const game = state as GameState;
    for (let guard = 0; guard < 100000; guard++) {
      const pending = pendingSeats(game);
      if (pending.length === 0) return;
      let intent: Intent | null = null;
      if (script.length > 0 && pending.includes(script[0].seat)) {
        intent = script.shift() as Intent;
      } else {
        for (const seat of pending) {
          if (seat === PLAYER) continue;
          intent = suggestIntent(game, seat, profiles[seat] as AiProfile);
          break;
        }
      }
      if (intent === null) return;
      for (const event of submit(game, intent)) out.push(event);
    }
    throw new Error("session: the game did not settle");
  };

  return {
    seed: config.seed,
    scene: options.scene !== null ? options.scene.id : null,
    start: function (): GameEvent[] {
      const game = createGame(config, options.catalog);
      state = game.state;
      const out = game.events.slice();
      settle(out);
      return viewFor(out, PLAYER);
    },
    send: function (intent: Intent): GameEvent[] {
      if (state === null) return [];
      const out = submit(state, intent);
      settle(out);
      return viewFor(out, PLAYER);
    },
    suggest: function (): Intent | null {
      if (state === null) return null;
      const open = pendingOptions(state, PLAYER);
      if (open === null) return null;
      const choice = suggestIntent(state, PLAYER, profiles[0] as AiProfile);
      if (choice === null) return null;
      // Hand back the option object itself, as a client must.
      for (const option of open) if (sameIntent(option, choice)) return option;
      return null;
    },
    options: function (): Intent[] | null {
      return state === null ? null : pendingOptions(state, PLAYER);
    },
    over: function (): boolean {
      return state !== null && isGameOver(state);
    },
    state: function (): GameState | null {
      return state;
    },
  };
}
