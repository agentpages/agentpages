import { commitLimitProblem, type DeckWrite, type Op, type StateLimits } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome, type Refusal, refuse } from "../pipeline/index.js";
import { pageScope } from "../state/keys.js";
import { proposed } from "../state/propose.js";

/** What is wrong with a write, said of its document: an agent knows of no writes, only of slides. */
const refusedWrite = ([write]: readonly DeckWrite[], { message, ...refusal }: Refusal): Outcome<never> => {
  const { opIndex: _, ...said } = refusal;
  return refuse({ ...said, message: write === undefined ? message : `${write.collection}/${write.id}: ${message}` });
};

const isPut = (write: DeckWrite): write is Extract<DeckWrite & Op, { op: "put" }> => write.op === "put";

/** One commit of some writes, or none. */
export const committed = async (tx: Tx, { context, limits, writes }: { context: Context<{ opId: string }, Page>; limits: StateLimits; writes: DeckWrite[] }): Promise<Outcome<number>> => {
  const puts = writes.filter(isPut);
  const excess = commitLimitProblem({ ops: puts, limits });
  if (excess !== undefined) return refusedWrite(puts.slice(excess.opIndex), excess);
  const { target: page } = context;
  const made = await proposed(tx, { context: { ...context, target: { page, scope: pageScope(page.info.pageId) } }, scope: "page", limits, ops: writes });
  return made.ok ? ok(made.value.commit.seq) : refusedWrite(writes.slice(made.refusal.opIndex), made.refusal);
};
