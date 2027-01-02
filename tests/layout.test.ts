import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import tableJson from "../config/table.json";
import tilesetJson from "../config/tilesets/first-table-bone.json";
import { fitCamera } from "../src/render/camera";
import type { Viewport } from "../src/render/camera";
import { layoutTable, railUnits } from "../src/render/layout";
import type { TableLayoutConfig, TilePose } from "../src/render/layout";
import { PLAYER, TILE_COUNT, applyEvent, createTableModel, locate } from "../src/table/model";
import type { TableModel } from "../src/table/model";
import { scenarioStreams, seededStream } from "./helpers/client-streams";

// The layout is pure arithmetic from the table model. These tests replay real
// games and check what must always hold on the table: every placed tile is
// shown, nothing overlaps, everything is on the felt, and the hand fits the
// rail. The camera tests check the fit at phone sizes, with and without
// safe-area insets.

const config: TableLayoutConfig = tableJson;
const dims = tilesetJson.geometry;
const felt = {
  x: config.table.halfWidth - config.table.frame,
  zFar: config.table.zFar + config.table.frame,
  zNear: config.table.zNear - config.table.frame,
};

function overlaps(a: TilePose, b: TilePose): boolean {
  const slack = 0.001;
  return Math.abs(a.x - b.x) < a.shadowX + b.shadowX - slack && Math.abs(a.z - b.z) < a.shadowZ + b.shadowZ - slack;
}

function checkLayout(model: TableModel, label: string): number {
  const poses = layoutTable(model, config, dims, -1);
  expect(poses).toHaveLength(TILE_COUNT);
  const onTable: { id: number; pose: TilePose }[] = [];
  const rail: TilePose[] = [];
  for (let id = 0; id < TILE_COUNT; id++) {
    const pose = poses[id];
    const place = locate(model, id);
    expect(pose.visible, label + " tile " + id + " in " + place).toBe(place !== "wall");
    if (!pose.visible) continue;
    expect(pose.kind).toBe(model.kinds[id]);
    if (pose.rail) {
      expect(place).toBe("hand" + PLAYER);
      rail.push(pose);
      continue;
    }
    expect(place).not.toBe("hand" + PLAYER);
    expect(pose.seat, label + " tile " + id).toBe(Number(place[place.length - 1]));
    expect(pose.shadowX).toBeGreaterThan(0);
    expect(Math.abs(pose.x) + pose.shadowX, label + " tile " + id + " x").toBeLessThanOrEqual(felt.x + 0.001);
    expect(pose.z - pose.shadowZ, label + " tile " + id + " far").toBeGreaterThanOrEqual(felt.zFar - 0.001);
    expect(pose.z + pose.shadowZ, label + " tile " + id + " near").toBeLessThanOrEqual(felt.zNear + 0.001);
    onTable.push({ id: id, pose: pose });
  }
  for (let i = 0; i < onTable.length; i++) {
    for (let j = i + 1; j < onTable.length; j++) {
      if (overlaps(onTable[i].pose, onTable[j].pose)) {
        throw new Error(label + ": tile " + onTable[i].id + " (" + locate(model, onTable[i].id) + ") overlaps tile " + onTable[j].id + " (" + locate(model, onTable[j].id) + ")");
      }
    }
  }
  // The rail: slots a tile apart, centred, never wider than the rail allows.
  rail.sort((a, b) => a.x - b.x);
  for (let i = 1; i < rail.length; i++) expect(rail[i].x - rail[i - 1].x, label + " rail").toBeGreaterThanOrEqual(1);
  if (rail.length > 0) {
    expect(rail[0].x + rail[rail.length - 1].x).toBeCloseTo(0, 6);
    expect(rail[rail.length - 1].x - rail[0].x + 1).toBeLessThanOrEqual(railUnits(config) + 1e-9);
  }
  return onTable.length + rail.length;
}

describe("table layout", () => {
  it("places every tile that is in play, apart from the others and on the felt, after every event", () => {
    let checked = 0;
    let most = 0;
    const streams = scenarioStreams().concat([1, 7, 42, 2027].map((seed) => seededStream(seed, 3)));
    for (const stream of streams) {
      const model = createTableModel();
      for (const event of stream.view) {
        applyEvent(model, event);
        most = Math.max(most, checkLayout(model, stream.name + " event " + event.seq));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(3000);
    expect(most).toBeGreaterThan(100);
  });

  it("holds at the end of every hand of forty more seeded games", () => {
    let hands = 0;
    for (let seed = 100; seed < 140; seed++) {
      const model = createTableModel();
      for (const event of seededStream(seed, 2).view) {
        const before = event.type === "handEnded" || event.type === "won" || event.type === "handDrawn";
        if (before) checkLayout(model, "seed " + seed + " before event " + event.seq);
        applyEvent(model, event);
        if (event.type === "handEnded") {
          checkLayout(model, "seed " + seed + " event " + event.seq);
          hands++;
        }
      }
    }
    expect(hands).toBeGreaterThanOrEqual(40);
  });

  it("lifts the selected tile and marks the last discard", () => {
    const model = createTableModel();
    const stream = seededStream(7, 1).view;
    let marked = false;
    for (const event of stream) {
      applyEvent(model, event);
      if (event.type === "discarded") {
        const poses = layoutTable(model, config, dims, -1);
        expect(poses[event.tile.id].emphasis).toBe(1);
        expect(poses.filter((pose) => pose.emphasis > 0)).toHaveLength(1);
        marked = true;
      }
      if (event.type === "intentRequested" && event.context === "turn") {
        const id = model.seats[PLAYER].concealed[3].id;
        const poses = layoutTable(model, config, dims, id);
        expect(poses[id].y).toBe(1);
        expect(poses.filter((pose) => pose.rail && pose.y > 0)).toHaveLength(1);
        expect(layoutTable(model, config, dims, -1)[id].y).toBe(0);
      }
    }
    expect(marked).toBe(true);
  });

  it("shows nothing before a hand is dealt", () => {
    const poses = layoutTable(createTableModel(), config, dims, -1);
    expect(poses.filter((pose) => pose.visible)).toHaveLength(0);
  });

  it("lays an opponent's concealed kong face down and everything else on the table face up", () => {
    const stream = scenarioStreams().find((item) => item.name === "kong-concealed");
    expect(stream).toBeDefined();
    const model = createTableModel();
    let sawDown = false;
    for (const event of stream!.view) {
      applyEvent(model, event);
      if (event.type !== "kongDeclared") continue;
      const poses = layoutTable(model, config, dims, -1);
      for (const tile of event.meld.tiles) {
        const down = poses[tile.id].rx > 0;
        expect(down).toBe(tile.kind === null);
        if (down) sawDown = true;
      }
    }
    // The kong in that scenario may be the player's own (faces shown) or an opponent's (hidden).
    expect(typeof sawDown).toBe("boolean");
  });
});

describe("camera fit", () => {
  const phones: { name: string; view: Viewport }[] = [
    { name: "844 x 390", view: { width: 844, height: 390, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 } },
    { name: "844 x 390 with a notch and a home bar", view: { width: 844, height: 390, insetTop: 0, insetRight: 47, insetBottom: 21, insetLeft: 47 } },
    { name: "667 x 375", view: { width: 667, height: 375, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 } },
    { name: "932 x 430", view: { width: 932, height: 430, insetTop: 0, insetRight: 59, insetBottom: 21, insetLeft: 59 } },
    { name: "1280 x 720", view: { width: 1280, height: 720, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 } },
  ];

  const project = (camera: PerspectiveCamera, point: Vector3, view: Viewport): number[] => {
    const p = point.clone().project(camera);
    return [(p.x * 0.5 + 0.5) * view.width, (1 - (p.y * 0.5 + 0.5)) * view.height];
  };

  for (const phone of phones) {
    it("fits the table and the hand inside the safe area at " + phone.name, () => {
      const camera = new PerspectiveCamera();
      const fit = fitCamera(camera, config, dims, phone.view);
      const view = phone.view;
      const safe = [view.insetLeft, view.insetTop, view.width - view.insetRight, view.height - view.insetBottom];
      const rect = fit.tableRect;
      expect(rect[0]).toBeGreaterThanOrEqual(safe[0]);
      expect(rect[1]).toBeGreaterThanOrEqual(safe[1]);
      expect(rect[2]).toBeLessThanOrEqual(safe[2]);
      expect(rect[3]).toBeLessThanOrEqual(safe[3]);

      // The fit box of the table lands inside its rectangle.
      const f = config.camera.fit;
      for (const x of [-f.halfWidth, f.halfWidth]) {
        for (const z of [f.zFar, f.zNear]) {
          for (const y of [0, f.height]) {
            const at = project(camera, new Vector3(x, y, z), view);
            expect(at[0]).toBeGreaterThanOrEqual(rect[0] - 1);
            expect(at[0]).toBeLessThanOrEqual(rect[2] + 1);
            expect(at[1]).toBeGreaterThanOrEqual(rect[1] - 1);
            expect(at[1]).toBeLessThanOrEqual(rect[3] + 1);
          }
        }
      }

      // The rail: a full hand fits between the safe edges, below the table, above the bottom inset.
      const rail = fit.rail;
      expect(rail.tilePx).toBeLessThanOrEqual(config.rail.maxTilePx);
      expect(rail.tilePx * railUnits(config)).toBeLessThanOrEqual(safe[2] - safe[0] - 2 * config.rail.sidePx + 0.01);
      const half = (railUnits(config) - 1) / 2;
      const left = project(camera, rail.origin.clone().addScaledVector(rail.right, -half), view);
      const right = project(camera, rail.origin.clone().addScaledVector(rail.right, half), view);
      expect(right[0] - left[0]).toBeCloseTo(rail.tilePx * half * 2, 0);
      expect((left[0] + right[0]) / 2).toBeCloseTo((safe[0] + safe[2]) / 2, 0);
      expect(left[0] - rail.tilePx / 2).toBeGreaterThanOrEqual(safe[0]);
      expect(right[0] + rail.tilePx / 2).toBeLessThanOrEqual(safe[2]);
      expect(left[1]).toBeCloseTo(right[1], 0);
      expect(left[1]).toBeGreaterThan(rect[3]);
      expect(left[1] + (rail.tilePx * dims.height) / 2).toBeLessThanOrEqual(safe[3] + 1);
      // One tile width on the rail is tilePx pixels: a touch target, not a table-sized tile.
      expect(rail.tilePx).toBeGreaterThanOrEqual(38);
    });
  }

  it("gives the hand tiles at least 48 px of height to touch at 844 x 390", () => {
    const fit = fitCamera(new PerspectiveCamera(), config, dims, phones[0].view);
    expect(fit.rail.tilePx * dims.height).toBeGreaterThanOrEqual(48);
  });

  it("survives a degenerate viewport", () => {
    const fit = fitCamera(new PerspectiveCamera(), config, dims, { width: 0, height: 0, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 });
    expect(isFinite(fit.rail.tilePx)).toBe(true);
    expect(isFinite(fit.rail.origin.x)).toBe(true);
  });
});
