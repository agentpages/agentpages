import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { attributesOf, entriesOf, hasMarker, insertWords, markerAt, setAttrs, startOf } from "./flat.js";

/** One place of the text: the marker of a block, or a letter or an atom with its marks. */
export type Token = { node: Node } | { words: Node };

const lettersOf = (words: Node): Token[] => Array.from({ length: words.nodeSize }, (_, at) => ({ words: words.isText ? words.cut(at, at + 1) : words }));

/** The places that blocks take in a text. */
export const tokensOf = (nodes: readonly Node[]): Token[] => nodes.flatMap((node) => [...node.children.flatMap(lettersOf), ...(hasMarker(node) ? [{ node }] : [])]);

/**
 * Whether two places can stay one to Yjs: a marker of the same type, whose attributes are then written, or the same
 * letter or atom. So a split inserts the marker of its first half, which takes the id, and a join deletes that of the first block.
 */
const isSame = (one: Token | undefined, other: Token | undefined): boolean => {
  if (one === undefined || other === undefined) return false;
  if ("words" in one) return "words" in other && one.words.mark(other.words.marks).eq(other.words);
  return "node" in other && one.node.type === other.node.type;
};

/** How many places two lists of places share at their start, and then at their end. */
export const sharedIn = (was: readonly Token[], now: readonly Token[]): [number, number] => {
  let start = 0;
  while (isSame(was[start], now[start])) start += 1;
  let end = 0;
  while (end < Math.min(was.length, now.length) - start && isSame(was.at(-1 - end), now.at(-1 - end))) end += 1;
  return [start, end];
};

/** Places in runs: a marker alone, letters of the same marks together. */
const runsOf = (tokens: readonly Token[]): Token[] =>
  tokens.reduce<Token[]>((runs, token) => {
    const last = runs.at(-1);
    const isOn = last !== undefined && "words" in last && "words" in token && last.words.isText && last.words.sameMarkup(token.words);
    if (isOn) runs[runs.length - 1] = { words: last.words.type.schema.text(`${String(last.words.text)}${String(token.words.text)}`, last.words.marks) };
    else runs.push(token);
    return runs;
  }, []);

/** Writes places into the text, from a place on. */
const insertTokens = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): void => {
  let place = at;
  for (const run of runsOf(tokens)) {
    if ("words" in run) place = insertWords(text, [place, run.words]);
    else {
      text.insertEmbed(place, new Y.Map(entriesOf(run.node)));
      place += 1;
    }
  }
};

/** The places of one list beside those of the other, at the same offsets. */
const pairsOf = (was: readonly Token[], now: readonly Token[]): [Token, Token][] =>
  was.flatMap((token, offset): [Token, Token][] => {
    const other = now[offset];
    return other === undefined ? [] : [[token, other]];
  });

/** Letters in a row whose marks change, and to which. */
interface Restyled {
  at: number;
  length: number;
  marks: readonly Mark[];
}

const restyledIn = (pairs: readonly [Token, Token][], start: number): Restyled[] =>
  pairs.reduce<Restyled[]>((all, ...[[was, now], offset]) => {
    if (!("words" in was && "words" in now) || Mark.sameSet(was.words.marks, now.words.marks)) return all;
    const { marks } = now.words;
    const last = all.at(-1);
    if (last !== undefined && last.at + last.length === start + offset && Mark.sameSet(last.marks, marks)) last.length += 1;
    else all.push({ at: start + offset, length: 1, marks });
    return all;
  }, []);

/** Writes the marks of letters, and the attributes of blocks, that differ from what the text holds from a place on. */
const restyle = (text: Y.Text, [start, pairs]: [number, readonly [Token, Token][]]): void => {
  for (const { at, length, marks } of restyledIn(pairs, start)) text.format(at, length, attributesOf(marks));
  for (const [offset, [was, now]] of pairs.entries()) {
    if ("node" in was && "node" in now && !now.node.hasMarkup(now.node.type, was.node.attrs)) setAttrs(markerAt(text, start + offset), [was.node, now.node]);
  }
};

/** Writes into the text what differs between two runs of blocks that begin at a place: what is the same stays to Yjs. */
const blocksWritten = (text: Y.Text, [at, was, now]: [number, readonly Node[], readonly Node[]]): void => {
  const [before, after] = [tokensOf(was), tokensOf(now)];
  const [start, end] = sharedIn(before, after);
  text.delete(at + start, before.length - start - end);
  insertTokens(text, [at + start, after.slice(start, after.length - end)]);
  restyle(text, [at, pairsOf(before.slice(0, start), after)]);
  restyle(text, [at + after.length - end, pairsOf(before.slice(before.length - end), after.slice(after.length - end))]);
};

/** The block a position is in, or the one after it. */
const blockAt = (doc: Node, pos: number): number => doc.resolve(pos).index(0);

/** The block a position is in, or the one before it. */
const blockBefore = (doc: Node, pos: number): number => {
  const resolved = doc.resolve(pos);
  return resolved.depth === 0 ? resolved.index(0) - 1 : resolved.index(0);
};

/** The blocks that differ between two documents: the first, and the last in each. */
interface Between {
  first: number;
  lastWas: number;
  lastNow: number;
}

export const blocksBetween = (was: Node, now: Node): Between | undefined => {
  const start = was.content.findDiffStart(now.content);
  const end = was.content.findDiffEnd(now.content);
  if (start === null || end === null) return undefined;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  return { first: blockAt(was, start), lastWas: blockBefore(was, end.a + overlap), lastNow: blockBefore(now, end.b + overlap) };
};

/**
 * Writes into the text what a step changed, from the document before it to the one after: the blocks it touched, and
 * of them only what differs.
 */
export const stepWritten = (text: Y.Text, [was, now]: [Node, Node]): void => {
  const between = blocksBetween(was, now);
  if (between === undefined) return;
  const { first, lastWas, lastNow } = between;
  blocksWritten(text, [startOf(was.children.slice(0, first)), was.children.slice(first, lastWas + 1), now.children.slice(first, lastNow + 1)]);
};
