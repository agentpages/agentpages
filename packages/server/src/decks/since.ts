import type { DeckEditor } from "@agentpages/protocol";
import type { Tx } from "@agentpages/storage";
import type { Page } from "../pages/records.js";
import { type Context, ok, type Outcome } from "../pipeline/index.js";
import { everyCommitAfter } from "../state/commits.js";
import { pageScope } from "../state/keys.js";
import { heldBefore, heldNow, type Holding } from "./held.js";

type Reading = Context<unknown, Page>;

/** What changed in a deck after a commit. */
export const changesSince = async (tx: Tx, { context, editor, holding, since }: { context: Reading; editor: DeckEditor; holding: Holding; since: number }): Promise<Outcome<string>> => {
  const commits = await everyCommitAfter(tx, { ...context, scope: pageScope(context.target.info.pageId), since });
  if (!commits.ok) return commits;
  const now = await heldNow(tx, holding);
  return ok(editor.changes({ was: await heldBefore(tx, { holding, now, commits: commits.value }), now }) || `Nothing changed after ${since}.`);
};
