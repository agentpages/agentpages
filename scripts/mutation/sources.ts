import { readdirSync } from "node:fs";
import { trackedFiles } from "../shared.ts";

const packageName = (folder: string): string => (folder === "agentpages" ? folder : `@agentpages/${folder}`);

export const entries = new Map<string, string>([
  ["@agentpages/renderer/chromium", "packages/renderer/browser/chromium.ts"],
  ...readdirSync("packages").map((folder): [string, string] => [packageName(folder), `packages/${folder}/src/index.ts`]),
]);

export const SCREEN = "tests/support/screen.ts";
export const DRY_RUN = "scripts/mutation/dry-run.ts";
export const isDom = (file: string): boolean => file.startsWith("tests/dom/");

/** The files whose every mutant a test must notice. */
export const mutatedSources = (): string[] => trackedFiles("packages/*/src/*.ts").filter((file) => !file.endsWith(".test.ts"));
