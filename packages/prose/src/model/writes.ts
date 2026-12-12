import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { writtenAgain, yjsOf } from "./again.js";
import { attributesOf, embedOf, entriesOf, markerAt, setAttrs } from "./flat.js";
import type { Hunk } from "./letters.js";
import { unitsIn } from "./tables/units.js";
import { sizeIn, sizeOf, type Token, tokensOf, widthOf } from "./tokens.js";
import { allWritten, asWhole, AT_ONCE, BARE, bytesOf, deleted, type TextWrite } from "./writing.js";

/** What an entry that says what is written again takes in bytes at most. */
const ENTRY = 2 * BARE;

/** The most code units of letters that one change writes. */
const MOST = 4096;

/** Letters in a row that have the same marks, or an atom. */
interface Span {
  at: number;
  letters: string | Node;
  marks: readonly Mark[];
  /** The letter that the first of them is written again for. */
  again?: Y.ID | undefined;
}

/** Whether letters that come after so many others are written again for those that come after the same. */
const goesOn = (last: Y.ID | undefined, [length, next]: [number, Y.ID | undefined]): boolean =>
  last === undefined ? next === undefined : next?.client === last.client && next.clock === last.clock + length;

const isNext = (last: Span | undefined, { at, letters, marks, again }: Span): last is Span & { letters: string } =>
  typeof last?.letters === "string" && typeof letters === "string" && last.at + last.letters.length === at && last.letters.length < MOST && Mark.sameSet(last.marks, marks) && goesOn(last.again, [last.letters.length, again]);

const joined = (spans: readonly Span[]): Span[] => {
  const all: Span[] = [];
  for (const span of spans) {
    const last = all.at(-1);
    if (isNext(last, span)) last.letters += String(span.letters);
    else all.push({ ...span });
  }
  return all;
};

/** Each token with its place in the text, the first of them at `start`. */
const placed = <T>(tokens: readonly T[], [start, tokenOf]: [number, (one: T) => Token]): [number, T][] => {
  let at = start;
  return tokens.map((token) => {
    const place = at;
    at += sizeOf(tokenOf(token));
    return [place, token];
  });
};

const itself = (token: Token): Token => token;

/** Letters in a row, and the marker after them, if there is one. */
const blocksIn = (tokens: readonly Token[]): Token[][] => {
  const blocks: Token[][] = [[]];
  for (const token of tokens) {
    blocks.at(-1)?.push(token);
    if ("node" in token) blocks.push([]);
  }
  return blocks;
};

const bytesOfSpan = ({ letters, marks }: Span): number => BARE + bytesOf([typeof letters === "string" ? letters : embedOf(letters), attributesOf(marks)]);

/** At most how many bytes the marker of a block takes, with what it says beside the letters, such as a caption. */
export const bytesOfMarker = (node: Node): number => BARE + bytesOf(entriesOf(node));

/** A write of some letters that also says which they are written again for, if they are. */
const saying = (text: Y.Text, [write, original, length]: [TextWrite, Y.ID | undefined, number]): TextWrite =>
  original === undefined ? write : { ...write, bytes: write.bytes + ENTRY, act: () => { writtenAgain(yjsOf(text), [write.act, { length, original }]); } };

const spanInserted = (text: Y.Text, span: Span): TextWrite => {
  const { at, letters, marks } = span;
  const attributes = attributesOf(marks);
  const act = (): void => {
    if (typeof letters === "string") text.insert(at, letters, attributes);
    else text.insertEmbed(at, embedOf(letters), attributes);
  };
  return saying(text, [{ bytes: bytesOfSpan(span), act }, span.again, widthOf(letters)]);
};

/** The letters and atoms of a block that begins at a place. */
const spansIn = (tokens: readonly Token[], at: number): Span[] =>
  joined(placed(tokens, [at, itself]).flatMap(([place, token]): Span[] => ("letter" in token ? [{ at: place, letters: token.letter, marks: token.marks, again: token.again }] : [])));

const markersIn = (tokens: readonly Token[]): Node[] => tokens.flatMap((token) => ("node" in token ? [token.node] : []));

/** What the largest marker among some places takes in bytes at most. */
const largestIn = (tokens: readonly Token[]): number => markersIn(tokens).map(bytesOfMarker).reduce((most, bytes) => Math.max(most, bytes), 0);

/** At most how many bytes it takes to write places into a text. */
export const weightOfAll = (tokens: readonly Token[]): number =>
  [...markersIn(tokens).map(bytesOfMarker), ...blocksIn(tokens).flatMap((block) => spansIn(block, 0).map(bytesOfSpan))].reduce((sum, bytes) => sum + bytes, 0);

const markerInserted = (text: Y.Text, [at, token]: [number, Token]): TextWrite[] => {
  if (!("node" in token)) return [];
  const { node, again } = token;
  const bytes = bytesOfMarker(node);
  return [saying(text, [{ bytes, uncut: bytes, act: () => { text.insertEmbed(at, new Y.Map(entriesOf(node))); } }, again, 1])];
};

/** Inserts the marker of a block and then its letters before it, so that no letter is ever without a block. */
const blockInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => [
  ...tokens.flatMap((token) => markerInserted(text, [at, token])),
  ...spansIn(tokens, at).map((span) => spanInserted(text, span)),
];

const blocksInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  let place = at;
  return blocksIn(tokens).flatMap((block) => {
    const writes = blockInserted(text, [place, block]);
    place += sizeIn(block);
    return writes;
  });
};

/** What writes places into a text. Rows of a table come as one each, and the first of a new table with the table. */
export const inserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] =>
  unitsIn(tokens).flatMap((unit) => {
    const writes = blocksInserted(text, [at + unit.from, unit.tokens]);
    return unit.isWhole ? asWhole(writes) : writes;
  });

/** Places in a row, each part of them no larger than what one change writes. */
const chunksIn = (tokens: readonly Token[]): Token[][] => {
  const chunks: Token[][] = [];
  let left = 0;
  for (const token of tokens) {
    if (left <= 0) {
      chunks.push([]);
      left = MOST;
    }
    chunks.at(-1)?.push(token);
    left -= "node" in token ? bytesOf(entriesOf(token.node)) : widthOf(token.letter);
  }
  return chunks;
};

/**
 * What takes places out of a text, from the last to the first, and the last rows of a table before the first. Each change
 * counts as what it takes to bring back what it takes out.
 */
export const removed = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] =>
  unitsIn(tokens).toReversed().flatMap((unit) => {
    const parts = unit.isWhole ? [unit.tokens] : chunksIn(unit.tokens);
    return parts.flatMap((part) => {
      const writes = deleted(text, [at + unit.from, sizeIn(part)]).map((write) => Object.assign(write, { bytes: weightOfAll(part), uncut: largestIn(part) }));
      return unit.isWhole ? asWhole(writes) : writes;
    });
  });

/** A place that stays, as it is and as it is to be. */
type Pair = [was: Token, now: Token];

const pairsOf = (was: readonly Token[], now: readonly Token[]): Pair[] =>
  was.flatMap((token, at): Pair[] => {
    const other = now[at];
    return other === undefined ? [] : [[token, other]];
  });

/** Writes the marks of letters, and the attributes of blocks, that differ from what the text holds from a place on. */
const restyled = (text: Y.Text, [start, pairs]: [number, readonly Pair[]]): TextWrite[] => {
  const places = placed(pairs, [start, ([, now]) => now]);
  const spans = places.flatMap(([at, [was, now]]): Span[] => ("letter" in was && "letter" in now && !Mark.sameSet(was.marks, now.marks) ? [{ at, letters: now.letter, marks: now.marks }] : []));
  return [
    ...joined(spans).map(({ at, letters, marks }): TextWrite => {
      const attributes = attributesOf(marks);
      return { bytes: 2 * BARE + bytesOf(attributes), act: () => { text.format(at, widthOf(letters), attributes); } };
    }),
    ...places.flatMap(([at, [was, now]]): TextWrite[] =>
      "node" in was && "node" in now && !now.node.hasMarkup(was.node.type, was.node.attrs)
        ? [{ bytes: bytesOfMarker(now.node), uncut: largestIn([was, now]), act: () => { setAttrs(markerAt(text, at), [was.node, now.node]); } }]
        : [],
    ),
  ];
};

/** What is written of tokens that begin at a place of the text, when all but the hunks of them stays. */
export const hunksWritten = (text: Y.Text, { at, was, now, hunks }: { at: number; was: readonly Token[]; now: readonly Token[]; hunks: readonly Hunk[] }): TextWrite[] => {
  const last = { was: was.length, gone: 0, now: now.length, come: 0 };
  let [wasAt, nowAt, place] = [0, 0, at];
  const writes: TextWrite[][] = [];
  for (const hunk of [...hunks, last]) {
    const stays = pairsOf(was.slice(wasAt, hunk.was), now.slice(nowAt, hunk.now));
    const come = now.slice(hunk.now, hunk.now + hunk.come);
    const next = place + sizeIn(now.slice(nowAt, hunk.now));
    writes.push(restyled(text, [place, stays]), removed(text, [next, was.slice(hunk.was, hunk.was + hunk.gone)]), inserted(text, [next, come]));
    [wasAt, nowAt, place] = [hunk.was + hunk.gone, hunk.now + hunk.come, next + sizeIn(come)];
  }
  return writes.flat();
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  allWritten(yjsOf(text), [inserted(text, [at, tokensOf(nodes)]), AT_ONCE]);
};
