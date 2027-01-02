// Tells a tap from a flick. Pure arithmetic on where and when a finger went
// down and came up; the thresholds are in config/feel.json.

export interface GestureConfig {
  tapSlopPx: number;
  tapMaxMs: number;
  flickMinPx: number;
  flickMaxMs: number;
  /** A flick must travel this many times further up than sideways. */
  flickUpRatio: number;
}

export interface PointerSample {
  x: number;
  y: number;
  /** Milliseconds. */
  t: number;
}

export type Gesture = "tap" | "flickUp" | "none";

/** `travel` is the furthest the finger got from where it went down. */
export function classifyGesture(down: PointerSample, up: PointerSample, travel: number, config: GestureConfig): Gesture {
  const dt = up.t - down.t;
  const dx = up.x - down.x;
  const rise = down.y - up.y;
  if (rise >= config.flickMinPx && rise >= Math.abs(dx) * config.flickUpRatio && dt <= config.flickMaxMs) return "flickUp";
  if (travel <= config.tapSlopPx && dt <= config.tapMaxMs) return "tap";
  return "none";
}
