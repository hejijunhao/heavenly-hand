// Touch-first input on the canvas: tap a tile of the hand to select it, tap it
// again or flick it up to discard. Pointer events cover touch, pen and mouse.
//
// This module knows nothing about the game. It reports what was tapped or
// flicked; the app decides what that means.

import { classifyGesture } from "./gestures";
import type { GestureConfig, PointerSample } from "./gestures";

export interface TouchCallbacks {
  /** The tile of the hand under a point, or -1. */
  pick(x: number, y: number): number;
  /** A tap. tileId is -1 when it was not on a tile. */
  onTap(tileId: number): void;
  /** An upward flick that started on a tile. */
  onFlick(tileId: number): void;
}

export interface TouchInput {
  dispose(): void;
}

export function attachTouch(element: HTMLElement, config: GestureConfig, callbacks: TouchCallbacks): TouchInput {
  let active = -1;
  let down: PointerSample = { x: 0, y: 0, t: 0 };
  let downTile = -1;
  let travel = 0;

  const local = function (event: PointerEvent): PointerSample {
    const box = element.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, t: event.timeStamp };
  };
  const onDown = function (event: PointerEvent): void {
    if (active !== -1) return;
    active = event.pointerId;
    down = local(event);
    downTile = callbacks.pick(down.x, down.y);
    travel = 0;
    event.preventDefault();
  };
  const onMove = function (event: PointerEvent): void {
    if (event.pointerId !== active) return;
    const at = local(event);
    const distance = Math.sqrt((at.x - down.x) * (at.x - down.x) + (at.y - down.y) * (at.y - down.y));
    if (distance > travel) travel = distance;
  };
  const onUp = function (event: PointerEvent): void {
    if (event.pointerId !== active) return;
    active = -1;
    onMoveEnd(local(event));
  };
  const onMoveEnd = function (up: PointerSample): void {
    const distance = Math.sqrt((up.x - down.x) * (up.x - down.x) + (up.y - down.y) * (up.y - down.y));
    if (distance > travel) travel = distance;
    const gesture = classifyGesture(down, up, travel, config);
    if (gesture === "flickUp" && downTile >= 0) callbacks.onFlick(downTile);
    else if (gesture === "tap") callbacks.onTap(downTile);
  };
  const onCancel = function (event: PointerEvent): void {
    if (event.pointerId === active) active = -1;
  };

  element.addEventListener("pointerdown", onDown);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onUp);
  element.addEventListener("pointercancel", onCancel);
  return {
    dispose: function (): void {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onCancel);
    },
  };
}
