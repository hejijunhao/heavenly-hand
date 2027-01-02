// Fits the camera to the screen and works out the hand rail.
//
// The table is fitted into what is left of the viewport after the safe-area
// insets, the margins and the strip the player's hand takes at the bottom.
// The hand rail is a line across the bottom of the screen, on a plane close
// to the camera where one tile width is a set number of CSS pixels.

import { Euler, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { railUnits } from "./layout";
import type { TableLayoutConfig, TileDims } from "./layout";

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
  /** World position of the rail's centre, at the middle height of a resting tile. */
  origin: Vector3;
  /** World-space step for one tile width along the rail, and for one up the screen. */
  right: Vector3;
  up: Vector3;
  quaternion: Quaternion;
  /** Distance the lift of a selected tile covers, in world units. */
  lift: number;
}

export interface CameraFit {
  rail: Rail;
  /** The rectangle the table was fitted into, in CSS pixels: left, top, right, bottom. */
  tableRect: number[];
}

const DEG = Math.PI / 180;

export function fitCamera(camera: PerspectiveCamera, config: TableLayoutConfig, dims: TileDims, viewport: Viewport): CameraFit {
  const cam = config.camera;
  const W = Math.max(1, viewport.width);
  const H = Math.max(1, viewport.height);
  const safeLeft = viewport.insetLeft;
  const safeRight = W - viewport.insetRight;
  const safeBottom = H - viewport.insetBottom;

  // The rail first: it decides how much of the height the table gets.
  const tilt = config.rail.tiltDeg * DEG;
  const tilePx = Math.max(8, Math.min(config.rail.maxTilePx, (safeRight - safeLeft - 2 * config.rail.sidePx) / railUnits(config)));
  const railHeightPx = tilePx * (dims.height * Math.cos(tilt) + dims.depth * Math.sin(tilt));
  const rect = [
    safeLeft + cam.marginPx.side,
    viewport.insetTop + cam.marginPx.top,
    safeRight - cam.marginPx.side,
    safeBottom - config.rail.bottomPx - railHeightPx - cam.marginPx.gap,
  ];
  if (rect[3] < rect[1] + 20) rect[3] = rect[1] + 20;
  if (rect[2] < rect[0] + 20) rect[2] = rect[0] + 20;

  camera.fov = cam.fov;
  camera.aspect = W / H;
  camera.near = cam.near;
  camera.far = cam.far;
  const pitch = cam.pitch * DEG;
  const back = new Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const target = new Vector3(cam.target[0], cam.target[1], cam.target[2]);

  const corners: Vector3[] = [];
  for (const x of [-cam.fit.halfWidth, cam.fit.halfWidth]) {
    for (const z of [cam.fit.zFar, cam.fit.zNear]) {
      corners.push(new Vector3(x, 0, z));
      corners.push(new Vector3(x, cam.fit.height, z));
    }
  }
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
  /** Bounds of the fit box on screen: left, top, right, bottom. */
  const bounds = function (): number[] {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const corner of corners) {
      projected.copy(corner).project(camera);
      const px = (projected.x * 0.5 + 0.5) * W;
      const py = (1 - (projected.y * 0.5 + 0.5)) * H;
      if (px < b[0]) b[0] = px;
      if (py < b[1]) b[1] = py;
      if (px > b[2]) b[2] = px;
      if (py > b[3]) b[3] = py;
    }
    return b;
  };
  // The view is shifted so the table sits in the middle of its rectangle, then
  // the camera is pulled back until the table is inside it. A few rounds settle both.
  let distance = 60;
  for (let round = 0; round < 6; round++) {
    let lo = 5;
    let hi = 400;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      place(mid);
      const b = bounds();
      if (b[2] - b[0] <= rect[2] - rect[0] && b[3] - b[1] <= rect[3] - rect[1]) hi = mid;
      else lo = mid;
    }
    distance = hi;
    place(distance);
    const b = bounds();
    offsetX += (b[0] + b[2]) / 2 - (rect[0] + rect[2]) / 2;
    offsetY += (b[1] + b[3]) / 2 - (rect[1] + rect[3]) / 2;
  }
  place(distance);

  // The rail plane: far enough from the camera that one world unit is tilePx pixels.
  const railDistance = H / (2 * Math.tan((cam.fov * DEG) / 2) * tilePx);
  const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const forward = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2).negate();
  // Screen position of the rail centre, relative to the optical centre (which the view offset moved).
  const centreX = (safeLeft + safeRight) / 2 - (W / 2 - offsetX);
  const centreY = safeBottom - config.rail.bottomPx - railHeightPx / 2 - (H / 2 - offsetY);
  const origin = camera.position
    .clone()
    .addScaledVector(forward, railDistance)
    .addScaledVector(right, centreX / tilePx)
    .addScaledVector(up, -centreY / tilePx);
  const quaternion = camera.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(-tilt, 0, 0)));

  return {
    rail: { tilePx: tilePx, origin: origin, right: right, up: up, quaternion: quaternion, lift: config.rail.lift },
    tableRect: rect,
  };
}
