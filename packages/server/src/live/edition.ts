import type { LiveChange } from "@agentpages/protocol";
import type { Value } from "@agentpages/storage";
import { countIn, recordOf } from "../pipeline/index.js";

/** How a live document is kept. */
export interface Held {
  model: string;
  session: string;
  /** The revision of its last checkpoint, which every later revision is folded from. */
  from: number;
  /** The bytes of that checkpoint and of the updates since, which a state is never larger than. */
  bytes: number;
}

/** What an op makes of a live document: gone, or the next of its revisions. */
export type Edition = { deleted: true } | { deleted: false; held: Held; bytes: Uint8Array; change: LiveChange };

/** How the document of a stored revision is kept. Nothing when the revision deleted the document. */
export const heldIn = (stored: Value): Held | undefined => {
  const { model, session } = recordOf(stored);
  return typeof model === "string" ? { model, session: String(session), from: countIn(stored, "from"), bytes: countIn(stored, "bytes") } : undefined;
};
