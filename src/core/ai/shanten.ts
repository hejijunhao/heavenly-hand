// Shanten: how many tiles a hand is away from ready. -1 is a complete hand,
// 0 is ready (one tile short), 1 is one exchange from ready, and so on.
//
// The standard count works one suit at a time. For each suit it finds, for
// every number of complete sets and with or without a pair kept as the head,
// the most partial sets (pairs and two-tile runs) that fit. Those small
// tables are cached by the suit's tile counts and then combined.

import { FIRST_WIND, PLAYING_KINDS, SUITED_KINDS } from "../tiles";

/** Sets 0 to 4, times head 0 or 1. Index is sets * 2 + head. */
const TABLE_SIZE = 10;

const CACHE_LIMIT = 60000;

// Lookup tables only: read and written by key, never iterated.
const suitTables: Map<number, number[]> = new Map();
const honourTables: Map<number, number[]> = new Map();

function blankTable(): number[] {
  const table: number[] = [];
  for (let i = 0; i < TABLE_SIZE; i++) table.push(-1);
  return table;
}

/**
 * Fills `best` for one group of tiles. At each rank the tiles are used up by
 * a pong, a run, a pair (as head or as a partial), a two-tile run, or are
 * left as floaters, and the scan moves on.
 */
function scanGroup(
  c: number[],
  i: number,
  len: number,
  runs: boolean,
  sets: number,
  partials: number,
  head: number,
  best: number[],
): void {
  while (i < len && c[i] === 0) i++;
  if (i >= len) {
    if (sets <= 4) {
      const index = sets * 2 + head;
      if (partials > best[index]) best[index] = partials;
    }
    return;
  }
  if (c[i] >= 3) {
    c[i] -= 3;
    scanGroup(c, i, len, runs, sets + 1, partials, head, best);
    c[i] += 3;
  }
  if (runs && i + 2 < len && c[i + 1] > 0 && c[i + 2] > 0) {
    c[i]--;
    c[i + 1]--;
    c[i + 2]--;
    scanGroup(c, i, len, runs, sets + 1, partials, head, best);
    c[i]++;
    c[i + 1]++;
    c[i + 2]++;
  }
  if (c[i] >= 2) {
    c[i] -= 2;
    if (head === 0) scanGroup(c, i, len, runs, sets, partials, 1, best);
    scanGroup(c, i, len, runs, sets, partials + 1, head, best);
    c[i] += 2;
  }
  if (runs && i + 1 < len && c[i + 1] > 0) {
    c[i]--;
    c[i + 1]--;
    scanGroup(c, i, len, runs, sets, partials + 1, head, best);
    c[i]++;
    c[i + 1]++;
  }
  if (runs && i + 2 < len && c[i + 2] > 0) {
    c[i]--;
    c[i + 2]--;
    scanGroup(c, i, len, runs, sets, partials + 1, head, best);
    c[i]++;
    c[i + 2]++;
  }
  // Whatever is left at this rank floats.
  const kept = c[i];
  c[i] = 0;
  scanGroup(c, i + 1, len, runs, sets, partials, head, best);
  c[i] = kept;
}

/**
 * The table for one group, as a flat list of (index, partials) pairs for the
 * entries that are possible, in ascending index order. Cached by the group's
 * tile counts read as a base-5 number.
 */
function groupEntries(counts: number[], start: number, len: number, runs: boolean): number[] {
  let key = 0;
  for (let i = 0; i < len; i++) key = key * 5 + counts[start + i];
  const cache = runs ? suitTables : honourTables;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const c: number[] = [];
  for (let i = 0; i < len; i++) c.push(counts[start + i]);
  const table = blankTable();
  scanGroup(c, 0, len, runs, 0, 0, 0, table);
  const entries: number[] = [];
  for (let i = 0; i < TABLE_SIZE; i++) {
    if (table[i] >= 0) {
      entries.push(i);
      entries.push(table[i]);
    }
  }
  // A bound on memory for long sessions. The cache is only a speed-up.
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, entries);
  return entries;
}

/** Group masks for shantenMasked: the three suits and the honours. */
export const GROUP_ALL = 15;
export const GROUP_HONOURS = 8;

/**
 * Standard shanten (four sets and a pair) for `counts`, a count per playing
 * kind, with `melds` sets already on the table. Works for any number of
 * tiles: fewer tiles only means fewer sets found.
 */
export function shantenStandard(counts: number[], melds: number): number {
  return shantenMasked(counts, melds, GROUP_ALL);
}

// Two scratch tables for combining groups, reused on every call so the hot
// path allocates nothing. They carry nothing from one call to the next.
let scratchA: number[] = blankTable();
let scratchB: number[] = blankTable();

/**
 * Standard shanten counting only some groups of tiles: bit 0, 1 and 2 are the
 * three suits and bit 3 is the honours. Tiles outside the mask are treated as
 * tiles to throw away, which is how a flush is measured.
 */
export function shantenMasked(counts: number[], melds: number, groupMask: number): number {
  const room = 4 - melds;
  const limit = (room + 1) * 2;
  let cur = scratchA;
  let next = scratchB;
  for (let i = 0; i < TABLE_SIZE; i++) cur[i] = -1;
  cur[0] = 0;
  for (let group = 0; group < 4; group++) {
    if ((groupMask & (1 << group)) === 0) continue;
    const entries =
      group < 3 ? groupEntries(counts, group * 9, 9, true) : groupEntries(counts, FIRST_WIND, PLAYING_KINDS - SUITED_KINDS, false);
    // A group that offers only (0 sets, no head, 0 partials) changes nothing.
    if (entries.length === 2 && entries[0] === 0 && entries[1] === 0) continue;
    for (let i = 0; i < limit; i++) next[i] = -1;
    for (let a = 0; a < limit; a++) {
      const have = cur[a];
      if (have < 0) continue;
      const aSets = a >> 1;
      const aHead = a & 1;
      for (let e = 0; e < entries.length; e += 2) {
        const b = entries[e];
        const sets = aSets + (b >> 1);
        if (sets > room) break;
        const head = aHead + (b & 1);
        if (head > 1) continue;
        const index = sets * 2 + head;
        const partials = have + entries[e + 1];
        if (partials > next[index]) next[index] = partials;
      }
    }
    const swap = cur;
    cur = next;
    next = swap;
  }
  scratchA = cur;
  scratchB = next;
  let best = 8;
  for (let a = 0; a < limit; a++) {
    if (cur[a] < 0) continue;
    const sets = (a >> 1) + melds;
    const head = a & 1;
    let partials = cur[a];
    if (sets + partials > 4) partials = 4 - sets;
    const shanten = 8 - 2 * sets - partials - head;
    if (shanten < best) best = shanten;
  }
  return best;
}

/**
 * Shanten for an all-pongs hand: `4 - melds` triplets and a pair from the
 * concealed tiles. The kinds held in the greatest number become the
 * triplets, the next one the pair.
 */
export function shantenAllPongs(counts: number[], melds: number): number {
  // How many kinds are held 4, 3, 2 and 1 times. A fourth copy is spare.
  let threes = 0;
  let twos = 0;
  let ones = 0;
  for (let k = 0; k < PLAYING_KINDS; k++) {
    if (counts[k] >= 3) threes++;
    else if (counts[k] === 2) twos++;
    else if (counts[k] === 1) ones++;
  }
  let need = 0;
  let triplets = 4 - melds;
  // Triplets first, from the fullest kinds down.
  let use = threes < triplets ? threes : triplets;
  threes -= use;
  triplets -= use;
  use = twos < triplets ? twos : triplets;
  twos -= use;
  triplets -= use;
  need += use;
  use = ones < triplets ? ones : triplets;
  ones -= use;
  triplets -= use;
  need += use * 2;
  need += triplets * 3;
  // Then the pair.
  if (threes > 0 || twos > 0) need += 0;
  else if (ones > 0) need += 1;
  else need += 2;
  return need - 1;
}

/** Empties the shanten caches. Only tests that measure the cache need this. */
export function clearShantenCache(): void {
  suitTables.clear();
  honourTables.clear();
}
