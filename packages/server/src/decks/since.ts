import { type Commit, type DeckEditor, DEFAULT_LIMIT } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome } from "../pipeline/index.js";
import { commitsAfter } from "../state/commits.js";
import { pageScope } from "../state/keys.js";
import { heldBefore, heldNow, type Holding } from "./held.js";

type Reading = Context<unknown, Page>;

/** Every commit after one, while the log has them all. */
const everyCommitAfter = async (tx: Tx, { context, since }: { context: Reading; since: number }): Promise<Outcome<Commit[]>> => {
  const page = await commitsAfter(tx, { ...context, scope: pageScope(context.target.info.pageId), since, limit: DEFAULT_LIMIT });
  if (!page.ok) return page;
  const { commits, seq } = page.value;
  const last = commits.at(-1)?.seq ?? seq;
  if (last === seq) return ok(commits);
  const more = await everyCommitAfter(tx, { context, since: last });
  return more.ok ? ok([...commits, ...more.value]) : more;
};

/** What changed in a deck after a commit. */
export const changesSince = async (tx: Tx, { context, editor, holding, since }: { context: Reading; editor: DeckEditor; holding: Holding; since: number }): Promise<Outcome<string>> => {
  const commits = await everyCommitAfter(tx, { context, since });
  if (!commits.ok) return commits;
  const now = await heldNow(tx, holding);
  return ok(editor.changes({ was: await heldBefore(tx, { holding, now, commits: commits.value }), now }) || `Nothing changed after ${since}.`);
};
