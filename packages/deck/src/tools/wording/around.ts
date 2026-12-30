import type { SlideElement } from "../../elements/elements.js";
import type { ElementContent } from "../../html/content.js";
import { layered } from "../../html/look/base.js";
import { lookOfElement, lookOfSlide, wholeLook } from "../../html/write/place.js";
import type { Style } from "../../properties/styles.js";
import type { Draft } from "../draft.js";
import { within } from "../snapshot.js";
import type { TextPlace } from "./parts.js";

/** An element and all that it is in, from the outside. */
const pathTo = (elements: readonly SlideElement[], id: string | undefined): SlideElement[] => within(elements).filter((one) => within([one]).some((inner) => inner.id === id));

/** What an item or a cell says of its words beside its element. */
const partLook = (draft: Draft, { slide, element, at }: TextPlace): Style => {
  const contents: ReadonlyMap<string | undefined, ElementContent> = draft.slide(slide).words.contents;
  const content = contents.get(element);
  if (content === undefined) return {};
  if ("items" in content) return content.items[at]?.look ?? {};
  if (!("rows" in content)) return {};
  return layered(content.rows.flat().slice(at, at + 1).map((cell) => wholeLook(draft.now.deck.theme, { ...cell, themed: cell.header ? "th" : "td" })));
};

/** What words have from all that they are in, as far as they inherit it. */
export const lookAround = (draft: Draft, part: TextPlace): Style => {
  const { deck: { theme } } = draft.now;
  const { slide } = draft.slide(part.slide);
  return layered([lookOfSlide(theme, slide), ...pathTo(slide.elements, part.element).map((one) => lookOfElement(theme, one)), partLook(draft, part)]);
};
