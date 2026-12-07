import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "browser",
  outputDir: "reports/browser",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  expect: { timeout: 10_000 },
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
});
