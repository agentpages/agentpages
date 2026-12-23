import { defineConfig, devices } from "@playwright/test";

/** Specs that time the code. They run after all others, one at a time, so that no other test slows them down. */
const SPEED = /-speed\.spec\.ts$/u;

export default defineConfig({
  testDir: "browser",
  outputDir: "reports/browser",
  fullyParallel: true,
  forbidOnly: true,
  retries: process.env.CI === "true" ? 1 : 0,
  reporter: "list",
  expect: { timeout: 10_000 },
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  projects: [
    { name: "behaviour", testIgnore: SPEED, teardown: "speed" },
    { name: "speed", testMatch: SPEED, workers: 1 },
  ],
});
