import type { Fault, Outcome } from "./types.js";

export const succeeded = <T>(value: T): Outcome<T> => ({ ok: true, value });

export const faulted = (fault: Fault): Outcome<never> => ({ ok: false, fault });

export const NOT_SENT: Outcome<never> = faulted({ kind: "not-sent" });

/** The outcome of a call that the host took the view down before. */
export const CLOSED: Outcome<never> = faulted({ kind: "closed" });

/** The fault of an answer that is not one of this protocol. */
export const MALFORMED: Fault = { kind: "malformed" };

export const mapped = <T, U>(outcome: Outcome<T>, map: (value: T) => U): Outcome<U> =>
  outcome.ok ? succeeded(map(outcome.value)) : outcome;

/** Every value of two outcomes, or the first fault. */
export const joined = <T>(first: Outcome<T[]>, second: Outcome<T[]>): Outcome<T[]> => {
  if (!first.ok) return first;
  return mapped(second, (values) => [...first.value, ...values]);
};

/** Whether a request that failed this way may succeed when sent again (REL-10). */
export const isRetryable = (fault: Fault): boolean =>
  fault.kind === "timeout" || (fault.kind === "failure" && fault.failure.retryable);
