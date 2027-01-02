// All 148 tiles as one instanced mesh, one draw call, with one more instanced
// mesh for their contact shadows.
//
// The mesh is a rounded box. Its shader is small and described here in words:
//   - the front of the box shows the tile's atlas cell (one vec4 per instance);
//     the back shows the tileset's back cell, tinted by the theme; the edge is
//     two flat colours, face layer in front and back layer behind
//   - shading is the shared light rig in lighting.ts, with a gloss value per
//     part (face, back, edge)
//   - the edge picks up a fresnel-weighted glow, the light through a thin tile
//   - an emphasised tile (the last discard, a selected tile) is warmed a little
// Tiles move between poses with an eased, slightly arced tween. A tile that
// comes into play appears from its seat: an opponent's from that seat's
// portrait card, the player's from the end of the hand rail. Squash and
// stretch, tumbles and hit-stop are M3.

import {
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";
import type { PerspectiveCamera, Texture } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TILE_COUNT } from "../table/model";
import type { TileAtlas } from "../theme/atlas";
import type { Theme, Tileset } from "../theme/types";
import type { Rail } from "./camera";
import type { TilePose } from "./layout";
import { LIGHTING_GLSL, applyLighting, createLightingUniforms } from "./lighting";

export interface MotionConfig {
  moveMs: number;
  drawMs: number;
  discardMs: number;
  dealMs: number;
  dealStaggerMs: number;
  railMs: number;
  arc: number;
  selectMs: number;
}

const TILE_VERTEX = /* glsl */ `
attribute vec4 aCell;
attribute float aWarm;
uniform vec2 uSize;
uniform vec4 uBackCell;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocalNormal;
varying float vLocalZ;
varying vec2 vFaceUv;
varying vec2 vBackUv;
varying float vWarm;

void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vLocalNormal = normal;
  vLocalZ = position.z;
  vec2 f = position.xy / uSize + 0.5;
  vFaceUv = vec2(mix(aCell.x, aCell.z, f.x), mix(aCell.w, aCell.y, f.y));
  vBackUv = vec2(mix(uBackCell.z, uBackCell.x, f.x), mix(uBackCell.w, uBackCell.y, f.y));
  vWarm = aWarm;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const TILE_FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec3 uBackTint;
uniform vec3 uEdgeFront;
uniform vec3 uEdgeBack;
uniform float uSplitZ;
uniform vec3 uEdgeGlow;
uniform float uFaceGloss;
uniform float uBackGloss;
uniform float uEdgeGloss;
uniform vec3 uWarmColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocalNormal;
varying float vLocalZ;
varying vec2 vFaceUv;
varying vec2 vBackUv;
varying float vWarm;
${LIGHTING_GLSL}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  float front = smoothstep(0.5, 0.85, vLocalNormal.z);
  float back = smoothstep(0.5, 0.85, -vLocalNormal.z);
  vec3 edge = mix(uEdgeBack * uBackTint, uEdgeFront, smoothstep(uSplitZ - 0.012, uSplitZ + 0.012, vLocalZ));
  vec3 albedo = mix(edge, texture2D(uAtlas, vFaceUv).rgb, front);
  albedo = mix(albedo, texture2D(uAtlas, vBackUv).rgb * uBackTint, back);
  float gloss = mix(mix(uEdgeGloss, uFaceGloss, front), uBackGloss, back);
  vec3 color = shade(albedo, N, V, vWorld, gloss);
  float grazing = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  color += uEdgeGlow * grazing * (1.0 - front);
  color += uWarmColor * vWarm * (0.35 + 0.65 * front);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SHADOW_VERTEX = /* glsl */ `
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

// A soft-edged rounded rectangle, darkest under the tile.
const SHADOW_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec2 d = abs(vUv - 0.5) * 2.0;
  float edge = max(d.x, d.y);
  float corner = length(max(d - 0.55, 0.0)) / 0.45;
  float a = 1.0 - smoothstep(0.55, 1.0, max(edge * 0.999, 0.55 + corner * 0.45));
  gl_FragColor = vec4(uColor, a * uOpacity * vAlpha);
  #include <colorspace_fragment>
}
`;

interface TileState {
  /** Where the tile is now. */
  position: Vector3;
  quaternion: Quaternion;
  scale: number;
  fromPosition: Vector3;
  fromQuaternion: Quaternion;
  fromScale: number;
  toPosition: Vector3;
  toQuaternion: Quaternion;
  toScale: number;
  /** Milliseconds on the render clock. */
  start: number;
  duration: number;
  arc: number;
  moving: boolean;
  visible: boolean;
  kind: string | null;
  shadowX: number;
  shadowZ: number;
  restY: number;
  warm: number;
  warmTarget: number;
  /** On the hand rail, and where its slot is there (a selected tile is shown away from its slot). */
  onRail: boolean;
  slot: Vector3;
  slotScale: number;
}

export interface TileSyncOptions {
  /** Move everything at once, with no tween. */
  snap: boolean;
  /** The sync follows a deal: tiles arrive staggered by their place in the deal. */
  deal: boolean;
}

export interface Tiles {
  mesh: InstancedMesh;
  shadows: InstancedMesh;
  /** Moves tiles towards a new layout. `origins` is where a tile of each seat appears from. */
  sync(poses: TilePose[], rail: Rail, origins: Vector3[], nowMs: number, options: TileSyncOptions): void;
  /** Advances the tweens and writes the instance buffers. */
  update(nowMs: number, dtMs: number): void;
  /** True while any tile is still moving. */
  busy(): boolean;
  setTheme(theme: Theme, environment: Texture, backName: string): void;
  /** The tile's box on screen in CSS pixels (left, top, right, bottom), or null when it is not shown. */
  screenRect(id: number, camera: PerspectiveCamera, width: number, height: number): number[] | null;
  /** The box of a hand tile's slot on the rail, which is where it rests when it is not selected. */
  slotRect(id: number, camera: PerspectiveCamera, width: number, height: number): number[] | null;
  dispose(): void;
}

function easeOut(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

export function createTiles(tileset: Tileset, atlas: TileAtlas, atlasTexture: Texture, motion: MotionConfig): Tiles {
  const dims = tileset.geometry;
  const geometry = new RoundedBoxGeometry(dims.width, dims.height, dims.depth, dims.segments, dims.radius);

  const uniforms = Object.assign(createLightingUniforms(), {
    uAtlas: { value: atlasTexture },
    uSize: { value: [dims.width, dims.height] },
    uBackCell: { value: new Vector4() },
    uBackTint: { value: new Color(1, 1, 1) },
    uEdgeFront: { value: new Color(tileset.material.edgeFront) },
    uEdgeBack: { value: new Color(tileset.material.edgeBack) },
    uSplitZ: { value: dims.depth / 2 - dims.depth * tileset.material.edgeSplit },
    uEdgeGlow: { value: new Color(tileset.material.edgeGlow).multiplyScalar(tileset.material.edgeGlowStrength) },
    uFaceGloss: { value: tileset.material.faceGloss },
    uBackGloss: { value: tileset.material.backGloss },
    uEdgeGloss: { value: tileset.material.edgeGloss },
    uWarmColor: { value: new Color() },
  });
  const material = new ShaderMaterial({ vertexShader: TILE_VERTEX, fragmentShader: TILE_FRAGMENT, uniforms: uniforms });
  const mesh = new InstancedMesh(geometry, material, TILE_COUNT);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;

  const cells = new InstancedBufferAttribute(new Float32Array(TILE_COUNT * 4), 4);
  const warms = new InstancedBufferAttribute(new Float32Array(TILE_COUNT), 1);
  cells.setUsage(DynamicDrawUsage);
  warms.setUsage(DynamicDrawUsage);
  geometry.setAttribute("aCell", cells);
  geometry.setAttribute("aWarm", warms);

  // Shadows: a unit quad lying on the table, scaled per tile to its footprint.
  const shadowGeometry = new PlaneGeometry(1, 1);
  shadowGeometry.rotateX(-Math.PI / 2);
  const shadowUniforms = { uColor: { value: new Color() }, uOpacity: { value: 0.5 } };
  const shadowMaterial = new ShaderMaterial({
    vertexShader: SHADOW_VERTEX,
    fragmentShader: SHADOW_FRAGMENT,
    uniforms: shadowUniforms,
    transparent: true,
    depthWrite: false,
  });
  const shadows = new InstancedMesh(shadowGeometry, shadowMaterial, TILE_COUNT);
  shadows.instanceMatrix.setUsage(DynamicDrawUsage);
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  const shadowAlpha = new InstancedBufferAttribute(new Float32Array(TILE_COUNT), 1);
  shadowAlpha.setUsage(DynamicDrawUsage);
  shadowGeometry.setAttribute("aAlpha", shadowAlpha);

  const states: TileState[] = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    states.push({
      position: new Vector3(),
      quaternion: new Quaternion(),
      scale: 0,
      fromPosition: new Vector3(),
      fromQuaternion: new Quaternion(),
      fromScale: 0,
      toPosition: new Vector3(),
      toQuaternion: new Quaternion(),
      toScale: 0,
      start: 0,
      duration: 0,
      arc: 0,
      moving: false,
      visible: false,
      kind: null,
      shadowX: 0,
      shadowZ: 0,
      restY: 0,
      warm: 0,
      warmTarget: 0,
      onRail: false,
      slot: new Vector3(),
      slotScale: 1,
    });
  }

  const blank = atlas.blankUv();
  const setCell = function (id: number, kind: string | null): void {
    const uv = kind === null ? blank : atlas.uv(kind);
    cells.setXYZW(id, uv[0], uv[1], uv[2], uv[3]);
    cells.needsUpdate = true;
  };
  for (let i = 0; i < TILE_COUNT; i++) setCell(i, null);

  const euler = new Euler(0, 0, 0, "YXZ");
  const targetPosition = new Vector3();
  const targetQuaternion = new Quaternion();
  const matrix = new Matrix4();
  const scaleVector = new Vector3();
  const zero = new Matrix4().makeScale(0, 0, 0);
  const corner = new Vector3();
  let moving = 0;

  const boxOnScreen = function (position: Vector3, quaternion: Quaternion, scale: number, camera: PerspectiveCamera, width: number, height: number): number[] {
    const rect = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      corner.set(((i & 1) - 0.5) * dims.width, (((i >> 1) & 1) - 0.5) * dims.height, (((i >> 2) & 1) - 0.5) * dims.depth);
      corner.multiplyScalar(scale).applyQuaternion(quaternion).add(position).project(camera);
      const x = (corner.x * 0.5 + 0.5) * width;
      const y = (1 - (corner.y * 0.5 + 0.5)) * height;
      if (x < rect[0]) rect[0] = x;
      if (y < rect[1]) rect[1] = y;
      if (x > rect[2]) rect[2] = x;
      if (y > rect[3]) rect[3] = y;
    }
    return rect;
  };

  const tiles: Tiles = {
    mesh: mesh,
    shadows: shadows,

    sync: function (poses: TilePose[], rail: Rail, origins: Vector3[], nowMs: number, options: TileSyncOptions): void {
      for (let id = 0; id < TILE_COUNT; id++) {
        const pose = poses[id];
        const state = states[id];
        if (!pose.visible) {
          if (state.visible) {
            state.visible = false;
            state.moving = false;
            state.scale = 0;
            state.warm = 0;
            state.warmTarget = 0;
          }
          continue;
        }
        let targetScale = pose.scale;
        state.onRail = pose.rail;
        if (pose.rail) {
          state.slot.copy(rail.origin).addScaledVector(rail.right, pose.x * rail.scale).addScaledVector(rail.up, pose.row * rail.rowPitch * rail.scale);
          state.slotScale = rail.scale;
          targetPosition.copy(state.slot);
          targetScale = rail.scale;
          if (pose.y > 0) {
            // Selected: shown larger, above the top row of the hand, brought in from the screen edge if need be.
            const x = Math.max(-rail.selectReach, Math.min(rail.selectReach, pose.x));
            targetScale = rail.scale * rail.selectScale;
            targetPosition
              .copy(rail.origin)
              .addScaledVector(rail.right, x * rail.scale)
              .addScaledVector(rail.up, ((pose.rows - 1) * rail.rowPitch + rail.selectLift) * rail.scale)
              .addScaledVector(rail.toCamera, 0.5 * rail.scale);
          }
          targetQuaternion.copy(rail.quaternion);
        } else {
          targetPosition.set(pose.x, pose.y, pose.z);
          euler.set(pose.rx, pose.ry, 0, "YXZ");
          targetQuaternion.setFromEuler(euler);
        }
        if (state.kind !== pose.kind || !state.visible) {
          state.kind = pose.kind;
          setCell(id, pose.kind);
        }
        state.shadowX = pose.shadowX;
        state.shadowZ = pose.shadowZ;
        state.restY = pose.y;
        state.warmTarget = pose.rail ? pose.y : pose.emphasis;

        const appearing = !state.visible;
        const same =
          !appearing &&
          state.toScale === targetScale &&
          state.toPosition.distanceToSquared(targetPosition) < 1e-8 &&
          Math.abs(state.toQuaternion.dot(targetQuaternion)) > 0.999999;
        if (same) continue;

        const wasOnRail = state.visible && state.toScale > 0 && Math.abs(state.toQuaternion.dot(rail.quaternion)) > 0.999999;
        state.visible = true;
        state.toPosition.copy(targetPosition);
        state.toQuaternion.copy(targetQuaternion);
        state.toScale = targetScale;
        if (options.snap) {
          state.position.copy(targetPosition);
          state.quaternion.copy(targetQuaternion);
          state.scale = targetScale;
          state.moving = false;
          continue;
        }
        if (appearing) {
          const origin = pose.seat >= 0 && pose.seat < origins.length ? origins[pose.seat] : targetPosition;
          state.position.copy(origin);
          state.quaternion.copy(targetQuaternion);
          state.scale = targetScale * 0.35;
        }
        state.fromPosition.copy(state.position);
        state.fromQuaternion.copy(state.quaternion);
        state.fromScale = state.scale;
        const distance = state.fromPosition.distanceTo(targetPosition);
        const withinRail = pose.rail && wasOnRail;
        let duration = motion.moveMs;
        let delay = 0;
        if (appearing && options.deal) {
          duration = motion.dealMs;
          // Tiles are dealt four at a time in wall order, so the id gives the order.
          delay = Math.floor(Math.min(id, 52) / 4) * motion.dealStaggerMs;
        } else if (appearing) {
          duration = motion.drawMs;
        } else if (withinRail) {
          duration = pose.y > 0 || distance < 0.6 ? motion.selectMs : motion.railMs;
        } else if (!pose.rail && pose.emphasis > 0) {
          duration = motion.discardMs;
        }
        state.start = nowMs + delay;
        state.duration = duration;
        state.arc = withinRail ? 0 : motion.arc * Math.min(1, distance / 5) * Math.min(1, targetScale * 2);
        state.moving = true;
      }
    },

    update: function (nowMs: number, dtMs: number): void {
      moving = 0;
      const warmStep = Math.min(1, dtMs / 90);
      let warmChanged = false;
      for (let id = 0; id < TILE_COUNT; id++) {
        const state = states[id];
        if (!state.visible) {
          mesh.setMatrixAt(id, zero);
          shadows.setMatrixAt(id, zero);
          continue;
        }
        if (state.moving) {
          const raw = state.duration <= 0 ? 1 : (nowMs - state.start) / state.duration;
          if (raw >= 1) {
            state.position.copy(state.toPosition);
            state.quaternion.copy(state.toQuaternion);
            state.scale = state.toScale;
            state.moving = false;
          } else if (raw > 0) {
            const t = easeOut(raw);
            state.position.lerpVectors(state.fromPosition, state.toPosition, t);
            state.position.y += state.arc * Math.sin(Math.PI * t);
            state.quaternion.slerpQuaternions(state.fromQuaternion, state.toQuaternion, t);
            state.scale = state.fromScale + (state.toScale - state.fromScale) * t;
            moving++;
          } else {
            // Waiting for its turn in a staggered deal.
            moving++;
          }
        }
        const waiting = state.moving && nowMs < state.start && state.fromScale < state.toScale;
        const scale = waiting ? 0 : state.scale;
        scaleVector.set(scale, scale, scale);
        matrix.compose(state.position, state.quaternion, scaleVector);
        mesh.setMatrixAt(id, matrix);

        if (state.shadowX > 0 && scale > 0) {
          // The shadow fades as the tile leaves the table.
          const height = Math.max(0, state.position.y - state.restY);
          const alpha = Math.max(0, 1 - height / 2.5);
          const spread = 1.35 + height * 0.25;
          scaleVector.set(state.shadowX * 2 * spread, 1, state.shadowZ * 2 * spread);
          targetPosition.set(state.position.x, 0.01, state.position.z);
          matrix.compose(targetPosition, IDENTITY, scaleVector);
          shadows.setMatrixAt(id, matrix);
          shadowAlpha.setX(id, alpha);
        } else {
          shadows.setMatrixAt(id, zero);
        }

        if (state.warm !== state.warmTarget) {
          state.warm += (state.warmTarget - state.warm) * warmStep;
          if (Math.abs(state.warm - state.warmTarget) < 0.01) state.warm = state.warmTarget;
          warmChanged = true;
        }
        warms.setX(id, state.warm);
      }
      mesh.instanceMatrix.needsUpdate = true;
      shadows.instanceMatrix.needsUpdate = true;
      shadowAlpha.needsUpdate = true;
      if (warmChanged || moving > 0) warms.needsUpdate = true;
    },

    busy: function (): boolean {
      return moving > 0;
    },

    setTheme: function (theme: Theme, environment: Texture, backName: string): void {
      applyLighting(uniforms, theme.scene, environment);
      const back = atlas.backUv(backName);
      (uniforms.uBackCell.value as Vector4).set(back[0], back[1], back[2], back[3]);
      (uniforms.uBackTint.value as Color).set(theme.tileBackTint);
      (uniforms.uWarmColor.value as Color).set(theme.scene.sun.color).multiplyScalar(0.16);
      shadowUniforms.uColor.value.set(theme.scene.shadow.color);
      shadowUniforms.uOpacity.value = theme.scene.shadow.opacity;
    },

    screenRect: function (id: number, camera: PerspectiveCamera, width: number, height: number): number[] | null {
      const state = states[id];
      if (!state || !state.visible) return null;
      return boxOnScreen(state.toPosition, state.toQuaternion, state.toScale, camera, width, height);
    },

    slotRect: function (id: number, camera: PerspectiveCamera, width: number, height: number): number[] | null {
      const state = states[id];
      if (!state || !state.visible || !state.onRail) return null;
      return boxOnScreen(state.slot, state.toQuaternion, state.slotScale, camera, width, height);
    },

    dispose: function (): void {
      geometry.dispose();
      material.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
    },
  };
  return tiles;
}

const IDENTITY = new Quaternion();
