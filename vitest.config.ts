import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { stringList } from "./scripts/shared.ts";
import { DRY_RUN, entries, isDom, SCREEN } from "./scripts/mutation/sources.ts";

const selection = process.env.TEST_FILES;
const files = selection === undefined ? undefined : stringList(readFileSync(selection, "utf8"));
const domTests = "tests/dom/**/*.test.ts";
const noCoverageProbe = ["tests/mutation-deadline.test.ts"];
const node = process.env.MUTATION_RUN !== undefined && files?.length === 0 ? noCoverageProbe : files?.filter((file) => !isDom(file));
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
