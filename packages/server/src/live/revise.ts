import { fromBase64, type LiveChange, type LiveEdited, type StateLimits } from "@agentpages/protocol";
import type { Key, Reader } from "@agentpages/storage";
import { type Deps, inTurn, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import type { Before, Pending, StoreOp } from "../state/records.js";
import type { Edition } from "./edition.js";
import { type FoundLive, found, foundAt, modelOf } from "./find.js";
import { FOLDED } from "./fold.js";

/** What an op made of a live document, and before which revision. */
interface Made {
  change: LiveChange | null;
  revision: number;
  deleted: boolean;
}

/**
 * The next revision of a live document. It is a checkpoint once as many rows as a fold reads follow the last, once the
 * bytes kept since the last may be more than `maxLiveBytes`, or when it saves no update: then the state is measured.
 */
const editionOf = (live: Live, [{ held, document }, { change, revision, deleted }]: [FoundLive, Made]): Edition => {
  const next = revision + 1;
  const bytes = held.bytes + (change?.update.length ?? 0);
  const isCheckpoint = change === null || next - held.from >= FOLDED || bytes > live.limits.maxLiveBytes;
  if (!isCheckpoint) return { deleted, held: { ...held, bytes }, bytes: change.update, change };
  const state = modelOf(live.deps, held.model).state({ ...document, parts: change === null ? document.parts : [...document.parts, change.update] });
  return { deleted, held: { ...held, from: next, bytes: state.length }, bytes: state, change };
};

export interface Revising {
  deps: Deps;
  limits: StateLimits;
  scope: Key;
  /** The model of each live collection of the page. */
  models: ReadonlyMap<string, string>;
}

type Live = Revising & { tx: Reader };

type Changing = Extract<StoreOp, { op: "merge" | "restore" | "edit" | "delete" }>;

const silent = (change: LiveChange | null): Outcome<LiveEdited> => ok({ change, answer: null });

/** What an op makes of a live document. */
const changed = async ({ deps, scope, tx }: Live, [op, { held, document }]: [Changing, FoundLive]): Promise<Outcome<LiveEdited>> => {
  const model = modelOf(deps, held.model);
  if (op.op === "edit") return model.edit(document, op.edit);
  if (op.op === "delete") return silent(model.restore(document, []));
  if (op.op === "restore") {
    const earlier = await foundAt(tx, { scope, named: op, revision: op.revision });
    return earlier.ok ? silent(model.restore(document, earlier.value.document.parts)) : earlier;
  }
  const merged = model.merge(document, fromBase64(op.update));
  return merged.ok ? silent(merged.value) : merged;
};

const revised = async (live: Live, [pending, op]: [Pending, Changing]): Promise<Outcome<Pending>> => {
  const { deps, scope, models, tx } = live;
  const { revision } = pending;
  const now = await found(tx, { deps, sought: { scope, named: op, revision, models } });
  const outcome = await changed(live, [op, now]);
  if (!outcome.ok) return outcome;
  const { change, answer, files } = outcome.value;
  const deleted = op.op === "delete";
  return ok({ ...pending, answer, ...(files && { files }), ...((change !== null || deleted) && { edition: editionOf(live, [now, { change, revision, deleted }]) }) });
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
  ({ maxLiveBytes }: StateLimits) =>
  ({ edition }: Pending): boolean =>
    edition !== undefined && edition.held.bytes > maxLiveBytes;

/** Section 4.1 of the spec: the first document a commit would leave larger than `maxLiveBytes`. */
const oversized = (pending: Pending[], limits: StateLimits): Refusal[] =>
  pending
    .flatMap((each, opIndex) => (isOversized(limits)(each) ? [opIndex] : []))
    .map((opIndex) => ({ error: "LimitExceeded", message: `The document of op ${opIndex} would be larger than maxLiveBytes ${limits.maxLiveBytes}.`, opIndex }));

/** What a commit makes of the live documents it changes. What is wrong with an op is decided before what is too large. */
export const revise = async (tx: Reader, { before, ...revising }: Revising & { before: Before }): Promise<Outcome<Before>> => {
  const outcomes = await inTurn(before.pending, pended({ ...revising, tx }));
  const pending = outcomes.flatMap((outcome) => (outcome.ok ? [outcome.value] : []));
  const wrong = outcomes.flatMap((outcome, opIndex): Refusal[] => (outcome.ok ? [] : [{ opIndex, ...outcome.refusal }]));
  const [refused] = [...wrong, ...oversized(pending, revising.limits)];
  return refused === undefined ? ok({ ...before, pending }) : refuse(refused);
};
