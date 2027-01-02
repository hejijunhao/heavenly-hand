// Where every tile goes, worked out from the table model and config/table.json.
//
// Pure arithmetic: no three.js, no DOM, no rules. The unit is one tile width.
// x runs to the player's right, z towards the player, y up from the table top.
//
// The player's own hand is not on the table plane. It is on a rail close to
// the camera (see camera.ts), so a rail pose carries a slot along the rail
// and a lift instead of a place in the world.

import { PLAYER, TILE_COUNT } from "../table/model";
import type { SeatModel, TableModel } from "../table/model";
import type { Meld, Tile } from "../core/index";

export interface TableLayoutConfig {
  table: { halfWidth: number; zFar: number; zNear: number; thickness: number; radius: number; frame: number };
  camera: {
    fov: number;
    pitch: number;
    target: number[];
    near: number;
    far: number;
    fit: { halfWidth: number; zFar: number; zNear: number; height: number };
    marginPx: { top: number; side: number; gap: number };
  };
  rail: { maxTilePx: number; sidePx: number; bottomPx: number; tiltDeg: number; pitch: number; drawnGap: number; lift: number };
  pitch: number;
  rowPitch: number;
  meldGap: number;
  rows: { acrossZ: number; acrossHandZ: number; ownZ: number; halfWidth: number };
  sides: {
    handX: number;
    handZ: number;
    meldX: number;
    meldZ: number;
    meldRowPitch: number;
    bonusPerRow: number;
    discardX: number;
    discardZ: number;
    discardCols: number;
  };
  centre: { cols: number; ownZ: number; acrossZ: number };
  spawn: { out: number; up: number };
}

export interface TileDims {
  width: number;
  height: number;
  depth: number;
}

export interface TilePose {
  visible: boolean;
  /** On the hand rail: x is the slot in tile widths from the rail centre, y is 0 or 1 (lifted). */
  rail: boolean;
  x: number;
  y: number;
  z: number;
  /** Rotation about x, applied first, then about y. Radians. */
  rx: number;
  ry: number;
  /** Half extents of the contact shadow on the table, 0 for none. */
  shadowX: number;
  shadowZ: number;
  /** Face to show, null for a blank face. */
  kind: string | null;
  /** The seat the tile belongs to, which is the edge it arrives from. */
  seat: number;
  /** 1 for the tile that was just discarded. */
  emphasis: number;
}

const HALF_PI = Math.PI / 2;

type Mode = "up" | "down" | "standAcross" | "standRight" | "standLeft" | "upRight" | "upLeft";

function hiddenPose(): TilePose {
  return { visible: false, rail: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, shadowX: 0, shadowZ: 0, kind: null, seat: -1, emphasis: 0 };
}

/** Width of the widest hand the rail must hold: thirteen tiles and a drawn one, in tile widths. */
export function railUnits(config: TableLayoutConfig): number {
  return 13 * config.rail.pitch + config.rail.drawnGap + 1;
}

export function layoutTable(model: TableModel, config: TableLayoutConfig, dims: TileDims, selectedId: number): TilePose[] {
  const poses: TilePose[] = [];
  for (let i = 0; i < TILE_COUNT; i++) poses.push(hiddenPose());
  const p = config.pitch;
  const lyingY = dims.depth / 2;
  const standingY = dims.height / 2;

  const put = function (tile: Tile, x: number, z: number, mode: Mode, seat: number): void {
    const pose = poses[tile.id];
    pose.visible = true;
    pose.rail = false;
    pose.x = x;
    pose.z = z;
    pose.seat = seat;
    pose.kind = model.kinds[tile.id];
    pose.emphasis = 0;
    switch (mode) {
      case "up":
        pose.rx = -HALF_PI; pose.ry = 0; pose.y = lyingY; pose.shadowX = dims.width / 2; pose.shadowZ = dims.height / 2;
        break;
      case "down":
        pose.rx = HALF_PI; pose.ry = 0; pose.y = lyingY; pose.shadowX = dims.width / 2; pose.shadowZ = dims.height / 2;
        break;
      case "standAcross":
        pose.rx = 0; pose.ry = Math.PI; pose.y = standingY; pose.shadowX = dims.width / 2; pose.shadowZ = dims.depth / 2;
        break;
      case "standRight":
        pose.rx = 0; pose.ry = HALF_PI; pose.y = standingY; pose.shadowX = dims.depth / 2; pose.shadowZ = dims.width / 2;
        break;
      case "standLeft":
        pose.rx = 0; pose.ry = -HALF_PI; pose.y = standingY; pose.shadowX = dims.depth / 2; pose.shadowZ = dims.width / 2;
        break;
      case "upRight":
        pose.rx = -HALF_PI; pose.ry = HALF_PI; pose.y = lyingY; pose.shadowX = dims.height / 2; pose.shadowZ = dims.width / 2;
        break;
      case "upLeft":
        pose.rx = -HALF_PI; pose.ry = -HALF_PI; pose.y = lyingY; pose.shadowX = dims.height / 2; pose.shadowZ = dims.width / 2;
        break;
    }
  };

  /** A tile on the table with its face up if the face is known, down if not. */
  const lay = function (tile: Tile, x: number, z: number, seat: number): void {
    put(tile, x, z, model.kinds[tile.id] === null ? "down" : "up", seat);
  };

  // ---------------------------------------------------------------- the player

  const own = model.seats[PLAYER];
  {
    const n = own.concealed.length;
    const drawnLast = n > 0 && own.drawnId >= 0 && own.concealed[n - 1].id === own.drawnId;
    const main = drawnLast ? n - 1 : n;
    const last = drawnLast ? main * config.rail.pitch + config.rail.drawnGap : (main - 1) * config.rail.pitch;
    for (let i = 0; i < n; i++) {
      const tile = own.concealed[i];
      const pose = poses[tile.id];
      pose.visible = true;
      pose.rail = true;
      pose.x = (i < main ? i * config.rail.pitch : last) - last / 2;
      pose.y = tile.id === selectedId ? 1 : 0;
      pose.z = 0;
      pose.rx = 0;
      pose.ry = 0;
      pose.shadowX = 0;
      pose.shadowZ = 0;
      pose.kind = model.kinds[tile.id];
      pose.seat = PLAYER;
      pose.emphasis = 0;
    }
    // Melds run in from the right end of the row, bonus tiles from the left.
    let right = config.rows.halfWidth - 0.5;
    for (const meld of own.melds) {
      const start = right - (meld.tiles.length - 1) * p;
      for (let j = 0; j < meld.tiles.length; j++) lay(meld.tiles[j], start + j * p, config.rows.ownZ, PLAYER);
      right = start - p - config.meldGap;
    }
    for (let k = 0; k < own.bonus.length; k++) put(own.bonus[k], -config.rows.halfWidth + 0.5 + k * p, config.rows.ownZ, "up", PLAYER);
    placeBlock(own.discards, config.centre.cols, -(config.centre.cols - 1) * p / 2, config.centre.ownZ, config.rowPitch, PLAYER);
  }

  // ---------------------------------------------------------------- across

  const across = model.seats[2];
  {
    const n = across.concealed.length;
    if (across.revealed) {
      for (let i = 0; i < n; i++) put(across.concealed[i], (i - (n - 1) / 2) * p, config.rows.acrossZ, "up", 2);
    } else {
      const drawnLast = n > 0 && across.drawnId >= 0 && across.concealed[n - 1].id === across.drawnId;
      const main = drawnLast ? n - 1 : n;
      for (let i = 0; i < main; i++) put(across.concealed[i], ((main - 1) / 2 - i) * p, config.rows.acrossHandZ, "standAcross", 2);
      if (drawnLast) put(across.concealed[n - 1], -((main - 1) / 2) * p - p - config.rail.drawnGap, config.rows.acrossHandZ, "standAcross", 2);
    }
    let left = -config.rows.halfWidth + 0.5;
    for (const meld of across.melds) {
      for (let j = 0; j < meld.tiles.length; j++) lay(meld.tiles[j], left + j * p, config.rows.acrossZ, 2);
      left += meld.tiles.length * p + config.meldGap;
    }
    for (let k = 0; k < across.bonus.length; k++) put(across.bonus[k], config.rows.halfWidth - 0.5 - k * p, config.rows.acrossZ, "up", 2);
    placeBlock(across.discards, config.centre.cols, -(config.centre.cols - 1) * p / 2, config.centre.acrossZ, -config.rowPitch, 2);
  }

  // ---------------------------------------------------------------- the two ends

  placeSide(model.seats[1], 1, 1);
  placeSide(model.seats[3], 3, -1);

  if (model.lastDiscard !== null) poses[model.lastDiscard.id].emphasis = 1;
  return poses;

  function placeBlock(tiles: Tile[], cols: number, x0: number, z0: number, rowStep: number, seat: number): void {
    for (let k = 0; k < tiles.length; k++) {
      put(tiles[k], x0 + (k % cols) * p, z0 + Math.floor(k / cols) * rowStep, "up", seat);
    }
  }

  function placeSide(seat: SeatModel, seatIndex: number, sign: number): void {
    const s = config.sides;
    const n = seat.concealed.length;
    if (seat.revealed) {
      for (let i = 0; i < n; i++) put(seat.concealed[i], sign * s.handX, s.handZ + (i - (n - 1) / 2) * p, sign > 0 ? "upRight" : "upLeft", seatIndex);
    } else {
      const drawnLast = n > 0 && seat.drawnId >= 0 && seat.concealed[n - 1].id === seat.drawnId;
      const main = drawnLast ? n - 1 : n;
      const mode: Mode = sign > 0 ? "standRight" : "standLeft";
      for (let i = 0; i < main; i++) put(seat.concealed[i], sign * s.handX, s.handZ + (i - (main - 1) / 2) * p, mode, seatIndex);
      if (drawnLast) put(seat.concealed[n - 1], sign * s.handX, s.handZ + ((main - 1) / 2) * p + p + config.rail.drawnGap, mode, seatIndex);
    }
    // Melds and bonus tiles sit in a block four tiles wide, read left to right.
    const blockLeft = sign > 0 ? s.meldX + 0.5 : -(s.meldX + 0.5 + 3 * p);
    for (let m = 0; m < seat.melds.length; m++) {
      const meld: Meld = seat.melds[m];
      for (let j = 0; j < meld.tiles.length; j++) lay(meld.tiles[j], blockLeft + j * p, s.meldZ + m * s.meldRowPitch, seatIndex);
    }
    for (let k = 0; k < seat.bonus.length; k++) {
      const row = 4 + Math.floor(k / s.bonusPerRow);
      put(seat.bonus[k], blockLeft + (k % s.bonusPerRow) * p, s.meldZ + row * s.meldRowPitch, "up", seatIndex);
    }
    const discardLeft = sign > 0 ? s.discardX : -(s.discardX + (s.discardCols - 1) * p);
    placeBlock(seat.discards, s.discardCols, discardLeft, s.discardZ, config.rowPitch, seatIndex);
  }
}
