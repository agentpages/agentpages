import { failure, ID_PATTERN, invalidParams, type LogRecord, NAME_PATTERN, type Settled, type Validation, validate } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { causeOf, written } from "./log.js";
import type { CheckedRequest, IncomingRequest, Schemas, Spec, TargetLookup } from "./operation.js";
import type { Outcome, Refusal } from "./outcome.js";
import { transact } from "./transaction.js";

/** Everything that happens in a transaction, from finding the target on. */
export type Inside<P, T, R, Who extends Principal> = (place: TargetLookup<P, T, Who>) => (request: CheckedRequest<P, Who>, tx: Tx) => Promise<Outcome<R>>;

export interface Operation<P, T, R, Who extends Principal> {
  schemas: Pick<Schemas<P, unknown>, "params">;
  spec: Omit<Spec<P, T, R, Who>, "run" | "limits">;
  inside: Inside<P, T, R, Who>;
  /** What the request comes to once its transaction is over, when that is not what the transaction came to. `within` runs another transaction for it. */
  after?: (found: R, within: <X>(inside: Inside<P, T, X, Who>) => Promise<Outcome<X>>) => Promise<Outcome<unknown>>;
  /** Whether it may change what is under its locks. */
  changes?: true;
}

interface Attempt<P, T, R, Who extends Principal> {
  operation: Operation<P, T, R, Who>;
  call: IncomingRequest<Who>;
  requestId: string;
  at: string;
  checked: Validation<P>;
  place: TargetLookup<P, T, Who> | undefined;
}

interface Decided {
  answer: Settled;
  /** What the log record says beside the outcome. */
  noted: Pick<LogRecord, "seq" | "cause">;
  /** Whether the request gets no log record. */
  isQuiet?: boolean;
  /** What the request was about, once its params say. */
  names?: Pick<LogRecord, "opId" | "pageId" | "scope">;
}

const plain = (answer: Settled): Decided => ({ answer, noted: {} });

const failed = (requestId: string, refusal: Refusal): Settled => ({
  kind: "failure",
  failure: failure({ ...refusal, requestId }),
});

const settled = (requestId: string, outcome: Outcome<unknown>): Settled => {
  if (!outcome.ok) return failed(requestId, outcome.refusal);
  const { ok: _ok, isQuiet: _isQuiet, value, ...image } = outcome;
  return { kind: "result", result: value, ...image };
};

const AGAIN = "This is not a mistake in your call: the server could not answer now, and whether the call was done is unknown. Repeat the very same call, with the same opId if it has one: it is done once.";

const STORAGE_DOWN: Outcome<never> = {
  ok: false,
  refusal: { error: "Unavailable", message: AGAIN },
};

const LIMITER_DOWN: Refusal = {
  error: "Unavailable",
  message: AGAIN,
};

const nowhere = (): Refusal => ({ error: "NotFound", message: "The request names no page of this Store." });

const rateLimited = (requestId: string, retryAfterMs: number): Settled =>
  failed(requestId, { error: "RateLimited", message: `These are too many calls for now, and this one was not done. Wait ${retryAfterMs} ms, then repeat it as it is.`, retryAfterMs });

const none = (): undefined => {};

/** What a request that succeeded created, for its log record. */
const createdBy = <P, T, R, Who extends Principal>(spec: Pick<Spec<P, T, R, Who>, "created">, outcome: Outcome<R>): { seq?: number } =>
  outcome.ok ? { ...spec.created?.(outcome.value) } : {};

/** Half of a surrogate pair: text that is not well-formed Unicode, and so cannot be part of a key. */
const LONE_SURROGATE = /\p{Surrogate}/u;

/** What is wrong with what the transport passed beside the input: who makes the request, and the id it goes by. */
const strayEnvelope = ({ principal, requestId }: IncomingRequest<Principal>): Refusal | undefined => {
  if (Object.values(principal).some((text) => LONE_SURROGATE.test(text))) {
    return { error: "InvalidParams", message: "principal: Expected well-formed Unicode." };
  }
  const { name = principal.kind }: { kind: string; name?: string } = principal;
  if (!NAME_PATTERN.test(name)) {
    return { error: "InvalidParams", message: "principal: The name of the viewer must be 1 to 255 characters. Change it where they sign in." };
  }
  return ID_PATTERN.test(requestId) ? undefined : { error: "InvalidParams", message: "requestId: Expected an id." };
};

/** What the rate limiter makes of a request. Nothing when the request may go on. */
const held = async <P, T, R, Who extends Principal>(attempt: Attempt<P, T, R, Who>): Promise<Settled | undefined> => {
  const { call, requestId, place } = attempt;
  const { deps, method, principal } = call;
  const asked = await deps.limiter.check({ principal, method, pageId: place?.names.pageId }).then((limited) => ({ limited }), none);
  if (asked === undefined) return failed(requestId, LIMITER_DOWN);
  return asked.limited && rateLimited(requestId, asked.limited.retryAfterMs);
};

/** What stops a request before its params are looked at. */
const turnedAway = <P, T, R, Who extends Principal>(attempt: Attempt<P, T, R, Who>): Promise<Settled | undefined> => {
  const stray = strayEnvelope(attempt.call);
  return stray === undefined ? held(attempt) : Promise.resolve(failed(attempt.requestId, stray));
};

/** What a transaction comes to, and what the request then comes to with no lock held. */
const finished = async <P, T, R, Who extends Principal>(
  { inside, after }: Operation<P, T, R, Who>,
  within: <X>(inside: Inside<P, T, X, Who>) => Promise<Outcome<X>>,
): Promise<{ outcome: Outcome<R>; last: Outcome<unknown> }> => {
  const outcome = await within(inside);
  return { outcome, last: outcome.ok && after !== undefined ? await after(outcome.value, within) : outcome };
};

/** Whether a change may be saved: it succeeded, or its storage did not answer. */
const maySave = (outcome: Outcome<unknown>): boolean => outcome.ok || outcome === STORAGE_DOWN;

const isQuiet = (outcome: Outcome<unknown>): boolean => outcome.ok && outcome.isQuiet === true;

/** The checks of a request in the order the spec gives them. The first that fails decides the answer. */
const decide = async <P, T, R, Who extends Principal>(attempt: Attempt<P, T, R, Who>): Promise<Decided> => {
  const { operation, call, requestId, at, checked, place } = attempt;
  const { deps, method, principal, signal } = call;
  const turned = await turnedAway(attempt);
  if (turned !== undefined) return plain(turned);
  if (!checked.ok) return plain({ kind: "failure", failure: invalidParams({ requestId, issues: checked.issues }) });
  const malformed = operation.spec.malformed?.(checked.value, deps);
  if (malformed !== undefined) return plain(failed(requestId, malformed));
  if (place === undefined) return plain(failed(requestId, nowhere()));
  const request = { deps, method, principal, requestId, at, params: checked.value, signal };
  const within = async <X>(inside: Inside<P, T, X, Who>): Promise<Outcome<X>> =>
    (await transact({ storage: deps.storage, locks: place.locks, run: (tx: Tx) => inside(place)(request, tx) })) ?? STORAGE_DOWN;
  const { outcome, last } = await finished(operation, within);
  if (operation.changes && maySave(last)) deps.waking.wake(place.locks);
  return { answer: settled(requestId, last), isQuiet: isQuiet(last), noted: createdBy(operation.spec, outcome) };
};

/** What is told of a defect, which no other input avoids. */
const failedText = (requestId: string): string =>
  `This is not a mistake in your call: the Store failed, and its log has the cause under requestId ${requestId}. Do not repeat the call. Tell your person, with that requestId.`;

const crashed =
  (requestId: string) =>
  (error: unknown): Decided => ({
    answer: failed(requestId, { error: "Internal", message: failedText(requestId) }),
    noted: { cause: causeOf(error) },
  });

const verdictOf = (answer: Settled): { outcome: "ok" } | { outcome: "error"; error: string } =>
  answer.kind === "failure" ? { outcome: "error", error: answer.failure.error } : { outcome: "ok" };

interface Arrived<Who extends Principal> {
  call: IncomingRequest<Who>;
  requestId: string;
  at: string;
}

/** What a request comes to, with what it was about. A defect of the checks of its params is a defect like any other. */
const answered = async <P, T, R, Who extends Principal>(operation: Operation<P, T, R, Who>, arrived: Arrived<Who>): Promise<Decided> => {
  const checked = validate(operation.schemas.params, arrived.call.input);
  const place = checked.ok ? operation.spec.target(checked.value, arrived.call.deps) : undefined;
  const decided = await decide({ operation, ...arrived, checked, place }).catch(crashed(arrived.requestId));
  return { ...decided, names: place?.names ?? {} };
};

/** Answers one request and writes its one log record, unless it is a quiet one. An id its host chose badly is replaced, and the request refused. */
export const handle = async <P, T, R, Who extends Principal>(
  operation: Operation<P, T, R, Who>,
  call: IncomingRequest<Who>,
): Promise<Settled> => {
  const { clock, ids, logger } = call.deps;
  const started = clock.now();
  const at = new Date(started).toISOString();
  const requestId = ID_PATTERN.test(call.requestId) ? call.requestId : ids.id();
  const { answer, isQuiet: isUnlogged, noted, names } = await answered(operation, { call, requestId, at }).catch(crashed(requestId));
  if (isUnlogged === true) return answer;
  await written(logger, {
    at,
    requestId,
    ...names,
    actor: await call.deps.actors.actorOf({ principal: call.principal, pageId: names?.pageId }),
    method: call.method,
    ...verdictOf(answer),
    ...noted,
    durationMs: clock.now() - started,
  });
  return answer;
};
