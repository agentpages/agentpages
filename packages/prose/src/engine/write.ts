import type { Node } from "prosemirror-model";
import type * as Y from "yjs";
import { setAttrs } from "../model/flat.js";
import { changeSaid } from "../model/said.js";
import { type Moves, noMoves } from "../model/held.js";
import { piecesOf } from "../model/pieces.js";
import { allWritten, AT_ONCE } from "../model/writing.js";
import { piecesWrites } from "../model/written.js";
import { lookOf, textOf } from "./fold.js";

/** Writes what is different in a document into Yjs, so that whatever is the same merges with what others do. It notes what moves, where that is asked. */
export const written = (yjs: Y.Doc, { was, now, moves = noMoves(textOf(yjs)) }: { was: Node; now: Node; moves?: Moves }): void => {
  setAttrs(lookOf(yjs), [was, now]);
  allWritten(yjs, [piecesWrites(textOf(yjs), { at: 0, was: piecesOf(was.children), now: piecesOf(now.children), moves }), AT_ONCE]);
};

/** Writes what is different in a document into Yjs, and says which blocks it moved and which letters have spans. */
export const writtenAndSaid = (yjs: Y.Doc, [was, now]: [Node, Node]): void => {
  const moves = noMoves(textOf(yjs));
  written(yjs, { was, now, moves });
  allWritten(yjs, [changeSaid(textOf(yjs), { moves, was, now }), AT_ONCE]);
};
