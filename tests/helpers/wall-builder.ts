// Builds an explicit 148-tile wall from the parts a test cares about: the
// four dealt hands, what comes off the front, and what comes off the back.
// Everything else is filled with the tiles that are left, in table order.

import { KIND_CODES, WALL_SIZE, kindFromCode, orderedWallKinds } from "../../src/core/tiles";
import { dealSeat } from "../../src/core/wall";

export interface WallSpec {
  /** Thirteen tile codes per seat, by seat number. A string is split on spaces. */
  hands: (string | string[])[];
  /** Tiles drawn from the front, in draw order (the dealer's fourteenth first). */
  front?: string | string[];
  /** Tiles drawn from the back, in draw order (the first replacement first). */
  back?: string | string[];
  /** Dealer of the hand. Default 0. */
  dealer?: number;
}

function codes(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  if (typeof value === "string") return value.split(/\s+/).filter((code) => code.length > 0);
  return value;
}

export function buildWall(spec: WallSpec): string[] {
  const dealer = spec.dealer ?? 0;
  const left: number[] = new Array(KIND_CODES.length).fill(0);
  for (const kind of orderedWallKinds()) left[kind]++;
  const wall: (string | null)[] = new Array(WALL_SIZE).fill(null);

  const place = (index: number, code: string): void => {
    const kind = kindFromCode(code);
    if (kind < 0) throw new Error("buildWall: unknown tile code " + code);
    if (left[kind] === 0) throw new Error("buildWall: too many " + code);
    if (wall[index] !== null) throw new Error("buildWall: position " + index + " is used twice");
    left[kind]--;
    wall[index] = code;
  };

  if (spec.hands.length !== 4) throw new Error("buildWall: four hands are needed");
  const positions: number[][] = [[], [], [], []];
  for (let i = 0; i < 52; i++) positions[dealSeat(i, dealer)].push(i);
  for (let seat = 0; seat < 4; seat++) {
    const hand = codes(spec.hands[seat]);
    if (hand.length !== 13) throw new Error("buildWall: seat " + seat + " has " + hand.length + " tiles, expected 13");
    for (let j = 0; j < 13; j++) place(positions[seat][j], hand[j]);
  }
  codes(spec.front).forEach((code, i) => place(52 + i, code));
  codes(spec.back).forEach((code, i) => place(WALL_SIZE - 1 - i, code));

  let next = 0;
  for (let i = 0; i < WALL_SIZE; i++) {
    if (wall[i] !== null) continue;
    while (left[next] === 0) next++;
    left[next]--;
    wall[i] = KIND_CODES[next];
  }
  return wall as string[];
}
