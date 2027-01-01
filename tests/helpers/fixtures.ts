// Hands used across the engine tests.

/**
 * Four hands that can do nothing with each other: no pairs, and suit tiles
 * three apart, so no discard from them can be chowed, ponged or won on.
 * A test swaps in the hands it cares about and keeps the rest.
 */
export const JUNK: string[] = [
  "C1 C4 C7 D1 D4 D7 B1 B4 B7 HE HS HW HN",
  "C2 C5 C8 D2 D5 D8 B2 B5 B8 HE HS HW HN",
  "C3 C6 C9 D3 D6 D9 B3 B6 B9 HE HS HW HN",
  "C1 C4 C7 D1 D4 D7 B1 B4 B7 HZ HF HB HE",
];

/** JUNK with some seats replaced. `swaps` maps seat to hand. */
export function hands(swaps: { [seat: number]: string }): string[] {
  const result = JUNK.slice();
  for (const seat of Object.keys(swaps)) result[Number(seat)] = swaps[Number(seat)];
  return result;
}
