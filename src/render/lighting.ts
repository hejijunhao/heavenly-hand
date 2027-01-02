// The light rig both the tiles and the table are shaded with, as one GLSL
// chunk and the uniforms it reads. Every value comes from theme data.
//
// In words, so a port can rebuild it:
//   diffuse  = albedo * (fill + sun + lamp)
//     fill   a sky colour above blending to a ground colour below, by the normal's height
//     sun    one directional light, wrapped so it reaches a little round the side
//     lamp   one point light with inverse-square falloff set by a radius (off when its colour is black)
//   gloss    a blurred environment image looked up along the reflection, stronger at
//            grazing angles, blurrier at low gloss; plus a lamp highlight
//   rim      a fresnel term in the theme's rim colour
// There is no clearcoat and no shadow map.

import { Color, Vector3 } from "three";
import type { IUniform, Texture } from "three";
import type { SceneConfig } from "../theme/types";

export const LIGHTING_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunWrap;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uLampPos;
uniform vec3 uLampColor;
uniform float uLampRadius;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform sampler2D uEnv;
uniform float uEnvStrength;

vec2 envUv(vec3 d) {
  return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, acos(clamp(d.y, -1.0, 1.0)) * 0.31830989);
}

vec3 shade(vec3 albedo, vec3 N, vec3 V, vec3 P, float gloss) {
  float sun = clamp((dot(N, uSunDir) + uSunWrap) / (1.0 + uSunWrap), 0.0, 1.0);
  vec3 fill = mix(uGroundColor, uSkyColor, N.y * 0.5 + 0.5);
  vec3 toLamp = uLampPos - P;
  float d2 = dot(toLamp, toLamp);
  vec3 L = toLamp * inversesqrt(d2);
  float falloff = 1.0 / (1.0 + d2 / (uLampRadius * uLampRadius));
  float lamp = clamp((dot(N, L) + 0.3) / 1.3, 0.0, 1.0) * falloff;
  vec3 color = albedo * (fill + uSunColor * sun + uLampColor * lamp);

  float facing = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - facing, 5.0);
  vec3 R = reflect(-V, N);
  vec3 env = texture2D(uEnv, envUv(R), (1.0 - gloss) * 5.0).rgb;
  color += env * uEnvStrength * gloss * (0.25 + 0.75 * fresnel);
  vec3 H = normalize(L + V);
  color += uLampColor * falloff * gloss * pow(max(dot(N, H), 0.0), mix(8.0, 90.0, gloss));
  color += uRimColor * pow(1.0 - facing, uRimPower) * (0.3 + gloss);
  return color;
}
`;

export interface LightingUniforms {
  [name: string]: IUniform;
}

export function createLightingUniforms(): LightingUniforms {
  return {
    uSunDir: { value: new Vector3(0, 1, 0) },
    uSunColor: { value: new Color() },
    uSunWrap: { value: 0.3 },
    uSkyColor: { value: new Color() },
    uGroundColor: { value: new Color() },
    uLampPos: { value: new Vector3() },
    uLampColor: { value: new Color() },
    uLampRadius: { value: 10 },
    uRimColor: { value: new Color() },
    uRimPower: { value: 3 },
    uEnv: { value: null },
    uEnvStrength: { value: 1 },
  };
}

/** Writes a theme's light rig into a set of lighting uniforms. */
export function applyLighting(uniforms: LightingUniforms, scene: SceneConfig, environment: Texture): void {
  (uniforms.uSunDir.value as Vector3).set(scene.sun.direction[0], scene.sun.direction[1], scene.sun.direction[2]).normalize();
  (uniforms.uSunColor.value as Color).set(scene.sun.color).multiplyScalar(scene.sun.intensity);
  uniforms.uSunWrap.value = scene.sun.wrap;
  (uniforms.uSkyColor.value as Color).set(scene.fill.sky).multiplyScalar(scene.fill.intensity);
  (uniforms.uGroundColor.value as Color).set(scene.fill.ground).multiplyScalar(scene.fill.intensity);
  (uniforms.uLampPos.value as Vector3).set(scene.lamp.position[0], scene.lamp.position[1], scene.lamp.position[2]);
  (uniforms.uLampColor.value as Color).set(scene.lamp.color).multiplyScalar(scene.lamp.intensity);
  uniforms.uLampRadius.value = scene.lamp.radius;
  (uniforms.uRimColor.value as Color).set(scene.rim.color).multiplyScalar(scene.rim.strength);
  uniforms.uRimPower.value = scene.rim.power;
  uniforms.uEnv.value = environment;
  uniforms.uEnvStrength.value = scene.environment.strength;
}
