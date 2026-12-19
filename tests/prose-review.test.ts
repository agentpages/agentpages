import { expect, test } from "vitest";
import type { Node } from "prosemirror-model";
import { decided, edit } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import type { DocOp } from "@agentpages/protocol";
import { AGENT, counting, docFrom, markdownOf, NAMES, textOf } from "./support/prose.ts";

const ANN = { id: "v-ann", name: "Ann" };

const suggestedBy = (doc: Node, { by, ops }: { by: typeof ANN; ops: DocOp[] }): Node => {
  const result = edit(doc, { ops, random: counting(), names: NAMES, by, suggest: true });
  if (!("transform" in result)) throw new Error(result.refusal.message);
  return result.transform.doc;
};

const FRIDAY: DocOp = { op: "replace", target: { find: "Friday" }, content: { text: "Monday" } };

test("[PROSE-37] an agent's edit of a person's open suggestion is refused, with or without suggest, and of other words is not", () => {
  const doc = suggestedBy(docFrom("We ship on Friday. Tell Ana."), { by: ANN, ops: [FRIDAY] });
  const tries = [false, true].map((suggest) => edit(doc, { ops: [{ op: "delete", target: { find: "Monday" } }], random: counting(), names: NAMES, by: AGENT, suggest }));
  const elsewhere = edit(doc, { ops: [{ op: "replace", target: { find: "Ana" }, content: { text: "Bo" } }], random: counting(), names: NAMES, by: AGENT });

  expect(tries).toMatchObject([{ refusal: { error: "Conflict", code: "suggestion_open", opIndex: 0 } }, { refusal: { code: "suggestion_open" } }]);
  expect("transform" in elsewhere).toBe(true);
});

test("[PROSE-36] [PROSE-39] a person's suggestion reads with their name, and a block they remove whole is proposed whole", () => {
  const doc = suggestedBy(docFrom("Keep\n\nDrop this"), { by: ANN, ops: [{ op: "delete", target: { find: "Drop this" }, force: true }] });

  expect(markdownOf(doc)).toMatch(/^Keep\n<del s="\w+" by="Ann">Drop this<\/del>$/u);
  expect(textOf(doc, { kind: "outline" })).toMatch(/del=\w+ Drop this/u);
});

test("[PROSE-38] accepting what a suggestion removes, or rejecting what it adds, leaves no trace of it", () => {
  const doc = suggestedBy(docFrom("We ship on Friday.\n\nOld line"), { by: ANN, ops: [FRIDAY, { op: "delete", target: { find: "Old line" }, force: true }] });
  const [accepted, rejected] = [true, false].map((accept) => {
    const deciding = new Transform(doc);
    decided(deciding, { suggestion: "all", accept });
    return markdownOf(deciding.doc);
  });

  expect([accepted, rejected]).toStrictEqual(["We ship on Monday.", "We ship on Friday.\nOld line"]);
});
