import type { BoardArrange, BoardBox, BoardOp, BoardSpot, NewBoardElement } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { boxOn, point } from "./support/board.ts";
import { arrow, editBoard, startBoard, sticky } from "./support/board-agent.ts";
import { entriesOf, readingOf } from "./support/deck-live.ts";

const all = { where: {} };

const positions = (board: ReturnType<typeof startBoard>): number[][] => {
  const current = readingOf(board);
  return [...current.elements.values()].flatMap((element) => "at" in element ? [element.at] : []);
};

test("[BOARD-3] implicit free placement and copies go 80 right of the content and align to its top", () => {
  const board = startBoard(sticky("a", [-500, 200]), sticky("b", [100, -30]), sticky("c"));
  expect(boxOn(board, "c")).toStrictEqual({ x: 380, y: -30, w: 200, h: 200 });
  const { text } = editBoard(board, { op: "copy", target: { element: "a" } });
  expect(text).toMatch(/^@\w{5} \w{8} sticky 660,-30 200x200 yellow$/u);
  editBoard(board, { op: "place", target: { elements: ["a", "b"] }, at: { free: true } });
  expect(positions(board)).toStrictEqual([[940, 200], [1540, -30], [380, -30], [660, -30]]);
});

const sides: [Extract<BoardSpot, { beside: string }>["side"], number[]][] = [
  ["right", [250, 80]], ["left", [-190, 80]], ["below", [30, 260]], ["above", [30, -100]],
];

test.each(sides)("[BOARD-3] put a shape %s of a note, centred with a gap of 40", (side, expected) => {
  const board = startBoard(sticky("a", [10, 20]), { kind: "shape", id: "b" });
  const { text } = editBoard(board, { op: "place", target: { element: "b" }, at: { beside: "a", side } });
  expect(positions(board)).toStrictEqual([[10, 20], expected]);
  expect(text).toContain(`shape ${expected.join(",")} 160x80`);
});

test("[BOARD-3] beside passes obstacles in distance order, permits touching edges, and ignores off-axis boxes", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [-360, 0]), sticky("c", [-120, 0]), sticky("d", [-500, 200]), sticky("e", [-760, 0]));
  const result = editBoard(board, { op: "insert", elements: [sticky("s")], at: { beside: "a", side: "left", gap: 0 } });
  expect(boxOn(board, "s")).toStrictEqual({ x: -560, y: 0, w: 200, h: 200 });
  expect(result.findings.shown).toStrictEqual([]);
});

test("[BOARD-3] [WHITEBOARD-10] a grid of notes below an anchor clears the entire block", () => {
  const board = startBoard(sticky("anchor", [0, 0]), sticky("block", [450, 300]));
  const elements = Array.from({ length: 5 }, (_, i) => sticky(`n${String(i)}`));
  editBoard(board, { op: "insert", elements, arrange: { as: "grid", columns: 4 }, at: { beside: "anchor", side: "below" } });
  expect(positions(board).slice(2)).toStrictEqual([[-360, 540], [-120, 540], [120, 540], [360, 540], [-360, 780]]);
});

const mixed: NewBoardElement[] = [sticky("a"), { kind: "shape", id: "b" }, { kind: "text", id: "c" }];

const arrangements: [BoardArrange, number[][]][] = [
  [{ as: "row" }, [[0, 0], [240, 60], [440, 75]]],
  [{ as: "column", gap: 0 }, [[20, 0], [40, 200], [0, 280]]],
  [{ as: "grid" }, [[20, 0], [320, 60], [0, 315]]],
  [{ as: "grid", columns: 1, gap: 10 }, [[20, 0], [40, 270], [0, 495]]],
];

test.each(arrangements)("[BOARD-4] %j centres elements in order and uses the largest grid cell", (arrange, expected) => {
  const board = startBoard();
  editBoard(board, { op: "insert", elements: mixed, arrange });
  expect(positions(board)).toStrictEqual(expected);
});

test("[BOARD-4] row respects the order named and moves a group and a pen by at alone", () => {
  const board = startBoard({ id: "g", kind: "group", holds: [sticky("a", [5, 5]), sticky("b", [5, 260])] }, { kind: "pen", id: "p", points: "5,8 30,15" });
  const before = entriesOf(board, "elements");
  const result = editBoard(board, { op: "place", target: { elements: ["p", "g", "b"] }, at: point(-100, -50), arrange: { as: "row", gap: 5 } });
  expect(entriesOf(board, "elements")).toStrictEqual({ ...before, "p/at": [-105, 162], "a/at": [-65, -50], "b/at": [-65, 205] });
  expect(result.text.split("\n")).toHaveLength(4);
});

test("[BOARD-4] tidy resolves both axes, snaps to eight and leaves already spaced boxes near their places", () => {
  const board = startBoard(sticky("b", [188, 1]), sticky("a", [3, 2]), sticky("c", [1, 180]), sticky("d", [-53, -440]));
  editBoard(board, { op: "place", target: all, at: { free: true }, arrange: { as: "tidy" } });
  expect(positions(board)).toStrictEqual([[200, 0], [0, -16], [0, 184], [-56, -440]]);
});

const flow = (elements: NewBoardElement[], arrange: BoardArrange = right): number[][] => {
  const board = startBoard();
  editBoard(board, { op: "insert", elements, arrange });
  return positions(board);
};

const right: BoardArrange = { as: "flow" };

test("[BOARD-4] flow uses longest paths, ignores back edges and headless lines and puts unconnected elements last", () => {
  const nodes = ["a", "b", "c", "d", "e", "f"].map((id) => sticky(id));
  const edges: NewBoardElement[] = [arrow("a", "c"), arrow("a", "b"), arrow("b", "c"), arrow("c", "a"), { ...arrow("d", "e"), head: "both" }, { ...arrow("e", "f"), head: "none" }];
  expect(flow([...nodes, ...edges])).toStrictEqual([[0, 0], [280, 0], [560, 120], [0, 240], [280, 240], [840, 120]]);
});

test("[BOARD-4] flow orders neighbours down and back up and centres unequal layers", () => {
  const elements = [...["a", "b", "c", "d", "e"].map((id) => sticky(id)), arrow("a", "d"), arrow("b", "c"), arrow("a", "e"), arrow("b", "e")];
  expect(flow(elements, { as: "flow", direction: "down", gap: 15 })).toStrictEqual([[120, 0], [360, 0], [480, 215], [0, 215], [240, 215]]);
});

test("[BOARD-4] flow handles 300 nodes in a chain and a wide layer without losing an island", () => {
  const nodes = Array.from({ length: 300 }, (_, i) => sticky(`n${String(i)}`));
  const chain = nodes.slice(1).map((_, i) => arrow(`n${String(i)}`, `n${String(i + 1)}`));
  expect(flow([...nodes, ...chain])).toStrictEqual(nodes.map((_, i) => [i * 280, 0]));
  const fan = nodes.slice(1).map((_, i) => arrow("n0", `n${String(i + 1)}`));
  expect(flow([...nodes, ...fan])).toStrictEqual([[0, 35760], ...fan.map((_, i) => [280, i * 240])]);
});

const apart = (a: BoardBox, b: BoardBox): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

const position = fc.tuple(fc.integer({ min: -350, max: 350 }), fc.integer({ min: -350, max: 350 }));
const side = fc.integer({ min: 1, max: 500 });
const sets = fc.array(fc.record({ at: position, size: fc.tuple(side, side) }), { minLength: 2, maxLength: 15 });

const layoutOps: BoardOp[] = (["row", "column", "grid", "flow", "tidy"] as const).map((as) => ({ op: "place", target: all, at: { free: true }, arrange: { as } }));

test("[BOARD-4] 200 sets of unequal boxes do not overlap in any arrangement", () => {
  fc.assert(fc.property(sets, (boxes) => {
    const board = startBoard(...boxes.map((box, i) => ({ ...sticky(`s${String(i)}`), ...box })), arrow("s0", "s1"));
    const start = board.parts.slice();
    for (const op of layoutOps) {
      board.parts = start.slice();
      editBoard(board, op);
      const notes = [...readingOf(board).elements.values()].filter((e) => e.kind === "sticky").map(({ at: [x, y], size: [w, h] }) => ({ x, y, w, h }));
      expect(notes).toHaveLength(boxes.length);
      expect(notes.every((one, i) => notes.slice(i + 1).every((two) => apart(one, two)))).toBe(true);
    }
  }), { numRuns: 200 });
});

test("[BOARD-4] a flow layer uses the last legal coordinate and continues on another layer", () => {
  const nodes = Array.from({ length: 52 }, (_, i): NewBoardElement => ({ ...sticky(`n${String(i)}`), size: [19960, 100] }));
  const placed = flow(nodes, { as: "flow", direction: "down" });
  expect(placed[0]).toStrictEqual([0, 0]);
  expect(placed[50]).toStrictEqual([1000000, 0]);
  expect(placed[51]).toStrictEqual([500000, 180]);
});

test("[BOARD-4] flow uses existing arrows between named targets and leaves their ends and unrelated elements alone", () => {
  const board = startBoard(sticky("a"), sticky("b"), sticky("c"), sticky("d"), arrow("a", "b"), arrow("b", "c"), arrow("a", "d"), { ...arrow("c", "d"), from: point(0, 0) });
  const target = { elements: ["b", "a", "d"] };
  editBoard(board, { op: "place", at: point(-300, -100), target, arrange: { as: "flow", direction: "right", gap: 0 } });
  expect(positions(board)).toStrictEqual([[-300, -100], [100, -100], [560, 0], [-100, -100]]);
});

test("[BOARD-3] several implicit places align unlike kinds to the top including when no element has an id", () => {
  const board = startBoard({ kind: "shape" }, { kind: "sticky" }, { kind: "text" });
  expect(positions(board)).toStrictEqual([[0, 0], [240, 0], [520, 0]]);
  expect(editBoard(board, { op: "insert", elements: [sticky("d"), sticky("e")], arrange: { as: "tidy" } }).findings.shown).toStrictEqual([]);
  expect(positions(board).slice(-2)).toStrictEqual([[840, 0], [840, 200]]);
});

test("[BOARD-4] the upward pass orders by the mean of the places of all successors", () => {
  const nodes = ["a", "b", "c", "d", "e"].map((id) => sticky(id));
  const edges = [arrow("a", "d"), arrow("b", "d"), arrow("a", "e"), arrow("c", "e")];
  const positionsOf = flow([...nodes, ...edges]);
  expect(positionsOf).toStrictEqual([[0, 240], [0, 0], [0, 480], [280, 120], [280, 360]]);
});
