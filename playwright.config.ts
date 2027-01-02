import { defineConfig } from "@playwright/test";

// The journey runs against the built app (`pnpm e2e` builds first), in one
// Chromium, with one worker: kamino-dev is a shared box. The preview server
// is started for the run and stopped after it.
//
// A machine with no GPU renders WebGL in software, hence the SwiftShader
// flags. A machine without Chromium's system libraries can point
// HH_BROWSER_LIBS at a folder that has them (see README).

const libs = process.env.HH_BROWSER_LIBS;
const env: { [key: string]: string } = {};
for (const key of Object.keys(process.env)) {
  const value = process.env[key];
  if (value !== undefined) env[key] = value;
}
if (libs) env.LD_LIBRARY_PATH = libs + (env.LD_LIBRARY_PATH ? ":" + env.LD_LIBRARY_PATH : "");

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: process.env.CI ? 1 : 0,
  timeout: 420000,
  expect: { timeout: 20000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    browserName: "chromium",
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
      env: env,
    },
  },
  webServer: {
    command: "node node_modules/vite/bin/vite.js preview --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
