import { proseModel, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { blocksOf, docFrom, type Kept, markerOf, mergedInto, refusalOf, writtenAs } from "./support/prose-live.ts";

/** The editor of a person, who writes as a Yjs client of a number. */
const editorOf = (document: Kept, client: number): Y.Doc => Object.assign(docFrom(proseModel.state(document)), { clientID: client });

/** What someone does in their editor, as an update. */
const doneIn = (editor: Y.Doc, change: (text: Y.Text) => void): Uint8Array => {
  const known = Y.encodeStateVector(editor);
  editor.transact(() => { change(editor.getText(TEXT)); });
  return Y.encodeStateAsUpdate(editor, known);
};

const taken = { error: "InvalidParams", code: "writer_taken", message: expect.stringContaining("two editors write as one Yjs client") as unknown };

test("[LIVE-16] [PROSE-20] the writers of an update are the Yjs clients that bring something new", () => {
  const document = writtenAs("One");
  const [ann, ben] = [editorOf(document, 777), editorOf(document, 888)];
  const [first, second] = [doneIn(ann, (text) => { text.insert(1, "xy"); }), doneIn(ben, (text) => { text.insert(1, "z"); })];
  const third = doneIn(ann, (text) => { text.delete(0, 1); });
  const before = proseModel.writers(document, Y.mergeUpdates([first, second])).toSorted();
  mergedInto(document, first);

  expect([before, proseModel.writers(document, Y.mergeUpdates([first, second])), proseModel.writers(document, third)]).toStrictEqual([["777", "888"], ["888"], []]);
  expect(proseModel.writers(document, Uint8Array.from([9, 9]))).toStrictEqual([]);
});

/** What becomes of what a person types as a client that others wrote as first. */
const typedAfter = (squat: (text: Y.Text) => void, typed: (text: Y.Text) => void): unknown => {
  const document = writtenAs("One");
  const [ann, other] = [editorOf(document, 777), editorOf(document, 777)];
  mergedInto(document, doneIn(other, squat));
  const held = blocksOf(document);
  const refusal = refusalOf(proseModel.merge(document, doneIn(ann, typed)));
  expect(blocksOf(document)).toStrictEqual(held);
  return refusal;
};

const inserting =
  (letters: string) =>
  (text: Y.Text): void => {
    text.insert(1, letters);
  };

test.each([
  { held: "other letters", squat: inserting("SQUAT"), typed: inserting("words") },
  { held: "fewer other letters", squat: inserting("wo"), typed: inserting("xords") },
  { held: "some of the letters and others", squat: inserting("wordy"), typed: inserting("words") },
  { held: "a block", squat: (text: Y.Text) => { text.insertEmbed(1, markerOf({ type: "divider", id: "d1" })); }, typed: inserting("words") },
])("[PROSE-20] letters are refused where the document has $held of the same client", ({ squat, typed }) => {
  expect(typedAfter(squat, typed)).toMatchObject(taken);
});

test("[PROSE-20] letters that are sent again are the same letters, also once they were parted or deleted", () => {
  const document = writtenAs("One");
  const ann = editorOf(document, 777);
  const typed = doneIn(ann, inserting("ab\u{1F600}cd"));
  mergedInto(document, typed);
  const ben = editorOf(document, 888);
  mergedInto(document, doneIn(ben, (text) => {
    text.insert(4, "z");
    text.delete(1, 1);
  }));
  const held = blocksOf(document);
  const more = doneIn(ann, (text) => { text.insert(0, "x"); });

  expect(mergedInto(document, typed)).toBeNull();
  mergedInto(document, Y.mergeUpdates([typed, more]));
  expect(blocksOf(document)).toStrictEqual(held.map((block) => `x${block}`));
});

/** A document with the letters `abcdef`, typed as `ab` and `cdef`, with another's letter before the one at `parted`, and what was typed last. */
const partedAt = (parted: number, last: string): { document: Kept; typed: Uint8Array } => {
  const document = writtenAs("One");
  const [ann, again] = [editorOf(document, 777), editorOf(document, 777)];
  const [first] = [doneIn(ann, inserting("ab")), doneIn(again, inserting("ab"))];
  mergedInto(document, first);
  mergedInto(document, doneIn(ann, (text) => { text.insert(3, "cdef"); }));
  mergedInto(document, doneIn(editorOf(document, 888), (text) => { text.insert(1 + parted, "z"); }));
  return { document, typed: doneIn(again, (text) => { text.insert(3, last); }) };
};

/** The verdicts on what was typed last, for each place where another's letter parts the letters that the document has. */
const verdictsOn = (last: string): unknown[] =>
  [0, 1, 2, 3, 4, 5].map((parted) => {
    const { document, typed } = partedAt(parted, last);
    return refusalOf(proseModel.merge(document, typed));
  });

test("[PROSE-20] letters are compared with those that the document has, however they are parted", () => {
  expect(verdictsOn("cdef")).toStrictEqual(Array.from({ length: 6 }, () => "done"));
  expect(verdictsOn("cdeX")).toStrictEqual(Array.from({ length: 6 }, (): unknown => expect.objectContaining(taken)));
});

test("[PROSE-12] what someone writes before letters of their own, with another person's right after it, merges in one update", () => {
  const document = writtenAs("One");
  const ann = editorOf(document, 777);
  const typed = [doneIn(ann, (text) => { text.insert(3, "ae"); }), doneIn(ann, (text) => { text.insert(4, "b"); })];
  const ben = docFrom(Y.encodeStateAsUpdate(ann));
  typed.push(doneIn(ben, (text) => { text.insert(5, "Z"); }));
  mergedInto(document, Y.mergeUpdates(typed));

  expect(blocksOf(document)).toStrictEqual(["OneabZe"]);
});
