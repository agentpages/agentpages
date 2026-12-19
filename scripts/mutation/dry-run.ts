import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, inject, vi } from "vitest";
import { fileOf, isTimed } from "./order.ts";

declare module "vitest" {
  export interface ProvidedContext {
    mode: "dry-run" | "mutant";
  }
}

/**
 * Stryker's code in every statement makes a test through a hot loop of a mutated source several times slower: on #55 one went from 2.6 s to 15 s on a laptop, and past a minute on CI.
 * In the run without a mutant a test may take five minutes. With a mutant it may take SLACK times what it took then, and a minute more, before it fails as endless.
 */
const DRY_RUN_TIMEOUT_MS = 5 * 60_000;
const SLACK = 3;
const MARGIN_MS = 60_000;

const slowestOfThisFile = (): number => {
  const tests: unknown = JSON.parse(readFileSync(String(process.env.MUTATION_TESTS), "utf8"));
  const file = path.relative(process.cwd(), String(expect.getState().testPath));
  const times = (Array.isArray(tests) ? tests.filter(isTimed) : []).filter(({ id }) => fileOf(id) === file).map(({ timeSpentMs }) => timeSpentMs);
  return Math.max(0, ...times);
};

const mode = inject("mode");
if (mode === "dry-run") vi.setConfig({ testTimeout: DRY_RUN_TIMEOUT_MS });
if (mode === "mutant") vi.setConfig({ testTimeout: SLACK * slowestOfThisFile() + MARGIN_MS });
