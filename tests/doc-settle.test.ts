import { blocksOf, docOf, nodeOf, schema } from "@agentpages/doc";
import type { Node } from "prosemirror-model";
import { type Step, Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { before, idsIn, paragraph, settled, touched } from "./support/doc.ts";

const LIST = ["a", "b", "c", "d"].map((id) => paragraph(id, [null, `${id}1`]));

/** Where each block is: its id and its parent. */
const outline = (doc: Node): string[] => blocksOf(doc).map(({ id, data }) => `${String(data.parent)}/${id}`);

test("a block moved from the end to the start is the only one that changes", () => {
  const { put, after } = touched(LIST, (transform) => {
    const last = transform.doc.child(3);
    transform.delete(before(transform.doc, 3), transform.doc.content.size).insert(0, last);
  });

  expect([put, idsIn(after)]).toStrictEqual([["d"], ["d", "a", "b", "c"]]);
});

test("a new line above a block leaves the block its id, and the blocks nested under it where they are", () => {
  const { put, after } = touched([paragraph("a", [null, "a"]), paragraph("child", ["a", "a"])], (transform) => transform.split(1));

  expect([put, outline(after)]).toStrictEqual([["fresh-1"], ["null/fresh-1", "null/a", "a/child"]]);
});

test("a block split in two keeps its id on the first part", () => {
  const { put, after } = touched([paragraph("one", [null, "a"])], (transform) => transform.split(2));

  expect([put, after.textContent, after.child(0).textContent]).toStrictEqual([["one", "fresh-1"], "one", "o"]);
});

test("a copy of a block gets its own id, and the block does not change", () => {
  const { put, removed, after } = touched(LIST, (transform) => transform.insert(transform.doc.content.size, transform.doc.child(1)));

  expect([put, removed, idsIn(after)]).toStrictEqual([["fresh-1"], [], ["a", "b", "c", "d", "fresh-1"]]);
});

test("the blocks nested under a block that is deleted stay siblings", () => {
  const blocks = [paragraph("a", [null, "a"]), paragraph("gone", ["a", "a"]), paragraph("one", ["gone", "a"]), paragraph("two", ["gone", "b"]), paragraph("in", ["two", "a"])];
  const { put, removed, after } = touched(blocks, (transform) => transform.delete(before(transform.doc, 1), before(transform.doc, 2)));

  expect([put, removed, outline(after)]).toStrictEqual([["one", "two"], ["gone"], ["null/a", "a/one", "a/two", "two/in"]]);
});

test("a block that becomes the last child of another leaves the other children as they are", () => {
  const blocks = [paragraph("a", [null, "a"]), paragraph("child", ["a", "z"]), paragraph("b", [null, "b"])];
  const { put, after } = touched(blocks, (transform) => transform.setNodeAttribute(before(transform.doc, 2), "depth", 1));

  expect([put, outline(after)]).toStrictEqual([["b"], ["null/a", "a/child", "a/b"]]);
});

test("a block placed by another client keeps the index it came with", () => {
  const { put, after } = touched(LIST, (transform) => transform.insert(before(transform.doc, 2), nodeOf(paragraph("other", [null, "b5"]), 0)));

  expect([put, blocksOf(after)[2]]).toStrictEqual([["other"], paragraph("other", [null, "b5"])]);
});

test("a block placed by another client with the index of a sibling keeps it when their ids sort", () => {
  const { put, after } = touched(LIST, (transform) => transform.insert(before(transform.doc, 2), nodeOf(paragraph("bb", [null, "b1"]), 0)));

  expect([put, idsIn(after), blocksOf(after)[2]?.data.index]).toStrictEqual([["bb"], ["a", "b", "bb", "c", "d"], "b1"]);
});

test("new blocks whose index does not fit get another one, and the siblings they are put before keep theirs", () => {
  const { put, after } = touched(LIST, (transform) => transform.insert(0, [schema.node("divider"), nodeOf(paragraph("other", [null, "a5"]), 0)]));

  expect([put, idsIn(after)]).toStrictEqual([["fresh-1", "other"], ["fresh-1", "other", "a", "b", "c", "d"]]);
});

test("[TREE-3] a block inserted between siblings that share an index gives the later ones a new one, below the next", () => {
  const blocks = [paragraph("a", [null, "a"]), paragraph("b", [null, "m"]), paragraph("c", [null, "m"]), paragraph("d", [null, "n"])];
  const { put, after } = touched(blocks, (transform) => transform.insert(before(transform.doc, 2), schema.node("divider")));

  expect([put, idsIn(after)]).toStrictEqual([["fresh-1", "c"], ["a", "b", "fresh-1", "c", "d"]]);
});

const MANY = 5000;

const manyNew = Array.from({ length: MANY }, () => schema.node("divider"));

test.each([0, 2, 4])("thousands of blocks pasted at place %i are settled in one step, with indexes of a few characters", (at) => {
  const edit = new Transform(docOf(LIST));
  const after = settled(edit.insert(before(edit.doc, at), manyNew));

  expect(edit.steps).toHaveLength(2);
  expect(docOf(blocksOf(after)).eq(after)).toBe(true);
  expect(blocksOf(after).filter(({ data }) => data.index.length > 9)).toStrictEqual([]);
});

const PARENT = [paragraph("top", [null, "a"]), paragraph("gone", ["top", "a"]), paragraph("one", ["gone", "a"]), paragraph("two", ["gone", "b"]), paragraph("end", [null, "b"])];

/** A document without the parent of two of its blocks, and what settled it. */
const orphaned = (): { edit: Transform; step: Step | undefined; unsettled: Node } => {
  const edit = new Transform(docOf(PARENT));
  edit.delete(before(edit.doc, 1), before(edit.doc, 2));
  const unsettled = edit.doc;
  settled(edit);
  return { edit, step: edit.steps[1], unsettled };
};

test("settling moves no position, so a cursor stays where it is", () => {
  const { edit, unsettled } = orphaned();
  const positions = Array.from({ length: unsettled.content.size + 1 }, (_, at) => at);

  expect(edit.doc.eq(unsettled)).toBe(false);
  expect(positions.map((at) => edit.mapping.slice(1).map(at))).toStrictEqual(positions);
});

test("settling leaves the node of a block it does not change as it is", () => {
  const { edit, unsettled } = orphaned();

  expect(edit.doc.child(0)).toBe(unsettled.child(0));
});

test("settling can be undone", () => {
  const { step, edit, unsettled } = orphaned();

  expect(step?.invert(unsettled).apply(edit.doc).doc?.eq(unsettled)).toBe(true);
});

test("what settling did to a block goes with the block when others are deleted, and goes away with it", () => {
  const { step, unsettled } = orphaned();
  const without = (from: number, to: number): string | undefined => {
    const later = new Transform(unsettled).delete(before(unsettled, from), before(unsettled, to));
    return step?.map(later.mapping)?.apply(later.doc).doc?.children.map(({ attrs }) => `${attrs.id} ${attrs.depth}`).join(", ");
  };

  expect([without(0, 1), without(1, 2), without(1, 3)]).toStrictEqual(["one 1, two 1, end 0", "top 0, two 1, end 0", undefined]);
  expect(step?.map(new Transform(unsettled).delete(before(unsettled, 1), before(unsettled, 3)).mapping)).toBeNull();
});

test("what settling did fails on a document that has no block there", () => {
  const { step } = orphaned();

  expect(step?.apply(docOf([]))).toMatchObject({ doc: null, failed: "No block at a position of the step" });
});

test("what settling did can be written as JSON", () => {
  const { step, unsettled } = orphaned();

  expect(step?.toJSON()).toStrictEqual({
    stepType: "place",
    placings: [1, 2].map((at) => ({ pos: before(unsettled, at), attrs: { depth: 1 } })),
  });
});
