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

/** Every block under the nearest one before it that is less deep, as deep as that makes it. */
export const nested = (rows: Row[]): NestedRow[] => {
  let open: Row[] = [];
  return rows.map((row) => {
    const ancestors = open.filter(({ depth }) => depth < row.depth);
    open = [...ancestors, row];
    return { ...row, parent: ancestors.at(-1)?.id ?? null, depth: ancestors.length };
  });
};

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
