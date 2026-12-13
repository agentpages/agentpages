import { type HtmlInput, lookOfElement, type SlideElement, type Style } from "@agentpages/deck";
import { accepted, NO_THEME } from "./deck-html.js";

/** A deck that has slides, so that new ones say nothing of the kinds of its theme. */
export const OLD_DECK: Partial<HtmlInput> = { hasSlides: true };

/** A slide with some rules before it. */
export const ruled = (css: string, inner: string): string => `<style>${css}</style><section>${inner}</section>`;

const within = (element: SlideElement): SlideElement[] => [element, ...element.children.flatMap(within)];

/** All elements of some HTML, each before those in it. */
export const elementsOf = (html: string): SlideElement[] => accepted(html, OLD_DECK).slides.flatMap(({ slide }) => slide.elements.flatMap(within));

/** What the element with an id keeps itself. */
export const keptBy = (id: string, html: string): Style | undefined => elementsOf(html).find((element) => element.id === id)?.style;

/** All of the look that each element has, by its id, whatever gives it. */
export const looksOf = (html: string): [id: string, look: Style][] => {
  const theme = { ...NO_THEME, ...accepted(html, OLD_DECK).added };
  return elementsOf(html).map((element) => [element.id, lookOfElement(theme, element)]);
};
