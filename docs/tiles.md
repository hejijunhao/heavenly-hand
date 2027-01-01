# Tiles

**Status: placeholder.** The tile themes are being produced by a separate tile helper and have not landed yet.

> **TODO: fold in `tiles/THEMES.md` and `tiles/theme-*.svg` when the tile helper lands.**
>
> Until then the build uses a default face atlas in the style of First Table Bone.

---

## What the tile helper was asked to produce

**Six tile themes**, each mapped to a set in [lore/skins.md](lore/skins.md) and each belonging to Sunshower or Storm Lantern (a theme may suit both). No theme belongs to any other direction.

Fixed picks:

- **First Table Bone 頭桌骨竹** is the Sunshower-native theme.
- **The Mandate Jade 麟角玉牌** is the Storm Lantern jade theme.
- **Four more lore skins** that look clearly different from each other and from the two above, with material variety (horn, porcelain, steel, slate, pearl shell and so on).

Deliverables:

1. **`tiles/THEMES.md`**: for each theme, its name in English and Chinese, which direction it belongs to, a lore blurb, materials for face, back and edge, a named hex palette, how it is earned, and its shuffle or win flourish.
2. **Six SVG sheets, `tiles/theme-<n>-<slug>.svg`**, each 2400 × 1200, showing 16 tile faces and the tile back on a background that suits the direction (Sunshower: warm sunlit wood or cream; Storm Lantern: teal-black storm with amber lantern light).

The 16 faces on each sheet: 1, 5 and 9 dots; 1, 5 and 9 bamboo (1 bamboo is the traditional bird); 一萬, 五萬, 九萬; 東 and 北; 中, 發 and the white dragon (a blank framed panel); one animal; one flower.

## Rules the themes follow

- **Characters are never hand-drawn and never set as live text.** They are placed as outlines from `glyphs.js` (Noto Serif CJK TC Bold and Noto Sans CJK TC Bold), Traditional forms only. `glyphs.js` is part of the tile helper's working files and is not in this repo yet. The file covers 一二三四五六七八九萬東南西北中發白梅蘭菊竹春夏秋冬貓鼠雞百花季天胡.
- **Singapore conventions are kept.** Dots are circles: 1 dot is one large ornate circle, 5 dots is four around a centre, 9 dots is a 3 × 3 grid. Bamboo are sticks. Characters carry the numeral above 萬. Winds are blue or black, 中 is red, 發 is green, and the white dragon is an empty face with a rectangular frame.
- **Legibility beats styling.** Traditional suit colours stay recognisable even when a theme recolours its materials. A skin never changes the numerals.
- **Each tile is a chunky rounded block** with visible thickness, a soft bevel, a top highlight and a contact shadow, so it reads as a glossy stylized-3D toy tile, not a flat icon. Proportion about 3:4.
- **Backs are identical within a set.**
- **Brass belongs to Shen.** Nothing is sold; sets are earned by playing.

## What the build does until then

- One default atlas, First Table Bone in style: cream face, honey bamboo back, engraved shapes filled with indigo, green and vermilion.
- The atlas needs 46 distinct face designs: 27 suit tiles, 4 winds and 3 dragons (34 playing designs), plus 4 flowers, 4 seasons and 4 animals (12 bonus designs). Add the back.
- Face artwork is authored as SVG, with `glyphs.js` outlines for every character, and exported to an atlas PNG. The SVG is the source of truth; the PNG (and any KTX2 or WebP made from it) is a build product.
- The atlas layout (cell order and size) is data, so a theme from the tile helper can replace the default by swapping one image and one small description file.
- The characters needed by the UI callouts (碰, 槓, 食, 吃) are not in `glyphs.js`. Those come from a subset web font, not from the tile atlas.

## When the tile helper lands

1. Copy `tiles/THEMES.md` and the six sheets into the repo (suggested: `docs/tiles/`), and replace this placeholder with a summary and links.
2. Check each theme against the rules above and against [art-direction.md](art-direction.md).
3. Extend each theme from 16 sample faces to the full 46 designs before it can be used in play.
4. Update [lore/skins.md](lore/skins.md) if a theme introduces a skin that is not among the eight.
