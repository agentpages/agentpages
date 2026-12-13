import { type Board, type BoardElement, type BoardEnd, createBoardDocument, readBoard } from "@agentpages/board";
import type { ThingOp } from "@agentpages/things";
import type * as Y from "yjs";
import { askOf } from "./board.ts";
import type { Reads } from "./deck-live.ts";
import type { Stage } from "./deck-play.ts";

/** What a board says, as a value that can be written down. */
export interface BoardReading {
  /** What is there, each with the group it stands in. */
  elements: { element: BoardElement; parent: string | null }[];
  /** What somebody wrote and nobody deleted, with the ends of a line, whether or not it is there. */
  written: { id: string; kind: unknown; ends: BoardEnd[] }[];
}

const NAMES = ["from", "to"];

const writtenIn = (map: Y.Map<BoardEnd>): BoardReading["written"] =>
  [...map.keys()]
    .filter((key) => key.endsWith("/kind"))
    .map((key) => ({ id: key.slice(0, -"/kind".length), kind: map.get(key) }))
    .filter(({ id }) => !map.has(`${id}/gone`))
    .map(({ id, kind }) => ({ id, kind, ends: NAMES.flatMap((name) => map.get(`${id}/${name}`) ?? []) }))
    .toSorted((one, other) => (one.id < other.id ? -1 : 1));

const wholeOf = ({ elements, parentOf }: Board): BoardReading["elements"] => [...elements].map(([id, element]) => ({ element, parent: parentOf(id) }));

/** Boards, read so that two can be compared. */
export const WHOLE_BOARDS: Reads<BoardReading> = {
  ...createBoardDocument({ maxElements: 1000 }),
  read: (yjs) => ({ elements: wholeOf(readBoard(yjs)), written: writtenIn(yjs.getMap("elements")) }),
};

/** The lines that somebody wrote and nobody deleted: those whose ends are on notes that are there too, and those that wait for one. */
export const linesIn = ({ written }: BoardReading): { whole: string[]; waiting: string[] } => {
  const notes = new Set(written.filter(({ kind }) => kind === "sticky").map(({ id }) => id));
  const lines = written.filter(({ kind }) => kind === "line");
  const isWhole = ({ ends }: { ends: BoardEnd[] }): boolean => {
    const bound = ends.flatMap((end) => ("element" in end ? [end.element] : []));
    return bound.every((id) => notes.has(id)) && new Set(bound).size === bound.length;
  };
  const idsOf = (is: boolean): string[] => lines.filter((line) => isWhole(line) === is).map(({ id }) => id);
  return { whole: idsOf(true), waiting: idsOf(false) };
};

/** A note, with a line from it to a point, one to something that is there, and one to what came a little before and may be gone. */
const noteWithLines = (id: string, n: number): ThingOp => {
  const note = `s${String(n)}`;
  const ends: [string, object][] = [["p", { x: n, y: -n }], ["q", { element: id }], ["r", { element: `t${String(n - 8)}` }]];
  const lines = ends.map(([name, to]) => ({ id: `${name}${String(n)}`, kind: "line", set: { from: { element: note }, to } }));
  return { op: "insert", root: "elements", things: [{ id: note, kind: "sticky" }, ...lines], at: { side: "end" } };
};

/** A board: people move, type on, group and delete notes, and bind lines to them. */
export const BOARD_STAGE: Stage<BoardReading> = {
  of: WHOLE_BOARDS,
  name: "board",
  collection: "board",
  asked: askOf,
  roots: ["elements"],
  things: "elements",
  kinds: { holder: "group", leaf: "sticky" },
  ids: (reading) => {
    const waiting = new Set(linesIn(reading).waiting);
    return { there: reading.written.map(({ id }) => id).filter((id) => !waiting.has(id)), shown: reading.elements.map(({ element }) => element.id) };
  },
  restyle: (id, n) => [
    [noteWithLines(id, n)],
    [{ op: "set", root: "elements", id, set: { at: [n, -n], text: `Note ${String(n)}` } } satisfies ThingOp],
    [{ op: "set", root: "elements", id, set: { text: `Words ${String(n)}` } } satisfies ThingOp],
  ][n % 3] ?? [],
};
