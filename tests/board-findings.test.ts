import { type BoardShape, type BoardSticky, type BoardText, wordRoom } from "@agentpages/board";
import type { BoardFinding, NewBoardElement } from "@agentpages/protocol";
import { boxOn, elementOn, point } from "./support/board.ts";
import { expect, test, vi } from "vitest";
import { arrow, editBoard, startBoard, sticky } from "./support/board-agent.ts";

const findings = (...elements: NewBoardElement[]): BoardFinding[] => editBoard(startBoard(), { op: "insert", elements }).findings.shown;

const a = sticky("a", [0, 0]);

const words = (text: string, size: [number, number]): BoardFinding[] => findings({ ...a, text, size, "text-size": "xl" });

const b = (x: number): NewBoardElement => ({ ...sticky("b", [x, 100]), size: [100, 100] });

test("[BOARD-7] [WHITEBOARD-11] overlap requires more than 5% of the smaller box and reports both boxes", () => {
  expect(findings(a, b(195))).toStrictEqual([]);
  expect(findings(a, b(194))).toStrictEqual([{ finding: "overlap", elements: ["a", "b"], boxes: [{ x: 0, y: 0, w: 200, h: 200 }, { x: 194, y: 100, w: 100, h: 100 }] }]);
  expect(findings(a, b(200))).toStrictEqual([]);
  expect(findings(a, sticky("b", [0, 190]))).toStrictEqual([]);
  expect(findings(a, sticky("b", [300, 300]))).toStrictEqual([]);
});

test("[BOARD-7] a group and any descendant never overlap, and earlier problems stay out of the answer", () => {
  expect(findings({ kind: "group", holds: [{ kind: "group", holds: [a] }] })).toStrictEqual([]);
  const board = startBoard(a, sticky("b", [0, 0]));
  const ask = (element: string): BoardFinding[] => editBoard(board, { op: "set", target: { element }, set: { text: "Updated" } }).findings.shown;
  expect(editBoard(board, { op: "insert", elements: [sticky("c")] }).findings.shown).toStrictEqual([]);
  expect(ask("b")).toStrictEqual(ask("a"));
  expect(ask("a")).toMatchObject([{ finding: "overlap", elements: ["a", "b"] }]);
});

test("[BOARD-7] far measures distance between boxes, strictly over 2000 from every other box", () => {
  expect(findings(a)).toStrictEqual([]);
  expect(findings(a, sticky("b", [-2200, 0]))).toStrictEqual([]);
  expect(findings(a, sticky("b", [0, -2200]))).toStrictEqual([]);
  expect(findings(a, sticky("b", [1400, 1800]))).toStrictEqual([]);
  expect(findings(a, sticky("b", [1400, 1801]))).toStrictEqual([{ finding: "far", element: "a" }, { finding: "far", element: "b" }]);
  expect(findings(a, sticky("b", [0, -2201]))).toStrictEqual([{ finding: "far", element: "a" }, { finding: "far", element: "b" }]);
  expect(findings(a, sticky("b", [200, 0]), sticky("c", [0, -2201]))).toStrictEqual([{ finding: "far", element: "c" }]);
  const untouchedFar = startBoard(a, sticky("b", [200, 0]), sticky("u", [0, -2201]));
  expect(editBoard(untouchedFar, { op: "set", target: { element: "a" }, set: { fill: "blue" } }).findings.shown).toStrictEqual([]);
});

const line = (from: [number, number], to: [number, number]): NewBoardElement => ({ id: "l", kind: "line", from: point(...from), to: point(...to) });
const crosses = [{ finding: "line_crosses", line: "l", element: "a" }];

test("[BOARD-7] only a segment through the interior crosses, in either order", () => {
  expect(findings(a, line([-1, 1], [201, 1]))).toStrictEqual(crosses);
  expect(findings(line([1, 210], [1, -10]), a)).toStrictEqual(crosses);
  expect(findings(a, line([201, 201], [-1, -1]))).toStrictEqual(crosses);
  expect(findings(a, line([-1, 1], [1, -1]))).toStrictEqual([]);
  expect(findings(a, line([-10, 2], [1, -10]))).toStrictEqual([]);
  expect(findings(a, line([0, 201], [0, -1]))).toStrictEqual([]);
  expect(findings(a, line([-10, 200], [210, 200]))).toStrictEqual([]);
  expect(findings(a, line([1, 1], [1, 1]))).toStrictEqual([]);
  expect(findings(line([1, 1], [50, 50]), { ...line([1, 50], [50, 1]), id: "m" })).toStrictEqual([]);
  const wide: NewBoardElement = { id: "a", kind: "shape", at: [0, 0], size: [200, 80] };
  expect(findings(wide, line([150, -10], [150, 90]))).toStrictEqual(crosses);
  expect(findings(wide, line([-10, 150], [210, 150]))).toStrictEqual([]);
});

test("[BOARD-7] a bound line ignores its ends and a move can bring it across an untouched note", () => {
  const diamond: NewBoardElement = { id: "b", kind: "shape", shape: "diamond", at: [600, 0], size: [200, 200] };
  const edge = { ...arrow("b", "c"), id: "l" };
  const board = startBoard(a, diamond, sticky("c", [-600, 500]), edge);
  expect(editBoard(board, { op: "place", target: { element: "c" }, at: point(-600, 0) }).findings.shown).toStrictEqual(crosses);
  expect(editBoard(board, { op: "insert", elements: [sticky("u", [0, 600])] }).findings.shown).toStrictEqual([]);
  expect(editBoard(board, { op: "place", target: { element: "b" }, at: point(600, 1) }).findings.shown).toStrictEqual(crosses);
  expect(editBoard(board, { op: "place", target: { element: "a" }, at: point(0, 200) }).findings.shown).toStrictEqual([]);
  expect(findings(diamond, { ...diamond, id: "c", at: [0, 600] }, edge)).toStrictEqual([]);
});

test("[BOARD-7] words fit at 12, with 12 padding on each edge, 0.55 per character and 1.3 per line", () => {
  expect(words("0123456789", [90, 40])).toStrictEqual([]);
  expect(words("0123456789", [89, 40])).toStrictEqual([{ finding: "text_overflow", element: "a", size: [89, 56] }]);
  expect(words("a\n\nb", [90, 70])).toStrictEqual([{ finding: "text_overflow", element: "a", size: [90, 71] }]);
  expect(words("😀", [31, 40])).toStrictEqual([]);
  expect(words("x", [30, 39])).toStrictEqual([{ finding: "text_overflow", element: "a", size: [31, 40] }]);
  expect(words("", [1, 1])).toStrictEqual([]);
  expect(words("x".repeat(4000), [31, 1])).toStrictEqual([{ finding: "text_overflow", element: "a", size: [51, 15624] }]);
});

test("[BOARD-3] text and shape sizes grow up to 400 wide, explicit sizes and notes stay fixed", () => {
  const text = "x".repeat(20);
  const board = startBoard({ kind: "shape", id: "s", text }, { kind: "text", id: "t", text: text.repeat(2) }, { kind: "shape", id: "l", "text-size": "l", text },
    { kind: "text", id: "small", "text-size": "s", text: text.repeat(2) }, { kind: "text", id: "xl", "text-size": "xl", text }, { ...a, text: text.repeat(20) });
  const sizes = ["s", "t", "l", "small", "xl", "a"].map((id) => [boxOn(board, id)?.w, boxOn(board, id)?.h]);
  const empty = startBoard({ kind: "text", id: "empty", text: "", "text-size": "xl" });
  expect(boxOn(empty, "empty")).toStrictEqual({ x: 0, y: 0, w: 240, h: 50 });
  expect(sizes).toStrictEqual([[244, 80], [400, 52], [332, 80], [308, 50], [400, 104], [200, 200]]);
});

const GROWN: { does: string; element: NewBoardElement; size: [number, number] }[] = [
  { does: "as wide as its longest line", element: { kind: "shape", text: `a\n${"x".repeat(20)}` }, size: [244, 80] },
  { does: "only in height for many short lines", element: { kind: "shape", text: "a\nb\nc\nd" }, size: [160, 128] },
  { does: "not at all when it has a size", element: { kind: "shape", size: [100, 60], text: "x".repeat(200) }, size: [100, 60] },
  { does: "wider than 400 when no height would do", element: { kind: "shape", shape: "diamond", "text-size": "xl", text: "x".repeat(4000) }, size: [1467, 13_000] },
];

test.each(GROWN)("[BOARD-32] an element that is made with words grows $does", ({ element, size }) => {
  expect(boxOn(startBoard({ ...element, id: "e" }), "e")).toMatchObject({ w: size[0], h: size[1] });
});

const HELD: { does: string; text: string; size: [number, number]; told: [number, number] }[] = [
  { does: "wider, where no letter fits", text: "a", size: [5, 1000], told: [7, 1000] },
  { does: "no wider, where the highest holds all", text: `${"x".repeat(11)}${"\n".repeat(1280)}`, size: [66, 100], told: [66, 20_000] },
  { does: "no wider, where only lines make it high", text: "\n".repeat(3999), size: [66, 100], told: [66, 20_000] },
];

test.each(HELD)("[BOARD-7] the size that would hold the words of a text is $does", ({ text, size, told }) => {
  expect(findings({ kind: "text", id: "t", at: [0, 0], size, text })).toStrictEqual([{ finding: "text_overflow", element: "t", size: told }]);
});

const wordyOn = (board: ReturnType<typeof startBoard>, id: string): BoardSticky | BoardShape | BoardText => {
  const element = elementOn(board, id);
  if (element === undefined || !("text-size" in element)) throw new Error(`There is no ${id} with words.`);
  return element;
};

const sizesIn = (finding: BoardFinding): [number, number][] => (finding.finding === "text_overflow" ? [finding.size] : []);

test.each(["rect", "ellipse", "diamond"] as const)("[BOARD-3] [BOARD-7] [BOARD-32] a %s grows until its words have room in it, and one that is smaller says which size has", (shape) => {
  const text = "Has the customer paid for all that they ordered?";
  const board = startBoard({ kind: "shape", id: "a", shape, text });
  const grown = wordyOn(board, "a");
  const [width, height] = wordRoom(grown);
  const rows = Math.ceil(text.length / Math.floor(width / 11));

  expect(grown.size[0]).toBeLessThanOrEqual(400);
  expect(height).toBeGreaterThanOrEqual(rows * 26);
  const set = (size: [number, number]): BoardFinding[] => editBoard(board, { op: "set", target: { element: "a" }, set: { size } }).findings.shown;
  const told = set([100, 60]).flatMap(sizesIn);

  expect(told).toHaveLength(1);
  expect(told.flatMap(set)).toStrictEqual([]);
});

test("[BOARD-32] words have the room in each form that the spec gives them", () => {
  const board = startBoard(...(["rect", "ellipse", "diamond"] as const).map((shape): NewBoardElement => ({ kind: "shape", id: shape, shape, size: [100, 200] })), { kind: "sticky", id: "note", size: [100, 200] }, { kind: "text", id: "text", size: [100, 200] });

  expect(["rect", "ellipse", "diamond", "note", "text"].map((id) => wordRoom(wordyOn(board, id)))).toStrictEqual([[76, 176], [76, 128], [60, 80], [76, 176], [100, 200]]);
});

test("[BOARD-7] only the first 20 findings are shown and more counts every remaining pair once", () => {
  const elements = Array.from({ length: 25 }, (_, i) => ({ ...a, id: `s${String(i)}`, text: "x", size: [5, 5] as [number, number] }));
  const { shown, more } = editBoard(startBoard(), { op: "insert", elements }).findings;
  expect(shown).toHaveLength(20);
  expect(shown[0]).toStrictEqual({ finding: "text_overflow", element: "s0", size: [31, 40] });
  expect(shown[19]).toMatchObject({ finding: "overlap", elements: ["s0", "s19"] });
  expect(more).toBe(305);
});

test("[BOARD-7] dense stacks count touched pairs once even beyond the displayed findings", () => {
  const pile = Array.from({ length: 100 }, (_, i) => sticky(`s${String(i)}`, [i % 7, i % 11]));
  const board = startBoard(...pile, sticky("adjacent", [200, 0]), sticky("apart", [500, 500]));
  const elements = Array.from({ length: 30 }, (_, i) => `s${String(i * 3)}`);
  const result = editBoard(board, { op: "set", target: { elements }, set: { fill: "orange" } });
  expect(result.findings.shown).toHaveLength(20);
  expect(result.findings.more).toBe(30 * 70 + 435 - 20);
});

const cluster = (x: number, y: number): NewBoardElement[] => Array.from({ length: 15 }, () => ({ kind: "sticky", at: [x, y] }));

test("[BOARD-7] the spatial search separates clusters on both axes and counts only real overlaps after 20", () => {
  const elements = [...cluster(0, 0), ...cluster(190, 0), ...cluster(0, 190), ...cluster(190, 190), ...cluster(0, 380), sticky("far", [0, 2700])];
  const result = editBoard(startBoard(), { op: "insert", elements });
  expect(result.findings.more).toBe(5 * 105 + 1 - 20);
});

test("[BOARD-7] groups do not count line crossings and an attached line is checked on a move of its target", () => {
  const edge = { ...arrow("source", "sink"), id: "edge" };
  const group: NewBoardElement = { id: "g", kind: "group", holds: [sticky("top", [0, -300]), sticky("bottom", [0, 300])] };
  const board = startBoard(group, sticky("source", [-300, 0]), sticky("sink", [500, 0]), edge);
  expect(editBoard(board, { op: "set", target: { element: "edge" }, set: { text: "yes" } }).findings.shown).toStrictEqual([]);
  expect(editBoard(board, { op: "place", target: { element: "sink" }, at: point(500, 600) }).findings.shown).toStrictEqual([
    { finding: "line_crosses", line: "edge", element: "bottom" },
  ]);
});

test("[BOARD-7] x-sweep skips touching and non-overlapping boxes without comparing pairs", () => {
  const row = Array.from({ length: 10 }, (_, i) => sticky(`s${String(i)}`, [i * 200, 0]));
  const board = startBoard(...row);
  const mins = vi.spyOn(Math, "min");
  editBoard(board, { op: "set", target: { element: "s0" }, set: { fill: "blue" } });
  const calls = mins.mock.calls.length;
  vi.restoreAllMocks();
  expect(calls).toBe(2);
});
