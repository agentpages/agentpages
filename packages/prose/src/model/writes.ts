import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { docOf } from "./again.js";
import { attributesOf, entriesOf, markerAt, setAttrs } from "./flat.js";
import type { Hunk } from "./letters.js";
import { sizeIn, sizeOf, type Token, tokensOf } from "./tokens.js";

/** A change of the text that leaves a document, and at most how many bytes it takes. */
export interface TextWrite {
  bytes: number;
  act: () => void;
}

/** What Yjs writes of a change beside what it holds: ids and lengths. */
const BARE = 100;

/** The most code units of letters that one change writes. */
const MOST = 4096;

/** What a text, or the JSON of a value, takes in bytes at most. */
const bytesOf = (value: unknown): number => 3 * JSON.stringify(value).length;

/** Letters in a row that have the same marks. */
interface Span {
  at: number;
  letters: string;
  marks: readonly Mark[];
}

const isNext = (last: Span | undefined, { at, marks }: Span): last is Span =>
  last !== undefined && last.at + last.letters.length === at && last.letters.length < MOST && Mark.sameSet(last.marks, marks);

const joined = (spans: readonly Span[]): Span[] => {
  const all: Span[] = [];
  for (const span of spans) {
    const last = all.at(-1);
    if (isNext(last, span)) last.letters += span.letters;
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

/** Inserts the marker of a block and then its letters before it, so that no letter is ever without a block. */
const blockInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  const markers = tokens.flatMap((token) => ("node" in token ? [entriesOf(token.node)] : []));
  const letters = placed(tokens, [at, itself]).flatMap(([place, token]): Span[] => ("letter" in token ? [{ at: place, letters: token.letter, marks: token.marks }] : []));
  return [
    ...markers.map((entries): TextWrite => ({ bytes: BARE + bytesOf(entries), act: () => { text.insertEmbed(at, new Y.Map(entries)); } })),
    ...joined(letters).map((span): TextWrite => {
      const attributes = attributesOf(span.marks);
      return { bytes: BARE + bytesOf([span.letters, attributes]), act: () => { text.insert(span.at, span.letters, attributes); } };
    }),
  ];
};

export const inserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  let place = at;
  return blocksIn(tokens).flatMap((block) => {
    const writes = blockInserted(text, [place, block]);
    place += sizeIn(block);
    return writes;
  });
};

export const deleted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  const length = sizeIn(tokens);
  return length === 0 ? [] : [{ bytes: BARE, act: () => { text.delete(at, length); } }];
};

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
      return { bytes: 2 * BARE + bytesOf(attributes), act: () => { text.format(at, letters.length, attributes); } };
    }),
    ...places.flatMap(([at, [was, now]]): TextWrite[] =>
      "node" in was && "node" in now && !now.node.hasMarkup(was.node.type, was.node.attrs)
        ? [{ bytes: BARE + bytesOf(entriesOf(now.node)), act: () => { setAttrs(markerAt(text, at), [was.node, now.node]); } }]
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
    writes.push(restyled(text, [place, stays]), deleted(text, [next, was.slice(hunk.was, hunk.was + hunk.gone)]), inserted(text, [next, come]));
    [wasAt, nowAt, place] = [hunk.was + hunk.gone, hunk.now + hunk.come, next + sizeIn(come)];
  }
  return writes.flat();
};

/** How changes are to be made: as transactions of an origin, none of them above so many bytes where that can be. */
export interface Writing {
  origin?: unknown;
  most: number;
}

const grouped = (writes: readonly TextWrite[], most: number): TextWrite[][] => {
  const groups: TextWrite[][] = [];
  let left = 0;
  for (const write of writes) {
    if (write.bytes > left) {
      groups.push([]);
      left = most;
    }
    groups.at(-1)?.push(write);
    left -= write.bytes;
  }
  return groups;
};

/** Makes changes of a text in order, as many at once as fit. */
export const allWritten = (text: Y.Text, [writes, { origin, most }]: [readonly TextWrite[], Writing]): void => {
  for (const group of grouped(writes, most)) {
    docOf(text).transact(() => {
      for (const { act } of group) act();
    }, origin);
  }
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  allWritten(text, [inserted(text, [at, tokensOf(nodes)]), { most: Infinity }]);
};
