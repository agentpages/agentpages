import { commitLimitProblem, commitProblem, type StateCommitParams, type StateCommitResult, type StateLimits } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Handler, mutation, ok } from "../pipeline/index.js";
import { proposed } from "./propose.js";
import { type Arrival, remembered, scopeOf, toChange } from "./scope.js";

/** `state/commit` of a Store with these limits. */
export const stateCommit =
  (limits: StateLimits) =>
  <P extends StateCommitParams>(arrival: Arrival<P, StateCommitResult>): Handler<P, StateCommitResult, Principal> =>
    mutation(arrival.schemas, {
      target: scopeOf(arrival, toChange),
      remembers: remembered,
      malformed: ({ ops }) => commitProblem({ ops, limits }),
      limits: ({ ops }) => commitLimitProblem({ ops, limits }),
      created: (result) => ({ seq: result.commit.seq }),
      run: async (context, tx) => {
        const { scope, ops } = context.params;
        const made = await proposed(tx, { context, scope, ops, limits });
        return made.ok ? ok({ commit: made.value.commit }) : made;
      },
    });
