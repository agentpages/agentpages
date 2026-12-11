import type { Failure } from "@agentpages/protocol";

/** Why a call got no result. */
export type Fault =
  /** The host's error (section 4.6), after the last attempt (REL-13). */
  | { kind: "failure"; failure: Failure }
  /** No answer to the last attempt. The outcome is unknown (REL-9). */
  | { kind: "timeout" }
  /** The request's `opId` may no longer be sent. The outcome is unknown (REL-5). */
  | { kind: "expired" }
  /** Never sent: a commit ahead of it failed (REL-20, REL-34). */
  | { kind: "not-sent" }
  /** The host took the view down before an answer (EXT-8). */
  | { kind: "closed" }
  /** The answer is not one of this protocol. */
  | { kind: "malformed" };

/** What a call resolves with. A call never rejects. */
export type CallResult<T> = { ok: true; value: T } | { ok: false; fault: Fault };
