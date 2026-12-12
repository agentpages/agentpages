import type { Commit, Scope, StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { revise } from "../live/revise.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import { fileKeys } from "../files/keys.js";
import { misfit } from "../types/conform.js";
import { applied, stale } from "./apply.js";
import { type Before, type Pending, readBefore, type StoreOp } from "./records.js";
import { saveCommit } from "./save.js";
import type { Within } from "./scope.js";

/** Ops on a scope, of a request that makes a commit of them. */
export interface Proposal {
  context: Context<{ opId: string }, Within>;
  scope: Scope;
  ops: StoreOp[];
  limits: StateLimits;
}

export interface Proposed {
  commit: Commit;
  /** What the model of each op's document answered. */
  answers: unknown[];
}

const made = async (tx: Tx, [{ params, principal, target, at, deps }, before]: [Proposal["context"], Before]): Promise<Proposed> => {
  const { pageId } = target.page.info;
  const by = await deps.actors.actorOf({ principal, pageId });
  const commit = applied(before, { opId: params.opId, at, by });
  saveCommit(tx, { scope: target.scope, pending: before.pending, commit, pageId });
  return { commit, answers: before.pending.map(({ answer }) => answer) };
};

/** The first file that an op shows and the page does not have. */
const missingFile = async (tx: Tx, { pageId, pending }: { pageId: string; pending: readonly Pending[] }): Promise<Refusal | undefined> => {
  const ids = [...new Set(pending.flatMap(({ files = [] }) => files))];
  if (ids.length === 0) return undefined;
  const infos = await tx.getMany(ids.map((id) => fileKeys({ pageId, id })[0]));
  const missing = ids.find((_id, at) => infos[at] === undefined);
  return missing === undefined ? undefined : { error: "Conflict", code: "file_none", message: `The page has no file \`${missing}\`. Store it with \`files_put\` first, or name another.` };
};

/**
 * Makes one commit of ops, or none. Sections 2.1 and 4.1 of the spec give the order of what is decided: what the type
 * does not allow, what is wrong with the change of a live document, what it leaves too large, a condition that no
 * longer holds.
 */
export const proposed = async (tx: Tx, { context, scope: named, ops, limits }: Proposal): Promise<Outcome<Proposed>> => {
  const { deps, principal, target: { page, scope } } = context;
  const { wrong, models } = await misfit(tx, { page, scope: named, ops, checks: deps.checks });
  if (wrong !== undefined) return refuse(wrong);
  const before = await revise(tx, { deps, limits, scope, principal, models, before: await readBefore(tx, { scope, ops }) });
  if (!before.ok) return before;
  const refused = stale(before.value) ?? (await missingFile(tx, { pageId: page.info.pageId, pending: before.value.pending }));
  return refused === undefined ? ok(await made(tx, [context, before.value])) : refuse(refused);
};
