import type { SlideElement } from "../elements/elements.js";
import { type Listed, listedIn, type OpenSlide, type Snapshot, within } from "./snapshot.js";
import { textOf } from "../words/held.js";

const MOST_SHOWN = 48;

export const quoted = (text: string): string => (text === "" ? "" : ` "${text.length <= MOST_SHOWN ? text : `${text.slice(0, MOST_SHOWN)}…`}"`);

const counted = (count: number, name: string): string => `${String(count)} ${name}${count === 1 ? "" : "s"}`;

/** What a slide is called: its largest heading, or else its first words. */
const titleOf = ({ slide, words }: OpenSlide): string => {
  const texts = within(slide.elements).map((one) => ({ tag: one.attributes.tag ?? "", text: textOf(words, one) })).filter(({ text }) => text !== "");
  return ["h1", "h2", "h3"].flatMap((tag) => texts.filter((one) => one.tag === tag)).concat(texts).at(0)?.text ?? "";
};

/** A slide in one line: its id, its hash, and what tells it from others. */
const slideLine = (open: OpenSlide, { id, skipped, section }: Listed): string => {
  const inSection = section === undefined ? "" : ` [${section.id}${quoted(section.title ?? "")}]`;
  return `@${id} ${open.hash} ${counted(within(open.slide.elements).length, "element")}${quoted(titleOf(open))}${inSection}${skipped === true ? " skipped" : ""}`;
};

/** An element in one line: its id, its hash, what it is, and its words. */
export const elementLine = ({ hashes, words }: OpenSlide, element: SlideElement): string => {
  const held = element.children.length === 0 ? "" : ` of ${String(element.children.length)}`;
  return `@${element.id} ${String(hashes.get(element.id))} ${element.attributes.tag ?? element.kind}${held}${quoted(textOf(words, element))}`;
};

/** What the deck is, beside its slides and its theme. */
export const deckLine = ({ deck: { attributes } }: Snapshot): string => `@deck ${JSON.stringify(attributes)}`;

/** The line of each section, by its id. */
export const sectionLines = ({ deck: { outline } }: Snapshot): Map<string, string> =>
  new Map(outline.flatMap((one) => (one.kind === "section" ? [[one.id, `@section ${one.id}${quoted(one.title ?? "")} of ${counted(one.slides.length, "slide")}`]] : [])));

/** The line of each slide, by its id. */
export const slideLines = (snapshot: Snapshot): Map<string, string> => {
  const listed = new Map(listedIn(snapshot.deck).map((one) => [one.id, one]));
  return new Map([...snapshot.slides].map(([id, open]) => [id, slideLine(open, listed.get(id) ?? { kind: "slide", id })]));
};
