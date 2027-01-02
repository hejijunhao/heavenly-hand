// Reports the two mobile budgets that can be measured on a build:
//
//   initial download   gzipped bytes of everything fetched before the first
//                      hand is up in the default theme, on a phone held
//                      upright. Limit 1.5 MB.
//   draw calls         per frame, in the menu, through a hand and in the
//                      result, in both themes and both orientations. Limit:
//                      under 100.
//
// Run `pnpm build` first, then `pnpm budget`. It starts a preview server and
// one headless Chromium, and stops both. `pnpm budget --static` measures sizes
// only, from the files in dist/, with no browser: the whole build is an upper
// bound on the initial download.
//
// Frame rate is not measured here. It is checked on real phones.

import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const PORT = 4174;
const SIZE_LIMIT = 1.5 * 1024 * 1024;
const DRAW_CALL_LIMIT = 100;

/** Files a server sends gzipped. Images and fonts are already compressed and count as they are. */
const COMPRESSIBLE = [".html", ".js", ".css", ".json", ".svg", ".txt"];

function filesIn(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesIn(path));
    else out.push(path);
  }
  return out;
}

function transferSize(file: string): number {
  const bytes = readFileSync(file);
  return COMPRESSIBLE.includes(extname(file)) ? gzipSync(bytes, { level: 9 }).length : bytes.length;
}

function kb(bytes: number): string {
  return (bytes / 1024).toFixed(1).padStart(8) + " KB";
}

function row(label: string, value: string): string {
  return "  " + label.padEnd(52) + value;
}

interface Verdict {
  lines: string[];
  ok: boolean;
}

function staticSizes(): Verdict {
  const lines: string[] = ["Build (dist/), as a server would send it:"];
  let total = 0;
  const files = filesIn(DIST).sort();
  for (const file of files) {
    const size = transferSize(file);
    total += size;
    lines.push(row(relative(DIST, file), kb(size)));
  }
  lines.push(row("whole build, " + files.length + " files", kb(total)));
  lines.push(row("limit for the initial download", kb(SIZE_LIMIT)));
  const ok = total <= SIZE_LIMIT;
  lines.push(ok ? "  OK: the whole build is under the limit, so the initial download is too." : "  The whole build is over the limit; the initial download is measured below.");
  return { lines: lines, ok: ok };
}

function startServer(): Promise<ChildProcess> {
  const server = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js"), "preview", "--port", String(PORT), "--strictPort"], { cwd: ROOT, stdio: "ignore" });
  return new Promise(function (done, fail) {
    let tries = 0;
    const poll = function (): void {
      fetch("http://127.0.0.1:" + PORT + "/").then(
        function (): void {
          done(server);
        },
        function (): void {
          tries++;
          if (tries > 60) {
            server.kill();
            fail(new Error("the preview server did not start"));
          } else setTimeout(poll, 250);
        },
      );
    };
    poll();
  });
}

async function measured(): Promise<Verdict> {
  const lines: string[] = [];
  let ok = true;
  const { chromium } = await import("@playwright/test");
  const env: { [key: string]: string } = {};
  for (const key of Object.keys(process.env)) if (process.env[key] !== undefined) env[key] = process.env[key] as string;
  if (process.env.HH_BROWSER_LIBS) env.LD_LIBRARY_PATH = process.env.HH_BROWSER_LIBS + (env.LD_LIBRARY_PATH ? ":" + env.LD_LIBRARY_PATH : "");

  const server = await startServer();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], env: env });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const fetched: string[] = [];
    page.on("response", function (response): void {
      const path = new URL(response.url()).pathname;
      if (response.status() === 200 && !fetched.includes(path)) fetched.push(path);
    });
    const base = "http://127.0.0.1:" + PORT + "/";
    const sample = function (): Promise<{ drawCalls: number; triangles: number }> {
      return page.evaluate(function () {
        return { drawCalls: window.__hh.counters.drawCalls, triangles: window.__hh.counters.triangles };
      });
    };
    const waitReady = async function (): Promise<void> {
      await page.waitForFunction("window.__hh !== undefined && window.__hh.ready", null, { timeout: 60000 });
    };
    const waitAsked = async function (): Promise<void> {
      await page.waitForFunction("window.__hh.waiting", null, { timeout: 120000 });
    };

    // ---- the initial download: the menu, then the first table, default theme
    await page.goto(base + "?speed=20&scale=0.5");
    await waitReady();
    await page.waitForTimeout(800);
    const menu = await sample();
    await page.locator('[data-menu="play"]').tap();
    await waitAsked();
    await page.waitForTimeout(500);
    let total = 0;
    lines.push("Initial download (menu, then the first hand, Sunshower, 390 x 844), gzipped where a server would:");
    for (const path of fetched.slice().sort()) {
      const file = join(DIST, path === "/" ? "index.html" : path);
      if (!existsSync(file)) continue;
      const size = transferSize(file);
      total += size;
      lines.push(row(path === "/" ? "index.html" : path.replace(/^\//, ""), kb(size)));
    }
    lines.push(row("initial download, " + fetched.length + " requests", kb(total)));
    lines.push(row("limit", kb(SIZE_LIMIT)));
    if (total > SIZE_LIMIT) ok = false;
    lines.push(total <= SIZE_LIMIT ? "  OK" : "  OVER THE LIMIT");

    // ---- draw calls
    lines.push("Draw calls per frame (limit: under " + DRAW_CALL_LIMIT + "):");
    const report = function (label: string, value: { drawCalls: number; triangles: number }): void {
      lines.push(row(label, String(value.drawCalls).padStart(4) + " calls" + String(value.triangles).padStart(9) + " triangles"));
      if (value.drawCalls >= DRAW_CALL_LIMIT || value.drawCalls <= 0) ok = false;
    };
    report("menu, before a game", menu);
    for (const theme of ["sunshower", "storm-lantern"]) {
      await page.goto(base + "?seed=2027&speed=40&scale=0.5&theme=" + theme);
      await waitReady();
      await waitAsked();
      let most = await sample();
      let hands = 0;
      for (let guard = 0; guard < 2000 && hands < 1; guard++) {
        await waitAsked();
        const now = await sample();
        if (now.drawCalls > most.drawCalls) most = now;
        const context = await page.evaluate("window.__hh.model.request.context");
        if (context === "handEnd") {
          hands++;
          await page.waitForTimeout(300);
          report(theme + ": result", await sample());
          break;
        }
        await page.evaluate("window.__hh.step()");
      }
      report(theme + ": most in any frame of a hand", most);
    }
    await page.goto(base + "?scene=claim&speed=20&scale=0.5");
    await waitReady();
    await waitAsked();
    report("claim buttons up", await sample());
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(base + "?seed=2027&speed=40&scale=0.5&auto=12");
    await waitReady();
    await page.waitForTimeout(4000);
    await waitAsked();
    report("landscape, 844 x 390, mid-hand", await sample());
    lines.push(ok ? "  OK" : "  OVER THE LIMIT, or nothing was drawn");
  } finally {
    await browser.close();
    server.kill();
  }
  return { lines: lines, ok: ok };
}

async function main(): Promise<void> {
  if (!existsSync(join(DIST, "index.html"))) {
    process.stderr.write("No build found. Run `pnpm build` first.\n");
    process.exit(2);
  }
  const sizes = staticSizes();
  process.stdout.write(sizes.lines.join("\n") + "\n");
  if (process.argv.includes("--static")) {
    process.exit(sizes.ok ? 0 : 1);
  }
  const live = await measured();
  process.stdout.write(live.lines.join("\n") + "\n");
  process.exit(live.ok ? 0 : 1);
}

main().catch(function (error) {
  process.stderr.write(String(error && error.stack ? error.stack : error) + "\n");
  process.exit(1);
});
