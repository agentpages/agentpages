import type { Output } from "./log.js";

/** Where the command reads standard input from. */
export interface CliInput {
  readableEnded?: boolean;
  on(event: "data", listener: (chunk: Uint8Array | string) => void): unknown;
  on(event: "end" | "close", listener: () => void): unknown;
  on(event: "error", listener: (error: Error) => void): unknown;
  off(event: "data", listener: (chunk: Uint8Array | string) => void): unknown;
  off(event: "end" | "close", listener: () => void): unknown;
  off(event: "error", listener: (error: Error) => void): unknown;
  pause(): unknown;
}

/** What the command uses of the `process` of Node. */
export interface CliProcess {
  versions: { node: string };
  argv: readonly string[];
  /** Takes MCP messages in `agentpages mcp`. */
  stdin?: CliInput;
  /** Takes the log, one JSON object a line, or MCP messages in `agentpages mcp`. */
  stdout: Output;
  /** Takes what a person reads. */
  stderr: Output;
  once(signal: "SIGINT" | "SIGTERM", stop: () => void): unknown;
  off?(signal: "SIGINT" | "SIGTERM", stop: () => void): unknown;
}

/** Calls `stop` on the first SIGINT or SIGTERM, and returns a function that removes the listeners. */
export const onStop = (process: CliProcess, stop: () => void): (() => void) => {
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  return () => {
    process.off?.("SIGINT", stop);
    process.off?.("SIGTERM", stop);
  };
};

/** Resolves when the process is told to stop. */
export const stopped = (process: CliProcess): Promise<void> =>
  new Promise((resolve) => {
    onStop(process, resolve);
  });
