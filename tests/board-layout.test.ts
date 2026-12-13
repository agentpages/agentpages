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
  const board = startBoard();
  editBoard(board, { op: "insert", elements: nodes, arrange: { as: "flow", direction: "down" }, at: point(0, 0) });
  const placed = positions(board);
  expect(placed[0]).toStrictEqual([0, 0]);
  expect(placed[50]).toStrictEqual([1000000, 0]);
  expect(placed[51]).toStrictEqual([500000, 180]);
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

test("[BOARD-4] a flow puts what no line leads to or from last", () => {
  expect(flow([sticky("alone"), sticky("b"), sticky("c"), arrow("b", "c")])).toStrictEqual([[560, 0], [0, 0], [280, 0]]);
});

test("[BOARD-31] a flow follows a line to what is in a group that it places", () => {
  const board = startBoard({ kind: "group", id: "g", holds: [sticky("a", [0, 0]), sticky("b", [0, 300])] }, sticky("c", [0, 900]), arrow("c", "b"), arrow("a", "b"));
  editBoard(board, { op: "place", target: { elements: ["g", "c"] }, at: point(0, 0), arrange: right });
  expect(positions(board)).toStrictEqual([[280, 0], [280, 300], [0, 150]]);
});

const LABELS = ["yes", "needs another look from legal", "when the customer has not paid within thirty days of the invoice that we sent, and did not answer", "two\nlines"];

const boxThere = (board: ReturnType<typeof startBoard>, id: string): BoardBox => {
  const box = boxOn(board, id);
  if (box === undefined) throw new Error(`There is no ${id}.`);
  return box;
};

/** The box of the words of a line as a view draws them: 14 high, at most 220 wide, with 6 at each side. */
const labelBox = (text: string, { x, y, w, h }: BoardBox): BoardBox => {
  const widths = text.split("\n").map((line) => line.length * 14 * 0.55);
  const [width, height] = [Math.min(220, Math.max(...widths)) + 12, widths.reduce((rows, one) => rows + Math.ceil(one / 220), 0) * 14 * 1.3];
  return { x: x + w / 2 - width / 2, y: y + h / 2 - height / 2, w: width, h: height };
};

const LAID = LABELS.flatMap((text) => (["right", "down"] as const).flatMap((direction) => [{ gap: 0 }, {}].map((gap) => ({ text, arrange: { as: "flow", direction, ...gap } as const }))));

test.each(LAID)("[BOARD-31] the words $text of a line have room between two boxes that hold long words, in $arrange", ({ text, arrange }) => {
  const board = startBoard();
  const long = "Check the order against what is in stock and ask the warehouse about all that is missing".repeat(3);
  editBoard(board, { op: "insert", elements: [{ kind: "shape", id: "a", text: long }, { kind: "shape", id: "b", text: long }, { ...arrow("a", "b"), id: "l", text }], arrange });
  const [a, b, line] = [boxThere(board, "a"), boxThere(board, "b"), boxThere(board, "l")];
  const label = labelBox(text, line);
  const length = ({ right: "w", down: "h" } as const)[arrange.direction];

  expect([a, b].every((box) => apart(box, label))).toBe(true);
  expect(line[length]).toBeGreaterThanOrEqual(label[length] + 2 * 26);
});

/** A box with so much more on every side. */
const grown = ({ x, y, w, h }: BoardBox, by: number): BoardBox => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by });

const BETWEEN = [arrow("a", "inner"), arrow("inner", "a")].flatMap((line) => [{ line, put: "b", beside: "a" }, { line, put: "a", beside: "b" }]);

test.each(BETWEEN.flatMap((one) => sides.map(([where]) => [one, where] as const)))("[BOARD-31] what is put beside an element leaves room for the words of a line: %j %s", ({ line, put, beside }, where) => {
  const board = startBoard(sticky("a", [0, 0]), { kind: "group", id: "b", holds: [sticky("inner", [900, 900])] }, { ...line, id: "l", text: "look again" });
  editBoard(board, { op: "place", target: { element: put }, at: { beside, side: where, gap: 10 } });
  const label = labelBox("look again", boxThere(board, "l"));

  expect([boxThere(board, "a"), boxThere(board, "inner")].every((box) => apart(grown(box, 30), label))).toBe(true);
});

test("[BOARD-31] a gap stays as it is given where no line with words is between, and where it is more than the words need", () => {
  const board = startBoard(sticky("a", [0, 0]), sticky("b"), sticky("c"), arrow("a", "b"), { ...arrow("c", "b"), text: "other" }, { ...arrow("a", "c"), text: "yes" });
  editBoard(board, { op: "place", target: { element: "c" }, at: { beside: "a", side: "below", gap: 300 } });
  editBoard(board, { op: "place", target: { element: "b" }, at: { beside: "a", side: "right", gap: 10 } });
  expect(positions(board)).toStrictEqual([[0, 0], [210, 0], [0, 500]]);
  editBoard(board, { op: "place", target: { element: "c" }, at: { beside: "a", side: "below", gap: 10 } });
  expect(positions(board)).toStrictEqual([[0, 0], [210, 0], [0, 279]]);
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
