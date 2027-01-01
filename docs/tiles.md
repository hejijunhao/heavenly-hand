# Tiles

**Status: in redesign.**

Phil rejected the first round of vector tile theme sheets as flat and not "Final Fantasy" enough. The tiles are being redone as **rendered, illustrated tiles**. Nothing in this file is an approved tile look.

## Rules for the build while tiles are in redesign

- **Default theme for v1: First Table Bone 頭桌骨竹** (the Sunshower-native set: cream bone face, honey bamboo back). Its materials and palette in the lore are in [lore/skins.md](lore/skins.md).
- **Tile face art sits behind a swappable atlas interface.** The renderer asks a theme for its atlas texture plus an atlas layout (cell order, cell size, UV lookup per tile id, back). It never depends on how the faces were made. Swapping in the redesigned art must mean replacing the atlas image and its layout data, with no renderer changes.
- **Placeholder only:** the current generator `docs/tiles/placeholder/gen/build.js` (with the glyph outlines in `docs/tiles/placeholder/gen/glyphs.js`) draws the earlier vector faces. Use its faces only as a temporary placeholder atlas so the game is playable. **Do not polish the placeholder faces, and do not treat their look as final.**
- The other five themes (Mandate Jade, Four Trades Horn, Second Sky Porcelain, Tiger Guard Field Steel, Tide-Strung) are **not in v1 scope** beyond the default. Keep the theme choice data-driven so they can be switched by config later.
- Atlas needs 46 distinct face designs: 27 suit tiles, 4 winds and 3 dragons (34 playing designs), plus 4 flowers, 4 seasons and 4 animals (12 bonus designs), plus the back.
- Portability: tile faces end up as plain PNG/KTX2 atlas textures (SVG source where the art is vector). Nothing three.js-proprietary.

## Placeholder generator

- `docs/tiles/placeholder/gen/build.js`: generates the six earlier vector sheets. Copied from the tile helper with only its paths changed (it reads `./glyphs.js` and writes to `../sheets/`). Run `node docs/tiles/placeholder/gen/build.js` from the repo root. No packages needed.
- The atlas pipeline may derive per-face artwork from this generator for the placeholder. The generated sheets themselves are not committed, because they are not the approved look.

## When the redesign lands

Replace this section with the approved rendered tile themes, and swap the placeholder atlas for the new art through the atlas interface.
