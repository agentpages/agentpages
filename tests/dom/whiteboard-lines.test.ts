import { expect, test } from "vitest";
import { click, drag, editBoard, goToCorner, hold, lieUnder, lineEnd, pressInField, pullHandle, savesOf, type } from "../support/board-hands.ts";
import { inside } from "../support/opened-view.ts";
import { canvasOf, one, pressOn, toldIn, type ViewedBoard } from "../support/whiteboard-view.ts";

const BOXES = [
  one("a", "shape", { at: [0, 0], size: [100, 100], text: "A" }),
  one("b", "shape", { at: [300, 0], size: [100, 100], text: "B" }),
  one("c", "shape", { at: [300, 300], size: [100, 100], shape: "diamond", text: "C" }),
];

const LINE = one("l", "line", { from: { element: "a" }, to: { element: "b" } });

/** Opens the boxes with the corner of the board in the corner of the view. */
const open = async (...more: Parameters<typeof editBoard>[0] & object): Promise<ViewedBoard> => {
  const board = await editBoard([...BOXES, ...more]);
  goToCorner(board);
  return board;
};

/** Opens the boxes with a line between two of them, which is selected. */
const openWithLine = async (): Promise<ViewedBoard> => {
  const board = await open(LINE);
  lieUnder(board, "l");
  click(board, [200, 50]);
  return board;
};

/** The lines as they are told, after everything that is no line. */
const linesIn = (board: ViewedBoard): string[] => toldIn(board).slice(BOXES.length);

const strokeIn = (board: ViewedBoard): string | null | undefined => canvasOf(board).querySelector(".line .stroke")?.getAttribute("d");

const marginIn = (board: ViewedBoard): string | undefined => canvasOf(board).querySelector<HTMLElement>(".line")?.style.margin;

test.each([
  ["a", "Arrow from Box: A to Box: B", "M0 0L181.6 0"],
  ["l", "Line from Box: A to Box: B", "M0 0L192 0"],
])("[WHITEBOARD-4] a line drawn with %s from one element to another is bound to both", async (...[key, told, stroke]) => {
  const board = await open();
  pressOn(key);
  drag(board, [[50, 50], [200, 80], [320, 20]]);
  await board.pass();

  expect([linesIn(board), strokeIn(board), marginIn(board), savesOf(board), canvasOf(board).dataset.tool]).toStrictEqual([[told], stroke, "50px 0px 0px 104px", 1, "select"]);
});

test("[WHITEBOARD-4] [BOARD-19] a line follows what it is bound to while a person drags that, and nothing of it is written", async () => {
  const board = await open(LINE);
  lieUnder(board, "b");
  hold(board, [[350, 50], [350, 60], [350, 250]], { altKey: true });
  const dragged = marginIn(board);
  pressOn("Escape");
  await board.pass();

  expect([dragged, marginIn(board), savesOf(board)]).toStrictEqual(["85.5521px 0px 0px 103.328px", "50px 0px 0px 104px", 0]);
});

test.each<[name: string, to: [number, number], how: PointerEventInit, told: string]>([
  ["on empty board", [200, 200], {}, "Arrow from Box: A to a point"],
  ["near an element", [295, 50], {}, "Arrow from Box: A to Box: B"],
  ["farther from it than that", [285, 50], {}, "Arrow from Box: A to a point"],
  ["in the corner of the box of a diamond", [305, 385], {}, "Arrow from Box: A to a point"],
  ["in a diamond", [350, 350], {}, "Arrow from Box: A to Diamond: C"],
  ["on an element with Alt", [350, 50], { altKey: true }, "Arrow from Box: A to a point"],
])("[WHITEBOARD-4] an end that is dropped %s", async (...[, to, how, told]) => {
  const board = await open();
  pressOn("a");
  drag(board, [[50, 50], [200, 120], to], how);

  expect(linesIn(board)).toStrictEqual([told]);
});

test("[WHITEBOARD-4] with Shift a line goes at a whole part of a turn", async () => {
  const board = await open();
  pressOn("l");
  drag(board, [[500, 500], [600, 510]], { shiftKey: true });

  expect([marginIn(board), strokeIn(board)]).toStrictEqual(["500px 0px 0px 500px", "M0 0L100 0"]);
});

test("[WHITEBOARD-4] between an element and itself there is no line", async () => {
  const board = await open();
  pressOn("a");
  drag(board, [[10, 10], [50, 50], [90, 90]]);
  await board.pass();

  expect([linesIn(board), savesOf(board)]).toStrictEqual([[], 0]);
});

test("[WHITEBOARD-4] [BOARD-20] an end is taken to another element by its handle, as one step", async () => {
  const board = await openWithLine();
  const before = [lineEnd(board, "from").style.transform, lineEnd(board, "to").style.transform];
  pullHandle(board, lineEnd(board, "to"), [[296, 50], [300, 200], [350, 350]]);
  const bound = linesIn(board);
  pressOn("z", { metaKey: true });
  pullHandle(board, lineEnd(board, "from"), [[104, 50], [150, 400]]);
  await board.pass();

  expect(before).toStrictEqual(["translate(104px, 50px)", "translate(296px, 50px)"]);
  expect([bound, linesIn(board), savesOf(board)]).toStrictEqual([["Arrow from Box: A to Diamond: C"], ["Arrow from a point to Box: B"], 3]);
});

test("[WHITEBOARD-4] an end that is taken to where the other one is stays where it was", async () => {
  const board = await openWithLine();
  pullHandle(board, lineEnd(board, "to"), [[296, 50], [50, 50]]);
  await board.pass();

  expect([linesIn(board), savesOf(board)]).toStrictEqual([["Arrow from Box: A to Box: B"], 0]);
});

test("[WHITEBOARD-4] a double click on a line types its words, in the middle of it", async () => {
  const board = await openWithLine();
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 200, clientY: 50, bubbles: true }));
  type(board, "yes");
  const place = inside(board.element, ".typing").style.transform;
  pressInField(board, "Escape");

  expect([linesIn(board), place]).toStrictEqual([["Arrow from Box: A to Box: B. yes"], "translate(200px, 50px) scale(1)"]);
});

test("[WHITEBOARD-4] a line that is being drawn is given up with Escape", async () => {
  const board = await open();
  pressOn("a");
  hold(board, [[50, 50], [200, 80], [350, 50]]);
  const drawn = linesIn(board);
  pressOn("Escape");
  await board.pass();

  expect([drawn, linesIn(board), savesOf(board)]).toStrictEqual([["Arrow from Box: A to Box: B"], [], 0]);
});
