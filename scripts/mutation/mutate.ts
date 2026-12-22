import { execFileSync } from "node:child_process";
import { failOn, trackedFiles } from "../shared.ts";
import { randomUUID } from "node:crypto";
import { learning, learnRun, remembered, TESTS, testedIn } from "./memory.ts";
import { scopeSince, sourcesIn, writeScope } from "./scope.ts";
import { mutatedSources } from "./sources.ts";

/** `changed` tests what the branch changed since origin/main. Named files are tested since MUTATION_BASE, or whole without it. */
const wanted = process.argv.slice(2);
const isChanged = wanted.includes("changed");
const scope = scopeSince(isChanged ? "origin/main" : (process.env.MUTATION_BASE ?? ""));

const chosen = (): string[] => {
  if (isChanged) return sourcesIn(scope, remembered());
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

/** The run without a mutant takes every test, so it spreads over threads. A run with a mutant has one test file at a time, so it stays on one. */
const COMMIT = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

const env = { ...process.env, VITEST_MAX_WORKERS: "4", MUTATION_RUN: RUN, MUTATION_COMMIT: COMMIT, MUTATION_TESTS: TESTS, ...deadline() };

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
  const started = Date.now();
  const problems = stryker(sources);
  learnRun({ id: RUN, wallMs: Date.now() - started, ms: testedIn(RUN).reduce((sum, { ms }) => sum + ms, 0) });
  return problems;
};

const sources = chosen();

if (isChanged && sources.length === 0) console.log("No mutant to test since origin/main.");
else failOn(sources.length === 0 ? [`No source file to mutate: ${wanted.join(" ")}`] : learning(() => mutate(sources)));
