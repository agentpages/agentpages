import { spansOf, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { kept, mergedInto, readText } from "./support/prose-live.ts";
import { runAt } from "./support/runs.ts";
import { cell, END, partsPut, rowPart, TABLE } from "./support/table-parts.ts";

test("[PROSE-25] [PROSE-41] a cell written twice stays once, with the threads of both once each, and nothing else that the other says", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  partsPut(text, [TABLE, rowPart("r1"), cell("c1"), "a", { type: "textblock", id: "b1" }, cell("c1"), "b", { type: "textblock", id: "b2" }, END]);
  const run = (at: number): string => runAt(text, at);
  const spans = spansOf(yjs);
  spans.set("k1", { kind: "comment", thread: "t1", runs: run(2) });
  spans.set("k2", { kind: "comment", thread: "t1", runs: run(5) });
  spans.set("k3", { kind: "comment", thread: "t2", runs: run(5) });
  spans.set("k4", { kind: "set", s: "sugg1", by: "agent", to: { color: "green" }, runs: run(5) });
  const document = kept();
  mergedInto(document, Y.encodeStateAsUpdate(yjs));

  expect(readText(document, "outline")).toContain("(row 1 col 1: comment=t2, comment=t1) | a b |");
});
