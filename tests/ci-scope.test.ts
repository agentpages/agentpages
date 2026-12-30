import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { scopeFor } from "../scripts/ci-scope.ts";
import { testFiles } from "../scripts/mutation/reach.ts";

const speed = "browser/whiteboard-speed.spec.ts";
const full = {
  full: true, packages: true, allTests: true, hasTests: true, testShards: [1, 2, 3, 4, 5, 6, 7, 8], testTotal: 8,
  hasBrowser: true, browserShards: [1, 2, 3, 4], browserTotal: 4, browserSpecs: [], hasSpeed: true,
};

test("an empty base runs all checks, as do changes to shared configuration", () => {
  const output = execFileSync(process.execPath, ["scripts/ci-scope.ts", "plan", ""], { encoding: "utf8" });
  const plan: unknown = JSON.parse(output);
  expect(plan).toMatchObject(full);
  for (const file of ["pnpm-lock.yaml", "vitest.config.ts", ".github/workflows/ci.yml", "tsdown.view.ts"]) {
    expect(scopeFor([file], false)).toMatchObject(full);
  }
});

test("docs and unrelated workflows alone require only lint", () => {
  expect(scopeFor(["AGENTS.md", ".github/workflows/mutation.yml"], false)).toMatchObject({
    full: false, packages: false, hasTests: false, testShards: [], hasBrowser: false, hasSpeed: false,
  });
});

test("a script change runs only the test that imports it", () => {
  expect(scopeFor(["scripts/mutation/report.ts"], false)).toMatchObject({
    packages: false, tests: ["tests/mutation-report.test.ts"], testShards: [1], hasBrowser: false, hasSpeed: false,
  });
});

test("a SQLite source checks packages, browsers and only tests that reach SQLite", () => {
  const plan = scopeFor(["packages/sqlite/src/locks/waiters.ts"], false);
  expect(plan).toMatchObject({ full: false, packages: true, allTests: false, browserShards: [1, 2, 3, 4], browserSpecs: [], hasSpeed: true });
  expect(plan.speedSpecs).toContain(speed);
  expect(plan.tests).toContain("tests/sqlite.test.ts");
  expect(plan.tests).toContain("tests/cli.test.ts");
  expect(plan.tests).not.toContain("tests/mutation-report.test.ts");
});

test("spec changes reach both drift and type checks through their shared reader", () => {
  const plan = scopeFor(["spec/agentpages.md"], false);
  expect(plan.tests).toEqual(expect.arrayContaining(["tests/spec-drift.test.ts", "tests/spec-types.test.ts"]));
  expect(plan.packages).toBe(false);
});

test("a package README runs its examples and the tests that use the package", () => {
  const plan = scopeFor(["packages/protocol/README.md"], false);
  expect(plan.tests).toContain("tests/readme.test.ts");
  expect(plan.tests).toContain("tests/spec-drift.test.ts");
  expect(plan.testTotal).toBe(8);
});

test("a nested DOM test can run by itself", () => {
  const file = "tests/dom/doc-keys.test.ts";
  expect(scopeFor([file], false)).toMatchObject({ tests: [file], testShards: [1], browserShards: [] });
});

test("Vitest adds shards at 21, 61 and 151 affected tests", () => {
  const files = testFiles();
  const totals = [20, 21, 60, 61, 150, 151].map((size) => scopeFor(files.slice(0, size), false).testTotal);
  expect(totals).toStrictEqual([1, 2, 2, 4, 4, 8]);
});

test("changed browser specs run individually, omitting deleted specs and unrelated projects", () => {
  const spec = "browser/files.spec.ts";
  expect(scopeFor([spec, "browser/deleted.spec.ts"], false)).toMatchObject({
    browserSpecs: [spec], browserShards: [1], hasTests: false, speedSpecs: [], hasSpeed: false,
  });
  expect(scopeFor([speed], false)).toMatchObject({ hasBrowser: false, browserShards: [], speedSpecs: [speed], hasSpeed: true });
  expect(scopeFor(["browser/support/app.ts"], false)).toMatchObject({ browserShards: [1, 2, 3, 4], hasSpeed: true });
});
