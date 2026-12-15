import * as Y from "yjs";
import { expect, test } from "vitest";
import { ReplaceAroundStep, Transform } from "prosemirror-transform";
import { Fragment, Slice } from "prosemirror-model";
import { AGAIN, blocksIn, edit, insertBlocks, MOST_CELLS, parseMarkdown, proseModel, schema, stepsWritten, TEXT, undoneNow } from "@agentpages/prose";
import { blocksOf, docFrom, doneBy, editedIn, idAt, idsOf, mergedInto, writtenAs } from "./support/prose-live.ts";

const NO_NAMES = { me: "", people: [], enums: [], tabs: [] };

const makeRandom = (): (() => number) => {
  let state = 1;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
};

const hashFrom = (result: ReturnType<typeof edit>): string =>
  "refusal" in result ? (/ifHash: "([^"]+)"/u.exec(result.refusal.message)?.[1] ?? "") : "";

const textFrom = (result: ReturnType<typeof edit>): string => ("transform" in result ? result.transform.doc.textContent : "");

const countFrom = (result: ReturnType<typeof edit>): number => ("transform" in result ? result.transform.doc.childCount : -1);

const rowsFrom = (result: ReturnType<typeof edit>): number => ("transform" in result ? result.transform.doc.child(0).childCount : -1);

const deletesOf = (client: number, clock: number): Y.Transaction["deleteSet"] =>
  Object.assign(Y.createDeleteSet(), { clients: new Map([[client, [{ clock, len: 1 }]]]) });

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
    names: NO_NAMES,
  });
  expect("transform" in result).toBe(true);
});

test("[LIVE-18] [PROSE-19] ReplaceAroundStep preserves the Yjs ID of a single token spanning the gap boundary", () => {
  const doc = schema.node("doc", null, [schema.node("textblock", { id: "p1" }, [schema.text("abcde")])]);
  const text = new Y.Doc().getText(TEXT);
  insertBlocks(text, [0, doc.children]);
  const keptId = idAt(text, 2);

  const slice = new Slice(Fragment.from([schema.text("X"), schema.text("Y")]), 0, 0);
  const tr = new Transform(doc).step(new ReplaceAroundStep(1, 6, 3, 4, slice, 1));
  stepsWritten(text, [[tr], { most: 400 }]);

  expect(blocksIn(text)[0]?.textContent).toBe("XcY");
  expect(idAt(text, 1)).toStrictEqual(keptId);
});

test("[LIVE-18] [PROSE-19] undoneNow follows the first of two again entries from the same client after reading an earlier letter", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const again = yjs.getMap<unknown>(AGAIN);
  const client = yjs.clientID;
  text.insert(0, "c");
  text.insert(0, "b");
  text.insert(0, "a");
  const copy1 = Y.getState(yjs.store, client);
  text.insert(3, "b");
  const copy2 = Y.getState(yjs.store, client);
  text.insert(4, "c");
  again.set(`${String(client)}.${String(copy1)}`, `1.${String(client)}.1`);
  again.set(`${String(client)}.${String(copy2)}`, `1.${String(client)}.0`);

  const [change] = undoneNow(text, [[{ deletions: Y.createDeleteSet(), insertions: deletesOf(client, 1) }]]);
  expect(change?.insertions.clients.get(client)).toStrictEqual([
    { clock: 1, len: 1 },
    { clock: copy1, len: 1 },
  ]);
});

test("[LIVE-18] [PROSE-19] undoneNow ignores items belonging to another Y.Text even when referenced in again", () => {
  const yjs = new Y.Doc();
  const text = yjs.getText(TEXT);
  const other = yjs.getText("other");
  const again = yjs.getMap<unknown>(AGAIN);
  const client = yjs.clientID;
  text.insert(0, "a");
  const otherClock = Y.getState(yjs.store, client);
  other.insert(0, "a");
  again.set(`${String(client)}.${String(otherClock)}`, `1.${String(client)}.0`);

  const [change] = undoneNow(text, [[{ deletions: Y.createDeleteSet(), insertions: deletesOf(client, otherClock) }]]);
  expect(change?.insertions.clients.get(client)).toStrictEqual([{ clock: otherClock, len: 1 }]);
});

test("[DOC-28] [DOC-33] replacing a multi-block table cell with markdown-like text preserves the notice", () => {
  const cell = schema.node("cell", { column: "c1" }, [
    schema.node("textblock", { id: "b1" }, [schema.text("one")]),
    schema.node("textblock", { id: "b2" }, [schema.text("two")]),
  ]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [schema.node("row", { id: "r1" }, [cell])])]);
  const first = edit(doc, {
    ops: [{ op: "replace", target: { blocks: ["t1"], row: 1, col: 1 }, content: { text: "**bold**" } }],
    random: makeRandom(),
    names: NO_NAMES,
  });
  const hash = hashFrom(first);
  const result = edit(doc, {
    ops: [{ op: "replace", target: { blocks: ["t1"], row: 1, col: 1 }, content: { text: "**bold**" }, ifHash: hash }],
    random: makeRandom(),
    names: NO_NAMES,
  });
  expect(result).toMatchObject({ notices: [expect.stringContaining("Markdown")] });
  expect(textFrom(result)).toBe("**bold**");
});

test("[DOC-28] [DOC-33] inserting plain text at the end of a table cell emits no notices", () => {
  const cell = schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b1" }, [schema.text("one")])]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [schema.node("row", { id: "r1" }, [cell])])]);
  const result = edit(doc, {
    ops: [{ op: "insert", at: { blocks: ["t1"], row: 1, col: 1 }, side: "end", content: { text: " two" } }],
    random: makeRandom(),
    names: NO_NAMES,
  });
  expect(result).toMatchObject({ notices: [] });
});

test("[LIVE-18] [PROSE-19] editWritten handles a split step following an earlier step in the same edit", () => {
  const document = writtenAs("first\n\nhello world");
  const [firstId] = idsOf(document);
  editedIn(
    document,
    { op: "insert", at: { blocks: [String(firstId)] }, side: "end", content: { text: "!" } },
    { op: "split", target: { find: "hello" } },
  );
  expect(blocksOf(document)).toStrictEqual(["first!", "hello", "world"]);
});

test("[DOC-28] [DOC-33] targeting out-of-bounds row or col is refused with cell_none", () => {
  const cell = schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b1" }, [schema.text("one")])]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [schema.node("row", { id: "r1" }, [cell])])]);
  for (const target of [
    { blocks: ["t1"], row: 0, col: 1 },
    { blocks: ["t1"], row: 2, col: 1 },
    { blocks: ["t1"], row: 1, col: 0 },
    { blocks: ["t1"], row: 1, col: 2 },
  ]) {
    expect(edit(doc, { ops: [{ op: "replace", target, content: { text: "x" } }], random: makeRandom(), names: NO_NAMES })).toMatchObject({ refusal: { code: "cell_none" } });
  }
});

test("[DOC-33] [PROSE-25] mending a table beside an unchanged paragraph still emits a notice", () => {
  const document = writtenAs("keep\n\n| a | b |\n|---|---|\n| 1 | 2 |");
  const change = mergedInto(document, doneBy(document, (text) => { text.delete(text.length - 4, 3); }));
  expect(change?.notices.length).toBeGreaterThan(0);
});

test("[DOC-26] parsing a pipe table with an empty cell gives it a blank textblock", () => {
  const { blocks } = parseMarkdown("| a | |\n|---|---|\n| 1 | |");
  expect(blocks[0]?.child(0).child(1).childCount).toBe(1);
});

test("[DOC-33] [PROSE-25] a paragraph before an orphaned table body does not swallow the table runs", () => {
  const document = writtenAs("before\n\n| inside |\n|---|");
  const yjs = docFrom(proseModel.state(document));
  const text = yjs.getText(TEXT);
  text.delete(7, 1);
  expect(blocksIn(text).map((node) => node.textContent)).toStrictEqual(["before", "", "", "inside", ""]);
});

test("[DOC-28] [DOC-33] deleting the only row of a table removes the table completely", () => {
  const cell = schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b1" }, [schema.text("only")])]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [schema.node("row", { id: "r1" }, [cell])])]);
  const result = edit(doc, {
    ops: [{ op: "delete", target: { blocks: ["t1"], row: 1 }, force: true }],
    random: makeRandom(),
    names: NO_NAMES,
  });
  expect(textFrom(result)).toBe("");
  expect(countFrom(result)).toBe(0);
});

test("[DOC-28] [DOC-33] two ops deleting the same table row in one edit are refused as overlapping", () => {
  const row1 = schema.node("row", { id: "r1" }, [schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b1" }, [schema.text("a")])])]);
  const row2 = schema.node("row", { id: "r2" }, [schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b2" }, [schema.text("b")])])]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [row1, row2])]);
  const result = edit(doc, {
    ops: [
      { op: "delete", target: { blocks: ["t1"], row: 1 }, force: true },
      { op: "delete", target: { blocks: ["t1"], row: 1 }, force: true },
    ],
    random: makeRandom(),
    names: NO_NAMES,
  });
  expect(result).toMatchObject({ refusal: { message: expect.stringContaining("same") as unknown } });
});

test("[DOC-28] [DOC-33] inserting a row with trailing empty cells and outer newlines trims both", () => {
  const cell = schema.node("cell", { column: "c1" }, [schema.node("textblock", { id: "b1" }, [schema.text("a")])]);
  const doc = schema.node("doc", null, [schema.node("table", { id: "t1", header: true }, [schema.node("row", { id: "r1" }, [cell])])]);
  const result = edit(doc, {
    ops: [{ op: "insert", at: { blocks: ["t1"], row: 1 }, side: "after", content: { markdown: "\n| b | | |\n" } }],
    random: makeRandom(),
    names: NO_NAMES,
  });
  expect(textFrom(result)).toBe("ab");
  expect(rowsFrom(result)).toBe(2);
});
