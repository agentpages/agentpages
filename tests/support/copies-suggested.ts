import { AGAIN, decided, decisionWritten, proseModel, schema, spansOf } from "@agentpages/prose";
import * as Y from "yjs";
import { isObject } from "./json.ts";
import { docFrom, doneBy, type Kept, mergedAs, writtenAs } from "./prose-live.ts";
import { ANN, docOf, suggesting } from "./suggested.ts";

/** The id of the first letter of each entry of a document that says what was proposed. */
export const firstsOf = (document: Kept): string[] =>
  [...spansOf(docFrom(proseModel.state(document))).values()].filter(isObject).map((entry) => String(entry.runs).split(".").slice(0, 2).join("."));

/** A document in which Ann proposes the word "ab", and the id of its first letter. */
export const suggestedIn = (): { document: Kept; first: string } => {
  const document = writtenAs("one two");
  mergedAs(document, { update: suggesting(document, ["sugg1", ANN, (edit) => edit.insert(6, schema.text("ab"))]), by: ANN });
  const [first = ""] = firstsOf(document);
  return { document, first };
};

/** What an editor sends that takes decisions back, writes letters at the start and says which letters each run of them copies. */
export const copyingAll = (document: Kept, copies: readonly [string, string][]): Uint8Array =>
  doneBy(document, (text, yjs) => {
    for (const [key, entry] of spansOf(yjs)) if (isObject(entry) && entry.over === "gone") spansOf(yjs).delete(key);
    for (const [letters, first] of copies) {
      const next = Y.getState(yjs.store, yjs.clientID);
      text.insert(0, letters);
      yjs.getMap(AGAIN).set(`${String(yjs.clientID)}.${String(next)}`, `${String(letters.length)}.${first}`);
    }
  });

/** The same for one run. */
export const copying = (document: Kept, copy: [string, string]): Uint8Array => copyingAll(document, [copy]);

/** Leaves the document as a Store has it after a checkpoint. */
export const checkpointed = (document: Kept): void => { document.parts = [proseModel.state(document)]; };

/** Decides on a suggestion in an editor. */
export const deciding = (text: Y.Text, [suggestion, accept]: [string, boolean]): void => {
  const edit = docOf(text);
  decided(edit, { suggestion, accept });
  decisionWritten(text, [[edit], {}]);
};
