import { type Board, boxAround, type BoardElement, type BoardEnd, boxesOf, boxOf, lineEnds, pointsOf, scaled, strokeThrough } from "@agentpages/board";
import type { BoardPoint } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { boardWith, boxOn, element, point, shapeAt } from "./support/board.ts";
import { readingOf } from "./support/things-live.ts";

/** Two shapes of one form, the second 400 to the right of the first and some way down, and a board to read them from. */
const endsBetween = (shape: string, down: number): [BoardPoint, BoardPoint] | undefined => {
  const board = readingOf(boardWith(element("a", "shape", { shape, size: [100, 60] }), element("b", "shape", { shape, at: [400, down], size: [100, 60] })));
  return lineEnds({ id: "l", from: { element: "a" }, to: { element: "b" } }, board);
};

const near = ({ x, y }: BoardPoint): unknown => ({ x: expect.closeTo(x, 6) as unknown, y: expect.closeTo(y, 6) as unknown });

test.each(["rect", "ellipse", "diamond"])("[BOARD-19] a level line between two of %s stops 4 before the outline of each", (shape) => {
  expect(endsBetween(shape, 0)).toStrictEqual([point(104, 30), point(396, 30)].map(near));
});

/** How far along a way of 400 right and 300 down, of length 500, each outline is left: 1 / max(8, 10), 1 / hypot(8, 10) and 1 / (8 + 10). */
const LEFT: [string, number][] = [["rect", 1 / 10], ["ellipse", 1 / Math.hypot(8, 10)], ["diamond", 1 / 18]];

test.each(LEFT)("[BOARD-19] a slanted line leaves the outline of a %s where the way to the other centre does", (shape, left) => {
  const share = left + 4 / 500;

  expect(endsBetween(shape, 300)).toStrictEqual([point(50 + 400 * share, 30 + 300 * share), point(450 - 400 * share, 330 - 300 * share)].map(near));
});

const BOXED: Record<string, object> = { sticky: {}, text: {}, picture: { file: "f1" } };

test.each(Object.entries(BOXED))("[BOARD-12] a line can be bound to a %s, and stops at its box", (kind, set) => {
  const board = readingOf(boardWith(element("a", kind, { ...set, size: [100, 60] })));

  expect(lineEnds({ id: "l", from: { element: "a" }, to: { x: 50, y: 230 } }, board)).toStrictEqual([point(50, 64), point(50, 230)].map(near));
});


const between = (from: BoardEnd, to: BoardEnd): unknown => lineEnds({ id: "l", from, to }, readingOf(boardWith()));

test("[BOARD-19] a line between two points goes all the way, and one to where it starts has no length", () => {
  expect(between(point(1, 2), point(-30, 40))).toStrictEqual([point(1, 2), point(-30, 40)]);
  expect(between(point(1, 2), point(1, 2))).toStrictEqual([point(1, 2), point(1, 2)]);
  expect(between(point(1, 2), { element: "none" })).toBeUndefined();
});

test("[BOARD-19] a line between two elements with no room between them has no length", () => {
  const overlapping = boardWith(shapeAt("a", [0, 0]), shapeAt("b", [50, 0]), shapeAt("c", [0, 0]), element("l", "line", { from: { element: "a" }, to: { element: "b" } }), element("m", "line", { from: { element: "a" }, to: { element: "c" } }));

  expect(["l", "m"].map((id) => boxOn(overlapping, id))).toStrictEqual([{ x: 75, y: 30, w: 0, h: 0 }, { x: 50, y: 30, w: 0, h: 0 }]);
});

type Line = [id: string, from: string, to: string, text?: string];

/** A board of two shapes, 400 apart to the right or downwards, with lines between them, and where each line goes. */
const sideBySide = (down: boolean, ...lines: Line[]): Record<string, [BoardPoint, BoardPoint] | undefined> => {
  const ends = lines.map(([id, from, to, text = ""]) => element(id, "line", { from: { element: from }, to: { element: to }, text }));
  const board = readingOf(boardWith(shapeAt("a", [0, 0]), shapeAt("b", down ? [0, 400] : [400, 0]), ...ends));
  return Object.fromEntries([...board.elements.values()].flatMap((one) => (one.kind === "line" ? [[one.id, lineEnds(one, board)]] : [])));
};

test("[BOARD-19] lines between the same two elements lie beside each other by their ids, whichever way they go and in whatever order they were made", () => {
  const drawn = { l: [point(104, 14), point(396, 14)], m: [point(396, 30), point(104, 30)], n: [point(104, 46), point(396, 46)] };

  expect(sideBySide(false, ["l", "a", "b"], ["m", "b", "a"], ["n", "a", "b"])).toStrictEqual(drawn);
  expect(sideBySide(false, ["n", "a", "b"], ["m", "b", "a"], ["l", "a", "b"])).toStrictEqual(drawn);
  expect(sideBySide(false, ["m", "a", "b"])).toStrictEqual({ m: [point(104, 30), point(396, 30)] });
});

const startIn = (board: Board, id: string): BoardPoint => lineEnds({ id, from: { element: "a" }, to: { element: "b" } }, board)?.[0] ?? point(0, 0);

test("[BOARD-19] lines beside each other keep to the smaller of the elements", () => {
  const ends = ["l", "m"].map((id) => element(id, "line", { from: { element: "a" }, to: { element: "b" }, text: "needs changes" }));
  const board = readingOf(boardWith(shapeAt("a", [0, 0]), element("b", "shape", { at: [-450, 400], size: [1000, 60] }), ...ends));
  const [l, m] = ["l", "m"].map((id) => startIn(board, id));

  expect(Math.abs(Number(l?.x) - Number(m?.x))).toBeCloseTo(75, 6);
});

test("[BOARD-19] lines beside each other leave their words room, up to what the elements have", () => {
  const apart = ({ l, m }: ReturnType<typeof sideBySide>, axis: "x" | "y"): number => Math.abs(Number(l?.[0][axis]) - Number(m?.[0][axis]));

  expect(apart(sideBySide(false, ["l", "a", "b", "approved"], ["m", "b", "a", "needs changes"]), "y")).toBeCloseTo(23, 6);
  expect(apart(sideBySide(true, ["l", "a", "b", "yes"], ["m", "b", "a", "no"]), "x")).toBeCloseTo((36 + 28) / 2 + 4, 6);
  expect(apart(sideBySide(true, ["l", "a", "b", "approved"], ["m", "b", "a", "needs changes"]), "x")).toBeCloseTo(75, 6);
});

/** Half of each side of a shape, and how a point is on its outline: 1 of it. */
const OUTLINES: [string, (across: number, down: number) => number][] = [["rect", Math.max], ["ellipse", Math.hypot], ["diamond", (across, down) => across + down]];

test.each(OUTLINES)("[BOARD-19] slanted lines beside each other begin at the outline of a %s", (shape, outline) => {
  const [a, b] = [{ shape, size: [100, 60] }, { shape, at: [300, 200], size: [100, 60] }];
  const tied = ["l", "m"].map((id) => element(id, "line", { from: { element: "a" }, to: { element: "b" } }));
  const board = readingOf(boardWith(element("a", "shape", a), element("b", "shape", b), ...tied));
  const way = { x: 300 / Math.hypot(300, 200), y: 200 / Math.hypot(300, 200) };
  const starts = ["l", "m"].map((id) => startIn(board, id));

  for (const { x, y } of starts) expect(outline(Math.abs(x - 4 * way.x - 50) / 50, Math.abs(y - 4 * way.y - 30) / 30)).toBeCloseTo(1, 6);
  expect(Math.abs((Number(starts[0]?.x) - Number(starts[1]?.x)) * way.y - (Number(starts[0]?.y) - Number(starts[1]?.y)) * way.x)).toBeCloseTo(16, 6);
});

test("[BOARD-9] [BOARD-10] the box of a group is that of all it holds, whatever stands in what, and one that holds nothing has none", () => {
  const inner = element("h", "group", { holds: [shapeAt("b", [300, -40]), element("e", "group")] });
  const board = boardWith(element("g", "group", { holds: [shapeAt("a", [-10, 0]), inner, element("p", "pen", { at: [0, 500], points: "5,5 -20,10" })] }));

  expect(Object.fromEntries(boxesOf(readingOf(board)))).toStrictEqual({
    a: { x: -10, y: 0, w: 100, h: 60 },
    b: { x: 300, y: -40, w: 100, h: 60 },
    h: { x: 300, y: -40, w: 100, h: 60 },
    p: { x: -15, y: 505, w: 20, h: 10 },
    g: { x: -15, y: -40, w: 415, h: 555 },
  });
  expect(boxAround([])).toBeUndefined();
});

const coordinates = fc.integer({ min: -1_000_000, max: 1_000_000 });

const strokes = fc.array(fc.record({ x: coordinates, y: coordinates }, { noNullPrototype: true }), { minLength: 1, maxLength: 30 });

test("[BOARD-13] a stroke through some points goes through them, from the top left corner of its box", () => {
  fc.assert(
    fc.property(strokes, (points) => {
      const { at, points: steps } = strokeThrough(points);

      expect(pointsOf({ at, points: steps })).toStrictEqual(points);
      expect(at).toStrictEqual([Math.min(...points.map(({ x }) => x)), Math.min(...points.map(({ y }) => y))]);
    }),
  );
});

test("[BOARD-13] a stroke is of whole numbers, within the board", () => {
  expect(strokeThrough([point(0.4, -0.4), point(2.6, 2e6), point(-2e6, 0)])).toStrictEqual({ at: [-1_000_000, 0], points: "1000000,0 3,1000000 -1000003,-1000000" });
});

const scaling = { from: { x: 0, y: 0, w: 100, h: 50 }, to: { x: 10, y: -20, w: 200, h: 25 } };

/** The last of some elements, as their board has it. */
const only = (...made: object[]): BoardElement => {
  const last = [...readingOf(boardWith(...made)).elements.values()].at(-1);
  if (last === undefined) throw new Error("There is no element.");
  return last;
};

test("[BOARD-10] an element is scaled with the box it is in, to whole numbers", () => {
  const free = only(element("l", "line", { from: { x: 100, y: 50 }, to: { x: 25, y: 10 } }));
  const tied = only(shapeAt("a", [0, 0]), element("l", "line", { from: { element: "a" }, to: { x: 25, y: 10 } }));

  expect(scaled(only(element("a", "sticky", { at: [50, 10], size: [25, 33] })), scaling)).toStrictEqual({ at: [110, -15], size: [50, 17] });
  expect(scaled(only(element("p", "pen", { at: [0, 0], points: "10,10 90,40" })), scaling)).toStrictEqual({ at: [30, -15], points: "0,0 180,20" });
  expect(scaled(free, scaling)).toStrictEqual({ from: { x: 210, y: 5 }, to: { x: 60, y: -15 } });
  expect(scaled(tied, scaling)).toStrictEqual({ from: { element: "a" }, to: { x: 60, y: -15 } });
  expect(scaled(only(element("g", "group")), scaling)).toStrictEqual({});
});

test("[BOARD-10] what is scaled stays within what a side may be, and a box of no width keeps widths", () => {
  const sticky = only(element("a", "sticky", { at: [0, 0], size: [10, 15_000] }));
  const to = { x: 0, y: 0, w: 1, h: 1000 };

  expect(scaled(sticky, { from: { x: 0, y: 0, w: 100, h: 100 }, to })).toStrictEqual({ at: [0, 0], size: [1, 20_000] });
  expect(scaled(sticky, { from: { x: 0, y: 0, w: 0, h: 1000 }, to })).toStrictEqual({ at: [0, 0], size: [10, 15_000] });
  expect(scaled(only(element("a", "sticky", { at: [150, 250], size: [50, 50] })), { from: { x: 100, y: 200, w: 100, h: 100 }, to: { x: 0, y: 0, w: 200, h: 200 } })).toStrictEqual({ at: [100, 100], size: [100, 100] });
});

test("[BOARD-12] [BOARD-19] boxOf is undefined for a group, point-ended and distinct pairs do not bundle, and non-square diamonds separate diagonally", () => {
  const board = readingOf(boardWith(
    element("g", "group"),
    shapeAt("a", [0, 0]),
    shapeAt("bc", [300, 0]),
    shapeAt("ab", [0, 300]),
    shapeAt("c", [300, 300]),
    element("p1", "line", { from: { x: 0, y: 500 }, to: { element: "a" } }),
    element("p2", "line", { from: { x: 0, y: 500 }, to: { element: "a" } }),
    element("l1", "line", { from: { element: "a" }, to: { element: "bc" } }),
    element("l2", "line", { from: { element: "ab" }, to: { element: "c" } }),
    element("d1", "shape", { shape: "diamond", at: [0, 800], size: [200, 80] }),
    element("d2", "shape", { shape: "diamond", at: [300, 1100], size: [200, 80] }),
    element("b1", "line", { from: { element: "d1" }, to: { element: "d2" } }),
    element("b2", "line", { from: { element: "d1" }, to: { element: "d2" } }),
  ));

  expect(boxOf({ id: "g", kind: "group" }, board)).toBeUndefined();
  expect(board.bundleOf("p1")).toStrictEqual([]);
  expect(board.bundleOf("l1").map(({ id }) => id)).toStrictEqual(["l1"]);
  expect(board.bundleOf("l2").map(({ id }) => id)).toStrictEqual(["l2"]);
  const [e1, e2] = [lineEnds({ id: "b1", from: { element: "d1" }, to: { element: "d2" } }, board), lineEnds({ id: "b2", from: { element: "d1" }, to: { element: "d2" } }, board)];
  expect(e1).not.toStrictEqual(e2);
});
