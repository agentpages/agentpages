import { type Op, toBase64 } from "@agentpages/protocol";
import type { LiveThings, ThingOp } from "@agentpages/things";
import * as Y from "yjs";
import { seeded } from "./random.ts";

/** A copy of a live document, and what is to be done to it. */
export interface CopyEdit {
  yjs: Y.Doc;
  ops: readonly ThingOp[];
}

/** What some edits change in a document, as an update. */
export const editOf = (document: LiveThings, { yjs, ops }: CopyEdit): string => {
  const known = Y.encodeStateVector(yjs);
  const verdict = document.edit(yjs, { ops, random: seeded(ops.length) });
  if (!verdict.ok) throw new Error(JSON.stringify(verdict));
  return toBase64(Y.encodeStateAsUpdate(yjs, known));
};

export const merge = (collection: string, { id, update }: { id: string; update: string }): Op => ({ op: "merge", collection, id, update });
