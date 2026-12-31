import type { ThingTarget } from "@agentpages/things";
import { OUTLINE } from "../deck/outline.js";
import type { Slide } from "../elements/elements.js";
import type { ElementContent, SlideWords } from "../html/content.js";
import type { Draft } from "./draft.js";
import type { ReadIn } from "./html.js";
import { propertiesOf, thingOf } from "../elements/thing.js";
import { within } from "./snapshot.js";
import type { HeldWords } from "../words/held.js";

/** Of what some elements hold, that which the elements of a slide hold. */
export const heldOn = ({ elements }: Pick<Slide, "elements">, contents: ReadonlyMap<string, ElementContent>): Map<string, ElementContent> =>
  new Map(
    within(elements).flatMap(({ id }): [string, ElementContent][] => {
      const content = contents.get(id);
      return content === undefined ? [] : [[id, content]];
    }),
  );

/** A slide to be made. */
export interface NewSlide {
  id: string;
  slide: Slide;
  words: HeldWords;
  skipped?: boolean;
}

/** Writes slides where nothing is yet, and puts them in the outline. */
export const addSlides = (draft: Draft, { slides, at }: { slides: readonly NewSlide[]; at: ThingTarget }): void => {
  draft.share([{ op: "insert", root: OUTLINE, at, things: slides.map(({ id, skipped }) => ({ id, kind: "slide", ...(skipped === true && { set: { skipped } }) })) }]);
  for (const { id, slide, words } of slides) {
    draft.change(id, { words, ops: [{ op: "set", root: "slide", set: propertiesOf(slide) }, { op: "insert", root: "elements", things: slide.elements.map(thingOf), at: { side: "end" } }] });
  }
};

/** Slides as they were read, to be made. */
export const newSlides = ({ slides, contents }: Pick<ReadIn, "slides" | "contents">): NewSlide[] => slides.map(({ id, slide, notes }) => ({ id, slide, words: { contents: heldOn(slide, contents), notes } }));

/** What a slide holds, and more. */
export const withWords = ({ contents, notes }: HeldWords, more: { contents: ReadonlyMap<string, ElementContent>; notes?: SlideWords[][] }): HeldWords => ({
  contents: new Map([...contents, ...more.contents]),
  notes: [...notes, ...(more.notes ?? [])],
});
