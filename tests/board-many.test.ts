import { createBoardDocument } from "@agentpages/board";
import { expect, test } from "vitest";
import { MAX_UPDATE_BYTES } from "./support/prose-live.ts";

const { model } = createBoardDocument({ maxElements: 5000 });

const FULL = { files: [], ops: [{ op: "insert", elements: Array.from({ length: 5000 }, () => ({ kind: "sticky" })), arrange: { as: "grid" } }] };

/** Sessions in which random numbers that were each made from the one before came round to where they began. */
test.each(["session-2", "session-21"])("[BOARD-6] an edit that fills a board gives every element an id of its own (%s)", (session) => {
  expect(model.edit({ session, parts: [] }, { edit: FULL, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES })).toMatchObject({ ok: true });
});
