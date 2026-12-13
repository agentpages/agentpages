import { BOARD_KINDS } from "@agentpages/protocol";
import { namedBy, type Thing, thingsIn, type Tree, treeOf } from "@agentpages/things";
import type * as Y from "yjs";
import { elementOf } from "../elements/elements.js";
import { KINDS, propertiesOf } from "../elements/rules.js";
import type { BoardElement, BoardEnd } from "../elements/types.js";
import { type Board, boardOf, boardTree, boardWith, ELEMENTS } from "./board.js";

/** What changed on a board at once. */
export interface BoardChange {
  /** The board as it is now, the same as `readBoard` gives. An element that did not change is the same object as before. */
  board: Board;
  /** What is to be drawn: the elements that came or were written to, the lines that are bound to one of them, and those beside a line that came, went or changed. Not one that only stands elsewhere. */
  changed: ReadonlySet<string>;
  /** The elements that are not there any more. */
  gone: ReadonlySet<string>;
  /** Whether the elements are painted in another order than before, or one is in another group. It is so whenever one came or went. */
  isRearranged: boolean;
}

/** What says whether a thing is there and where it stands. */
const OF_STANDING = ["kind", "place", "gone"];

/** What says what an element is, wherever it stands. */
const OF_ELEMENTS = ["kind", ...new Set(BOARD_KINDS.flatMap(propertiesOf))];

const NAMES = new Set([...OF_STANDING, ...OF_ELEMENTS]);

const thingAt = (map: Y.Map<unknown>, id: string): Thing | undefined => {
  const keys = [...NAMES].map((name) => `${id}/${name}`).filter((key) => map.has(key));
  return thingsIn(new Map(keys.map((key) => [key, map.get(key)]))).get(id);
};

const set = <T>(map: Map<string, T>, [id, value]: [string, T | undefined]): void => {
  if (value === undefined) map.delete(id);
  else map.set(id, value);
};

const elementIn = (thing: Thing | undefined): BoardElement | undefined => (thing?.kind === undefined ? undefined : elementOf({ id: thing.id, kind: thing.kind, properties: thing.properties }));

/** What a document holds of each element, read once and then kept up to date with what changes. */
class KeptBoard {
  readonly #map: Y.Map<unknown>;
  readonly #things = new Map<string, Thing>();
  readonly #elements = new Map<string, BoardElement>();
  #tree: Tree = treeOf({ things: this.#things, kinds: KINDS });

  constructor(map: Y.Map<unknown>) {
    this.#map = map;
  }

  /** The board after some entries changed. */
  after(keys: Iterable<string>): Board {
    const named = [...keys].map(namedBy);
    const idsOf = (names: string[]): Set<string> => new Set(named.filter(([, property]) => names.includes(property)).map(([id]) => id));
    const [standing, written] = [idsOf(OF_STANDING), idsOf(OF_ELEMENTS)];
    for (const id of new Set([...standing, ...written])) set(this.#things, [id, thingAt(this.#map, id)]);
    for (const id of written) set(this.#elements, [id, elementIn(this.#things.get(id))]);
    if (standing.size > 0) this.#tree = treeOf({ things: this.#things, kinds: KINDS });
    const { standing: there } = this.#tree;
    return boardWith(this.#tree, (id) => (there.has(id) ? this.#elements.get(id) : undefined));
  }
}

const isSameOrder = (was: Board, now: Board): boolean => {
  const [before, after] = [[...was.elements.keys()], [...now.elements.keys()]];
  return before.length === after.length && after.every((id, at) => id === before[at] && was.parentOf(id) === now.parentOf(id));
};

const isAtOne = (end: BoardEnd, ids: ReadonlySet<string>): boolean => "element" in end && ids.has(end.element);

/** Whether a line has others beside it, or others than before. */
const isBesideOthers = (id: string, [was, now]: [Board, Board]): boolean => {
  const [before, after] = [was.bundleOf(id), now.bundleOf(id)];
  return before.length !== after.length || after.some((line, at) => line !== before[at]);
};

/** What is to be drawn of a board where another one is drawn. */
export const changeBetween = (was: Board, board: Board): BoardChange => {
  const anew = new Set([...board.elements].filter(([id, element]) => was.elements.get(id) !== element).map(([id]) => id));
  const bound = [...board.elements.values()].filter((element) => element.kind === "line" && (isAtOne(element.from, anew) || isAtOne(element.to, anew) || isBesideOthers(element.id, [was, board])));
  return {
    board,
    changed: new Set([...anew, ...bound.map(({ id }) => id)]),
    gone: new Set([...was.elements.keys()].filter((id) => !board.elements.has(id))),
    isRearranged: !isSameOrder(was, board),
  };
};

const NOTHING: Board = boardOf(boardTree(new Map()));

const isChange = ({ changed, gone, isRearranged }: BoardChange): boolean => changed.size > 0 || gone.size > 0 || isRearranged;

/**
 * Tells of the board that a document holds: at once of all that is on it, and then of every change, until the function
 * it returns is called.
 */
export const followBoard = (yjs: Y.Doc, to: (change: BoardChange) => void): (() => void) => {
  const map = yjs.getMap(ELEMENTS);
  const kept = new KeptBoard(map);
  let board = kept.after(map.keys());
  to(changeBetween(NOTHING, board));
  const tell = ({ keysChanged }: Y.YMapEvent<unknown>): void => {
    const change = changeBetween(board, kept.after(keysChanged));
    ({ board } = change);
    if (isChange(change)) to(change);
  };
  map.observe(tell);
  return () => { map.unobserve(tell); };
};
