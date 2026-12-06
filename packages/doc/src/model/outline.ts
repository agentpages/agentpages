import type { Node } from "prosemirror-model";

/** A block of a document, where it is in it. */
export interface Row {
  node: Node;
  /** The position before the block. */
  pos: number;
  id: string;
  depth: number;
  index: string;
}

export interface NestedRow extends Row {
  parent: string | null;
}

/** The blocks of a document, in order. */
export const rowsOf = (doc: Node): Row[] => {
  const rows: Row[] = [];
  doc.forEach((node, pos) => {
    rows.push({ node, pos, id: String(node.attrs.id), depth: Number(node.attrs.depth), index: String(node.attrs.index) });
  });
  return rows;
};

/** A block that others can be nested under, and the one it is nested under. */
interface Branch {
  row: Row;
  /** The number of its ancestors, whatever the depth its row has. */
  ancestors: number;
  up: Branch | undefined;
}

const branchAbove = (last: Branch | undefined, { depth }: Row): Branch | undefined => {
  let branch = last;
  while (branch !== undefined && branch.row.depth >= depth) branch = branch.up;
  return branch;
};

/** Every block under the nearest one before it that is less deep, as deep as that makes it. */
export const nested = (rows: Row[]): NestedRow[] => {
  let last: Branch | undefined;
  return rows.map((row) => {
    const up = branchAbove(last, row);
    const ancestors = up === undefined ? 0 : up.ancestors + 1;
    last = { row, ancestors, up };
    return { ...row, parent: up?.row.id ?? null, depth: ancestors };
  });
};

/** The parent of every block of a document, by the id of the block. */
export const parentsIn = (doc: Node): Map<string, string | null> => new Map(nested(rowsOf(doc)).map(({ id, parent }) => [id, parent]));

/** Items by their key, those of one key in the order they came. */
export const groupedBy = <T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> => {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
};
