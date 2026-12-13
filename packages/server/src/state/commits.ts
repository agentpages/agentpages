import { type Commit, DEFAULT_LIMIT, type StateCommitsParams, type StateCommitsResult } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Context, type Handler, MS_PER_SECOND, ok, type Outcome, parsed, query, refuse } from "../pipeline/index.js";
import type { Tx } from "@agentpages/storage";
import { logKey, logPrefix } from "./keys.js";
import { seqOf } from "./records.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

type Following<P> = Context<P, Within>;

/** Section 4.1 of the spec: the last commit is always kept, and another while it is at most `commitRetentionSeconds` old, whatever the storage holds. */
const isKept = ({ at, deps }: Following<unknown>, { commit, seq }: { commit: Commit; seq: number }): boolean =>
  commit.seq === seq ||
  Date.parse(at) - Date.parse(commit.at) <= deps.capability.limits.commitRetentionSeconds * MS_PER_SECOND;

/**
 * Whether the log still reaches `since`: `since` is the head or commits follow it, and they are the next ones with
 * none missing, each of them kept. A commit that is missing was deleted after its retention.
 */
const reaches = (context: Following<StateCommitsParams>, { commits, seq }: StateCommitsResult): boolean => {
  const { since } = context.params;
  const unbroken = commits.every((kept, index) => kept.seq === since + 1 + index && isKept(context, { commit: kept, seq }));
  return unbroken && (commits.length > 0 || since === seq);
};

const follow =
  <P extends StateCommitsParams>({ schemas }: Arrival<P, StateCommitsResult>) =>
  async (context: Following<P>, tx: Tx): Promise<Outcome<StateCommitsResult>> => {
    const { since, limit = DEFAULT_LIMIT } = context.params;
    const { scope } = context.target;
    const seq = await seqOf(tx, scope);
    if (since > seq) return refuse({ error: "InvalidParams", message: `since ${since} is beyond the current seq ${seq}.` });
    const rows = await tx.scan({ prefix: logPrefix(scope), after: logKey(scope, since), limit });
    const followed = parsed(schemas.result, { commits: rows.map(([, stored]) => stored), seq });
    return reaches(context, followed)
      ? ok(followed)
      : refuse({ error: "ResyncRequired", message: `The log no longer reaches since ${since}. List again.` });
  };

export const stateCommits = <P extends StateCommitsParams>(arrival: Arrival<P, StateCommitsResult>): Handler<P, StateCommitsResult, Principal> =>
  query(arrival.schemas, { target: scopeOf(arrival, toRead), run: follow(arrival) });
