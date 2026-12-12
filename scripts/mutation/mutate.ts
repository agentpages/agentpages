import { execFileSync } from "node:child_process";
import { failOn, trackedFiles } from "../shared.ts";
import { learning } from "./memory.ts";
import { mutatedSources } from "./sources.ts";

const git = (...args: string[]): string[] => execFileSync("git", args, { encoding: "utf8" }).split("\n");

const changedFiles = (): string[] => [...git("diff", "--name-only", "--merge-base", "origin/main"), ...git("ls-files", "--others", "--exclude-standard")];

const chosenBy = (wanted: string[]): string[] => {
  if (wanted.length === 0) return mutatedSources();
  const files = new Set(wanted.includes("changed") ? changedFiles() : trackedFiles(...wanted));
  return mutatedSources().filter((source) => files.has(source));
};

/** The run without a mutant takes every test, so it spreads over threads. A run with a mutant has one test file at a time, so it stays on one. */
const env = { ...process.env, VITEST_MAX_WORKERS: "4" };

/** Many mutants make a test wait for what never comes, which takes time but no processor: a machine of CI, with four, has work for eight. */
const CONCURRENCY = process.env.CI === undefined ? "4" : "8";

const mutate = (sources: string[]): string[] => {
  try {
    execFileSync("stryker", ["run", "--testRunner", "likeliest-test-first", "--concurrency", CONCURRENCY, "--mutate", sources.join(",")], { stdio: "inherit", env });
    return [];
  } catch {
    return ["Mutation testing failed."];
  }
};

const wanted = process.argv.slice(2);
const sources = chosenBy(wanted);

failOn(sources.length === 0 ? [`No source file to mutate: ${wanted.join(" ")}`] : learning(() => mutate(sources)));
