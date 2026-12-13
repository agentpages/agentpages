import { entriesIn, type Entries, type LiveThings, liveThings, opsFrom } from "@agentpages/things";
import type * as Y from "yjs";
import type { BoardElement } from "../elements/types.js";
import { type Board, boardLayout, boardOf, boardTree, ELEMENTS } from "./board.js";

/** What the document of a board says. */
export const readBoard = (yjs: Y.Doc): Board => boardOf(boardTree(entriesIn(yjs, [ELEMENTS])));

const elementsIn = (entries: Entries): BoardElement[] => [...boardOf(boardTree(entries)).elements.values()];

/** The documents of boards, each of at most `maxElements` elements. */
export const createBoardDocument = ({ maxElements }: { maxElements: number }): LiveThings =>
  liveThings(boardLayout(maxElements), { read: elementsIn, plan: (asked) => ({ ops: opsFrom(asked), answer: elementsIn }) });
