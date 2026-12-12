import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { labelOf } from "../markdown/naming.js";
import { parseMarkdown } from "../markdown/parse.js";
import { isChip } from "../model/chips.js";
import { least, most } from "../model/numbers.js";
import { type Block, isKind } from "../model/places.js";
import { ATOM_LETTER, schema } from "../model/schema.js";
import { textsAmong } from "../model/tables/grid.js";

/** Some letters of a text. */
interface Span {
  from: number;
  to: number;
}

/** Where quoted words are. */
export interface Hit extends Span {
  block: Block;
  /** The words were found only once they were read as Markdown. */
  isMarkdown: boolean;
}

/** A text as whoever quotes it may see it, and which letter each of its own comes from. */
interface Folded {
  text: string;
  spans: Span[];
}

const SAME: Record<string, string> = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", [ATOM_LETTER]: "" };

/** What some letters show in place of themselves: the label of each chip, by where it is. */
type Labels = ReadonlyMap<number, string>;

const foldedLetter = (letter: string): string => (/\s/u.test(letter) ? " " : (SAME[letter] ?? letter.toLowerCase()));

/** Adds a letter as it folds, with the span it is of once for each unit of that. */
const added = (folded: Folded, { plain, span }: { plain: string; span: Span }): void => {
  if (plain === " " && folded.text.endsWith(" ")) return;
  folded.text += plain;
  for (let unit = 0; unit < plain.length; unit += 1) folded.spans.push(span);
};

/** Without the difference between cases, between straight and curly quotes, and between one space and more. */
const fold = (text: string, labels: Labels = new Map()): Folded => {
  const folded: Folded = { text: "", spans: [] };
  let at = 0;
  for (const letter of text) {
    const span = { from: at, to: at + letter.length };
    for (const shown of labels.get(at) ?? letter) added(folded, { plain: foldedLetter(shown), span });
    at = span.to;
  }
  return folded;
};

const labelsIn = (names: DocNames) => (node: Node): Labels => {
  const labels = new Map<number, string>();
  node.forEach((child, at) => {
    if (isChip(child)) labels.set(at, labelOf(child, names));
  });
  return labels;
};

const placesOf = (words: string, text: string): number[] => {
  const places: number[] = [];
  if (words === "") return places;
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + words.length)) places.push(at);
  return places;
};

const exactly =
  (words: string) =>
  ({ textContent }: Node): Span[] =>
    placesOf(words, textContent).map((from) => ({ from, to: from + words.length }));

const loosely = (quote: string, labels: (node: Node) => Labels = () => new Map()) => {
  const words = fold(quote).text.trim();
  return (node: Node): Span[] => {
    const folded = fold(node.textContent, labels(node));
    return placesOf(words, folded.text).map((at) => {
      const spans = folded.spans.slice(at, at + words.length);
      return { from: least(spans.map(({ from }) => from)), to: most(spans.map(({ to }) => to)) };
    });
  };
};

const hitsIn = (blocks: readonly Block[], { spansIn, isMarkdown }: { spansIn: (node: Node) => Span[]; isMarkdown: boolean }): Hit[] =>
  blocks.flatMap((block) =>
    spansIn(block.node).map(({ from, to }) => ({ block, from: block.pos + 1 + from, to: block.pos + 1 + to, isMarkdown })),
  );

/** The words that a quote of Markdown has. */
const wordsIn = (quote: string): string => parseMarkdown(quote).blocks.map((node) => String(node.attrs.intent ?? node.textContent)).join(" ");

const writtenHits = (blocks: readonly Block[], quote: string): Hit[] => {
  const words = wordsIn(quote);
  const isHeading = parseMarkdown(quote).blocks.map(({ attrs }) => String(attrs.kind)).join() === "heading";
  const among = isHeading ? blocks.filter(({ node }) => isKind(node, "heading")) : blocks;
  return words === "" ? [] : hitsIn(among, { spansIn: loosely(words), isMarkdown: true });
};

const WITHIN_A_WORD = /^[\p{L}\p{N}_]{2}$/u;

/** Whether a hit starts and ends no word in its middle. */
const isWhole = ({ block, from, to }: Hit): boolean => {
  const { textContent } = block.node;
  return [from, to].map((at) => at - block.pos - 1).every((at) => !WITHIN_A_WORD.test(textContent.slice(Math.max(0, at - 1), at + 1)));
};

/**
 * Where a quote is: as it is, or else but for case, spaces and quotation marks, or else without its Markdown. Whole
 * words win from parts of words.
 */
export const find = (among: readonly Block[], quote: string): Hit[] => {
  if (quote.trim() === "") return [];
  const blocks = textsAmong(among);
  const exact = hitsIn(blocks, { spansIn: exactly(quote), isMarkdown: false });
  const loose = hitsIn(blocks, { spansIn: loosely(quote), isMarkdown: false });
  const found = [exact.filter(isWhole), loose.filter(isWhole), exact, loose].find((hits) => hits.length > 0);
  return found ?? writtenHits(blocks, quote);
};

/** Where a quote is once each chip reads as its label, as in `2026-09-29` or `Done`, whole words only. */
export const findLabelled = (among: readonly Block[], { quote, names }: { quote: string; names: DocNames }): Hit[] =>
  quote.trim() === "" ? [] : hitsIn(textsAmong(among), { spansIn: loosely(quote, labelsIn(names)), isMarkdown: false }).filter(isWhole);

/** The pending block whose plan a quote is of. */
export const pendingWith = (blocks: readonly Block[], quote: string): Block | undefined => {
  const words = fold(wordsIn(quote)).text;
  return blocks.find(({ node }) => words !== "" && node.type === schema.nodes.pending && fold(String(node.attrs.intent)).text.includes(words));
};

/** The blocks that a quote runs across. */
export const runsAcross = (blocks: readonly Block[], quote: string): Block[] => {
  const texts = textsAmong(blocks).map((block) => ({ block, text: fold(block.node.textContent).text })).filter(({ text }) => text !== "");
  const words = fold(wordsIn(quote)).text;
  const start = texts.map(({ text }) => text).join(" ").indexOf(words);
  let at = 0;
  return texts.flatMap(({ block, text }) => {
    const from = at;
    at += text.length + 1;
    return start !== -1 && from < start + words.length && at > start ? [block] : [];
  });
};

const wordsSet = (text: string): Set<string> => new Set(fold(text).text.split(/[^\p{L}\p{N}]/u).filter((word) => word !== ""));

/** The blocks whose text is most like a quote, if any has half of its words. */
export const closest = (among: readonly Block[], quote: string): Block[] => {
  const blocks = textsAmong(among);
  const words = [...wordsSet(quote)];
  const shared = blocks.map(({ node }) => words.filter((word) => wordsSet(node.textContent).has(word)).length);
  const best = most(shared);
  return best * 2 < words.length || best === 0 ? [] : blocks.filter((_, at) => shared[at] === best).slice(0, 2);
};
