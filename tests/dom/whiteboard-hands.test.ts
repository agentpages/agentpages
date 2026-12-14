import { expect, test } from "vitest";
import { click, drag, editBoard, editFromCorner, goToCorner, hold, letGo, lieUnder, NOTE, outlinesIn, pressInField, savesOf, type } from "../support/board-hands.ts";
import { canvasOf, nodeOf, one, paintedIn, placeOf, pressOn, toldIn, touch } from "../support/whiteboard-view.ts";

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
  const dragged = nodeOf(board, "a").style.transform;
  pressOn("Escape");
  await board.pass();

  expect([before, dragged, nodeOf(board, "a").style.transform, savesOf(board)]).toStrictEqual(["0px", "translate(100px, 100px)", "", 0]);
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

test("[BOARD-38] an area selects what it touches, and nothing is written", async () => {
  const board = await editBoard([NOTE, one("b", "sticky", { at: [300, 0], size: [200, 100] }), one("c", "sticky", { at: [600, 0], size: [200, 100] })]);
  goToCorner(board);
  lieUnder(board);
  drag(board, [[190, 300], [250, 200], [310, 90]]);
  await board.pass();

  expect([outlinesIn(board), savesOf(board)]).toStrictEqual([["translate(0px) rotate(0deg)", "translate(300px) rotate(0deg)"], 0]);
});

test.each([["select", "v"], ["note", "s"]])("[WHITEBOARD-2] a second finger gives up what the first one did with the tool %s, and both move the board", async (_, key) => {
  const board = await editFromCorner([one("a", "sticky", { at: [0, 0], size: [100, 100] })]);
  pressOn(key);
  lieUnder(board, "a");
  hold(board, [[50, 50], [60, 80], [73, 263]], { pointerType: "touch" });
  touch(board, "down", { at: [173, 263], pointerId: 2 });
  const back = [nodeOf(board, "a").style.margin, paintedIn(board)];
  touch(board, "move", { at: [93, 283], pointerId: 1 });
  touch(board, "move", { at: [193, 283], pointerId: 2 });
  touch(board, "up", { at: [193, 283], pointerId: 2 });
  touch(board, "up", { at: [93, 283], pointerId: 1 });
  await board.pass();

  expect([back, placeOf(board), savesOf(board), paintedIn(board)]).toStrictEqual([["0px", "a"], [20, 20, 1], 0, "a"]);
});

test("[WHITEBOARD-7] a board stays where it is while a person drags an element out of sight, though it was whole until then", async () => {
  const board = await editBoard([NOTE]);
  const before = placeOf(board);
  lieUnder(board, "a");
  drag(board, [[50, 50], [60, 80], [5000, 50]]);
  const after = placeOf(board);
  pressOn("z", { metaKey: true });

  expect([after, placeOf(board)]).toStrictEqual([before, before]);
});

test("[WHITEBOARD-7] what is dragged keeps its place in the order of painting, under what lies over it", async () => {
  const board = await editFromCorner([["under", 0], ["a", 0], ["over", 50], ["further", 120], ["apart", 800]].map(([id, x]) => one(String(id), "sticky", { at: [x, 0], size: [100, 100] })));
  const lifted = (): string[] => ["under", "a", "over", "further", "apart"].filter((id) => Object.hasOwn(nodeOf(board, id).dataset, "lifted"));
  lieUnder(board, "a");
  hold(board, [[20, 50], [20, 60], [20, 80]]);
  const held = lifted();
  letGo(board, [20, 80]);

  expect([held, lifted()]).toStrictEqual([["a", "over", "further"], []]);
});
