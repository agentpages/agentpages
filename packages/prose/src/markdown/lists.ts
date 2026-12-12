import type { List } from "mdast";
import type { Flowing } from "./toggles.js";

type Columns = ReadonlyMap<unknown, number>;

/** A list that has taken in lists that were to the right of it. */
interface Taken {
  list: List;
  column: number;
  hasMore: boolean;
}

const withNested = (list: List, nested: List): List => ({
  ...list,
  children: list.children.map((item, at) => (at === list.children.length - 1 ? Object.assign(item, { children: [...item.children, nested] }) : item)),
});

const joined = (list: List, rest: List): List => ({ ...list, children: [...list.children, ...rest.children] });

/** The lists that are left of a list and the one right after it. */
const merged = ({ list, column, hasMore }: Taken, next: Taken): Taken[] => {
  const goesOn = hasMore && next.column === column && next.list.ordered === list.ordered;
  if (goesOn) return [{ list: joined(list, next.list), column, hasMore }];
  return next.column <= column ? [{ list, column, hasMore }, next] : [{ list: withNested(list, next.list), column, hasMore: true }];
};

/**
 * Nests a list that is further to the right than the list before it under that list's last item, and goes on with that
 * list after it. Two spaces do not nest under a number in CommonMark, yet that is what whoever wrote them meant.
 */
export const nestLists = (nodes: readonly Flowing[], columns: Columns): Flowing[] => {
  const all: (Flowing | Taken)[] = [];
  for (const node of nodes) {
    const before = all.at(-1);
    const next = node.type === "list" ? { list: node, column: Number(columns.get(node)), hasMore: false } : node;
    const isListAfterList = before !== undefined && "list" in before && "list" in next;
    if (isListAfterList) all.pop();
    for (const one of isListAfterList ? merged(before, next) : [next]) all.push(one);
  }
  return all.map((one) => ("list" in one ? one.list : one));
};
