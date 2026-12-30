import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { DRY_RUN, entries, isDom, SCREEN } from "./scripts/mutation/sources.ts";

const selected = (file: string): string[] => {
  const value: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(value) || !value.every((item): item is string => typeof item === "string")) throw new Error(`Invalid test list: ${file}`);
  return value;
};

const selection = process.env.MUTATION_TEST_FILES;
const files = selection === undefined ? undefined : selected(selection);
const domTests = "tests/dom/**/*.test.ts";
const noCoverageProbe = ["tests/mutation-deadline.test.ts"];
const node = files?.length === 0 ? noCoverageProbe : files?.filter((file) => !isDom(file));
const dom = files?.filter(isDom) ?? [domTests];

export default defineConfig({
  resolve: { alias: Object.fromEntries([...entries].map(([name, file]) => [name, path.resolve(file)])) },
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "reports/**", "browser/**"],
    expect: { requireAssertions: true, poll: { timeout: 10_000 } },
    testTimeout: 60_000,
    setupFiles: process.env.MUTATION_RUN === undefined ? [] : [DRY_RUN],
    projects: [
      { extends: true, test: { name: "node", exclude: [domTests], ...(node === undefined ? {} : { include: node }) } },
      { extends: true, test: { name: "dom", include: dom, environment: "jsdom", setupFiles: [SCREEN] } },
    ].filter(({ test }) => test.include?.length !== 0),
  },
});
