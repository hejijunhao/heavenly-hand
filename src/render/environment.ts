// The environment image the gloss reflects: a sky dome with one bright
// source, drawn from a handful of theme numbers onto a small canvas. It is
// not an asset. A port redraws it from the same numbers.
//
// The image is equirectangular, zenith at the top. The bright source sits in
// the direction of the theme's sun (or, for a lamp-lit theme, its lamp).

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping, SRGBColorSpace } from "three";
import type { Texture } from "three";
import type { SceneConfig } from "../theme/types";

const WIDTH = 256;
const HEIGHT = 128;

export function createEnvironment(scene: SceneConfig): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext("2d") as CanvasRenderingContext2D;
  const env = scene.environment;

  const sky = g.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, env.zenith);
  sky.addColorStop(0.46, env.horizon);
  sky.addColorStop(0.56, env.ground);
  sky.addColorStop(1, env.ground);
  g.fillStyle = sky;
  g.fillRect(0, 0, WIDTH, HEIGHT);

  // Where the bright source is on the image.
  const lampLit = scene.lamp.intensity > scene.sun.intensity;
  const d = lampLit ? scene.lamp.position : scene.sun.direction;
  const length = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
  const u = Math.atan2(d[2] / length, d[0] / length) / (2 * Math.PI) + 0.5;
  const v = Math.acos(Math.max(-1, Math.min(1, d[1] / length))) / Math.PI;
  const radius = env.sunSize * HEIGHT;
  // Drawn three times so that a source near the seam wraps round.
  for (const shift of [-1, 0, 1]) {
    const cx = (u + shift) * WIDTH;
    const cy = v * HEIGHT;
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, radius * 4);
    glow.addColorStop(0, env.sunColor);
    glow.addColorStop(0.25, env.sunColor);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = env.sunGlow;
    g.fillStyle = glow;
    g.fillRect(cx - radius * 4, cy - radius * 4, radius * 8, radius * 8);
    g.globalAlpha = 1;
    g.fillStyle = env.sunColor;
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fill();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}
