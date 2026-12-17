import type { Op } from "@agentpages/protocol";
import type { Edition } from "../live/edition.js";
import { countIn } from "../pipeline/index.js";
import type { Key, Reader, Value } from "@agentpages/storage";
import { documentKey, headKey, revisionKey } from "./keys.js";

/** The `seq` of the last commit of a scope, as its head keeps it: 0 before its first. */
export const seqIn = (head: Value | undefined): number => countIn(head, "seq");

export const seqOf = async (tx: Reader, scope: Key): Promise<number> => seqIn(await tx.get(headKey(scope)));

/** An op of a commit: one a client sent, or an agent's edit of a live document, which its model makes. */
export type StoreOp = Op | { op: "edit"; collection: string; id: string; edit: unknown };

/** An op with what the Store holds of its document. */
export interface Pending {
  op: StoreOp;
  revision: number;
  /** Its document as it is stored. Nothing when there is none. */
  stored: Value | undefined;
  /** What it makes of its document, when that is a live one it changes. */
  edition?: Edition;
  /** What the model of its document answered the op. */
  answer?: unknown;
  /** The files of the page that the model says the op shows. */
  files?: string[];
}

/** Section 4.1 of the spec: every put is a change, and so is the delete of a document that exists, and any edition. */
export const isChange = ({ op, stored, edition }: Pending): boolean =>
  op.op === "put" || edition !== undefined || (op.op === "delete" && stored !== undefined);

/** A scope as a commit finds it. */
export interface Before {
  seq: number;
  pending: Pending[];
}

/** One read of everything a commit depends on: the head of the log, and the counter and the document of every op. */
export const readBefore = async (tx: Reader, { scope, ops }: { scope: Key; ops: StoreOp[] }): Promise<Before> => {
  const counters = ops.map((op) => revisionKey(scope, op));
  const documents = ops.map((op) => documentKey(scope, op));
  const [head, ...rows] = await tx.getMany([headKey(scope), ...counters, ...documents]);
  return {
    seq: seqIn(head),
    pending: ops.map((op, index) => ({
      op,
      revision: countIn(rows[index], "revision"),
      stored: rows[ops.length + index],
    })),
  };
};
