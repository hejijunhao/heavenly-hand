// A small driver for tests and for the scenario recorder: start a game,
// answer requests by describing them ("seat 1 discards C5", "seat 2 pongs"),
// and keep every event and every intent that was sent.

import { createGame, pendingOptions, pendingSeats, submit } from "../../src/core/engine";
import type {
  Catalog,
  GameConfig,
  GameEvent,
  GameState,
  Intent,
  SeatConfig,
} from "../../src/core/types";
import { defaultCatalog } from "../../src/data/catalog";
import { tsumogiri } from "../../src/headless/play";
import { buildWall } from "./wall-builder";
import type { WallSpec } from "./wall-builder";

export interface Driver {
  state: GameState;
  catalog: Catalog;
  config: GameConfig;
  /** Every event so far, in order. */
  events: GameEvent[];
  /** Every intent submitted so far, in order. */
  intents: Intent[];
  /** Kind code by tile id, for the current hand. */
  kinds: Map<number, string>;
}

export const SCRIPTED: SeatConfig[] = [
  { controller: "scripted" },
  { controller: "scripted" },
  { controller: "scripted" },
  { controller: "scripted" },
];

export interface StartOptions {
  seed?: number;
  seats?: SeatConfig[];
  firstDealer?: number;
  maxHands?: number | null;
  wall?: WallSpec | string[] | null;
  catalog?: Catalog;
}

function noteKinds(driver: Driver, events: GameEvent[]): void {
  const note = (tile: { id: number; kind: string | null }): void => {
    if (tile.kind !== null) driver.kinds.set(tile.id, tile.kind);
  };
  for (const event of events) {
    if (event.type === "handStarted") driver.kinds.clear();
    if (event.type === "dealt") event.hands.forEach((hand) => hand.forEach(note));
    if (event.type === "drew") note(event.tile);
  }
}

export function start(options: StartOptions = {}): Driver {
  const catalog = options.catalog ?? defaultCatalog();
  let wall: string[] | null = null;
  if (Array.isArray(options.wall)) wall = options.wall;
  else if (options.wall !== undefined && options.wall !== null) {
    wall = buildWall({ ...options.wall, dealer: options.wall.dealer ?? options.firstDealer ?? 0 });
  }
  const config: GameConfig = {
    rules: "sg-v1",
    seed: options.seed ?? 1,
    seats: options.seats ?? SCRIPTED,
    firstDealer: options.firstDealer ?? 0,
    maxHands: options.maxHands === undefined ? 1 : options.maxHands,
    wall: wall,
  };
  const game = createGame(config, catalog);
  const driver: Driver = {
    state: game.state,
    catalog: catalog,
    config: config,
    events: game.events.slice(),
    intents: [],
    kinds: new Map(),
  };
  noteKinds(driver, game.events);
  return driver;
}

/** Submits an intent as it is and returns the events it produced. */
export function send(driver: Driver, intent: Intent): GameEvent[] {
  const out = submit(driver.state, intent);
  driver.intents.push(intent);
  for (const event of out) driver.events.push(event);
  noteKinds(driver, out);
  return out;
}

/** The options open for a seat. Throws when the seat is not being asked. */
export function options(driver: Driver, seat: number): Intent[] {
  const open = pendingOptions(driver.state, seat);
  if (open === null) throw new Error("seat " + seat + " is not being asked for anything");
  return open;
}

export function isAsked(driver: Driver, seat: number): boolean {
  return pendingOptions(driver.state, seat) !== null;
}

/** The option types open for a seat, in order, without repeats. */
export function optionTypes(driver: Driver, seat: number): string[] {
  const types: string[] = [];
  for (const option of options(driver, seat)) {
    if (!types.includes(option.type)) types.push(option.type);
  }
  return types;
}

/** Seat discards a tile of the given kind (the lowest id of that kind). */
export function discard(driver: Driver, seat: number, code: string): GameEvent[] {
  for (const option of options(driver, seat)) {
    if (option.type === "discard" && driver.kinds.get(option.tileId) === code) return send(driver, option);
  }
  throw new Error("seat " + seat + " cannot discard " + code);
}

/** Seat answers with the first open option of a type. `kongCode` narrows a kong to one kind. */
export function answer(driver: Driver, seat: number, type: Intent["type"], kongCode?: string): GameEvent[] {
  for (const option of options(driver, seat)) {
    if (option.type !== type) continue;
    if (option.type === "kong" && kongCode !== undefined && option.kind !== kongCode) continue;
    return send(driver, option);
  }
  throw new Error("seat " + seat + " has no option " + type);
}

/** Seat chows using the two named tiles from its hand, for example chow(d, 1, "C2", "C3"). */
export function chow(driver: Driver, seat: number, lowCode: string, highCode: string): GameEvent[] {
  for (const option of options(driver, seat)) {
    if (option.type !== "chow") continue;
    if (driver.kinds.get(option.tileIds[0]) === lowCode && driver.kinds.get(option.tileIds[1]) === highCode) {
      return send(driver, option);
    }
  }
  throw new Error("seat " + seat + " cannot chow with " + lowCode + " " + highCode);
}

/** Every seat that is being asked passes. */
export function passAll(driver: Driver): void {
  for (let seat = 0; seat < 4; seat++) {
    if (isAsked(driver, seat) && optionTypes(driver, seat).includes("pass")) answer(driver, seat, "pass");
  }
}

/** The last event of a type, or undefined. */
export function last<T extends GameEvent["type"]>(driver: Driver, type: T): Extract<GameEvent, { type: T }> | undefined {
  for (let i = driver.events.length - 1; i >= 0; i--) {
    const event = driver.events[i];
    if (event.type === type) return event as Extract<GameEvent, { type: T }>;
  }
  return undefined;
}

/** All events of a type. */
export function all<T extends GameEvent["type"]>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((event) => event.type === type) as Extract<GameEvent, { type: T }>[];
}

/**
 * Answers every open request with the tsumogiri policy (never claim, never
 * win, throw the drawn tile) until `until` is true or nothing is being asked.
 */
export function tsumogiriUntil(driver: Driver, until: (driver: Driver) => boolean): void {
  for (let guard = 0; guard < 10000; guard++) {
    if (until(driver)) return;
    const seats = pendingSeats(driver.state);
    if (seats.length === 0) return;
    const seat = seats[0];
    send(driver, tsumogiri(driver.state, seat, options(driver, seat), driver.events));
  }
  throw new Error("tsumogiriUntil: no end");
}
