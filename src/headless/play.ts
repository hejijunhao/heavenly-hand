// Drives a game to the end without a screen. Seats that core does not play
// are answered by a policy: a function from the open request to one of its
// options.

import { createGame, isGameOver, pendingOptions, pendingSeats, submit, suggestIntent } from "../core/engine";
import type { AiProfile, Catalog, GameConfig, GameEvent, GameState, Intent } from "../core/types";

/** Picks one of `options` for `seat`. `events` is everything emitted so far. */
export type Policy = (state: GameState, seat: number, options: Intent[], events: GameEvent[]) => Intent;

/**
 * Tsumogiri: never claims, never declares, throws away the tile it just drew
 * (or its last tile after a claim). The simplest legal player.
 */
export const tsumogiri: Policy = (_state, seat, options, events) => {
  const pass = options.find((o) => o.type === "pass" || o.type === "nextHand");
  if (pass !== undefined) return pass;
  let drawnId = -1;
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event.type === "drew" && event.seat === seat) {
      drawnId = event.tile.id;
      break;
    }
    if (event.type === "discarded" || event.type === "handStarted") break;
  }
  const discards = options.filter((o) => o.type === "discard");
  const drawn = discards.find((o) => o.type === "discard" && o.tileId === drawnId);
  return drawn !== undefined ? drawn : discards[discards.length - 1];
};

/** Plays the seat the way an AI with this profile would. */
export function aiPolicy(profile: AiProfile): Policy {
  return (state, seat) => {
    const intent = suggestIntent(state, seat, profile);
    if (intent === null) throw new Error("aiPolicy: nothing is open for seat " + seat);
    return intent;
  };
}

/** Answers from a fixed list, in order. Throws when the list runs out. */
export function scriptPolicy(intents: Intent[]): Policy {
  let next = 0;
  return () => {
    if (next >= intents.length) throw new Error("scriptPolicy: the script ran out of intents");
    return intents[next++];
  };
}

export interface PlayResult {
  state: GameState;
  events: GameEvent[];
  /** Every intent that was submitted, in order. */
  intents: Intent[];
}

/**
 * Plays a game until it is over or `stop` says so. `policies` is indexed by
 * seat; AI seats need none.
 */
export function playGame(
  config: GameConfig,
  catalog: Catalog,
  policies: (Policy | null)[],
  stop?: (events: GameEvent[]) => boolean,
): PlayResult {
  const game = createGame(config, catalog);
  const events = game.events.slice();
  const intents: Intent[] = [];
  // Far more than any real game needs; a guard against a stuck loop.
  for (let guard = 0; guard < 100000; guard++) {
    if (isGameOver(game.state) || (stop !== undefined && stop(events))) {
      return { state: game.state, events: events, intents: intents };
    }
    const seats = pendingSeats(game.state);
    if (seats.length === 0) throw new Error("playGame: the game is not over but no seat is being asked");
    const seat = seats[0];
    const policy = policies[seat];
    if (policy === null || policy === undefined) throw new Error("playGame: no policy for seat " + seat);
    const options = pendingOptions(game.state, seat) as Intent[];
    const intent = policy(game.state, seat, options, events);
    intents.push(intent);
    const out = submit(game.state, intent);
    for (let i = 0; i < out.length; i++) events.push(out[i]);
    if (out.length === 1 && out[0].type === "intentRejected") {
      throw new Error("playGame: seat " + seat + " sent a rejected intent (" + out[0].reason + ")");
    }
  }
  throw new Error("playGame: no end after 100000 intents");
}
