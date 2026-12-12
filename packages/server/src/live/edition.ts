import type { LiveChange } from "@agentpages/protocol";
import type { Value } from "@agentpages/storage";
import { countIn, recordOf } from "../pipeline/index.js";
import type { Claims } from "./writers.js";

/** How a live document is kept. */
export interface Held {
  model: string;
  session: string;
  /** The revision of its last checkpoint, which every later revision is folded from. */
  from: number;
  /** The bytes of that checkpoint and of the updates since, which a state is never larger than. */
  bytes: number;
}

/** The next revision of a live document: what it saves, and what changed. A delete of an empty document changes nothing. */
export interface Edition {
  deleted: boolean;
  held: Held;
  bytes: Uint8Array;
  change: LiveChange | null;
  claims: Claims;
}

/** How the document of a stored revision is kept. */
export const heldIn = (stored: Value): Held | undefined => {
  const { model, session } = recordOf(stored);
  return typeof model === "string" ? { model, session: String(session), from: countIn(stored, "from"), bytes: countIn(stored, "bytes") } : undefined;
};
