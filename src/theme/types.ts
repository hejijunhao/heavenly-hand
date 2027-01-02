// The shape of the data in config/themes, config/tilesets and the atlas layout.
// A theme is data only: switching theme changes no code. Colours are sRGB hex.

export interface SunConfig {
  /** Direction towards the light, world space. */
  direction: number[];
  color: string;
  intensity: number;
  /** Wrapped diffuse: 0 is plain Lambert, higher lets light reach round the side. */
  wrap: number;
}

export interface FillConfig {
  sky: string;
  ground: string;
  intensity: number;
}

export interface LampConfig {
  position: number[];
  color: string;
  /** 0 switches the lamp off. */
  intensity: number;
  /** Distance at which the lamp has fallen to half. */
  radius: number;
}

export interface RimConfig {
  color: string;
  strength: number;
  power: number;
}

/** The numbers the environment image is drawn from: a sky dome with one bright source. */
export interface EnvironmentConfig {
  zenith: string;
  horizon: string;
  ground: string;
  sunColor: string;
  /** Radius of the bright source as a fraction of the image height. */
  sunSize: number;
  sunGlow: number;
  strength: number;
}

export interface BackdropConfig {
  inner: string;
  outer: string;
  dapple: string;
  dappleStrength: number;
  dappleScale: number;
}

export interface ShadowConfig {
  color: string;
  opacity: number;
}

export interface RainConfig {
  count: number;
  color: string;
  opacity: number;
  /** Bead size in world units. */
  size: number;
  fallSeconds: number;
  splashSeconds: number;
  splashSize: number;
  height: number;
  /** Sideways drift per unit of fall, x and z. */
  slant: number[];
  /** Width and depth of the area rained on. */
  area: number[];
  /** Add the rain to what is behind it (bright rain on a dark scene) instead of painting over it. */
  additive: boolean;
}

export interface SceneConfig {
  clear: string;
  exposure: number;
  sun: SunConfig;
  fill: FillConfig;
  lamp: LampConfig;
  rim: RimConfig;
  environment: EnvironmentConfig;
  backdrop: BackdropConfig;
  shadow: ShadowConfig;
  rain: RainConfig;
}

export interface TableLook {
  /** Path under assets/. */
  texture: string;
  teak: string;
  teakLight: string;
  teakDark: string;
  felt: string;
  feltDark: string;
  stain: string;
  teakGloss: number;
  feltGloss: number;
  feltNoise: number;
}

export interface FontFile {
  family: string;
  /** A CSS font-weight, or a range for a variable font: "400", "100 900". */
  weight: string;
  /** Path under assets/. */
  path: string;
}

export interface UiLook {
  /** "hairline" or "tally". */
  stroke: string;
  colors: { [name: string]: string };
  fonts: {
    display: string;
    body: string;
    displayVariation: string;
    displayWeight: number;
    displayTracking: string;
    /** The bundled files these families come from. */
    files: FontFile[];
  };
  /** Folder under assets/portraits/. A missing file falls back to the default theme's. */
  portraits: string;
  /** CSS filter per opponent id, for a card regraded from another theme's art. */
  portraitFilters: { [opponent: string]: string };
}

export interface Theme {
  id: string;
  name: string;
  tileset: string;
  /** Which of the tileset's backs to show. */
  tileBack: string;
  /** Multiplied into the back, so one back image can serve a darker theme. */
  tileBackTint: string;
  scene: SceneConfig;
  table: TableLook;
  ui: UiLook;
}

export interface TileGeometryConfig {
  width: number;
  height: number;
  depth: number;
  radius: number;
  segments: number;
}

export interface TileMaterialConfig {
  /** Edge colour of the face layer and of the back layer. */
  edgeFront: string;
  edgeBack: string;
  /** Fraction of the thickness that is face layer. */
  edgeSplit: number;
  edgeGlow: string;
  edgeGlowStrength: number;
  faceGloss: number;
  backGloss: number;
  edgeGloss: number;
}

export interface Tileset {
  id: string;
  name: string;
  placeholder: boolean;
  /** Paths under assets/. */
  atlas: string;
  layout: string;
  geometry: TileGeometryConfig;
  material: TileMaterialConfig;
}

/** A rectangle in atlas pixels: x, y, width, height. */
export type AtlasRect = number[];

export interface AtlasLayout {
  image: string;
  width: number;
  height: number;
  /** One cell per kind code. */
  cells: { [kind: string]: AtlasRect };
  backs: { [name: string]: AtlasRect };
  blank: AtlasRect;
}

export interface Opponent {
  id: string;
  name: string;
  /** AI profile id in config/ai.json. */
  profile: string;
  /** File name under assets/portraits/<theme>/. */
  portrait: string;
}

export interface OpponentsConfig {
  /** Opponent id at seat 1 (right), 2 (across), 3 (left). */
  seats: string[];
  opponents: Opponent[];
}
