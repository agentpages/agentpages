import { expect, test } from "vitest";
import { inserting } from "../support/drawn-boards.ts";
import { inside } from "../support/opened-view.ts";
import { buttonIn, FAR, nodeOf, one, paintedIn, placeOf, SMALL, viewBoard, wheel } from "../support/whiteboard-view.ts";

test("[WHITEBOARD-2] what is more than a view away is hidden until it comes near", async () => {
  const board = await viewBoard([SMALL, one("b", "sticky", { at: [2000, 0] }), FAR]);
  const whole = paintedIn(board);
  buttonIn(board, "actual").click();
  const moving = paintedIn(board);
  board.timers.advance(150);
  const middle = paintedIn(board);
  wheel(board, { deltaX: -2400 });
  const left = paintedIn(board);
  wheel(board, { deltaX: 6000 });

  expect([whole, moving, middle, left, paintedIn(board)]).toStrictEqual(["a b z", "a b z", "(a) (b) (z)", "(a) b (z)", "(a) (b) z"]);
});

test("[WHITEBOARD-2] at rest the board lies on whole px and is drawn sharp", async () => {
  const board = await viewBoard([SMALL]);
  const { dataset, style } = inside(board.element, ".world");
  const isMoving = (): boolean => "moving" in dataset;
  wheel(board, { deltaX: 0.4, deltaY: -10, ctrlKey: true });
  const moving = [placeOf(board), isMoving()];
  board.timers.advance(149);
  wheel(board, { deltaX: 0, ctrlKey: true });
  board.timers.advance(149);
  const still = isMoving();
  board.timers.advance(1);

  expect([...moving, still]).toStrictEqual([[431.55, 271.03, 1.11], true, true]);
  expect([placeOf(board), isMoving(), Number(style.getPropertyValue("--px")).toFixed(2)]).toStrictEqual([[432, 271, 1.11], false, "0.90"]);
});

const labelledLine = (id: string, [from, to]: [[number, number], [number, number]]): ReturnType<typeof one> =>
  one(id, "line", { from: { x: from[0], y: from[1] }, to: { x: to[0], y: to[1] }, text: "A label that reaches past the line" });

test("[WHITEBOARD-2] a line whose label reaches past the cached edge is shown while panning before the board rests", async () => {
  const board = await viewBoard([SMALL]);
  wheel(board, { deltaX: 0 });
  await board.edit(inserting(
    labelledLine("l", [[-1450, 0], [-1450, 200]]),
    labelledLine("r", [[1650, 0], [1650, 200]]),
    labelledLine("t", [[0, -900], [200, -900]]),
    labelledLine("b", [[0, 1000], [200, 1000]]),
    labelledLine("f", [[1750, 0], [1750, 200]]),
  ));
  const atStart = paintedIn(board);
  wheel(board, { deltaX: 990 });
  const near = paintedIn(board);
  wheel(board, { deltaX: 20 });

  expect([atStart, near, paintedIn(board)]).toStrictEqual(["a l r t b (f)", "a l r t b (f)", "a (l) r t b f"]);
});

test("[WHITEBOARD-2] the dots lie on the board, 14 to 28 px apart, and new ones come between them as it grows", async () => {
  const board = await viewBoard([SMALL]);
  const dots = (): string[] => {
    const { style } = inside(board.element, '.grid[aria-hidden="true"] > .dots');
    return [style.transform, style.getPropertyValue("--fresh")];
  };
  const actual = dots();
  wheel(board, { deltaX: 393 });
  const aligned = dots();
  wheel(board, { deltaX: 7 });
  const past = dots();
  wheel(board, { deltaX: -400 });
  buttonIn(board, "in").click();
  const larger = dots();
  buttonIn(board, "in").click();

  expect([actual, aligned, past, larger, dots()]).toStrictEqual([
    ["translate(-27px, -9px) scale(1)", "0"],
    ["translate(0px, -9px) scale(1)", "0"],
    ["translate(-7px, -9px) scale(1)", "0"],
    ["translate(-38.5px, -37.5px) scale(1.5)", "0.5"],
    ["translate(-15px, -3px) scale(1)", "0"],
  ]);
});

test("[WHITEBOARD-2] the dots are painted anew only when the board rests, as large as they always are", async () => {
  const board = await viewBoard([SMALL]);
  const { dataset, style } = inside(board.element, ".dots");
  const dots = (): unknown[] => ["moving" in dataset, Number(style.getPropertyValue("--px")).toFixed(2)];
  board.timers.advance(150);
  const before = dots();
  buttonIn(board, "in").click();
  const moving = dots();
  board.timers.advance(150);

  expect([before, moving, dots()]).toStrictEqual([[false, "1.00"], [true, "1.00"], [false, "0.67"]]);
});

test("[WHITEBOARD-2] a move writes nothing to what stays in sight, nor the size that stays the same", async () => {
  const board = await viewBoard([SMALL]);
  const [size, seen] = [buttonIn(board, "actual").firstChild, new MutationObserver(() => {})];
  seen.observe(nodeOf(board, "a"), { attributes: true });
  wheel(board, { deltaX: 5 });

  expect(seen.takeRecords()).toStrictEqual([]);
  expect(buttonIn(board, "actual").firstChild).toBe(size);
});

test("[WHITEBOARD-2] a zoom touches no element until the board rests", async () => {
  const board = await viewBoard([SMALL, one("b", "sticky", { at: [2000, 0] }), FAR]);
  const seen = new MutationObserver(() => {});
  board.element.querySelectorAll("[data-id]").forEach((node) => { seen.observe(node, { attributes: true, childList: true, subtree: true }); });
  const before = placeOf(board);
  for (let step = 0; step < 20; step += 1) wheel(board, { deltaY: -20, ctrlKey: true });
  const touched = seen.takeRecords().length;
  board.timers.advance(150);

  expect(placeOf(board)).not.toStrictEqual(before);
  expect([touched, seen.takeRecords().length > 0]).toStrictEqual([0, true]);
});
