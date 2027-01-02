// Writes config/scenes.json: the three named scenes of the app
// (?scene=deal|claim|win). A scene is an explicit wall, the first dealer and
// the intents that set it up, exactly like a golden scenario. Run with
// `pnpm scenes`. tests/session.test.ts checks that each scene does what it
// says.

import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Intent } from "../src/core/types";
import { discard, isAsked, optionTypes, start } from "../tests/helpers/driver";
import type { Driver } from "../tests/helpers/driver";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

interface Scene {
  id: string;
  description: string;
  seed: number;
  firstDealer: number;
  wall: string[] | null;
  intents: Intent[];
}

function need(ok: boolean, message: string): void {
  if (!ok) throw new Error("build-scenes: " + message);
}

function sceneOf(id: string, description: string, driver: Driver): Scene {
  return {
    id: id,
    description: description,
    seed: driver.config.seed,
    firstDealer: driver.config.firstDealer as number,
    wall: driver.config.wall as string[],
    intents: driver.intents.slice(),
  };
}

function claimScene(): Scene {
  // The player deals and throws a loose wind; the next two seats draw and
  // throw tiles nobody wants; then the seat on the player's left throws C6.
  // The player holds C4 C5 C6 C6 C7, so core offers a pong, two chows and a
  // pass. The player was dealt a flower and an animal, already on the table.
  // The player is East here, as in the other two scenes.
  const driver = start({
    seed: 1,
    firstDealer: 0,
    maxHands: null,
    wall: {
      dealer: 0,
      hands: [
        "C4 C5 C6 C6 C7 D2 D3 B5 B5 HZ HZ F1 AC",
        "C1 C9 D1 D5 D9 B1 B4 B9 HS HW HN HF HB",
        "C2 C8 D4 D7 D8 B2 B6 B8 HE HS HW HF S3",
        "C1 C3 C6 C9 D1 D6 D9 B3 B7 HE HN HB HB",
      ],
      front: "HN C9 B9 D9",
      back: "D4 B7 D8",
    },
  });
  const quiet = function (seat: number, code: string): void {
    need(isAsked(driver, seat), "claim: seat " + seat + " should be on turn");
    discard(driver, seat, code);
    for (let other = 0; other < 4; other++) need(other === (seat + 1) % 4 || !isAsked(driver, other), "claim: nobody should be asked about " + code);
  };
  quiet(0, "HN");
  quiet(1, "C9");
  quiet(2, "B9");
  need(isAsked(driver, 3), "claim: the seat on the left should be on turn");
  discard(driver, 3, "C6");
  need(isAsked(driver, 0), "claim: the player should be asked");
  const types = optionTypes(driver, 0);
  need(types.join(",") === "pong,chow,pass", "claim: options are " + types.join(","));
  return sceneOf("claim", "Three discards in, the seat on your left throws C6. You may pong it, chow it two ways, or pass.", driver);
}

function winScene(): Scene {
  // The player deals and draws the tile that completes the hand: a pong of red
  // dragons, three runs and a pair of East, with a flower of the seat and an
  // animal already down.
  const driver = start({
    seed: 1,
    firstDealer: 0,
    maxHands: null,
    wall: {
      dealer: 0,
      hands: [
        "C1 C2 C3 D4 D5 D6 B7 B8 HZ HZ HZ HE F1",
        "C1 C5 C9 D1 D5 D9 B1 B4 B9 HS HW HN HF",
        "C2 C6 C8 D2 D7 D8 B2 B6 B8 HS HW HF AR",
        "C3 C4 C7 C9 D1 D3 D9 B3 B5 HN HB HB S2",
      ],
      front: "B9",
      back: "AC HE B2 D3",
    },
  });
  need(isAsked(driver, 0), "win: the player should be on turn");
  const types = optionTypes(driver, 0);
  need(types[0] === "win", "win: options are " + types.join(","));
  return sceneOf("win", "You deal, and your first draw completes the hand. Win is offered.", driver);
}

const scenes: Scene[] = [
  { id: "deal", description: "A fresh hand from a fixed seed, with the player as dealer. It stops on the first turn.", seed: 2027, firstDealer: 0, wall: null, intents: [] },
  claimScene(),
  winScene(),
];

writeFileSync(join(ROOT, "config/scenes.json"), JSON.stringify({ scenes: scenes }, null, 1) + "\n");
process.stdout.write("config/scenes.json: " + scenes.map((scene) => scene.id + " (" + scene.intents.length + " intents)").join(", ") + "\n");
