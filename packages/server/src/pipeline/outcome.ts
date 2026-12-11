import type { ErrorName } from "@agentpages/protocol";

/** Why the Store refuses a request. */
export interface Refusal {
  error: Exclude<ErrorName, "RateLimited">;
  message: string;
  /** The op of a commit that is to blame. */
  opIndex?: number;
  /** Which rule of a live document's model the request broke. */
  code?: string;
  /** What is there now. */
  current?: string;
}

/** A value, or why the Store refuses the request. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; refusal: Refusal };

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const refuse = (refusal: Refusal): Outcome<never> => ({ ok: false, refusal });
