import { Mark, type Node } from "prosemirror-model";
import * as Y from "yjs";
import { type Rewritten, yjsOf } from "./again.js";
import { attributesOf, embedOf, entriesOf, markerAt, setAttrs } from "./flat.js";
import type { Hunk } from "./letters.js";
import { notingChips } from "./remade.js";
import { sizeIn, sizeOf, type Token, tokensOf, widthOf } from "./tokens.js";
import { allWritten, asWhole, AT_ONCE, BARE, bytesIn, bytesOf, deleted, type TextWrite } from "./writing.js";

/** The most code units of letters that one change writes. */
const MOST = 4096;

/** Letters in a row that have the same marks, or an atom. */
interface Span {
  at: number;
  letters: string | Node;
  marks: readonly Mark[];
}

const isNext = (last: Span | undefined, { at, letters, marks }: Span): last is Span & { letters: string } =>
  typeof last?.letters === "string" && typeof letters === "string" && last.at + last.letters.length === at && last.letters.length < MOST && Mark.sameSet(last.marks, marks);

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

const spanInserted = (text: Y.Text, { at, letters, marks }: Span): TextWrite => {
  const attributes = attributesOf(marks);
  if (typeof letters === "string") return { bytes: BARE + bytesOf([letters, attributes]), act: () => { text.insert(at, letters, attributes); } };
  const embed = embedOf(letters);
  return { bytes: BARE + bytesOf([embed, attributes]), act: () => { text.insertEmbed(at, embed, attributes); } };
};

/** Inserts the marker of a block and then its letters before it, so that no letter is ever without a block. */
const blockInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  const markers = tokens.flatMap((token) => ("node" in token ? [entriesOf(token.node)] : []));
  const letters = placed(tokens, [at, itself]).flatMap(([place, token]): Span[] => ("letter" in token ? [{ at: place, letters: token.letter, marks: token.marks }] : []));
  return [
    ...markers.map((entries): TextWrite => ({ bytes: BARE + bytesOf(entries), act: () => { text.insertEmbed(at, new Y.Map(entries)); } })),
    ...joined(letters).map((span) => spanInserted(text, span)),
  ];
};

const blocksInserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  let place = at;
  return blocksIn(tokens).flatMap((block) => {
    const writes = blockInserted(text, [place, block]);
    place += sizeIn(block);
    return writes;
  });
};

const typeOf = (token: Token): string => ("node" in token ? token.node.type.name : "");

/** Places in a row: a whole table, or what stands between two. */
const tablesIn = (tokens: readonly Token[]): Token[][] => {
  const parts: Token[][] = [[]];
  for (const token of tokens) {
    if (typeOf(token) === "table") parts.push([]);
    parts.at(-1)?.push(token);
    if (typeOf(token) === "end") parts.push([]);
  }
  return parts;
};

const isTable = ([first]: readonly Token[]): boolean => first !== undefined && typeOf(first) === "table";

/** What writes places into a text. A table comes as one, for the Store takes away what is left of one that is not whole. */
export const inserted = (text: Y.Text, [at, tokens]: [number, readonly Token[]]): TextWrite[] => {
  let place = at;
  return tablesIn(tokens).flatMap((part) => {
    const writes = blocksInserted(text, [place, part]);
    place += sizeIn(part);
    return isTable(part) ? Array.from(asWhole([writes, bytesIn(writes)])) : writes;
  });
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
      return { bytes: 2 * BARE + bytesOf(attributes), act: () => { text.format(at, widthOf(letters), attributes); } };
    }),
    ...places.flatMap(([at, [was, now]]): TextWrite[] =>
      "node" in was && "node" in now && !now.node.hasMarkup(was.node.type, was.node.attrs)
        ? [{ bytes: BARE + bytesOf(entriesOf(now.node)), act: () => { setAttrs(markerAt(text, at), [was.node, now.node]); } }]
        : [],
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
  const last = { was: was.length, gone: 0, now: now.length, come: 0 };
  let [wasAt, nowAt, place] = [0, 0, at];
  const writes: TextWrite[][] = [];
  for (const hunk of [...hunks, last]) {
    const stays = pairsOf(was.slice(wasAt, hunk.was), now.slice(nowAt, hunk.now));
    const [gone, come] = [was.slice(hunk.was, hunk.was + hunk.gone), now.slice(hunk.now, hunk.now + hunk.come)];
    const next = place + sizeIn(now.slice(nowAt, hunk.now));
    const put = [...deleted(text, [next, sizeIn(gone)]), ...inserted(text, [next, come])];
    writes.push(restyled(text, [place, stays]), notingChips(text, { put: { at: next, gone, come, remade }, writes: put }));
    [wasAt, nowAt, place] = [hunk.was + hunk.gone, hunk.now + hunk.come, next + sizeIn(come)];
  }
  return writes.flat();
};

/** Writes blocks into a text at a place. */
export const insertBlocks = (text: Y.Text, [at, nodes]: [number, readonly Node[]]): void => {
  allWritten(yjsOf(text), [inserted(text, [at, tokensOf(nodes)]), AT_ONCE]);
};
