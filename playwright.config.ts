import { defineConfig, devices } from "@playwright/test";

const SPEED = /-speed\.spec\.ts$/u;

export default defineConfig({
  testDir: "browser",
  outputDir: "reports/browser",
  projects: [
    { name: "behaviour", testIgnore: SPEED },
    { name: "speed", testMatch: SPEED, dependencies: ["behaviour"], workers: 1 },
  ],
  fullyParallel: true,
  forbidOnly: true,
  retries: process.env.CI === "true" ? 1 : 0,
  reporter: "list",
  expect: { timeout: 10_000 },
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
});
