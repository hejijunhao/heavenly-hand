import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// src/core must be portable: it imports nothing but itself and touches
// nothing that belongs to a browser, to Node, or to the clock.

const CORE = resolve(__dirname, "../src/core");

function filesIn(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesIn(path));
    else out.push(path);
  }
  return out;
}

/** Source with comments and string contents removed, so only code is scanned. */
function codeOnly(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, "``");
}

/** Module specifiers of every static import and re-export in a source file. */
function importsOf(source: string): string[] {
  const clause = /^\s*(?:import|export)\s+(?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+(?:\s*,\s*\{[^}]*\})?)\s*from\s*["']([^"']+)["']/gm;
  const sideEffect = /^\s*import\s*["']([^"']+)["']/gm;
  return [...source.matchAll(clause)].map((m) => m[1]).concat([...source.matchAll(sideEffect)].map((m) => m[1]));
}

const files = filesIn(CORE);

// Not allowed anywhere in core code.
const FORBIDDEN: { name: string; pattern: RegExp }[] = [
  { name: "window", pattern: /\bwindow\b/ },
  { name: "document", pattern: /\bdocument\b/ },
  { name: "navigator", pattern: /\bnavigator\b/ },
  { name: "globalThis", pattern: /\bglobalThis\b/ },
  { name: "self", pattern: /\bself\b/ },
  { name: "localStorage", pattern: /\b(local|session)Storage\b/ },
  { name: "fetch", pattern: /\bfetch\s*\(/ },
  { name: "process", pattern: /\bprocess\b/ },
  { name: "require", pattern: /\brequire\s*\(/ },
  { name: "dynamic import", pattern: /\bimport\s*\(/ },
  { name: "console", pattern: /\bconsole\b/ },
  { name: "Date", pattern: /\bDate\b/ },
  { name: "performance", pattern: /\bperformance\b/ },
  { name: "timers", pattern: /\b(setTimeout|setInterval|requestAnimationFrame|queueMicrotask)\b/ },
  { name: "Math.random", pattern: /Math\s*\.\s*random/ },
  { name: "floating-point Math", pattern: /Math\s*\.\s*(floor|ceil|round|sqrt|pow|sin|cos|tan|log|exp|fround|hypot|PI|E)\b/ },
  { name: "parseFloat", pattern: /\bparseFloat\b/ },
  { name: "toFixed", pattern: /\.toFixed\s*\(/ },
  { name: "Intl or locale", pattern: /\bIntl\b|toLocale\w*\s*\(|localeCompare/ },
  { name: "class", pattern: /\bclass\s+\w/ },
  { name: "generator", pattern: /function\s*\*|\byield\b/ },
  { name: "async", pattern: /\basync\b|\bawait\b|\bPromise\b/ },
  { name: "Symbol", pattern: /\bSymbol\b/ },
  { name: "Proxy or Reflect", pattern: /\bProxy\b|\bReflect\b/ },
  { name: "WeakMap or WeakRef", pattern: /\bWeak(Map|Set|Ref)\b/ },
  { name: "enum", pattern: /\benum\s+\w/ },
  { name: "namespace", pattern: /\bnamespace\s+\w/ },
  { name: "decorator", pattern: /^\s*@\w+/m },
  { name: "any", pattern: /:\s*any\b|\bas\s+any\b|<any>/ },
  { name: "conditional type", pattern: /\bextends\b[^;{]*\?[^;]*:/ },
  { name: "mapped type", pattern: /\[\s*\w+\s+in\s+/ },
  { name: "keyof", pattern: /\bkeyof\b/ },
  { name: "infer", pattern: /\binfer\s+\w/ },
];

describe("src/core is portable", () => {
  it("has files to check", () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files.every((file) => file.endsWith(".ts"))).toBe(true);
  });

  it("imports only other files in src/core", () => {
    const bad: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const specifier of importsOf(source)) {
        const where = relative(CORE, file) + " imports " + specifier;
        if (!specifier.startsWith(".")) {
          bad.push(where + " (a package)");
          continue;
        }
        const target = resolve(dirname(file), specifier);
        if (target !== CORE && !target.startsWith(CORE + "/")) bad.push(where + " (outside src/core)");
        if (specifier.endsWith(".json")) bad.push(where + " (a JSON file)");
      }
    }
    expect(bad).toEqual([]);
  });

  it("finds imports at all (the scan itself works)", () => {
    const engine = readFileSync(join(CORE, "engine.ts"), "utf8");
    const found = importsOf(engine);
    expect(found).toContain("./tiles");
    expect(found).toContain("./ai/decide");
    expect(importsOf('import x from "three";\nexport * from "./a";\nimport "./side";\nimport type { T } from "../b";')).toEqual(["three", "./a", "../b", "./side"]);
    // Every import and export statement in core is accounted for.
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const statements = source.split("\n").filter((line) => /^\s*(import|export)\b.*\bfrom\b/.test(line) || /^\s*import\s*["']/.test(line)).length;
      const multiLine = [...source.matchAll(/^(?:import|export)\s+(?:type\s+)?\{\s*$/gm)].length;
      expect(importsOf(source).length, relative(CORE, file)).toBe(statements + multiLine);
    }
  });

  for (const rule of FORBIDDEN) {
    it("does not use " + rule.name, () => {
      const hits: string[] = [];
      for (const file of files) {
        const code = codeOnly(readFileSync(file, "utf8"));
        const lines = code.split("\n");
        lines.forEach((line, i) => {
          if (rule.pattern.test(line)) hits.push(relative(CORE, file) + ":" + (i + 1) + "  " + line.trim());
        });
      }
      expect(hits).toEqual([]);
    });
  }

  it("catches what it is meant to catch (the patterns themselves work)", () => {
    const samples: { [name: string]: string } = {
      window: "const w = window.innerWidth;",
      Date: "const now = Date.now();",
      "Math.random": "const r = Math.random();",
      "floating-point Math": "const x = Math.floor(a / b);",
      class: "class Wall {}",
      generator: "function* tiles() {}",
      any: "function f(x: any) {}",
      "conditional type": "type T<X> = X extends string ? 1 : 2;",
      "mapped type": "type M = { [K in Keys]: number };",
      console: "console.log(1);",
    };
    for (const rule of FORBIDDEN) {
      const sample = samples[rule.name];
      if (sample !== undefined) expect(rule.pattern.test(codeOnly(sample)), rule.name).toBe(true);
    }
    // And it does not trip on ordinary core code.
    const ordinary = "const kind = idiv(a, b); if (x === y ? 1 : 0) return Math.trunc(q);";
    for (const rule of FORBIDDEN) expect(rule.pattern.test(codeOnly(ordinary)), rule.name).toBe(false);
  });

  it("sorts only with a comparator", () => {
    const hits: string[] = [];
    for (const file of files) {
      const code = codeOnly(readFileSync(file, "utf8"));
      code.split("\n").forEach((line, i) => {
        if (/\.sort\(\s*\)/.test(line)) hits.push(relative(CORE, file) + ":" + (i + 1));
      });
    }
    expect(hits).toEqual([]);
  });

  it("never iterates a Map or Set", () => {
    const hits: string[] = [];
    for (const file of files) {
      const code = codeOnly(readFileSync(file, "utf8"));
      code.split("\n").forEach((line, i) => {
        if (/\.(forEach|keys|values|entries)\s*\(/.test(line) && /(Tables|cache)\b/.test(line)) hits.push(relative(CORE, file) + ":" + (i + 1));
        if (/for\s*\(\s*(const|let)\s+[^)]*\bof\s+(suitTables|honourTables|cache)\b/.test(line)) hits.push(relative(CORE, file) + ":" + (i + 1));
      });
    }
    expect(hits).toEqual([]);
  });
});
