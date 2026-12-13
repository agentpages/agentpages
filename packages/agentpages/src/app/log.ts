import type { LogRecord } from "@agentpages/protocol";
import type { WakeRecord } from "@agentpages/server";

/** One HTTP request. It names the route and never the path, which can hold a secret. */
export interface HttpRecord {
  at: string;
  source: "http";
  route: string;
  status: number;
  durationMs: number;
  /** The name of the error, when the request failed with one. */
  cause?: string;
}

export interface AppLogger {
  log(record: LogRecord | WakeRecord | HttpRecord): void;
}

/** What a log says of an error: nothing it holds. */
export const causeOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);
