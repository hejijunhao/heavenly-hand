import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import layoutsJson from "../config/layout.json";
import tilesetJson from "../config/tilesets/first-table-bone.json";
import { fitCamera } from "../src/render/camera";
import type { Viewport } from "../src/render/camera";
import { layoutBounds, layoutRegions, layoutTable, pickOrientation, railPerRow, railUnits, riverCapacity } from "../src/render/layout";
import type { LayoutConfig, LayoutsConfig, Orientation, TilePose } from "../src/render/layout";
import { PLAYER, TILE_COUNT, applyEvent, createTableModel, locate } from "../src/table/model";
import type { TableModel } from "../src/table/model";
import { scenarioStreams, seededStream } from "./helpers/client-streams";

// The layout is pure arithmetic from the table model. There are two layouts
// of one shape, portrait and landscape. These tests replay real games through
// both and check what must always hold: every tile in play is shown, nothing
// overlaps, everything is inside the play space the camera keeps in view, and
// the hand fits the rail. The camera tests check the fit at phone sizes in
// both orientations, with and without safe-area insets.

const layouts: LayoutsConfig = layoutsJson;
const dims = tilesetJson.geometry;
const ORIENTATIONS: Orientation[] = ["portrait", "landscape"];

function overlaps(a: TilePose, b: TilePose): boolean {
  const slack = 0.001;
  return Math.abs(a.x - b.x) < a.shadowX + b.shadowX - slack && Math.abs(a.z - b.z) < a.shadowZ + b.shadowZ - slack;
}

function checkLayout(model: TableModel, config: LayoutConfig, label: string): number {
  const poses = layoutTable(model, config, dims, -1);
  const extent = layoutBounds(config, dims).extent;
  expect(poses).toHaveLength(TILE_COUNT);
  const onGround: { id: number; pose: TilePose }[] = [];
  const rail: TilePose[] = [];
  for (let id = 0; id < TILE_COUNT; id++) {
    const pose = poses[id];
    const place = locate(model, id);
    // Opponents' concealed hands are not drawn; everything else in play is.
    const drawn = place !== "wall" && !(place.startsWith("hand") && place !== "hand" + PLAYER);
    expect(pose.visible, label + " tile " + id + " in " + place).toBe(drawn);
    if (!pose.visible) continue;
    expect(pose.kind).toBe(model.kinds[id]);
    if (pose.rail) {
      expect(place).toBe("hand" + PLAYER);
      rail.push(pose);
      continue;
    }
    expect(pose.scale).toBeGreaterThan(0.5);
    expect(pose.scale).toBeLessThanOrEqual(1);
    expect(pose.shadowX).toBeCloseTo((dims.width * pose.scale) / 2, 9);
    // A tile whose face seat 0 has not been shown lies face down.
    expect(pose.rx > 0, label + " tile " + id).toBe(pose.kind === null);
    expect(pose.x - pose.shadowX, label + " tile " + id + " left").toBeGreaterThanOrEqual(extent[0] - 0.001);
    expect(pose.x + pose.shadowX, label + " tile " + id + " right").toBeLessThanOrEqual(extent[1] + 0.001);
    expect(pose.z - pose.shadowZ, label + " tile " + id + " far").toBeGreaterThanOrEqual(extent[2] - 0.001);
    expect(pose.z + pose.shadowZ, label + " tile " + id + " near").toBeLessThanOrEqual(extent[3] + 0.001);
    onGround.push({ id: id, pose: pose });
  }
  for (let i = 0; i < onGround.length; i++) {
    for (let j = i + 1; j < onGround.length; j++) {
      if (overlaps(onGround[i].pose, onGround[j].pose)) {
        throw new Error(label + ": tile " + onGround[i].id + " (" + locate(model, onGround[i].id) + ") overlaps tile " + onGround[j].id + " (" + locate(model, onGround[j].id) + ")");
      }
    }
  }
  expect(model.river.length, label + " river").toBeLessThanOrEqual(riverCapacity(config));
  // The rail: rows of at most railPerRow, slots a tile apart within a row, the block centred,
  // no row wider than the rail allows, the rows filled from the top with the last one at the bottom.
  if (rail.length > 0) {
    const perRow = railPerRow(config);
    const rowsUsed = Math.ceil(rail.length / perRow);
    expect(rowsUsed, label + " rail rows").toBeLessThanOrEqual(config.rail.rows);
    let left = Infinity;
    let right = -Infinity;
    for (let row = 0; row < rowsUsed; row++) {
      const inRow = rail.filter((pose) => pose.row === row).sort((a, b) => a.x - b.x);
      // The bottom row is the last one and may be short; every row above it is full.
      expect(inRow.length, label + " rail row " + row).toBe(row === 0 ? rail.length - (rowsUsed - 1) * perRow : perRow);
      for (let i = 1; i < inRow.length; i++) expect(inRow[i].x - inRow[i - 1].x, label + " rail").toBeGreaterThanOrEqual(1);
      left = Math.min(left, inRow[0].x);
      right = Math.max(right, inRow[inRow.length - 1].x);
      for (const pose of inRow) expect(pose.rows).toBe(rowsUsed);
    }
    expect(left + right).toBeCloseTo(0, 6);
    expect(right - left + 1).toBeLessThanOrEqual(railUnits(config) + 1e-9);
  }
  return onGround.length + rail.length;
}

describe("picking a layout", () => {
  it("is portrait for a tall viewport and landscape for a wide one", () => {
    expect(pickOrientation(layouts, 390, 844)).toBe("portrait");
    expect(pickOrientation(layouts, 844, 390)).toBe("landscape");
    expect(pickOrientation(layouts, 360, 640)).toBe("portrait");
    expect(pickOrientation(layouts, 1280, 720)).toBe("landscape");
    expect(pickOrientation(layouts, 700, 700)).toBe("landscape");
    expect(pickOrientation(layouts, 0, 0)).toBe("portrait");
  });

  it("has the same shape in both orientations: four seats, a river, a rail", () => {
    for (const name of ORIENTATIONS) {
      const config = layouts[name];
      expect(config.seats, name).toHaveLength(4);
      expect(config.seats[PLAYER].card, name).toBeNull();
      for (let seat = 1; seat < 4; seat++) expect(config.seats[seat].card, name + " seat " + seat).toHaveLength(2);
      for (const seat of config.seats) {
        const kinds = seat.flows.map((zone) => zone.kind).sort().join(",");
        expect(["both", "bonus,melds"], name).toContain(kinds);
      }
      // The river holds every discard a hand can leave: 148 tiles less the dead wall, the deal and one.
      expect(riverCapacity(config), name).toBeGreaterThanOrEqual(148 - 15 - 52 + 1);
      // The rows of the hand hold fourteen tiles between them.
      expect(railPerRow(config) * config.rail.rows, name).toBeGreaterThanOrEqual(14);
    }
    // Upright the hand is two rows of seven, which is what lets a tile be twice as wide; sideways it is one row.
    expect(layouts.portrait.rail.rows).toBe(2);
    expect(railPerRow(layouts.portrait)).toBe(7);
    expect(layouts.landscape.rail.rows).toBe(1);
    expect(railPerRow(layouts.landscape)).toBe(14);
    expect(Object.keys(layouts.portrait).sort()).toEqual(Object.keys(layouts.landscape).sort());
  });

  it("keeps the river and every seat's zone apart", () => {
    for (const name of ORIENTATIONS) {
      const regions = layoutRegions(layouts[name], dims);
      expect(regions.length).toBeGreaterThanOrEqual(5);
      for (let i = 0; i < regions.length; i++) {
        for (let j = i + 1; j < regions.length; j++) {
          const a = regions[i].rect;
          const b = regions[j].rect;
          const apart = a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2];
          expect(apart, name + ": " + regions[i].name + " and " + regions[j].name).toBe(true);
        }
      }
    }
  });
});

describe("table layout", () => {
  for (const name of ORIENTATIONS) {
    const config = layouts[name];

    it(name + ": places every tile in play, apart from the others and inside the play space, after every event", () => {
      let checked = 0;
      let most = 0;
      const streams = scenarioStreams().concat([1, 7, 42, 2027].map((seed) => seededStream(seed, 3)));
      for (const stream of streams) {
        const model = createTableModel();
        for (const event of stream.view) {
          applyEvent(model, event);
          most = Math.max(most, checkLayout(model, config, stream.name + " event " + event.seq));
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(3000);
      expect(most).toBeGreaterThan(60);
    });

    it(name + ": holds at the end of every hand of forty more seeded games", () => {
      let hands = 0;
      let fullest = 0;
      for (let seed = 100; seed < 140; seed++) {
        const model = createTableModel();
        for (const event of seededStream(seed, 2).view) {
          if (event.type === "handEnded" || event.type === "won" || event.type === "handDrawn") {
            checkLayout(model, config, "seed " + seed + " before event " + event.seq);
            fullest = Math.max(fullest, model.river.length);
          }
          applyEvent(model, event);
          if (event.type === "handEnded") {
            checkLayout(model, config, "seed " + seed + " event " + event.seq);
            hands++;
          }
        }
      }
      expect(hands).toBeGreaterThanOrEqual(40);
      // Some of those hands ran the wall out, so the river was tested near its fullest.
      expect(fullest).toBeGreaterThan(60);
    });
  }

  it("puts discards in the river in the order they were thrown, whoever threw them", () => {
    const config = layouts.portrait;
    const model = createTableModel();
    let checked = 0;
    for (const event of seededStream(7, 1).view) {
      applyEvent(model, event);
      if (event.type !== "discarded") continue;
      const poses = layoutTable(model, config, dims, -1);
      for (let k = 0; k < model.river.length; k++) {
        const pose = poses[model.river[k].tile.id];
        expect(pose.x).toBeCloseTo(config.river.x + ((k % config.river.cols) - (config.river.cols - 1) / 2) * config.pitch, 9);
        expect(pose.z).toBeCloseTo(config.river.z + Math.floor(k / config.river.cols) * config.rowPitch, 9);
        expect(pose.seat).toBe(model.river[k].seat);
        expect(pose.scale).toBe(1);
      }
      expect(poses[event.tile.id].emphasis).toBe(1);
      expect(poses.filter((pose) => pose.emphasis > 0)).toHaveLength(1);
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("lays a full hand in hand order: seven above, six below and the drawn tile apart at the end (portrait)", () => {
    const config = layouts.portrait;
    const model = createTableModel();
    for (const event of seededStream(7, 1).view) {
      applyEvent(model, event);
      if (event.type !== "intentRequested" || event.context !== "turn") continue;
      const hand = model.seats[PLAYER].concealed;
      if (hand.length !== 14 || model.seats[PLAYER].drawnId < 0) continue;
      const poses = layoutTable(model, config, dims, -1);
      const top = hand.slice(0, 7).map((tile) => poses[tile.id]);
      const bottom = hand.slice(7).map((tile) => poses[tile.id]);
      for (const pose of top) expect(pose.row).toBe(1);
      for (const pose of bottom) expect(pose.row).toBe(0);
      // Read left to right, top row then bottom row, the hand is in its sorted order.
      for (let i = 1; i < 7; i++) expect(top[i].x - top[i - 1].x).toBeCloseTo(config.rail.pitch, 9);
      for (let i = 1; i < 6; i++) expect(bottom[i].x - bottom[i - 1].x).toBeCloseTo(config.rail.pitch, 9);
      // The two rows share a left edge, so a column is a column.
      expect(bottom[0].x).toBeCloseTo(top[0].x, 9);
      // The drawn tile is the last of the bottom row, a gap further along.
      expect(bottom[6].x - bottom[5].x).toBeCloseTo(config.rail.pitch + config.rail.drawnGap, 9);
      return;
    }
    throw new Error("the player never held fourteen tiles");
  });

  it("uses only the bottom row once the hand is short, and one row in landscape always", () => {
    const model = createTableModel();
    let short = 0;
    for (const seed of [1, 7, 42, 2027, 31337]) {
      for (const event of seededStream(seed, 3).view) {
        applyEvent(model, event);
        const hand = model.seats[PLAYER].concealed;
        if (hand.length === 0) continue;
        for (const tile of hand) expect(layoutTable(model, layouts.landscape, dims, -1)[tile.id].row).toBe(0);
        if (hand.length <= 7) {
          for (const tile of hand) expect(layoutTable(model, layouts.portrait, dims, -1)[tile.id].row).toBe(0);
          short++;
        }
      }
    }
    expect(short).toBeGreaterThan(0);
  });

  it("marks the selected tile of the hand and no other", () => {
    const model = createTableModel();
    for (const event of seededStream(7, 1).view) {
      applyEvent(model, event);
      if (event.type === "intentRequested" && event.context === "turn") {
        const id = model.seats[PLAYER].concealed[3].id;
        const poses = layoutTable(model, layouts.portrait, dims, id);
        expect(poses[id].y).toBe(1);
        expect(poses.filter((pose) => pose.rail && pose.y > 0)).toHaveLength(1);
        // The others keep their slots: the row does not close up under a selected tile.
        const plain = layoutTable(model, layouts.portrait, dims, -1);
        for (const tile of model.seats[PLAYER].concealed) expect(poses[tile.id].x).toBe(plain[tile.id].x);
        expect(plain[id].y).toBe(0);
        return;
      }
    }
    throw new Error("the player was never on turn");
  });

  it("shows nothing before a hand is dealt", () => {
    for (const name of ORIENTATIONS) {
      expect(layoutTable(createTableModel(), layouts[name], dims, -1).filter((pose) => pose.visible)).toHaveLength(0);
    }
  });

  it("wraps a seat's melds into rows, never splitting one, and squeezes rather than spill out of its zone", () => {
    const config = layouts.portrait;
    const model = createTableModel();
    const zone = config.seats[3].flows[0];
    let id = 0;
    const tile = (kind: string) => ({ id: id++, kind: kind });
    for (let m = 0; m < 4; m++) {
      const kind = "C" + (m + 1);
      const tiles = [tile(kind), tile(kind), tile(kind), tile(kind)];
      for (const t of tiles) model.kinds[t.id] = t.kind;
      model.seats[3].melds.push({ type: "kong", tiles: tiles, concealed: false, from: 0 });
    }
    for (let b = 0; b < 8; b++) {
      const t = tile(["F1", "F2", "F3", "F4", "S1", "S2", "S3", "S4"][b]);
      model.kinds[t.id] = t.kind;
      model.seats[3].bonus.push(t);
    }
    const poses = layoutTable(model, config, dims, -1);
    const h = (dims.height * zone.scale) / 2;
    const last = zone.z + (zone.rows - 1) * zone.rowPitch;
    for (let t = 0; t < id; t++) {
      expect(poses[t].visible).toBe(true);
      expect(poses[t].x - poses[t].shadowX).toBeGreaterThanOrEqual(zone.x - 1e-9);
      expect(poses[t].x + poses[t].shadowX).toBeLessThanOrEqual(zone.x + zone.width + 1e-9);
      expect(poses[t].z - h).toBeGreaterThanOrEqual(zone.z - h - 1e-9);
      expect(poses[t].z + h).toBeLessThanOrEqual(last + h + 1e-9);
    }
    // Each kong is four in a row.
    for (const meld of model.seats[3].melds) {
      const zs = new Set(meld.tiles.map((t) => poses[t.id].z.toFixed(6)));
      expect(zs.size).toBe(1);
    }
  });
});

describe("camera fit", () => {
  const phones: { name: string; view: Viewport }[] = [
    { name: "390 x 844", view: { width: 390, height: 844, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 } },
    { name: "390 x 844 with a notch and a home bar", view: { width: 390, height: 844, insetTop: 47, insetRight: 0, insetBottom: 34, insetLeft: 0 } },
    { name: "360 x 640", view: { width: 360, height: 640, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 } },
    { name: "430 x 932", view: { width: 430, height: 932, insetTop: 59, insetRight: 0, insetBottom: 34, insetLeft: 0 } },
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

  /** Screen bounds of a hand tile at a slot, all eight corners, as the renderer draws it. */
  const railTileBox = (camera: PerspectiveCamera, fit: ReturnType<typeof fitCamera>, slot: number, view: Viewport, row = 0): number[] => {
    const rail = fit.rail;
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const corner = new Vector3(((i & 1) - 0.5) * dims.width, (((i >> 1) & 1) - 0.5) * dims.height, (((i >> 2) & 1) - 0.5) * dims.depth);
      corner.multiplyScalar(rail.scale).applyQuaternion(rail.quaternion).add(rail.origin).addScaledVector(rail.right, slot * rail.scale);
      corner.addScaledVector(rail.up, row * rail.rowPitch * rail.scale);
      const at = project(camera, corner, view);
      box[0] = Math.min(box[0], at[0]);
      box[1] = Math.min(box[1], at[1]);
      box[2] = Math.max(box[2], at[0]);
      box[3] = Math.max(box[3], at[1]);
    }
    return box;
  };

  for (const phone of phones) {
    it("fits the play space and the whole hand inside the safe area at " + phone.name, () => {
      const view = phone.view;
      const orientation = pickOrientation(layouts, view.width - view.insetLeft - view.insetRight, view.height - view.insetTop - view.insetBottom);
      const config = layouts[orientation];
      const camera = new PerspectiveCamera();
      const fit = fitCamera(camera, config, dims, view);
      const safe = [view.insetLeft, view.insetTop, view.width - view.insetRight, view.height - view.insetBottom];
      const rect = fit.tableRect;
      expect(rect[0]).toBeGreaterThanOrEqual(safe[0]);
      expect(rect[1]).toBeGreaterThanOrEqual(safe[1]);
      expect(rect[2]).toBeLessThanOrEqual(safe[2]);
      expect(rect[3]).toBeLessThanOrEqual(safe[3]);

      // Everything tiles can occupy lands inside the rectangle, and so does every card with its label.
      const bounds = layoutBounds(config, dims);
      for (const p of bounds.points) {
        const at = project(camera, new Vector3(p[0], p[1], p[2]), view);
        expect(at[0]).toBeGreaterThanOrEqual(rect[0] - 1);
        expect(at[0]).toBeLessThanOrEqual(rect[2] + 1);
        expect(at[1]).toBeGreaterThanOrEqual(rect[1] - 1);
        expect(at[1]).toBeLessThanOrEqual(rect[3] + 1);
      }
      const cards = fit.cards.filter((card) => card !== null) as number[][];
      expect(cards).toHaveLength(3);
      for (const at of cards) {
        expect(at[0] - config.camera.cardPx.halfWidth).toBeGreaterThanOrEqual(rect[0] - 1);
        expect(at[0] + config.camera.cardPx.halfWidth).toBeLessThanOrEqual(rect[2] + 1);
        expect(at[1] - config.camera.cardPx.up).toBeGreaterThanOrEqual(rect[1] - 1);
        expect(at[1] + config.camera.cardPx.down).toBeLessThanOrEqual(rect[3] + 1);
      }
      expect(fit.cards[PLAYER]).toBeNull();
      // Across is at the top in the middle; left and right are on their sides.
      expect(fit.cards[2]![0]).toBeCloseTo((rect[0] + rect[2]) / 2, 0);
      expect(fit.cards[3]![0]).toBeLessThan(fit.cards[2]![0]);
      expect(fit.cards[1]![0]).toBeGreaterThan(fit.cards[2]![0]);
      expect(fit.cards[2]![1]).toBeLessThan(fit.cards[1]![1]);

      // The hand: a full hand of fourteen, thickness and tilt included, inside the safe
      // area on every side. This is the check for "the hand overflows the right edge".
      const half = (railUnits(config) - 1) / 2;
      const topRow = config.rail.rows - 1;
      const left = railTileBox(camera, fit, -half, view);
      const right = railTileBox(camera, fit, half, view);
      const topLeft = railTileBox(camera, fit, -half, view, topRow);
      const topRight = railTileBox(camera, fit, half, view, topRow);
      for (const box of [left, topLeft]) expect(box[0], "left edge of the hand").toBeGreaterThanOrEqual(safe[0] + config.rail.sidePx - 0.5);
      for (const box of [right, topRight]) expect(box[2], "right edge of the hand").toBeLessThanOrEqual(safe[2] - config.rail.sidePx + 0.5);
      expect(right[3], "bottom of the hand").toBeLessThanOrEqual(safe[3] - config.rail.bottomPx + 0.5);
      expect(left[3]).toBeCloseTo(right[3], 0);
      expect(topLeft[1], "the hand is below the play space").toBeGreaterThan(rect[3]);
      expect(fit.handTop).toBeCloseTo(topLeft[1], 0);
      // Two rows do not touch: the row above ends before the row below begins.
      if (topRow > 0) expect(topLeft[3]).toBeLessThan(left[1]);
      // The hand takes no more than its share of the height.
      // (A few pixels over: up close, a tile is drawn slightly larger than its nominal size.)
      expect(safe[3] - fit.handTop).toBeLessThanOrEqual((safe[3] - safe[1]) * config.rail.maxHeightFraction + config.rail.bottomPx + 5);
      // Between the play space and the hand there is room for the enlarged tile, where it is shown above the rows.
      if (config.rail.selectGapPx >= 0) {
        expect(fit.handTop - rect[3]).toBeGreaterThanOrEqual(config.rail.selectGapPx + fit.rail.tilePx * dims.height * config.rail.selectScale);
      }
      expect((left[0] + right[2]) / 2).toBeCloseTo((safe[0] + safe[2]) / 2, 0);
      // The rail is nearer the camera than anything in the play space.
      expect(fit.rail.origin.distanceTo(camera.position)).toBeLessThan(camera.position.y);
      // A tile is as wide as asked, and taller than wide.
      expect(left[2] - left[0]).toBeGreaterThanOrEqual(fit.rail.tilePx);
      expect(left[3] - left[1]).toBeGreaterThan(left[2] - left[0]);
      expect(fit.rail.tilePx).toBeLessThanOrEqual(config.rail.maxTilePx);
      expect(fit.rail.tilePx).toBeGreaterThanOrEqual(38);

      // A selected tile is shown larger, and stays on screen wherever it is in the hand.
      expect(fit.rail.selectScale).toBeGreaterThan(1);
      const reach = fit.rail.selectReach * fit.rail.tilePx + (fit.rail.selectScale * fit.rail.tilePx) / 2;
      expect(reach).toBeLessThanOrEqual((safe[2] - safe[0]) / 2 + 0.5);
    });
  }

  it("makes the portrait hand as large as the width allows: about 52 px a tile at 390 x 844, up from 27", () => {
    const config = layouts.portrait;
    const fit = fitCamera(new PerspectiveCamera(), config, dims, phones[0].view);
    // Seven tiles and the gap before the drawn one fill the safe width.
    const widthAllows = (390 - 2 * config.rail.sidePx) / railUnits(config);
    expect(widthAllows).toBeGreaterThan(52);
    expect(fit.rail.tilePx).toBeGreaterThan(50);
    expect(fit.rail.tilePx).toBeLessThanOrEqual(widthAllows);
    expect(widthAllows - fit.rail.tilePx, "within a pixel of what the width allows").toBeLessThan(1.5);
    // One row of fourteen would be this wide at most: the size before.
    const oneRow = (390 - 2 * config.rail.sidePx) / (13 * config.rail.pitch + config.rail.drawnGap + 1);
    expect(oneRow).toBeLessThan(28);
    expect(fit.rail.tilePx).toBeGreaterThan(oneRow * 1.9);
  });

  it("still shows a selected tile larger, above the whole hand", () => {
    const fit = fitCamera(new PerspectiveCamera(), layouts.portrait, dims, phones[0].view);
    expect(fit.rail.selectScale).toBeGreaterThanOrEqual(1.4);
    // The enlarged tile clears the row it is shown above: its bottom edge is above the top of a resting tile.
    expect(fit.rail.selectLift - (dims.height * fit.rail.selectScale) / 2).toBeGreaterThan(dims.height / 2);
    expect(fit.rail.rowPitch).toBeGreaterThan(dims.height);
  });

  it("keeps discards readable with the larger hand: a river tile is 24 px or more at 390 x 844 and 18 or more on a small phone", () => {
    const width = (view: Viewport): number => {
      const config = layouts[pickOrientation(layouts, view.width, view.height)];
      const camera = new PerspectiveCamera();
      fitCamera(camera, config, dims, view);
      // The far row is the smallest.
      const a = project(camera, new Vector3(config.river.x - 0.5, dims.depth, config.river.z), view);
      const b = project(camera, new Vector3(config.river.x + 0.5, dims.depth, config.river.z), view);
      return b[0] - a[0];
    };
    expect(width(phones[0].view)).toBeGreaterThanOrEqual(24);
    expect(width({ width: 360, height: 640, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 })).toBeGreaterThanOrEqual(18);
    expect(width(phones[4].view)).toBeGreaterThanOrEqual(20);
  });

  it("looks from lower than it did: 50 degrees or under in portrait and 45 or under in landscape", () => {
    expect(layouts.portrait.camera.pitch).toBeLessThanOrEqual(50);
    expect(layouts.landscape.camera.pitch).toBeLessThanOrEqual(45);
    expect(layouts.landscape.camera.pitch).toBeGreaterThanOrEqual(30);
  });

  it("survives a degenerate viewport", () => {
    for (const name of ORIENTATIONS) {
      const fit = fitCamera(new PerspectiveCamera(), layouts[name], dims, { width: 0, height: 0, insetTop: 0, insetRight: 0, insetBottom: 0, insetLeft: 0 });
      expect(isFinite(fit.rail.tilePx)).toBe(true);
      expect(isFinite(fit.rail.origin.x)).toBe(true);
    }
  });
});
