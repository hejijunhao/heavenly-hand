import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { KIND_CODES } from "../src/core/index";
import { atlasProblems, createAtlas } from "../src/theme/atlas";
import { DEFAULT_THEME, OPPONENTS, THEMES, TILESETS, assetUrl, findOpponent, findTheme, findTileset, layoutOf, opponentAt, portraitUrl } from "../src/theme/themes";
import type { AtlasLayout } from "../src/theme/types";
import { defaultCatalog } from "../src/data/catalog";
import { findProfile } from "../src/core/index";

const ASSETS = resolve(__dirname, "../assets");

/** The shape of a value: its keys and the types under them, without the values. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.length === 0 ? [] : [shape(value[0])];
  if (value !== null && typeof value === "object") {
    const out: { [key: string]: unknown } = {};
    for (const key of Object.keys(value as object).sort()) out[key] = shape((value as { [key: string]: unknown })[key]);
    return out;
  }
  return typeof value;
}

function hexColours(value: unknown, path: string, bad: string[]): void {
  if (typeof value === "string" && value.startsWith("#") && !/^#[0-9A-Fa-f]{6}$/.test(value)) bad.push(path + " = " + value);
  else if (Array.isArray(value)) value.forEach((item, i) => hexColours(item, path + "[" + i + "]", bad));
  else if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value as object)) hexColours((value as { [key: string]: unknown })[key], path + "." + key, bad);
  }
}

describe("the atlas interface", () => {
  const tileset = findTileset("first-table-bone");
  const layout = layoutOf(tileset);
  const atlas = createAtlas(layout, "atlas.webp");

  it("has a cell for all 46 kinds, two backs and a blank, inside the image and apart", () => {
    expect(KIND_CODES).toHaveLength(46);
    expect(atlasProblems(layout, KIND_CODES)).toEqual([]);
    expect(Object.keys(layout.cells).sort()).toEqual(KIND_CODES.slice().sort());
    expect(Object.keys(layout.backs).sort()).toEqual(["green", "honey"]);
  });

  it("matches the image that is shipped", () => {
    expect(existsSync(resolve(ASSETS, tileset.atlas))).toBe(true);
    expect(existsSync(resolve(ASSETS, tileset.atlas.replace(".webp", ".png")))).toBe(true);
    // A PNG states its size in bytes 16 to 23.
    const png = readFileSync(resolve(ASSETS, tileset.atlas.replace(".webp", ".png")));
    expect(png.readUInt32BE(16)).toBe(layout.width);
    expect(png.readUInt32BE(20)).toBe(layout.height);
  });

  it("answers with a distinct UV rectangle inside 0 to 1 for every kind", () => {
    const seen = new Set<string>();
    for (const kind of KIND_CODES) {
      const uv = atlas.uv(kind);
      expect(uv).toHaveLength(4);
      for (const value of uv) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      expect(uv[2]).toBeGreaterThan(uv[0]);
      expect(uv[3]).toBeGreaterThan(uv[1]);
      seen.add(uv.join(","));
    }
    expect(seen.size).toBe(46);
    expect(seen.has(atlas.blankUv().join(","))).toBe(false);
    expect(seen.has(atlas.backUv("honey").join(","))).toBe(false);
  });

  it("gives the blank face for a hidden or unknown kind, and a back for an unknown back name", () => {
    expect(atlas.uv(null)).toEqual(atlas.blankUv());
    expect(atlas.uv("ZZ")).toEqual(atlas.blankUv());
    expect(atlas.backUv("nope")).toEqual(atlas.backUv("honey"));
    expect(atlas.backUv("honey")).not.toEqual(atlas.backUv("green"));
  });

  it("cuts the same cell for the UI as a CSS sprite", () => {
    const sprite = atlas.sprite("C1", 24);
    const rect = layout.cells.C1;
    expect(sprite.widthPx).toBe(24);
    expect(sprite.heightPx).toBeCloseTo((24 * rect[3]) / rect[2], 5);
    expect(sprite.image).toBe("atlas.webp");
    expect(sprite.backgroundSize).toBe((layout.width * 24) / rect[2] + "px " + (layout.height * 24) / rect[2] + "px");
    expect(atlas.sprite(null, 24).backgroundPosition).not.toBe(sprite.backgroundPosition);
  });

  it("reports a layout that cannot be used", () => {
    const broken: AtlasLayout = JSON.parse(JSON.stringify(layout));
    delete broken.cells.C5;
    broken.cells.C6 = [0, 0, 10];
    broken.cells.C7 = broken.cells.C8.slice();
    broken.cells.C9 = [broken.width - 5, 0, 50, 50];
    broken.backs = {};
    const problems = atlasProblems(broken, KIND_CODES).join("; ");
    expect(problems).toContain("no cell for C5");
    expect(problems).toContain("C6 is not a rectangle");
    expect(problems).toContain("C7 overlaps C8");
    expect(problems).toContain("C9 is outside the image");
    expect(problems).toContain("no back");
    expect(atlasProblems({ ...layout, blank: null as unknown as number[] }, KIND_CODES)).toContain("no blank face");
  });

  it("is a swap of data: another layout over the same code gives other rectangles", () => {
    const other: AtlasLayout = JSON.parse(JSON.stringify(layout));
    other.width = layout.width * 2;
    other.cells.C1 = [640, 0, 240, 318];
    const swapped = createAtlas(other, "next.webp");
    expect(swapped.image).toBe("next.webp");
    expect(swapped.uv("C1")).toEqual([640 / other.width, 0, 880 / other.width, 318 / other.height]);
  });
});

describe("themes", () => {
  it("are Sunshower, the default, and Storm Lantern", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(["sunshower", "storm-lantern"]);
    expect(DEFAULT_THEME).toBe("sunshower");
    expect(findTheme("storm-lantern").name).toBe("Storm Lantern");
    expect(findTheme("nope").id).toBe("sunshower");
    expect(findTileset("nope").id).toBe(TILESETS[0].id);
  });

  it("have the same shape, so switching theme is a swap of data", () => {
    const filters = (theme: (typeof THEMES)[number]) => ({ ...theme, ui: { ...theme.ui, portraitFilters: {} } });
    expect(shape(filters(THEMES[1]))).toEqual(shape(filters(THEMES[0])));
  });

  it("use well-formed colours and sane numbers", () => {
    const bad: string[] = [];
    for (const theme of THEMES) hexColours(theme, theme.id, bad);
    for (const tileset of TILESETS) hexColours(tileset, tileset.id, bad);
    expect(bad).toEqual([]);
    for (const theme of THEMES) {
      expect(theme.scene.rain.count).toBeGreaterThan(0);
      expect(theme.scene.rain.count).toBeLessThanOrEqual(400);
      expect(theme.scene.sun.direction).toHaveLength(3);
      expect(theme.scene.sun.direction[1]).toBeGreaterThan(0);
    }
  });

  it("name only assets that exist and are bundled", () => {
    for (const theme of THEMES) {
      const tileset = findTileset(theme.tileset);
      expect(tileset.id, theme.id).toBe(theme.tileset);
      expect(Object.keys(layoutOf(tileset).backs), theme.id).toContain(theme.tileBack);
      const paths = [tileset.atlas].concat(theme.ui.fonts.files.map((file) => file.path));
      for (const path of paths) {
        expect(existsSync(resolve(ASSETS, path)), path).toBe(true);
        expect(assetUrl(path), path).not.toBeNull();
      }
      for (const file of theme.ui.fonts.files) expect(theme.ui.fonts.display + theme.ui.fonts.body, file.family).toContain(file.family);
    }
    expect(assetUrl("nope.webp")).toBeNull();
  });

  it("have no table: the centre of the play space is a colour and a rim in theme data", () => {
    for (const theme of THEMES) {
      expect(theme.scene.centre.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.scene.centre.mix).toBeGreaterThan(0);
      expect(theme.scene.centre.mix).toBeLessThanOrEqual(1);
      expect("table" in theme).toBe(false);
    }
    expect(existsSync(resolve(ASSETS, "tables"))).toBe(false);
  });
});

describe("opponents", () => {
  it("are Kai on the right, Ah Ma across and Pak Rahim on the left, each with an AI profile", () => {
    expect([1, 2, 3].map((seat) => opponentAt(seat).id)).toEqual(["kai", "ah-ma", "pak-rahim"]);
    const catalog = defaultCatalog();
    for (const id of OPPONENTS.seats) expect(findProfile(catalog, findOpponent(id).profile), id).not.toBeNull();
    expect(findOpponent("nope").id).toBe(OPPONENTS.opponents[0].id);
  });

  it("have a portrait card in every theme, falling back to Sunshower's", () => {
    for (const theme of THEMES) {
      for (const id of OPPONENTS.seats) expect(portraitUrl(theme, findOpponent(id)), theme.id + " " + id).not.toBe("");
    }
    // Kai has no Storm Lantern art yet: his card there is the Sunshower crop, regraded by a filter in theme data.
    const storm = findTheme("storm-lantern");
    expect(portraitUrl(storm, findOpponent("kai"))).toBe(portraitUrl(findTheme("sunshower"), findOpponent("kai")));
    expect(portraitUrl(storm, findOpponent("ah-ma"))).not.toBe(portraitUrl(findTheme("sunshower"), findOpponent("ah-ma")));
    expect(storm.ui.portraitFilters.kai).toBeTruthy();
  });

  it("portrait files are 3:4 WebP well under 60 KB", () => {
    const crops = JSON.parse(readFileSync(resolve(ASSETS, "portraits/crops.json"), "utf8"));
    expect(crops.size[0] * 4).toBe(crops.size[1] * 3);
    for (const crop of crops.crops) {
      const file = resolve(ASSETS, "portraits", crop.theme, crop.id + ".webp");
      expect(existsSync(file), file).toBe(true);
      expect(readFileSync(file).length).toBeLessThan(60 * 1024);
      expect(Math.abs(crop.rect[2] * 4 - crop.rect[3] * 3)).toBeLessThanOrEqual(4);
    }
  });
});
