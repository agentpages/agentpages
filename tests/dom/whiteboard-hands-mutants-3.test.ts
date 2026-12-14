import { expect, test } from "vitest";
import { click, drag, editFromCorner, gripOf, hold, letGo, lieUnder, LINE, lineEnd, NOTE, outlinesIn, pullHandle, savesOf } from "../support/board-hands.ts";
import { canvasOf, nodeOf, one, pressOn, toldIn, type ViewedBoard } from "../support/whiteboard-view.ts";

const hoverIn = (board: ViewedBoard): HTMLElement | null => board.element.querySelector(".hover:not([hidden])");
const marqueeIn = (board: ViewedBoard): HTMLElement | null => board.element.querySelector(".marquee:not([hidden])");

test("[WHITEBOARD-7] hover outlines appear only for unpressed mouse movement and clear on pointerleave", async () => {
  const board = await editFromCorner([NOTE]);
  lieUnder(board, "a");
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 50, clientY: 50, buttons: 1, pointerType: "mouse", bubbles: true }));
  const pressed = hoverIn(board);
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 50, clientY: 50, buttons: 0, pointerType: "touch", bubbles: true }));
  const touched = hoverIn(board);
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 50, clientY: 50, buttons: 0, pointerType: "mouse", bubbles: true }));
  const hovered = hoverIn(board) !== null;
  canvasOf(board).dispatchEvent(new PointerEvent("pointerleave", { bubbles: true }));

  expect([pressed, touched, hovered, hoverIn(board)]).toStrictEqual([null, null, true, null]);
});

test("[BOARD-38] pointer selection handles press, Shift toggle, Shift drag, and empty clicks", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [0, 0], size: [100, 100], text: "A" }),
    one("b", "sticky", { at: [200, 0], size: [100, 100], text: "B" }),
  ]);
  lieUnder(board, "a");
  hold(board, [[50, 50]]);
  const onDown = outlinesIn(board).length;
  letGo(board, [50, 50]);
  lieUnder(board);
  click(board, [500, 500], { shiftKey: true });
  const afterShiftEmpty = outlinesIn(board).length;
  lieUnder(board, "b");
  click(board, [250, 50], { shiftKey: true });
  const afterShiftAdd = outlinesIn(board).length;
  hold(board, [[250, 50]]);
  const heldKeepsBoth = outlinesIn(board).length;
  letGo(board, [250, 50]);
  const clickBAlone = outlinesIn(board).length;
  lieUnder(board, "a");
  hold(board, [[50, 50], [60, 50], [80, 50]], { shiftKey: true });
  const shiftDraggedBoth = outlinesIn(board).length;
  letGo(board, [80, 50]);
  click(board, [80, 50]);
  hold(board, [[80, 50], [90, 50], [100, 50]], { shiftKey: true });
  const shiftDragAlreadyHeld = outlinesIn(board).length;
  letGo(board, [100, 50]);
  lieUnder(board);
  click(board, [500, 500]);

  expect([onDown, afterShiftEmpty, afterShiftAdd, heldKeepsBoth, clickBAlone, shiftDraggedBoth, shiftDragAlreadyHeld, outlinesIn(board).length]).toStrictEqual([1, 1, 2, 2, 1, 2, 1, 0]);
});

test("[BOARD-38] marquee framing shows its box, skips empty groups, replaces selection without Shift, and adds with Shift", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [50, 50], size: [100, 100], text: "A" }),
    one("c", "sticky", { at: [400, 50], size: [100, 100], text: "C" }),
    { id: "empty", kind: "group", holds: [] },
  ]);
  lieUnder(board, "c");
  click(board, [450, 80]);
  lieUnder(board);
  hold(board, [[10, 10], [20, 20], [200, 200]]);
  const box = marqueeIn(board);
  const frameShown = [box?.style.width, box?.style.height, box?.style.transform];
  letGo(board, [200, 200]);
  const replaced = outlinesIn(board);
  drag(board, [[380, 10], [390, 20], [520, 200]], { shiftKey: true });

  expect(frameShown).toStrictEqual(["190px", "190px", "translate(10px, 10px) rotate(0deg)"]);
  expect([replaced, outlinesIn(board).length]).toStrictEqual([["translate(50px, 50px) rotate(0deg)"], 2]);
});

test("[BOARD-38] [WHITEBOARD-9] framing and Alt-copying inside a group stay within that group", async () => {
  const board = await editFromCorner([
    one("out", "sticky", { at: [0, 0], size: [80, 80], text: "Out" }),
    { id: "inner", kind: "group", holds: [one("x", "sticky", { at: [100, 0], size: [80, 80], text: "X" }), one("y", "sticky", { at: [200, 0], size: [80, 80], text: "Y" })] },
  ]);
  lieUnder(board, "x");
  click(board, [140, 40]);
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 140, clientY: 40, bubbles: true }));
  lieUnder(board);
  drag(board, [[10, 10], [50, 50], [290, 90]]);
  const innerFramed = outlinesIn(board).length;
  lieUnder(board, "x");
  click(board, [140, 40]);
  drag(board, [[140, 40], [150, 40], [140, 140]], { altKey: true });
  await board.pass();
  pressOn("Escape");
  const innerGroupAfterCopy = outlinesIn(board);

  expect(innerFramed).toBe(2);
  expect(innerGroupAfterCopy).toStrictEqual(["translate(100px) rotate(0deg)"]);
  expect(toldIn(board).length).toBe(5);
});

test("[BOARD-20] [WHITEBOARD-4] non-primary or secondary button drags are ignored on canvas, resize handles, turn handle, and line ends", async () => {
  const pair = [one("a", "sticky", { size: [100, 100], at: [0, 0], text: "A" }), one("b", "sticky", { size: [100, 100], at: [300, 0], text: "B" }), LINE];
  const board = await editFromCorner(pair);
  lieUnder(board, "a");
  drag(board, [[50, 50], [80, 80]], { button: 2 });
  drag(board, [[50, 50], [80, 80]], { isPrimary: false });
  const beforeSelect = outlinesIn(board).length;
  click(board, [50, 50]);
  const se = gripOf(board, "se");
  lieUnder(board);
  pullHandle(board, se, [[100, 100], [120, 120], [150, 150]], { button: 2 });
  pullHandle(board, se, [[100, 100], [120, 120], [150, 150]], { isPrimary: false });
  pullHandle(board, gripOf(board, "turn"), [[50, -20], [70, 0], [100, 20]]);

  const end = lineEnd(board, "to");
  let hiddenEndBubbled = false;
  const onHidden = (): void => { hiddenEndBubbled = true; };
  canvasOf(board).addEventListener("pointerdown", onHidden);
  end.dispatchEvent(new PointerEvent("pointerdown", { clientX: 300, clientY: 50, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  canvasOf(board).removeEventListener("pointerdown", onHidden);
  letGo(board, [300, 50]);

  lieUnder(board, "l");
  click(board, [200, 50]);
  pullHandle(board, end, [[300, 50], [250, 100], [200, 200]], { button: 2 });
  pullHandle(board, end, [[300, 50], [250, 100], [200, 200]], { isPrimary: false });
  let canvasSawPull = false;
  const onDown = (): void => { canvasSawPull = true; };
  canvasOf(board).addEventListener("pointerdown", onDown);
  end.dispatchEvent(new PointerEvent("pointerdown", { clientX: 300, clientY: 50, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  canvasOf(board).removeEventListener("pointerdown", onDown);
  letGo(board, [300, 50]);
  lieUnder(board);
  click(board, [500, 500]);
  pullHandle(board, end, [[300, 50], [250, 100], [200, 200]]);
  await board.pass();

  expect([beforeSelect, hiddenEndBubbled, canvasSawPull, savesOf(board), nodeOf(board, "a").style.width]).toStrictEqual([0, true, false, 0, "100px"]);
});

test("[BOARD-20] [WHITEBOARD-7] double-clicking empty board places text only in select mode, and handle drags restore the canvas cursor on drop and cancel", async () => {
  const board = await editFromCorner([NOTE]);
  pressOn("s");
  lieUnder(board);
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 300, clientY: 200, bubbles: true }));
  const ignoredInSticky = toldIn(board).length;
  pressOn("v");
  lieUnder(board, "a");
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 50, clientY: 50, bubbles: true }));
  const ignoredUnselected = toldIn(board).length;
  lieUnder(board);
  canvasOf(board).dispatchEvent(new MouseEvent("dblclick", { clientX: 300, clientY: 200, bubbles: true }));
  const placedText = [toldIn(board).length, board.element.querySelector<HTMLElement>(".typing")?.hidden];
  pressOn("Escape");

  lieUnder(board, "a");
  canvasOf(board).style.cursor = "pointer";
  hold(board, [[50, 50], [70, 70]]);
  const dragCursor = canvasOf(board).style.cursor;
  pressOn("Escape");
  click(board, [50, 50]);
  const se = gripOf(board, "se");
  se.dispatchEvent(new PointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 220, clientY: 120, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  const resizeCursor = canvasOf(board).style.cursor;
  letGo(board, [220, 120]);
  const afterDropCursor = canvasOf(board).style.cursor;
  se.dispatchEvent(new PointerEvent("pointerdown", { clientX: 220, clientY: 120, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 240, clientY: 140, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  pressOn("Escape");

  expect([ignoredInSticky, ignoredUnselected, placedText]).toStrictEqual([1, 1, [2, false]]);
  expect([dragCursor, resizeCursor !== "", afterDropCursor, canvasOf(board).style.cursor]).toStrictEqual(["", true, "", ""]);
});

test("[WHITEBOARD-7] shift-dragging an unselected element adds it to selection and shift-dragging a selected one keeps no duplicate", async () => {
  const board = await editFromCorner([one("a", "sticky", { at: [0, 0], size: [100, 100] }), one("b", "sticky", { at: [200, 0], size: [100, 100] })]);
  lieUnder(board, "a");
  click(board, [50, 50]);
  drag(board, [[50, 50], [60, 50], [70, 50]], { shiftKey: true });
  const singleOutlines = outlinesIn(board).length;
  lieUnder(board, "b");
  drag(board, [[250, 50], [270, 50], [310, 50]], { shiftKey: true });

  expect([singleOutlines, nodeOf(board, "a").style.margin, nodeOf(board, "b").style.margin]).toStrictEqual([1, "0px 0px 0px 80px", "0px 0px 0px 260px"]);
});
