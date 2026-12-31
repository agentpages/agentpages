import type { DeckInserted, DeckPlace, DeckSide } from "@agentpages/protocol";
import type { ThingTarget } from "@agentpages/things";
import type { SlideElement } from "../elements/elements.js";
import { type ReadIn, readInto } from "./html.js";
import { slidesOf } from "./fills.js";
import { addSection } from "./sections.js";
import { addSlides, type NewSlide, newSlides, withWords } from "./slides.js";
import { thingOf } from "../elements/thing.js";
import { inField, refusedFor } from "./refused.js";
import { type Bench, spotIn } from "./targets.js";

/** What goes into a deck as a thing of its own. */
type Added = Exclude<DeckInserted, { text: string }>;

export interface ReadElements extends Pick<ReadIn, "contents" | "unnamed"> {
  elements: SlideElement[];
  notes: ReadIn["slides"][number]["notes"];
}

/** Reads HTML as elements of one slide. */
export const elementsFrom = ({ draft }: Pick<Bench, "draft">, html: { html: string; replaced?: ReadonlySet<string> }): ReadElements =>
  inField("content.html", () => {
    const { slides, contents, unnamed } = readInto(draft, { ...html, as: "elements" });
    const [elements, notes] = [slides.flatMap(({ slide }) => slide.elements), slides.flatMap((one) => one.notes)];
    if (elements.length + notes.length === 0) throw refusedFor("op_form", "It has no element. Send at least one, such as <p>…</p>.");
    return { elements, notes, contents, unnamed };
  });

/** Reads HTML as slides, of which there is at least one. */
export const slidesFrom = ({ draft }: Pick<Bench, "draft">, html: { html: string; replaced?: ReadonlySet<string>; kept?: string }): [NewSlide, ...NewSlide[]] =>
  inField("content.html", () => {
    const [first, ...more] = newSlides(readInto(draft, { ...html, as: "slides" }));
    if (first === undefined) throw refusedFor("op_form", "It has no slide. Put each slide in a <section>.");
    return [first, ...more];
  });

/** Adds slides or a section, which go into the outline. */
const insertInOutline = (bench: Bench, { content, at }: { content: Added; at: ThingTarget }): void => {
  const { draft } = bench;
  if ("section" in content) addSection(bench, { section: content.section, at });
  else addSlides(draft, { slides: "slides" in content ? slidesOf(draft, content.slides) : slidesFrom(bench, content), at });
};

export const insert = (bench: Bench, { at: place, side, content }: { at: DeckPlace; side: DeckSide; content: DeckInserted }): void => {
  if ("text" in content) throw refusedFor("op_form", "content: text goes beside quoted words. Send html: elements, or slides that are each a <section>.");
  const { draft } = bench;
  const spot = inField("at", () => spotIn(bench, { place, side }));
  if (spot.kind === "slides") {
    insertInOutline(bench, { content, at: spot.at });
    return;
  }
  if (!("html" in content)) throw refusedFor("op_form", "Slides and sections go beside a slide or a section, or to the start or end of a section or of { deck: true }. Elements are sent as html.");
  const { html } = content;
  const { elements, contents, notes } = elementsFrom(bench, { html });
  inField("at", () => {
    draft.change(spot.slide, { ops: [{ op: "insert", root: "elements", things: elements.map(thingOf), at: spot.at }], words: withWords(draft.slide(spot.slide).words, { contents, notes }) });
  });
};
