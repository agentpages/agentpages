import type { Slide, SlideElement } from "../../elements/elements.js";
import type { Style } from "../../properties/styles.js";
import type { Theme } from "../../theme/theme.js";
import { layered, lookOfTag } from "../look/base.js";
import { isSpreading } from "../overlap.js";
import { themedKindOf } from "./kinds.js";

const OFFSETS = ["left", "top", "right", "bottom", "z-index"] as const;

type Styled = Pick<SlideElement, "classes" | "style">;

/** All of a look that an element has: that of its kind, of its styles, and its own. */
export const wholeLook = (theme: Theme, { classes, style, themed }: Styled & { themed: ReturnType<typeof themedKindOf> }): Style =>
  layered([lookOfTag(themed ?? ""), themed && theme.kinds[themed], ...theme.styles.filter(({ id }) => classes.includes(id)).map((one) => one.style), style]);

export const lookOfElement = (theme: Theme, element: SlideElement): Style => wholeLook(theme, { ...element, themed: themedKindOf(element) });

export const lookOfSlide = (theme: Theme, slide: Slide): Style => wholeLook(theme, { ...slide, themed: "slide" });

const isPinned = (look: Style): boolean => look.position === "absolute";

const isSet = (value: string | undefined, nothing: string): boolean => value !== undefined && value !== nothing;

const isContainer = (look: Style): boolean => isPinned(look) || isSet(look.transform, "none") || isSet(look.filter, "none");

/** Whether CSS paints an element over what only flows. */
const isPaintedLate = (look: Style): boolean => isContainer(look) || isSet(look.opacity, "1");

const hasLevel = (look: Style): boolean => isSet(look["z-index"], "auto");

/** Whether an element must say that it is placed, for what it says of its offsets, or for what is pinned in it. */
const needsPlace = (theme: Theme, { element, look }: Looked): boolean =>
  OFFSETS.some((name) => look[name] !== undefined) || (element.kind !== "shape" && !isContainer(look) && element.children.some((child) => isPinned(lookOfElement(theme, child))));

/** What to say of the place of an element beside its look. */
export type Placing = Style & { isolation?: "isolate" };

interface Looked {
  element: SlideElement;
  look: Style;
}

const lookedIn = (theme: Theme, elements: readonly SlideElement[]): Looked[] => elements.map((element) => ({ element, look: lookOfElement(theme, element) }));

/** How many of some elements are pinned under what flows: those at the back, up to the first that flows. */
const countBehind = (all: readonly Looked[]): number => (all.some(({ look }) => hasLevel(look)) ? 0 : all.findIndex(({ look }) => !isPinned(look)));

const mayOverlap = (theme: Theme, { look, element }: Looked): boolean => isSpreading(look) || lookedIn(theme, element.children).some((child) => mayOverlap(theme, child));

/** What holds something that goes under what flows is isolated, or that would go under it too. */
const isolationOf = (theme: Theme, { element }: Looked): Placing => (countBehind(lookedIn(theme, element.children)) > 0 ? { isolation: "isolate" } : {});

/**
 * What to say beside the look of some elements that stand together, so that CSS paints them in their order: it paints what
 * is pinned over what only flows. The pinned ones at the back go under, and the rest is raised to where it belongs, if
 * anything there can lie over something else.
 */
export const placesOf = (theme: Theme, elements: readonly SlideElement[]): Placing[] => {
  const all = lookedIn(theme, elements);
  const behind = countBehind(all);
  const canOverlap = all.some((one) => mayOverlap(theme, one));
  let isRaised = false;
  const places = all.map((one, at): Style => {
    if (at < behind) return { "z-index": "-1" };
    const isPlaced = !isPinned(one.look) && ((isRaised && canOverlap) || needsPlace(theme, one));
    isRaised ||= isPlaced || isPaintedLate(one.look);
    return isPlaced ? { position: "relative" } : {};
  });
  return all.map((one, at) => Object.assign(isolationOf(theme, one), places[at]));
};
