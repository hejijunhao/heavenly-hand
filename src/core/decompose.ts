// Win decomposition: every way to split a concealed hand into sets and a pair.

import { PLAYING_KINDS, SUITED_KINDS, rankOf } from "./tiles";

/** A set found in the concealed tiles. For a chow, `kind` is its lowest tile. */
export interface SetShape {
  type: "chow" | "pong";
  kind: number;
}

export interface Decomposition {
  sets: SetShape[];
  /** Kind of the pair. */
  pair: number;
}

/**
 * All decompositions of `counts` (a count per playing kind) into exactly
 * `setsNeeded` sets plus one pair. The input is not changed.
 *
 * The order of the result is fixed and part of the contract, because the
 * scorer breaks ties by taking the first: pair kinds ascending; within a pair,
 * sets are taken from the lowest kind up, and at any kind a pong is tried
 * before a chow.
 */
export function decompose(counts: number[], setsNeeded: number): Decomposition[] {
  const results: Decomposition[] = [];
  let total = 0;
  for (let k = 0; k < PLAYING_KINDS; k++) total += counts[k];
  if (total !== setsNeeded * 3 + 2) return results;

  const work = counts.slice();
  const sets: SetShape[] = [];
  for (let pair = 0; pair < PLAYING_KINDS; pair++) {
    if (work[pair] < 2) continue;
    work[pair] -= 2;
    extractSets(work, 0, true, setsNeeded, sets, pair, results);
    work[pair] += 2;
  }
  return results;
}

/** True when `counts` has at least one decomposition. */
export function isCompleteShape(counts: number[], setsNeeded: number): boolean {
  return decompose(counts, setsNeeded).length > 0;
}

function extractSets(
  work: number[],
  start: number,
  pongAllowed: boolean,
  setsLeft: number,
  sets: SetShape[],
  pair: number,
  results: Decomposition[],
): void {
  let k = start;
  while (k < PLAYING_KINDS && work[k] === 0) {
    k++;
    pongAllowed = true;
  }
  if (k >= PLAYING_KINDS) {
    if (setsLeft === 0) results.push({ sets: sets.slice(), pair: pair });
    return;
  }
  if (setsLeft === 0) return;

  // Every tile of the lowest remaining kind must be used by a set that starts
  // here. A pong is only tried before any chow at this kind, so the same
  // multiset of sets is never produced twice.
  if (pongAllowed && work[k] >= 3) {
    work[k] -= 3;
    sets.push({ type: "pong", kind: k });
    extractSets(work, k, true, setsLeft - 1, sets, pair, results);
    sets.pop();
    work[k] += 3;
  }
  if (k < SUITED_KINDS && rankOf(k) <= 6 && work[k + 1] > 0 && work[k + 2] > 0) {
    work[k] -= 1;
    work[k + 1] -= 1;
    work[k + 2] -= 1;
    sets.push({ type: "chow", kind: k });
    extractSets(work, k, false, setsLeft - 1, sets, pair, results);
    sets.pop();
    work[k] += 1;
    work[k + 1] += 1;
    work[k + 2] += 1;
  }
}
