// The table: one rounded slab, one draw call. Its top carries the theme's
// table texture (teak, grain, ring stains, the felt inset and the occlusion
// where felt meets frame, all baked by scripts/build-assets.ts). The shader
// adds the shared light rig, a polished gloss on the teak and none on the
// felt, and a fine grain of noise so the felt reads as cloth.

import { Color, Mesh, ShaderMaterial, Vector4 } from "three";
import type { Texture } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Theme } from "../theme/types";
import type { TableLayoutConfig } from "./layout";
import { LIGHTING_GLSL, applyLighting, createLightingUniforms } from "./lighting";

const VERTEX = /* glsl */ `
uniform vec4 uBounds;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vUv = vec2((world.x - uBounds.x) / (uBounds.y - uBounds.x), (world.z - uBounds.z) / (uBounds.w - uBounds.z));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform vec4 uFelt;
uniform float uTeakGloss;
uniform float uFeltGloss;
uniform float uFeltNoise;
uniform vec3 uSideColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vUv;
${LIGHTING_GLSL}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  float top = smoothstep(0.3, 0.8, N.y);
  vec3 albedo = mix(uSideColor, texture2D(uMap, clamp(vUv, 0.0, 1.0)).rgb, top);
  vec2 inFelt = step(uFelt.xy, vUv) * step(vUv, uFelt.zw);
  float felt = inFelt.x * inFelt.y * top;
  albedo *= 1.0 + (hash(floor(vWorld.xz * 24.0)) - 0.5) * uFeltNoise * felt;
  vec3 color = shade(albedo, N, V, vWorld, mix(uTeakGloss, uFeltGloss, felt));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Table {
  mesh: Mesh;
  setTheme(theme: Theme, environment: Texture, map: Texture): void;
  dispose(): void;
}

export function createTable(config: TableLayoutConfig): Table {
  const t = config.table;
  const depth = t.zNear - t.zFar;
  const geometry = new RoundedBoxGeometry(t.halfWidth * 2, t.thickness, depth, 3, t.radius);
  geometry.translate(0, -t.thickness / 2, (t.zNear + t.zFar) / 2);
  const uniforms = Object.assign(createLightingUniforms(), {
    uMap: { value: null as Texture | null },
    uBounds: { value: new Vector4(-t.halfWidth, t.halfWidth, t.zFar, t.zNear) },
    uFelt: { value: new Vector4(t.frame / (t.halfWidth * 2), t.frame / depth, 1 - t.frame / (t.halfWidth * 2), 1 - t.frame / depth) },
    uTeakGloss: { value: 0.4 },
    uFeltGloss: { value: 0.02 },
    uFeltNoise: { value: 0.06 },
    uSideColor: { value: new Color() },
  });
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh: mesh,
    setTheme: function (theme: Theme, environment: Texture, map: Texture): void {
      applyLighting(uniforms, theme.scene, environment);
      uniforms.uMap.value = map;
      uniforms.uTeakGloss.value = theme.table.teakGloss;
      uniforms.uFeltGloss.value = theme.table.feltGloss;
      uniforms.uFeltNoise.value = theme.table.feltNoise;
      (uniforms.uSideColor.value as Color).set(theme.table.teak);
    },
    dispose: function (): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
