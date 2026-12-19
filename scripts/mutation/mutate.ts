import { execFileSync } from "node:child_process";
import { failOn, trackedFiles } from "../shared.ts";
import { learning, remembered } from "./memory.ts";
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

/** The run without a mutant takes every test, so it spreads over threads. A run with a mutant has one test file at a time, so it stays on one. */
const env = { ...process.env, VITEST_MAX_WORKERS: "4" };

/** Many mutants make a test wait for what never comes, which takes time but no processor: a machine of CI, with four, has work for eight. */
const CONCURRENCY = process.env.CI === undefined ? "4" : "8";

const mutate = (sources: string[]): string[] => {
  try {
    writeScope(scope);
    execFileSync("stryker", ["run", "--testRunner", "likeliest-test-first", "--concurrency", CONCURRENCY, "--mutate", sources.join(",")], { stdio: "inherit", env });
    return [];
  } catch {
    return ["Mutation testing failed."];
  }
};

const sources = chosen();

if (isChanged && sources.length === 0) console.log("No mutant to test since origin/main.");
else failOn(sources.length === 0 ? [`No source file to mutate: ${wanted.join(" ")}`] : learning(() => mutate(sources)));
