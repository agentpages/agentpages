import type { HtmlLook } from "../look/look.js";
import { numberText } from "../values/amount.js";
import { type ElementDraft, hasOffsets, isPinned, pinnedAxes, rebased, valueOf } from "./draft.js";

const OFFSETS = ["left", "top", "right", "bottom"] as const;

/**
 * The look of an element where it stands: offsets do nothing to one that only flows, nor a level outside a flex group.
 * That a cell has its words in the middle says nothing in no table. */
export const placedLook = (look: HtmlLook, isInFlex: boolean): HtmlLook => {
  const placed = new Map(look.entries);
  if (placed.get("vertical-align")?.declaration === undefined) placed.delete("vertical-align");
  for (const name of look.isPositioned ? [] : OFFSETS) placed.delete(name);
  if (!look.isPositioned && !isInFlex) placed.delete("z-index");
  return { ...look, entries: placed };
};

const isChanged = (look: HtmlLook, name: "transform" | "filter" | "opacity"): boolean => {
  const value = valueOf(look, name);
  return value !== undefined && value !== "none" && value !== "1";
};

/** Whether what is pinned in an element is pinned to it, as CSS has it. */
export const isContainer = (look: HtmlLook): boolean => look.isPositioned || isChanged(look, "transform") || isChanged(look, "filter");

/** Whether CSS paints an element over what is only in the flow. */
export const isRaised = (look: HtmlLook): boolean => isContainer(look) || isChanged(look, "opacity");

/** Whether something is pinned in a way that only a browser can tell where it is: to what it is in on one axis, and to something further out on the other. */
export const isHalfPinned = (draft: ElementDraft): boolean => {
  const { across, down } = pinnedAxes(draft);
  const isShare = [valueOf(draft, "width"), valueOf(draft, "height")].some((size) => size?.endsWith("%") === true);
  return isPinned(draft) && (across !== down || (!across && isShare));
};

/** Whether something is pinned to what is further out than the element that it is in. */
export const isEscaping = (draft: ElementDraft): boolean => isPinned(draft) && hasOffsets(draft);

/** Something that was in an element, beside it: it looks as it did in there. */
export const escaped = (draft: ElementDraft, look: HtmlLook): ElementDraft => {
  const moved = rebased(draft, look.around);
  const fade = Number(valueOf(look, "opacity") ?? 1);
  if (fade < 1) moved.entries.set("opacity", { value: numberText(fade * Number(valueOf(draft, "opacity") ?? 1)), isOwn: false });
  return moved;
};
