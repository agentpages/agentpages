import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { trimmed } from "../letters.js";
import type { Moves } from "../moves.js";
import { type Piece, piecesOf } from "../pieces.js";
import { isOfTable, tokensIn } from "../tokens.js";
import { inserted } from "../writes.js";
import { asWhole, BARE, bytesIn, type TextWrite } from "../writing.js";
import { piecesWrites } from "../written.js";

const isSamePiece = (one: Piece | undefined, other: Piece | undefined): boolean =>
  one !== undefined && other !== undefined && one.key === other.key && one.node.eq(other.node);

/** The pieces of two lists that differ, from the first to the last. */
const differing = (was: readonly Piece[], now: readonly Piece[]): Piece[] => {
  const { was: start, gone, come } = trimmed([was, now], isSamePiece)({ was: 0, gone: was.length, now: 0, come: now.length });
  return [...was.slice(start, start + gone), ...now.slice(start, start + come)];
};

/** Whether a table that stays has other rows or cells than it had, or changed in more than one of them. */
const changesTable = ([was, now]: [readonly Piece[], readonly Piece[]]): boolean => {
  const tables = new Set(now.filter(({ node }) => node.type.name === "table").map(({ key }) => key));
  return was.some(({ key }) => tables.has(key)) && differing(was, now).some(({ node }) => isOfTable(node));
};

/** Blocks that begin at a place of a text, and those that they are to be. */
interface Change {
  at: number;
  blocks: [was: readonly Node[], now: readonly Node[]];
  moves: Moves;
}

/** What makes the table among some blocks another one, as one, or null when none has other parts than it had. */
export const tableWrites = (text: Y.Text, { at, blocks: [before, after], moves }: Change): Iterable<TextWrite> | null => {
  const [was, now] = [piecesOf(before), piecesOf(after)];
  if (!changesTable([was, now])) return null;
  const bytes = BARE * tokensIn(was).length + bytesIn(inserted(text, [at, tokensIn(now)]));
  return asWhole([piecesWrites(text, { at, was, now, moves }), bytes]);
};
