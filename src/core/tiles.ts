// The 46 tile kinds and the 148-tile set.
//
// A kind is an integer index into KIND_CODES ("table order"). Table order is
// part of the contract: the unshuffled wall, every tie-break and every
// canonical sort is defined in terms of it. See docs/events.md.

export const KIND_CODES: string[] = [
  "C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", // 0..8   Characters
  "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", // 9..17  Dots
  "B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9", // 18..26 Bamboo
  "HE", "HS", "HW", "HN", //                               27..30 Winds
  "HZ", "HF", "HB", //                                     31..33 Dragons
  "F1", "F2", "F3", "F4", //                               34..37 Flowers
  "S1", "S2", "S3", "S4", //                               38..41 Seasons
  "AC", "AM", "AR", "AP", //                               42..45 Animals
];

export const KIND_COUNT = 46;
export const PLAYING_KINDS = 34;
export const SUITED_KINDS = 27;
export const COPIES_PER_PLAYING_KIND = 4;
export const WALL_SIZE = 148;
export const HAND_SIZE = 13;

export const FIRST_WIND = 27;
export const FIRST_DRAGON = 31;
export const FIRST_FLOWER = 34;
export const FIRST_SEASON = 38;
export const FIRST_ANIMAL = 42;

export const WIND_CODES: string[] = ["E", "S", "W", "N"];

export function kindCode(kind: number): string {
  return KIND_CODES[kind];
}

/** Kind index for a code, or -1 when the code is not a tile kind. */
export function kindFromCode(code: string): number {
  for (let k = 0; k < KIND_COUNT; k++) {
    if (KIND_CODES[k] === code) return k;
  }
  return -1;
}

export function isSuited(kind: number): boolean {
  return kind >= 0 && kind < SUITED_KINDS;
}

export function isHonour(kind: number): boolean {
  return kind >= FIRST_WIND && kind < FIRST_FLOWER;
}

export function isWind(kind: number): boolean {
  return kind >= FIRST_WIND && kind < FIRST_DRAGON;
}

export function isDragon(kind: number): boolean {
  return kind >= FIRST_DRAGON && kind < FIRST_FLOWER;
}

export function isBonus(kind: number): boolean {
  return kind >= FIRST_FLOWER && kind < KIND_COUNT;
}

export function isFlowerOrSeason(kind: number): boolean {
  return kind >= FIRST_FLOWER && kind < FIRST_ANIMAL;
}

export function isAnimal(kind: number): boolean {
  return kind >= FIRST_ANIMAL && kind < KIND_COUNT;
}

/** Suit 0 (characters), 1 (dots) or 2 (bamboo). Only meaningful for suited kinds. */
export function suitOf(kind: number): number {
  return idiv(kind, 9);
}

/** Rank 0 to 8 (tile number minus one). Only meaningful for suited kinds. */
export function rankOf(kind: number): number {
  return kind % 9;
}

/** The wind (0 East to 3 North) that a flower or season belongs to. */
export function bonusWind(kind: number): number {
  return (kind - FIRST_FLOWER) % 4;
}

/**
 * Integer division that truncates toward zero, as C# `/` does on ints.
 * All division in core goes through here so a port cannot drift.
 */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Seat wind index: 0 East, 1 South, 2 West, 3 North. */
export function windOfSeat(seat: number, dealer: number): number {
  return (seat - dealer + 4) % 4;
}

/** The 148 kinds in table order: four of each playing kind, then one of each bonus kind. */
export function orderedWallKinds(): number[] {
  const kinds: number[] = [];
  for (let k = 0; k < PLAYING_KINDS; k++) {
    for (let c = 0; c < COPIES_PER_PLAYING_KIND; c++) kinds.push(k);
  }
  for (let k = PLAYING_KINDS; k < KIND_COUNT; k++) kinds.push(k);
  return kinds;
}

/** A zeroed count array over the 34 playing kinds. */
export function emptyCounts(): number[] {
  const counts: number[] = [];
  for (let k = 0; k < PLAYING_KINDS; k++) counts.push(0);
  return counts;
}
