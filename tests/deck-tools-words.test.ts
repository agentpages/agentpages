import type { DeckOp } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { elementOf, newDeck } from "./support/deck-tools.ts";
import { editOf, outcomeOf } from "./support/deck-tools-said.ts";

const LOOKS = `<section id="s1">
<p id="w" style="font-weight:600">semi bold</p>
<p id="v" style="font-style:italic">slanted</p>
<div id="gg" style="font-weight:700"><p id="pp">deep</p></div>
<ul id="ul"><li style="font-weight:700">heavy item</li><li>light item</li></ul>
<table id="tb"><tr><th>head</th></tr><tr><td>cell</td></tr></table>
<p id="sp">&nbsp;</p>
<p id="pl">plain <b>bold</b> end <span style="color:#ff0000">red</span></p>
</section>`;

/** An element after an edit of a new deck, or why the edit is refused. */
const afterEdit = async ({ ops, element, html = LOOKS }: { ops: DeckOp[]; element: string; html?: string }): Promise<string> => {
  const deck = await newDeck(html);
  const said = await outcomeOf(deck, ops);
  return said.includes(": ") && !said.startsWith("@") ? said : elementOf(deck, element);
};

const format = (target: Extract<DeckOp, { op: "format" }>["target"], styles: Record<string, unknown>): DeckOp => ({ op: "format", target, ...styles });

test("[DECK-58] words that are not to be bold or italic say so where what they are in is", async () => {
  expect(
    await Promise.all([
      afterEdit({ ops: [format({ elements: ["w"] }, { bold: false })], element: "w" }),
      afterEdit({ ops: [format({ elements: ["v"] }, { italic: false })], element: "v" }),
      afterEdit({ ops: [format({ elements: ["v"] }, { italic: true })], element: "v" }),
      afterEdit({ ops: [format({ elements: ["pp"] }, { bold: false })], element: "gg" }),
      afterEdit({ ops: [format({ find: "heavy", within: "ul" }, { bold: false })], element: "ul" }),
      afterEdit({ ops: [{ op: "set", target: { theme: true }, attrs: { kinds: { td: { "font-weight": "700" } } } }, format({ element: "tb", row: 2, col: 1 }, { bold: false })], element: "tb" }),
      afterEdit({ ops: [format({ elements: ["pl"] }, { bold: false, italic: false })], element: "pl" }),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "<p id="w" style="font-weight:600"><span style="font-weight:400">semi bold</span></p>",
      "<p id="v" style="font-style:italic"><span style="font-style:normal">slanted</span></p>",
      "<p id="v" style="font-style:italic"><i>slanted</i></p>",
      "<div id="gg" style="font-weight:700">
      <p id="pp"><span style="font-weight:400">deep</span></p>
    </div>",
      "<ul id="ul"><li style="font-weight:700"><span style="font-weight:400">heavy</span> item</li><li>light item</li></ul>",
      "<table id="tb">
      <tr><th>head</th></tr>
      <tr><td><span style="font-weight:400">cell</span></td></tr>
    </table>",
      "<p id="pl">plain bold end <span style="color:#ff0000">red</span></p>",
    ]
  `);
});

test("[DECK-58] a format of what holds no words, or of what is not there, is refused", async () => {
  expect(await Promise.all([editOf([format({ elements: ["sp"] }, { bold: true })], LOOKS), editOf([format({ elements: ["zz"] }, { bold: true })], LOOKS)])).toMatchInlineSnapshot(`
    [
      "InvalidParams op_form: ops[0] format: target: it holds no words.",
      "Conflict target_none: ops[0] format: target: There is no element "zz" in the deck. There are: w, v, gg, pp, ul, tb, sp, pl. The outline and a slide read with deck_read have the ids.",
    ]
  `);
});

test("[DECK-59] a set of words or cells takes a style of theirs, and no attrs", async () => {
  expect(
    await Promise.all([
      editOf([{ op: "set", target: { find: "bold", within: "pl" }, style: { color: "#ff0000" }, attrs: { lang: "en" } }], LOOKS),
      editOf([{ op: "set", target: { find: "bold", within: "pl" } }], LOOKS),
      editOf([{ op: "set", target: { find: "bold", within: "pl" }, style: { opacity: "1" } }], LOOKS),
      editOf([{ op: "set", target: { element: "tb", row: 1 }, style: { opacity: "1" } }], LOOKS),
      afterEdit({ ops: [{ op: "set", target: { find: "bold", within: "pl" }, style: { "font-weight": null } }], element: "pl" }),
      afterEdit({ ops: [{ op: "set", target: { find: "red", within: "pl" }, style: { color: null } }], element: "pl" }),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams op_form: ops[0] set: attrs: words and cells have none. Send style, or marks such as bold with the op format.",
      "InvalidParams op_form: ops[0] set: attrs: words and cells have none. Send style, or marks such as bold with the op format.",
      "InvalidParams style_unknown: ops[0] set: style: words have no opacity. They take background, color, font-family, font-size, font-weight, font-style, font-variant-numeric, line-height, letter-spacing, text-transform, text-shadow, text-decoration, text-decoration-color, text-decoration-thickness, white-space.",
      "InvalidParams style_unknown: ops[0] set: style: cells have no opacity. They take width, height, padding-top, padding-right, padding-bottom, padding-left, vertical-align, background, border-top, border-right, border-bottom, border-left, color, font-family, font-size, font-weight, font-style, font-variant-numeric, line-height, letter-spacing, text-align, text-transform, text-shadow, text-decoration, text-decoration-color, text-decoration-thickness, white-space, text-wrap, writing-mode.",
      "<p id="pl">plain bold end <span style="color:#ff0000">red</span></p>",
      "<p id="pl">plain <b>bold</b> end red</p>",
    ]
  `);
});

test("[DECK-56] text in place of words keeps the look of the letters it follows", async () => {
  expect(
    await Promise.all([
      afterEdit({ ops: [{ op: "replace", target: { find: "bold end", within: "pl" }, content: { text: "boldly end" } }], element: "pl" }),
      afterEdit({ ops: [{ op: "replace", target: { find: "plain bold", within: "pl" }, content: { text: "plain" } }], element: "pl" }),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "<p id="pl">plain <b>boldly</b> end <span style="color:#ff0000">red</span></p>",
      "<p id="pl">plain end <span style="color:#ff0000">red</span></p>",
    ]
  `);
});

const QUOTES = `<section id="s1"><p id="a">abcdefghijklmnopqrstuvw dup abcdefghijklmnopqrstuvw</p><p id="b">Spring</p><p id="c">Sprung</p></section>
<section id="s2">${Array.from({ length: 8 }, (_, at) => `<p id="r${String(at)}">dup ${String(at)}</p>`).join("")}</section>
<section id="s3"><div id="g"><p id="e">inner words</p></div><p id="i">Ask Ana</p><aside><p>Notes say Spring</p></aside></section>`;

const reworded = (target: { find: string; within?: string }, text: string): DeckOp => ({ op: "replace", target, content: { text } });

test("[DECK-56] a quote that is not there, or there more than once, is refused with where it is or what is like it", async () => {
  expect(
    await Promise.all([
      editOf([reworded({ find: "dup" }, "x")], QUOTES),
      editOf([reworded({ find: "Spring Ana" }, "x")], QUOTES),
      editOf([reworded({ find: "Spring", within: "s2" }, "x")], QUOTES),
      editOf([reworded({ find: "zzzz" }, "x")], QUOTES),
      editOf([reworded({ find: "Spring", within: "zz" }, "x")], QUOTES),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams find_repeats: ops[0] replace: target: "dup" is there 9 times, as \`current\` shows. Send nth, 1 to 9, the id of a slide or an element as within, or a longer quote.
    current:
    nth 1 @a "abcdefghijklmnopqrstuvw dup abcdefghijklmnopqrstuvw"
    nth 2 @r0 "dup 0"
    nth 3 @r1 "dup 1"
    nth 4 @r2 "dup 2"
    nth 5 @r3 "dup 3"
    nth 6 @r4 "dup 4"
    nth 7 @r5 "dup 5"
    nth 8 @r6 "dup 6"
    and 1 more",
      "Conflict find_none: ops[0] replace: target: No text, item, cell or notes have "Spring Ana". Quote the words as they are, without tags.
    current:
    @b "Spring"
    @i "Ask Ana"",
      "Conflict find_none: ops[0] replace: target: No text, item, cell or notes in s2 have "Spring". It is there as \`current\` says, but in no text alone. Quote words of one item or cell, and replace a chart or a drawing whole.
    current:
    @s1 @b p "Spring"
    @s3 notes "Notes say Spring"",
      "Conflict find_none: ops[0] replace: target: No text, item, cell or notes have "zzzz". Quote the words as they are, without tags.",
      "Conflict target_none: ops[0] replace: target: There is no element "zz" in the deck. There are: a, b, c, r0, r1, r2, r3, r4, r5, r6, r7, g, e, i. The outline and a slide read with deck_read have the ids.",
    ]
  `);
});

test("[DECK-56] a quote is of the words before the first op, or of those an earlier op wrote", async () => {
  expect(
    await Promise.all([
      editOf([{ op: "delete", target: { element: "b" }, force: true }, reworded({ find: "Spring", within: "s1" }, "Fall")], QUOTES),
      editOf([{ op: "move", target: { element: "b" }, to: { slide: "s3" }, side: "end" }, { op: "insert", at: { slide: "s2" }, side: "end", content: { html: '<p id="y">Spring again</p>' } }, reworded({ find: "Spring", within: "b" }, "Fall")], QUOTES),
      editOf([{ op: "insert", at: { slide: "s1" }, side: "end", content: { html: '<p id="y">Spring again</p>' } }, reworded({ find: "Spring", within: "y" }, "Fall")], QUOTES),
      editOf([reworded({ find: "inner", within: "g" }, "outer")], QUOTES),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams overlap: ops[1] replace: target: An earlier op of this edit changed "Spring". Quote the words as that op leaves them, or do both in one op.",
      "@s1 hash 2 elements "abcdefghijklmnopqrstuvw dup abcdefghijklmnopqrst…"
    @s2 hash 9 elements "dup 0"
    @y hash p "Spring again"
    @s3 hash 4 elements "inner words"
    @b hash p "Fall"",
      "@s1 hash 4 elements "abcdefghijklmnopqrstuvw dup abcdefghijklmnopqrst…"
    @y hash p "Fall again"",
      "@s3 hash 3 elements "outer words"
    @g hash group of 1
    @e hash p "outer words"",
    ]
  `);
});

test("[DECK-56] html beside or in place of words is words in a line, and <li> beside words of an item adds items", async () => {
  const long = `<b>${"word ".repeat(14)}</b><li>x</li>`;
  expect(
    await Promise.all([
      editOf([{ op: "insert", at: { find: "heavy" }, side: "after", content: { html: "and <li>more</li>" } }], LOOKS),
      editOf([{ op: "insert", at: { find: "bold", within: "pl" }, side: "after", content: { html: "<li>more</li>" } }], LOOKS),
      editOf([{ op: "replace", target: { find: "bold", within: "pl" }, content: { html: long } }], LOOKS),
      editOf([{ op: "replace", target: { find: "bold", within: "pl" }, content: { html: "<td>x</td>" } }], LOOKS),
      editOf([{ op: "insert", at: { element: "tb", row: 1 }, side: "after", content: { html: "x<tr><td>y</td></tr>" } }], LOOKS),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "InvalidParams not_inline: ops[0] insert: content.html: "and <li>more</li>" is more than words in a line. Beside a quoted item, <li> adds items. Elements go beside an element or take its place: send { element } in place of the words.",
      "InvalidParams op_form: ops[0] insert: content.html: an <li> goes beside the words of an item, and these are in no list.",
      "InvalidParams not_inline: ops[0] replace: content.html: "<b>word word word word word word word word word word word wo" is more than words in a line. Beside a quoted item, <li> adds items. Elements go beside an element or take its place: send { element } in place of the words.",
      "InvalidParams not_inline: ops[0] replace: content.html: "<td>x</td>" is more than words in a line. Beside a quoted item, <li> adds items. Elements go beside an element or take its place: send { element } in place of the words.",
      "InvalidParams op_form: ops[0] insert: content: rows and columns are sent as html of <tr>. Send a <tr> for each new row, with a cell for every column. Beside a column: Send a <tr> for every row, also the first, with only its new cells.",
    ]
  `);
});

const TABLE = '<section id="s1"><table id="t"><tr><td colspan="2">wide</td></tr><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table></section>';

test("[DECK-60] rows and columns go into a table whose rows differ in length, and whose cells are merged", async () => {
  expect(
    await Promise.all([
      afterEdit({ ops: [{ op: "insert", at: { element: "t", col: 2 }, side: "after", content: { html: "<tr><td>x</td></tr><tr><td>y</td></tr><tr><td>z</td></tr>" } }], element: "t", html: TABLE }),
      afterEdit({ ops: [{ op: "delete", target: { element: "t", row: 2 }, force: true }], element: "t", html: TABLE }),
      afterEdit({ ops: [{ op: "delete", target: { element: "t", col: 2 }, force: true }], element: "t", html: TABLE }),
      afterEdit({ ops: [{ op: "insert", at: { element: "t" }, side: "end", content: { html: "<tr><td>p</td><td>q</td></tr>" } }], element: "t", html: '<section id="s1"><table id="t"><tr><td rowspan="3">tall</td><td>a</td></tr><tr><td>b</td></tr></table></section>' }),
      afterEdit({ ops: [{ op: "insert", at: { element: "t" }, side: "end", content: { html: "<tr><td>p</td><td>q</td></tr>" } }], element: "t", html: '<section id="s1"><table id="t"><tr><td>a</td><td>b</td></tr><tr><td rowspan="3">low</td><td>c</td></tr></table></section>' }),
    ]),
  ).toMatchInlineSnapshot(`
    [
      "<table id="t">
      <tr><td colspan="2">wide</td><td>x</td></tr>
      <tr><td>a</td><td>b</td><td>y</td></tr>
      <tr><td>c</td><td></td><td>z</td></tr>
    </table>",
      "<table id="t">
      <tr><td colspan="2">wide</td></tr>
      <tr><td>c</td><td></td></tr>
    </table>",
      "<table id="t">
      <tr><td>wide</td></tr>
      <tr><td>a</td></tr>
      <tr><td>c</td></tr>
    </table>",
      "<table id="t">
      <tr><td rowspan="2">tall</td><td>a</td></tr>
      <tr><td>b</td></tr>
      <tr><td>p</td><td>q</td></tr>
    </table>",
      "<table id="t">
      <tr><td>a</td><td>b</td></tr>
      <tr><td>low</td><td>c</td></tr>
      <tr><td>p</td><td>q</td></tr>
    </table>",
    ]
  `);
});
