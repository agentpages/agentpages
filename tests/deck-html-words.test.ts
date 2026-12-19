import type { ElementContent, HtmlSlide } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, NO_THEME } from "./support/deck-html.js";

const contentsOf = (inner: string): ElementContent[] => [...accepted(`<section>${inner}</section>`).contents.values()];

const WORDS: readonly [what: string, html: string, content: ElementContent][] = [
  [
    "marks, links and coloured words",
    '<p>Plan <b>now</b> and <i>then</i>, <a href="https://a.example">see</a> <span style="color:red">red</span></p>',
    { words: [{ text: "Plan " }, { text: "now", bold: true }, { text: " and " }, { text: "then", italic: true }, { text: ", " }, { text: "see", href: "https://a.example" }, { text: " " }, { text: "red", look: { color: "#ff0000" } }] },
  ],
  ["marks in each other", "<p><b>a<i>b</i></b><code>c</code></p>", { words: [{ text: "a", bold: true }, { text: "b", bold: true, italic: true }, { text: "c", code: true }] }],
  ["breaks and the space around them", "<p> a <br> b  c </p>", { words: [{ text: "a\nb c" }] }],
  ["each space of a <pre>", "<pre>\na\n  b</pre>", { words: [{ text: "a\n  b" }] }],
  ["the line ends of a <pre>, however they are written", "<pre>a\rb\r\nc</pre>", { words: [{ text: "a\nb\nc" }] }],
  ["raised and lowered words", "<p>x<sup>2</sup>y<sub>i</sub></p>", { words: [{ text: "x" }, { text: "2", script: "super" }, { text: "y" }, { text: "i", script: "sub" }] }],
  ["a <b> that is not bold", '<p><b style="font-weight:400;color:red">x</b></p>', { words: [{ text: "x", look: { color: "#ff0000", "font-weight": "400" } }] }],
  [
    "a list in a list",
    "<ul><li>One<ol><li>In</li></ol></li><li>Two</li></ul>",
    {
      items: [
        { depth: 0, ordered: false, words: [{ text: "One" }] },
        { depth: 1, ordered: true, words: [{ text: "In" }] },
        { depth: 0, ordered: false, words: [{ text: "Two" }] },
      ],
    },
  ],
  [
    "the cells of a table",
    '<table><tr><th colspan="2">A</th></tr><tr><td style="text-align:right">1</td><td><b>2</b></td></tr></table>',
    {
      rows: [
        [{ header: true, colspan: 2, classes: [], style: {}, words: [{ text: "A" }] }],
        [
          { header: false, classes: [], style: { "text-align": "right" }, words: [{ text: "1" }] },
          { header: false, classes: [], style: {}, words: [{ text: "2", bold: true }] },
        ],
      ],
    },
  ],
  ["the rows of a chart with the line ends of an old computer", '<chart>{"mark":"bar"}\r\rq,v\ra,1\r</chart>', { csv: "q,v\na,1" }],
  ["the rows of a chart", '<chart>{"mark":"bar"}\n\nq,v\na,1\n</chart>', { csv: "q,v\na,1" }],
];

test.for(WORDS)("[DECK-3] %s are kept beside the elements", ([, html, content]) => {
  expect(contentsOf(html)).toEqual([content]);
});

test("[DECK-3] an <aside> right in a slide is its notes, a paragraph each", () => {
  const { slides } = accepted("<section><p>x</p><aside><p>Say hello.</p><p>Then <b>stop</b>.</p></aside></section>");
  expect(slides.map(({ slide, notes }) => [slide.elements.length, notes])).toEqual([[1, [[{ text: "Say hello." }], [{ text: "Then " }, { text: "stop", bold: true }, { text: "." }]]]]);
});

const stylesOf = ({ slide }: HtmlSlide): unknown[] => slide.elements.map(({ kind, attributes, style }) => ({ kind, attributes, style }));

const styleOf = (style: string): unknown => accepted(`<section><p style="${style}">x</p></section>`).slides[0]?.slide.elements[0]?.style;

const VALUES: readonly [written: string, stored: Record<string, string>][] = [
  ["padding:1em 20px", { "padding-top": "16px", "padding-right": "20px", "padding-bottom": "16px", "padding-left": "20px" }],
  ["font-size:30px;padding-left:2em", { "font-size": "30px", "padding-left": "60px" }],
  ["width:calc(100px - 20px * 2 / 4)", { width: "90px" }],
  ["width:calc(2em + (1px + 1in))", { width: "129px" }],
  ["width:clamp(10px, 5vw, 60px)", { width: "60px" }],
  ["width:min(50%, 70%)", { width: "50%" }],
  ["border:2px solid rgb(0 0 0 / 50%)", Object.fromEntries(["top", "right", "bottom", "left"].map((side) => [`border-${side}`, "2px solid #00000080"]))],
  ["color:hsl(0 100% 50%);letter-spacing:.05em", { color: "#ff0000", "letter-spacing": "0.05em" }],
  ["font:italic 700 30px/1.2 Inter, sans-serif", { "font-family": "Inter, sans-serif", "font-size": "30px", "font-style": "italic", "font-weight": "700", "line-height": "1.2" }],
  ...Object.entries({ "3rem": "48px", "3pt": "4px", "1pc": "16px", "1in": "96px", "2.54cm": "96px", "25.4mm": "96px", "101.6q": "96px", "10vw": "192px", "10vh": "108px", "10vmin": "108px", "10vmax": "192px", "33.33333%": "33.333%", "max(10px, 20px, 5px)": "20px", "clamp(10px, 5px, 60px)": "10px", "calc(-1 * (2px - 12px) + 5px)": "15px" }).map(
    ([written, stored]): [string, Record<string, string>] => [`width:${written}`, { width: stored }],
  ),
  ...Object.entries({ ".25turn": "90deg", "100grad": "90deg", "3.14159265rad": "180deg", "-8deg": "-8deg" }).map(([written, stored]): [string, Record<string, string>] => [`transform:rotate(${written})`, { transform: `rotate(${stored})` }]),
  ["color:red !important;color:blue", { color: "#ff0000" }],
];

test.for(VALUES)("[DECK-3] the style %s is stored in the one form of each property", ([written, stored]) => {
  expect(styleOf(written)).toEqual(stored);
});

const SUMS: readonly [value: string, reason: string][] = [
  ["calc(1em 1px)", 'There is no sign before "1px" in a sum'],
  ["calc(1px / 0)", "A length is divided only by a number, and not by 0"],
  ["calc(5px * 2px)", "A length is multiplied only by a number"],
  ["calc(50% - 5px)", "A size is in px or in %, not in both: use a flex or grid group to share out what is left"],
];

test.for(SUMS)("[DECK-3] the sum %s is refused and never stored as something else", ([value, reason]) => {
  expect(() => accepted(`<section><p style="width:${value}">x</p></section>`)).toThrow(`width: ${reason}`);
});

test("[DECK-3] what is pinned in an element that is not positioned stands on the slide, as CSS has it", () => {
  const { slides } = accepted('<section><div style="opacity:.5;color:red"><p style="position:absolute;left:0;top:0">y</p></div></section>');
  expect(slides.flatMap(stylesOf)).toEqual([
    { kind: "group", attributes: {}, style: { color: "#ff0000", opacity: "0.5" } },
    { kind: "text", attributes: { tag: "p" }, style: { position: "absolute", left: "0px", top: "0px", color: "#ff0000", opacity: "0.5" } },
  ]);
});

test("[DECK-3] a picture that CSS puts behind an element is a picture pinned in it", () => {
  const { slides } = accepted('<section><div style="background:url(file:dusk) center/cover;width:400px"><p>on it</p></div></section>');
  expect(slides[0]?.slide.elements[0]?.children[0]).toMatchObject({ kind: "picture", attributes: { file: "dusk" }, style: { position: "absolute", "object-fit": "cover" } });
});

test("[DECK-3] the rules of a page that names its slides reach elements alone", () => {
  const { slides } = accepted("<style>section>p{color:red}</style><p>a</p>", { as: "elements" });
  expect(slides.flatMap(stylesOf)).toEqual([{ kind: "text", attributes: { tag: "p" }, style: { color: "#ff0000" } }]);
});

test("[DECK-3] elements alone are read for a slide that is there, and keep clear of the ids it has", () => {
  const { slides } = accepted('<p id="x">One</p>Two', { as: "elements", theme: NO_THEME, hasSlides: true });
  expect(slides.map(({ slide }) => slide.elements.map(({ id }) => id))).toEqual([["x", "n1"]]);
  expect(() => accepted('<p id="x">One</p>', { as: "elements", taken: new Set(["x"]) })).toThrow('Another element has the id "x"');
});

test("[DECK-4] the colours and fonts of the whole page are those of the theme", () => {
  const { added, slides } = accepted("<style>:root{--ink:#112233;--head:Georgia, serif}h1{font-family:var(--head);color:var(--ink)}</style><section><h1>a</h1><h1>b</h1></section>");
  expect(added).toEqual({ colors: { ink: "#112233" }, fonts: { head: "Georgia, serif" }, kinds: { h1: { color: "var(--ink)", "font-family": "var(--head)" } }, styles: [] });
  expect(slides[0]?.slide.elements.map(({ style }) => style)).toEqual([{}, {}]);
});

test("[DECK-3] a slide, a cell and an item say only what the HTML says of them", () => {
  const { slides, contents } = accepted('<section><table><tr><td rowspan="2">a</td><td>b</td></tr></table></section><section id="s"><li>a<ol><li>b</li></ol></li></section>');
  expect(slides.map(({ id, slide }) => ({ id, attributes: slide.attributes, kinds: slide.elements.map(({ kind }) => kind) }))).toEqual([
    { id: undefined, attributes: {}, kinds: ["text"] },
    { id: "s", attributes: {}, kinds: ["text"] },
  ]);
  expect(slides.map((slide) => "id" in slide)).toEqual([false, true]);
  const cell = { header: false, classes: [], style: {} };
  expect([...contents.values()]).toStrictEqual([
    { rows: [[{ ...cell, rowspan: 2, words: [{ text: "a" }] }, { ...cell, words: [{ text: "b" }] }]] },
    { items: [{ depth: 0, ordered: false, words: [{ text: "a" }] }, { depth: 1, ordered: true, words: [{ text: "b" }] }] },
  ]);
});

test("[DECK-3] words and lists are texts, with the tag that says what they are, and no tag when none does", () => {
  const { slides } = accepted("<section><div>a</div><h4>b</h4><ol><li>c</li></ol><li>d</li><table></table></section>");
  const made = slides.flatMap(({ slide }) => slide.elements).map(({ kind, attributes }) => ({ kind, attributes }));
  expect(made).toStrictEqual([
    { kind: "text", attributes: {} },
    { kind: "text", attributes: { tag: "h3" } },
    { kind: "text", attributes: { tag: "ol" } },
    { kind: "text", attributes: { tag: "ul" } },
    { kind: "text", attributes: { tag: "table" } },
  ]);
});
