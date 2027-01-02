// Builds everything in assets/ from its sources. Run with `pnpm assets`.
//
//   atlas      assets/tiles/first-table-bone/atlas.{png,webp,json}
//              The PLACEHOLDER tile faces. Drawn with the functions of
//              docs/tiles/placeholder/gen/build.js, which is loaded unchanged.
//   portraits  assets/portraits/<theme>/<id>.webp, cut from docs/art/
//   tables     assets/tables/<theme>.{png,webp}, from the theme's table colours
//   glyphs     assets/ui/glyphs.json, the few CJK outlines the UI draws
//
// The outputs are committed, so the app build needs no image tools. PNG is the
// asset; WebP is the delivery copy made from it.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { KIND_CODES } from "../src/core/tiles";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GEN_DIR = join(ROOT, "docs/tiles/placeholder/gen");
const ASSETS = join(ROOT, "assets");

function out(path: string): string {
  const full = join(ASSETS, path);
  mkdirSync(dirname(full), { recursive: true });
  return full;
}

function readJson(path: string): any {
  return JSON.parse(readFileSync(join(ROOT, path), "utf8"));
}

async function writeImage(svg: string, base: string, webpQuality: number): Promise<string> {
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(out(base + ".png"), png);
  const webp = await sharp(png).webp({ quality: webpQuality, effort: 6 }).toBuffer();
  writeFileSync(out(base + ".webp"), webp);
  return base + ": png " + kb(png.length) + ", webp " + kb(webp.length);
}

function kb(bytes: number): string {
  return (bytes / 1024).toFixed(1) + " KB";
}

// ------------------------------------------------------------------ generator

/** Loads the placeholder generator as it is and hands back its drawing functions. */
function loadGenerator(): any {
  const source = readFileSync(join(GEN_DIR, "build.js"), "utf8").replace(/^#!.*\n/, "");
  const realRequire = createRequire(join(GEN_DIR, "build.js"));
  const quietFs = { writeFileSync: function (): void {}, mkdirSync: function (): void {} };
  const fakeRequire = function (name: string): unknown {
    if (name === "fs") return quietFs; // the generator writes its six sheets; we do not want them
    return realRequire(name);
  };
  const quietConsole = { log: function (): void {} };
  const names =
    "THEMES, GLYPHS, W, H, f, gid, glyph, glyphUse, inlay, lin, rad, dot, dot1, dot5, dot9, stick, bam5, bam9, bird, wan, big, whiteDragon, flower, ANIMALS";
  const run = new Function("require", "__dirname", "console", source + "\nreturn { " + names + " };");
  return run(fakeRequire, GEN_DIR, quietConsole);
}

// ------------------------------------------------------------------ atlas

const CELL_W = 128;
const CELL_H = 168;
const COLS = 10;
const ROWS = 5;
const PAD = 4;

async function buildAtlas(): Promise<string> {
  const G = loadGenerator();
  const T = G.THEMES[0]; // First Table Bone
  if (T.slug !== "first-table-bone") throw new Error("generator theme order changed");
  T._used = new Set();

  const numerals = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const dot = function (x: number, y: number, r: number, key: string): string {
    return G.dot(T, x, y, r, key);
  };
  const stick = function (x: number, y: number, key: string, hh?: number): string {
    return G.stick(T, x, y, hh === undefined ? 58 : hh, 17, key);
  };

  // Faces the generator never drew are the same primitives arranged by count.
  const dots: (() => string)[] = [
    () => G.dot1(T),
    () => dot(0, -56, 40, "blue") + dot(0, 56, 40, "green"),
    () => dot(-46, -70, 31, "blue") + dot(0, 0, 31, "red") + dot(46, 70, 31, "green"),
    () => dot(-42, -56, 34, "blue") + dot(42, -56, 34, "green") + dot(-42, 56, 34, "green") + dot(42, 56, 34, "blue"),
    () => G.dot5(T),
    () =>
      dot(-40, -72, 29, "green") + dot(40, -72, 29, "green") + dot(-40, 0, 29, "red") + dot(40, 0, 29, "red") +
      dot(-40, 72, 29, "red") + dot(40, 72, 29, "red"),
    () =>
      dot(-50, -88, 21, "green") + dot(0, -70, 21, "green") + dot(50, -52, 21, "green") +
      dot(-36, 10, 27, "red") + dot(36, 10, 27, "red") + dot(-36, 74, 27, "red") + dot(36, 74, 27, "red"),
    () => {
      let o = "";
      for (const y of [-84, -28, 28, 84]) o += dot(-38, y, 25, "blue") + dot(38, y, 25, "blue");
      return o;
    },
    () => G.dot9(T),
  ];
  const bams: (() => string)[] = [
    () => G.bird(T),
    () => stick(0, -48, "green", 70) + stick(0, 48, "blue", 70),
    () => stick(0, -48, "green", 70) + stick(-38, 48, "blue", 70) + stick(38, 48, "green", 70),
    () => stick(-38, -48, "green", 70) + stick(38, -48, "blue", 70) + stick(-38, 48, "blue", 70) + stick(38, 48, "green", 70),
    () => G.bam5(T),
    () => {
      let o = "";
      for (const x of [-52, 0, 52]) o += stick(x, -42, "green", 66) + stick(x, 42, "blue", 66);
      return o;
    },
    () => {
      let o = stick(0, -74, "red");
      for (const x of [-52, 0, 52]) o += stick(x, 0, "green") + stick(x, 74, "blue");
      return o;
    },
    () => {
      let o = "";
      for (const x of [-60, -20, 20, 60]) o += stick(x, -42, "green", 66) + stick(x, 42, "blue", 66);
      return o;
    },
    () => G.bam9(T),
  ];
  const corner = function (numeral: string, key: string): string {
    return G.glyph(T, numeral, -58, -98, 0.043, key);
  };
  const flowerNames = ["梅", "蘭", "菊", "竹"];
  const seasonNames = ["春", "夏", "秋", "冬"];
  // The generator's flower carries 一 and 梅. The other three swap those two glyphs.
  const flowerFace = function (n: number): string {
    let art: string = G.flower(T);
    if (n > 0) {
      art = art.split("#" + G.gid(T.font, "一") + '"').join("#" + G.glyphUse(T, numerals[n], T.font) + '"');
      art = art.split("#" + G.gid(T.font, "梅") + '"').join("#" + G.glyphUse(T, flowerNames[n], T.font) + '"');
    }
    return art;
  };
  const seasonFace = function (n: number): string {
    return G.glyph(T, seasonNames[n], 0, 14, 0.15, "green") + corner(numerals[n], "red");
  };

  const faces: { [code: string]: string } = {};
  for (let i = 0; i < 9; i++) {
    faces["C" + (i + 1)] = G.wan(T, numerals[i]);
    faces["D" + (i + 1)] = dots[i]();
    faces["B" + (i + 1)] = bams[i]();
  }
  faces.HE = G.big(T, "東", "ink");
  faces.HS = G.big(T, "南", "ink");
  faces.HW = G.big(T, "西", "ink");
  faces.HN = G.big(T, "北", "ink");
  faces.HZ = G.big(T, "中", "red");
  faces.HF = G.big(T, "發", "green");
  faces.HB = G.whiteDragon(T);
  for (let n = 0; n < 4; n++) {
    faces["F" + (n + 1)] = flowerFace(n);
    faces["S" + (n + 1)] = seasonFace(n);
  }
  faces.AC = G.ANIMALS.cat[1](T);
  faces.AM = G.ANIMALS.mouse[1](T);
  faces.AR = G.ANIMALS.rooster[1](T);
  faces.AP = G.ANIMALS.centipede[1](T);

  const W: number = G.W;
  const H: number = G.H;
  const scale = (CELL_W - 2 * PAD) / W;
  const faceH = H * scale;
  const padY = (CELL_H - faceH) / 2;
  const faceBase = '<rect width="' + W + '" height="' + H + '" fill="url(#faceG)"/>' + T._faceArt;
  const backBase = function (gradient: string): string {
    return '<rect width="' + W + '" height="' + H + '" fill="url(#' + gradient + ')"/>' + T._backArt;
  };

  const layout: any = { image: "atlas.webp", width: COLS * CELL_W, height: ROWS * CELL_H, cells: {}, backs: {}, blank: null };
  let body = "";
  let index = 0;
  const place = function (fill: string, inner: string): number[] {
    const cx = (index % COLS) * CELL_W;
    const cy = Math.floor(index / COLS) * CELL_H;
    index++;
    // The cell is flooded with the tile's own edge colour so that a mip level
    // bleeding across a cell border picks up the same colour, not a neighbour.
    body += '<g transform="translate(' + cx + " " + cy + ')">';
    body += '<rect width="' + CELL_W + '" height="' + CELL_H + '" fill="' + fill + '"/>';
    body += '<g transform="translate(' + PAD + " " + G.f(padY) + ") scale(" + scale + ')">' + inner + "</g></g>";
    return [cx + PAD, Math.round((cy + padY) * 100) / 100, CELL_W - 2 * PAD, Math.round(faceH * 100) / 100];
  };
  for (const code of KIND_CODES) {
    if (!faces[code]) throw new Error("no face for " + code);
    const art = faceBase + '<g transform="translate(' + W / 2 + " " + H / 2 + ") scale(" + T.cs + ')">' + faces[code] + "</g>";
    layout.cells[code] = place(T.face.b, art);
  }
  layout.backs.honey = place(T.back.b, backBase("backG"));
  layout.backs.green = place("#2E8A62", backBase("backGreen"));
  layout.blank = place(T.face.b, faceBase);

  let defs = "";
  defs += G.lin("faceG", 0, 0, 1, 1, [[0, T.face.a], [1, T.face.b]]);
  defs += G.lin("backG", 0, 0, 1, 1, [[0, T.back.a], [1, T.back.b]]);
  defs += G.lin("backGreen", 0, 0, 1, 1, [[0, "#5FB58B"], [1, "#2E8A62"]]);
  defs += T.defs();
  for (const key of Array.from(T._used as Set<string>).sort()) {
    const parts = key.split(":");
    defs += '<path id="' + G.gid(parts[0], parts[1]) + '" d="' + G.GLYPHS[parts[0]][parts[1]].d + '"/>';
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + layout.width +
    '" height="' + layout.height + '" viewBox="0 0 ' + layout.width + " " + layout.height + '"><defs>' + defs + "</defs>" + body + "</svg>";

  const report = await writeImage(svg, "tiles/first-table-bone/atlas", 82);
  writeFileSync(out("tiles/first-table-bone/atlas.json"), JSON.stringify(layout, null, 1) + "\n");
  return report + ", " + index + " cells";
}

// ------------------------------------------------------------------ glyphs

function buildGlyphs(): string {
  const realRequire = createRequire(join(GEN_DIR, "build.js"));
  const all = realRequire("./glyphs.js");
  const wanted = ["東", "南", "西", "北", "天", "胡"];
  const picked: any = {};
  for (const ch of wanted) {
    const g = all.serif[ch];
    if (!g) throw new Error("glyph missing: " + ch);
    picked[ch] = { d: g.d, w: g.w, h: g.h };
  }
  const text = JSON.stringify({ note: "Noto Serif CJK TC Bold outlines, ink box centred on 0,0, y down, 1000 units per em.", glyphs: picked }) + "\n";
  writeFileSync(out("ui/glyphs.json"), text);
  return "ui/glyphs.json: " + kb(text.length);
}

// ------------------------------------------------------------------ portraits

async function buildPortraits(): Promise<string[]> {
  const crops = readJson("assets/portraits/crops.json");
  const lines: string[] = [];
  for (const crop of crops.crops) {
    const webp = await sharp(join(ROOT, crop.source))
      .extract({ left: crop.rect[0], top: crop.rect[1], width: crop.rect[2], height: crop.rect[3] })
      .resize(crops.size[0], crops.size[1], { fit: "fill", kernel: "lanczos3" })
      .webp({ quality: crops.quality, effort: 6 })
      .toBuffer();
    const path = "portraits/" + crop.theme + "/" + crop.id + ".webp";
    writeFileSync(out(path), webp);
    lines.push(path + ": " + kb(webp.length));
  }
  return lines;
}

// ------------------------------------------------------------------ tables

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return function (): number {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The table top: teak with broad grain and ring stains, a felt inset, and occlusion where felt meets frame. */
function tableSvg(table: any, layout: any): string {
  const TW = 1024;
  const TH = 512;
  const worldW = layout.table.halfWidth * 2;
  const worldD = layout.table.zNear - layout.table.zFar;
  const fx = (layout.table.frame / worldW) * TW;
  const fy = (layout.table.frame / worldD) * TH;
  const r = mulberry(20270102);
  const n = function (v: number): string {
    return v.toFixed(1);
  };
  let grain = "";
  for (let i = 0; i < 46; i++) {
    const y = r() * TH;
    const amp = 3 + r() * 9;
    const light = r() < 0.4;
    let d = "M -10," + n(y);
    for (let x = 0; x <= TW + 128; x += 128) {
      d += " Q " + n(x - 64) + "," + n(y + (r() - 0.5) * amp * 2) + " " + n(x) + "," + n(y + (r() - 0.5) * amp);
    }
    grain += '<path d="' + d + '" fill="none" stroke="' + (light ? table.teakLight : table.teakDark) + '" stroke-opacity="' +
      n(0.12 + r() * 0.22) + '" stroke-width="' + n(1.5 + r() * 5) + '" stroke-linecap="round"/>';
  }
  let stains = "";
  const spots = [[70, 40, 26], [TW - 90, TH - 30, 22], [TW - 40, 120, 18]];
  for (const s of spots) {
    stains += '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '" fill="none" stroke="' + table.stain + '" stroke-opacity="0.35" stroke-width="3"/>';
  }
  const ix = fx;
  const iy = fy;
  const iw = TW - 2 * fx;
  const ih = TH - 2 * fy;
  let occlusion = "";
  for (let i = 0; i < 7; i++) {
    const inset = i * 2.2;
    occlusion += '<rect x="' + n(ix + inset) + '" y="' + n(iy + inset) + '" width="' + n(iw - 2 * inset) + '" height="' + n(ih - 2 * inset) +
      '" rx="' + n(Math.max(2, 14 - inset)) + '" fill="none" stroke="' + table.feltDark + '" stroke-opacity="' + n(0.42 - i * 0.055) + '" stroke-width="2.6"/>';
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + TW + '" height="' + TH + '" viewBox="0 0 ' + TW + " " + TH + '">' +
    "<defs>" +
    '<linearGradient id="teak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + table.teakLight + '"/><stop offset="0.5" stop-color="' +
    table.teak + '"/><stop offset="1" stop-color="' + table.teak + '"/></linearGradient>' +
    '<radialGradient id="felt" cx="0.5" cy="0.5" r="0.75"><stop offset="0" stop-color="' + table.felt + '"/><stop offset="1" stop-color="' +
    table.feltDark + '"/></radialGradient>' +
    '<radialGradient id="edge" cx="0.5" cy="0.5" r="0.72"><stop offset="0.8" stop-color="' + table.teakDark + '" stop-opacity="0"/><stop offset="1" stop-color="' +
    table.teakDark + '" stop-opacity="0.55"/></radialGradient>' +
    "</defs>" +
    '<rect width="' + TW + '" height="' + TH + '" fill="url(#teak)"/>' + grain + stains +
    '<rect width="' + TW + '" height="' + TH + '" fill="url(#edge)"/>' +
    '<rect x="' + n(ix - 2) + '" y="' + n(iy - 2) + '" width="' + n(iw + 4) + '" height="' + n(ih + 4) + '" rx="16" fill="' + table.teakDark + '" fill-opacity="0.7"/>' +
    '<rect x="' + n(ix) + '" y="' + n(iy) + '" width="' + n(iw) + '" height="' + n(ih) + '" rx="14" fill="url(#felt)"/>' + occlusion +
    '<path d="M ' + n(ix + 14) + "," + n(iy + ih + 3.5) + " H " + n(ix + iw - 14) + '" stroke="' + table.teakLight + '" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round"/>' +
    "</svg>"
  );
}

async function buildTables(): Promise<string[]> {
  const layout = readJson("config/table.json");
  const lines: string[] = [];
  for (const id of ["sunshower", "storm-lantern"]) {
    const theme = readJson("config/themes/" + id + ".json");
    lines.push(await writeImage(tableSvg(theme.table, layout), "tables/" + id, 80));
  }
  return lines;
}

// ------------------------------------------------------------------ main

async function main(): Promise<void> {
  const want = process.argv.slice(2);
  const all = want.length === 0;
  const lines: string[] = [];
  if (all || want.includes("atlas")) lines.push(await buildAtlas());
  if (all || want.includes("glyphs")) lines.push(buildGlyphs());
  if (all || want.includes("portraits")) lines.push(...(await buildPortraits()));
  if (all || want.includes("tables")) lines.push(...(await buildTables()));
  process.stdout.write(lines.join("\n") + "\n");
}

main().catch(function (error) {
  process.stderr.write(String(error && error.stack ? error.stack : error) + "\n");
  process.exit(1);
});
