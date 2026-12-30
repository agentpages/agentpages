import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { failOn, trackedFiles } from "../shared.ts";
import { FOLDER, LEARNED, learning, learnRun, leaveUnfinished, openSources, remembered, TESTS, testedIn } from "./memory.ts";
import { testsReaching } from "./reach.ts";
import { scopeSince, sourcesIn, writeScope } from "./scope.ts";
import { mutatedSources } from "./sources.ts";

/** `changed` tests what the branch changed since origin/main. Named files are tested since MUTATION_BASE, or whole without it. */
const wanted = process.argv.slice(2);
const isChanged = wanted.includes("changed");
const scope = scopeSince(isChanged ? "origin/main" : (process.env.MUTATION_BASE ?? ""));

const chosen = (): string[] => {
  if (isChanged) return sourcesIn(scope, { outcomes: remembered(), open: openSources() });
  if (wanted.length === 0) return mutatedSources();
  const files = new Set(trackedFiles(...wanted));
  return mutatedSources().filter((source) => files.has(source));
};

const RUN = randomUUID();

/** MUTATION_MINUTES, if set, is how long a run may test mutants before it stops and remembers what it decided. */
const deadline = (): Record<string, string> => {
  const minutes = process.env.MUTATION_MINUTES;
  return minutes === undefined ? {} : { MUTATION_DEADLINE: String(Date.now() + Number(minutes) * 60_000) };
};

const COMMIT = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

const selection = path.join(FOLDER, "test-files.json");
const reports = path.join(LEARNED, "reports");

const env = { ...process.env, TEST_FILES: selection, VITEST_MAX_WORKERS: "4", MUTATION_RUN: RUN, MUTATION_COMMIT: COMMIT, MUTATION_TESTS: TESTS, ...deadline() };

/** Many mutants make a test wait for what never comes, which takes time but no processor: a machine of CI, with four, has work for eight. */
const CONCURRENCY = process.env.CI === undefined ? "4" : "8";

const stryker = (sources: string[]): string[] => {
  try {
    execFileSync("stryker", ["run", "--testRunner", "likeliest-test-first", "--concurrency", CONCURRENCY, "--mutate", sources.join(",")], { stdio: "inherit", env });
    return [];
  } catch {
    return ["Mutation testing failed."];
  }
};

const mutate = (sources: string[]): string[] => {
  writeScope(scope);
  writeFileSync(selection, JSON.stringify(testsReaching(sources)));
  const started = Date.now();
  const problems = stryker(sources);
  const report = path.join(reports, "stryker.json");
  if (existsSync(report)) renameSync(report, path.join(reports, `${RUN}.json`));
  else leaveUnfinished();
  learnRun({ id: RUN, wallMs: Date.now() - started, ms: testedIn(RUN).reduce((sum, { ms }) => sum + ms, 0) });
  return problems;
};

const sources = chosen();

if (isChanged && sources.length === 0) console.log("No mutant to test since origin/main.");
else failOn(sources.length === 0 ? [`No source file to mutate: ${wanted.join(" ")}`] : learning(RUN, () => mutate(sources)));
