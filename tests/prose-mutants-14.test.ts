import * as Y from "yjs";
import { expect, test } from "vitest";
import { ReplaceAroundStep, Transform } from "prosemirror-transform";
import { Fragment, Slice } from "prosemirror-model";
import { blocksIn, edit, insertBlocks, MOST_CELLS, parseMarkdown, schema, stepsWritten, TEXT } from "@agentpages/prose";
import { idAt } from "./support/prose-live.ts";

const makeRandom = (): (() => number) => {
  let state = 1;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

test("[DOC-15] standalone details tag with attributes opens a toggle block", () => {
  const { blocks } = parseMarkdown("<details open>\n\nbody\n\n</details>");
  expect([blocks[0]?.attrs.kind, blocks[1]?.textContent, blocks[1]?.attrs.depth]).toStrictEqual(["toggle", "body", 1]);
});

test("[DOC-28] [DOC-33] inserting a row to reach exact MOST_CELLS succeeds", () => {
  const width = 100;
  const height = MOST_CELLS / width - 1;
  const cols = Array.from({ length: width }, (_, col) => `c${String(col)}`);
  const rows = Array.from({ length: height }, (_, row) =>
    schema.node(
      "row",
      { id: `r${String(row)}` },
      cols.map((column, col) => schema.node("cell", { column }, [schema.node("textblock", { id: `b${String(row)}_${String(col)}` })])),
    ),
  );
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, rows)]);
  const result = edit(doc, {
    ops: [{ op: "insert", at: { blocks: ["t1"], row: height }, side: "after", content: { text: "" } }],
    random: makeRandom(),
  });
  expect("transform" in result).toBe(true);
});

test("[LIVE-18] [PROSE-19] ReplaceAroundStep preserves the Yjs ID of the token ending right at the gap boundary", () => {
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "p1" }, [schema.text("abcde")])]);
  const text = new Y.Doc().getText(TEXT);
  insertBlocks(text, [0, doc.children]);
  const boundaryId = idAt(text, 3);

  const slice = new Slice(Fragment.from([schema.text("X"), schema.text("Y")]), 0, 0);
  const tr = new Transform(doc).step(new ReplaceAroundStep(1, 6, 2, 5, slice, 1));
  stepsWritten(text, [[tr], { most: 400 }]);

  expect(blocksIn(text)[0]?.textContent).toBe("XbcdY");
  expect(idAt(text, 3)).toStrictEqual(boundaryId);
});
