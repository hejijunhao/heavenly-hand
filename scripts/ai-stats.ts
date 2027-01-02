// AI statistics over seeded hands.
//
//   pnpm ai:stats                                  the v1 table, 1000 hands
//   pnpm ai:stats --hands 400 --profiles kai,kai,kai,kai
//   pnpm ai:stats --knobs                          sweep each knob on seat 0 against a balanced table

import { DEFAULT_OPPONENTS, defaultCatalog } from "../src/data/catalog";
import { runHands } from "../src/headless/stats";
import type { TableStats } from "../src/headless/stats";
import type { Catalog } from "../src/core/types";

function pct(part: number, whole: number): string {
  return whole === 0 ? "   -  " : ((100 * part) / whole).toFixed(1).padStart(5, " ") + "%";
}

function report(title: string, profiles: string[], stats: TableStats, ms: number): void {
  console.log("\n" + title);
  console.log("  hands " + stats.hands + ", drawn " + pct(stats.draws, stats.hands) + ", " + (ms / stats.hands).toFixed(1) + " ms per hand");
  console.log("  seat  profile        win     selfdraw  deal-in  tai/win  value wins  claims/hand  score");
  for (let s = 0; s < 4; s++) {
    const seat = stats.seats[s];
    console.log(
      "  S" + s + "    " + profiles[s].padEnd(13, " ") +
        pct(seat.wins, stats.hands) + "  " +
        pct(seat.selfDrawWins, seat.wins) + "    " +
        pct(seat.dealIns, stats.hands) + "   " +
        (seat.wins === 0 ? "  -  " : (seat.taiTotal / seat.wins).toFixed(2).padStart(5, " ")) + "    " +
        pct(seat.valueWins, seat.wins) + "      " +
        (seat.claims / stats.hands).toFixed(2).padStart(5, " ") + "       " +
        String(seat.score).padStart(6, " "),
    );
  }
}

function timed(catalog: Catalog, profiles: string[], hands: number, seed: number): { stats: TableStats; ms: number } {
  const start = Date.now();
  const stats = runHands(catalog, profiles, hands, seed);
  return { stats: stats, ms: Date.now() - start };
}

function main(): void {
  const argv = process.argv.slice(2);
  let hands = 1000;
  let seed = 1;
  let profiles = ["balanced"].concat(DEFAULT_OPPONENTS);
  let knobs = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--hands") hands = Number(argv[++i]);
    else if (argv[i] === "--seed") seed = Number(argv[++i]);
    else if (argv[i] === "--profiles") profiles = argv[++i].split(",");
    else if (argv[i] === "--knobs") knobs = true;
    else throw new Error("Unknown argument: " + argv[i]);
  }
  const catalog = defaultCatalog();

  if (!knobs) {
    const run = timed(catalog, profiles, hands, seed);
    report("Table: " + profiles.join(", "), profiles, run.stats, run.ms);
    return;
  }

  // Sweep one knob at a time on seat 0. Everything else stays balanced.
  const knobNames: ("defence" | "speedOverValue" | "claimAppetite")[] = ["defence", "speedOverValue", "claimAppetite"];
  for (const knob of knobNames) {
    for (const value of [0, 50, 100]) {
      const probe = { id: "probe", name: "Probe", defence: 50, speedOverValue: 60, claimAppetite: 60 };
      probe[knob] = value;
      const swept = defaultCatalog();
      swept.ai.profiles.push(probe);
      const table = ["probe", "balanced", "balanced", "balanced"];
      const run = timed(swept, table, hands, seed);
      report(knob + " = " + value + " on seat 0", table, run.stats, run.ms);
    }
  }
}

main();
