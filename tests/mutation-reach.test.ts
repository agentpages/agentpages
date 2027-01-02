import { expect, test } from "vitest";
import { runtimeImports, testsReaching } from "../scripts/mutation/reach.ts";
import { DRY_RUN, SCREEN } from "../scripts/mutation/sources.ts";
import { trackedFiles } from "../scripts/shared.ts";

const imports = (code: string): string[] => runtimeImports("tests/example.test.ts", code);

test("type declarations and lists of only types add no runtime dependencies", () => {
  expect(imports(`
    import type { A } from "@agentpages/cli";
    import { type B, type C } from "./support/app.ts";
    export type * from "@agentpages/host";
    export type { D } from "@agentpages/cli";
    export { type E, type F } from "./support/app.ts";
  `)).toStrictEqual([]);
});

test("mixed lists, side effects and empty lists evaluate the target module", () => {
  expect(imports(`
    import { type A, open } from "@agentpages/cli";
    export { type B, retryWaitMs } from "@agentpages/protocol";
    export * from "./support/app.js";
    import "./support/screen";
    import {} from "./support/sqlite.ts";
    export {} from "../packages/sqlite/src";
  `)).toStrictEqual([
    "packages/cli/src/index.ts", "packages/protocol/src/index.ts", "tests/support/app.ts",
    "tests/support/screen.ts", "tests/support/sqlite.ts", "packages/sqlite/src/index.ts",
  ]);
});

test("a workspace subpath resolves to its own entry and unresolved local imports stop selection", () => {
  expect(imports('import "@agentpages/renderer/chromium"')).toStrictEqual(["packages/renderer/browser/chromium.ts"]);
  expect(() => imports('import "./missing.ts"')).toThrow("Unresolved local import");
});

test("a test reaches SQLite through helpers, re-exports and the command package", () => {
  const tests = testsReaching(["packages/sqlite/src/locks/waiters.ts"]);
  expect(tests).toEqual(expect.arrayContaining(["tests/sqlite.test.ts", "tests/cli.test.ts"]));
  expect(tests).not.toContain("tests/mutation-plan.test.ts");
});

test("Vitest setup files count for every project that loads them", () => {
  expect(testsReaching([DRY_RUN])).toStrictEqual(trackedFiles("tests/*.test.ts", "packages/*.test.ts"));
  expect(testsReaching([SCREEN])).toStrictEqual(trackedFiles("tests/dom/*.test.ts"));
});
