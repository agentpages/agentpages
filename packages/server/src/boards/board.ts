import type { Reader } from "@agentpages/storage";
import { keptAt } from "../live/find.js";
import type { Page } from "../pages/records.js";
import { type Context, countIn, ok, type Outcome } from "../pipeline/index.js";
import { everyCommitAfter } from "../state/commits.js";
import { type DocumentId, pageScope, revisionKey } from "../state/keys.js";

/** A board, and the request that reads it. */
export interface BoardReading {
  context: Context<unknown, Page>;
  named: DocumentId;
}

/** The parts of a board as a commit left it, while the log has every commit since. None when it was not there. */
export const partsAt = async (tx: Reader, { context, named, since }: BoardReading & { since: number }): Promise<Outcome<Uint8Array[]>> => {
  const scope = pageScope(context.target.info.pageId);
  const commits = await everyCommitAfter(tx, { ...context, scope, since });
  if (!commits.ok) return commits;
  const later = commits.value.flatMap(({ changes }) => changes).find(({ collection, id }) => collection === named.collection && id === named.id);
  const revision = later === undefined ? countIn(await tx.get(revisionKey(scope, named)), "revision") : later.revision - 1;
  const kept = await keptAt(tx, { scope, named, revision });
  return ok(kept.ok ? [...kept.value.document.parts] : []);
};
