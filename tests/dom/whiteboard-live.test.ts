import { UI_INITIALIZE } from "@agentpages/protocol";
import { mountWhiteboardView } from "@agentpages/whiteboard";
import { expect, test } from "vitest";
import { bench, CAPABILITY, initialized } from "../support/client.ts";
import { setting } from "../support/drawn-boards.ts";
import { nodeOf, one, placeOf, type ViewedBoard, viewBoard } from "../support/whiteboard-view.ts";

const NOTE = one("a", "sticky", { text: "one" });

const statusOf = ({ element }: ViewedBoard): string | null | undefined => element.querySelector(".status")?.textContent;

test("[WHITEBOARD-1] a board that is there stays while the Store does not answer, and says that it may be old", async () => {
  const board = await viewBoard([NOTE]);
  await board.pass(2000);
  const loaded = statusOf(board);
  board.refused.add("agentpages/state/commits");
  await board.edit(setting("a", { text: "two" }));
  await board.pass(5000);
  const before = [statusOf(board), nodeOf(board, "a").textContent];
  board.refused.clear();
  await board.pass(5000);
  await board.pass(5000);

  expect([loaded, before]).toStrictEqual(["", ["Offline", "one"]]);
  expect([statusOf(board), nodeOf(board, "a").textContent]).toStrictEqual(["", "two"]);
});

test("[WHITEBOARD-1] a person who waits for a board is told so, and it is whole when it comes", async () => {
  const board = await viewBoard([NOTE], { leaves: ["agentpages/state/list"] });
  board.timers.advance(2000);
  const waiting = statusOf(board);
  board.answer();
  await board.pass();

  expect([waiting, statusOf(board), placeOf(board)]).toStrictEqual(["Loading…", "", [400, 200, 1]]);
});

test("[BOARD-17] a board is there without files, and its pictures are named", async () => {
  const board = await viewBoard([one("a", "picture", { file: "dusk", alt: "Dusk" })], { files: ["dusk"], lacks: "files" });
  const image = nodeOf(board, "a").querySelector("img");

  expect([image?.alt, image?.hasAttribute("src")]).toStrictEqual(["Dusk", false]);
});

const { state: _state, ...STATELESS } = CAPABILITY;

test("[WHITEBOARD-1] a view of a host without state says that it cannot open the board", async () => {
  const { host, ports } = bench();
  const element = document.createElement("div");
  const mounting = mountWhiteboardView(element, ports);
  await host.answer(UI_INITIALIZE, initialized(STATELESS));
  await mounting;

  expect(element.innerHTML).toBe('<p role="alert">This board could not be opened. Reload the page to try again.</p>');
});
