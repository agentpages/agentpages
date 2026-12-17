import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { type Rewritten, writtenAgain, yjsOf } from "./again.js";
import { attributesOf, embedOf, entriesOf, markerAt, setAttrs } from "./flat.js";
import type { Hunk } from "./letters.js";
import { notingChips } from "./remade.js";
import { unitsIn } from "./tables/units.js";
import { sizeIn, sizeOf, type Token, tokensOf, widthOf } from "./tokens.js";
import { allWritten, asBlock, asMoved, asWhole, AT_ONCE, BARE, bytesOf, deleted, ENTRY, type TextWrite } from "./writing.js";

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
  next?.client === last?.client && next?.clock === (last && last.clock + length);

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
  let block: Token[] = [];
  const blocks = [block];
  for (const token of tokens) {
    block.push(token);
    if ("node" in token) {
      block = [];
      blocks.push(block);
    }
  }
  return blocks;
};

/** At most what some letters take, for an atom takes no more than it does as JSON. */
const bytesOfSpan = ({ letters, marks }: Span): number => BARE + bytesOf([letters, attributesOf(marks)]);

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

const spanOf = ([at, token]: [number, Token]): Span[] => ("letter" in token ? [{ at, letters: token.letter, marks: token.marks, again: token.again }] : []);

const marksOf = (token: Token): readonly Mark[] => ("letter" in token ? token.marks : []);

/** The letters and atoms of a block that begins at a place. */
const spansIn = (tokens: readonly Token[], at: number): Span[] =>
  joined(placed(tokens, [at, itself]).flatMap(spanOf));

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

/** What writes blocks. One that is written again is never there in part, for the Store leaves each of its letters in one place. */
const blocksInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  let place = at;
  return blocksIn(tokens).flatMap((block) => {
    const writes = blockInserted(text, [place, block]);
    place += sizeIn(block);
    return block.some(({ again }) => again !== undefined) ? asMoved(writes) : asBlock(writes);
  });
};

/** What writes places into a text. Rows of a table come as one each, and the first of a new table with the table. */
export const inserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] =>
  unitsIn(tokens).flatMap((unit) => {
    const writes = blocksInserted(text, [at + unit.from, unit.tokens]);
    return unit.isWhole ? asWhole(writes) : writes;
  });

/** The letters of a block, and then its marker, if it has one. */
const partsIn = (block: readonly Token[]): Token[][] => [block.filter((token) => "letter" in token), block.filter((token) => "node" in token)];

/**
 * What takes places out of a text, from the last to the first, and the last rows of a table before the first. Each change
 * counts as what it takes to bring back what it takes out, and to say so.
 */
export const removed = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] =>
  unitsIn(tokens).toReversed().flatMap((unit) => {
    const taken = (part: readonly Token[]): TextWrite[] => deleted(text, [at + unit.from, sizeIn(part)]).map((write) => Object.assign(write, { bytes: weightOfAll(part) + ENTRY, uncut: largestIn(part) }));
    return unit.isWhole ? asWhole(taken(unit.tokens)) : blocksIn(unit.tokens).flatMap((block) => asBlock(partsIn(block).flatMap(taken)));
  });

/** A place that stays, as it is and as it is to be: both a letter, or both a marker. */
type Pair = [was: Token, now: Token];

/** Places that stay, with what each is now: the tokens from a place on. */
const pairsOf = (now: readonly Token[], [was, from]: [readonly Token[], number]): Pair[] =>
  now.flatMap((token, at) => was.slice(from + at, from + at + 1).map((before): Pair => [before, token]));

/** The marker of a place that stays, when its attributes are to be others: as it is, and as it is to be. */
const changedIn = ([was, now]: Pair): [Node, Node][] =>
  markersIn([was]).flatMap((before) => markersIn([now]).filter((after) => !after.hasMarkup(before.type, before.attrs)).map((after): [Node, Node] => [before, after]));

/** Writes the marks of letters, and the attributes of blocks, that differ from what the text holds from a place on. */
const restyled = (text: Y.Text, [start, pairs]: [number, readonly Pair[]]): TextWrite[] => {
  const places = placed(pairs, [start, ([, now]) => now]);
  const spans = places.filter(([, [was, now]]) => !Mark.sameSet(marksOf(was), marksOf(now))).flatMap(([at, [, now]]) => spanOf([at, now]));
  return [
    ...joined(spans).map(({ at, letters, marks }): TextWrite => {
      const attributes = attributesOf(marks);
      return { bytes: 2 * BARE + bytesOf(attributes), act: () => { text.format(at, widthOf(letters), attributes); } };
    }),
    ...places.flatMap(([at, pair]) =>
      changedIn(pair).map(([was, now]): TextWrite => ({ bytes: bytesOfMarker(now), uncut: largestIn(pair), act: () => { markerAt(text, at).forEach((marker) => { setAttrs(marker, [was, now]); }); } })),
    ),
  ];
};

/** Tokens that begin at a place of a text, those that they are to be, and what differs. */
interface Changed {
  at: number;
  was: readonly Token[];
  now: readonly Token[];
  hunks: readonly Hunk[];
  /** The chips that take the place of one of their kind are noted here. */
  remade: Rewritten[];
}

/** What is written of tokens, when all but the hunks of them stays. */
export const hunksWritten = (text: Y.Text, { at, was, now, hunks, remade }: Changed): TextWrite[] => {
  let [wasAt, nowAt, place] = [0, 0, at];
  const writes: TextWrite[][] = [];
  for (const hunk of hunks) {
    const stays = pairsOf(now.slice(nowAt, hunk.now), [was, wasAt]);
    const [gone, come] = [was.slice(hunk.was, hunk.was + hunk.gone), now.slice(hunk.now, hunk.now + hunk.come)];
    const next = place + sizeIn(now.slice(nowAt, hunk.now));
    const put = [...removed(text, [next, gone]), ...inserted(text, [next, come])];
    writes.push(restyled(text, [place, stays]), notingChips(text, { put: { at: next, gone, come, remade }, writes: put }));
    [wasAt, nowAt, place] = [hunk.was + hunk.gone, hunk.now + hunk.come, next + sizeIn(come)];
  }
  writes.push(restyled(text, [place, pairsOf(now.slice(nowAt), [was, wasAt])]));
  return writes.flat();
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  allWritten(yjsOf(text), [inserted(text, [at, tokensOf(nodes)]), AT_ONCE]);
};
