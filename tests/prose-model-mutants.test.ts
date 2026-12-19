import type { LiveDocument } from "@agentpages/protocol";
import { LOOK, LOOSE, parseMarkdown, printMarkdown, proseModel, runsIn, schema, TEXT } from "@agentpages/prose";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { docFrom as mdDoc, done, NAMES, refused } from "./support/prose.ts";
import { docFrom, doneBy, editedIn, kept, markerOf, MAX_UPDATE_BYTES, mergedInto, noticesOf, readText, refusalOf, save, typedIn, worked, writtenAs } from "./support/prose-live.ts";

const straySpanUpdate = (document: LiveDocument): Uint8Array =>
  doneBy(document, (_text, yjs) => {
    const [client] = [...yjs.store.clients.keys()];
    yjs.getMap("spans").set("s1", { kind: "link", href: "https://a.test", runs: `${String(client)}.0.1 99999.0.1` });
  });

const mergeOf = (document: LiveDocument, update: Uint8Array): unknown => refusalOf(proseModel.merge(document, { update, by: { id: "agent" } }));

const hasLooseColumn = (document: LiveDocument): boolean =>
  runsIn(docFrom(proseModel.state(document)).getText(TEXT)).some(({ marker }) => marker?.get("column") === LOOSE);

const parsedTable = (md: string): Node => {
  const [table] = parseMarkdown(md).blocks;
  if (table === undefined) throw new Error("No table");
  return table;
};

const cellPairs = (node: Node, attr: string): [unknown, unknown][] =>
  node.children.map((n): [unknown, unknown] => [n.attrs.kind, n.attrs[attr]]);

const cellTexts = (node: Node): [unknown, string][] =>
  node.children.map((n): [unknown, string] => [n.attrs.kind, n.textContent]);

const hasBulletDepth = (blocks: readonly Node[], depth: number): boolean =>
  blocks.some((b) => b.attrs.kind === "bullet" && b.attrs.depth === depth);

test("[PROSE-12] refuses spans naming unheld runs alongside held runs", () => {
  const doc = writtenAs("hello");
  expect(mergeOf(doc, straySpanUpdate(doc))).toStrictEqual({ error: "InvalidParams", message: "The update is not one of a document: it marks letters that the document does not have." });
});

test("[PROSE-12] refuses unknown look key with its name and records empty notices on clean edit", () => {
  const doc = writtenAs("hello");
  const bad = doneBy(doc, (_text, yjs) => { yjs.getMap(LOOK).set("foo", 1); });
  expect(mergeOf(doc, bad)).toStrictEqual({ error: "InvalidParams", message: "The update is not one of a document: A document has no look foo." });
  const editRes = worked(proseModel.edit(doc, { edit: { ops: [{ op: "replace", target: { find: "hello" }, content: { text: "world" } }], names: NAMES }, by: { id: "agent" }, maxUpdateBytes: MAX_UPDATE_BYTES }));
  expect(editRes.change?.notices).toStrictEqual([]);
});

test("[PROSE-12] ignores deleted unreadable items in the same update and rejects a later bad struct", () => {
  const doc = writtenAs("hello");
  const deletedBad = doneBy(doc, (text) => {
    text.insertEmbed(0, { kind: "bogus" });
    text.delete(0, 1);
  });
  expect(proseModel.merge(doc, { update: deletedBad, by: { id: "agent" } }).ok).toBe(true);
  const secondBad = doneBy(doc, (text, yjs) => {
    text.insert(0, "a");
    yjs.getMap("stray").set("k", 1);
  });
  expect(mergeOf(doc, secondBad)).toStrictEqual({ error: "InvalidParams", message: "The update is not one of a document: a document has no root stray." });
});

test("[DOC-35] enforces row_too_large message and unchanged large row allowance, and cell_none conflict", () => {
  const base = writtenAs("para\n\n| a | b |\n|---|---|\n| x | y |");
  const big = "w".repeat(120);
  const over = proseModel.edit(base, { edit: { ops: [{ op: "replace", target: { find: "x" }, content: { text: big } }], names: NAMES }, by: { id: "agent" }, maxUpdateBytes: 150 });
  expect(refusalOf(over)).toStrictEqual({ error: "InvalidParams", code: "row_too_large", message: "A row of a table, with the rows that its merged cells reach, can take 150 bytes. Put less into its cells, split it into several rows, or write the words as blocks beside the table." });
  editedIn(base, { op: "replace", target: { find: "x" }, content: { text: big } });
  const ok = proseModel.edit(base, { edit: { ops: [{ op: "replace", target: { find: "para" }, content: { text: "ok" } }], names: NAMES }, by: { id: "agent" }, maxUpdateBytes: 150 });
  expect(ok.ok).toBe(true);
  const doc = mdDoc("| a |\n|---|\n| b |");
  expect(refused(doc, { op: "replace", target: { blocks: ["a0"], row: 9, col: 1 }, content: { text: "z" }, force: true }).error).toBe("Conflict");
});

test("[PROSE-12] deletes loose column inside a table on repair and ignores atoms when quoting homeless text", () => {
  const doc = writtenAs("| a |\n|---|");
  const loose = doneBy(doc, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: LOOSE }));
    text.insert(text.length - 1, "extra");
    text.insertEmbed(text.length - 1, markerOf({ type: "textblock", id: "x1", kind: "paragraph" }));
    text.insert(text.length, "hi");
    text.insertEmbed(text.length, { kind: "footnote", note: "n1" });
  });
  const notices = mergedInto(doc, loose)?.notices;
  expect(notices).toContain('Words that no block of text held were given a paragraph: "hi"');
  expect(hasLooseColumn(doc)).toBe(false);
  expect(readText(doc)).toContain("| a | extra |");
});

test("[DOC-26] removes stray end markers with empty notices and reports table mending", () => {
  const doc = writtenAs("top");
  const withEnd = doneBy(doc, (text) => {
    text.insertEmbed(text.length, markerOf({ type: "end" }));
    text.insertEmbed(text.length, markerOf({ type: "textblock", id: "b1", kind: "paragraph" }));
    text.insert(text.length, "keep");
    text.insertEmbed(text.length, markerOf({ type: "textblock", id: "b2", kind: "paragraph" }));
  });
  expect(noticesOf(doc, withEnd)).toStrictEqual([[]]);
  expect(readText(doc)).toContain("keep");
  expect(readText(doc)).not.toContain("@b1");
  const tbl = writtenAs("| a | b |\n|---|---|\n| 1 | 2 |");
  const ragged = doneBy(tbl, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "row", id: "r9" }));
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: "c9" }));
    text.insert(text.length - 1, "z");
    text.insertEmbed(text.length - 1, markerOf({ type: "textblock", id: "t9", kind: "paragraph" }));
  });
  expect(noticesOf(tbl, ragged)).toStrictEqual([["Rows and columns that people changed at once were made whole again."]]);
});

test("[LIVE-8] restores an unrepaired 3-row table snapshot through mended with isNew false", () => {
  const tbl = writtenAs("| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |");
  const broken = doneBy(tbl, (text) => {
    text.insertEmbed(text.length - 1, markerOf({ type: "cell", column: "c8" }));
    text.insert(text.length - 1, "q");
    text.insertEmbed(text.length - 1, markerOf({ type: "textblock", id: "t8", kind: "paragraph" }));
  });
  const earlier = [...tbl.parts, broken];
  mergedInto(tbl, typedIn(tbl, [0, (t) => { t.insert(1, "!"); }]));
  const restored = proseModel.restore(tbl, earlier);
  expect(restored).not.toBeNull();
  expect(restored?.notices).toContain("Rows and columns that people changed at once were made whole again.");
  save(tbl, restored);
  expect(readText(tbl)).toContain("| 3 | 4<br><br>q |");
});

test("[DOC-26] parses breaks, escaped markers, checkboxes, list depths, ordered starts, and multiline cells", () => {
  const md = [
    "| H1 | H2 | H3 |",
    "|---|---|---|",
    '| a<br>b<br  />c<BR/>d<br class="x">e | \\- raw<br>1234567. big<br>- <br>x - mid | - [ ] todo<br>- [x] done |',
    "|   - zero<br>p<br>  - pzero<br>  - one<br>    - two<br>  - back<br>        - clamp | 1. first<br>2. second<br>5. five<br>6. six<br>para<br>3. three | - item<br>after<br><br>p1<br>p2 |",
  ].join("\n");
  const table = parsedTable(md);
  const [row1, row2] = [table.child(1), table.child(2)];
  expect(row1.child(0).child(0).textContent).toBe('a\nb\nc\nd<br class="x">e');
  expect(row1.child(1).child(0).attrs).toMatchObject({ kind: "paragraph" });
  expect(row1.child(1).child(0).textContent).toBe("- raw\n1234567. big\n-\nx - mid");
  expect(row1.child(2).child(0).attrs).toMatchObject({ kind: "check", checked: false });
  expect(row1.child(2).child(1).attrs).toMatchObject({ kind: "check", checked: true });
  expect(cellPairs(row2.child(0), "depth")).toStrictEqual([["bullet", 0], ["paragraph", 0], ["bullet", 0], ["bullet", 1], ["bullet", 2], ["bullet", 1], ["bullet", 2]]);
  expect(cellPairs(row2.child(1), "start")).toStrictEqual([["ordered", null], ["ordered", null], ["ordered", null], ["ordered", null], ["paragraph", null], ["ordered", 3]]);
  expect(cellTexts(row2.child(2))).toStrictEqual([["bullet", "item"], ["paragraph", "after"], ["paragraph", "p1\np2"]]);
});

test("[DOC-26] prints ordered lists, nested bullets, start numbers, and colspan cells in table cells", () => {
  const md = "| H | K |\n|---|---|\n| 5. five<br>6. six<br>- a<br>  - b | c |";
  expect(printMarkdown(parseMarkdown(md).blocks)).toContain("5. five<br>6. six<br>- a<br>  - b");
  const mergedTbl = schema.nodes.table.create({ id: "t1" }, [
    schema.nodes.row.create({ id: "r1" }, [schema.nodes.cell.create({ column: "c1", colspan: 2, align: "right" }, [schema.nodes.textblock.create({ id: "p1" }, [schema.text("span")])])]),
    schema.nodes.row.create({ id: "r2" }, [schema.nodes.cell.create({ column: "c1", align: "center" }, [schema.nodes.textblock.create({ id: "p2" }, [schema.text("x")])]), schema.nodes.cell.create({ column: "c2" }, [schema.nodes.textblock.create({ id: "p3" }, [schema.text("y")])])]),
  ]);
  const printedMerged = printMarkdown([mergedTbl]);
  expect(printedMerged).toContain("| span |  |");
  expect(printedMerged).toContain("|:-:|---|");
});

test("[PROSE-1] parses toggle summaries with headings and non-text blocks, and footnotes without lead paragraphs", () => {
  const { blocks } = parseMarkdown("<details><summary># Title</summary>\n\nbody\n</details>\n\n<details><summary>- listItem</summary>\n\ninner\n</details>\n\n[^a]:\n    - item\n\n[^b]: first\n\n    second");
  expect(blocks[0]?.attrs.kind).toBe("toggle");
  expect(blocks[0]?.textContent).toBe("Title");
  expect(blocks[2]?.attrs.kind).toBe("toggle");
  expect(blocks[2]?.childCount).toBe(0);
  const notes = blocks.filter((b) => b.attrs.kind === "footnote");
  expect(notes[0]?.childCount).toBe(0);
  expect(notes.map((n) => n.textContent)).toStrictEqual(["", "first"]);
  expect(blocks.map((b) => b.textContent)).toContain("item");
  expect(blocks.at(-1)?.textContent).toBe("second");
});

test("[PROSE-1] parses inline HTML tags with quotes, spaces, unmatched closers, and prints mark colors", () => {
  const md = '<font color="red">r</font> <font color=\'blue\'>b</font> <font color=green>g</font> <u  >u</u> <span>s</span> end</u> <u>open</mark>still</u> <u><mark>x</u></mark> <mark>y</mark> <mark  color="blue">mb</mark> <mark color="red" id="1">no</mark>';
  const out = printMarkdown(parseMarkdown(md).blocks);
  expect(out).toContain('<font color="red">r</font>');
  expect(out).toContain('<font color="blue">b</font>');
  expect(out).toContain('<font color="green">g</font>');
  expect(out).toContain("<u>u</u>");
  expect(out).toContain("<u>open\\</mark>still</u>");
  expect(out).toContain("<u>\\<mark>x</u>");
  expect(out).toContain("<mark>y</mark>");
  expect(out).toContain('<mark color="blue">mb</mark>');
  expect(out).toContain('\\<mark color="red" id="1">no\\</mark>');
});

test("[PROSE-1] preserves whitespace-only inline code and parses lists, directives, and indented summaries in toggles", () => {
  const spaceCode = [schema.nodes.textblock.create({ id: "p1" }, [schema.text(" ", [schema.mark("code")])])];
  expect(printMarkdown(spaceCode)).toBe("` `");
  const md = '<details><summary class="x">    indented</summary>\n- a\n  - b\n::foo[bar]\n<div class="details">ok</div>\n</details>';
  const parsed = parseMarkdown(md);
  expect(parsed.blocks[0]?.attrs.kind).toBe("toggle");
  expect(parsed.blocks[0]?.textContent).toBe("indented");
  expect(hasBulletDepth(parsed.blocks, 2)).toBe(true);
  expect(parsed.notices.some((n) => n.includes("foo"))).toBe(true);
});

test("[DOC-26] preserves empty-header table attrs when identifying", () => {
  const doc = writtenAs("|  |  |\n|---|---|\n| a | b |");
  expect(readText(doc)).toContain("|  |  |\n|---|---|\n| a | b |");
  const keptDoc = kept();
  const res = done(mdDoc("hi"), { op: "insert", at: { root: true }, side: "end", content: { markdown: "|  |  |\n|---|---|\n| a | b |" } });
  expect(res.doc.child(1).attrs.header).toBe(false);
  expect(keptDoc.parts).toStrictEqual([]);
});
