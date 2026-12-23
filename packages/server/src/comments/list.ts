import type { CommentsListResult, Paging, Thread } from "@agentpages/protocol";
import type { Key, Reader, Value } from "@agentpages/storage";
import type { Principal } from "../access/principal.js";
import { type Handler, list, ok, parsed, query, recordOf, refuse } from "../pipeline/index.js";
import { toRead } from "../pages/arrival.js";
import type { Arrival } from "../state/scope.js";
import { withWords } from "./anchors.js";
import { changedPrefix, headKey, seqPart, statusPrefix, threadKey, threadsPrefix } from "./keys.js";
import { changesIn } from "./records.js";

interface Listing extends Paging {
  status?: Thread["status"];
  to?: "agent";
  since?: number;
}

/** Where a list finds its threads: the rows it pages through, from where, and the threads those rows stand for. */
interface Source {
  prefix: Key;
  paging: Paging;
  after?: string;
  threads: (tx: Reader, rows: [Key, Value][]) => Promise<(Value | undefined)[]>;
}

const everyThread = (pageId: string, paging: Paging): Source => ({
  prefix: threadsPrefix(pageId),
  paging,
  threads: (_, rows) => Promise.resolve(rows.map(([, stored]) => stored)),
});

const threadsOf = (pageId: string, { status, ...paging }: Listing & { status: Thread["status"] }): Source => {
  const prefix = statusPrefix(pageId, status);
  return { prefix, paging, threads: (tx, rows) => tx.getMany(rows.map(([key]) => `${threadsPrefix(pageId)}${key.slice(prefix.length)}`)) };
};

/** The threads in the order they last changed, after a count of changes: all, or those that wait for the agent. */
const changedSince = (pageId: string, { to, since = 0, ...paging }: Listing): Source => ({
  prefix: changedPrefix(pageId, to === "agent"),
  paging,
  after: seqPart(since),
  threads: (tx, rows) => tx.getMany(rows.map(([, stored]) => threadKey({ pageId, id: String(recordOf(stored).id), createdAt: String(recordOf(stored).createdAt) }))),
});

const sourceOf = (pageId: string, listing: Listing): Source => {
  if (listing.to !== undefined || listing.since !== undefined) return changedSince(pageId, listing);
  return listing.status === undefined ? everyThread(pageId, listing) : threadsOf(pageId, { ...listing, status: listing.status });
};

/** Section 5.4 of the spec: the threads of a page, of one status, oldest first; or in the order they changed. */
export const commentsList = <P extends Listing>(arrival: Arrival<P, CommentsListResult>): Handler<P, CommentsListResult, Principal> =>
  query(arrival.schemas, {
    ...toRead(arrival),
    run: async ({ params, target, deps }, tx) => {
      if (params.status !== undefined && (params.to !== undefined || params.since !== undefined)) {
        return refuse({ error: "InvalidParams", message: "`status` lists threads by when they started; `to` and `since` by when they changed. Send one or the other." });
      }
      const { pageId } = target.info;
      const { threads: threadsIn, ...source } = sourceOf(pageId, params);
      const [listed, head] = await Promise.all([list({ tx, ...source }), tx.get(headKey(pageId))]);
      if (!listed.ok) return listed;
      const { rows, next } = listed.value;
      const threads = await withWords(tx, { deps, page: target, threads: parsed(arrival.schemas.result, { threads: await threadsIn(tx, rows), seq: 0 }).threads });
      return ok(parsed(arrival.schemas.result, { threads, seq: changesIn(head), ...next }));
    },
  });
