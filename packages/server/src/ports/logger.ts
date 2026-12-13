import type { LogRecord } from "@agentpages/protocol";

/** A `Wake` that failed. Only the name of its error is logged. */
export interface WakeRecord {
  at: string;
  source: "wake";
  cause: string;
}

export interface Logger {
  /** One record for each request, and one for each failure of the `Wake`. */
  log(record: LogRecord | WakeRecord): void;
}
