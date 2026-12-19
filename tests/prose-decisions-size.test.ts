import { canDecide, decided, decisionWritten, schema, weightOf } from "@agentpages/prose";
import type { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import type * as Y from "yjs";
import { asking, type Kept, mergedAs, personAt, refusalOf, save, worked, writtenAs } from "./support/prose-live.ts";
import { ANN, docOf, suggesting } from "./support/suggested.ts";

const START = "We ship on Friday.\n\nOld line\n\n| a | b |\n|---|---|\n| c | d |";

/** An editor's acceptance of a suggestion, Ann's word "ab" unless said, not yet written. */
const decisionOn = (document: Kept, suggestion = "sugg1"): { text: Y.Text; edit: Transform } => {
  const { text } = personAt(document, ANN);
  const edit = docOf(text);
  decided(edit, { suggestion, accept: true });
  return { text, edit };
};

/** What a decision weighs once written: the larger of its update and of what undoes it. */
const weightWritten = ({ text, edit }: { text: Y.Text; edit: Transform }): number => {
  let most = 0;
  text.doc?.on("update", (...[update, , , transaction]: [Uint8Array, unknown, unknown, Y.Transaction]) => { most = Math.max(update.length, weightOf(transaction)); });
  decisionWritten(text, [[edit], {}]);
  return most;
};

test("[PROSE-48] an editor makes an acceptance that weighs as many bytes as one update may, and not one that weighs one more", () => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(6, schema.text("ab"))]), by: ANN });
  const most = weightWritten(decisionOn(document));
  const { text, edit } = decisionOn(document);

  expect([most - 1, most].map((bytes) => canDecide(text, [[edit], bytes]))).toStrictEqual([false, true]);
});

test("[PROSE-48] an agent's decision that weighs as many bytes as one update may is made, and one byte fewer refuses it", () => {
  const document = writtenAs(START);
  ["Line 1", "Line 2"].forEach((markdown) => {
    save(document, worked(asking(document, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown } }], suggest: true })).change);
  });
  const accept = { ops: [{ op: "accept", suggestion: "all" }] };
  const most = weightWritten(decisionOn(document, "all"));

  expect([most - 1, most].map((bytes) => refusalOf(asking(document, accept, bytes)))).toMatchObject([{ code: "decision_too_large" }, "done"]);
});

