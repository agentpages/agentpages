import type { ElementContent, SlideWords } from "../../html/content.js";
import type { Snapshot } from "../snapshot.js";
import { elementsIn } from "../snapshot.js";
import type { HeldWords } from "../../words/held.js";

/** An element, or the notes of a slide when it names none. */
export interface Holder {
  slide: string;
  element: string | undefined;
}

/** One text of a holder, counted in its order: an item, a cell, a paragraph of notes, or all that a text holds. */
export interface TextPlace extends Holder {
  at: number;
}

type Rewording = (words: SlideWords[], at: number) => SlideWords[];

const contentParts = (content: ElementContent | undefined): SlideWords[][] => {
  if (content === undefined) return [];
  if ("words" in content) return [content.words];
  if ("items" in content) return content.items.map(({ words }) => words);
  return "rows" in content ? content.rows.flat().map(({ words }) => words) : [];
};

const changedContent = (content: ElementContent, change: Rewording): ElementContent => {
  if ("words" in content) return { words: change(content.words, 0) };
  if ("items" in content) return { items: content.items.map((item, at) => ({ ...item, words: change(item.words, at) })) };
  if (!("rows" in content)) return content;
  const starts = content.rows.map((_, row) => content.rows.slice(0, row).flat().length);
  return { rows: content.rows.map((cells, row) => cells.map((cell, col) => Object.assign({}, cell, { words: change(cell.words, (starts[row] ?? 0) + col) }))) };
};

/** The texts of an element or of some notes. */
export const partsOf = ({ contents, notes }: HeldWords, { element }: Pick<Holder, "element">): SlideWords[][] => (element === undefined ? notes : contentParts(contents.get(element)));

/** What a slide holds, with other words in some texts of an element or of its notes. */
export const withParts = (held: HeldWords, { element, change }: Pick<Holder, "element"> & { change: Rewording }): HeldWords => {
  if (element === undefined) return { ...held, notes: held.notes.map(change) };
  return { ...held, contents: new Map([...held.contents].map(([id, content]) => [id, id === element ? changedContent(content, change) : content])) };
};

/** All that has texts in a deck, as it is read: the elements of a slide, then its notes. */
export const holdersIn = (snapshot: Snapshot): Holder[] => {
  const elements = [...elementsIn(snapshot)];
  return [...snapshot.slides.keys()].flatMap((slide) => {
    const holders: Holder[] = elements.filter(([, on]) => on.slide === slide).map(([element]) => ({ slide, element }));
    return holders.concat({ slide, element: undefined });
  });
};
