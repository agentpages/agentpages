import type { AppLogger } from "../app/log.js";

/** Where the command writes to. */
export interface Output {
  write(text: string): unknown;
}

/** A sweep that failed. */
interface SweepRecord {
  at: string;
  source: "sweep";
  /** The name of the error. */
  cause: string;
}

export interface CliLogger extends AppLogger {
  log(record: Parameters<AppLogger["log"]>[0] | SweepRecord): void;
}

/** Writes each record as a line of JSON. */
export const logTo = (output: Output): CliLogger => ({
  log: (record) => {
    output.write(`${JSON.stringify(record)}\n`);
  },
});
