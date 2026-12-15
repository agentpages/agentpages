import { schema } from "@agentpages/prose";
import type { DocOp, DocSide } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { before, insertedAt, left, planWith, start, textAt, X, xAt } from "./support/prose-plan.ts";

test.each<{ side: DocSide; at: number; come: string }>([
  { side: "before", at: 2, come: "x" },
  { side: "after", at: 4, come: "x" },
  { side: "start", at: 3, come: "  x" },
  { side: "end", at: 4, come: "  x" },
])("[PROSE-17] blocks go $side an item and what it holds", ({ side, at, come }) => {
  expect(insertedAt({ blocks: ["a2"] }, X)(side)).toStrictEqual(planWith(at, 0, come));
  expect(insertedAt({ find: "Book the room" }, X)(side)).toStrictEqual(planWith(at, 0, come));
});

test("[PROSE-17] the end of a heading is the end of its section", () => {
  expect(xAt("a5", "end")).toStrictEqual(planWith(9, 0, "x"));
  expect(xAt("a7", "end")).toStrictEqual(planWith(9, 0, "x"));
  expect(xAt("a9", "end")).toStrictEqual(planWith(11, 0, "x"));
  expect(xAt("a5", "start")).toStrictEqual(planWith(6, 0, "x"));
  expect(xAt("a5", "after")).toStrictEqual(planWith(6, 0, "x"));
  expect(xAt("a5", "before")).toStrictEqual(planWith(5, 0, "x"));
});

test("[PROSE-17] text at a block goes in line at its start and end, and as a paragraph before and after it", () => {
  expect(textAt("a8", "start")).toStrictEqual(planWith(8, 1, "xTiny"));
  expect(textAt("a8", "end")).toStrictEqual(planWith(8, 1, "Tinyx"));
  expect(textAt("a8", "before")).toStrictEqual(planWith(8, 0, "x"));
  expect(textAt("a8", "after")).toStrictEqual(planWith(9, 0, "x"));
  expect(textAt("a10", "end")).toStrictEqual(planWith(10, 1, "```ts const a = 1;x"));
  expect(textAt("a7", "end")).toStrictEqual(planWith(9, 0, "x"));
  expect(textAt("a2", "start")).toStrictEqual(planWith(3, 0, "  x"));
  expect(textAt("a6", "start")).toStrictEqual(planWith(6, 0, "x"));
  expect(textAt("a6", "end")).toStrictEqual(planWith(7, 0, "x"));
});

test("[PROSE-17] Markdown at the start of a paragraph goes before it", () => {
  expect(left({ op: "insert", at: { blocks: ["a8"] }, side: "start", content: { markdown: "x" } })).toStrictEqual(planWith(8, 0, "x"));
});

test("[PROSE-17] text at words goes in line, in their style", () => {
  const add = insertedAt({ find: "Friday" }, { text: "X" });

  expect(add("after")[1]).toBe("We ship on  FridayX:bold  if the checks pass.");
  expect(add("before")[1]).toBe("We ship on X Friday:bold  if the checks pass.");
  expect(add("start")[1]).toBe("XWe ship on  Friday:bold  if the checks pass.");
  expect(add("end")[1]).toBe("We ship on  Friday:bold  if the checks pass.X");
});

test("[PROSE-17] at several blocks, an insert goes before the first or after the last", () => {
  const add = insertedAt({ blocks: ["a8", "a4", "a5"] }, X);

  expect(add("before")).toStrictEqual(planWith(4, 0, "x"));
  expect(add("after")).toStrictEqual(planWith(9, 0, "x"));
});

test("[PROSE-17] an insert at the root goes to the start or the end", () => {
  const add = insertedAt({ root: true }, X);

  expect(add("start")).toStrictEqual(["x", ...before()]);
  expect(add("before")).toStrictEqual(["x", ...before()]);
  expect(add("end")).toStrictEqual([...before(), "x"]);
  expect(add("after")).toStrictEqual([...before(), "x"]);
});

test("[PROSE-17] the first thing in a document takes the place of its empty paragraph", () => {
  expect(start(schema.node("doc"))).toStrictEqual(["x"]);
  expect(start(schema.node("doc", null, [schema.nodes.textblock.create({ id: "e" })]))).toStrictEqual(["x"]);
  expect(start(schema.node("doc", null, [schema.nodes.textblock.create({ id: "e" }), schema.nodes.divider.create({ id: "d" })]))).toStrictEqual(["", "---", "x"]);
  expect(start(schema.node("doc", null, [schema.nodes.textblock.create({ id: "e", kind: "quote" })]))).toStrictEqual([">", "x"]);
});

test("[PROSE-17] text as blocks is a paragraph for each part between empty lines", () => {
  expect(left({ op: "insert", at: { root: true }, side: "end", content: { text: "\n a\nb \n \nc\n\n" } })).toStrictEqual([...before(), "a|b", "c"]);
});

const twice = (side: DocSide): DocOp[] => ["1", "2"].map((markdown): DocOp => ({ op: "insert", at: { blocks: ["a8"] }, side, content: { markdown } }));

test("[PROSE-5] inserts in one place land in the order of their ops", () => {
  expect(left(...twice("after"))).toStrictEqual(planWith(9, 0, "1", "2"));
  expect(left(...twice("before"))).toStrictEqual(planWith(8, 0, "1", "2"));
});
