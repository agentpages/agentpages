import type { DocNames } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { labelOf } from "../markdown/naming.js";
import { parseMarkdown } from "../markdown/parse.js";
import { type Block, isKind } from "../model/places.js";
import { textsAmong } from "../model/tables/grid.js";
import { schema } from "../model/schema.js";
import { isChip } from "../model/chips.js";
import { fold, labelledIn, likestIn, looseIn, quoteIn, type QuoteLabels, type QuotePlace, type QuoteSpan } from "./quote.js";

/** Where quoted words are. */
export interface Hit extends QuoteSpan {
  block: Block;
  /** The words were found only once they were read as Markdown. */
  isMarkdown: boolean;
}

const labelsIn = (names: DocNames, node: Node): QuoteLabels => {
  const labels = new Map<number, string>();
  node.forEach((child, at) => {
    if (isChip(child)) labels.set(at, labelOf(child, names));
  });
  return labels;
};

const textsOf = (blocks: readonly Block[]): string[] => blocks.map(({ node }) => node.textContent);

const hitsAt = (blocks: readonly Block[], { places, isMarkdown }: { places: readonly QuotePlace[]; isMarkdown: boolean }): Hit[] =>
  places.flatMap(({ at, from, to }) => blocks.slice(at, at + 1).map((block) => ({ block, from: block.pos + 1 + from, to: block.pos + 1 + to, isMarkdown })));

/** The words that a quote of Markdown has. */
const wordsIn = (quote: string): string => parseMarkdown(quote).blocks.map((node) => String(node.attrs.intent ?? node.textContent)).join(" ");

const writtenHits = (blocks: readonly Block[], quote: string): Hit[] => {
  const words = wordsIn(quote);
  const isHeading = parseMarkdown(quote).blocks.map(({ attrs }) => String(attrs.kind)).join() === "heading";
  const among = isHeading ? blocks.filter(({ node }) => isKind(node, "heading")) : blocks;
  return words === "" ? [] : hitsAt(among, { places: looseIn(textsOf(among), words), isMarkdown: true });
};

/**
 * Where a quote is: as it is, or else but for case, spaces and quotation marks, or else without its Markdown. Whole
 * words win from parts of words.
 */
export const find = (among: readonly Block[], quote: string): Hit[] => {
  if (quote.trim() === "") return [];
  const blocks = textsAmong(among);
  const found = hitsAt(blocks, { places: quoteIn(textsOf(blocks), quote), isMarkdown: false });
  return found.length > 0 ? found : writtenHits(blocks, quote);
};

/** Where a quote is once each chip reads as its label, as in `2026-09-29` or `Done`, whole words only. */
export const findLabelled = (among: readonly Block[], { quote, names }: { quote: string; names: DocNames }): Hit[] => {
  const blocks = textsAmong(among);
  return hitsAt(blocks, { places: labelledIn(textsOf(blocks), { quote, labels: blocks.map(({ node }) => labelsIn(names, node)) }), isMarkdown: false });
};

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

/** The blocks whose text is most like a quote, if any has half of its words. */
export const closest = (among: readonly Block[], quote: string): Block[] => {
  const blocks = textsAmong(among);
  return likestIn(textsOf(blocks), quote).flatMap((at) => blocks.slice(at, at + 1));
};
