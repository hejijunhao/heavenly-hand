// Loads themes, tilesets and opponents from config/, and maps the asset paths
// they name to URLs in the build. Assets are fetched by relative URL, so the
// game runs from a file bundle (Capacitor) as well as from a server.

import opponentsJson from "../../config/opponents.json";
import stormLantern from "../../config/themes/storm-lantern.json";
import sunshower from "../../config/themes/sunshower.json";
import firstTableBone from "../../config/tilesets/first-table-bone.json";
import firstTableBoneLayout from "../../assets/tiles/first-table-bone/atlas.json";
import type { AtlasLayout, Opponent, OpponentsConfig, Theme, Tileset } from "./types";

export const DEFAULT_THEME = "sunshower";

export const THEMES: Theme[] = [sunshower, stormLantern];
export const TILESETS: Tileset[] = [firstTableBone];
export const OPPONENTS: OpponentsConfig = opponentsJson;

const LAYOUTS: { [path: string]: AtlasLayout } = {
  "tiles/first-table-bone/atlas.json": firstTableBoneLayout,
};

// Every deliverable file under assets/, by its path there. Vite copies each
// to the build and gives back its URL; nothing is fetched until it is used.
const ASSET_URLS = import.meta.glob("../../assets/**/*.{webp,woff2}", { query: "?url", import: "default", eager: true }) as {
  [path: string]: string;
};

/** URL for a path under assets/, or null when there is no such file. */
export function assetUrl(path: string): string | null {
  const url = ASSET_URLS["../../assets/" + path];
  return url === undefined ? null : url;
}

export function findTheme(id: string): Theme {
  for (const theme of THEMES) if (theme.id === id) return theme;
  return THEMES[0];
}

export function findTileset(id: string): Tileset {
  for (const tileset of TILESETS) if (tileset.id === id) return tileset;
  return TILESETS[0];
}

export function layoutOf(tileset: Tileset): AtlasLayout {
  return LAYOUTS[tileset.layout];
}

export function findOpponent(id: string): Opponent {
  for (const opponent of OPPONENTS.opponents) if (opponent.id === id) return opponent;
  return OPPONENTS.opponents[0];
}

/** The opponent sitting at a seat, 1 to 3. */
export function opponentAt(seat: number): Opponent {
  return findOpponent(OPPONENTS.seats[seat - 1]);
}

/** The portrait for an opponent in a theme, falling back to the default theme's art. */
export function portraitUrl(theme: Theme, opponent: Opponent): string {
  const own = assetUrl("portraits/" + theme.ui.portraits + "/" + opponent.portrait);
  if (own !== null) return own;
  const fallback = assetUrl("portraits/" + findTheme(DEFAULT_THEME).ui.portraits + "/" + opponent.portrait);
  return fallback === null ? "" : fallback;
}
