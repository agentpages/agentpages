import { againOf, blocksIn, edit, type EditResult, gridOf, insertBlocks, parseMarkdown, schema, slotAt, startOf, stepsWritten, TEXT, withLines } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { AttrStep, type Step, Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import * as Y from "yjs";
import { idAt, keyOf } from "./support/prose-live.ts";

const appliedOf = (result: EditResult): Transform => {
  if (!("transform" in result)) throw new Error("Edit refused");
  return result.transform;
};

const isIdStep = (step: Step): boolean => step instanceof AttrStep && step.attr === "id";

const makeCell = (text: string, attrs: Record<string, unknown> = {}): Node =>
  schema.node("cell", attrs, [schema.node("textblock", { id: `p_${text}` }, [schema.text(text)])]);

const singleColTable = (): Node =>
  schema.node("table", { id: "t1", header: true }, [
    schema.node("row", { id: "r1" }, [makeCell("a", { column: "c1" })]),
    schema.node("row", { id: "r2" }, [makeCell("b", { column: "c1" })]),
  ]);

const twoColTable = (): Node =>
  schema.node("table", { id: "t1", header: true }, [
    schema.node("row", { id: "r1" }, [makeCell("a", { column: "c1" }), makeCell("c", { column: "c2" })]),
    schema.node("row", { id: "r2" }, [makeCell("b", { column: "c1" }), makeCell("d", { column: "c2" })]),
  ]);

test("[DOC-27] left-aligned markdown table column leaves cell align unset", () => {
  const [table] = parseMarkdown("| a |\n| :--- |\n| b |").blocks;
  expect(table?.child(0).child(0).attrs.align).toBeNull();
});

test("[DOC-27] adding a row below a spanning header inherits column attributes from a single-column cell", () => {
  const table = schema.node("table", { id: "t1", header: true }, [
    schema.node("row", { id: "r1" }, [makeCell("span", { colspan: 2, column: "wide", align: "right" })]),
    schema.node("row", { id: "r2" }, [makeCell("left", { column: "c1", align: "center" }), makeCell("right", { column: "c2" })]),
  ]);
  const added = withLines(gridOf(table), { axis: "row", at: 2, count: 1 });
  const cell = slotAt(added, { row: 2, col: 0 })?.node;
  expect([cell?.attrs.column, cell?.attrs.align]).toStrictEqual(["c1", "center"]);
});

test("[DOC-27] [PROSE-46] edit assigns ids to inserted heading, table, rows, and cells in one step while keeping attrs", () => {
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "p0" }, [schema.text("top")])]);
  let seed = 1;
  const random = (): number => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
  const transform = appliedOf(edit(doc, { ops: [{ op: "insert", at: { root: true }, side: "end", content: { markdown: "## Title\n\n| a |\n|---|\n| b |" } }], random, names: { me: "", people: [], enums: [], tabs: [] }, by: { id: "agent" } }));
  expect(transform.steps.filter(isIdStep)).toHaveLength(0);
  const heading = transform.doc.child(1);
  const table = transform.doc.child(2);
  expect([heading.attrs.kind, heading.attrs.level, typeof heading.attrs.id]).toStrictEqual(["heading", 2, "string"]);
  expect([table.attrs.header, typeof table.attrs.id, typeof table.child(0).attrs.id, typeof table.child(0).child(0).child(0).attrs.id]).toStrictEqual([true, "string", "string", "string"]);
});

const seeded = (children: readonly Node[]): { yjs: Y.Doc; text: Y.Text; doc: Node } => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const doc = schema.node("doc", null, children);
  insertBlocks(text, [0, doc.children]);
  return { yjs, text, doc };
};

test("[LIVE-18] [PROSE-19] moving a stray table end marker past its table pairs the stray end marker separately", () => {
  const [table, stray] = [singleColTable(), schema.node("end")];
  const { yjs, text, doc } = seeded([table, stray]);
  stepsWritten(text, [[new Transform(doc).delete(0, doc.content.size).insert(0, [stray, table])], { most: Infinity }]);
  expect(againOf(yjs).has(keyOf(idAt(text, 0)))).toBe(true);
});

test("[LIVE-18] [PROSE-19] rewriting a table with added columns across multiple saves records no again-entry for the table marker", () => {
  const [table, para] = [singleColTable(), schema.node("textblock", { id: "p9" }, [schema.text("stay")])];
  const { yjs, text, doc } = seeded([table, para]);
  stepsWritten(text, [[new Transform(doc).delete(0, table.nodeSize).insert(para.nodeSize, twoColTable())], { most: 1200 }]);
  expect(blocksIn(text).map((node) => node.type.name)).toStrictEqual(["textblock", "table"]);
  expect(againOf(yjs).has(keyOf(idAt(text, startOf([para]))))).toBe(false);
});

test("[LIVE-18] [PROSE-19] moving a block, editing its leading letter, and deleting it in one batch records no move", () => {
  const [moved, keep] = [schema.node("textblock", { id: "p1" }, [schema.text("ab")]), schema.node("textblock", { id: "p0" }, [schema.text("keep")])];
  const { yjs, text, doc } = seeded([moved, keep]);
  const first = new Transform(doc).delete(0, moved.nodeSize).insert(keep.nodeSize, moved);
  const second = new Transform(first.doc).insert(keep.nodeSize + 1, schema.text("x"));
  const third = new Transform(second.doc).delete(keep.nodeSize, second.doc.content.size);
  stepsWritten(text, [[first, second, third], { most: Infinity }]);
  expect([blocksIn(text).map((node) => node.textContent), againOf(yjs).size]).toStrictEqual([["keep"], 0]);
});
