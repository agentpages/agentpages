import { freshId } from "@agentpages/prose";
import { type DocTab, type DocTabData, MAIN_NAME, type Op, TABS } from "@agentpages/protocol";
import type { Names } from "./shelf.js";

/** What a tab holds in `TABS`, or would hold: the first tab has its name and place without a document. */
export const recordOf = ({ records }: Names, id: string): DocTabData => records.get(id) ?? { name: MAIN_NAME, order: 0 };

const put = (id: string, data: DocTabData): Op => ({ op: "put", collection: TABS, id, data: { ...data } });

const orderOf = (names: Names, tab: DocTab | undefined): number | undefined => (tab === undefined ? undefined : recordOf(names, tab.id).order);

/** The order of a place between two tabs, or beyond the one there is. */
const between = (before: number | undefined, after?: number): number => {
  if (before === undefined) return (after ?? 1) - 1;
  return after === undefined ? before + 1 : (before + after) / 2;
};

/** A new tab at the end, and the ops that make it. */
export const added = (names: Names, random: () => number): { id: string; ops: Op[] } => {
  const id = freshId(new Set(names.tabs.map((tab) => tab.id)), random);
  return { id, ops: [put(id, { name: `Tab ${String(names.tabs.length + 1)}`, order: between(orderOf(names, names.tabs.at(-1))) })] };
};

export const renamed = (names: Names, { id, name }: { id: string; name: string }): Op[] => [put(id, { ...recordOf(names, id), name: name.trim().slice(0, 100) || MAIN_NAME })];

const withParent = ({ name, order }: DocTabData, parent: string | undefined): DocTabData => (parent === undefined ? { name, order } : { name, order, parent });

/** A tab put right before another one, beside it, or at the end. */
export const moved = (names: Names, { id, before }: { id: string; before: string | undefined }): Op[] => {
  const others = names.tabs.filter((tab) => tab.id !== id);
  const at = before === undefined ? others.length : others.findIndex((tab) => tab.id === before);
  const order = between(orderOf(names, others[at - 1]), orderOf(names, others[at]));
  const parent = others[at]?.parent ?? others.at(-1)?.parent;
  return [put(id, withParent({ ...recordOf(names, id), order }, before === undefined ? undefined : parent))];
};

const siblingsOf = (names: Names, id: string): DocTab[] => {
  const parent = names.tabs.find((tab) => tab.id === id)?.parent;
  return names.tabs.filter((tab) => tab.parent === parent);
};

/** A tab moved one place up or down among those beside it. */
export const stepped = (names: Names, { id, step }: { id: string; step: -1 | 1 }): Op[] => {
  const siblings = siblingsOf(names, id);
  const target = siblings[siblings.findIndex((tab) => tab.id === id) + step];
  if (target === undefined) return [];
  const [mine, theirs] = [recordOf(names, id), recordOf(names, target.id)];
  if (mine.order === theirs.order) return [put(id, { ...mine, order: theirs.order + step / 2 })];
  return [put(id, { ...mine, order: theirs.order }), put(target.id, { ...theirs, order: mine.order })];
};

/** A tab taken out of the one it is under, and put right after that one. */
const lifted = (names: Names, id: string): Op[] => {
  const parent = names.tabs.find((one) => one.id === names.tabs.find((tab) => tab.id === id)?.parent);
  if (parent === undefined) return [];
  const outer = siblingsOf(names, parent.id);
  const order = between(recordOf(names, parent.id).order, orderOf(names, outer[outer.indexOf(parent) + 1]));
  return [put(id, withParent({ ...recordOf(names, id), order }, parent.parent))];
};

/** A tab put under the one above it, or taken out of the one it is under. */
export const nested = (names: Names, { id, inward }: { id: string; inward: boolean }): Op[] => {
  const siblings = siblingsOf(names, id);
  const above = siblings[siblings.findIndex((one) => one.id === id) - 1];
  if (inward) return above === undefined ? [] : [put(id, withParent(recordOf(names, id), above.id))];
  return lifted(names, id);
};

/** The ops that delete a tab, and those that bring it back. Its text stays, so it comes back whole. */
export const deleted = (names: Names, id: string): { ops: Op[]; undo: Op[] } => ({
  ops: [{ op: "delete", collection: TABS, id }],
  undo: [put(id, recordOf(names, id))],
});
