import { type ElementDraft, isPinned, valueOf } from "./draft.js";

const levelOf = (draft: ElementDraft): number => {
  const level = Number(valueOf(draft, "z-index")?.replace("auto", "0") ?? 0);
  return level === 0 && !draft.isRaised ? -0.5 : level;
};

const withLevel = (draft: ElementDraft, value: string | undefined): ElementDraft => {
  const entries = new Map(draft.entries);
  if (value === undefined) entries.delete("z-index");
  else entries.set("z-index", { value, isOwn: false });
  return { ...draft, entries };
};

const isSameOrder = (one: readonly ElementDraft[], other: readonly ElementDraft[]): boolean => one.every((draft, at) => draft === other[at]);

/** Whether something that is painted later than what is only in the flow comes before it. */
const hasRaisedFirst = (drafts: readonly ElementDraft[]): boolean => drafts.findIndex((draft) => levelOf(draft) >= 0) < drafts.findLastIndex((draft) => levelOf(draft) === -0.5);

/**
 * Elements in the order in which CSS paints them. Those that are pinned go where they are painted and need no `z-index`.
 * When that would change what is in the flow, the order stays and each keeps its level.
 */
export const inPaintOrder = (drafts: readonly ElementDraft[]): ElementDraft[] => {
  const inFlow = drafts.filter((draft) => !isPinned(draft));
  const sorted = drafts.toSorted((one, other) => levelOf(one) - levelOf(other));
  const isLevel = inFlow.every((draft) => (valueOf(draft, "z-index") ?? "auto") === "auto");
  if (isLevel && isSameOrder(inFlow, sorted.filter((draft) => !isPinned(draft)))) return sorted.map((draft) => (isPinned(draft) ? withLevel(draft, undefined) : draft));
  if (!hasRaisedFirst(drafts)) return [...drafts];
  return drafts.map((draft) => (levelOf(draft) < 0 ? draft : withLevel(draft, String(levelOf(draft) + 1))));
};
