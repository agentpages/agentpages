import type { DeckInserted } from "@agentpages/protocol";
import type { ThingTarget } from "@agentpages/things";
import { OUTLINE } from "../deck/outline.js";
import { mustBeFree } from "./html.js";
import { inField } from "./refused.js";
import { type Bench, mustBeSlide } from "./targets.js";

type Section = Extract<DeckInserted, { section: unknown }>["section"];

/** Adds a section, and moves slides into it. */
export const addSection = ({ draft }: Bench, { section: { title, slides = [], id: wanted }, at }: { section: Section; at: ThingTarget }): void => {
  inField("content.section", () => {
    for (const slide of slides) mustBeSlide(draft.now, slide);
    const id = wanted === undefined ? draft.newId() : mustBeFree(draft, wanted);
    draft.share([{ op: "insert", root: OUTLINE, at, things: [{ id, kind: "section", set: { title } }] }]);
    if (slides.length > 0) draft.share([{ op: "move", root: OUTLINE, ids: [...new Set(slides)], at: { side: "end", in: id } }]);
  });
};

/** Takes a section away. Its slides stay where they are. */
export const removeSection = ({ draft }: Bench, id: string): void => {
  const slides = draft.now.deck.outline.flatMap((one) => (one.kind === "section" && one.id === id ? one.slides : []));
  if (slides.length > 0) draft.share([{ op: "move", root: OUTLINE, ids: slides.map((slide) => slide.id), at: { side: "before", of: id } }]);
  draft.share([{ op: "delete", root: OUTLINE, ids: [id], force: true }]);
};
