import { isSame } from "@agentpages/things";
import type { Node } from "prosemirror-model";
import type { SlideElement } from "../elements/elements.js";
import type { ElementContent, ElementData, SlideWords } from "../html/content.js";
import { isTag, type SourceNode } from "../html/source/nodes.js";
import { treeOf } from "../html/source/parse.js";
import { asWords } from "./document.js";
import { isData, type SlideNotes, type StoredWords, type WordsForm } from "./forms.js";
import { notesIn, readAs, textIn } from "./read.js";

/** What the elements of a slide hold, by their ids, and its notes. */
export interface HeldWords extends SlideNotes {
  contents: ReadonlyMap<string, ElementContent>;
}

/** What the elements of a deck hold, by their ids, as its documents say it. */
export interface HeldIn {
  /** The documents of `WORDS`, also those of the notes by the ids of their slides. */
  words: Pick<ReadonlyMap<string, Node>, "get">;
  /** The documents of `DATA`. */
  data: Pick<ReadonlyMap<string, ElementData>, "get">;
}

const NO_NOTES: SlideWords[][] = [];

const idsIn = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...idsIn(one.children)]);

const contentOf = ({ words, data }: HeldIn, element: SlideElement): ElementContent | undefined => {
  const doc = words.get(element.id);
  return doc === undefined ? data.get(element.id) : textIn(doc, element);
};

/** What the documents of a deck say of a slide. */
export const wordsOn = (held: HeldIn, { id, elements }: { id: string; elements: readonly SlideElement[] }): HeldWords => {
  const contents = idsIn(elements).flatMap((element): [string, ElementContent][] => {
    const content = contentOf(held, element);
    return content === undefined ? [] : [[element.id, content]];
  });
  const notes = held.words.get(id);
  return { contents: new Map(contents), notes: notes === undefined ? NO_NOTES : notesIn(notes) };
};

/** Whether a slide or an element says something already. Without a document a slide has no notes, and an element says nothing at all. */
const isSaid = (doc: Node | undefined, form: WordsForm): boolean => (doc === undefined ? isSame(form, { notes: [] }) : isSame(readAs(doc, form), readAs(asWords(form), form)));

/** What makes a slide hold some words, by the id of the element or the slide: what is not so already. */
export const wordsToStore = ({ words, data }: HeldIn, { id, words: { contents, notes } }: { id: string; words: HeldWords }): [string, StoredWords][] =>
  [...contents, [id, { notes }] satisfies [string, StoredWords]].filter(([one, now]) => (isData(now) ? !isSame(data.get(one), now) : !isSaid(words.get(one), now)));

const plain = (words: readonly SlideWords[]): string => words.map(({ text }) => text).join("");

const wordsIn = (node: SourceNode): string => (isTag(node) ? ` ${node.children.map(wordsIn).join("")} ` : node.text);

const textsIn = (content: ElementContent): string[] => {
  if ("words" in content) return [plain(content.words)];
  if ("items" in content) return content.items.map(({ words }) => plain(words));
  if ("rows" in content) return content.rows.flat().map(({ words }) => plain(words));
  return "csv" in content ? content.csv.split("\n") : [wordsIn(treeOf(content.svg))];
};

const collapsed = (texts: readonly string[]): string => texts.join(" ").replaceAll(/\s+/gu, " ").trim();

/** The words of an element without what is in it, in one line. */
export const textOf = ({ contents }: HeldWords, { id, attributes: { title = "", alt = "" } }: SlideElement): string => {
  const content = contents.get(id);
  return collapsed([title, ...(content === undefined ? [alt] : textsIn(content))]);
};

/** The notes of a slide in one line. */
export const notesText = ({ notes }: HeldWords): string => collapsed(notes.map(plain));
