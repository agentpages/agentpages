import type { Commit, Scope, StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import { revise } from "../live/revise.js";
import { type Context, ok, type Outcome, refuse } from "../pipeline/index.js";
import { grown, type Planned } from "../trees/check.js";
import { misfit } from "../types/conform.js";
import { applied, stale } from "./apply.js";
import { readBefore, type StoreOp } from "./records.js";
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

const made = async (tx: Tx, [{ params, principal, target, at, deps }, whole]: [Proposal["context"], Planned]): Promise<Proposed> => {
  const { pageId } = target.page.info;
  const by = await deps.actors.actorOf({ principal, pageId });
  const commit = applied(whole.plan, { opId: params.opId, at, by });
  saveCommit(tx, { whole, commit, pageId });
  return { commit, answers: whole.plan.pending.map(({ answer }) => answer) };
};

/**
 * Makes one commit of ops, or none. Sections 2.1, 4.1 and 4.2 of the spec give the order of what is decided: what the
 * type does not allow, what is wrong with the change of a live document, what it leaves too large, more changes than
 * `maxOpsPerCommit`, a document deeper than `maxTreeDepth`, a condition that no longer holds, a broken tree.
 */
export const proposed = async (tx: Tx, { context, scope: named, ops, limits }: Proposal): Promise<Outcome<Proposed>> => {
  const { deps, target: { page, scope } } = context;
  const { wrong, trees, models } = await misfit(tx, { page, scope: named, ops, checks: deps.checks });
  if (wrong !== undefined) return refuse(wrong);
  const before = await revise(tx, { deps, limits, scope, models, before: await readBefore(tx, { scope, ops }) });
  if (!before.ok) return before;
  const whole = await grown(tx, { ...limits, grove: { scope, trees }, before: before.value });
  if (!whole.ok) return whole;
  const { blame } = whole.value;
  const refused = blame("LimitExceeded") ?? stale(before.value) ?? blame("Conflict");
  return refused === undefined ? ok(await made(tx, [context, whole.value])) : refuse(refused);
};
