import { type Thread, TOOL_SCHEMAS } from "@agentpages/protocol";
import type { Reader, Tx, Value } from "@agentpages/storage";
import { countIn, parsed, recordOf } from "../pipeline/index.js";
import { changedKey, headKey, type Spot, spotKey, statusKey, threadKey } from "./keys.js";

/** How often the threads of a page changed, as a row keeps it. */
export const changesIn = (head: Value | undefined): number => countIn(head, "count");

/** A thread as a request finds it. */
export interface Found {
  spot: Spot;
  thread: Thread;
  /** How often the threads of the page changed before the request. */
  changes: number;
}

/** The thread of a page with this id. Nothing when the page has none. */
export const findThread = async (tx: Reader, named: Pick<Spot, "pageId" | "id">): Promise<Found | undefined> => {
  const started = await tx.get(spotKey(named));
  if (started === undefined) return undefined;
  const spot = { ...named, createdAt: String(recordOf(started).createdAt) };
  const [stored, head] = await tx.getMany([threadKey(spot), headKey(named.pageId)]);
  return { spot, thread: parsed(TOOL_SCHEMAS.comments_reply.result, stored), changes: changesIn(head) };
};

const OTHER = { open: "resolved", resolved: "open" } as const;

/** Takes a thread out of the lists in the order of changes, from where it was. */
const unlisted = (tx: Tx, { pageId, seq }: { pageId: string; seq: number }): void => {
  tx.delete(changedKey({ pageId, seq, waiting: false }));
  tx.delete(changedKey({ pageId, seq, waiting: true }));
};

/** A thread to save: its spot, how often the threads of its page changed, and what it was before, if anything. */
export interface Saving {
  spot: Spot;
  changes: number;
  thread: Thread;
  was?: Thread;
}

/**
 * Saves a thread as a change left it, among the threads of its status and in the order of changes, and counts the
 * change, whose count the thread keeps.
 */
export const saveThread = (tx: Tx, { spot, changes, was, thread }: Saving): Thread => {
  const saved = { ...thread, seq: changes + 1 };
  const { pageId } = spot;
  if (was !== undefined) unlisted(tx, { pageId, seq: was.seq });
  tx.put(threadKey(spot), { ...saved });
  tx.delete(statusKey(spot, OTHER[saved.status]));
  tx.put(statusKey(spot, saved.status), {});
  tx.put(changedKey({ pageId, seq: saved.seq, waiting: false }), { createdAt: spot.createdAt, id: spot.id });
  if (saved.to === "agent") tx.put(changedKey({ pageId, seq: saved.seq, waiting: true }), { createdAt: spot.createdAt, id: spot.id });
  tx.put(headKey(pageId), { count: saved.seq });
  return saved;
};
