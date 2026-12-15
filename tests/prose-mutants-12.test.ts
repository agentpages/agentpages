import { againOf, blocksIn, insertBlocks, parseMarkdown, schema, startOf, stepsWritten, TEXT } from "@agentpages/prose";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { idAt, keyOf } from "./support/prose-live.ts";

test("[DOC-15] markdown details tag with attributes parses as a toggle", () => {
  const { blocks } = parseMarkdown("<details open><summary>Title</summary>\n\nbody\n</details>");
  expect([blocks[0]?.attrs.kind, blocks[0]?.textContent, blocks[1]?.textContent, blocks[1]?.attrs.depth]).toStrictEqual(["toggle", "Title", "body", 1]);
});

test("[DOC-7] inline HTML comment containing a formatting tag does not style following text", () => {
  const [block] = parseMarkdown("a <!-- <u> -->hello<!-- </u> --> b").blocks;
  expect(block?.children.some((child) => child.marks.length > 0)).toBe(false);
});

test("[LIVE-18] [PROSE-19] moving a reshaped table past stationary paragraphs across multiple saves records no again-entry for its table marker", () => {
  const oneCol = schema.node("table", { id: "tb1", header: true }, [
    schema.node("row", { id: "rw1" }, [schema.node("cell", { column: "cl1" }, [schema.node("textblock", { id: "tb_a" }, [schema.text("alpha")])])]),
  ]);
  const twoCol = schema.node("table", { id: "tb1", header: true }, [
    schema.node("row", { id: "rw1" }, [
      schema.node("cell", { column: "cl1" }, [schema.node("textblock", { id: "tb_a" }, [schema.text("alpha")])]),
      schema.node("cell", { column: "cl2" }, [schema.node("textblock", { id: "tb_b" }, [schema.text("beta")])]),
    ]),
  ]);
  const first = schema.node("textblock", { id: "st1" }, [schema.text("first")]);
  const second = schema.node("textblock", { id: "st2" }, [schema.text("second")]);
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const doc = schema.node("doc", null, [oneCol, first, second]);
  insertBlocks(text, [0, doc.children]);
  const moved = new Transform(doc).delete(0, oneCol.nodeSize).insert(first.nodeSize + second.nodeSize, twoCol);
  stepsWritten(text, [[moved], { most: 400 }]);
  expect(blocksIn(text).map((node) => node.type.name)).toStrictEqual(["textblock", "textblock", "table"]);
  expect(againOf(yjs).has(keyOf(idAt(text, startOf([first, second]))))).toBe(false);
});
