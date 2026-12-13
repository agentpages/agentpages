import { editorOf, type EditThings, entriesIn, type LiveThings, liveThings, type Undo, undoIn } from "@agentpages/things";
import type * as Y from "yjs";
import { plan } from "../plan/plan.js";
import { read } from "../text/read.js";
import { type Board, boardLayout, boardOf, boardTree, ELEMENTS } from "./board.js";

/** What the document of a board says. */
export const readBoard = (yjs: Y.Doc): Board => boardOf(boardTree(entriesIn(yjs, [ELEMENTS])));

/** The documents of boards, each of at most `maxElements` elements. */
export const createBoardDocument = ({ maxElements }: { maxElements: number }): LiveThings => liveThings(boardLayout(maxElements), { read, plan });

/** Edits a copy of a board. Only its Store knows how many elements it may hold, and refuses more. */
export const editBoard: EditThings = editorOf(boardLayout(Infinity));

/** Undoes what the viewer of a copy of a board writes to it, a transaction at a time, and leaves what others wrote since. */
export const undoBoard = (yjs: Y.Doc): Undo => undoIn(yjs, [ELEMENTS]);
