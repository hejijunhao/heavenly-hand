// Small DOM helpers for the UI. No framework.

import glyphData from "../../assets/ui/glyphs.json";
import type { TileAtlas } from "../theme/atlas";

export function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className !== "") node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(node: HTMLElement): void {
  while (node.firstChild !== null) node.removeChild(node.firstChild);
}

/** A button that fires on a tap without waiting for a click delay or letting the canvas see it. */
export function button(className: string, onPress: () => void): HTMLButtonElement {
  const node = document.createElement("button");
  node.type = "button";
  node.className = className;
  node.addEventListener("click", function (event: Event): void {
    event.stopPropagation();
    onPress();
  });
  return node;
}

interface GlyphOutline {
  d: string;
  w: number;
  h: number;
}

const GLYPHS = glyphData.glyphs as { [ch: string]: GlyphOutline };
const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * One CJK character as an inline SVG, drawn from the outlines in
 * assets/ui/glyphs.json, so the UI needs no CJK font. It takes the current
 * text colour and is sized by CSS.
 */
export function glyph(ch: string, className: string): SVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "-520 -520 1040 1040");
  svg.setAttribute("aria-hidden", "true");
  const outline = GLYPHS[ch];
  if (outline !== undefined) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", outline.d);
    path.setAttribute("fill", "currentColor");
    svg.appendChild(path);
  }
  return svg;
}

/** A tile face as a small DOM element, cut from the same atlas the 3D tiles use. */
export function tileSprite(atlas: TileAtlas, kind: string | null, widthPx: number): HTMLElement {
  const sprite = atlas.sprite(kind, widthPx);
  const node = el("span", "hh-tile");
  node.style.width = sprite.widthPx + "px";
  node.style.height = sprite.heightPx + "px";
  node.style.backgroundImage = 'url("' + sprite.image + '")';
  node.style.backgroundSize = sprite.backgroundSize;
  node.style.backgroundPosition = sprite.backgroundPosition;
  return node;
}

export function signed(n: number): string {
  return n > 0 ? "+" + n : String(n);
}
