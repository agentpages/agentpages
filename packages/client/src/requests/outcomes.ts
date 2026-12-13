import type { CallResult, Fault } from "./types.js";

export const succeeded = <T>(value: T): CallResult<T> => ({ ok: true, value });

export const faulted = (fault: Fault): CallResult<never> => ({ ok: false, fault });

export const NOT_SENT: CallResult<never> = faulted({ kind: "not-sent" });

/** The outcome of a call that the host took the view down before. */
export const CLOSED: CallResult<never> = faulted({ kind: "closed" });

/** The fault of an answer that is not one of this protocol. */
export const MALFORMED: Fault = { kind: "malformed" };

export const mapped = <T, U>(outcome: CallResult<T>, map: (value: T) => U): CallResult<U> =>
  outcome.ok ? succeeded(map(outcome.value)) : outcome;

/** Every value of two outcomes, or the first fault. */
export const joined = <T>(first: CallResult<T[]>, second: CallResult<T[]>): CallResult<T[]> => {
  if (!first.ok) return first;
  return mapped(second, (values) => [...first.value, ...values]);
};

/** Whether an attempt got no answer, or only that the Store could not be asked: nobody knows what became of it (REL-8, REL-9). */
export const isUnanswered = (outcome: CallResult<unknown>): boolean =>
  !outcome.ok && (outcome.fault.kind === "timeout" || (outcome.fault.kind === "failure" && outcome.fault.failure.error === "Unavailable"));

/** Whether a request that failed this way may succeed when sent again (REL-10). */
export const isRetryable = (fault: Fault): boolean =>
  fault.kind === "timeout" || (fault.kind === "failure" && fault.failure.retryable);
