// Where every tile goes, worked out from the table model and config/layout.json.
//
// Pure arithmetic: no three.js, no DOM, no rules. The unit is one tile width.
// x runs to the player's right, z towards the player, y up from the ground.
//
// There is no table. The middle of the space is the river: every discard, in
// the order it was thrown, in rows. Around it each seat has a zone where its
// melds and bonus tiles are set down. Opponents' concealed hands are not
// drawn; their cards say how many tiles they hold. The player's own hand is
// not in this space at all: it is on a rail close to the camera (camera.ts),
// so a rail pose carries a slot along the rail instead of a place in the world.
//
// There are two layouts of the same shape, portrait and landscape, and the
// viewport's aspect ratio picks one.

import { PLAYER, SEATS, TILE_COUNT } from "../table/model";
import type { TableModel } from "../table/model";
import type { Tile } from "../core/index";

/** A strip where a seat's melds or bonus tiles are set down, left to right, wrapping into rows. */
export interface FlowZone {
  /** What goes here: "melds", "bonus" or "both" (bonus tiles first). */
  kind: string;
  /** Left edge, and the middle of the first row. Further rows step towards the player. */
  x: number;
  z: number;
  width: number;
  /** Tile size here, as a fraction of full size. */
  scale: number;
  rowPitch: number;
  /** Rows the zone has room for. */
  rows: number;
  /** "left", "right" or "centre": where a row sits in the zone's width. */
  align: string;
}

export interface SeatLayout {
  /** Where the seat's portrait card is, as x and z in the world. Null for the player. */
  card: number[] | null;
  flows: FlowZone[];
}

export interface LayoutConfig {
  camera: {
    fov: number;
    /** Degrees below the horizontal. */
    pitch: number;
    near: number;
    far: number;
    /** "bottom" sits the play space just above the hand; "centre" centres it in the room there is. */
    align: string;
    /** Room kept clear of tiles: under the top edge, at the sides, and (at least) between the play space and the hand. */
    marginPx: { top: number; side: number; gap: number };
    /** Room a portrait card and its label take around the card's anchor. */
    cardPx: { halfWidth: number; up: number; down: number };
  };
  rail: {
    /** How far in front of the camera the rail is, in world units. Nearer than anything in the play space. */
    distance: number;
    /** Rows the hand is laid in. Two rows of seven let a tile be twice as wide as one row of fourteen. */
    rows: number;
    /** Gap between two rows, in pixels. */
    rowGapPx: number;
    maxTilePx: number;
    /** The most of the safe height the whole hand may take. On a short screen this, not the width, sets the tile size. */
    maxHeightFraction: number;
    sidePx: number;
    bottomPx: number;
    tiltDeg: number;
    /** Spacing of hand tiles, in tile widths. */
    pitch: number;
    drawnGap: number;
    /** A selected tile is shown this many times larger, above the row. */
    selectScale: number;
    /** Gap between the row and the enlarged tile, in pixels. Negative overlaps the row: a lift in place. */
    selectGapPx: number;
  };
  pitch: number;
  rowPitch: number;
  meldGap: number;
  /** The shared discard area: columns, rows, the x of its middle and the z of its first row. */
  river: { cols: number; rows: number; x: number; z: number };
  /** By seat: 0 the player, 1 right, 2 across, 3 left. */
  seats: SeatLayout[];
  /** The glow the river lies in. */
  centre: { x: number; z: number; radiusX: number; radiusZ: number };
}

export interface LayoutsConfig {
  /** A viewport narrower than this (width over height) gets the portrait layout. */
  portraitBelowAspect: number;
  portrait: LayoutConfig;
  landscape: LayoutConfig;
}

export type Orientation = "portrait" | "landscape";

export function pickOrientation(config: LayoutsConfig, width: number, height: number): Orientation {
  return width / Math.max(1, height) < config.portraitBelowAspect ? "portrait" : "landscape";
}

export interface TileDims {
  width: number;
  height: number;
  depth: number;
}

export interface TilePose {
  visible: boolean;
  /** On the hand rail: x is the slot in tile widths from the rail centre, y is 1 when the tile is selected. */
  rail: boolean;
  /** On the rail: which row the tile is in, counted up from the bottom, and how many rows the hand is using. */
  row: number;
  rows: number;
  x: number;
  y: number;
  z: number;
  /** Rotation about x, applied first, then about y. Radians. */
  rx: number;
  ry: number;
  scale: number;
  /** Half extents of the tile's footprint on the ground, which is also its contact shadow. 0 for none. */
  shadowX: number;
  shadowZ: number;
  /** Face to show, null for a blank face. */
  kind: string | null;
  /** The seat the tile belongs to, or last came from: where it appears from. */
  seat: number;
  /** 1 for the tile that was just discarded. */
  emphasis: number;
}

const HALF_PI = Math.PI / 2;

function hiddenPose(): TilePose {
  return { visible: false, rail: false, row: 0, rows: 1, x: 0, y: 0, z: 0, rx: 0, ry: 0, scale: 1, shadowX: 0, shadowZ: 0, kind: null, seat: -1, emphasis: 0 };
}

/** Tiles in one full row of the hand: fourteen shared between the rows. */
export function railPerRow(config: LayoutConfig): number {
  return Math.ceil(14 / Math.max(1, config.rail.rows));
}

/** Width of the widest row the rail must hold, in tile widths: a full row with the drawn tile standing apart at its end. */
export function railUnits(config: LayoutConfig): number {
  return (railPerRow(config) - 1) * config.rail.pitch + config.rail.drawnGap + 1;
}

/** How many discards the river has room for. */
export function riverCapacity(config: LayoutConfig): number {
  return config.river.cols * config.river.rows;
}

interface Atom {
  tiles: Tile[];
  meld: boolean;
}

export function layoutTable(model: TableModel, config: LayoutConfig, dims: TileDims, selectedId: number): TilePose[] {
  const poses: TilePose[] = [];
  for (let i = 0; i < TILE_COUNT; i++) poses.push(hiddenPose());

  /** A tile lying on the ground, face up if its face is known, face down if not. */
  const lay = function (tile: Tile, x: number, z: number, scale: number, seat: number): void {
    const pose = poses[tile.id];
    const kind = model.kinds[tile.id];
    pose.visible = true;
    pose.rail = false;
    pose.x = x;
    pose.y = (dims.depth * scale) / 2;
    pose.z = z;
    pose.rx = kind === null ? HALF_PI : -HALF_PI;
    pose.ry = 0;
    pose.scale = scale;
    pose.shadowX = (dims.width * scale) / 2;
    pose.shadowZ = (dims.height * scale) / 2;
    pose.kind = kind;
    pose.seat = seat;
    pose.emphasis = 0;
  };

  // ---------------------------------------------------------------- the river

  for (let k = 0; k < model.river.length; k++) {
    const entry = model.river[k];
    const col = k % config.river.cols;
    const row = Math.floor(k / config.river.cols);
    lay(entry.tile, config.river.x + (col - (config.river.cols - 1) / 2) * config.pitch, config.river.z + row * config.rowPitch, 1, entry.seat);
  }
  if (model.lastDiscard !== null) poses[model.lastDiscard.id].emphasis = 1;

  // ---------------------------------------------------------------- each seat's melds and bonus tiles

  for (let seat = 0; seat < SEATS; seat++) {
    const seatModel = model.seats[seat];
    for (const zone of config.seats[seat].flows) {
      const atoms: Atom[] = [];
      if (zone.kind !== "melds") for (const tile of seatModel.bonus) atoms.push({ tiles: [tile], meld: false });
      if (zone.kind !== "bonus") for (const meld of seatModel.melds) atoms.push({ tiles: meld.tiles, meld: true });
      placeFlow(zone, atoms, seat);
    }
  }

  // ---------------------------------------------------------------- the player's hand, on the rail

  // Tiles fill rows of railPerRow from the left, in hand order; the last row
  // is the bottom one. The rows share a left edge and the block is centred.
  // The drawn tile stands a gap apart from the tile before it.
  const own = model.seats[PLAYER];
  const n = own.concealed.length;
  const perRow = railPerRow(config);
  const rowsUsed = Math.max(1, Math.ceil(n / perRow));
  const drawnLast = n > 0 && own.drawnId >= 0 && own.concealed[n - 1].id === own.drawnId;
  const xs: number[] = [];
  let widest = 0;
  for (let i = 0; i < n; i++) {
    const x = (i % perRow) * config.rail.pitch + (drawnLast && i === n - 1 ? config.rail.drawnGap : 0);
    xs.push(x);
    if (x > widest) widest = x;
  }
  for (let i = 0; i < n; i++) {
    const tile = own.concealed[i];
    const pose = poses[tile.id];
    pose.visible = true;
    pose.rail = true;
    pose.row = rowsUsed - 1 - Math.floor(i / perRow);
    pose.rows = rowsUsed;
    pose.x = xs[i] - widest / 2;
    pose.y = tile.id === selectedId ? 1 : 0;
    pose.z = 0;
    pose.rx = 0;
    pose.ry = 0;
    pose.scale = 1;
    pose.shadowX = 0;
    pose.shadowZ = 0;
    pose.kind = model.kinds[tile.id];
    pose.seat = PLAYER;
    pose.emphasis = 0;
  }
  return poses;

  function placeFlow(zone: FlowZone, atoms: Atom[], seat: number): void {
    if (atoms.length === 0) return;
    const step = config.pitch * zone.scale;
    const gap = config.meldGap * zone.scale;
    // Break the atoms into rows. A meld is never split; bonus tiles pack tight.
    const rows: { atoms: Atom[]; offsets: number[]; width: number }[] = [];
    let row = { atoms: [] as Atom[], offsets: [] as number[], width: 0 };
    for (const atom of atoms) {
      const width = atom.tiles.length * step;
      let at = row.width;
      if (row.atoms.length > 0 && (atom.meld || row.atoms[row.atoms.length - 1].meld)) at += gap;
      if (row.atoms.length > 0 && at + width > zone.width + 1e-9) {
        rows.push(row);
        row = { atoms: [], offsets: [], width: 0 };
        at = 0;
      }
      row.atoms.push(atom);
      row.offsets.push(at);
      row.width = at + width;
    }
    rows.push(row);
    // More rows than the zone has room for are squeezed into the room there is.
    const rowPitch = rows.length > zone.rows && rows.length > 1 ? (zone.rowPitch * (zone.rows - 1)) / (rows.length - 1) : zone.rowPitch;
    for (let r = 0; r < rows.length; r++) {
      let start = zone.x;
      if (zone.align === "right") start = zone.x + zone.width - rows[r].width;
      else if (zone.align === "centre") start = zone.x + (zone.width - rows[r].width) / 2;
      for (let a = 0; a < rows[r].atoms.length; a++) {
        const tiles = rows[r].atoms[a].tiles;
        for (let j = 0; j < tiles.length; j++) {
          lay(tiles[j], start + rows[r].offsets[a] + (j + 0.5) * step, zone.z + r * rowPitch, zone.scale, seat);
        }
      }
    }
  }
}

export interface LayoutBounds {
  /** Corners of everything tiles can occupy, as x, y, z. */
  points: number[][];
  /** Anchors of the portrait cards, as x, y, z. */
  cards: number[][];
  /** The flat extent of those corners: min x, max x, min z, max z. */
  extent: number[];
}

/** Everything the camera has to keep in view. */
export function layoutBounds(config: LayoutConfig, dims: TileDims): LayoutBounds {
  const points: number[][] = [];
  const extent = [Infinity, -Infinity, Infinity, -Infinity];
  const box = function (x0: number, x1: number, z0: number, z1: number, height: number): void {
    for (const x of [x0, x1]) {
      for (const z of [z0, z1]) {
        points.push([x, 0, z]);
        points.push([x, height, z]);
      }
    }
    extent[0] = Math.min(extent[0], x0);
    extent[1] = Math.max(extent[1], x1);
    extent[2] = Math.min(extent[2], z0);
    extent[3] = Math.max(extent[3], z1);
  };
  const river = config.river;
  const half = ((river.cols - 1) * config.pitch + dims.width) / 2;
  box(river.x - half, river.x + half, river.z - dims.height / 2, river.z + (river.rows - 1) * config.rowPitch + dims.height / 2, dims.depth);
  for (const seat of config.seats) {
    for (const zone of seat.flows) {
      const h = (dims.height * zone.scale) / 2;
      box(zone.x, zone.x + zone.width, zone.z - h, zone.z + (zone.rows - 1) * zone.rowPitch + h, dims.depth * zone.scale);
    }
  }
  const cards: number[][] = [];
  for (const seat of config.seats) if (seat.card !== null) cards.push([seat.card[0], 0, seat.card[1]]);
  return { points: points, cards: cards, extent: extent };
}

/** The ground rectangle of each zone and of the river, for checking that a layout's parts do not collide. */
export function layoutRegions(config: LayoutConfig, dims: TileDims): { name: string; rect: number[] }[] {
  const regions: { name: string; rect: number[] }[] = [];
  const river = config.river;
  const half = ((river.cols - 1) * config.pitch + dims.width) / 2;
  regions.push({ name: "river", rect: [river.x - half, river.x + half, river.z - dims.height / 2, river.z + (river.rows - 1) * config.rowPitch + dims.height / 2] });
  for (let seat = 0; seat < config.seats.length; seat++) {
    const flows = config.seats[seat].flows;
    for (let f = 0; f < flows.length; f++) {
      const zone = flows[f];
      const h = (dims.height * zone.scale) / 2;
      regions.push({ name: "seat " + seat + " " + zone.kind, rect: [zone.x, zone.x + zone.width, zone.z - h, zone.z + (zone.rows - 1) * zone.rowPitch + h] });
    }
  }
  return regions;
}
