import { describe, expect, it } from "vitest";
import feel from "../config/feel.json";
import { classifyGesture } from "../src/input/gestures";

const config = feel.input;
const at = (x: number, y: number, t: number) => ({ x: x, y: y, t: t });

describe("gestures", () => {
  it("a short still press is a tap", () => {
    expect(classifyGesture(at(100, 300, 0), at(102, 301, 90), 3, config)).toBe("tap");
  });

  it("a quick move up is a flick", () => {
    expect(classifyGesture(at(100, 300, 0), at(104, 240, 140), 60, config)).toBe("flickUp");
    expect(classifyGesture(at(100, 300, 0), at(100, 300 - config.flickMinPx, 100), config.flickMinPx, config)).toBe("flickUp");
  });

  it("a move down or sideways is neither", () => {
    expect(classifyGesture(at(100, 300, 0), at(100, 360, 140), 60, config)).toBe("none");
    expect(classifyGesture(at(100, 300, 0), at(180, 270, 140), 85, config)).toBe("none");
  });

  it("a slow drag up is not a flick, and a long press is not a tap", () => {
    expect(classifyGesture(at(100, 300, 0), at(100, 230, config.flickMaxMs + 1), 70, config)).toBe("none");
    expect(classifyGesture(at(100, 300, 0), at(100, 300, config.tapMaxMs + 1), 0, config)).toBe("none");
  });

  it("a press that wandered away and came back is not a tap", () => {
    expect(classifyGesture(at(100, 300, 0), at(101, 300, 200), config.tapSlopPx + 20, config)).toBe("none");
  });

  it("a rise just short of a flick is still a tap only if the finger barely moved", () => {
    const rise = config.flickMinPx - 1;
    expect(classifyGesture(at(100, 300, 0), at(100, 300 - rise, 100), rise, config)).toBe(rise <= config.tapSlopPx ? "tap" : "none");
  });
});
