import { expect, test } from "vitest";
import { click, drag, editFromCorner, gripOf, hold, letGo, lieUnder, LINE, lineEnd, outlinesIn, pressInField, pullHandle, savesOf } from "../support/board-hands.ts";
import { canvasOf, nodeOf, one, pressOn, toldIn, type ViewedBoard, wheel } from "../support/whiteboard-view.ts";

const nodesIn = (board: ViewedBoard): HTMLElement[] => [...canvasOf(board).querySelectorAll<HTMLElement>(".world > [data-id]")];
const hasCopyAt = (board: ViewedBoard, ...[margin, exclude]: [margin: string, exclude: string]): boolean =>
  nodesIn(board).some((el) => el.dataset.id !== exclude && el.style.margin === margin);
const lastIdMatching = (board: ViewedBoard, check: (el: HTMLElement) => boolean): string => {
  const id = nodesIn(board).findLast(check)?.dataset.id;
  if (id === undefined) throw new Error("Missing copied element");
  return id;
};

const clickTool = (board: ViewedBoard, { key, at }: { key: string; at: [number, number] }): void => {
  pressOn(key);
  click(board, at);
};

test("[BOARD-20] clicking box tools creates text at the click and shapes centered, and dragging sizes, clamps, and squares with Shift", async () => {
  const board = await editFromCorner([]);
  for (const key of ["t", "r", "o", "d"]) {
    clickTool(board, { key, at: [300, 200] });
    pressInField(board, "Escape");
  }
  const shapes = nodesIn(board).map((el) => el.dataset.shape);

  pressOn("r");
  hold(board, [[100, 100], [120, 120], [180, 150]]);
  const draftOutline = outlinesIn(board);
  letGo(board, [180, 150]);
  pressInField(board, "Escape");
  pressOn("r");
  drag(board, [[100, 100], [120, 100], [180, 100]]);
  pressInField(board, "Escape");
  pressOn("r");
  drag(board, [[100, 100], [100, 120], [100, 150]]);
  pressInField(board, "Escape");
  pressOn("r");
  drag(board, [[100, 100], [120, 105], [200, 130]], { shiftKey: true });
  pressInField(board, "Escape");
  pressOn("r");
  drag(board, [[200, 200], [190, 180], [170, 100]], { shiftKey: true });
  pressInField(board, "Escape");
  const dragged = nodesIn(board).slice(3).map((el) => [el.style.margin, el.style.width, el.style.height]);

  expect(shapes).toStrictEqual(["rect", "ellipse", "diamond"]);
  expect(draftOutline).toStrictEqual(["translate(100px, 100px) rotate(0deg)"]);
  expect(dragged).toStrictEqual([
    ["101px 0px 0px 100px", "80px", "50px"],
    ["101px 0px 0px 100px", "80px", "1px"],
    ["101px 0px 0px 100px", "1px", "50px"],
    ["101px 0px 0px 100px", "100px", "100px"],
    ["101px 0px 0px 100px", "100px", "100px"],
  ]);
});

test("[BOARD-20] clicking with the text tool aligns its left edge to the click unlike centered shapes", async () => {
  const board = await editFromCorner([]);
  clickTool(board, { key: "t", at: [300, 200] });
  const [textNode] = nodesIn(board);
  const left = textNode?.style.margin;
  pressInField(board, "Escape");

  expect(left).toBe("176px 0px 0px 300px");
});

test("[WHITEBOARD-4] [WHITEBOARD-2] line ends start hidden, follow pan and zoom, and ignore presses when hidden", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [0, 0], size: [100, 100] }),
    one("b", "sticky", { at: [300, 0], size: [100, 100] }),
    LINE,
  ]);
  const fromEnd = lineEnd(board, "from");
  const initial = [fromEnd.className, fromEnd.getAttribute("hidden"), fromEnd.hidden];
  fromEnd.dispatchEvent(new PointerEvent("pointerdown", { clientX: 100, clientY: 50, bubbles: true }));
  lieUnder(board, "a");
  click(board, [50, 50]);
  wheel(board, { deltaX: 40, deltaY: 20 });
  wheel(board, { deltaY: -100, ctrlKey: true, clientX: 0, clientY: 0 });
  const boxOutline = outlinesIn(board);
  lieUnder(board, "l");
  click(board, [200, 50]);
  const shown = [fromEnd.hidden, fromEnd.style.transform, lineEnd(board, "to").style.transform];
  lieUnder(board);
  click(board, [500, 500]);
  fromEnd.dispatchEvent(new PointerEvent("pointerdown", { clientX: 100, clientY: 50, pointerId: 1, button: 0, isPrimary: true, bubbles: true }));
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 200, clientY: 150, pointerId: 1, button: 0, isPrimary: true, bubbles: true }));
  letGo(board, [200, 150]);

  expect(initial).toStrictEqual(["handle end", "", true]);
  expect(boxOutline).toStrictEqual(["translate(-50.85px, -25.425px) rotate(0deg)"]);
  expect(shown).toStrictEqual([false, "translate(81.3599px, 38.1375px)", "translate(325.44px, 38.1375px)"]);
  expect(fromEnd.hidden).toBe(true);
  expect(savesOf(board)).toBe(0);
});

test("[WHITEBOARD-4] line drawing respects zoom binding distance, hovers targets, snaps Shift angles, and rebinds from-ends safely", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [0, 0], size: [100, 100] }),
    one("b", "sticky", { at: [300, 0], size: [100, 100] }),
    one("c", "sticky", { at: [0, 300], size: [100, 100] }),
    LINE,
  ]);
  wheel(board, { deltaY: -100, ctrlKey: true, clientX: 0, clientY: 0 });
  pressOn("l");
  drag(board, [[140, 64], [180, 64], [250, 64]]);
  wheel(board, { deltaY: 100, ctrlKey: true, clientX: 0, clientY: 0 });
  const zoomedFreeFrom = lineEnd(board, "from").style.transform;

  pressOn("l");
  hold(board, [[150, 200], [200, 150], [350, 50]]);
  const hover = board.element.querySelector<HTMLElement>(".hover:not([hidden])");
  const targetHovered = [hover?.style.transform, hover?.style.width, hover?.style.height];
  pressOn("Escape");

  pressOn("l");
  drag(board, [[100, 100], [150, 115], [200, 130]], { shiftKey: true });
  const snappedTo = lineEnd(board, "to").style.transform;

  lieUnder(board, "l");
  click(board, [200, 50]);
  pullHandle(board, lineEnd(board, "from"), [[100, 50], [200, 50], [350, 50]]);
  const loopPrevented = lineEnd(board, "from").style.transform;
  pullHandle(board, lineEnd(board, "from"), [[100, 50], [50, 200], [50, 350]]);
  const reboundFrom = lineEnd(board, "from").style.transform;

  lineEnd(board, "from").dispatchEvent(new PointerEvent("pointerdown", { clientX: 50, clientY: 300, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  canvasOf(board).dispatchEvent(new PointerEvent("pointermove", { clientX: 80, clientY: 300, button: 0, isPrimary: true, pointerId: 1, bubbles: true }));
  await board.edit({ op: "delete", root: "elements", ids: ["l"], force: true });
  letGo(board, [80, 300]);

  lieUnder(board);
  pressOn("l");
  drag(board, [[100, 200], [150, 200], [200, 200]]);
  pullHandle(board, lineEnd(board, "to"), [[200, 200], [150, 200], [100, 200]]);
  const freeSamePoint = lineEnd(board, "to").style.transform;

  expect(zoomedFreeFrom).toBe("translate(110px, 50px)");
  expect([targetHovered, snappedTo, freeSamePoint]).toStrictEqual([["translate(300px) rotate(0deg)", "100px", "100px"], "translate(201px, 127px)", "translate(100px, 200px)"]);
  expect(loopPrevented).toBe("translate(104px, 50px)");
  expect(reboundFrom).not.toBe("translate(104px, 50px)");
});

test("[BOARD-20] [WHITEBOARD-4] dragging moves free and half-bound lines, excludes bound lines and no-op moves, and snaps to guides of non-lines", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [0, 0], size: [100, 100] }),
    one("b", "sticky", { at: [200, 200], size: [100, 100] }),
    one("bound", "line", { from: { element: "a" }, to: { element: "b" } }),
    one("halfTo", "line", { from: { element: "a" }, to: { x: 300, y: 50 } }),
    one("halfFrom", "line", { from: { x: 0, y: 150 }, to: { element: "b" } }),
    one("free", "line", { from: { x: 0, y: 50 }, to: { x: 300, y: 50 } }),
  ]);
  lieUnder(board, "a");
  hold(board, [[50, 50], [80, 50], [50, 50]]);
  const liftedOnNoop = Object.hasOwn(nodeOf(board, "a").dataset, "lifted");
  letGo(board, [50, 50]);
  await board.pass();
  const noopSaves = savesOf(board);
  lieUnder(board, "free");
  drag(board, [[150, 50], [160, 50], [150, 90]]);
  const freeMoved = lineEnd(board, "to").style.transform;
  lieUnder(board, "halfTo");
  drag(board, [[200, 50], [210, 50], [200, 90]]);
  const halfToMoved = lineEnd(board, "to").style.transform;
  lieUnder(board, "halfFrom");
  drag(board, [[50, 150], [60, 150], [50, 190]]);
  const halfFromMoved = lineEnd(board, "from").style.transform;

  lieUnder(board, "a");
  click(board, [50, 50]);
  lieUnder(board, "bound");
  click(board, [150, 150], { shiftKey: true });
  lieUnder(board, "a");
  hold(board, [[50, 50], [150, 50], [248, 50]]);
  const guideShown = board.element.querySelector(".guide:not([hidden])") !== null;
  letGo(board, [248, 50]);
  const snappedX = nodeOf(board, "a").style.margin;
  lieUnder(board, "a");
  drag(board, [[250, 50], [250, 70], [250, 138]]);
  const didNotSnapLine = nodeOf(board, "a").style.margin;
  drag(board, [[250, 138], [250, 155], [250, 141]]);

  expect([liftedOnNoop, noopSaves, freeMoved, halfToMoved, halfFromMoved]).toStrictEqual([false, 0, "translate(300px, 90px)", "translate(300px, 90px)", "translate(0px, 190px)"]);
  expect([guideShown, snappedX, didNotSnapLine, nodeOf(board, "a").style.margin]).toStrictEqual([true, "0px 0px 0px 200px", "88px 0px 0px 200px", "91px 0px 0px 200px"]);
});

test("[BOARD-21] undoing a move leaves another person's resize intact", async () => {
  const board = await editFromCorner([one("a", "sticky", { at: [0, 0], size: [200, 100], text: "A" })]);
  lieUnder(board, "a");
  drag(board, [[50, 50], [80, 80], [150, 150]]);
  await board.pass();
  await board.edit({ op: "set", root: "elements", id: "a", set: { size: [300, 150] } });
  pressOn("z", { metaKey: true });

  expect([nodeOf(board, "a").style.margin, nodeOf(board, "a").style.width]).toStrictEqual(["0px", "300px"]);
});

test("[WHITEBOARD-9] Alt-drag rebinds copied lines to copied elements and snaps copies to guides", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [100, 100], size: [100, 100], text: "A" }),
    one("b", "sticky", { at: [300, 100], size: [100, 100], text: "B" }),
    LINE,
  ]);
  pressOn("a", { metaKey: true });
  lieUnder(board, "a");
  drag(board, [[150, 150], [170, 150], [200, 190]], { altKey: true });
  await board.pass();
  const copiedCount = toldIn(board).length;
  const copiedA = hasCopyAt(board, "140px 0px 0px 150px", "a");
  const copiedLineId = lastIdMatching(board, (el) => el.classList.contains("line"));
  const copiedAId = lastIdMatching(board, (el) => el.style.margin === "140px 0px 0px 150px");
  const copiedLineBefore = nodeOf(board, copiedLineId).style.margin;
  lieUnder(board, copiedAId);
  drag(board, [[200, 190], [210, 190], [200, 240]]);
  const copiedLineMoved = nodeOf(board, copiedLineId).style.margin;
  lieUnder(board, "a");
  drag(board, [[150, 150], [250, 150], [348, 150]], { altKey: true });
  const snappedCopy = hasCopyAt(board, "100px 0px 0px 300px", "b");

  expect([copiedCount, copiedA, snappedCopy]).toStrictEqual([6, true, true]);
  expect(copiedLineMoved).not.toBe(copiedLineBefore);
});

test("[WHITEBOARD-7] resizing handles zero-delta text and keeps ratio when a picture is in a mixed selection", async () => {
  const board = await editFromCorner([
    one("a", "sticky", { at: [100, 100], size: [100, 100], text: "A" }),
    one("t", "text", { at: [0, 300], size: [100, 24], text: "Words" }),
    one("p", "picture", { at: [100, 300], size: [100, 100], file: "img" }),
  ], { files: ["img"] });
  lieUnder(board, "t");
  click(board, [40, 310]);
  pullHandle(board, gripOf(board, "e"), [[100, 312], [120, 312], [100, 312]]);
  const savesAfterZero = savesOf(board);
  lieUnder(board, "a");
  click(board, [150, 150]);
  lieUnder(board, "p");
  click(board, [150, 350], { shiftKey: true });
  pullHandle(board, gripOf(board, "se"), [[200, 400], [250, 410], [300, 420]]);

  expect([savesAfterZero, nodeOf(board, "a").style.width, nodeOf(board, "a").style.height]).toStrictEqual([0, "200px", "200px"]);
});
