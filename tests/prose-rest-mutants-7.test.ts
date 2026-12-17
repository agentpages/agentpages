import { Fragment, type Node, Slice } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { againOf, blocksIn, insertBlocks, parseMarkdown, proseModel, schema, startOf, stepsWritten, TEXT } from "@agentpages/prose";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { docFrom, doneBy, editedIn, idAt, markerOf, mergedInto, readText, writtenAs } from "./support/prose-live.ts";

const makeCell = (column: string, [id, text]: [string, string]): Node =>
  schema.node("cell", { column }, [schema.node("textblock", { id }, [schema.text(text)])]);

const seededDoc = (nodes: readonly Node[]): Y.Doc => {
  const yjs = new Y.Doc();
  insertBlocks(yjs.getText(TEXT), [0, nodes]);
  return yjs;
};

test("[DOC-28] [DOC-32] [PROSE-1] markdown tables parse spaced self-closing breaks and multi-digit multi-space ordered items, and toggles accept attributes", () => {
  const parsed = parseMarkdown("| h |\n|---|\n| one<br />two |\n| 10.  ten |").blocks[0];
  const breakCell = parsed?.child(1).child(0).child(0);
  const itemCell = parsed?.child(2).child(0).child(0);
  const toggleBlocks = parseMarkdown("<details open><summary>Title</summary>\n\nBody\n\n</details>").blocks;

  expect(breakCell?.textContent).toBe("one\ntwo");
  expect([itemCell?.attrs.kind, itemCell?.attrs.start, itemCell?.textContent]).toStrictEqual(["ordered", 10, "ten"]);
  expect(toggleBlocks.map((block): [unknown, unknown, string] => [block.attrs.kind, block.attrs.depth, block.textContent])).toStrictEqual([
    ["toggle", 0, "Title"],
    ["paragraph", 1, "Body"],
  ]);
});

test("[PROSE-33] [DOC-27] splitting a paragraph around a new table preserves the second half's letter identities", () => {
  const before = schema.node("doc", null, [schema.node("textblock", { id: "p1" }, [schema.text("hello world")])]);
  const yjs = seededDoc(before.children);
  const text = yjs.getText(TEXT);
  const worldId = idAt(text, 6);
  const inserted = schema.node("table", { id: "t1" }, [schema.node("row", { id: "r1" }, [makeCell("c1", ["pc", "x"])])]);
  const split = new Transform(before).replace(6, 7, new Slice(Fragment.from([schema.node("textblock", { id: "p1" }), inserted, schema.node("textblock", { id: "p2" })]), 1, 1));
  stepsWritten(text, [[split], { most: 10_000 }]);
  const afterBlocks = blocksIn(text);
  const secondAt = startOf(afterBlocks.slice(0, 2));

  expect(afterBlocks.map((node) => node.type.name)).toStrictEqual(["textblock", "table", "textblock"]);
  expect(idAt(text, secondAt)).toStrictEqual(worldId);
});

test("[PROSE-19] [LIVE-18] replacing a word in one block keeps unchanged middle letter identities", () => {
  const document = writtenAs("a hello world b");
  const middleBefore = idAt(docFrom(proseModel.state(document)).getText(TEXT), 2);
  editedIn(document, { op: "replace", target: { find: "a hello world b" }, content: { text: "c hello world d" } });
  const middleAfter = idAt(docFrom(proseModel.state(document)).getText(TEXT), 2);

  expect(readText(document)).toContain("c hello world d");
  expect(middleAfter).toStrictEqual(middleBefore);
});

test("[PROSE-12] [LIVE-18] admit accepts a non-overlapping adjacent again entry whose copy immediately precedes its source", () => {
  const document = writtenAs("x");
  const writer = docFrom(proseModel.state(document));
  writer.clientID = 77;
  const before = Y.encodeStateVector(writer);
  writer.transact(() => {
    const text = writer.getText(TEXT);
    text.insert(0, "ab");
    const copy = idAt(text, 0);
    const source = idAt(text, 1);
    againOf(writer).set(`${String(copy.client)}.${String(copy.clock)}`, `1.${String(source.client)}.${String(source.clock)}`);
  });
  const verdict = proseModel.merge(document, { update: Y.encodeStateAsUpdate(writer, before), by: { id: "user" } });

  expect(verdict.ok).toBe(true);
});

test("[LIVE-18] [DOC-27] merging a table cell alongside loose trailing text keeps the table whole", () => {
  const document = writtenAs("| a |\n|---|\n| 1 |");
  const update = doneBy(document, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: "c2" }));
    text.insert(text.length, "loose");
  });
  mergedInto(document, update);

  expect(readText(document)).toContain("loose");
});

test("[LIVE-18] [PROSE-46] adding a large column while deleting a trailing block falls back cleanly without crashing", () => {
  const firstTable = schema.node("table", { id: "t1" }, [schema.node("row", { id: "r1" }, [makeCell("c1", ["p1", "a"])])]);
  const extra = schema.node("textblock", { id: "pExtra" }, [schema.text("tail")]);
  const before = schema.node("doc", null, [firstTable, extra]);
  const yjs = seededDoc(before.children);
  const bigger = schema.node("table", { id: "t1" }, [schema.node("row", { id: "r1" }, [makeCell("c1", ["p1", "a"]), makeCell("c2", ["p2", "b".repeat(120)])])]);
  const tr = new Transform(before).replaceWith(0, before.content.size, bigger);
  stepsWritten(yjs.getText(TEXT), [[tr], { most: 80 }]);

  expect(blocksIn(yjs.getText(TEXT)).map((node) => node.type.name)).toStrictEqual(["table"]);
});
