import type { Key, Reader } from "@agentpages/storage";
import { callerOf, ok, type Outcome, recordOf, refuse } from "../pipeline/index.js";
import type { Principal } from "../access/principal.js";
import type { DocumentId } from "../state/keys.js";
import { writerKey } from "./keys.js";

/** The rows that say whose the writers of an update are. */
export type Claims = ReadonlyMap<Key, { caller: string }>;

export interface Claiming {
  scope: Key;
  named: DocumentId;
  principal: Principal;
  /** The writers an update names, as its model has them. */
  writers: readonly string[];
}

/** What an update claims of a document: each writer is whoever's wrote as it first, and no one else writes as it (LIVE-16). */
export const claimed = async (tx: Reader, { scope, named, principal, writers }: Claiming): Promise<Outcome<Claims>> => {
  const caller = callerOf(principal);
  const keys = writers.map((writer) => writerKey(scope, { named, writer }));
  const rows = await tx.getMany(keys);
  const isTaken = rows.some((row) => row !== undefined && recordOf(row).caller !== caller);
  if (isTaken) return refuse({ error: "InvalidParams", code: "writer_taken", message: "The update writes under a name that someone else wrote under first." });
  return ok(new Map(keys.map((key) => [key, { caller }])));
};
