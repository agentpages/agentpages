import { expect, test } from "vitest";
import { click, drag, editFromCorner, gripOf, hold, hover, letGo, lieUnder, NOTE, pullHandle, savesOf, spokenIn } from "../support/board-hands.ts";
import { nodeOf, one, pressOn, type ViewedBoard } from "../support/whiteboard-view.ts";

const TEXT = one("t", "text", { at: [0, 300], size: [200, 26], text: "x".repeat(40) });

const PICTURE = one("p", "picture", { at: [500, 0], size: [200, 100], file: "none" });

const pick = async (id: string): Promise<ViewedBoard> => {
  const board = await editFromCorner([NOTE, TEXT, PICTURE]);
  lieUnder(board, id);
  click(board, [0, 0]);
  return board;
};

const boxOf = (board: ViewedBoard, id: string): string[] => {
  const { margin, width, height } = nodeOf(board, id).style;
  return [margin, width, height];
};

test.each<[handle: string, by: [number, number], how: PointerEventInit, box: string[]]>([
  ["se", [33, 44], {}, ["0px", "233px", "144px"]],
  ["e", [33, 44], {}, ["0px", "233px", "100px"]],
  ["nw", [-40, -20], {}, ["-20px 0px 0px -40px", "240px", "120px"]],
  ["se", [100, 20], { shiftKey: true }, ["0px", "300px", "150px"]],
])("[WHITEBOARD-7] the handle %s taken by %s makes an element larger from its other side", async (...[handle, [x, y], how, box]) => {
  const board = await pick("a");
  pullHandle(board, gripOf(board, handle), [[400, 400], [410, 410], [400 + x, 400 + y]], how);
  await board.pass();

  expect([boxOf(board, "a"), savesOf(board)]).toStrictEqual([box, 1]);
});

test("[WHITEBOARD-7] a picture keeps its ratio without Shift", async () => {
  const board = await pick("p");
  pullHandle(board, gripOf(board, "se"), [[400, 400], [410, 410], [500, 420]]);

  expect(boxOf(board, "p")).toStrictEqual(["0px 0px 0px 500px", "300px", "150px"]);
});

test("[WHITEBOARD-7] a text is made wider or narrower, and is as high as its words are then", async () => {
  const board = await pick("t");
  const shown = ["n", "s", "e", "se"].map((name) => gripOf(board, name).hidden);
  pullHandle(board, gripOf(board, "se"), [[400, 400], [380, 420], [350, 555]]);
  const narrow = boxOf(board, "t");
  pullHandle(board, gripOf(board, "nw"), [[400, 400], [380, 380], [150, 100]]);

  expect(shown).toStrictEqual([true, true, true, false]);
  expect([narrow, boxOf(board, "t")]).toStrictEqual([["300px 0px 0px", "150px", "78px"], ["300px 0px 0px -250px", "400px", "26px"]]);
});

test("[WHITEBOARD-7] what a click would select is outlined under the mouse, and only with the tool that selects", async () => {
  const board = await pick("a");
  const outlined = (): number => board.element.querySelectorAll(".hover:not([hidden])").length;
  const seen = [["t", "v"], ["a", "v"], ["t", "s"]].map(([id, key = ""]) => {
    pressOn(key);
    lieUnder(board, id);
    hover(board);
    return outlined();
  });

  expect(seen).toStrictEqual([1, 0, 0]);
});

test("[WHITEBOARD-7] who does not see the board is told what is selected and where it went", async () => {
  const board = await pick("a");
  const told = [spokenIn(board)];
  drag(board, [[50, 50], [60, 150], [73, 263]]);
  told.push(spokenIn(board));
  pressOn("a", { metaKey: true });
  told.push(spokenIn(board));
  pressOn("d", { metaKey: true });
  told.push(spokenIn(board));
  pressOn("Backspace");
  told.push(spokenIn(board));
  lieUnder(board);
  click(board, [0, 0]);
  told.push(spokenIn(board));

  expect(told).toStrictEqual(["Note: Plan, selected", "At 23, 213, 200 by 100", "3 selected", "Duplicated", "Deleted", "Nothing selected"]);
});

test("[BOARD-34] a person who drags what another one deletes has it no more, and is told", async () => {
  const board = await pick("a");
  lieUnder(board, "a");
  hold(board, [[50, 50], [60, 150]]);
  await board.edit({ op: "delete", root: "elements", ids: ["a"], force: true });
  const left = [spokenIn(board), board.element.querySelectorAll(".outline:not([hidden])").length];
  pressOn("Escape");
  await board.pass();

  expect([left, savesOf(board)]).toStrictEqual([["Someone deleted what you had hold of", 0], 0]);
});

test("[BOARD-34] a drag of two goes on with the one that another person leaves", async () => {
  const board = await pick("p");
  lieUnder(board, "a");
  click(board, [0, 0], { shiftKey: true });
  hold(board, [[50, 50], [60, 60], [50, 383]], { ctrlKey: true });
  await board.edit({ op: "delete", root: "elements", ids: ["p"], force: true });
  letGo(board, [50, 383]);
  await board.pass();

  expect([boxOf(board, "a"), savesOf(board)]).toStrictEqual([["333px 0px 0px", "200px", "100px"], 1]);
});
