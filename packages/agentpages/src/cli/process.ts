import type { Output } from "./log.js";

/** What the command uses of the `process` of Node. */
export interface CliProcess {
  versions: { node: string };
  argv: readonly string[];
  /** Takes the log, one JSON object a line. */
  stdout: Output;
  /** Takes what a person reads. */
  stderr: Output;
  once(signal: "SIGINT" | "SIGTERM", stop: () => void): unknown;
}

/** Resolves when the process is told to stop. */
export const stopped = (process: CliProcess): Promise<void> =>
  new Promise((resolve) => {
    process.once("SIGINT", resolve);
    process.once("SIGTERM", resolve);
  });
