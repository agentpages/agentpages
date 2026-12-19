import { edit, printMarkdown, schema } from "@agentpages/prose";
import type { DocOp } from "@agentpages/protocol";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";

const appliedDoc = (doc: Node, op: DocOp): Node => {
  const outcome = edit(doc, { ops: [op], random: () => 0.25, names: { tabs: [], enums: [], people: [], me: "me" }, by: { id: "agent" } });
  if ("refusal" in outcome) throw new Error(outcome.refusal.message);
  return outcome.transform.doc;
};

test("[PROSE-44] inserting an atom-only markdown chip inline at start, end, or mid-paragraph keeps one block", () => {
  const initial = schema.node("doc", null, [schema.node("textblock", { id: "p1" }, [schema.text("Alpha Beta")])]);
  const atEnd = appliedDoc(initial, { op: "insert", at: { blocks: ["p1"] }, side: "end", content: { markdown: ":date[2026-10-15]" } });
  const atStart = appliedDoc(initial, { op: "insert", at: { blocks: ["p1"] }, side: "start", content: { markdown: ":date[2026-10-15]" } });
  const mid = appliedDoc(initial, { op: "insert", at: { find: "Beta" }, side: "before", content: { markdown: ":date[2026-10-15]" } });

  expect([atEnd.childCount, printMarkdown(atEnd.children)]).toStrictEqual([1, "Alpha Beta:date[2026-10-15]"]);
  expect([atStart.childCount, printMarkdown(atStart.children)]).toStrictEqual([1, ":date[2026-10-15]Alpha Beta"]);
  expect([mid.childCount, printMarkdown(mid.children)]).toStrictEqual([1, "Alpha :date[2026-10-15]Beta"]);
});
