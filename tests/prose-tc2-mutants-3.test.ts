import { edit, printMarkdown, schema } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";

const appliedDoc = (doc: Node, op: DocOp): Node => {
  const outcome = edit(doc, { ops: [op], random: () => 0.25, names: { tabs: [], enums: [], people: [], me: "me" } });
  if ("refusal" in outcome) throw new Error(outcome.refusal.message);
  return outcome.transform.doc;
};

test("[PROSE-44] inserting an atom-only markdown chip at the start or end of a block inserts it inline", () => {
  const initial = schema.node("doc", null, [schema.node("textblock", { id: "p1" }, [schema.text("Alpha")])]);
  const atEnd = appliedDoc(initial, { op: "insert", at: { blocks: ["p1"] }, side: "end", content: { markdown: ":date[2026-10-15]" } });
  const atStart = appliedDoc(initial, { op: "insert", at: { blocks: ["p1"] }, side: "start", content: { markdown: ":date[2026-10-15]" } });

  expect(atEnd.childCount).toBe(1);
  expect(printMarkdown(atEnd.children)).toBe("Alpha:date[2026-10-15]");
  expect(atStart.childCount).toBe(1);
  expect(printMarkdown(atStart.children)).toBe(":date[2026-10-15]Alpha");
});
