// Loads the font files a theme names, through the FontFace API.
//
// The files are bundled (assets/fonts/), so the game needs no network. A
// family is fetched the first time a theme that uses it is applied. Until it
// arrives, and if it never does, text falls back to the rest of the theme's
// font stack.

import { assetUrl } from "../theme/themes";
import type { FontFile } from "../theme/types";

const requested: { [path: string]: boolean } = {};

export function loadFonts(files: FontFile[]): void {
  if (typeof FontFace === "undefined" || !document.fonts) return;
  for (const file of files) {
    if (requested[file.path]) continue;
    requested[file.path] = true;
    const url = assetUrl(file.path);
    if (url === null) continue;
    const face = new FontFace(file.family, 'url("' + url + '") format("woff2")', { weight: file.weight, style: "normal", display: "swap" });
    face.load().then(
      function (loaded: FontFace): void {
        document.fonts.add(loaded);
      },
      function (): void {
        // The fallback stack stays in use.
      },
    );
  }
}
