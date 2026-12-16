import {
  type ConvertMethods,
  type DownloadMethods,
  type FilesMethods,
  type FramesMethods,
  fromJsonRpcError,
  type IdentityMethods,
  type Limits,
  MAX_ATTEMPTS,
  METHOD_SCHEMAS,
  type Peer,
  type Reply,
  retryWaitMs,
  type StateMethods,
  type Timers,
  validate,
} from "@agentpages/protocol";
import { CLOSED, faulted, isRetryable, isUnanswered, MALFORMED, succeeded } from "./outcomes.js";
import { createPauses } from "./pauses.js";
import type { CallResult } from "./types.js";

/** The methods a view calls on its host. */
interface Asked extends StateMethods, IdentityMethods, FilesMethods, ConvertMethods, DownloadMethods, FramesMethods {}

interface Request<M extends keyof Asked> {
  method: M;
  params: Asked[M]["params"];
  /** The time after which the request's `opId` may no longer be sent (REL-5). */
  expiresAt?: number;
  /** Is told of each attempt that got no answer. */
  unanswered?: () => void;
}

export interface Requests {
  /** Sends a request until it is answered for good or its attempts run out (section 7.3). */
  ask<M extends keyof Asked>(request: Request<M>): Promise<CallResult<Asked[M]["result"]>>;
  /** The `expiresAt` of a request whose `opId` is first sent now. */
  deadline(): number;
  /** Resolves after `ms`, or when the requests close. */
  pause(ms: number): Promise<void>;
  /** Ends every pause and sends nothing more: a request not answered yet, or made later, is `closed`. */
  close(): void;
}

export interface Asking {
  peer: Peer;
  timers: Timers;
  clock: { now(): number };
  random: () => number;
  limits: Limits;
}

const failureOutcome = (error: unknown): CallResult<never> => {
  const failure = fromJsonRpcError(error);
  return faulted(failure === undefined ? MALFORMED : { kind: "failure", failure });
};

const resultOutcome = <M extends keyof Asked>(method: M, result: unknown): CallResult<Asked[M]["result"]> => {
  const read = validate<Asked[M]["result"]>(METHOD_SCHEMAS[method].result, result);
  return read.ok ? succeeded(read.value) : faulted(MALFORMED);
};

/** What one answer means. No answer in time is a `timeout` (REL-9). */
const outcomeOf = <M extends keyof Asked>(method: M, reply: Reply): CallResult<Asked[M]["result"]> => {
  if (reply.kind === "result") return resultOutcome(method, reply.result);
  if (reply.kind === "error") return failureOutcome(reply.error);
  return faulted({ kind: "timeout" });
};

export const createRequests = ({ peer, timers, clock, random, limits }: Asking): Requests => {
  const pauses = createPauses(timers);
  const state = { open: true };
  const send = async <M extends keyof Asked>({ method, params, unanswered }: Request<M>): Promise<CallResult<Asked[M]["result"]>> => {
    const reply = await peer.request({ method, params, timeoutMs: limits.requestTimeoutMs });
    if (!state.open) return CLOSED;
    const outcome = outcomeOf(method, reply);
    if (isUnanswered(outcome)) unanswered?.();
    return outcome;
  };
  const attempt = async <M extends keyof Asked>(
    request: Request<M>,
    made: number,
  ): Promise<CallResult<Asked[M]["result"]>> => {
    if (!state.open) return CLOSED;
    if (clock.now() > (request.expiresAt ?? Infinity)) return faulted({ kind: "expired" });
    const outcome = await send(request);
    if (outcome.ok || !isRetryable(outcome.fault) || made + 1 === MAX_ATTEMPTS) return outcome;
    const { failure }: { kind: string; failure?: { retryAfterMs?: number } } = outcome.fault;
    await pauses.wait(retryWaitMs({ ...failure, attempt: made }, random));
    return attempt(request, made + 1);
  };
  return {
    ask: (request) => attempt(request, 0),
    deadline: () => clock.now() + limits.opRetentionSeconds * 1000,
    pause: (ms) => pauses.wait(ms),
    close: () => {
      state.open = false;
      pauses.end();
    },
  };
};
