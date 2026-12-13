import { expect, test } from "vitest";
import { click, drag, editBoard, goToCorner, hold, lieUnder, outlinesIn, pressInField, savesOf, type } from "../support/board-hands.ts";
import { canvasOf, nodeOf, one, pressOn, toldIn } from "../support/whiteboard-view.ts";

const NOTE = one("a", "sticky", { at: [0, 0], size: [200, 100], text: "Plan" });

const marginOf = ({ style }: HTMLElement): string => style.margin;

test("[BOARD-20] a note that is made, typed in and moved is saved in three commits, and taken back in three steps", async () => {
  const board = await editBoard();
  pressOn("s");
  click(board, [300, 200]);
  type(board, "Pl");
  type(board, "Plan");
  pressInField(board, "Escape");
  const note = canvasOf(board).querySelector<HTMLElement>("[data-id]");
  const made = [toldIn(board), note?.style.margin];
  lieUnder(board, note?.dataset.id);
  drag(board, [[300, 200], [310, 200], [350, 260]]);
  await board.pass();
  const moved = [savesOf(board), note?.style.margin];
  const undone = [0, 1, 2].map(() => {
    pressOn("z", { metaKey: true });
    return [toldIn(board), Array.from(canvasOf(board).querySelectorAll<HTMLElement>("[data-id]"), marginOf)];
  });

  expect(made).toStrictEqual([["Note: Plan"], "100px 0px 0px 200px"]);
  expect(moved).toStrictEqual([3, "160px 0px 0px 250px"]);
  expect(undone).toStrictEqual([[["Note: Plan"], ["100px 0px 0px 200px"]], [["Note"], ["100px 0px 0px 200px"]], [[], []]]);
});

test("[BOARD-20] a drag that is given up with Escape writes nothing, and shows the board as it was", async () => {
  const board = await editBoard([NOTE]);
  const before = marginOf(nodeOf(board, "a"));
  lieUnder(board, "a");
  hold(board, [[500, 300], [600, 400]]);
  const dragged = marginOf(nodeOf(board, "a"));
  pressOn("Escape");
  await board.pass();

  expect([before, dragged, marginOf(nodeOf(board, "a")), savesOf(board)]).toStrictEqual(["0px", "100px 0px 0px 100px", "0px", 0]);
});

test("[BOARD-21] an undo takes back one's own move and leaves the words that another wrote since", async () => {
  const board = await editBoard([NOTE]);
  lieUnder(board, "a");
  drag(board, [[500, 300], [600, 400]]);
  await board.edit({ op: "set", root: "elements", id: "a", set: { text: "Ours" } });
  pressOn("z", { metaKey: true });

  expect([marginOf(nodeOf(board, "a")), toldIn(board)]).toStrictEqual(["0px", ["Note: Ours"]]);
});

test("[BOARD-20] words are saved once a person pauses, while they go on typing", async () => {
  const board = await editBoard([NOTE]);
  lieUnder(board, "a");
  click(board, [500, 300]);
  pressOn("Enter");
  type(board, "One");
  await board.pass(999);
  const early = savesOf(board);
  await board.pass(1);
  const paused = savesOf(board);
  type(board, "One two");
  pressInField(board, "Escape");
  await board.pass();

  expect([early, paused, savesOf(board), toldIn(board)]).toStrictEqual([0, 1, 2, ["Note: One two"]]);
});

test("[WHITEBOARD-3] who may only read a board has no tools, and a drag moves the board", async () => {
  const board = await editBoard([NOTE], { access: "read" });
  lieUnder(board, "a");
  drag(board, [[500, 300], [600, 400]]);

  expect([board.element.querySelector(".bar"), marginOf(nodeOf(board, "a")), pressOn("s")]).toStrictEqual([null, "0px", false]);
});

test("[BOARD-33] an area selects what it touches, and nothing is written", async () => {
  const board = await editBoard([NOTE, one("b", "sticky", { at: [300, 0], size: [200, 100] }), one("c", "sticky", { at: [600, 0], size: [200, 100] })]);
  goToCorner(board);
  lieUnder(board);
  drag(board, [[190, 300], [250, 200], [310, 90]]);
  await board.pass();

  expect([outlinesIn(board), savesOf(board)]).toStrictEqual([["translate(0px) rotate(0deg)", "translate(300px) rotate(0deg)"], 0]);
});
