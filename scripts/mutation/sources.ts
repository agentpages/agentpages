import { trackedFiles } from "../shared.ts";

/** The files whose every mutant a test must notice. */
export const mutatedSources = (): string[] => trackedFiles("packages/*/src/*.ts").filter((file) => !file.endsWith(".test.ts"));
