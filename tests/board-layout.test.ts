import type { BoardArrange, BoardOp, BoardSpot, NewBoardElement } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { apart, boxOn, elementOn, point } from "./support/board.ts";
import { arrow, editBoard, positions, startBoard, sticky } from "./support/board-agent.ts";
import { refusalOf } from "./support/prose-live.ts";
import { entriesOf, readingOf, saying } from "./support/things-live.ts";

const all = { where: {} };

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

const WAYS = [
  { does: "passes a near one and then a far one", others: [[240, 0], [440, 0]], expected: [680, 0] },
  { does: "passes them though the far one was made first", others: [[440, 0], [240, 0]], expected: [680, 0] },
  { does: "touches one above and one that ends where it begins", others: [[240, -200], [40, 0]], expected: [240, 0] },
];

test.each(WAYS)("[BOARD-3] what is put beside an element $does", ({ others, expected }) => {
  const board = startBoard(sticky("a", [0, 0]), ...others.map(([x = 0, y = 0], i) => sticky(`o${String(i)}`, [x, y])), sticky("s", [0, 900]));
  editBoard(board, { op: "place", target: { element: "s" }, at: { beside: "a", side: "right" } });
  expect(positions(board).at(-1)).toStrictEqual(expected);
});

test("[BOARD-3] a member goes beside its own group by the gap", () => {
  const board = startBoard({ kind: "group", id: "g", holds: [sticky("s", [0, 0])] });
  editBoard(board, { op: "place", target: { element: "s" }, at: { beside: "g", side: "right" } });
  expect(positions(board)).toStrictEqual([[240, 0]]);
});

test("[BOARD-3] the lines of what is placed are not in its way, wherever there is room or beside an element", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [260, 0]), sticky("c", [300, 900]), arrow("b", "c"));
  editBoard(board, { op: "place", target: { element: "b" }, at: { beside: "a", side: "right" } });
  expect(positions(board)).toStrictEqual([[0, 0], [240, 0], [300, 900]]);
  editBoard(board, { op: "place", target: { elements: ["b", "c"] }, at: { free: true } });
  expect(positions(board)).toStrictEqual([[0, 0], [280, 0], [340, 900]]);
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

test("[BOARD-4] flow uses longest paths, along every line whatever its head, leaves out the one that closes a cycle, and puts each part of a diagram beside the others", () => {
  const nodes = ["a", "b", "c", "d", "e", "f"].map((id) => sticky(id));
  const edges: NewBoardElement[] = [arrow("a", "c"), arrow("a", "b"), arrow("b", "c"), arrow("c", "a"), { ...arrow("d", "e"), head: "both" }, { ...arrow("e", "f"), head: "none" }];
  expect(flow([...nodes, ...edges])).toStrictEqual([[0, 0], [280, 0], [560, 0], [0, 240], [280, 240], [560, 240]]);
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
  const nodes = Array.from({ length: 1002 }, (_, i): NewBoardElement => ({ ...sticky(`n${String(i)}`), size: [960, 100] }));
  const board = startBoard();
  editBoard(board, { op: "insert", elements: nodes, arrange: { as: "flow", direction: "down" }, at: point(0, 0) });
  const placed = positions(board);
  expect(placed[0]).toStrictEqual([0, 0]);
  expect(placed[1000]).toStrictEqual([1000000, 0]);
  expect(placed[1001]).toStrictEqual([500000, 180]);
});

type Pair = [number, number];

const isBack = (pairs: Pair[], [from, to]: Pair): boolean => {
  const reached = new Set([to]);
  for (const at of reached) pairs.filter(([start]) => start === at).forEach(([, end]) => { reached.add(end); });
  return reached.has(from);
};

/** How far to the right a flow puts each note, when the notes and the lines between them are named in an order. */
const layersIn = (pairs: Pair[], notes: number[]): Map<string, number> => {
  const lines = pairs.map(([from, to]): NewBoardElement => ({ kind: "line", from: `n${String(from)}`, to: `n${String(to)}` }));
  const board = startBoard();
  editBoard(board, { op: "insert", elements: [...notes.map((n) => sticky(`n${String(n)}`)), ...lines], arrange: right });
  return new Map([...readingOf(board).elements].flatMap(([id, element]) => (element.kind === "sticky" ? [[id, element.at[0]]] : [])));
};

const eight = fc.integer({ min: 0, max: 7 });
const pairsOf = fc.array(fc.tuple(eight, eight).filter(([from, to]) => from !== to), { maxLength: 14 });
const shuffled = fc.shuffledSubarray([0, 1, 2, 3, 4, 5, 6, 7], { minLength: 8 });

/** Lines that all lead from a lower note to a higher one, and the same in another order. */
const inTwoOrders = pairsOf
  .map((pairs) => pairs.map(([one, other]): Pair => [Math.min(one, other), Math.max(one, other)]))
  .chain((pairs) => fc.tuple(fc.constant(pairs), fc.shuffledSubarray(pairs, { minLength: pairs.length })));

/** Whether a line goes forward, or is in a cycle and need not. */
const isAsDrawn = (pairs: Pair[], [layers, pair]: [Map<string, number>, Pair]): boolean => isBack(pairs, pair) || isForward(layers, pair);

const isForward = (layers: Map<string, number>, [from, to]: Pair): boolean => Number(layers.get(`n${String(from)}`)) < Number(layers.get(`n${String(to)}`));

test("[BOARD-31] a diagram without a cycle has the same layers in whatever order it is named, and every line of it goes forward", () => {
  fc.assert(fc.property(inTwoOrders, shuffled, ([pairs, others], notes) => {
    const layers = layersIn(pairs, [0, 1, 2, 3, 4, 5, 6, 7]);
    expect(Object.fromEntries(layersIn(others, notes))).toStrictEqual(Object.fromEntries(layers));
    expect(pairs.every((pair) => isForward(layers, pair))).toBe(true);
  }), { numRuns: 200 });
});

test("[BOARD-31] of a diagram with cycles every line that is in none goes forward", () => {
  fc.assert(fc.property(pairsOf, shuffled, (pairs, notes) => {
    const layers = layersIn(pairs, notes);
    expect(pairs.filter((pair) => !isAsDrawn(pairs, [layers, pair]))).toStrictEqual([]);
  }), { numRuns: 200 });
});

test("[BOARD-31] a cycle is entered where a line leads into it, though its last step is named first", () => {
  expect(Object.fromEntries(layersIn([[2, 1], [1, 2], [0, 1]], [2, 1, 0]))).toStrictEqual({ n0: 0, n1: 280, n2: 560 });
});

test("[BOARD-31] a cycle is entered from a group that leads into it, though a line goes between two that the group holds", () => {
  const group: NewBoardElement = { kind: "group", id: "g", holds: [sticky("a", [0, 0]), sticky("b", [0, 300])] };
  const board = startBoard(sticky("last", [900, 0]), sticky("first", [900, 300]), group, arrow("last", "first"), arrow("first", "last"), arrow("a", "b"), arrow("a", "first"));
  editBoard(board, { op: "place", target: { elements: ["last", "first", "g"] }, at: point(0, 0), arrange: right });
  expect(["a", "first", "last"].map((id) => boxOn(board, id)?.x)).toStrictEqual([0, 280, 560]);
});

test("[BOARD-31] a line to what a flow does not place leaves the lines after it in the flow", () => {
  const board = startBoard(sticky("b", [0, 0]), sticky("a", [0, 300]), sticky("other", [0, 900]), arrow("a", "other"), arrow("a", "b"));
  editBoard(board, { op: "place", target: { elements: ["b", "a"] }, at: point(0, 0), arrange: right });
  expect(positions(board)).toStrictEqual([[280, 0], [0, 0], [0, 900]]);
});

test("[BOARD-31] a flow orders a layer by what follows, and what nothing follows by where it was", () => {
  const ids = ["root", "p", "q", "x", "y", "z", "s", "t", "u"];
  const lines = [["root", "p"], ["root", "q"], ["root", "x"], ["root", "y"], ["root", "z"], ["p", "s"], ["y", "s"], ["z", "s"], ["x", "t"], ["x", "u"]].map(([from = "", to = ""]) => arrow(from, to));
  const board = startBoard();
  editBoard(board, { op: "insert", elements: [...ids.map((id) => sticky(id)), ...lines], arrange: right });
  expect(["x", "q", "p", "y", "z"].map((id) => boxOn(board, id)?.y)).toStrictEqual([0, 240, 480, 720, 960]);
});

test("[BOARD-31] the words of a line that skips a layer take no room between two layers", () => {
  const long = { ...arrow("a", "c"), text: "when the customer has not paid" };
  expect(flow([sticky("a"), sticky("b"), sticky("c"), arrow("a", "b"), arrow("b", "c"), long])).toStrictEqual([[0, 0], [280, 0], [560, 0]]);
});

test("[BOARD-4] a flow puts what no line leads to or from last", () => {
  expect(flow([sticky("alone"), sticky("b"), sticky("c"), arrow("b", "c")])).toStrictEqual([[560, 0], [0, 0], [280, 0]]);
});

test("[BOARD-4] tidy goes to the place that it is given", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [0, 240]));
  editBoard(board, { op: "place", target: all, at: point(500, 60), arrange: { as: "tidy" } });
  expect(positions(board)).toStrictEqual([[500, 60], [500, 300]]);
});

test("[BOARD-4] tidy settles the upper of two in a column first, whichever was made first", () => {
  const board = startBoard(sticky("low", [0, 104]), sticky("high", [0, 0]));
  editBoard(board, { op: "place", target: all, at: { free: true }, arrange: { as: "tidy" } });
  expect(positions(board)).toStrictEqual([[0, 200], [0, 0]]);
});

test("[BOARD-31] a flow follows a line to what is in a group that it places", () => {
  const board = startBoard({ kind: "group", id: "g", holds: [sticky("a", [0, 0]), sticky("b", [0, 300])] }, sticky("c", [0, 900]), arrow("c", "b"), arrow("a", "b"));
  editBoard(board, { op: "place", target: { elements: ["g", "c"] }, at: point(0, 0), arrange: right });
  expect(positions(board)).toStrictEqual([[280, 0], [280, 300], [0, 150]]);
});

test("[BOARD-4] flow uses existing arrows between named targets and leaves their ends and unrelated elements alone", () => {
  const board = startBoard(sticky("a"), sticky("b"), sticky("c"), sticky("d"), arrow("a", "b"), arrow("b", "c"), arrow("a", "d"), { ...arrow("c", "d"), from: point(0, 0) });
  const target = { elements: ["b", "a", "d"] };
  editBoard(board, { op: "place", at: point(-300, -100), target, arrange: { as: "flow", direction: "right", gap: 0 } });
  expect(positions(board)).toStrictEqual([[-300, 20], [-100, -100], [560, 0], [-100, 140]]);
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

test("[BOARD-33] placing takes along each point end of lines placed with it, and in an arrange shifts them with the corner", () => {
  const board = startBoard(
    sticky("a", [100, 100]),
    sticky("b", [100, 400]),
    { id: "free", kind: "line", from: point(10, 20), to: point(60, 70) },
    { id: "half", kind: "line", from: point(120, 150), to: "a" },
  );
  editBoard(board, { op: "place", target: { element: "free" }, at: point(200, 300) });
  expect(elementOn(board, "free")).toMatchObject({ from: point(200, 300), to: point(250, 350) });
  editBoard(board, { op: "place", target: { elements: ["a", "b", "half"] }, at: point(500, 600), arrange: { as: "row", gap: 40 } });
  expect([boxOn(board, "a"), boxOn(board, "b")]).toStrictEqual([{ x: 500, y: 600, w: 200, h: 200 }, { x: 740, y: 600, w: 200, h: 200 }]);
  expect(elementOn(board, "half")).toMatchObject({ from: point(520, 650), to: { element: "a" } });
});

test("[BOARD-33] placing a bound line whose ends stay returns end_unfit, and placing it with an end moves the end", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b", [300, 0]), { ...arrow("a", "b"), id: "l" });
  const refused = refusalOf(board.of.model.edit(board, { ops: [{ op: "place", target: { element: "l" }, at: point(100, 100) }], files: [] }));
  expect(refused).toStrictEqual({ error: "InvalidParams", code: "end_unfit", opIndex: 0, message: saying(/l is a line from a to b/u) });
  editBoard(board, { op: "place", target: { elements: ["a", "l"] }, at: point(50, 60) });
  expect(boxOn(board, "a")).toMatchObject({ x: 50, y: 60 });
});
