import { type Board, boxesOf, createBoardDocument, readBoard } from "@agentpages/board";
import type { ThingOp } from "@agentpages/things";
import type * as Y from "yjs";
import { BOARD_KINDS, type BoardBox, type BoardKind, type BoardPoint } from "@agentpages/protocol";
import { insertAt, type Open, type Reads, readingOf, thing } from "./deck-live.ts";
import { kept, save, worked } from "./prose-live.ts";
import { seeded } from "./random.ts";
import { spec } from "./spec.ts";

export const BOARDS: Reads<Board> = { ...createBoardDocument({ maxElements: 40 }), read: readBoard };

/** What an agent sends a board to have some ops done. Nothing else in the tests knows its form. */
export const askOf = (ops: readonly unknown[]): unknown => ops;

/** What an agent does to a board, saved. */
export const agentOn = (board: Open<unknown>, ...ops: unknown[]): void => {
  save(board, worked(board.of.model.edit(board, askOf(ops))).change);
};

/** What a viewer does to their copy of a board. */
export const doing = (yjs: Y.Doc, ...ops: ThingOp[]): void => { worked(BOARDS.edit(yjs, { ops, random: seeded(1) })); };

/** An element to insert, with its properties as they are stored, and what it holds. */
export const element = (...[id, kind, { holds = [], ...set } = {}]: [id: string, kind: string, properties?: { holds?: object[]; [property: string]: unknown }]): object => thing(id, { kind, set, holds });

/** A shape of 100 by 60 with its top left corner at a place. */
export const shapeAt = (id: string, at: [number, number]): object => element(id, "shape", { at, size: [100, 60] });

/** A board with some elements on it. */
export const boardWith = (...elements: object[]): Open<Board> => {
  const board = { ...kept(), of: BOARDS };
  agentOn(board, insertAt("elements", ...elements));
  return board;
};

export const setOn = (board: Open<Board>, sets: Record<string, Record<string, unknown>>): void => {
  agentOn(board, ...Object.entries(sets).map(([id, set]) => ({ op: "set", root: "elements", id, set })));
};

/** The ids on a board, in the order they are painted. */
export const idsOn = (board: Open<Board>): string[] => [...readingOf(board).elements.keys()];

export const boxOn = (board: Open<Board>, id: string): BoardBox | undefined => boxesOf(readingOf(board)).get(id);

export const point = (x: number, y: number): BoardPoint => ({ x, y });

const [, TABLE = ""] = spec.split("Properties, each with what it is when it is not written");

const valueOf = ([, , value, empty]: RegExpMatchArray): unknown => {
  if (value === undefined) return empty === undefined ? undefined : "";
  return value.startsWith("[") ? JSON.parse(value) : value;
};

const statedOf = (kind: BoardKind): Map<string, unknown> => {
  const row = TABLE.split("\n").find((line) => line.startsWith(`| \`${kind}\` |`)) ?? "";
  return new Map([...row.slice(kind.length + 6).matchAll(/`([\w-]+)`(?: `([^`]+)`| (empty))?/gu)].map((match) => [match[1] ?? "", valueOf(match)]));
};

/** The properties of each kind by section 6.4, each with what it is when it is not written. */
export const STATED: [BoardKind, Map<string, unknown>][] = BOARD_KINDS.map((kind) => [kind, statedOf(kind)]);
