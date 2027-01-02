// Light rain as one Points object, one draw call.
//
// Each point is a bead that falls from a height onto the ground and then
// becomes a short expanding splash ring where it lands. The whole cycle runs
// in the vertex shader from one time uniform, so nothing is updated per
// particle on the CPU. Count, colour, size, speed and slant are theme data; the
// area rained on is the play space of the layout in use.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial } from "three";
import type { RainConfig } from "../theme/types";

const VERTEX = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform float uFall;
uniform float uSplash;
uniform float uHeight;
uniform float uSize;
uniform float uSplashSize;
uniform vec2 uSlant;
uniform vec2 uArea;
uniform vec2 uOrigin;
uniform float uPixelsPerUnit;
varying float vSplash;
void main() {
  float cycle = uFall + uSplash;
  float t = fract(uTime / cycle * (0.8 + 0.4 * aSeed.z) + aSeed.z * 7.31) * cycle;
  vec3 p = vec3(uOrigin.x + (aSeed.x - 0.5) * uArea.x, 0.03, uOrigin.y + (aSeed.y - 0.5) * uArea.y);
  float size = uSize;
  vSplash = -1.0;
  if (t < uFall) {
    float h = uHeight * (1.0 - t / uFall);
    p.y += h;
    p.xz += uSlant * h;
  } else {
    vSplash = (t - uFall) / uSplash;
    size = uSplashSize * (0.3 + 0.7 * vSplash);
  }
  vec4 view = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = max(1.0, size * uPixelsPerUnit / -view.z);
  // A point sprite has one depth. Pull it towards the camera by its own size so
  // the table it lies on does not cut the lower half away.
  vec4 nearer = projectionMatrix * vec4(view.xyz * (1.0 - size / length(view.xyz)), 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uFlatten;
varying float vSplash;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  // A splash lies on the table, so it is seen as an ellipse.
  if (vSplash >= 0.0) c.y *= uFlatten;
  float r = length(c) * 2.0;
  float a;
  if (vSplash < 0.0) {
    // A bead: a soft disc with a bright core.
    a = (1.0 - smoothstep(0.55, 1.0, r)) * (0.55 + 0.45 * (1.0 - smoothstep(0.0, 0.5, length(c + vec2(0.12, 0.12)) * 2.0)));
  } else {
    // A splash: a ring that thins and fades as it grows.
    a = (smoothstep(0.6, 0.8, r) - smoothstep(0.85, 1.0, r)) * (1.0 - vSplash) * 0.6;
  }
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Rain {
  points: Points;
  setConfig(config: RainConfig): void;
  /** The patch of ground rained on: its middle (x, z) and its width and depth. */
  setArea(x: number, z: number, width: number, depth: number): void;
  /** `flatten` is 1 / sin(camera pitch): how much a circle on the table is squashed on screen. */
  update(seconds: number, pixelsPerUnit: number, flatten: number): void;
  dispose(): void;
}

/** A small fixed-seed generator, so the rain looks the same on every run. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return function (): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRain(maxCount: number): Rain {
  const geometry = new BufferGeometry();
  const seeds = new Float32Array(maxCount * 3);
  const next = random(148);
  for (let i = 0; i < seeds.length; i++) seeds[i] = next();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(maxCount * 3), 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 3));
  const uniforms = {
    uTime: { value: 0 },
    uFall: { value: 1 },
    uSplash: { value: 0.3 },
    uHeight: { value: 12 },
    uSize: { value: 0.15 },
    uSplashSize: { value: 0.8 },
    uSlant: { value: [0, 0] },
    uArea: { value: [40, 20] },
    uOrigin: { value: [0, 0] },
    uPixelsPerUnit: { value: 500 },
    uColor: { value: new Color() },
    uOpacity: { value: 0.8 },
    uFlatten: { value: 1.3 },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: uniforms,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return {
    points: points,
    setConfig: function (config: RainConfig): void {
      geometry.setDrawRange(0, Math.min(maxCount, config.count));
      uniforms.uFall.value = config.fallSeconds;
      uniforms.uSplash.value = config.splashSeconds;
      uniforms.uHeight.value = config.height;
      uniforms.uSize.value = config.size;
      uniforms.uSplashSize.value = config.splashSize;
      uniforms.uSlant.value = [config.slant[0], config.slant[1]];
      uniforms.uColor.value.set(config.color);
      uniforms.uOpacity.value = config.opacity;
      material.blending = config.additive ? AdditiveBlending : NormalBlending;
    },
    setArea: function (x: number, z: number, width: number, depth: number): void {
      uniforms.uOrigin.value = [x, z];
      uniforms.uArea.value = [width, depth];
    },
    update: function (seconds: number, pixelsPerUnit: number, flatten: number): void {
      uniforms.uTime.value = seconds;
      uniforms.uPixelsPerUnit.value = pixelsPerUnit;
      uniforms.uFlatten.value = flatten;
    },
    dispose: function (): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
