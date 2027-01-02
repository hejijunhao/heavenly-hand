// The ground: one large plane, one draw call, unlit. There is no table.
//   - a radial wash from the theme's inner colour out to its outer colour
//   - slow soft dapples of light moving over it
//   - the centre: a soft-edged disc in the theme's centre colour where the
//     discards lie, with a faint lit rim. Its place and size come from the
//     layout, so it follows the river in portrait and in landscape.

import { Color, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import type { Theme } from "../theme/types";

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uInner;
uniform vec3 uOuter;
uniform vec3 uDapple;
uniform float uDappleStrength;
uniform float uDappleScale;
uniform float uTime;
uniform vec2 uCentre;
uniform vec2 uRadius;
uniform vec3 uCentreColor;
uniform float uCentreMix;
uniform vec3 uRimColor;
varying vec3 vWorld;
void main() {
  float r = clamp(length((vWorld.xz - uCentre) * 0.02), 0.0, 1.0);
  vec3 color = mix(uInner, uOuter, smoothstep(0.1, 1.0, r));
  vec2 p = vWorld.xz * uDappleScale;
  float dapple = sin(p.x * 2.3 + uTime * 0.21) * sin(p.y * 1.9 - uTime * 0.17) + sin((p.x + p.y) * 1.3 + uTime * 0.13);
  float e = length((vWorld.xz - uCentre) / uRadius);
  color = mix(color, uCentreColor, (1.0 - smoothstep(0.72, 1.0, e)) * uCentreMix);
  color += uRimColor * smoothstep(0.62, 0.92, e) * (1.0 - smoothstep(0.92, 1.3, e));
  color += uDapple * uDappleStrength * smoothstep(0.55, 1.5, dapple);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Backdrop {
  mesh: Mesh;
  setTheme(theme: Theme): void;
  /** Where the centre disc is on the ground and how large: x, z, and a radius along each. */
  setCentre(x: number, z: number, radiusX: number, radiusZ: number): void;
  update(seconds: number): void;
  dispose(): void;
}

export function createBackdrop(): Backdrop {
  const geometry = new PlaneGeometry(1600, 1600);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = {
    uInner: { value: new Color() },
    uOuter: { value: new Color() },
    uDapple: { value: new Color() },
    uDappleStrength: { value: 0 },
    uDappleScale: { value: 0.1 },
    uTime: { value: 0 },
    uCentre: { value: [0, 0] },
    uRadius: { value: [10, 10] },
    uCentreColor: { value: new Color() },
    uCentreMix: { value: 1 },
    uRimColor: { value: new Color() },
  };
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh: mesh,
    setTheme: function (theme: Theme): void {
      const b = theme.scene.backdrop;
      uniforms.uInner.value.set(b.inner);
      uniforms.uOuter.value.set(b.outer);
      uniforms.uDapple.value.set(b.dapple);
      uniforms.uDappleStrength.value = b.dappleStrength;
      uniforms.uDappleScale.value = b.dappleScale;
      uniforms.uCentreColor.value.set(theme.scene.centre.color);
      uniforms.uCentreMix.value = theme.scene.centre.mix;
      uniforms.uRimColor.value.set(theme.scene.centre.rim).multiplyScalar(theme.scene.centre.rimStrength);
    },
    setCentre: function (x: number, z: number, radiusX: number, radiusZ: number): void {
      uniforms.uCentre.value = [x, z];
      uniforms.uRadius.value = [radiusX, radiusZ];
    },
    update: function (seconds: number): void {
      uniforms.uTime.value = seconds;
    },
    dispose: function (): void {
      geometry.dispose();
      material.dispose();
    },
  };
}
