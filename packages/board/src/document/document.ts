import { BOARD_KINDS } from "@agentpages/protocol";
import { entriesIn, type Entries, isPresent, type LiveThings, liveThings, namedBy, opsFrom, thingsIn } from "@agentpages/things";
import type * as Y from "yjs";
import { elementOf } from "../elements/elements.js";
import { propertiesOf } from "../elements/rules.js";
import type { BoardElement } from "../elements/types.js";
import { type Board, boardLayout, boardOf, boardTree, ELEMENTS } from "./board.js";

/** What every thing has, which says whether it is there and where it stands. */
const OF_THINGS = ["kind", "place", "gone"];

const NAMES = [...OF_THINGS, ...new Set(BOARD_KINDS.flatMap(propertiesOf))];

/** What the document of a board says. */
export const readBoard = (yjs: Y.Doc): Board => boardOf(boardTree(entriesIn(yjs, [ELEMENTS])));

/**
 * One element of a board, without reading the others. None when it is not there. A line is given whatever its ends
 * are at: `lineEnds` says whether it is there.
 */
export const readElement = (yjs: Y.Doc, id: string): BoardElement | undefined => {
  const map = yjs.getMap(ELEMENTS);
  const held = NAMES.map((name) => `${id}/${name}`).filter((key) => map.has(key)).map((key): [string, unknown] => [key, map.get(key)]);
  const thing = thingsIn(new Map(held)).get(id);
  return isPresent(thing) ? elementOf(thing) : undefined;
};

/** What changed on a board at once. */
export interface BoardChange {
  /** The elements of which something changed. */
  ids: ReadonlySet<string>;
  /** Whether one of them came, went, or stands elsewhere among the others, so that the board is to be read again. */
  isRearranged: boolean;
}

/** Tells of every change of the document of a board, until the function it returns is called. */
export const followBoard = (yjs: Y.Doc, to: (change: BoardChange) => void): (() => void) => {
  const map = yjs.getMap(ELEMENTS);
  const tell = ({ keysChanged }: Y.YMapEvent<unknown>): void => {
    const named = [...keysChanged].map(namedBy);
    to({ ids: new Set(named.map(([id]) => id)), isRearranged: named.some(([, property]) => OF_THINGS.includes(property)) });
  };
  map.observe(tell);
  return () => { map.unobserve(tell); };
};

const elementsIn = (entries: Entries): BoardElement[] => [...boardOf(boardTree(entries)).elements.values()];

/** The documents of boards, each of at most `maxElements` elements. */
export const createBoardDocument = ({ maxElements }: { maxElements: number }): LiveThings =>
  liveThings(boardLayout(maxElements), { read: elementsIn, plan: (asked) => ({ ops: opsFrom(asked), answer: elementsIn }) });
