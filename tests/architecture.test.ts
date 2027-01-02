import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Who may know what (docs/v1-spec.md, section 4). Enforced on the imports:
//
//   src/app      the only client folder that calls core. It holds core's state.
//   src/table    the client's picture of the table: core's types and tile codes only.
//   src/render   the 3D scene: plays the table model. No rules, no UI.
//   src/ui       the DOM HUD and menus: no three.js, nothing from the scene.
//   src/input    gestures: knows nothing about the game at all.
//   src/theme    theme data and the atlas interface.
//
// The core purity test (tests/purity.test.ts) covers src/core itself.

const SRC = resolve(__dirname, "../src");

function filesIn(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesIn(path));
    else if (/\.(ts|css)$/.test(name)) out.push(path);
  }
  return out;
}

interface Import {
  /** The module specifier as written. */
  from: string;
  /** Top-level folder under src/ it resolves to, or "" for a package or a file outside src/. */
  folder: string;
  /** Resolved path relative to src/, for imports inside src/. */
  target: string;
  typeOnly: boolean;
  /** Names imported as values. */
  values: string[];
}

function importsOf(file: string): Import[] {
  const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/[^\n]*/gm, " ");
  const out: Import[] = [];
  const clause = /^\s*(import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/gm;
  for (const m of source.matchAll(clause)) {
    const typeOnly = m[2] !== undefined;
    const names = /\{([^}]*)\}/.exec(m[3]);
    const values: string[] = [];
    if (!typeOnly) {
      if (names === null) values.push("*");
      else {
        for (const part of names[1].split(",")) {
          const name = part.trim();
          if (name === "" || name.startsWith("type ")) continue;
          values.push(name.split(/\s+as\s+/)[0]);
        }
        const bare = m[3].replace(/\{[^}]*\}/, "").replace(/,/g, "").trim();
        if (bare !== "") values.push("*");
      }
    }
    out.push(resolveImport(file, m[4], typeOnly, values));
  }
  for (const m of source.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) out.push(resolveImport(file, m[1], false, ["*"]));
  return out;
}

function resolveImport(file: string, from: string, typeOnly: boolean, values: string[]): Import {
  let folder = "";
  let target = "";
  if (from.startsWith(".")) {
    target = relative(SRC, resolve(dirname(file), from));
    if (!target.startsWith("..")) folder = target.split("/")[0];
  }
  return { from: from, folder: folder, target: target, typeOnly: typeOnly, values: values };
}

const files = filesIn(SRC);
const folderOf = (file: string): string => relative(SRC, file).split("/")[0];
const inFolder = (folder: string): string[] => files.filter((file) => folderOf(file) === folder && file.endsWith(".ts"));

/** Values a client folder other than src/app may take from core: the tile vocabulary, no rules. */
const CORE_VOCABULARY = ["KIND_CODES", "WIND_CODES", "kindFromCode", "windOfSeat"];

/** Folders each client folder may import from. */
const ALLOWED: { [folder: string]: string[] } = {
  table: ["table", "core"],
  theme: ["theme"],
  render: ["render", "table", "theme", "core"],
  ui: ["ui", "table", "theme", "core"],
  input: ["input"],
  app: ["app", "core", "data", "table", "theme", "render", "ui", "input"],
};

describe("client architecture", () => {
  it("has the folders the spec names", () => {
    const folders = [...new Set(files.map(folderOf))].sort();
    expect(folders).toEqual(["app", "core", "data", "headless", "input", "render", "table", "theme", "ui", "vite-env.d.ts"]);
    for (const folder of Object.keys(ALLOWED)) expect(inFolder(folder).length, folder).toBeGreaterThan(0);
  });

  it("lets each folder import only from the folders it may know", () => {
    const bad: string[] = [];
    let seen = 0;
    for (const folder of Object.keys(ALLOWED)) {
      for (const file of inFolder(folder)) {
        for (const item of importsOf(file)) {
          if (item.folder === "") continue;
          seen++;
          if (!ALLOWED[folder].includes(item.folder)) bad.push(relative(SRC, file) + " imports " + item.from);
        }
      }
    }
    expect(bad).toEqual([]);
    expect(seen).toBeGreaterThan(60);
  });

  it("gives the renderer, the UI and the table model core's types and tile codes, and nothing that decides", () => {
    const bad: string[] = [];
    let checked = 0;
    for (const folder of ["table", "render", "ui", "input", "theme"]) {
      for (const file of inFolder(folder)) {
        for (const item of importsOf(file)) {
          if (item.folder !== "core") continue;
          checked++;
          // Through the public surface only, never a core file directly.
          if (item.target !== "core/index") bad.push(relative(SRC, file) + " reaches into " + item.from);
          for (const value of item.values) {
            if (!CORE_VOCABULARY.includes(value)) bad.push(relative(SRC, file) + " takes " + value + " from core");
          }
        }
      }
    }
    expect(bad).toEqual([]);
    expect(checked).toBeGreaterThan(5);
  });

  it("calls core's engine from src/app/session.ts only", () => {
    const engine = ["createGame", "submit", "viewFor", "suggestIntent", "pendingOptions", "pendingSeats", "isGameOver"];
    const callers: string[] = [];
    for (const folder of Object.keys(ALLOWED)) {
      for (const file of inFolder(folder)) {
        for (const item of importsOf(file)) {
          if (item.folder === "core" && item.values.some((value) => engine.includes(value))) callers.push(relative(SRC, file));
        }
      }
    }
    expect(callers).toEqual(["app/session.ts"]);
  });

  it("keeps three.js inside src/render", () => {
    const users = new Set<string>();
    for (const file of files.filter((path) => path.endsWith(".ts"))) {
      for (const item of importsOf(file)) {
        if (item.from === "three" || item.from.startsWith("three/")) users.add(folderOf(file));
      }
    }
    expect([...users]).toEqual(["render"]);
  });

  it("keeps the DOM out of the table model, the layout and the gesture classifier", () => {
    const dom = /\b(window|document|navigator|localStorage|HTMLElement|requestAnimationFrame)\b/;
    const pure = inFolder("table").concat([join(SRC, "render/layout.ts"), join(SRC, "input/gestures.ts"), join(SRC, "theme/atlas.ts"), join(SRC, "app/session.ts")]);
    for (const file of pure) {
      const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
      expect(dom.test(code), relative(SRC, file)).toBe(false);
    }
  });

  it("holds no rules in the client: nothing outside core computes a win, a score or a legal claim", () => {
    // Rules live in these core files. No client file may import them, whatever the name.
    const rules = ["core/engine", "core/options", "core/decompose", "core/tai", "core/wall", "core/rng", "core/ai/decide", "core/ai/evaluate", "core/ai/shanten", "core/ai/aiview"];
    const bad: string[] = [];
    for (const folder of Object.keys(ALLOWED)) {
      for (const file of inFolder(folder)) {
        for (const item of importsOf(file)) if (rules.includes(item.target)) bad.push(relative(SRC, file) + " imports " + item.from);
      }
    }
    expect(bad).toEqual([]);
  });

  it("loads every asset by a relative path from the bundle", () => {
    const bad: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (/["'(]https?:\/\/(?!www\.w3\.org)/.test(text.replace(/\/\/[^\n]*/g, ""))) bad.push(relative(SRC, file));
    }
    expect(bad).toEqual([]);
    expect(readFileSync(resolve(SRC, "../vite.config.ts"), "utf8")).toContain('base: "./"');
    expect(readFileSync(resolve(SRC, "../index.html"), "utf8")).not.toMatch(/https?:\/\//);
  });
});
