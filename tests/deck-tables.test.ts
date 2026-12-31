import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { newDeck } from "./support/deck-tools.ts";
import { after, cell, html, innerOf, PLAN, type Refusal, rowsIn, text } from "./support/deck-words.ts";

test.each<[title: string, [ops: DeckOp[], rows: string[]]]>([
  ["a cell", [[{ op: "replace", target: cell(3, 2), content: text("9"), force: true }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>9</td><td></td>"]]],
  ["an empty cell, which needs no hash", [[{ op: "replace", target: cell(3, 3), content: html("<i>best</i> year") }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td><i>best</i> year</td>"]]],
  ["no words of a cell, which stays", [[{ op: "delete", target: { find: "high" } }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td></td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["the look of a row", [[{ op: "set", target: { element: "q", row: 2 }, style: { background: "lightyellow" } }], ["<th>Year</th><th>Cost</th><th>Note</th>", '<td style="background:#ffffe0">2026</td><td style="background:#ffffe0">10</td><td style="background:#ffffe0">high</td>', "<td>2027</td><td>8</td><td></td>"]]],
  ["the look of a column, and takes it away", [[{ op: "set", target: { element: "q", col: 2 }, style: { "text-align": "right", color: "red" } }, { op: "set", target: { element: "q", col: 2 }, style: { color: null } }], ['<th>Year</th><th style="text-align:right">Cost</th><th>Note</th>', '<td>2026</td><td style="text-align:right">10</td><td>high</td>', '<td>2027</td><td style="text-align:right">8</td><td></td>']]],
  ["the marks of a row", [[{ op: "format", target: { element: "q", row: 1 }, underline: true }], ["<th><u>Year</u></th><th><u>Cost</u></th><th><u>Note</u></th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["words of headers that are not bold, and leaves those that are not", [[{ op: "format", target: { element: "q" }, bold: false }], ['<th><span style="font-weight:400">Year</span></th><th><span style="font-weight:400">Cost</span></th><th><span style="font-weight:400">Note</span></th>', "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["rows after one, in the order they were sent", [[{ op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td>a</td><td></td><td></td></tr><tr><td>b</td><td></td><td></td></tr>") }, { op: "insert", at: { element: "q", row: 3 }, side: "before", content: html("<tr><td>c</td><td colspan=\"2\">d</td></tr>") }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>a</td><td></td><td></td>", "<td>b</td><td></td><td></td>", '<td>c</td><td colspan="2">d</td>', "<td>2027</td><td>8</td><td></td>"]]],
  ["rows over and under all", [[{ op: "insert", at: { element: "q" }, side: "end", content: html("<tr><td>z</td><td></td><td></td></tr>") }, { op: "insert", at: { element: "q" }, side: "start", content: html("<tr><th>a</th><th></th><th></th></tr>") }], ["<th>a</th><th></th><th></th>", "<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td></td>", "<td>z</td><td></td><td></td>"]]],
  ["two columns before one, with their look", [[{ op: "insert", at: { element: "q", col: 2 }, side: "before", content: html('<tr><th>A</th><th>B</th></tr> <tr><td style="text-align:right"><b>1</b></td><td></td></tr> <tr><td colspan="2">2</td></tr>') }], ["<th>Year</th><th>A</th><th>B</th><th>Cost</th><th>Note</th>", '<td>2026</td><td style="text-align:right"><b>1</b></td><td></td><td>10</td><td>high</td>', '<td>2027</td><td colspan="2">2</td><td>8</td><td></td>']]],
  ["no row", [[{ op: "delete", target: { element: "q", row: 2 }, force: true }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2027</td><td>8</td><td></td>"]]],
  ["no column", [[{ op: "delete", target: { element: "q", col: 1 }, force: true }], ["<th>Cost</th><th>Note</th>", "<td>10</td><td>high</td>", "<td>8</td><td></td>"]]],
  ["no words of a cell that is named", [[{ op: "delete", target: cell(2, 2), force: true }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td></td><td>high</td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["a row anew", [[{ op: "delete", target: { element: "q", row: 2 }, force: true }, { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td>2030</td><td>1</td><td>low</td></tr>") }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2030</td><td>1</td><td>low</td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["a table, each row and column by the number it had", [[
    { op: "insert", at: { element: "q", row: 1 }, side: "after", content: html("<tr><td>2025</td><td>12</td><td>first</td></tr>") },
    { op: "delete", target: { element: "q", col: 2 }, force: true },
    { op: "insert", at: { element: "q", col: 1 }, side: "after", content: html("<tr><th>Orders</th></tr><tr><td>3</td></tr><tr><td>4</td></tr><tr><td>5</td></tr>") },
    { op: "replace", target: cell(3, 3), content: text("best") },
    { op: "replace", target: { find: "high" }, content: text("higher") },
    { op: "set", target: { element: "q", row: 2 }, style: { color: "red" } },
  ], ["<th>Year</th><th>Orders</th><th>Note</th>", "<td>2025</td><td>3</td><td>first</td>", '<td style="color:#ff0000">2026</td><td style="color:#ff0000">4</td><td style="color:#ff0000">higher</td>', "<td>2027</td><td>5</td><td>best</td>"]]],
  ["a table that an earlier op wrote anew, as that counts", [[
    { op: "delete", target: { element: "q", row: 1 }, force: true },
    { op: "replace", target: { element: "q" }, content: html("<table><tr><td>a</td></tr><tr><td>b</td></tr></table>"), force: true },
    { op: "delete", target: { element: "q", row: 1 }, force: true },
  ], ["<td>b</td>"]]],
])("[DECK-57] [DECK-60] writes %s", async (_title, [ops, rows]) => {
  expect(rowsIn(await after("q", ...ops))).toStrictEqual(rows);
});

/** A table with a cell of two rows, and one of two columns. */
const MERGED = '<section id="s1"><table id="q"><tr><td>x</td><td rowspan="2">a</td><td>y</td></tr><tr><td>b</td><td>c</td></tr><tr><td colspan="2">d</td><td>e</td></tr></table></section>';

test.each<[title: string, [op: DeckOp, rows: string[]]]>([
  ["a row comes in", [{ op: "insert", at: { element: "q", row: 1 }, side: "after", content: html("<tr><td>1</td><td>2</td></tr>") }, ["<td>x</td><td rowspan=\"3\">a</td><td>y</td>", "<td>1</td><td>2</td>", "<td>b</td><td>c</td>", '<td colspan="2">d</td><td>e</td>']]],
  ["a column comes in", [{ op: "insert", at: { element: "q", col: 2 }, side: "before", content: html("<tr><td>1</td></tr><tr><td>2</td></tr><tr></tr>") }, ['<td>x</td><td>1</td><td rowspan="2">a</td><td>y</td>', "<td>b</td><td>2</td><td>c</td>", '<td colspan="3">d</td><td>e</td>']]],
  ["its first row goes", [{ op: "delete", target: { element: "q", row: 1 }, force: true }, ["<td>b</td><td>a</td><td>c</td>", '<td colspan="2">d</td><td>e</td>']]],
  ["its last row goes", [{ op: "delete", target: { element: "q", row: 2 }, force: true }, ["<td>x</td><td>a</td><td>y</td>", '<td colspan="2">d</td><td>e</td>']]],
  ["one of its columns goes", [{ op: "delete", target: { element: "q", col: 1 }, force: true }, ['<td rowspan="2">a</td><td>y</td>', "<td>c</td>", "<td>d</td><td>e</td>"]]],
])("[DECK-60] a merged cell takes the room it has when %s", async (_title, [op, rows]) => {
  const deck = await newDeck(MERGED);
  await deck.edit(op);

  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(rows);
});

test("[DECK-60] a cell is found where a row that went leaves it", async () => {
  const deck = await newDeck(MERGED);
  await deck.edit({ op: "delete", target: { element: "q", row: 1 }, force: true }, { op: "replace", target: { find: "a", within: "q" }, content: text("A") }, { op: "replace", target: { find: "b" }, content: text("B") });

  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(["<td>B</td><td>A</td><td>c</td>", '<td colspan="2">d</td><td>e</td>']);
});

test("[DECK-60] a column goes into rows of other lengths", async () => {
  const deck = await newDeck('<section id="s1"><table id="q"><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table></section>');
  await deck.edit({ op: "insert", at: { element: "q", col: 2 }, side: "after", content: html("<tr><td>1</td></tr><tr><td>2</td></tr>") });

  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(["<td>a</td><td>b</td><td>1</td>", "<td>c</td><td></td><td>2</td>"]);
});

test("[DECK-57] counts the rows and columns of merged cells", async () => {
  const deck = await newDeck('<section id="s1"><table id="q"><tr><td rowspan="2">a</td><td colspan="2">b</td></tr><tr><td>c</td><td>d</td></tr></table></section>');
  await deck.edit(
    { op: "replace", target: cell(2, 1), content: text("A"), force: true },
    { op: "replace", target: cell(1, 3), content: text("B"), force: true },
    { op: "replace", target: cell(2, 3), content: text("D"), force: true },
  );

  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(['<td rowspan="2">A</td><td colspan="2">B</td>', "<td>c</td><td>D</td>"]);
});

const REFUSED: Refusal[] = [
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td>1</td></tr>") }, /content\.html.*do not fit q, which has 3 rows and 3 columns.*a <tr> for each new row/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td rowspan='2'>1</td><td></td><td></td></tr>") }, /do not fit q/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td>1</td><td></td><td></td><td></td></tr>") }, /do not fit q/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<p>1</p>") }, /html of <tr>/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: text("1") }, /html of <tr>/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q" }, side: "end", content: text("1") }, /html of <tr>/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", col: 2 }, side: "after", content: html("<tr><td>1</td></tr><tr><td>2</td></tr>") }, /do not fit q.*a <tr> for every row/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", col: 2 }, side: "after", content: html("<tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr><tr><td>4</td></tr>") }, /do not fit q/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", col: 2 }, side: "after", content: html("<tr><td>1</td></tr><tr></tr><tr><td>3</td></tr>") }, /do not fit q/u],
  ["cell_box", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "after", content: html("<tr><td>1</td><td></td><td><p>a</p><img></td></tr>") }, /content\.html: line 1, column 36/u],
  ["op_form", "InvalidParams", { op: "insert", at: cell(2, 2), side: "after", content: text("1") }, /one cell.*row or col alone/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "q", row: 2 }, side: "end", content: text("1") }, /side is "end"/u],
  ["cell_none", "Conflict", { op: "insert", at: { element: "q", row: 4 }, side: "after", content: text("1") }, /3 rows and 3 columns/u],
  ["op_form", "InvalidParams", { op: "insert", at: { element: "t", row: 1 }, side: "after", content: text("1") }, /t is no table/u],
  ["guard_missing", "InvalidParams", { op: "delete", target: { element: "q", row: 2 } }, /ifHash/u],
  ["guard_missing", "InvalidParams", { op: "delete", target: { element: "q", col: 3 } }, /ifHash/u],
  ["guard_missing", "InvalidParams", { op: "delete", target: cell(2, 2) }, /ifHash/u],
];

test.each(REFUSED.map((row) => [JSON.stringify(row[2]), row] as const))("[DECK-8] [DECK-60] refuses rows and columns with a code and what to do: %s", async (_title, [code, error, op, says]) => {
  const deck = await newDeck(PLAN);
  const refusal: Record<string, unknown> = { code, error, message: expect.stringMatching(says) };

  await expect(deck.refused(op)).resolves.toMatchObject(refusal);
});

test.each<[title: string, [ops: DeckOp[], refusal: Record<string, unknown>]]>([
  ["one that an earlier op removed", [[{ op: "delete", target: { element: "q", row: 2 }, force: true }, { op: "set", target: { element: "q", row: 2 }, style: { color: "red" } }], { code: "overlap", message: expect.stringMatching(/removed row 2 of q/u) }]],
  ["one past those before the edit", [[{ op: "insert", at: { element: "q" }, side: "end", content: html("<tr><td>1</td><td></td><td></td></tr>") }, { op: "delete", target: { element: "q", row: 4 } }], { code: "cell_none", message: expect.stringMatching(/3 rows and 3 columns/u) }]],
  ["the last", [[{ op: "delete", target: { element: "q", col: 1 }, force: true }, { op: "delete", target: { element: "q", col: 2 }, force: true }, { op: "delete", target: { element: "q", col: 3 }, force: true }], { code: "op_form", message: expect.stringMatching(/only col of q.*\{ "element": "q" \}/u) }]],
])("[DECK-57] [DECK-60] refuses a row or a column: %s", async (_title, [ops, refusal]) => {
  const deck = await newDeck(PLAN);

  await expect(deck.refused(...ops)).resolves.toMatchObject(refusal);
});

test("[DECK-57] a row with no words needs no hash", async () => {
  const deck = await newDeck('<section id="s1"><table id="q"><tr><td>a</td></tr><tr><td></td></tr></table></section>');
  await deck.edit({ op: "delete", target: { element: "q", row: 2 } });

  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(["<td>a</td>"]);
});
