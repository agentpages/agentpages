import { UI_INITIALIZE } from "@agentpages/protocol";
import { mountWhiteboardView } from "@agentpages/whiteboard";
import { expect, test, vi } from "vitest";
import { editBoard, editFromCorner, hold, letGo, lieUnder } from "../support/board-hands.ts";
import { bench, CAPABILITY, initialized } from "../support/client.ts";
import { inserting } from "../support/drawn-boards.ts";
import { layOut } from "../support/layout.ts";
import { inside } from "../support/opened-view.ts";
import { buttonIn, canvasOf, nodeOf, one, placeOf, pressOn, SMALL, toldIn, touch, type ViewedBoard, viewBoard, wheel } from "../support/whiteboard-view.ts";
import { clipOn } from "../support/worked-in.ts";

const boxNote = (id: string, { at, size = [50, 50] }: { at: [number, number]; size?: [number, number] }): ReturnType<typeof one> =>
  one(id, "sticky", { at, size, text: id.toUpperCase() });

const pinch = (board: ViewedBoard, { type, scale }: { type: "gesturestart" | "gesturechange"; scale: number }): void => {
  const event = new MouseEvent(type, { clientX: 500, clientY: 300, bubbles: true, cancelable: true });
  Object.defineProperty(event, "scale", { value: scale });
  canvasOf(board).dispatchEvent(event);
};

const buttonInfo = (board: ViewedBoard, name: string): (string | null | undefined)[] => {
  const el = buttonIn(board, name);
  const svg = el.querySelector("svg");
  return [el.getAttribute("type"), el.getAttribute("title"), el.getAttribute("aria-label"), svg?.getAttribute("viewBox") ?? el.textContent, svg?.getAttribute("aria-hidden"), svg?.querySelector("path")?.getAttribute("d")];
};

const wheelOptionsFor = async (): Promise<{ board: ViewedBoard; options: unknown[] }> => {
  const spy = vi.spyOn(EventTarget.prototype, "addEventListener");
  const board = await viewBoard([SMALL]);
  const options = spy.mock.calls.filter(([type]) => type === "wheel").map(([, , opts]) => opts);
  spy.mockRestore();
  return { board, options };
};

test("[WHITEBOARD-2] touches includes exact edges and excludes strictly above or below", async () => {
  const board = await editFromCorner([
    boxNote("a", { at: [100, 100] }),
    boxNote("above", { at: [110, 59] }),
    boxNote("below", { at: [110, 161] }),
    boxNote("left", { at: [60, 110] }),
    boxNote("right", { at: [160, 110] }),
    boxNote("top", { at: [110, 60] }),
    boxNote("bottom", { at: [110, 160] }),
  ]);
  lieUnder(board, "a");
  hold(board, [[110, 110], [120, 120]]);
  const lifted = ["left", "right", "top", "bottom", "above", "below"].map((id) => Object.hasOwn(nodeOf(board, id).dataset, "lifted"));
  letGo(board, [120, 120]);

  expect(lifted).toStrictEqual([true, true, true, true, false, false]);
});

test("[WHITEBOARD-2] camera keeps fit when elements touch seen edges and refits when outside top or bottom", async () => {
  const board = await viewBoard([SMALL]);
  const initial = placeOf(board);
  await board.edit(inserting(boxNote("edges", { at: [-400, -250], size: [1000, 600] })));
  const stillFit = placeOf(board);
  await board.edit(inserting(boxNote("above", { at: [0, -251], size: [10, 10] })));
  const afterAbove = placeOf(board);
  const board2 = await viewBoard([SMALL]);
  const initial2 = placeOf(board2);
  await board2.edit(inserting(boxNote("below", { at: [0, 341], size: [10, 10] })));

  expect([stillFit, afterAbove[1] !== initial[1], placeOf(board2)[1] !== initial2[1]]).toStrictEqual([initial, true, true]);
});

test("[WHITEBOARD-2] zoom keys and exact step boundaries step cleanly", async () => {
  const board = await viewBoard([SMALL]);
  pinch(board, { type: "gesturestart", scale: 1 });
  pinch(board, { type: "gesturechange", scale: 1.5 / 1.001 });
  pressOn("+");
  const steppedIn = placeOf(board)[2];
  buttonIn(board, "actual").click();
  pinch(board, { type: "gesturestart", scale: 1 });
  pinch(board, { type: "gesturechange", scale: 0.75 / 0.999 });
  pressOn("-");
  const steppedOut = placeOf(board)[2];
  pressOn("+", { metaKey: true, shiftKey: true });
  const modShiftPlus = placeOf(board)[2];
  pressOn("-", { metaKey: true });

  expect([steppedIn, steppedOut, modShiftPlus, placeOf(board)[2]]).toStrictEqual([2, 0.5, 0.75, 0.5]);
});

test("[WHITEBOARD-2] wheel uses passive false and line mode, pointer capture and pinch collapse work", async () => {
  const { board, options } = await wheelOptionsFor();
  const capSpy = vi.spyOn(canvasOf(board), "setPointerCapture");
  touch(board, "down", { at: [10, 10], pointerId: 1 });
  touch(board, "move", { at: [99, 99], pointerId: 99 });
  const afterUnknown = placeOf(board);
  touch(board, "up", { at: [10, 10], pointerId: 1 });
  const beforeWheel = placeOf(board);
  wheel(board, { deltaX: 10, deltaMode: WheelEvent.DOM_DELTA_LINE });
  const afterWheel = placeOf(board);
  touch(board, "down", { at: [0, 0], pointerId: 1 });
  touch(board, "down", { at: [100, 0], pointerId: 2 });
  touch(board, "move", { at: [50, 0], pointerId: 1 });
  touch(board, "move", { at: [50, 0], pointerId: 2 });

  const [ux = 0] = afterUnknown;
  const [bx = 0] = beforeWheel;
  const [ax = 0] = afterWheel;
  expect([options, capSpy.mock.calls, ux - bx, bx - ax, placeOf(board)[2]]).toStrictEqual([[{ passive: false }], [[1], [1], [2]], 0, 180, 0.5]);
});

test("[WHITEBOARD-2] controls expose labels, icons, and accessibility attributes", async () => {
  const board = await viewBoard([SMALL]);
  const controls = inside(board.element, ".controls");
  const buttons = ["out", "actual", "in", "whole"].map((name) => buttonInfo(board, name));

  expect([controls.getAttribute("role"), controls.getAttribute("aria-label")]).toStrictEqual(["group", "Size"]);
  expect(buttons).toStrictEqual([
    ["button", "Zoom out (−)", "Zoom out (−)", "0 0 20 20", "true", "M5 10h10"],
    ["button", "Show at 100% (Ctrl+0)", "Show at 100% (Ctrl+0)", "100%", undefined, undefined],
    ["button", "Zoom in (+)", "Zoom in (+)", "0 0 20 20", "true", "M5 10h10M10 5v10"],
    ["button", "Show all (Shift+1)", "Show all (Shift+1)", "0 0 20 20", "true", "M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5"],
  ]);
});

test("[WHITEBOARD-1] empty read-only board note, labels, and read-only event guards work", async () => {
  const readOnly = await viewBoard([]);
  touch(readOnly, "down", { at: [0, 0], pointerId: 1 });
  touch(readOnly, "down", { at: [100, 0], pointerId: 2 });
  clipOn(document.body, { type: "copy", clipboard: new Map() });
  document.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true }));

  expect([
    inside(readOnly.element, ".note").textContent,
    inside(readOnly.element, "main.board").getAttribute("aria-label"),
    inside(readOnly.element, ".said").getAttribute("aria-label"),
  ]).toStrictEqual(["Nothing on this board yet. Ask your agent to draw something.", "Whiteboard", "On the board"]);
});

test("[WHITEBOARD-1] editable board note, group reading updates, button keys, pinch hold, and Space release work", async () => {
  const editable = await editBoard([]);
  const editNote = inside(editable.element, ".note").textContent;
  await editable.edit(inserting({ id: "g", kind: "group", holds: [boxNote("a", { at: [0, 0] }), boxNote("b", { at: [200, 0] })] }));
  await editable.edit({ op: "delete", root: "elements", ids: ["b"], force: true });
  const afterGroup = toldIn(editable)[0];
  const spaceOnBtn = !buttonIn(editable, "in").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
  const enterOnBtn = !buttonIn(editable, "in").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  const capSpy = vi.spyOn(canvasOf(editable), "setPointerCapture");
  touch(editable, "down", { at: [10, 10], pointerId: 1 });
  const unheldCap = capSpy.mock.calls.length;
  touch(editable, "down", { at: [110, 10], pointerId: 2 });
  const pinchHeld = Object.hasOwn(canvasOf(editable).dataset, "held");
  touch(editable, "up", { at: [10, 10], pointerId: 1 });
  touch(editable, "up", { at: [110, 10], pointerId: 2 });
  touch(editable, "down", { at: [10, 10], pointerId: 3, button: 1 });
  const middleHeld = Object.hasOwn(canvasOf(editable).dataset, "held");
  touch(editable, "up", { at: [10, 10], pointerId: 3, button: 1 });
  pressOn(" ");
  document.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true }));

  expect([editNote, afterGroup, spaceOnBtn, enterOnBtn, unheldCap, pinchHeld, middleHeld, pressOn("q")]).toStrictEqual([
    "Nothing on this board yet. Pick a tool below, or ask your agent to draw something.",
    "Group of 1",
    false,
    false,
    0,
    true,
    true,
    false,
  ]);
});

test("[WHITEBOARD-1] empty note starts hidden while loading", async () => {
  const loading = await viewBoard([], { leaves: ["agentpages/state/list"] });
  const whileLoading = inside(loading.element, ".note").hidden;
  loading.answer();
  await loading.pass();

  expect([whileLoading, inside(loading.element, ".note").hidden]).toStrictEqual([true, false]);
});

test("[WHITEBOARD-2] before first resize, actual size button is empty and zoom stays finite", async () => {
  layOut();
  const { host, ports } = bench();
  const element = document.createElement("div");
  const mounting = mountWhiteboardView(element, ports);
  await host.answer(UI_INITIALIZE, initialized(CAPABILITY));
  await mounting;
  const beforeResize = inside(element, ".controls .actual").textContent;
  pressOn("+");

  expect([beforeResize, inside(element, ".world").style.transform]).toStrictEqual(["", "translate(0px) scale(1.5)"]);
});

const watchItems = (list: HTMLElement): { touched: string[]; stop: () => void } => {
  const touched: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const { target } of records) if (target instanceof HTMLElement && target.localName === "li") touched.push(target.textContent);
  });
  observer.observe(list, { childList: true, subtree: true });
  return { touched, stop: () => { observer.disconnect(); } };
};

test("[WHITEBOARD-1] reading skips rewriting unchanged non-group items on edit and rearrange", async () => {
  const board = await viewBoard([
    one("a", "sticky", { at: [0, 0], size: [100, 100], text: "A" }),
    one("b", "sticky", { at: [150, 0], size: [100, 100], text: "B" }),
    { id: "g", kind: "group", holds: [one("c", "sticky", { at: [300, 0], size: [100, 100], text: "C" })] },
  ]);
  const { touched, stop } = watchItems(inside(board.element, ".said"));
  await board.edit({ op: "set", root: "elements", id: "a", set: { text: "A2" } });
  await board.edit({ op: "move", root: "elements", ids: ["a"], at: { side: "end" } });
  stop();

  expect(touched).toStrictEqual(["Note: A2", "Group of 1"]);
});
