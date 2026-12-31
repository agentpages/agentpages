import { expect, test } from "vitest";
import { accepted, refused } from "./support/deck-html.js";
import { keptBy, looksOf, OLD_DECK, ruled } from "./support/deck-looks.js";

const MIXED = '<h1 id="a">a</h1><p id="b">b</p><p id="c">c</p><p id="d">d</p><h2 id="e">e</h2>';

const FITS: readonly [selector: string, inner: string, fitted: string[]][] = [
  ["P", MIXED, ["b", "c", "d"]],
  ["*", '<p id="a">a</p><h1 id="b">b</h1>', ["a", "b"]],
  ["#b", MIXED, ["b"]],
  [".x", '<p id="a" class="x">a</p><p id="b" class="y">b</p>', ["a"]],
  ['[class="x y"]', '<p id="a" class="x y">a</p><p id="b" class="x">b</p>', ["a"]],
  ["[dir]", '<p id="a" dir="ltr">a</p><p id="b">b</p>', ["a"]],
  [":first-child", `<div id="g">${MIXED}</div>`, ["g", "a"]],
  ["p:first-child", MIXED, []],
  ["p:last-child", MIXED, []],
  ["p:only-child", '<div><p id="a">a</p></div><div><p id="b">b</p><h1>c</h1></div><div><h1>d</h1><p id="e">e</p></div>', ["a"]],
  ["p:first-of-type", MIXED, ["b"]],
  ["p:last-of-type", MIXED, ["d"]],
  ["p:nth-of-type(2)", MIXED, ["c"]],
  ["p:nth-last-of-type(3)", MIXED, ["b"]],
  ["p:nth-child(3)", MIXED, ["c"]],
  ["p:nth-last-child(2)", MIXED, ["d"]],
  ["p:NTH-CHILD(ODD)", MIXED, ["c"]],
  ["p:nth-child(even)", MIXED, ["b", "d"]],
  ["p:nth-child(n+3)", MIXED, ["c", "d"]],
  ["p:nth-child(-n+3)", MIXED, ["b", "c"]],
  ["p:nth-child(2n)", MIXED, ["b", "d"]],
  ["p:NOT(#b, #c)", MIXED, ["d"]],
  [":is(h1, h2)", MIXED, ["a", "e"]],
  ["div p", '<div id="a"><div id="b"><p id="c">c</p></div></div><p id="d">d</p>', ["c"]],
  ["div > div > p", '<div id="a"><div id="b"><p id="c">c</p></div><p id="d">d</p></div>', ["c"]],
  ["h1 + p", MIXED, ["b"]],
  ["h1 ~ p", MIXED, ["b", "c", "d"]],
];

test.for(FITS)("[DECK-3] the selector %s fits the elements that CSS says", ([selector, inner, fitted]) => {
  const looks = looksOf(ruled(`${selector}{opacity:.5}`, inner));
  expect(looks.filter(([, { opacity }]) => opacity === "0.5").map(([id]) => id)).toEqual(fitted);
});

/** Two rules for one element, `<p id="a" class="b c">` in a slide. */
const WINNERS: readonly [why: string, css: string, color: string][] = [
  ["an id over two classes", "#a{color:red}.b.c{color:blue}", "#ff0000"],
  ["a class over two tags", ".b{color:red}section p{color:blue}", "#ff0000"],
  ["a class over a tag and a class", ".b.c{color:red}p.b{color:blue}", "#ff0000"],
  ["two tags over one", "section p{color:red}p{color:blue}", "#ff0000"],
  ["a tag over *", "p{color:red}*{color:blue}", "#ff0000"],
  ["an attribute over two tags", "[id]{color:red}section p{color:blue}", "#ff0000"],
  ["a place over two tags", "p:first-child{color:red}section p{color:blue}", "#ff0000"],
  ["a counted place over two tags", "p:nth-child(1){color:red}section p{color:blue}", "#ff0000"],
  ["the heaviest of a list, when it is first", ":is(#a, h1){color:red}.b.c{color:blue}", "#ff0000"],
  ["the heaviest of a list, when it is last", ":is(h1, #a){color:red}.b.c{color:blue}", "#ff0000"],
  ["what :not() leaves out", "p:not(#z){color:red}.b.c{color:blue}", "#ff0000"],
  ["a list of classes over a tag", ":is(.b){color:red}p{color:blue}", "#ff0000"],
  ["a class over a list of tags", ".b{color:red}:is(p){color:blue}", "#ff0000"],
  ["the later of two classes", ".c{color:red}.b{color:blue}", "#0000ff"],
  ["the later of two classes in the other order", ".b{color:red}.c{color:blue}", "#0000ff"],
  ["a later class over an attribute", "[id]{color:red}.b{color:blue}", "#0000ff"],
  ["a later attribute over a class", ".b{color:red}[id]{color:blue}", "#0000ff"],
  ["a later class over a place", ":first-child{color:red}.b{color:blue}", "#0000ff"],
  ["a later tag over a list of tags", ":is(p){color:red}p{color:blue}", "#0000ff"],
];

test.for(WINNERS)("[DECK-3] of two rules CSS lets one stand: %s", ([, css, color]) => {
  expect(keptBy("a", ruled(css, '<p id="a" class="b c">x</p>'))).toEqual({ color });
});

const UNREAD = [
  "> p", "p >", "p > > b", "p /deep/ b", "p:is()", "p:is", "p:has(b)", "p:is(> b)", "p:not(b::after)", "p:is(b, i::after)", "p::first-child", "p::before b", "p::before.a", "p:where(.a)", "p:empty", "p:only-of-type",
  "p:nth-child", "p:xnth-child(1)", "p:nth-childx(1)", "p:nth-child(2 of .a)", "p:constructor", "p:foo-of-type", "[lang=EN i]", "&.a",
];

test.for(UNREAD)("[DECK-3] the selector %s is refused, not read as something else", (selector) => {
  const messages = refused(ruled(`${selector}{color:red}`, '<p class="a" lang="en">x <b>y</b></p>'));
  expect(messages).toEqual([expect.stringContaining(`line 1, column 8, ${selector}: This selector is not read. There are: tags, classes, ids`)]);
});

const through = (count: number): string[] => refused(ruled(`${Array.from({ length: count }, () => "div").join(" ")}{color:red}`, "<p>x</p>"));

test("[DECK-3] a selector goes through 12 elements at most", () => {
  expect(through(12)).toEqual([]);
  expect(through(13)).toEqual([expect.stringContaining("This selector goes through 13 elements, and 12 are the most")]);
});

test.for(["p::before", "p:before", "P::BEFORE", "section ::before"])("[DECK-3] %s puts words before an element, with a look of their own", (selector) => {
  const { slides, contents } = accepted(ruled(`${selector}{content:"1 ";color:red}`, '<p id="a" style="padding-left:9px;opacity:.5">x</p>'), OLD_DECK);
  expect(slides[0]?.slide.elements.map(({ style }) => style)).toEqual([{ "padding-left": "9px", opacity: "0.5" }]);
  expect(contents.get("a")).toEqual({ words: [{ text: "1 ", look: { color: "#ff0000" } }, { text: "x" }] });
});

const NESTED: readonly [css: string, advice: string][] = [
  [".a { &:first-child { color: red } }", ".a:first-child { }"],
  [".a, .b { &:first-child { color: red } }", ":is(.a, .b):first-child { }"],
];

test.for(NESTED)("[DECK-3] a nested rule %s suggests writing %s", ([css, advice]) => {
  expect(refused(ruled(css, '<p class="a">x</p>'))).toEqual([expect.stringContaining(`Write it on its own, as ${advice}`)]);
});
