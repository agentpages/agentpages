import { type Board, boxesOf, createBoardDocument, readBoard, readElement } from "@agentpages/board";
import { BOARD_KINDS, type BoardBox, type BoardKind, type BoardPoint } from "@agentpages/protocol";
import { merging, type Open, opened, personDoes, type Reads, readingOf, thing } from "./deck-live.ts";
import { opsFrom } from "@agentpages/things";
import { kept } from "./prose-live.ts";
import { spec } from "./spec.ts";

const BOARDS: Reads<Board> = { ...createBoardDocument({ maxElements: 40 }), read: readBoard };

/** An element to insert, with its properties as they are stored, and what it holds. */
export const element = (...[id, kind, { holds = [], ...set } = {}]: [id: string, kind: string, properties?: { holds?: object[]; [property: string]: unknown }]): object => thing(id, { kind, set, holds });

/** A shape of 100 by 60 with its top left corner at a place. */
export const shapeAt = (id: string, at: [number, number]): object => element(id, "shape", { at, size: [100, 60] });

/** A board with some elements on it. */
export const boardWith = (...elements: object[]): Open<Board> => {
  const board = { ...kept(), of: BOARDS };
  merging(board, personDoes(board, ...opsFrom([{ op: "insert", root: "elements", things: elements, at: { side: "end" } }])));
  return board;
};

export const setOn = (board: Open<Board>, sets: Record<string, Record<string, unknown>>): void => {
  merging(board, personDoes(board, ...Object.entries(sets).map(([id, set]) => ({ op: "set" as const, root: "elements", id, set }))));
};

/** The ids on a board, in the order they are painted. */
export const idsOn = (board: Open<Board>): string[] => [...readingOf(board).elements.keys()];

export const boxOn = (board: Open<Board>, id: string): BoardBox | undefined => boxesOf(readingOf(board)).get(id);

export const elementOn = (board: Open<Board>, id: string): unknown => readElement(opened(board), id);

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
