// Fits the camera to the screen and works out the hand rail.
//
// The play space (the river, every seat's zone and the portrait cards) is
// fitted into what is left of the viewport after the safe-area insets, the
// margins and the strip the player's hand takes at the bottom. The hand rail
// is a line across the bottom of the screen, on a plane a fixed short
// distance in front of the camera. Tiles on it are scaled so that one tile
// width is a set number of CSS pixels, whatever the screen: as wide as the
// rows allow, up to about 50. In portrait the hand is two rows of seven; in
// landscape one row of fourteen. The same code serves both layouts; only
// the numbers differ.

import { Euler, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { layoutBounds, railUnits } from "./layout";
import type { LayoutConfig, TileDims } from "./layout";

export interface Viewport {
  /** CSS pixels. */
  width: number;
  height: number;
  insetTop: number;
  insetRight: number;
  insetBottom: number;
  insetLeft: number;
}

export interface Rail {
  /** CSS pixels per tile width on the rail. */
  tilePx: number;
  /** Size of a tile on the rail, as a fraction of a tile in the play space. */
  scale: number;
  /** World position of the rail's centre, at the middle height of a resting tile. */
  origin: Vector3;
  /** Unit steps in the world: along the rail, up the screen, and towards the camera. */
  right: Vector3;
  up: Vector3;
  toCamera: Vector3;
  quaternion: Quaternion;
  /** Distance from one row of the hand up to the next, in rail tile widths. */
  rowPitch: number;
  /** A selected tile is drawn this much larger again, this far above the top row in use (in rail tile widths). */
  selectScale: number;
  selectLift: number;
  /** Furthest a selected tile's centre may be from the rail centre, in rail tile widths, so that it stays on screen. */
  selectReach: number;
}

export interface CameraFit {
  rail: Rail;
  /** The rectangle the play space was fitted into, in CSS pixels: left, top, right, bottom. */
  tableRect: number[];
  /** Screen position of each seat's portrait card, by seat. Null for the player. */
  cards: (number[] | null)[];
  /** Top of the hand row, in CSS pixels from the top of the viewport. */
  handTop: number;
}

const DEG = Math.PI / 180;

export function fitCamera(camera: PerspectiveCamera, config: LayoutConfig, dims: TileDims, viewport: Viewport): CameraFit {
  const cam = config.camera;
  const W = Math.max(1, viewport.width);
  const H = Math.max(1, viewport.height);
  const safeLeft = viewport.insetLeft;
  const safeRight = Math.max(safeLeft + 1, W - viewport.insetRight);
  const safeBottom = H - viewport.insetBottom;

  // The rail first: it decides how much of the height the play space gets.
  const tilt = config.rail.tiltDeg * DEG;
  const railWidth = Math.max(1, safeRight - safeLeft - 2 * config.rail.sidePx);
  const heightUnits = dims.height * Math.cos(tilt) + dims.depth * Math.sin(tilt);
  const rows = Math.max(1, config.rail.rows);
  // As wide as the row allows, but the whole hand takes no more than its share of the height.
  const tallest = (Math.max(0, safeBottom - viewport.insetTop) * config.rail.maxHeightFraction - (rows - 1) * config.rail.rowGapPx) / (rows * heightUnits);
  let tilePx = Math.max(4, Math.min(config.rail.maxTilePx, railWidth / railUnits(config), tallest));
  const railHeightPx = rows * tilePx * heightUnits + (rows - 1) * config.rail.rowGapPx;
  // Between the play space and the hand there is room for a selected tile shown enlarged, when it is shown above the rows.
  const previewPx = config.rail.selectGapPx >= 0 ? config.rail.selectGapPx + tilePx * dims.height * config.rail.selectScale + 6 : 0;
  const rect = [
    safeLeft + cam.marginPx.side,
    viewport.insetTop + cam.marginPx.top,
    safeRight - cam.marginPx.side,
    safeBottom - config.rail.bottomPx - railHeightPx - Math.max(cam.marginPx.gap, previewPx),
  ];
  if (rect[3] < rect[1] + 20) rect[3] = rect[1] + 20;
  if (rect[2] < rect[0] + 20) rect[2] = rect[0] + 20;

  camera.fov = cam.fov;
  camera.aspect = W / H;
  camera.near = cam.near;
  camera.far = cam.far;
  const pitch = cam.pitch * DEG;
  const back = new Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const bounds = layoutBounds(config, dims);
  const target = new Vector3((bounds.extent[0] + bounds.extent[1]) / 2, 0, (bounds.extent[2] + bounds.extent[3]) / 2);
  const corners: Vector3[] = bounds.points.map(function (p: number[]): Vector3 {
    return new Vector3(p[0], p[1], p[2]);
  });
  const anchors: Vector3[] = bounds.cards.map(function (p: number[]): Vector3 {
    return new Vector3(p[0], p[1], p[2]);
  });

  const projected = new Vector3();
  let offsetX = 0;
  let offsetY = 0;
  const place = function (distance: number): void {
    camera.position.copy(target).addScaledVector(back, distance);
    camera.lookAt(target);
    camera.setViewOffset(W, H, offsetX, offsetY, W, H);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };
  const toScreen = function (point: Vector3): number[] {
    projected.copy(point).project(camera);
    return [(projected.x * 0.5 + 0.5) * W, (1 - (projected.y * 0.5 + 0.5)) * H];
  };
  /** Bounds on screen of the tiles' space and of the cards with their labels: left, top, right, bottom. */
  const screenBounds = function (): number[] {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const corner of corners) {
      const at = toScreen(corner);
      if (at[0] < b[0]) b[0] = at[0];
      if (at[1] < b[1]) b[1] = at[1];
      if (at[0] > b[2]) b[2] = at[0];
      if (at[1] > b[3]) b[3] = at[1];
    }
    for (const anchor of anchors) {
      const at = toScreen(anchor);
      if (at[0] - cam.cardPx.halfWidth < b[0]) b[0] = at[0] - cam.cardPx.halfWidth;
      if (at[1] - cam.cardPx.up < b[1]) b[1] = at[1] - cam.cardPx.up;
      if (at[0] + cam.cardPx.halfWidth > b[2]) b[2] = at[0] + cam.cardPx.halfWidth;
      if (at[1] + cam.cardPx.down > b[3]) b[3] = at[1] + cam.cardPx.down;
    }
    return b;
  };
  // The view is shifted to put the play space where it belongs in its
  // rectangle, then the camera is pulled back until it is inside. A few
  // rounds settle both.
  let distance = 60;
  for (let round = 0; round < 6; round++) {
    let lo = 4;
    let hi = 500;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      place(mid);
      const b = screenBounds();
      if (b[2] - b[0] <= rect[2] - rect[0] && b[3] - b[1] <= rect[3] - rect[1]) hi = mid;
      else lo = mid;
    }
    distance = hi;
    place(distance);
    const b = screenBounds();
    offsetX += (b[0] + b[2]) / 2 - (rect[0] + rect[2]) / 2;
    offsetY += cam.align === "bottom" ? b[3] - rect[3] : (b[1] + b[3]) / 2 - (rect[1] + rect[3]) / 2;
  }
  place(distance);

  // ---------------------------------------------------------------- the rail

  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const toCamera = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
  const quaternion = camera.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(-tilt, 0, 0)));
  const halfUnits = (railUnits(config) - 1) / 2;
  const origin = new Vector3();
  const corner = new Vector3();
  // The middle of the bottom row.
  let centreY = safeBottom - config.rail.bottomPx - (tilePx * heightUnits) / 2;
  /** Distance between rows, in rail tile widths. */
  const rowPitch = function (): number {
    return heightUnits + config.rail.rowGapPx / tilePx;
  };
  // World units per CSS pixel on the rail plane.
  const unitsPerPx = (2 * config.rail.distance * Math.tan((cam.fov * DEG) / 2)) / H;
  let scale = tilePx * unitsPerPx;
  /** Puts the rail's centre on the safe width's middle at centreY, and sizes its tiles to tilePx pixels. */
  const placeRail = function (): void {
    scale = tilePx * unitsPerPx;
    // Relative to the optical centre, which the view offset moved.
    const dx = (safeLeft + safeRight) / 2 - (W / 2 - offsetX);
    const dy = centreY - (H / 2 - offsetY);
    origin.copy(camera.position).addScaledVector(toCamera, -config.rail.distance).addScaledVector(right, dx * unitsPerPx).addScaledVector(up, -dy * unitsPerPx);
  };
  /** Screen bounds of a full hand on the rail, thickness and tilt included: left, top, right, bottom. */
  const railBounds = function (): number[] {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    // The two ends of the bottom row and of the top row.
    for (const level of [0, rows - 1]) {
      for (const slot of [-halfUnits, halfUnits]) {
        for (let i = 0; i < 8; i++) {
          corner.set(((i & 1) - 0.5) * dims.width, (((i >> 1) & 1) - 0.5) * dims.height, (((i >> 2) & 1) - 0.5) * dims.depth);
          corner.multiplyScalar(scale).applyQuaternion(quaternion).add(origin).addScaledVector(right, slot * scale).addScaledVector(up, level * rowPitch() * scale);
          const at = toScreen(corner);
          if (at[0] < b[0]) b[0] = at[0];
          if (at[1] < b[1]) b[1] = at[1];
          if (at[0] > b[2]) b[2] = at[0];
          if (at[1] > b[3]) b[3] = at[1];
        }
      }
    }
    return b;
  };
  // A tile off to the side of the view shows its edge, so a hand is a little
  // wider on screen than its slots. Measure it and shrink until it fits.
  let handTop = 0;
  for (let round = 0; round < 5; round++) {
    placeRail();
    const b = railBounds();
    const widest = Math.max((safeLeft + safeRight) / 2 - b[0], b[2] - (safeLeft + safeRight) / 2);
    if (widest > railWidth / 2) tilePx *= (railWidth / 2 / widest) * 0.999;
    centreY += safeBottom - config.rail.bottomPx - b[3];
  }
  placeRail();
  handTop = railBounds()[1];

  const tileHeightPx = tilePx * dims.height;
  const selectLiftPx = tileHeightPx / 2 + config.rail.selectGapPx + (tileHeightPx * config.rail.selectScale) / 2;
  const cards: (number[] | null)[] = [];
  for (const seat of config.seats) {
    cards.push(seat.card === null ? null : toScreen(new Vector3(seat.card[0], 0, seat.card[1])));
  }

  return {
    rail: {
      tilePx: tilePx,
      scale: scale,
      origin: origin,
      right: right,
      up: up,
      toCamera: toCamera,
      quaternion: quaternion,
      rowPitch: rowPitch(),
      selectScale: config.rail.selectScale,
      selectLift: Math.max(0, selectLiftPx) / tilePx,
      // A little over half its width: off to the side a tile shows its edge face as well.
      selectReach: Math.max(0, railWidth / 2 / tilePx - config.rail.selectScale * 0.62),
    },
    tableRect: rect,
    cards: cards,
    handTop: handTop,
  };
}
