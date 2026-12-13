import type { Mark, Node } from "prosemirror-model";
import { hasMarker } from "./flat.js";
import { lettersIn } from "./letters.js";

/** One place of the text: the marker of a block, or a letter with its marks. */
export type Token = { node: Node } | { letter: string; marks: readonly Mark[] };

/** The letters of a block. One whose parts have several marks has those of its first. */
const lettersOf = (block: Node): Token[] => {
  const marks = block.children.flatMap((words) => Array.from({ length: words.nodeSize }, () => words.marks));
  let at = 0;
  return lettersIn(block.textContent).map((letter) => {
    const token = { letter, marks: marks.slice(at, at + 1).flat() };
    at += letter.length;
    return token;
  });
};

export const tokensOf = (nodes: readonly Node[]): Token[] => nodes.flatMap((node) => [...lettersOf(node), ...(hasMarker(node) ? [{ node }] : [])]);

export const sizeOf = (token: Token): number => ("node" in token ? 1 : token.letter.length);

export const sizeIn = (tokens: readonly Token[]): number => tokens.reduce((sum, token) => sum + sizeOf(token), 0);

/**
 * Whether two places can stay one to Yjs: a marker of the same type, whose attributes are then written, or the same
 * letter. So a split inserts the marker of its first half, which takes the id, and a join deletes that of the first block.
 */
export const isSame = (one: Token, other: Token | undefined): boolean => {
  if (other === undefined) return false;
  if ("letter" in one) return "letter" in other && one.letter === other.letter;
  return "node" in other && one.node.type === other.node.type;
};
