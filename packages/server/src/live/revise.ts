import { fromBase64, type LiveAuthor, type LiveChange, type LiveDocument, type LiveEdited, type LiveModel, type LiveVerdict, type StateLimits } from "@agentpages/protocol";
import type { Key, Reader } from "@agentpages/storage";
import { type Deps, inTurn, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Before, Pending, StoreOp } from "../state/records.js";
import type { Edition } from "./edition.js";
import { type FoundLive, found, foundAt, modelOf } from "./find.js";
import { FOLDED } from "./fold.js";
import { type Claims, claimed } from "./writers.js";
import type { Principal } from "../access/principal.js";

/** What an op made of a live document, and before which revision. */
interface Made {
  change: LiveChange | null;
  claims: Claims;
  revision: number;
  deleted: boolean;
}

const isBeyond = ({ maxLiveBytes }: StateLimits, bytes: number): boolean => bytes > maxLiveBytes;

/**
 * The next revision of a live document. It is a checkpoint once as many rows as a fold reads follow the last, once the
 * bytes kept since the last may be more than `maxLiveBytes`, or when it saves no update: then the state is measured.
 */
const editionOf = (live: Live, [{ held, document }, { change, claims, revision, deleted }]: [FoundLive, Made]): Edition => {
  const next = revision + 1;
  const bytes = held.bytes + (change?.update.length ?? 0);
  const isCheckpoint = change === null || next - held.from >= FOLDED || isBeyond(live.limits, bytes);
  if (!isCheckpoint) return { deleted, held: { ...held, bytes }, bytes: change.update, change, claims };
  const state = modelOf(live.deps, held.model).state({ ...document, parts: change === null ? document.parts : [...document.parts, change.update] });
  return { deleted, held: { ...held, from: next, bytes: state.length }, bytes: state, change, claims };
};

export interface Revising {
  deps: Deps;
  limits: StateLimits;
  scope: Key;
  principal: Principal;
  /** In whose name they write. */
  author: LiveAuthor;
  /** The model of each live collection of the page. */
  models: ReadonlyMap<string, string>;
}

type Live = Revising & { tx: Reader };

type Changing = Extract<StoreOp, { op: "merge" | "restore" | "edit" | "delete" }>;

type Merge = Extract<StoreOp, { op: "merge" }>;

/** What an op changed, and as whom. */
interface Changed extends LiveEdited {
  claims: Claims;
}

const NONE: Claims = new Map();

const silent = (change: LiveChange | null): Outcome<Changed> => ok({ change, answer: null, claims: NONE });

const merged = async ({ scope, principal, author, tx }: Live, { model, document, op }: { model: LiveModel; document: LiveDocument; op: Merge }): Promise<Outcome<Changed>> => {
  const update = fromBase64(op.update);
  const claims = await claimed(tx, { scope, named: op, principal, writers: model.writers(document, update) });
  if (!claims.ok) return claims;
  const verdict = model.merge(document, { update, by: author });
  return verdict.ok ? ok({ change: verdict.value, answer: null, claims: claims.value }) : verdict;
};

const edited = (verdict: LiveVerdict<LiveEdited>): Outcome<Changed> => (verdict.ok ? ok({ ...verdict.value, claims: NONE }) : verdict);

/** What an op makes of a live document. */
const changed = async (live: Live, [op, { held, document }]: [Changing, FoundLive]): Promise<Outcome<Changed>> => {
  const { deps, scope, tx } = live;
  const model = modelOf(deps, held.model);
  if (op.op === "merge") return merged(live, { model, document, op });
  if (op.op === "edit") return edited(model.edit(document, { edit: op.edit, by: live.author, maxUpdateBytes: live.limits.maxUpdateBytes }));
  if (op.op === "delete") return silent(model.restore(document, []));
  const earlier = await foundAt(tx, { scope, named: op, revision: op.revision });
  return earlier.ok ? silent(model.restore(document, earlier.value.document.parts)) : earlier;
};

const revised = async (live: Live, [pending, op]: [Pending, Changing]): Promise<Outcome<Pending>> => {
  const { deps, scope, models, tx } = live;
  const { revision } = pending;
  const now = await found(tx, { deps, sought: { scope, named: op, revision, models } });
  const outcome = await changed(live, [op, now]);
  if (!outcome.ok) return outcome;
  const { change, claims, answer, files } = outcome.value;
  const deleted = op.op === "delete";
  return ok({ ...pending, answer, ...(files && { files }), ...((change !== null || deleted) && { edition: editionOf(live, [now, { change, claims, revision, deleted }]) }) });
};

/** An op, with what it makes of its document when that is a live one. */
const pended =
  (live: Live) =>
  (pending: Pending): Promise<Outcome<Pending>> => {
    const { op, stored } = pending;
    if (op.op === "put") return Promise.resolve(ok(pending));
    const isEdit = op.op !== "delete" || (stored !== undefined && live.models.has(op.collection));
    return isEdit ? revised(live, [pending, op]) : Promise.resolve(ok(pending));
  };

const isOversized =
  (limits: StateLimits) =>
  ({ edition }: Pending): boolean =>
    edition !== undefined && isBeyond(limits, edition.held.bytes);

/** Section 4.1 of the spec: the first document a commit would leave larger than `maxLiveBytes`. */
const oversized = (pending: Pending[], limits: StateLimits): Refusal[] =>
  pending
    .flatMap((each, opIndex) => (isOversized(limits)(each) ? [opIndex] : []))
    .map((opIndex) => ({ error: "LimitExceeded", message: `The document of op ${opIndex} would be larger than maxLiveBytes ${limits.maxLiveBytes}.`, opIndex }));

/** What a commit makes of the live documents it changes. What is wrong with an op is decided before what is too large. */
export const revise = async (tx: Reader, { before, ...revising }: Revising & { before: Before }): Promise<Outcome<Before>> => {
  const outcomes = await inTurn(before.pending, pended({ ...revising, tx }));
  const pending = outcomes.filter((outcome) => outcome.ok).map(({ value }) => value);
  const wrong = outcomes.flatMap((outcome, opIndex): Refusal[] => (outcome.ok ? [] : [{ opIndex, ...outcome.refusal }]));
  const [refused] = [...wrong, ...oversized(pending, revising.limits)];
  return refused === undefined ? ok({ ...before, pending }) : refuse(refused);
};
