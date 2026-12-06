import { type Block, blocksOf, docOf, docType, editsBetween, nodeOf, schema } from "@agentpages/doc";
import { ajvSchemaCompiler } from "@agentpages/server";
import { TreeNodeSchema, validate } from "@agentpages/protocol";
import * as fc from "fast-check";
import type { Node } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { expect, test } from "vitest";
import { anyTree, asked, before, byId, committed, distinctTree, edited, fewestReordered, freshIds, paragraph, settled, shownIn, sortsBefore, unmoved } from "./support/doc.ts";

const BLOCK_SCHEMA = docType("").collections.blocks?.schema ?? {};

const compiled = ajvSchemaCompiler.compile(BLOCK_SCHEMA);

/** What is wrong with the data of blocks, as the schema of the type has it. */
const problemsOf = (blocks: readonly { data: object }[]): unknown[] => blocks.flatMap(({ data }) => ("check" in compiled ? compiled.check(data) : [compiled]));

const NOTHING = { put: [], removed: [] };

const idsIn = (doc: Node): string[] => blocksOf(doc).map(({ id }) => id);

test("every block the type allows comes back from the editor as it was, but for neighbouring spans that look the same", () => {
  fc.assert(
    fc.property(anyTree({ minBlocks: 0 }), (blocks) => {
      const back = blocksOf(docOf(blocks));

      expect(problemsOf(blocks)).toStrictEqual([]);
      expect(byId(back)).toStrictEqual(byId(blocks));
      expect(docOf(back).eq(docOf(blocks))).toBe(true);
    }),
    { numRuns: 500 },
  );
});

test.each([{ parent: 1 }, { index: 1 }])("the schema of the type itself refuses a block at %j", (place) => {
  expect(problemsOf([{ data: { parent: null, index: "a", kind: "divider", ...place } }])).not.toStrictEqual([]);
});

test("showing a document again, or settling it, is no edit", () => {
  fc.assert(
    fc.property(fc.oneof(distinctTree, anyTree({ minBlocks: 1 })), (blocks) => {
      const doc = docOf(blocks);
      const unedited = new Transform(doc);

      expect(settled(unedited)).toBe(doc);
      expect(unedited.steps).toStrictEqual([]);
      expect(editsBetween(doc, docOf(blocksOf(doc)))).toStrictEqual(NOTHING);
    }),
  );
});

test("[TREE-3] siblings are shown by index, then by id, and the blocks nested under one come right after it", () => {
  fc.assert(
    fc.property(anyTree({ minBlocks: 1 }), (blocks) => {
      const doc = docOf(blocks);
      const shown = shownIn(doc);

      expect(shown.every(({ block, siblings }) => siblings.every((sibling) => sortsBefore(sibling, block)))).toBe(true);
      expect(shown.map(({ block }) => block.data.parent)).toStrictEqual(shown.map(({ parentByPlace }) => parentByPlace));
      expect(doc.children.map(({ attrs }): unknown => attrs.depth)).toStrictEqual(shown.map(({ ancestors }) => ancestors.length));
    }),
  );
});

/** Blocks, each nested under the one before it. */
const chainOf = (length: number): Block[] =>
  Array.from({ length }, (_, at) => paragraph(`b${at}`, [at === 0 ? null : `b${at - 1}`, "a"]));

test("a document nests as deep as a tree can be", () => {
  const chain = chainOf(2000);

  expect(byId(blocksOf(docOf(chain)))).toStrictEqual(byId(chain));
});

const contentsOf = (doc: Node): unknown => doc.children.map(({ type, content }): unknown => [type.name, content.toString(), JSON.stringify(content)]);

const isPlaced = ({ data }: Block): boolean => validate(TreeNodeSchema, data).ok;

test("[TREE-1] [TREE-2] after any edit the text is what it was edited to, and the blocks are a tree the Store takes and shows in the same order", () => {
  fc.assert(
    fc.property(anyTree({ minBlocks: 1 }), asked, (blocks, asking) => {
      const doc = docOf(blocks);
      const transform = edited(doc, asking);
      const unsettled = contentsOf(transform.doc);
      const after = settled(transform);
      const now = blocksOf(after);

      expect(contentsOf(after)).toStrictEqual(unsettled);
      expect(new Set(idsIn(after)).size).toBe(after.childCount);
      expect([problemsOf(now), now.every(isPlaced)]).toStrictEqual([[], true]);
      expect(docOf(now).eq(after)).toBe(true);
      expect(byId(committed(blocks, editsBetween(doc, after)))).toStrictEqual(byId(now));
      expect(settled(new Transform(after))).toBe(after);
    }),
    { numRuns: 1000 },
  );
});

test("an edit changes only the blocks that are new, that changed, that have another parent, or that moved among their siblings", () => {
  fc.assert(
    fc.property(distinctTree, asked, (blocks, asking) => {
      const doc = docOf(blocks);
      const after = settled(edited(doc, asking));
      const { put, removed } = editsBetween(doc, after);
      const same = unmoved(doc, after);
      const kept = new Set(same.map(({ id }) => id));

      expect(put.filter(({ id }) => kept.has(id))).toHaveLength(fewestReordered(same));
      expect(removed).toStrictEqual(idsIn(doc).filter((id) => !idsIn(after).includes(id)));
    }),
    { numRuns: 1000 },
  );
});

const LIST = ["a", "b", "c", "d"].map((id) => paragraph(id, [null, `${id}1`]));

/** The ids of the blocks an edit puts and of those it removes. */
const touched = (blocks: Block[], change: (transform: Transform) => unknown): { put: string[]; removed: string[]; after: Node } => {
  const transform = new Transform(docOf(blocks));
  change(transform);
  const after = settled(transform);
  const { put, removed } = editsBetween(docOf(blocks), after);
  return { put: put.map(({ id }) => id), removed, after };
};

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

test("[TREE-3] a block inserted between siblings that share an index gives the later ones a new one, below the next", () => {
  const blocks = [paragraph("a", [null, "a"]), paragraph("b", [null, "m"]), paragraph("c", [null, "m"]), paragraph("d", [null, "n"])];
  const { put, after } = touched(blocks, (transform) => transform.insert(before(transform.doc, 2), schema.node("divider")));

  expect([put, idsIn(after)]).toStrictEqual([["fresh-1", "c"], ["a", "b", "fresh-1", "c", "d"]]);
});

test("a page without blocks is an empty paragraph that is not a block until it is edited", () => {
  const empty = docOf([]);
  const { put, removed } = touched([], (transform) => transform.insert(1, schema.text("Hi")));

  expect([empty.toString(), { ...empty.child(0).attrs }, blocksOf(empty), put, removed]).toStrictEqual([
    "doc(paragraph)",
    { id: "", depth: 0, index: "" },
    [],
    ["fresh-1"],
    [],
  ]);
});

test("a block that a command makes of any kind is one the Store takes", () => {
  const blank = Object.values(schema.nodes).filter((type) => type.isInGroup("block")).map((type) => type.create());
  const { after } = touched([], (transform) => transform.insert(0, blank));

  expect(problemsOf(blocksOf(after))).toStrictEqual([]);
  expect(blocksOf(after).map(({ data: { kind, level, list } }) => [kind, level, list])).toStrictEqual(
    [
      ["paragraph", undefined, undefined],
      ["quote", undefined, undefined],
      ["heading", 1, undefined],
      ["list-item", undefined, "bullet"],
      ["code", undefined, undefined],
      ["divider", undefined, undefined],
      ["paragraph", undefined, undefined],
    ],
  );
});

test("text typed after a link is not part of it", () => {
  const linked = docOf([{ id: "a", data: { parent: null, index: "a", kind: "paragraph", content: [{ text: "a", bold: true, link: "https://a.test" }] } }]);

  expect(linked.resolve(2).marks().map(({ type }) => type.name)).toStrictEqual(["bold"]);
});

test.each(["javascript:alert(1)", " javascript:alert(1)", "JavaScript:alert(1)", "java\nscript:alert(1)", "x\nhttps://a.test", "data:text/html,x", "//a.test", "/a", ""])(
  "the editor can hold no link to %j",
  (href) => {
    expect(() => schema.mark("link", { href })).toThrow(new RangeError(`${href} is not a link.`));
  },
);

const inParagraph = (span: unknown): object => ({ parent: null, index: "a", kind: "paragraph", content: [span] });

test.each<[string, object[]]>([
  ["The block b0 has no place in a tree.", [{ parent: null, kind: "divider" }]],
  ["Unknown node type: image", [{ parent: null, index: "a", kind: "image", content: [] }]],
  ["The block b0 has no text.", [{ parent: null, index: "a", kind: "paragraph" }]],
  ["The block b0 has no text.", [{ parent: null, index: "a", kind: "paragraph", content: [{ text: "a" }, null] }]],
  ["The block b0 has no text.", [inParagraph(1)]],
  ["The block b0 has no text.", [inParagraph({ bold: true })]],
  ["The block b0 has no text.", [inParagraph({ text: 1 })]],
  ["There is no mark type big in this schema", [inParagraph({ text: "a", big: true })]],
  ["javascript:alert(1) is not a link.", [inParagraph({ text: "a", link: "javascript:alert(1)" })]],
  ["4 is not one of 1, 2, 3.", [{ parent: null, index: "a", kind: "heading", level: 4, content: [] }]],
  ["square is not one of bullet, ordered.", [{ parent: null, index: "a", kind: "list-item", list: "square", content: [] }]],
  ["The blocks are not a tree.", [{ parent: "gone", index: "a", kind: "divider" }]],
  ["The blocks are not a tree.", [{ parent: "b1", index: "a", kind: "divider" }, { parent: "b0", index: "a", kind: "divider" }]],
])("a document that would lose a block is an error instead: %s", (message, data) => {
  expect(() => docOf(data.map((each, at) => ({ id: `b${at}`, data: { ...each } })))).toThrow(new RangeError(message));
});

test("every new block gets an id of its own", () => {
  expect(idsIn(settled(new Transform(docOf([])).insert(0, [schema.node("divider"), schema.node("divider")])))).toStrictEqual(
    Array.from({ length: 3 }, freshIds()),
  );
});
