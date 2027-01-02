import { defineConfig } from "@playwright/test";

// The journey runs against the built app (`pnpm e2e` builds first), in one
// Chromium, with one worker: kamino-dev is a shared box. It runs twice, one
// after the other: a phone held upright (390 x 844, the first layout) and the
// same phone on its side (844 x 390). The preview server is started for the
// run and stopped after it.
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
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
      env: env,
    },
  },
  projects: [
    { name: "portrait", use: { viewport: { width: 390, height: 844 } } },
    { name: "landscape", use: { viewport: { width: 844, height: 390 } } },
  ],
  webServer: {
    command: "node node_modules/vite/bin/vite.js preview --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
