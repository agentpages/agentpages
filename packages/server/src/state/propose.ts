import type { Commit, Scope, StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { revise } from "../live/revise.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import { fileKeys } from "../files/keys.js";
import { misfit } from "../types/conform.js";
import { applied, missing, stale } from "./apply.js";
import { type Before, type Pending, readBefore, type StoreOp } from "./records.js";
import { saveCommit } from "./save.js";
import type { Within } from "./scope.js";

/** Ops on a scope, of a request that makes a commit of them. */
export interface Proposal {
  context: Context<{ opId: string }, Within>;
  scope: Scope;
  ops: StoreOp[];
  limits: StateLimits;
  /** Makes no commit when the ops change nothing. */
  isQuiet?: true;
}

export interface Proposed {
  commit: Commit;
  /** The last commit there is. */
  seq: number;
  /** The commit this proposal created, when it created one. */
  committed?: number;
  /** What the model of each op's document answered. */
  answers: unknown[];
}

const made = async (tx: Tx, [{ context: { params, principal, target, at, deps }, isQuiet }, before]: [Proposal, Before]): Promise<Proposed> => {
  const { pageId } = target.page.info;
  const by = await deps.actors.actorOf({ principal, pageId });
  const commit = applied(before, { opId: params.opId, at, by });
  const isMade = isQuiet !== true || commit.changes.length > 0;
  if (isMade) await saveCommit(tx, { scope: target.scope, pending: before.pending, commit, pageId });
  return { commit, seq: isMade ? commit.seq : before.seq, ...(isMade && { committed: commit.seq }), answers: before.pending.map(({ answer }) => answer) };
};

/** The first file that an op shows and the page does not have. */
const missingFile = async (tx: Tx, { pageId, pending }: { pageId: string; pending: readonly Pending[] }): Promise<Refusal | undefined> => {
  const ids = [...new Set(pending.flatMap(({ files = [] }) => files))];
  if (ids.length === 0) return undefined;
  const infos = await tx.getMany(ids.map((id) => fileKeys({ pageId, id })[0]));
  const unknown = ids.find((_id, at) => infos[at] === undefined);
  return unknown === undefined ? undefined : { error: "Conflict", code: "file_none", message: `The page has no file \`${unknown}\`. Store it with \`files_put\` first, or name another.` };
};

/**
 * Makes one commit of ops, or none. Sections 2.1 and 4.1 of the spec give the order of what is decided: what the type
 * does not allow, what is wrong with the change of a live document, what it leaves too large, a condition that no
 * longer holds.
 */
export const proposed = async (tx: Tx, proposal: Proposal): Promise<Outcome<Proposed>> => {
  const { context: { deps, principal, target: { page, scope } }, scope: named, ops, limits } = proposal;
  const { wrong, models } = await misfit(tx, { page, scope: named, ops, checks: deps.checks });
  if (wrong !== undefined) return refuse(wrong);
  const author = await deps.actors.authorOf({ principal, pageId: page.info.pageId });
  const before = await revise(tx, { deps, limits, scope, principal, author, models, before: await readBefore(tx, { scope, ops }) });
  if (!before.ok) return before;
  const refused =
    stale(before.value) ?? (principal.kind === "agent" ? missing(before.value) : undefined) ?? (await missingFile(tx, { pageId: page.info.pageId, pending: before.value.pending }));
  return refused === undefined ? ok(await made(tx, [proposal, before.value])) : refuse(refused);
};
