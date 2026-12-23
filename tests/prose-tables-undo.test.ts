import { proseModel, runsIn } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { editedIn, idsOf, type Kept, linesOf, personAt, save, writtenAs } from "./support/prose-live.ts";

const TABLE = ["| a | b |", "|---|---|", "| c | d |", "| e | f |"];

/** Where each marker of a type begins in a text, and where the next of some types does. */
const partsOf = (text: Y.Text, [type, ...next]: string[]): [number, number][] => {
  const runs = runsIn(text).map(({ marker, start }) => ({ type: String(marker?.get("type")), start }));
  return runs.flatMap((run, at): [number, number][] => (run.type === type ? [[run.start, runs.slice(at + 1).find((other) => next.includes(other.type))?.start ?? text.length]] : []));
};

const removeRow =
  (row: number) =>
  (text: Y.Text): void => {
    const [from, to] = partsOf(text, ["row", "row", "end"])[row] ?? [0, 0];
    text.delete(from, to - from);
  };

const removeColumn =
  (column: number) =>
  (text: Y.Text): void => {
    const cells = partsOf(text, ["cell", "cell", "row", "end"]).filter((_, at) => at % 2 === column);
    for (const [from, to] of cells.toReversed()) text.delete(from, to - from);
  };

/** The Store makes a document an earlier version, and this one again, which writes it anew. */
const writeAnew = (document: Kept): void => {
  const state = proseModel.state(document);
  save(document, proseModel.restore(document, []));
  save(document, proseModel.restore(document, [state]));
};

/** What a document is once a person removed something, another one changed all of it, and the person undid that. */
const undone = (document: Kept, [remove, meanwhile]: [(text: Y.Text) => void, (document: Kept) => void]): string[] => {
  const { text, history, save: send } = personAt(document);
  remove(text);
  send();
  meanwhile(document);
  Y.applyUpdate(text.doc ?? new Y.Doc(), proseModel.state(document), "store");
  history.undo();
  send();
  return linesOf(document);
};

test.each<[string, (text: Y.Text) => void]>([
  ["the header row", removeRow(0)],
  ["a row", removeRow(1)],
  ["the last row", removeRow(2)],
  ["the first column", removeColumn(0)],
  ["the last column", removeColumn(1)],
])("[PROSE-25] %s that a person removed comes back where it was when they undo that, after a restore wrote the table anew", (_, remove) => {
  expect(undone(writtenAs(["before", "", ...TABLE, "", "after"].join("\n")), [remove, writeAnew])).toStrictEqual(["before", ...TABLE, "after"]);
});

/** The Store makes a document one that never had the table. */
const restoreWithout = (document: Kept): void => { save(document, proseModel.restore(document, [proseModel.state(writtenAs("before"))])); };

test("[PROSE-25] a row that comes back when its table is gone leaves its words as paragraphs", () => {
  const document = writtenAs(["before", "", ...TABLE, "", "after"].join("\n"));

  expect(undone(document, [removeRow(1), restoreWithout]).toSorted()).toStrictEqual(["before", "c", "d"]);
});

/** The Store writes the table anew, and an agent adds a line to the first cell of a row. */
const lineAdded = (document: Kept): void => {
  writeAnew(document);
  editedIn(document, { op: "insert", at: { blocks: [idsOf(document)[1] ?? ""], row: 2, col: 1 }, side: "end", content: { markdown: "\n\nmore" } });
};

test("[PROSE-25] a cell that a person removed comes back after the whole cell before it, though an agent added a line to that one", () => {
  const document = writtenAs(["before", "", ...TABLE, "", "after"].join("\n"));

  expect(undone(document, [removeColumn(1), lineAdded])).toStrictEqual(["before", "| a | b |", "|---|---|", "| c<br><br>more | d |", "| e | f |", "after"]);
});
