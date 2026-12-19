import type { DeckShown } from "@agentpages/protocol";
import type { SlideElement } from "../elements/elements.js";
import { writeElements, writeSlide, writeTheme } from "../html/write/write.js";
import { layoutsOf, layoutsText } from "./layouts.js";
import { deckLine, elementLine, quoted, sectionLines, slideLines } from "./lines.js";
import { elementsIn, type OpenSlide, type Snapshot, within } from "./snapshot.js";
import { foundIn, mustBeSlide } from "./targets.js";
import { notesText, textOf } from "../words/held.js";

const outlineOf = (snapshot: Snapshot): string => {
  const lines = [...slideLines(snapshot).values()];
  return [deckLine(snapshot), `@layouts ${layoutsText(layoutsOf(snapshot.deck))}`, ...sectionLines(snapshot).values(), ...(lines.length === 0 ? ['The deck has no slides yet. Insert some at { "deck": true }.'] : lines)].join("\n");
};

/** The lines of some elements, then HTML. */
const shown = (lines: readonly string[], html: string): string => [...lines, html].join("\n");

const slideOf = (snapshot: Snapshot, id: string): string => {
  mustBeSlide(snapshot, id);
  return [...snapshot.slides]
    .filter(([one]) => one === id)
    .map(([, open]) => shown([String(slideLines(snapshot).get(id)), ...open.slide.elements.map((one) => elementLine(open, one))], writeSlide({ id, slide: open.slide, notes: open.words.notes }, sourceOf(snapshot, open))))
    .join("");
};

const sourceOf = ({ deck: { theme } }: Snapshot, { words: { contents } }: OpenSlide): Parameters<typeof writeSlide>[1] => ({ theme, contents });

const elementOf = (snapshot: Snapshot, id: string): string => {
  const { slide, element } = foundIn(elementsIn(snapshot), id);
  return [...snapshot.slides]
    .filter(([one]) => one === slide)
    .map(([, open]) => shown([element, ...element.children].map((one) => elementLine(open, one)), writeElements([element], sourceOf(snapshot, open))))
    .join("");
};

const AROUND = 32;

/** The words around those that are looked for, or nothing when they are not there. */
const excerpt = (text: string, sought: string): string[] => {
  const at = text.toLowerCase().indexOf(sought);
  if (at === -1) return [];
  const [from, to] = [Math.max(at - AROUND, 0), at + sought.length + AROUND];
  return [` "${from === 0 ? "" : "…"}${text.slice(from, to)}${to >= text.length ? "" : "…"}"`];
};

const named = (element: SlideElement): string => `@${element.id} ${element.attributes.tag ?? element.kind}`;

const hitsOn = ([id, { slide, words }]: [string, OpenSlide], sought: string): string[] => [
  ...within(slide.elements).flatMap((one) => excerpt(textOf(words, one), sought).map((text) => `@${id} ${named(one)}${text}`)),
  ...excerpt(notesText(words), sought).map((text) => `@${id} notes${text}`),
];

const search = ({ slides }: Snapshot, text: string): string => {
  const sought = text.toLowerCase().replaceAll(/\s+/gu, " ").trim();
  const hits = [...slides].flatMap((one) => hitsOn(one, sought));
  return hits.length === 0 ? `Nothing in the deck says${quoted(text)}.` : hits.join("\n");
};

const themeOf = ({ deck: { theme, layouts } }: Snapshot): string => [writeTheme(theme), ...Object.entries(layouts).map(([name, html]) => `@layout ${name}\n${html}`)].join("\n");

/** What an agent asked to see of a deck. */
export const viewOf = (snapshot: Snapshot, view: DeckShown): string => {
  if (view.kind === "outline") return outlineOf(snapshot);
  if (view.kind === "slide") return slideOf(snapshot, view.id);
  if (view.kind === "element") return elementOf(snapshot, view.id);
  return view.kind === "search" ? search(snapshot, view.text) : themeOf(snapshot);
};
