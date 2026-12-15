import type { Mark, Node } from "prosemirror-model";
import type * as Y from "yjs";
import { hasMarker, nameOf } from "./flat.js";
import { lettersIn } from "./letters.js";
import { type Piece, piecesOf } from "./pieces.js";

/** A letter, or what stands in a line for itself. */
type Letter = string | Node;

/** One place of the text: a marker, or a letter or an atom with its marks. */
export type Token = ({ node: Node } | { letter: Letter; marks: readonly Mark[] }) & {
  /** The first place of the same letter or marker that this one is written again for. */
  again?: Y.ID | undefined;
};

/** How many places of the text a letter or an atom takes. */
export const widthOf = (letter: Letter): number => (typeof letter === "string" ? letter.length : 1);

/** The words between the atoms of a block, and the atoms. */
const partsOf = ({ children }: Node): Letter[] =>
  children.reduce<Letter[]>((parts, child) => {
    const last = parts.at(-1);
    if (child.text === undefined) parts.push(child);
    else if (typeof last === "string") parts[parts.length - 1] = last + child.text;
    else parts.push(child.text);
    return parts;
  }, []);

/** The letters and atoms of a block. A letter whose parts have several marks has those of its first. */
const lettersOf = (block: Node): Token[] => {
  const marks = block.children.flatMap((words) => Array.from({ length: words.nodeSize }, () => words.marks));
  let at = 0;
  const letters = partsOf(block).flatMap((part): Letter[] => (typeof part === "string" ? lettersIn(part) : [part]));
  return letters.map((letter) => {
    const token = { letter, marks: marks.slice(at, at + 1).flat() };
    at += widthOf(letter);
    return token;
  });
};

/** The places that pieces take in a text. */
export const tokensIn = (pieces: readonly Piece[]): Token[] => pieces.flatMap(({ node }) => [...lettersOf(node), ...(hasMarker(node) ? [{ node }] : [])]);

/** The places that blocks take in a text. */
export const tokensOf = (nodes: readonly Node[]): Token[] => tokensIn(piecesOf(nodes));

export const sizeOf = (token: Token): number => ("letter" in token ? widthOf(token.letter) : 1);

export const sizeIn = (tokens: readonly Token[]): number => tokens.reduce((sum, token) => sum + sizeOf(token), 0);

/** What a letter or an atom reads, whatever its marks. No letter reads as an atom does. */
export const readingOf = (letter: Letter): string => (typeof letter === "string" ? letter : JSON.stringify([letter.type.name, letter.attrs]));

/** Whether something is a part of a table that has a name: the table, a row or a cell. */
export const isOfTable = ({ type }: Node): boolean => ["table", "row", "cell"].includes(type.name);

/** Whether two markers can stay one to Yjs: they are of the same type, and what is of a table has the same name, or had none. */
const isSameMarker = (one: Node, other: Node): boolean => one.type === other.type && (!isOfTable(one) || [null, nameOf(other)].includes(nameOf(one)));

/**
 * Whether two places can stay one to Yjs: a marker, whose attributes are then written, or the same
 * letter or atom. So a split inserts the marker of its first half, which takes the id, and a join deletes that of the first block.
 */
export const isSame = (one: Token, other: Token | undefined): boolean => {
  if (other === undefined) return false;
  if ("letter" in one) return "letter" in other && readingOf(one.letter) === readingOf(other.letter);
  return "node" in other && isSameMarker(one.node, other.node);
};
