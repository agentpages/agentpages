import { commitLimitProblem, type Document, type Op, type TreeNode, utf8Length } from "@agentpages/protocol";
import type { Edits } from "../model/blocks.js";
import { COLLECTION } from "../kinds.js";
import type { DocLimits } from "./types.js";

/** A block to put, or with no data to delete. */
export interface Unsaved {
  id: string;
  data: TreeNode | null;
}

/** What the Store has not taken, each block that it refused with how the block was then. */
export type Refused = Map<string, string | undefined>;

export interface Outbox {
  /** Every change of a document, in an order in which the Store can take any number of them. */
  unsaved: Unsaved[];
  refused: Refused;
  documents: ReadonlyMap<string, Document>;
  limits: DocLimits;
  /** The most ops of a commit. */
  batch: number;
}

/** What a commit's request has besides its ops. */
const ENVELOPE_BYTES = 4096;

/** A block comes after its parent, and every deletion after that, a block before its parent. */
export const unsavedOf = ({ put, removed }: Edits): Unsaved[] => {
  const deletions: Unsaved[] = [];
  removed.forEach((id) => {
    deletions.unshift({ id, data: null });
  });
  return [...put, ...deletions];
};

const written = ({ data }: { data?: unknown }): string => JSON.stringify(data ?? null);

const opOf = ({ id, data }: Unsaved, documents: Outbox["documents"]): Op => {
  const on = { collection: COLLECTION, id, ifRevision: documents.get(id)?.revision ?? 0 };
  return data === null ? { op: "delete", ...on } : { op: "put", ...on, data };
};

/** Notes that the Store refuses a block as it is. */
export const refuse = (refused: Refused, block: { id: string; data?: unknown }): void => {
  refused.set(block.id, written(block));
};

/** Lets every block that the Store refused be sent once more. */
export const forgive = (refused: Refused): void => {
  [...refused.keys()].forEach((id) => {
    refused.set(id, undefined);
  });
};

/** Forgets the refused blocks that have nothing unsaved now, and refuses those that are larger than the Store takes. */
export const review = ({ unsaved, refused, documents, limits }: Outbox): void => {
  const ids = new Set(unsaved.map(({ id }) => id));
  [...refused.keys()].filter((id) => !ids.has(id)).forEach((id) => {
    refused.delete(id);
  });
  unsaved
    .filter((one) => commitLimitProblem({ ops: [opOf(one, documents)], limits }) !== undefined)
    .forEach((one) => {
      refuse(refused, one);
    });
};

/** Those of `wanted` that the Store can take: a block whose parent it has, or a deletion when no block is refused, whose text may be what is deleted. */
const sendable = ({ unsaved, refused, documents }: Outbox, wanted: (one: Unsaved) => boolean): Unsaved[] => {
  const there = new Set<string | null>([null, ...documents.keys()]);
  const mayDelete = unsaved.every(({ id, data }) => data === null || !refused.has(id));
  return unsaved.filter((one) => {
    const able = wanted(one) && (one.data === null ? mayDelete : there.has(one.data.parent));
    if (able) there.add(one.id);
    return able;
  });
};

/** The first of these ops that fit in one commit, and always one. */
const fitting = (ops: Op[], { limits, batch }: Outbox): Op[] => {
  let size = ENVELOPE_BYTES;
  return ops.slice(0, batch).filter((op, at) => {
    size += utf8Length(JSON.stringify(op));
    return at === 0 || size <= limits.maxRequestBytes;
  });
};

/** The ops of the next commit. A block that the Store refused is sent alone, once it changed and nothing else is left to send. */
export const nextOps = (outbox: Outbox): Op[] => {
  const { refused, documents } = outbox;
  const fresh = sendable(outbox, ({ id }) => !refused.has(id));
  const again = sendable(outbox, (one) => refused.get(one.id) !== written(one)).slice(0, 1);
  return fitting((fresh.length > 0 ? fresh : again).map((one) => opOf(one, documents)), outbox);
};
