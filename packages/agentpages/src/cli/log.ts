import type { AppLogger } from "../app/log.js";

/** Where the command writes to. */
export interface Output {
  write(text: string): unknown;
}

/** A sweep that failed, by the name of its error, or a browser that does not start, by what it said. */
interface FailureRecord {
  at: string;
  source: "sweep" | "browser";
  cause: string;
}

export interface CliLogger extends AppLogger {
  log(record: Parameters<AppLogger["log"]>[0] | FailureRecord): void;
}

/** Writes each record as a line of JSON. */
export const logTo = (output: Output): CliLogger => ({
  log: (record) => {
    output.write(`${JSON.stringify(record)}\n`);
  },
});
