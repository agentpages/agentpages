import { expect, test } from "vitest";
import { click, drag, editBoard, editFromCorner, hold, lieUnder, NOTE, outlinesIn, savesOf, type } from "../support/board-hands.ts";
import { inside } from "../support/opened-view.ts";
import { canvasOf, nodeOf, one, paintedIn, placeOf, pressOn, toldIn, type ViewedBoard, wheel } from "../support/whiteboard-view.ts";
import { drawFrame } from "../support/worked-in.ts";

const releaseOn = (key: string): void => {
  document.body.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
};

const barButton = (board: ViewedBoard, name: string): HTMLButtonElement => {
  const button = board.element.querySelector<HTMLButtonElement>(`.bar button.${name}`);
  if (button === null) throw new Error(`Missing ${name}`);
  return button;
};

const buttonInfo = (button: HTMLButtonElement): (string | null)[] => [
  button.className,
  button.getAttribute("aria-label"),
  button.getAttribute("aria-keyshortcuts"),
  button.querySelector("path")?.getAttribute("d") ?? null,
];

test("[WHITEBOARD-3] [BOARD-20] the toolbar exposes every tool and change button with its label, shortcut, icon, and enabled state", async () => {
  const board = await editFromCorner([NOTE]);
  const groups = [...board.element.querySelectorAll<HTMLElement>(".bar .tools")].map((group) => group.getAttribute("aria-label"));
  const buttons = [...board.element.querySelectorAll<HTMLButtonElement>(".bar button")].map(buttonInfo);
  const initial = [canvasOf(board).dataset.tool, barButton(board, "select").getAttribute("aria-pressed"), barButton(board, "undo").disabled, barButton(board, "redo").disabled, inside(board.element, ".spoken").getAttribute("aria-live")];
  barButton(board, "sticky").click();
  const switched = [canvasOf(board).dataset.tool, barButton(board, "select").getAttribute("aria-pressed"), barButton(board, "sticky").getAttribute("aria-pressed")];
  click(board, [300, 200]);
  await board.pass();
  const afterAdd = [barButton(board, "undo").disabled, barButton(board, "redo").disabled];
  barButton(board, "undo").click();
  const afterUndo = [barButton(board, "undo").disabled, barButton(board, "redo").disabled];
  barButton(board, "redo").click();
  const afterRedo = [barButton(board, "undo").disabled, barButton(board, "redo").disabled];

  expect(groups).toStrictEqual(["Tools", "Changes"]);
  expect(buttons).toStrictEqual([
    ["select", "Select", "V", "M5 3.5v12l3.2-3 2 4.5 2-.9-2-4.4h4.3z"],
    ["hand", "Move the board", "H", "M7 10V5.2a1.2 1.2 0 0 1 2.4 0V9V4a1.2 1.2 0 0 1 2.4 0v5V5.2a1.2 1.2 0 0 1 2.4 0V12c0 3-1.8 5-4.6 5-2.4 0-3.5-1.2-4.6-3.2L3.6 10.8a1.2 1.2 0 0 1 2-1.3L7 11.5"],
    ["sticky", "Note", "S", "M3.5 3.5h13v8l-5 5h-8zM16.5 11.5h-5v5"],
    ["text", "Text", "T", "M4.5 6V4.5h11V6M10 4.5v11M8 15.5h4"],
    ["rect", "Box", "R", "M3.5 5h13v10h-13z"],
    ["ellipse", "Ellipse", "O", "M16.5 10a6.5 5.5 0 1 1-13 0 6.5 5.5 0 0 1 13 0z"],
    ["diamond", "Diamond", "D", "M10 3l7 7-7 7-7-7z"],
    ["arrow", "Arrow", "A", "M4 16 16 4M8.5 4H16v7.5"],
    ["line", "Line", "L", "M4 16 16 4"],
    ["undo", "Undo", "Control+Z", "M7.5 4 4 7.5 7.5 11M4 7.5h7.5a4.25 4.25 0 0 1 0 8.5H8"],
    ["redo", "Redo", "Control+Shift+Z", "M12.5 4 16 7.5 12.5 11M16 7.5H8.5a4.25 4.25 0 0 0 0 8.5H12"],
  ]);
  expect(initial).toStrictEqual(["select", "true", true, true, "polite"]);
  expect(switched).toStrictEqual(["sticky", "false", "true"]);
  expect([afterAdd, afterUndo, afterRedo]).toStrictEqual([[false, true], [true, false], [false, true]]);
});

test("[WHITEBOARD-2] [WHITEBOARD-3] holding Space or picking the hand tool moves the board instead of elements", async () => {
  const board = await editFromCorner([NOTE]);
  pressOn("s");
  const held = pressOn(" ");
  const toolWhileSpace = canvasOf(board).dataset.tool;
  lieUnder(board, "a");
  drag(board, [[100, 100], [150, 140]]);
  const panned = placeOf(board);
  releaseOn("a");
  const stillHand = canvasOf(board).dataset.tool;
  releaseOn(" ");
  const restored = canvasOf(board).dataset.tool;
  pressOn("h");
  drag(board, [[100, 100], [120, 110]]);

  expect([held, toolWhileSpace, stillHand, restored, nodeOf(board, "a").style.margin]).toStrictEqual([true, "hand", "hand", "sticky", "0px"]);
  expect(panned).toStrictEqual([50, 40, 1]);
  expect(placeOf(board)).toStrictEqual([70, 50, 1]);
});

test("[BOARD-20] arrow keys nudge only when selected, save on arrow release or another key, and unknown keys are ignored", async () => {
  const board = await editFromCorner([NOTE]);
  const beforeIdleArrow = placeOf(board);
  pressOn("ArrowRight");
  const idle = [placeOf(board), nodeOf(board, "a").style.margin, pressOn("q"), savesOf(board)];
  lieUnder(board, "a");
  click(board, [50, 50]);
  const beforeNudgePlace = placeOf(board);
  const nudged = pressOn("ArrowRight");
  const whileHeld = [placeOf(board), nodeOf(board, "a").style.transform, savesOf(board)];
  releaseOn("a");
  await board.pass();
  const afterOtherRelease = savesOf(board);
  releaseOn("ArrowRight");
  await board.pass();
  const afterArrowRelease = [nodeOf(board, "a").style.margin, savesOf(board)];
  pressOn("ArrowDown");
  const toolHandled = pressOn("s");
  await board.pass();
  const afterFlushed = [nodeOf(board, "a").style.margin, savesOf(board), toolHandled];
  const deleted = pressOn("Delete");
  await board.pass();
  pressOn("z", { metaKey: true });
  pressOn("z", { metaKey: true, shiftKey: true });
  const redoneShiftZ = toldIn(board);
  pressOn("z", { metaKey: true });
  pressOn("y", { metaKey: true });

  expect(idle[0]).not.toStrictEqual(beforeIdleArrow);
  expect(idle.slice(1)).toStrictEqual(["0px", false, 0]);
  expect([nudged, whileHeld, afterOtherRelease]).toStrictEqual([true, [beforeNudgePlace, "translate(1px)", 0], 0]);
  expect(afterArrowRelease).toStrictEqual(["0px 0px 0px 1px", 1]);
  expect(afterFlushed).toStrictEqual(["1px 0px 0px 1px", 2, true]);
  expect([deleted, redoneShiftZ, toldIn(board)]).toStrictEqual([true, [], []]);
});

test("[WHITEBOARD-8] [BOARD-20] Escape steps out of nested groups and resets the tool, Enter edits only the first selected, and Mod+A selects top-level elements", async () => {
  const board = await editFromCorner([
    { id: "outer", kind: "group", holds: [{ id: "inner", kind: "group", holds: [one("a", "sticky", { at: [0, 0], size: [100, 100], text: "First" })] }] },
    one("b", "sticky", { at: [200, 0], size: [100, 100], text: "Second" }),
    one("c", "sticky", { at: [400, 0], size: [100, 100], text: "Third" }),
  ]);
  lieUnder(board, "a");
  click(board, [50, 50]);
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 50, clientY: 50, bubbles: true }));
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 50, clientY: 50, bubbles: true }));
  pressOn("s");
  pressOn("Escape");
  const stepOne = [canvasOf(board).dataset.tool, outlinesIn(board)];
  pressOn("Escape");
  const stepTwo = outlinesIn(board);
  pressOn("Escape");
  const stepThree = outlinesIn(board);
  pressOn("a", { metaKey: true });
  const allTop = outlinesIn(board).length;
  lieUnder(board, "b");
  click(board, [250, 50]);
  lieUnder(board, "c");
  click(board, [450, 50], { shiftKey: true });
  pressOn("Enter");
  const typedValue = board.element.querySelector<HTMLTextAreaElement>(".typing textarea")?.value;
  lieUnder(board, "c");
  click(board, [450, 50]);
  const closedByPointer = inside(board.element, ".typing").hidden;
  pressOn("BracketLeft", { metaKey: true });
  const afterBack = paintedIn(board);
  pressOn("BracketRight", { metaKey: true });
  pressOn("BracketLeft", { metaKey: true, shiftKey: true });
  const afterRear = paintedIn(board);

  expect(stepOne).toStrictEqual(["select", ["translate(0px) rotate(0deg)"]]);
  expect([stepTwo.length, stepThree.length, allTop, typedValue, closedByPointer]).toStrictEqual([1, 0, 3, "Second", true]);
  expect([afterBack, afterRear]).toStrictEqual(["a c b", "c a b"]);
});

test("[WHITEBOARD-7] [BOARD-35] keyboard edits keep the board still, wheel updates outlines, and a forbidden refusal stops typing, dragging, and selection", async () => {
  const board = await editBoard([one("a", "sticky", { at: [0, 0], size: [1000, 100], text: "Plan" })]);
  await board.pass(200);
  const initialPlace = placeOf(board);
  pressOn("a", { metaKey: true });
  for (const _ of [0, 1, 2, 3, 4]) pressOn("d", { metaKey: true });
  await board.pass();
  const afterKeyboardMove = placeOf(board);
  const outlineBefore = outlinesIn(board);
  wheel(board, { deltaX: 40, deltaY: 20 });
  const outlineAfter = outlinesIn(board);

  board.denied.set("agentpages/state/commit", "Forbidden");
  pressOn("Enter");
  type(board, "Denied");
  await board.pass(1000);
  const afterStop = [inside(board.element, ".typing").hidden, outlinesIn(board), board.element.querySelector(".bar"), canvasOf(board).dataset.tool];

  expect(afterKeyboardMove).toStrictEqual(initialPlace);
  expect(outlineAfter).not.toStrictEqual(outlineBefore);
  expect(afterStop).toStrictEqual([true, [], null, "hand"]);
});

test("[BOARD-35] a forbidden refusal cancels an in-progress drag and stops further pointer moves", async () => {
  const board = await editFromCorner([NOTE]);
  lieUnder(board, "a");
  click(board, [50, 50]);
  board.denied.set("agentpages/state/commit", "Forbidden");
  pressOn("d", { metaKey: true });
  hold(board, [[50, 50], [100, 100]]);
  const held = nodeOf(board, "a").style.transform;
  await board.pass();
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 200, clientY: 200, pointerId: 1, bubbles: true }));
  drawFrame();
  await board.pass();

  expect([held, nodeOf(board, "a").style.transform]).toStrictEqual(["translate(50px, 50px)", ""]);
});

test("[BOARD-20] [WHITEBOARD-7] Mod+A and hover are safe before the board snapshot arrives", async () => {
  const board = await editBoard([NOTE], { leaves: ["agentpages/state/list"] });
  const dummy = document.createElement("div");
  dummy.dataset.id = "x";
  document.elementFromPoint = () => dummy;
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 10, clientY: 10, buttons: 0, pointerType: "mouse", bubbles: true }));
  pressOn("a", { metaKey: true });
  const beforeLoad = outlinesIn(board);
  board.answer();
  await board.pass();

  expect([beforeLoad, toldIn(board)]).toStrictEqual([[], ["Note: Plan"]]);
});
