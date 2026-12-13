import { boxAround, type BoardElement, type BoardEnd, boxesOf, lineEnds, pointsOf, scaled, strokeThrough } from "@agentpages/board";
import type { BoardPoint } from "@agentpages/protocol";
import * as fc from "fast-check";
import { expect, test } from "vitest";
import { boardWith, boxOn, element, point, shapeAt } from "./support/board.ts";
import { readingOf } from "./support/deck-live.ts";

/** Two shapes of one form, the second 400 to the right of the first and some way down, and a board to read them from. */
const endsBetween = (shape: string, down: number): [BoardPoint, BoardPoint] | undefined => {
  const { elements } = readingOf(boardWith(element("a", "shape", { shape, size: [100, 60] }), element("b", "shape", { shape, at: [400, down], size: [100, 60] })));
  return lineEnds({ from: { element: "a" }, to: { element: "b" } }, (id) => elements.get(id));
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
  const { elements } = readingOf(boardWith(element("a", kind, { ...set, size: [100, 60] })));

  expect(lineEnds({ from: { element: "a" }, to: { x: 50, y: 230 } }, (id) => elements.get(id))).toStrictEqual([point(50, 64), point(50, 230)].map(near));
});

const none = (): BoardElement | undefined => undefined;

const between = (from: BoardEnd, to: BoardEnd): unknown => lineEnds({ from, to }, none);

test("[BOARD-19] a line between two points goes all the way, and one to where it starts has no length", () => {
  expect(between(point(1, 2), point(-30, 40))).toStrictEqual([point(1, 2), point(-30, 40)]);
  expect(between(point(1, 2), point(1, 2))).toStrictEqual([point(1, 2), point(1, 2)]);
  expect(between(point(1, 2), { element: "none" })).toBeUndefined();
});

test("[BOARD-19] a line between two elements with no room between them has no length", () => {
  const overlapping = boardWith(shapeAt("a", [0, 0]), shapeAt("b", [50, 0]), shapeAt("c", [0, 0]), element("l", "line", { from: { element: "a" }, to: { element: "b" } }), element("m", "line", { from: { element: "a" }, to: { element: "c" } }));

  expect(["l", "m"].map((id) => boxOn(overlapping, id))).toStrictEqual([{ x: 75, y: 30, w: 0, h: 0 }, { x: 50, y: 30, w: 0, h: 0 }]);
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
});
