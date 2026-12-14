import { expect, test } from "vitest";
import { blocksIn, proseModel } from "@agentpages/prose";
import { docFrom, doneBy, editedIn, idsOf, kept, mergedInto, readText, writtenAs } from "./support/prose-live.ts";
import { bullet, cell, END, partsPut, rowPart, TABLE } from "./support/table-parts.ts";

test("[DOC-28] [DOC-33] ruled pipe row without header rule keeps all unescaped columns", () => {
  const doc = writtenAs("| a | b |\n|---|---|\n| c | d |");
  const [tableId = ""] = idsOf(doc);
  editedIn(doc, { op: "insert", at: { blocks: [tableId], row: 2 }, side: "after", content: { markdown: "| left | right |" } });
  const row = blocksIn(docFrom(proseModel.state(doc)).getText("prose"))[0]?.child(2);
  expect([row?.child(0).textContent, row?.child(1).textContent]).toStrictEqual(["left", "right"]);
});

test("[PROSE-33] [LIVE-18] seam step after an earlier edit uses its post-document rather than the pre-edit document", () => {
  const doc = writtenAs("ab");
  editedIn(
    doc,
    { op: "insert", at: { root: true }, side: "start", content: { text: "lead" } },
    { op: "replace", target: { find: "ab" }, content: { markdown: "first\n\nsecond" } },
  );
  const texts = blocksIn(docFrom(proseModel.state(doc)).getText("prose")).map((node) => node.textContent);
  expect(texts).toStrictEqual(["lead", "first", "second"]);
});

test("[DOC-27] [PROSE-46] loose row between two real rows rescues its text into the preceding row", () => {
  const store = kept();
  mergedInto(
    store,
    doneBy(store, (text) => {
      partsPut(text, [TABLE, rowPart("r1"), cell("c1"), "one", bullet("b1"), rowPart(""), "stray", bullet("b2"), rowPart("r2"), cell("c1"), "two", bullet("b3"), END]);
    }),
  );
  expect(readText(store)).toContain("- one<br>- stray");
  expect(readText(store)).not.toContain("stray<br>- two");
});

test("[DOC-28] [DOC-33] table cell accepts an ordered list via markdown", () => {
  const doc = writtenAs("| a |\n|---|\n| b |");
  const [tableId = ""] = idsOf(doc);
  editedIn(doc, { op: "replace", target: { blocks: [tableId], row: 2, col: 1 }, content: { markdown: "1. first" }, force: true });
  const slot = blocksIn(docFrom(proseModel.state(doc)).getText("prose"))[0]?.child(1).child(0);
  expect([slot?.child(0).attrs.kind, slot?.child(0).textContent]).toStrictEqual(["ordered", "first"]);
});
