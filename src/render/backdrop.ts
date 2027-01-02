// What is seen past the edge of the table: one large plane below it, out of
// focus by construction. A radial wash from the theme's inner colour to its
// outer colour, with slow soft dapples of light moving over it. Unlit; one
// draw call.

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
varying vec3 vWorld;
void main() {
  float r = clamp(length(vWorld.xz * vec2(0.022, 0.034)), 0.0, 1.0);
  vec3 color = mix(uInner, uOuter, smoothstep(0.1, 1.0, r));
  vec2 p = vWorld.xz * uDappleScale;
  float dapple = sin(p.x * 2.3 + uTime * 0.21) * sin(p.y * 1.9 - uTime * 0.17) + sin((p.x + p.y) * 1.3 + uTime * 0.13);
  color += uDapple * uDappleStrength * smoothstep(0.55, 1.5, dapple);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Backdrop {
  mesh: Mesh;
  setTheme(theme: Theme): void;
  update(seconds: number): void;
  dispose(): void;
}

export function createBackdrop(depthBelow: number): Backdrop {
  const geometry = new PlaneGeometry(600, 600);
  geometry.rotateX(-Math.PI / 2);
  const uniforms = {
    uInner: { value: new Color() },
    uOuter: { value: new Color() },
    uDapple: { value: new Color() },
    uDappleStrength: { value: 0 },
    uDappleScale: { value: 0.1 },
    uTime: { value: 0 },
  };
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: uniforms });
  const mesh = new Mesh(geometry, material);
  mesh.position.y = -depthBelow;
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
