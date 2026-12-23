import { canDecide, decided, decisionWritten, schema, weightOf } from "@agentpages/prose";
import type { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import type * as Y from "yjs";
import { asking, type Kept, mergedAs, personAt, refusalOf, save, worked, writtenAs } from "./support/prose-live.ts";
import { ANN, docOf, suggesting } from "./support/suggested.ts";

const START = "We ship on Friday.\n\nOld line\n\n| a | b |\n|---|---|\n| c | d |";

/** An editor's decision on a suggestion, an acceptance of Ann's word "ab" unless said, not yet written. */
const decisionOn = (document: Kept, { suggestion = "sugg1", accept = true }: { suggestion?: string; accept?: boolean }): { text: Y.Text; edit: Transform } => {
  const { text } = personAt(document, ANN);
  const edit = docOf(text);
  decided(edit, { suggestion, accept });
  return { text, edit };
};

/** What a decision weighs once written: the larger of its update and of what undoes it. */
const weightWritten = ({ text, edit }: { text: Y.Text; edit: Transform }): number => {
  let most = 0;
  text.doc?.on("update", (...[update, , , transaction]: [Uint8Array, unknown, unknown, Y.Transaction]) => { most = Math.max(update.length, weightOf(transaction)); });
  decisionWritten(text, [[edit], {}]);
  return most;
};

test.each([true, false])("[PROSE-48] an editor makes a decision that weighs as many bytes as one update may, and not one that weighs one more (accepted: %s)", (accept) => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(6, schema.text("ab"))]), by: ANN });
  const most = weightWritten(decisionOn(document, { accept }));
  const { text, edit } = decisionOn(document, { accept });

  expect([most - 1, most].map((bytes) => canDecide(text, [[edit], bytes]))).toStrictEqual([false, true]);
});

test.each([["accept", true], ["reject", false]] as const)("[PROSE-48] an agent's decision to %s that weighs as many bytes as one update may is made, and one byte fewer refuses it", (op, accept) => {
  const document = writtenAs(START);
  ["Line 1", "Line 2"].forEach((markdown) => {
    save(document, worked(asking(document, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }], suggest: true })).change);
  });
  const decision = { ops: [{ op, suggestion: "all" }] };
  const most = weightWritten(decisionOn(document, { suggestion: "all", accept }));

  expect([most - 1, most].map((bytes) => refusalOf(asking(document, decision, bytes)))).toMatchObject([{ code: "decision_too_large" }, "done"]);
});

