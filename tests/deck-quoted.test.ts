import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { type AgentDeck, newDeck, slideOf } from "./support/deck-tools.ts";

/** A slide with each thing that holds words. */
const PLAN = `<section id="s1">
<h1 id="t">Harbour plan</h1>
<p id="p" style="font-size:32px">We move the <i>pilot</i> by six weeks. Ana owns the pilot.</p>
<ul id="l"><li>Costs fell 12%</li><li>Two ports opened<ul><li>Delft</li></ul></li><li>Ana leads sales</li></ul>
<table id="q"><tr><th>Year</th><th>Cost</th><th>Note</th></tr><tr><td>2026</td><td>10</td><td>high</td></tr><tr><td>2027</td><td>8</td><td></td></tr></table>
<chart id="c">{"mark":"bar","x":"year","y":["cost"]}

year,cost
2031,10</chart>
<aside><p>Welcome all.</p><p>Mention the ferry.</p></aside>
</section>`;

const text = (words: string): { text: string } => ({ text: words });

const html = (words: string): { html: string } => ({ html: words });

/** An element after some ops, without the tag around it. */
const after = async (id: string, ...ops: DeckOp[]): Promise<string> => {
  const deck = await newDeck(PLAN);
  await deck.edit(...ops);
  return innerOf(deck, id);
};

const innerOf = async (deck: AgentDeck, id: string): Promise<string> => (await deck.read({ kind: "element", id })).replace(/^(?:@.*\n)+<[^>]+>/u, "").replace(/<\/\w+>$/u, "");

const replaced = (find: string, content: { text: string } | { html: string }): DeckOp => ({ op: "replace", target: { find }, content });

/** An op or more, what they are on, and how that is then written. */
type Writing = [title: string, [id: string, ops: DeckOp[], gives: string]];

const WRITINGS: Writing[] = [
  ["writes words for others", ["p", [replaced("six weeks", text("eight weeks"))], "We move the <i>pilot</i> by eight weeks. Ana owns the pilot."]],
  ["writes words in the look they had", ["p", [replaced("the pilot by six", text("the second pilot by ten"))], "We move the second <i>pilot</i> by ten weeks. Ana owns the pilot."]],
  ["writes words in any case and spacing", ["p", [replaced("SIX   weeks", text("a year"))], "We move the <i>pilot</i> by a year. Ana owns the pilot."]],
  ["writes words for HTML", ["p", [replaced("six weeks", html("<b>eight</b> weeks"))], "We move the <i>pilot</i> by <b>eight</b> weeks. Ana owns the pilot."]],
  ["writes one of several", ["p", [{ op: "replace", target: { find: "pilot", nth: 2 }, content: text("test") }], "We move the <i>pilot</i> by six weeks. Ana owns the test."]],
  ["writes signs that HTML has", ["p", [replaced("six weeks", text("<6 & more>"))], "We move the <i>pilot</i> by &lt;6 &amp; more>. Ana owns the pilot."]],
  ["writes words before", ["p", [{ op: "insert", at: { find: "weeks" }, side: "before", content: text("long ") }], "We move the <i>pilot</i> by six long weeks. Ana owns the pilot."]],
  ["writes words after, in the look they follow", ["p", [{ op: "insert", at: { find: "pilot", nth: 1 }, side: "after", content: text(" ship") }], "We move the <i>pilot ship</i> by six weeks. Ana owns the pilot."]],
  ["writes HTML after", ["p", [{ op: "insert", at: { find: "six" }, side: "after", content: html(" <b>long</b>") }], "We move the <i>pilot</i> by six <b>long</b> weeks. Ana owns the pilot."]],
  ["writes no words, and one space where there were two", ["p", [{ op: "delete", target: { find: "six" } }], "We move the <i>pilot</i> by weeks. Ana owns the pilot."]],
  ["writes an item, and those in it come up", ["l", [{ op: "delete", target: { find: "Two ports opened" } }], "<li>Costs fell 12%</li><li>Delft</li><li>Ana leads sales</li>"]],
  ["writes items after one with more in it", ["l", [{ op: "insert", at: { find: "ports" }, side: "after", content: html("<li>Rotterdam</li><li><b>Ghent</b></li>") }], "<li>Costs fell 12%</li><li>Two ports opened<ul><li>Delft</li></ul></li><li>Rotterdam</li><li><b>Ghent</b></li><li>Ana leads sales</li>"]],
  ["writes an item before one in another", ["l", [{ op: "insert", at: { find: "Delft" }, side: "before", content: html("<li>Rotterdam</li>") }], "<li>Costs fell 12%</li><li>Two ports opened<ul><li>Rotterdam</li><li>Delft</li></ul></li><li>Ana leads sales</li>"]],
  ["writes words of a whole text", ["t", [{ op: "replace", target: { element: "t" }, content: text("Harbour plan 2027"), force: true }], "Harbour plan 2027"]],
  ["formats every mark", ["p", [{ op: "format", target: { find: "six" }, bold: true, italic: true, underline: true, strike: true, code: true }], "We move the <i>pilot</i> by <b><i><u><s><code>six</code></s></u></i></b> weeks. Ana owns the pilot."]],
  ["formats a link", ["p", [{ op: "format", target: { find: "Ana" , within: "p" }, link: "https://example.com/ana" }], 'We move the <i>pilot</i> by six weeks. <a href="https://example.com/ana">Ana</a> owns the pilot.']],
  ["formats colours", ["t", [{ op: "format", target: { find: "plan" }, color: "red", highlight: "#fff3b0" }], 'Harbour <span style="background:#fff3b0; color:#ff0000">plan</span>']],
  ["formats a mark off, and leaves the others", ["p", [{ op: "format", target: { element: "p" }, bold: true }, { op: "format", target: { element: "p" }, italic: false }], "<b>We move the pilot by six weeks. Ana owns the pilot.</b>"]],
  ["formats words of a heading that are not bold", ["t", [{ op: "set", target: { element: "t" }, style: { "font-weight": "700" } }, { op: "format", target: { find: "plan" }, bold: false }], 'Harbour <span style="font-weight:400">plan</span>']],
  ["formats every item", ["l", [{ op: "format", target: { element: "l" }, bold: true }], "<li><b>Costs fell 12%</b></li><li><b>Two ports opened</b><ul><li><b>Delft</b></li></ul></li><li><b>Ana leads sales</b></li>"]],
  ["gives words a size", ["l", [{ op: "set", target: { find: "12%" }, style: { "font-size": "48px", color: "red" } }], '<li>Costs fell <span style="color:#ff0000; font-size:48px">12%</span></li><li>Two ports opened<ul><li>Delft</li></ul></li><li>Ana leads sales</li>']],
  ["gives words a weight, in place of a mark", ["p", [{ op: "format", target: { find: "six" }, bold: true, italic: true }, { op: "set", target: { find: "six" }, style: { "font-weight": "600", "font-style": null } }], 'We move the <i>pilot</i> by <span style="font-weight:600">six</span> weeks. Ana owns the pilot.']],
];

test.each(WRITINGS)("[DECK-56] [DECK-58] [DECK-59] %s", async (_title, [id, ops, gives]) => {
  await expect(after(id, ...ops)).resolves.toBe(gives);
});

const cell = (row: number, col: number): { element: string; row: number; col: number } => ({ element: "q", row, col });

/** The rows of the table, each with its cells. */
const rowsIn = (inner: string): string[] => [...inner.matchAll(/<tr>(.*)<\/tr>/gu)].map(([, cells = ""]) => cells);

test.each<[title: string, [ops: DeckOp[], rows: string[]]]>([
  ["a cell", [[{ op: "replace", target: cell(3, 2), content: text("9"), force: true }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>9</td><td></td>"]]],
  ["an empty cell, which needs no hash", [[{ op: "replace", target: cell(3, 3), content: html("<i>best</i> year") }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td><i>best</i> year</td>"]]],
  ["no words of a cell, which stays", [[{ op: "delete", target: { find: "high" } }], ["<th>Year</th><th>Cost</th><th>Note</th>", "<td>2026</td><td>10</td><td></td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["the look of a row", [[{ op: "set", target: { element: "q", row: 2 }, style: { background: "lightyellow" } }], ["<th>Year</th><th>Cost</th><th>Note</th>", '<td style="background:#ffffe0">2026</td><td style="background:#ffffe0">10</td><td style="background:#ffffe0">high</td>', "<td>2027</td><td>8</td><td></td>"]]],
  ["the look of a column, and takes it away", [[{ op: "set", target: { element: "q", col: 2 }, style: { "text-align": "right", color: "red" } }, { op: "set", target: { element: "q", col: 2 }, style: { color: null } }], ['<th>Year</th><th style="text-align:right">Cost</th><th>Note</th>', '<td>2026</td><td style="text-align:right">10</td><td>high</td>', '<td>2027</td><td style="text-align:right">8</td><td></td>']]],
  ["the marks of a row", [[{ op: "format", target: { element: "q", row: 1 }, underline: true }], ["<th><u>Year</u></th><th><u>Cost</u></th><th><u>Note</u></th>", "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td></td>"]]],
  ["words of headers that are not bold, and leaves those that are not", [[{ op: "format", target: { element: "q" }, bold: false }], ['<th><span style="font-weight:400">Year</span></th><th><span style="font-weight:400">Cost</span></th><th><span style="font-weight:400">Note</span></th>', "<td>2026</td><td>10</td><td>high</td>", "<td>2027</td><td>8</td><td></td>"]]],
])("[DECK-57] writes %s", async (_title, [ops, rows]) => {
  expect(rowsIn(await after("q", ...ops))).toStrictEqual(rows);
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

test("[DECK-58] takes every style off", async () => {
  const deck = await newDeck(PLAN);
  await deck.edit({ op: "format", target: { find: "plan" }, underline: true, strike: true, code: true, color: "red", highlight: "yellow", link: "#x" });
  await deck.edit({ op: "format", target: { elements: ["t"] }, underline: false, strike: false, code: false, color: false, highlight: false, link: false });

  await expect(innerOf(deck, "t")).resolves.toBe("Harbour plan");
});

test("[DECK-56] finds words of the notes after those of the elements, and takes out a paragraph", async () => {
  const deck = await newDeck(PLAN);
  await deck.edit({ op: "replace", target: { find: "ferry", within: "s1" }, content: text("new ferry") }, { op: "format", target: { find: "welcome" }, bold: true });
  expect(await slideOf(deck, "s1")).toContain("<aside><p><b>Welcome</b> all.</p><p>Mention the new ferry.</p></aside>");
  await deck.edit({ op: "delete", target: { find: "Mention the new ferry." } });
  expect(await slideOf(deck, "s1")).toContain("<aside><p><b>Welcome</b> all.</p></aside>");
});

test("[DECK-2] [DECK-56] a quote is of the words before the first op, or else of those an earlier op wrote", async () => {
  const deck = await newDeck(PLAN);
  await deck.edit(
    { op: "insert", at: { find: "Two ports" }, side: "before", content: html("<li>Two ports closed</li>") },
    { op: "replace", target: { find: "pilot", nth: 1 }, content: text("test") },
    { op: "replace", target: { find: "pilot", nth: 2 }, content: text("trial") },
    { op: "format", target: { find: "six weeks" }, bold: true },
    { op: "format", target: { find: "trial" }, underline: true },
    { op: "format", target: { find: "Two ports" }, strike: true },
    { op: "delete", target: { find: "Two ports closed" } },
  );

  await expect(innerOf(deck, "p")).resolves.toBe("We move the <i>test</i> by <b>six weeks</b>. Ana owns the <u>trial</u>.");
  await expect(innerOf(deck, "l")).resolves.toContain("<li>Costs fell 12%</li><li><s>Two ports</s> opened<ul>");
});

test("[DECK-56] follows the words of an element that an earlier op moved", async () => {
  const deck = await newDeck(`${PLAN}<section id="s2"><p>x</p></section>`);
  await deck.edit({ op: "move", target: { element: "t" }, to: { slide: "s2" }, side: "end" }, { op: "replace", target: { find: "plan" }, content: text("map") });

  expect(await slideOf(deck, "s2")).toContain("Harbour map");
});

test("[DECK-40] [DECK-56] changes nothing beside the words, and names the element", async () => {
  const deck = await newDeck(PLAN);
  const before = await slideOf(deck, "s1");
  const { text: said } = await deck.edit(replaced("six", text("eight")));

  expect(await slideOf(deck, "s1")).toBe(before.replace("six", "eight"));
  expect(said).toMatch(/^@p [0-9a-f]{8} p "We move the pilot by eight weeks/mu);
  expect(said).not.toMatch(/^@[tlqc] /mu);
});

const REFUSED: [code: string, error: string, op: unknown, says: RegExp][] = [
  ["find_none", "Conflict", replaced("seven weeks", text("x")), /seven weeks.*as they are/u],
  ["find_none", "Conflict", replaced("2031", text("x")), /no text alone.*chart/u],
  ["find_none", "Conflict", replaced("10 high", text("x")), /no text alone/u],
  ["find_repeats", "InvalidParams", replaced("pilot", text("x")), /2 times.*nth, 1 to 2/u],
  ["find_repeats", "InvalidParams", { op: "replace", target: { find: "pilot", nth: 3 }, content: text("x") }, /nth, 1 to 2/u],
  ["target_none", "Conflict", { op: "replace", target: { find: "pilot", within: "zz" }, content: text("x") }, /target: .*"zz"/u],
  ["not_inline", "InvalidParams", replaced("six", html("a <div>b</div>")), /more than words/u],
  ["not_inline", "InvalidParams", replaced("Delft", html("<li>x</li>")), /before or after/u],
  ["cell_box", "InvalidParams", { op: "replace", target: cell(3, 3), content: html('<img src="file:dusk" alt="">') }, /content\.html: line 1, column 1, <img>/u],
  ["style_value", "InvalidParams", replaced("six", html('<b>a</b>\n<b style="color:shiny">b</b>')), /content\.html: line 2, column 11/u],
  ["cell_none", "Conflict", { op: "set", target: cell(4, 1), style: { color: "red" } }, /3 rows and 3 columns/u],
  ["cell_none", "Conflict", { op: "set", target: cell(1, 4), style: { color: "red" } }, /3 rows and 3 columns/u],
  ["guard_missing", "InvalidParams", { op: "replace", target: cell(3, 2), content: text("9") }, /ifHash/u],
  ["guard_missing", "InvalidParams", { op: "replace", target: { element: "t" }, content: text("9") }, /ifHash/u],
  ["op_form", "InvalidParams", { op: "replace", target: { element: "q", row: 2 }, content: text("9") }, /one cell.*row and col/u],
  ["op_form", "InvalidParams", { op: "replace", target: { element: "t", row: 2, col: 1 }, content: text("9") }, /t is no table/u],
  ["op_form", "InvalidParams", { op: "replace", target: { element: "l" }, content: text("9"), force: true }, /find, or send html/u],
  ["op_form", "InvalidParams", { op: "replace", target: { slide: "s1" }, content: text("9") }, /html/u],
  ["op_form", "InvalidParams", { op: "insert", at: { slide: "s1" }, side: "end", content: text("9") }, /html/u],
  ["op_form", "InvalidParams", { op: "insert", at: { find: "six" }, side: "end", content: text("9") }, /before.*after/u],
  ["op_form", "InvalidParams", { op: "insert", at: { find: "six" }, side: "after", content: html("<li>x</li>") }, /in no list/u],
  ["op_form", "InvalidParams", { op: "insert", at: { find: "six" }, side: "after", content: { section: { title: "x" } } }, /beside words/u],
  ["op_form", "InvalidParams", replaced("six", text(" ")), /holds nothing/u],
  ["op_form", "InvalidParams", { op: "delete", target: { find: "Harbour plan" } }, /all the words of t.*Delete the element/u],
  ["op_form", "InvalidParams", { op: "format", target: { find: "six" } }, /bold, italic/u],
  ["op_form", "InvalidParams", { op: "format", target: { element: "c" }, bold: true }, /no words/u],
  ["op_form", "InvalidParams", { op: "format", target: cell(3, 3), bold: true }, /no words/u],
  ["op_form", "InvalidParams", { op: "set", target: { find: "six" }, attrs: { class: "x" } }, /attrs.*style/u],
  ["style_unknown", "InvalidParams", { op: "set", target: { find: "six" }, style: { left: "4px" } }, /no left.*color/u],
  ["style_unknown", "InvalidParams", { op: "set", target: cell(1, 1), style: { left: "4px" } }, /no left.*vertical-align/u],
  ["style_value", "InvalidParams", { op: "format", target: { find: "six" }, color: "shiny" }, /shiny/u],
  ["attribute_value", "InvalidParams", { op: "format", target: { find: "six" }, link: "javascript:x" }, /https/u],
  ["no_change", "InvalidParams", { op: "format", target: { find: "six" }, bold: false }, /already/u],
];

test.each(REFUSED.map((row) => [`${row[0]}: ${JSON.stringify(row[2])}`, row] as const))("[DECK-8] refuses words with a code and what to do: %s", async (_title, [code, error, op, says]) => {
  const refusal = await (await newDeck(PLAN)).refused(op);

  expect([refusal.code, refusal.error]).toStrictEqual([code, error]);
  expect(refusal.message).toMatch(says);
});

test("[DECK-8] shows where words are, and those most like them", async () => {
  const deck = await newDeck(PLAN);
  const { current: places } = await deck.refused(replaced("pilot", text("x")));
  const { current: like } = await deck.refused(replaced("by seven weeks Ana", text("x")));

  expect(places?.split("\n")).toStrictEqual(['nth 1 @p "We move the pilot by six weeks. Ana owns …"', 'nth 2 @p "…six weeks. Ana owns the pilot."']);
  expect(like).toBe('@p "We move the pilot by six weeks. Ana owns the pilot."');
});

test("[DECK-8] refuses words that an earlier op of the edit changed", async () => {
  const refusal = await (await newDeck(PLAN)).refused(replaced("six weeks", text("a year")), { op: "format", target: { find: "six weeks" }, bold: true });

  expect(refusal).toMatchObject({ code: "overlap", error: "InvalidParams" });
});

test("[DECK-7] one cell takes the hash of its table", async () => {
  const deck = await newDeck(PLAN);
  const ifHash = await deck.hashOf({ element: "q" });
  await deck.edit({ op: "replace", target: cell(3, 2), content: text("9"), ifHash });

  await expect(deck.refused({ op: "replace", target: cell(2, 2), content: text("11"), ifHash })).resolves.toMatchObject({ code: "guard_mismatch" });
});

/** What a small model sent for twelve changes of this slide, in one call. */
const TWELVE: DeckOp[] = [
  replaced("six weeks", text("eight weeks")),
  { op: "format", target: { find: "pilot", nth: 2, within: "p" }, bold: true },
  { op: "format", target: { find: "Ana", within: "p" }, link: "https://example.com/ana" },
  { op: "format", target: { find: "12%", within: "l" }, color: "red" },
  { op: "set", target: { find: "12%", within: "l" }, style: { "font-size": "48px" } },
  { op: "delete", target: { find: "Two ports opened", within: "l" } },
  { op: "insert", at: { find: "Costs fell 12%", within: "l" }, side: "after", content: html("<li>Rotterdam is next</li>") },
  { op: "replace", target: cell(3, 2), content: text("9"), force: true },
  { op: "set", target: cell(2, 2), style: { "background-color": "lightyellow" } },
  { op: "replace", target: cell(3, 3), content: html("<i>best</i> year") },
  { op: "format", target: { element: "q", row: 1 }, underline: true },
  { op: "insert", at: { find: "ferry", within: "s1" }, side: "before", content: text("new ") },
  { op: "format", target: { find: "Harbour plan", within: "t" }, highlight: "yellow" },
];

test("[DECK-2] [DECK-56] [DECK-57] [DECK-58] makes many changes of one slide in one call", async () => {
  const deck = await newDeck(PLAN);
  await deck.edit(...TWELVE);

  await expect(innerOf(deck, "t")).resolves.toBe('<span style="background:#ffff00">Harbour plan</span>');
  await expect(innerOf(deck, "p")).resolves.toBe('We move the <i>pilot</i> by eight weeks. <a href="https://example.com/ana">Ana</a> owns the <b>pilot</b>.');
  await expect(innerOf(deck, "l")).resolves.toBe('<li>Costs fell <span style="color:#ff0000; font-size:48px">12%</span></li><li>Rotterdam is next</li><li>Delft</li><li>Ana leads sales</li>');
  expect(rowsIn(await innerOf(deck, "q"))).toStrictEqual(["<th><u>Year</u></th><th><u>Cost</u></th><th><u>Note</u></th>", '<td>2026</td><td style="background:#ffffe0">10</td><td>high</td>', "<td>2027</td><td>9</td><td><i>best</i> year</td>"]);
  expect(await slideOf(deck, "s1")).toContain("<p>Mention the new ferry.</p>");
});
