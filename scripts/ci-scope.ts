import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { testFiles, testsReaching } from "./mutation/reach.ts";
import { changedFiles, trackedFiles } from "./shared.ts";

const GLOBAL = new Set([
  "pnpm-lock.yaml", "package.json", "vitest.config.ts", "tsconfig.json", "tsconfig.base.json",
  "tsdown.config.ts", "tsdown.view.ts", "api-extractor.base.json", ".github/actions/install/action.yml", ".github/workflows/ci.yml",
]);

const affectsPackages = (file: string): boolean => /^(?:packages\/|tsconfig[^/]*\.json$|tsdown[^/]*\.ts$)/u.test(file);
const isSpeed = (file: string): boolean => file.endsWith("-speed.spec.ts");

const packageTargets = (file: string, folder: string): string[] => [
  ...(file === `${folder}README.md` ? ["tests/readme.test.ts"] : []),
  ...(!file.endsWith(".ts") || file === `${folder}tsdown.config.ts` ? [`${folder}src/index.ts`] : []),
];

const targetsOf = (file: string): string[] => {
  if (file.startsWith("spec/")) return ["tests/support/spec.ts"];
  if (!/^(?:packages|scripts|tests)\//u.test(file)) return [];
  const targets = existsSync(file) ? [file] : [];
  const folder = /^packages\/[^/]+\//u.exec(file)?.[0];
  return folder === undefined ? targets : [...targets, ...packageTargets(file, folder)];
};

const affectedTests = (changed: string[]): string[] => {
  const targets = changed.flatMap(targetsOf);
  return targets.length === 0 ? [] : testsReaching(targets);
};

const shards = (length: number): number[] => Array.from({ length }, (_, index) => index + 1);

const testCount = (files: number): number => {
  if (files === 0) return 0;
  if (files <= 20) return 1;
  if (files <= 60) return 2;
  return files <= 150 ? 4 : 8;
};

const browserPlan = (changed: string[], full: boolean) => {
  const relevant = changed.filter((file) => /^(?:packages\/|browser\/|playwright\.config\.ts$)/u.test(file));
  const all = full || relevant.some((file) => !/^browser\/[^/]+\.spec\.ts$/u.test(file));
  const specs = all ? trackedFiles("browser/*-speed.spec.ts") : relevant;
  const existing = specs.filter(existsSync);
  const browserSpecs = existing.filter((file) => !isSpeed(file));
  const speedSpecs = existing.filter(isSpeed);
  const browserTotal = all ? 4 : Math.min(4, browserSpecs.length);
  return { browserSpecs, browserShards: shards(browserTotal), browserTotal, hasBrowser: browserTotal > 0, speedSpecs, hasSpeed: speedSpecs.length > 0 };
};

export const scopeFor = (changed: string[], forceFull: boolean) => {
  const full = forceFull || changed.some((file) => GLOBAL.has(file));
  const tests = full ? testFiles() : affectedTests(changed);
  const testTotal = full ? 8 : testCount(tests.length);
  return {
    full, packages: full || changed.some(affectsPackages), tests, allTests: full,
    testShards: shards(testTotal), testTotal, hasTests: testTotal > 0, ...browserPlan(changed, full),
  };
};

const planSince = (base: string, local: boolean) => scopeFor(base === "" ? [] : changedFiles(base, local), base === "");

const writeTests = (file: string, tests: string[]): void => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(tests));
};

const runTests = (): void => {
  const { tests } = planSince("origin/main", true);
  if (tests.length === 0) {
    console.log("No test affected since origin/main.");
    return;
  }
  const file = "reports/ci-tests.json";
  writeTests(file, tests);
  execFileSync("pnpm", ["test"], { stdio: "inherit", env: { ...process.env, TEST_FILES: file } });
};

const main = (): void => {
  const [mode, base = "", output] = process.argv.slice(2);
  if (mode === "run-tests") runTests();
  else if (mode === "plan") console.log(JSON.stringify(planSince(base, false)));
  else if (mode === "write-tests" && output !== undefined) writeTests(output, planSince(base, false).tests);
  else throw new Error("Expected plan [base], write-tests <base> <outFile> or run-tests.");
};

if (import.meta.main) main();
