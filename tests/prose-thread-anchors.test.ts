import { proseModel } from "@agentpages/prose";
import { expect, test } from "vitest";
import { NAMES } from "./support/prose.ts";
import { commentedOn, threadsOf } from "./support/threads.ts";
import { idsOf, MAX_UPDATE_BYTES, refusalOf, writtenAs } from "./support/prose-live.ts";

const ANN = { id: "v-ann", name: "Ann" };

const ONE_PLACE = "A comment is on words, or on one block or one cell: name its `row` and its `col`.";

test.each<[string, (ids: string[]) => object]>([
  ["two blocks", (ids) => ({ blocks: ids })],
  ["a row without its column", (ids) => ({ blocks: ids.slice(1), row: 1 })],
  ["a column without its row", (ids) => ({ blocks: ids.slice(1), col: 1 })],
])("[COMMENTS-17] a comment on %s is refused", (...[, anchorOf]) => {
  const document = writtenAs("We ship\n\n| a | b |\n|---|---|\n| c | d |");
  const verdict = proseModel.edit(document, { by: ANN, maxUpdateBytes: MAX_UPDATE_BYTES, edit: { thread: "t1", anchor: anchorOf(idsOf(document)), names: NAMES } });

  expect(refusalOf(verdict)).toMatchObject({ code: "wrong_target", message: ONE_PLACE });
});

test("[COMMENTS-17] [COMMENTS-18] a comment on a block, and one on a cell of a table, carry the words there", () => {
  const document = writtenAs("We ship\n\n| a | b |\n|---|---|\n| c | d |");
  const [line = "", table = ""] = idsOf(document);
  commentedOn(document, ["t1", { blocks: [line] }]);
  commentedOn(document, ["t2", { blocks: [table], row: 2, col: 2 }]);

  expect(threadsOf(document)).toStrictEqual({ t1: "We ship", t2: "d" });
});
