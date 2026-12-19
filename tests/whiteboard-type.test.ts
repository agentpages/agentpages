import { whiteboardType } from "@agentpages/whiteboard";
import { expect, test } from "vitest";
import { boardWriter, inserting } from "./support/drawn-boards.ts";
import { call, errorOf, HTML, op, world } from "./support/store.ts";
import { storeBoard } from "./support/whiteboard-view.ts";

test("[TYPES-1] [LIVE-15] a Store with the model takes the type, a board of it, and what an agent draws", async () => {
  const { commit } = await storeBoard();
  const written = commit(boardWriter()(inserting({ id: "a", kind: "sticky" })));

  await expect(written).resolves.toBeUndefined();
});

test("[TYPES-1] the type has the one collection of a board", () => {
  const { typeId, title, description, guides, ...others } = whiteboardType(HTML);

  expect({ typeId, title, others }).toStrictEqual({ typeId: "whiteboard", title: "Whiteboard", others: { collections: { board: { live: "board" } }, exports: {}, content: { html: HTML } } });
  expect({ description, topics: Object.keys(guides) }).toStrictEqual({ description: expect.stringMatching(/notes, diagrams and drawings/u) as unknown, topics: ["drawing", "editing"] });
});

test("[LIVE-15] a Store without the model of a board does not take the type", async () => {
  expect(errorOf(await call(world(), ["types_publish", { ...whiteboardType(HTML), opId: op(901), baseVersion: 0 }]))).toBe("InvalidParams");
});
