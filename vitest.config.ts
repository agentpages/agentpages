import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const packagesDir = new URL("./packages/", import.meta.url);

const domTests = "tests/dom/**/*.test.ts";

const packageName = (folder: string): string => (folder === "agentpages" ? folder : `@agentpages/${folder}`);

const sourceEntry = (folder: string): [string, string] => [
  packageName(folder),
  fileURLToPath(new URL(`${folder}/src/index.ts`, packagesDir)),
];

export default defineConfig({
  resolve: { alias: Object.fromEntries(readdirSync(packagesDir).map(sourceEntry)) },
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "reports/**", "browser/**"],
    expect: { requireAssertions: true, poll: { timeout: 10_000 } },
    testTimeout: 60_000,
    setupFiles: ["scripts/mutation/dry-run.ts"],
    projects: [
      { extends: true, test: { name: "node", exclude: [domTests] } },
      { extends: true, test: { name: "dom", include: [domTests], environment: "jsdom", setupFiles: ["tests/support/screen.ts"] } },
    ],
  },
});
