import { isSpreading } from "../overlap.js";
import { type ElementDraft, entriesOf, isPinned, pinnedAxes, styleOf, valueOf } from "./draft.js";

/** Where an element is painted: only what is raised has a level, and the rest lies under level 0. */
const levelOf = (draft: ElementDraft): number => {
  const level = Number(valueOf(draft, "z-index"));
  if (!draft.isRaised) return -0.5;
  return Number.isNaN(level) ? 0 : level;
};

const withLevel = (draft: ElementDraft, level: number): ElementDraft => ({ ...draft, entries: new Map([...draft.entries, ...entriesOf({ "z-index": String(level) })]) });

const withoutLevel = (draft: ElementDraft): ElementDraft => ({ ...draft, entries: new Map([...draft.entries].filter(([name]) => name !== "z-index")) });

const isSameOrder = (one: readonly ElementDraft[], other: readonly ElementDraft[]): boolean => one.every((draft, at) => draft === other[at]);

const mayOverlap = (draft: ElementDraft): boolean => isSpreading(styleOf(draft)) || draft.children.some(mayOverlap);

/** Whether something that is painted later than what is only in the flow comes before it. */
const hasRaisedFirst = (drafts: readonly ElementDraft[]): boolean => drafts.slice(0, drafts.findLastIndex((draft) => levelOf(draft) === -0.5) + 1).some((draft) => levelOf(draft) >= 0);

/** Whether an element stands after those before it: one in the flow, or one that is pinned and does not say where on each axis. */
const isAfterOthers = (draft: ElementDraft): boolean => {
  const { across, down } = pinnedAxes(draft);
  return !isPinned(draft) || !across || !down;
};

/**
 * Elements in the order in which CSS paints them. Those that are pinned go where they are painted and need no `z-index`.
 * When that would change what is in the flow, the order stays and each keeps its level. Where nothing can lie over
 * something else, the order says nothing and no level is made up.
 */
export const inPaintOrder = (drafts: readonly ElementDraft[]): ElementDraft[] => {
  const inFlow = drafts.filter((draft) => !isPinned(draft));
  const sorted = drafts.toSorted((one, other) => levelOf(one) - levelOf(other));
  const isLevel = inFlow.every((draft) => (valueOf(draft, "z-index") ?? "auto") === "auto");
  if (isLevel && isSameOrder(drafts.filter(isAfterOthers), sorted.filter(isAfterOthers))) return sorted.map((draft) => (isPinned(draft) ? withoutLevel(draft) : draft));
  if (!hasRaisedFirst(drafts) || !drafts.some(mayOverlap)) return [...drafts];
  const lift = drafts.some((draft) => levelOf(draft) === 0) ? 1 : 0;
  return drafts.map((draft) => (levelOf(draft) < 0 ? draft : withLevel(draft, levelOf(draft) + lift)));
};
