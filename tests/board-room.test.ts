import type { Board } from "@agentpages/board";
import type { NewBoardElement } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { boxOn } from "./support/board.ts";
import { editBoard, startBoard, sticky } from "./support/board-agent.ts";
import { type Open, readingOf, saying } from "./support/things-live.ts";
import { MAX_UPDATE_BYTES, refusalOf } from "./support/prose-live.ts";

const notes = (count: number, size: (index: number) => [number, number] = () => [200, 200]): NewBoardElement[] =>
  Array.from({ length: count }, (_, index) => ({ kind: "sticky", id: `n${String(index)}`, size: size(index) }));

const boxesOn = (board: Open<Board>): number[][] =>
  [...readingOf(board).elements.values()].flatMap((element) => (element.kind === "sticky" ? [[...element.at, ...element.size]] : []));

/** How wide and how high the notes of a board are together. */
const extentOf = (board: Open<Board>): [number, number] => {
  const boxes = boxesOn(board);
  const span = (at: number): number => Math.max(...boxes.map((box) => Number(box[at]) + Number(box[at + 2]))) - Math.min(...boxes.map((box) => Number(box[at])));
  return [span(0), span(1)];
};

test("[BOARD-3] notes without a place fill a row of one screen, and then the next", () => {
  const board = startBoard(...notes(8, (index) => [200, 100 + 200 * (index % 2)]));

  expect(boxesOn(board).map(([x, y]) => [x, y])).toStrictEqual([[0, 0], [280, 0], [560, 0], [840, 0], [1120, 0], [1400, 0], [1680, 0], [0, 380]]);
});

test("[BOARD-3] a row ends at the width of a screen, and rows end at its height", () => {
  expect(boxOn(startBoard(...notes(2, () => [920, 500])), "n1")).toMatchObject({ x: 1000, y: 0 });
  expect(boxOn(startBoard(...notes(2, () => [921, 500])), "n1")).toMatchObject({ x: 0, y: 580 });
  expect(boxOn(startBoard(...notes(2, () => [921, 501])), "n1")).toMatchObject({ x: 1001, y: 0 });
});

const SIZES: [string, (index: number) => [number, number]][] = [
  ["of the size notes have", () => [200, 200]],
  ["of the largest size", () => [20_000, 20_000]],
  ["that are wide and high by turns", (index) => [1 + 19_999 * (index % 2), 20_000 - 19_999 * (index % 2)]],
];

test.each(SIZES)("[BOARD-3] 5,000 notes %s go on a board at once, in about the shape of a screen, and none over another", (_name, size) => {
  const board = startBoard();
  const { findings } = editBoard(board, { op: "insert", elements: notes(5000, size) });
  const [width, height] = extentOf(board);

  expect(findings.shown.filter(({ finding }) => finding === "overlap")).toStrictEqual([]);
  expect(width / height).toBeGreaterThan(16 / 9 - 0.3);
  expect(width / height).toBeLessThan(3);
});

const EDGE = 1_000_000;

const BESIDE: [string, { at: [number, number]; box: object }][] = [
  ["below what reaches the right edge", { at: [EDGE - 200, 0], box: { x: EDGE - 200, y: 280 } }],
  ["on the right of what reaches the bottom, and no lower", { at: [0, EDGE - 100], box: { x: 280, y: EDGE - 200 } }],
  ["on the left of what is in the last corner", { at: [EDGE - 200, EDGE - 200], box: { x: EDGE - 480, y: EDGE - 200 } }],
];

test.each(BESIDE)("[BOARD-3] a note without a place goes %s", (_name, { at, box }) => {
  expect(boxOn(startBoard(sticky("a", at), sticky("b")), "b")).toMatchObject(box);
});

test("[BOARD-3] a note goes above what leaves room nowhere else", () => {
  const wall = Array.from({ length: 100 }, (_, index): NewBoardElement => ({ ...sticky(`w${String(index)}`, [index * 20_000 - EDGE, EDGE - 100]), size: [20_000, 100] }));

  expect(boxOn(startBoard(...wall, sticky("b")), "b")).toMatchObject({ x: -EDGE, y: EDGE - 380 });
});

test("[BOARD-3] a note finds room between others that reach every edge, and goes over none", () => {
  const corners = [[EDGE - 200, EDGE - 200], [280 - EDGE, 280 - EDGE], [280 - EDGE, 199 - EDGE], [-EDGE, -EDGE]] as const;
  const board = startBoard(...corners.map(([x, y], index) => sticky(`c${String(index)}`, [x, y])), sticky("b"));

  expect(boxOn(board, "b")).toMatchObject({ x: -EDGE, y: 280 - EDGE });
});

const TOUCHING: [string, [number, number]][] = [["right", [480, 0]], ["left", [80, 0]], ["above", [280, -200]], ["below", [280, 200]]];

test.each(TOUCHING)("[BOARD-3] a note goes where it just fits beside another on its %s", (_name, at) => {
  const board = startBoard(sticky("first", [-EDGE, -EDGE]), sticky("last", [EDGE - 200, EDGE - 200]), sticky("near", at), sticky("a", [0, 0]), sticky("b"));

  expect(boxOn(board, "b")).toMatchObject({ x: 280, y: 0 });
});

test("[BOARD-3] a long row is moved to the left until it is on the board", () => {
  const board = startBoard();
  editBoard(board, { op: "insert", elements: notes(5000), arrange: { as: "row" } });

  expect(boxesOn(board).at(0)).toStrictEqual([-199_960, 0, 200, 200]);
  expect(boxesOn(board).at(-1)).toStrictEqual([EDGE - 200, 0, 200, 200]);
});

test("[BOARD-3] what is larger than the board is refused with its size and what to do", () => {
  const board = startBoard();
  const ops = [{ op: "insert", elements: notes(200), arrange: { as: "row", gap: 20_000 } }];

  expect(refusalOf(board.of.model.edit(board, { edit: { ops, files: [] }, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES }))).toMatchObject({ error: "InvalidParams", code: "op_form", opIndex: 0, message: saying(/take 4020000x200 together.*as a grid, insert fewer at once, or give at/u) });
});
