import { expect, test } from "vitest";
import { drag, editFromCorner, lieUnder, outlinesIn, savesOf } from "../support/board-hands.ts";
import { inside, type Viewing } from "../support/opened-view.ts";
import { nodeOf, one, paintedIn, pressOn, type ViewedBoard } from "../support/whiteboard-view.ts";

const COMMIT = "agentpages/state/commit";

const open = (viewing: Viewing = {}): Promise<ViewedBoard> => editFromCorner([one("a", "sticky", { at: [0, 0], size: [100, 100] }), one("b", "sticky", { at: [0, 300], size: [100, 100] })], viewing);

/** Moves the first note to the right by some px. */
const move = (board: ViewedBoard, by: number): void => {
  lieUnder(board, "a");
  drag(board, [[50, 50], [60, 50], [50 + by, 50]], { altKey: false, ctrlKey: true });
};

const leftOf = (board: ViewedBoard): string => nodeOf(board, "a").style.margin;

const statusOf = ({ element }: ViewedBoard): string => inside(element, ".status").textContent;

test("[BOARD-35] a change that the Store refuses is gone, and said so until the next one", async () => {
  const board = await open();
  move(board, 133);
  await board.pass();
  board.denied.set(COMMIT, "LimitExceeded");
  move(board, 333);
  const shown = leftOf(board);
  await board.pass();
  const after = [leftOf(board), statusOf(board), outlinesIn(board).length];
  pressOn("z", { metaKey: true });
  const undone = leftOf(board);
  board.denied.clear();
  move(board, 233);
  await board.pass();

  expect([shown, after, undone]).toStrictEqual(["0px 0px 0px 466px", ["0px 0px 0px 133px", "Your last change could not be saved.", 1], "0px 0px 0px 133px"]);
  expect([leftOf(board), statusOf(board), savesOf(board)]).toStrictEqual(["0px 0px 0px 366px", "", 3]);
});

test.each(["Unauthenticated", "Forbidden", "NotFound"] as const)("[BOARD-35] when the Store answers %s the change is gone, and nothing more can be changed", async (denial) => {
  const board = await open();
  board.denied.set(COMMIT, denial);
  move(board, 133);
  await board.pass();
  const after = [leftOf(board), statusOf(board), board.element.querySelector(".bar")];
  pressOn("Backspace");
  move(board, 133);

  expect(after).toStrictEqual(["0px", "Read only. Your last changes are not saved.", null]);
  expect([leftOf(board), paintedIn(board), savesOf(board)]).toStrictEqual(["0px", "a b", 1]);
});

test("[BOARD-35] a change that waits for the Store is kept, said when it takes long, and saved once", async () => {
  const board = await open({ leaves: [COMMIT] });
  move(board, 133);
  await board.pass(1999);
  const early = statusOf(board);
  await board.pass(1);
  const late = statusOf(board);
  board.answer();
  await board.pass();

  expect([early, late, statusOf(board), leftOf(board)]).toStrictEqual(["", "Saving…", "", "0px 0px 0px 133px"]);
});

test("[REL-21] a person whose change gets no answer is told that they are offline, until it is saved", async () => {
  const board = await open();
  board.denied.set(COMMIT, "Unavailable");
  move(board, 133);
  await board.pass();
  const offline = statusOf(board);
  board.denied.clear();
  await board.pass(5000);

  expect([offline, statusOf(board), leftOf(board)]).toStrictEqual(["Offline, will save when reconnected", "", "0px 0px 0px 133px"]);
});
