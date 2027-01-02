// The swappable atlas interface.
//
// A tileset supplies an image and a layout file. Everything else in the client
// asks only these questions: where is the face of kind X, where is the back,
// where is a blank face. New tile art is a new image and a new layout; nothing
// that calls this changes.

import type { AtlasLayout, AtlasRect } from "./types";

/** u0, v0, u1, v1 with v measured from the top of the image, as the layout is. */
export type UvRect = number[];

export interface TileAtlas {
  /** URL of the atlas image. */
  image: string;
  width: number;
  height: number;
  /** The face of a kind code. An unknown code gives the blank face. */
  uv(kind: string | null): UvRect;
  backUv(name: string): UvRect;
  blankUv(): UvRect;
  /** The same cell for CSS: a background position and size for a box of the given width. */
  sprite(kind: string | null, widthPx: number): AtlasSprite;
}

export interface AtlasSprite {
  image: string;
  widthPx: number;
  heightPx: number;
  backgroundSize: string;
  backgroundPosition: string;
}

function toUv(rect: AtlasRect, layout: AtlasLayout): UvRect {
  return [rect[0] / layout.width, rect[1] / layout.height, (rect[0] + rect[2]) / layout.width, (rect[1] + rect[3]) / layout.height];
}

/** What is wrong with a layout, as a list of sentences. Empty when it is usable. */
export function atlasProblems(layout: AtlasLayout, kinds: string[]): string[] {
  const problems: string[] = [];
  const rects: { name: string; rect: AtlasRect }[] = [];
  for (const kind of kinds) {
    const rect = layout.cells[kind];
    if (!rect) problems.push("no cell for " + kind);
    else rects.push({ name: kind, rect: rect });
  }
  const backs = Object.keys(layout.backs);
  if (backs.length === 0) problems.push("no back");
  for (const name of backs) rects.push({ name: "back " + name, rect: layout.backs[name] });
  if (!layout.blank) problems.push("no blank face");
  else rects.push({ name: "blank", rect: layout.blank });
  for (const entry of rects) {
    const r = entry.rect;
    if (r.length !== 4 || r[2] <= 0 || r[3] <= 0) problems.push(entry.name + " is not a rectangle");
    else if (r[0] < 0 || r[1] < 0 || r[0] + r[2] > layout.width || r[1] + r[3] > layout.height) problems.push(entry.name + " is outside the image");
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i].rect;
      const b = rects[j].rect;
      if (a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) {
        problems.push(rects[i].name + " overlaps " + rects[j].name);
      }
    }
  }
  return problems;
}

export function createAtlas(layout: AtlasLayout, imageUrl: string): TileAtlas {
  const rectOf = function (kind: string | null): AtlasRect {
    if (kind === null) return layout.blank;
    return layout.cells[kind] || layout.blank;
  };
  const backOf = function (name: string): AtlasRect {
    const rect = layout.backs[name];
    if (rect) return rect;
    return layout.backs[Object.keys(layout.backs)[0]];
  };
  return {
    image: imageUrl,
    width: layout.width,
    height: layout.height,
    uv: function (kind: string | null): UvRect {
      return toUv(rectOf(kind), layout);
    },
    backUv: function (name: string): UvRect {
      return toUv(backOf(name), layout);
    },
    blankUv: function (): UvRect {
      return toUv(layout.blank, layout);
    },
    sprite: function (kind: string | null, widthPx: number): AtlasSprite {
      const rect = rectOf(kind);
      const scale = widthPx / rect[2];
      return {
        image: imageUrl,
        widthPx: widthPx,
        heightPx: rect[3] * scale,
        backgroundSize: layout.width * scale + "px " + layout.height * scale + "px",
        backgroundPosition: -rect[0] * scale + "px " + -rect[1] * scale + "px",
      };
    },
  };
}
