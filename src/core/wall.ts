// Building the wall for a hand.

import { handSeed, rngCreate, shuffleInPlace } from "./rng";
import { KIND_COUNT, WALL_SIZE, idiv, kindCode, kindFromCode, orderedWallKinds } from "./tiles";

/**
 * The shuffled wall for one hand: 148 kind indices, where the index is the
 * tile id. Draws come off the front from index 0 and off the back from 147.
 */
export function shuffledWall(gameSeed: number, hand: number): number[] {
  const kinds = orderedWallKinds();
  shuffleInPlace(kinds, rngCreate(handSeed(gameSeed, hand)));
  return kinds;
}

/**
 * Checks an explicit wall. Returns a list of problems, empty when the wall is
 * exactly the 148-tile set.
 */
export function wallProblems(codes: string[]): string[] {
  const problems: string[] = [];
  if (codes.length !== WALL_SIZE) {
    problems.push("wall has " + codes.length + " tiles, expected " + WALL_SIZE);
  }
  const expected: number[] = [];
  const found: number[] = [];
  for (let k = 0; k < KIND_COUNT; k++) {
    expected.push(0);
    found.push(0);
  }
  const ordered = orderedWallKinds();
  for (let i = 0; i < ordered.length; i++) expected[ordered[i]]++;
  for (let i = 0; i < codes.length; i++) {
    const kind = kindFromCode(codes[i]);
    if (kind < 0) {
      problems.push("unknown tile code at " + i + ": " + String(codes[i]));
    } else {
      found[kind]++;
    }
  }
  for (let k = 0; k < KIND_COUNT; k++) {
    if (found[k] !== expected[k]) {
      problems.push(kindCode(k) + " appears " + found[k] + " times, expected " + expected[k]);
    }
  }
  return problems;
}

/** Converts a checked explicit wall to kind indices. */
export function wallFromCodes(codes: string[]): number[] {
  const kinds: number[] = [];
  for (let i = 0; i < codes.length; i++) kinds.push(kindFromCode(codes[i]));
  return kinds;
}

/**
 * Where the deal puts each of the first 52 tiles: three passes of four tiles
 * starting with the dealer, then one tile each. Returns the seat for wall
 * index `i`, for i from 0 to 51.
 */
export function dealSeat(index: number, dealer: number): number {
  if (index < 48) return (dealer + (idiv(index, 4) % 4)) % 4;
  return (dealer + (index - 48)) % 4;
}
