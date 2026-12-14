import { expect, test } from "vitest";
import { click, drag, editFromCorner, hold, hover, letGo, lieUnder, outlinesIn, pressInField, savesOf, spokenIn, type } from "../support/board-hands.ts";
import { inserting, setting } from "../support/drawn-boards.ts";
import { inside } from "../support/opened-view.ts";
import { nodeOf, one, paintedIn, pressOn, touch, type ViewedBoard, viewBoard } from "../support/whiteboard-view.ts";
import { clipOn } from "../support/worked-in.ts";

const note = (id: string, left: number): ReturnType<typeof one> => one(id, "sticky", { size: [100, 100], at: [left, 0], text: id.toUpperCase() });

const isDisabled = (board: ViewedBoard, selector: string): boolean => inside(board.element, selector).hasAttribute("disabled");

const handlesIn = (board: ViewedBoard): string[] =>
  Array.from(board.element.querySelectorAll<HTMLElement>("[data-handle]:not([hidden])"), ({ dataset }) => dataset.handle ?? "");

const endsCount = (board: ViewedBoard): number => board.element.querySelectorAll("[data-end]:not([hidden])").length;

const hoverCount = (board: ViewedBoard): number => board.element.querySelectorAll(".hover:not([hidden])").length;

const lastId = (board: ViewedBoard): string => paintedIn(board).split(" ").at(-1) ?? "";

const duplicate = async (board: ViewedBoard, id: string): Promise<void> => {
  lieUnder(board, id);
  click(board, [10, 10]);
  pressOn("d", { metaKey: true });
  await board.pass();
};

test("[WHITEBOARD-9] undo and redo buttons track history, restore selection, and remote edits are not re-saved", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200)]);
  const initial = [isDisabled(board, ".undo"), isDisabled(board, ".redo")];
  await board.edit(setting("b", { text: "B2" }));
  pressOn("z", { metaKey: true });
  const afterRemoteUndo = savesOf(board);
  await duplicate(board, "a");
  const afterDup = [isDisabled(board, ".undo"), isDisabled(board, ".redo"), savesOf(board)];
  pressOn("z", { metaKey: true, shiftKey: true });
  await board.pass();
  const afterNoopRedo = savesOf(board);
  pressOn("z", { metaKey: true });
  await board.pass();
  const afterUndo = [isDisabled(board, ".undo"), isDisabled(board, ".redo")];
  pressOn("Delete");
  await board.pass();
  const afterDeletedUndo = [spokenIn(board), savesOf(board)];
  pressOn("z", { metaKey: true, shiftKey: true });
  const afterRedo = [isDisabled(board, ".undo"), isDisabled(board, ".redo"), outlinesIn(board)];

  expect([initial, afterRemoteUndo, afterDup, afterNoopRedo, afterUndo, afterDeletedUndo, afterRedo]).toStrictEqual([
    [true, true],
    0,
    [false, true, 1],
    1,
    [true, false],
    ["Nothing selected", 2],
    [false, true, ["translate(16px, 16px) rotate(0deg)"]],
  ]);
});

test("[WHITEBOARD-9] undo selects the second step target and generated ids avoid taken ids", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200)]);
  lieUnder(board, "a");
  drag(board, [[10, 10], [20, 10], [60, 10]]);
  lieUnder(board, "b");
  drag(board, [[210, 10], [220, 10], [260, 10]]);
  pressOn("z", { metaKey: true });
  const undoneSecond = spokenIn(board);
  pressOn("d", { metaKey: true });
  const firstId = lastId(board);
  const board2 = await editFromCorner([note(firstId, 0)]);
  lieUnder(board2, firstId);
  click(board2, [10, 10]);
  pressOn("d", { metaKey: true });

  expect([undoneSecond, paintedIn(board2).split(" ").length]).toStrictEqual(["Note: B, selected", 2]);
});

test("[WHITEBOARD-9] escaping an empty new text element unmakes it, saves the unmake, and leaves no redo", async () => {
  const board = await editFromCorner([note("a", 0)]);
  pressOn("t");
  lieUnder(board);
  click(board, [300, 300]);
  pressInField(board, "Escape");
  await board.pass();
  const afterEscape = [paintedIn(board), isDisabled(board, ".undo"), isDisabled(board, ".redo"), savesOf(board)];
  pressOn("z", { metaKey: true, shiftKey: true });

  expect([afterEscape, paintedIn(board)]).toStrictEqual([["a", true, true, 2], "a"]);
});

test("[WHITEBOARD-1] editing keys while board is still loading do not fail or delete", async () => {
  const board = await viewBoard([note("a", 0)], { access: "write", leaves: ["agentpages/state/list"] });
  pressOn("z", { metaKey: true });
  pressOn("z", { metaKey: true, shiftKey: true });
  pressOn("Delete");
  const whileLoading = spokenIn(board);
  board.answer();
  await board.pass();

  expect([whileLoading, paintedIn(board)]).toStrictEqual(["Nothing selected", "a"]);
});

test("[REL-14] resync merges remote state while keeping local undo history, and handles empty board resync", async () => {
  const board = await editFromCorner([note("a", 0)], { refuses: ["agentpages/state/commits"] });
  await duplicate(board, "a");
  await board.edit(inserting(note("b", 200)));
  board.refused.clear();
  board.denied.set("agentpages/state/commits", "ResyncRequired");
  await board.pass(5000);
  board.denied.clear();
  await board.pass(5000);
  const empty = await editFromCorner([], { refuses: ["agentpages/state/commits"] });
  empty.refused.clear();
  empty.denied.set("agentpages/state/commits", "ResyncRequired");
  await empty.pass(5000);

  expect([paintedIn(board).includes("b"), isDisabled(board, ".undo"), paintedIn(empty)]).toStrictEqual([true, false, ""]);
});

test("[BOARD-35] refusal stops old follow loop before restarting", async () => {
  const board = await editFromCorner([note("a", 0)], { refuses: ["agentpages/state/commits"] });
  board.denied.set("agentpages/state/commit", "LimitExceeded");
  lieUnder(board, "a");
  drag(board, [[10, 10], [20, 10], [110, 10]]);
  await board.pass();
  board.denied.clear();
  const before = board.asked.filter((m) => m === "agentpages/state/commits").length;
  await board.pass(5000);
  const after = board.asked.filter((m) => m === "agentpages/state/commits").length;

  expect(after - before).toBe(2);
});

test("[WHITEBOARD-8] selection, placement, hover, and no-op order announce and mark accurately", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200)]);
  lieUnder(board, "a");
  hover(board);
  const hoveredIdle = hoverCount(board);
  click(board, [10, 10]);
  const [saidOne, hoveredSelected] = [spokenIn(board), hoverCount(board)];
  lieUnder(board, "b");
  click(board, [210, 10], { shiftKey: true });
  const saidTwo = spokenIn(board);
  pressOn("]", { metaKey: true, code: "BracketRight" });
  const noopOrder = spokenIn(board);
  lieUnder(board);
  hover(board);
  click(board, [500, 500]);
  const [saidNone, hoveredEmpty] = [spokenIn(board), hoverCount(board)];
  lieUnder(board, "a");
  drag(board, [[10, 10], [20, 10], [60, 40]]);
  const saidPlaced = spokenIn(board);

  expect([hoveredIdle, saidOne, hoveredSelected, saidTwo, noopOrder, saidNone, hoveredEmpty, saidPlaced.startsWith("At ")]).toStrictEqual([
    1,
    "Note: A, selected",
    0,
    "2 selected",
    "2 selected",
    "Nothing selected",
    0,
    true,
  ]);
});

test("[WHITEBOARD-4] single text shows width-only handles, two texts show all handles, and line hides box outlines and drag ends", async () => {
  const board = await editFromCorner([
    one("t1", "text", { at: [0, 0], size: [120, 40], text: "One" }),
    one("t2", "text", { at: [0, 100], size: [120, 40], text: "Two" }),
    one("l", "line", { from: { x: 200, y: 20 }, to: { x: 300, y: 20 } }),
  ]);
  lieUnder(board, "t1");
  click(board, [10, 10]);
  const oneTextHandles = handlesIn(board);
  lieUnder(board, "t2");
  click(board, [10, 110], { shiftKey: true });
  const twoTextHandles = handlesIn(board).length;
  lieUnder(board, "l");
  click(board, [250, 20]);
  const lineSelected = [outlinesIn(board).length, endsCount(board)];
  hold(board, [[250, 20], [260, 20], [270, 30]]);
  const lineDraggingEnds = endsCount(board);
  letGo(board, [270, 30]);
  lieUnder(board, "t1");
  click(board, [10, 10], { shiftKey: true });
  const mixedLine = [outlinesIn(board).length, endsCount(board)];
  const board2 = await editFromCorner([one("t1", "text", { at: [0, 0], size: [120, 40], text: "One" }), note("s", 200)]);
  lieUnder(board2, "t1");
  click(board2, [10, 10]);
  lieUnder(board2, "s");
  click(board2, [210, 10], { shiftKey: true });

  expect([oneTextHandles, twoTextHandles, lineSelected, lineDraggingEnds, mixedLine, handlesIn(board2).length]).toStrictEqual([
    ["nw", "ne", "se", "sw"],
    8,
    [0, 2],
    0,
    [1, 0],
    8,
  ]);
});

test("[WHITEBOARD-1] marquee announces only on drop and typing keeps selection announcement", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200)]);
  lieUnder(board);
  hold(board, [[-10, -10], [0, 0], [120, 120]]);
  const duringMarquee = spokenIn(board);
  letGo(board, [120, 120]);
  const afterMarquee = [spokenIn(board), inside(board.element, ".marquee").hidden];
  pressOn("Enter");
  type(board, "A2");
  pressInField(board, "Escape");
  const afterType = spokenIn(board);
  const emptyGrp = await editFromCorner([]);
  clipOn(document.body, { type: "paste", clipboard: new Map([["application/x-agentpages-board", '[{"id":"g","kind":"group"}]']]) });
  pressOn("a", { metaKey: true });
  pressOn("ArrowRight");
  document.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));

  expect([duringMarquee, afterMarquee, afterType, outlinesIn(emptyGrp)]).toStrictEqual(["", ["Note: A, selected", true], "Note: A, selected", []]);
});

test("[WHITEBOARD-1] remote edits during drag keep draft, pinch cancels outlines, and remote delete clears selection", async () => {
  const board = await editFromCorner([note("a", 0), note("b", 200)]);
  lieUnder(board, "a");
  hold(board, [[10, 10], [30, 30]]);
  await board.edit(inserting(note("c", 400)));
  const duringHoldEdit = [paintedIn(board), nodeOf(board, "a").style.transform !== ""];
  touch(board, "down", { at: [200, 200], pointerId: 2 });
  const afterCancel = [nodeOf(board, "a").style.margin, outlinesIn(board)];
  touch(board, "up", { at: [10, 10], pointerId: 1 });
  touch(board, "up", { at: [200, 200], pointerId: 2 });
  hold(board, [[10, 10], [30, 30]]);
  await board.edit({ op: "delete", root: "elements", ids: ["a"], force: true });
  const lostMsg = spokenIn(board);
  letGo(board, [30, 30]);
  lieUnder(board, "b");
  click(board, [210, 10]);
  await board.edit({ op: "delete", root: "elements", ids: ["b"], force: true });
  const beforeDel = savesOf(board);
  pressOn("Delete");

  expect([duringHoldEdit, afterCancel, lostMsg, savesOf(board) - beforeDel]).toStrictEqual([
    ["a b c", true],
    ["0px", ["translate(0px) rotate(0deg)"]],
    "Someone deleted what you had hold of",
    0,
  ]);
});

test("[WHITEBOARD-7] offscreen elements do not snap, nudging a bound line keeps prior undo target, and repeated refusals stop cleanly", async () => {
  const board = await editFromCorner([note("a", 0)]);
  await board.edit(inserting(one("far", "sticky", { at: [2000, 100], size: [100, 100], text: "Far" }), one("l", "line", { from: { element: "a" }, to: { element: "far" } })));
  lieUnder(board, "a");
  drag(board, [[10, 10], [10, 30], [10, 108]]);
  const draggedTop = nodeOf(board, "a").style.margin;
  lieUnder(board, "l");
  click(board, [500, 50]);
  pressOn("ArrowRight");
  pressOn("z", { metaKey: true });
  const afterNoopUndo = spokenIn(board);
  lieUnder(board, "a");
  click(board, [20, 20]);
  board.denied.set("agentpages/state/commit", "Forbidden");
  pressOn("d", { metaKey: true });
  await board.pass();
  await board.edit(inserting(note("c", 600)));

  expect([draggedTop, afterNoopUndo, paintedIn(board).includes("c")]).toStrictEqual(["98px 0px 0px", "Note: A, selected", true]);
});
