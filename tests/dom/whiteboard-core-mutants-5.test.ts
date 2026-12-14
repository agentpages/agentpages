import { createBoardDocument } from "@agentpages/board";
import { BOARD } from "@agentpages/protocol";
import { mountWhiteboardView, whiteboardType } from "@agentpages/whiteboard";
import { expect, test } from "vitest";
import { hold, letGo } from "../support/board-hands.ts";
import { boardWriter, inserting } from "../support/drawn-boards.ts";
import { layOut } from "../support/layout.ts";
import { inside, openStoredView } from "../support/opened-view.ts";
import { storePage } from "../support/stored-page.ts";
import { asWorkedIn } from "../support/worked-in.ts";

const sticky = (id: string): { id: string; kind: string; set: Record<string, unknown> } => ({ id, kind: "sticky", set: { at: [0, 0], size: [100, 100], text: id } });

test("[WHITEBOARD-2] lifting stops above 600 overlapping elements", async () => {
  layOut();
  asWorkedIn();
  const models = new Map([[BOARD, createBoardDocument({ maxElements: 650 }).model]]);
  const [stored, write] = [await storePage({ type: whiteboardType("<!doctype html>"), ports: { models } }), boardWriter()];
  await stored.commit(write(inserting(...Array.from({ length: 600 }, (_, i) => sticky(`n${String(i)}`)))));
  const view = await openStoredView(stored, { mount: mountWhiteboardView, models: models.keys(), access: "write" });
  const board = {
    ...stored,
    ...view,
    edit: async (...ops: Parameters<typeof write>) => {
      await stored.commit(write(...ops));
      await view.pass();
    },
  };
  const node = inside(board.element, '[data-id="n0"]');
  document.elementFromPoint = () => node;
  hold(board, [[10, 10], [20, 20]]);
  const at600 = Object.hasOwn(node.dataset, "lifted");
  letGo(board, [20, 20]);
  await board.edit(inserting(sticky("n600")));
  hold(board, [[10, 10], [20, 20]]);
  const at601 = Object.hasOwn(node.dataset, "lifted");
  letGo(board, [20, 20]);

  expect([at600, at601]).toStrictEqual([true, false]);
});
