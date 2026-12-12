import type { ListItem } from "./content.js";

/** An item and the lists in it: one for each change between dots and numbers. */
export interface ItemBranch {
  item: ListItem;
  lists: ItemList[];
}

/** Items that stand together, all with dots or all with numbers. */
export interface ItemList {
  ordered: boolean;
  items: ItemBranch[];
}

interface Group {
  item: ListItem;
  inner: ListItem[];
}

/** Items with those that are in each of them, which follow it and are deeper. One with nothing before it is in none. */
const groupsIn = (items: readonly ListItem[], depth: number): Group[] => {
  const groups: Group[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last !== undefined && item.depth > depth) last.inner.push(item);
    else groups.push({ item, inner: [] });
  }
  return groups;
};

const branchesAt = (items: readonly ListItem[], depth: number): ItemBranch[] => groupsIn(items, depth).map(({ item, inner }) => ({ item, lists: listsAt(inner, depth + 1) }));

const listsAt = (items: readonly ListItem[], depth: number): ItemList[] => {
  const lists: ItemList[] = [];
  for (const branch of branchesAt(items, depth)) {
    const last = lists.at(-1);
    if (last?.ordered === branch.item.ordered) last.items.push(branch);
    else lists.push({ ordered: branch.item.ordered, items: [branch] });
  }
  return lists;
};

/** The items of a list, each with the lists in it. */
export const itemTree = (items: readonly ListItem[]): ItemBranch[] => branchesAt(items, 0);
