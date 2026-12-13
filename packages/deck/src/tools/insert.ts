import type { DeckOp } from "@agentpages/protocol";
import type { SlideElement } from "../elements/elements.js";
import { type ReadIn, readInto } from "./html.js";
import { addSlides, newSlides, withWords } from "./slides.js";
import { thingOf } from "../elements/thing.js";
import { inField, refusedFor } from "./refused.js";
import { type Bench, spotIn } from "./targets.js";

type OpOf<K extends DeckOp["op"]> = Extract<DeckOp, { op: K }>;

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

/** Reads HTML as slides. */
export const slidesFrom = ({ draft }: Pick<Bench, "draft">, html: { html: string; replaced?: ReadonlySet<string>; kept?: string }): ReadIn =>
  inField("content.html", () => {
    const read = readInto(draft, { ...html, as: "slides" });
    if (read.slides.length === 0) throw refusedFor("op_form", "It has no slide. Put each slide in a <section>.");
    return read;
  });

export const insert = (bench: Bench, { at: place, side, content: { html } }: OpOf<"insert">): void => {
  const { draft } = bench;
  const spot = inField("at", () => spotIn(bench, { place, side }));
  if (spot.kind === "slides") {
    addSlides(draft, { slides: newSlides(slidesFrom(bench, { html })), at: spot.at });
    return;
  }
  const { elements, contents, notes } = elementsFrom(bench, { html });
  inField("at", () => {
    draft.change(spot.slide, { ops: [{ op: "insert", root: "elements", things: elements.map(thingOf), at: spot.at }], words: withWords(draft.slide(spot.slide).words, { contents, notes }) });
  });
};
