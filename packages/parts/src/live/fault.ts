import type { CallResult } from "@agentpages/client";
import type { Commit } from "@agentpages/protocol";

/** Why what a person did was not saved. */
export type StepFault = Extract<CallResult<Commit>, { ok: false }>["fault"];

/** Why the Store lets someone change nothing more. */
const FINAL = new Set(["Unauthenticated", "Forbidden", "NotFound"]);

export const isFinal = (fault: StepFault): boolean => fault.kind === "failure" && FINAL.has(fault.failure.error);

/** Why the Store took a commit back. Undefined when it has it, or when that is not known as the view is closed or offline. */
export const refusalOf = (outcome: CallResult<Commit>): StepFault | undefined =>
  outcome.ok || outcome.fault.kind === "not-sent" || outcome.fault.kind === "closed" ? undefined : outcome.fault;
