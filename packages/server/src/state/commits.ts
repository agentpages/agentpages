import { type Commit, DEFAULT_LIMIT, type StateCommitsParams, type StateCommitsResult, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Principal } from "../access/principal.js";
import { type Context, type Handler, MS_PER_SECOND, ok, type Outcome, parsed, query, refuse } from "../pipeline/index.js";
import type { Key, Reader } from "@agentpages/storage";
import { logKey, logPrefix } from "./keys.js";
import { seqOf } from "./records.js";
import { type Arrival, scopeOf, toRead, type Within } from "./scope.js";

type Following<P> = Context<P, Within>;

/** The commits of a scope after one, of which so many are read at once. */
interface After extends Pick<Following<unknown>, "at" | "deps"> {
  scope: Key;
  since: number;
  limit: number;
}

/** Section 4.1 of the spec: the last commit is always kept, and another while it is at most `commitRetentionSeconds` old, whatever the storage holds. */
const isKept = ({ at, deps }: After, { commit, seq }: { commit: Commit; seq: number }): boolean =>
  commit.seq === seq ||
  Date.parse(at) - Date.parse(commit.at) <= deps.capability.limits.commitRetentionSeconds * MS_PER_SECOND;

/**
 * Whether the log still reaches `since`: the commits that follow it are the next ones with none missing, each of them
 * kept. A commit that is missing was deleted after its retention.
 */
const reaches = (after: After, { commits, seq }: StateCommitsResult): boolean => {
  const { since } = after;
  return commits.every((kept, index) => kept.seq === since + 1 + index && isKept(after, { commit: kept, seq }));
};

/** The commits that follow one, when the log still has them all. */
const commitsAfter = async (tx: Reader, after: After): Promise<Outcome<StateCommitsResult>> => {
  const { scope, since, limit } = after;
  const seq = await seqOf(tx, scope);
  if (since > seq) return refuse({ error: "InvalidParams", message: `since: ${since} is beyond the last commit, whose seq is ${seq}. Send since: ${seq} for what comes after it, or a lower one for what was before.` });
  const rows = await tx.scan({ prefix: logPrefix(scope), after: logKey(scope, since), limit });
  const followed = parsed(TOOL_SCHEMAS.state_commits.result, { commits: rows.map(([, stored]) => stored), seq });
  return reaches(after, followed)
    ? ok(followed)
    : refuse({ error: "ResyncRequired", message: `The commits after ${since} are not all kept any more. Read the documents again with state_list, and go on from the seq it returns.` });
};

/** Every commit of a scope after one, while the log has them all. */
export const everyCommitAfter = async (tx: Reader, after: Omit<After, "limit">): Promise<Outcome<Commit[]>> => {
  const page = await commitsAfter(tx, { ...after, limit: DEFAULT_LIMIT });
  if (!page.ok) return page;
  const { commits, seq } = page.value;
  const last = commits.reduce((_, commit) => commit.seq, seq);
  if (last === seq) return ok(commits);
  const more = await everyCommitAfter(tx, { ...after, since: last });
  return more.ok ? ok([...commits, ...more.value]) : more;
};

export const stateCommits = <P extends StateCommitsParams>(arrival: Arrival<P, StateCommitsResult>): Handler<P, StateCommitsResult, Principal> =>
  query<P, Within, StateCommitsResult>(arrival.schemas, {
    target: scopeOf(arrival, toRead),
    run: ({ at, deps, target: { scope }, params: { since, limit = DEFAULT_LIMIT } }, tx) => commitsAfter(tx, { at, deps, scope, since, limit }),
  });
