import { lookOfElement, type Theme } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, codesOf, NO_THEME, refused } from "./support/deck-html.js";
import { keptBy, OLD_DECK, ruled } from "./support/deck-looks.js";

const deepIn = (count: number): string => `${"(".repeat(count)}1px${")".repeat(count)}`;

const FAULTS: readonly [what: string, html: string, code: string, message: string][] = [
  ["a property without a value", ruled("p{\n  color\n}", "<p>x</p>"), "css_form", 'line 3, column 1, <style>: This is not CSS near "{\n  color\n}": colon is expected. Write name: value; in selector { }'],
  ["a property without a value before an empty line", ruled("p{color}\n\n", "<p>x</p>"), "css_form", 'This is not CSS near "p{color}": colon is expected.'],
  ["a value with space around it", ruled("p{width: 10foo ;left:0}", "<p>x</p>"), "style_value", 'line 1, column 10, p: width is "10foo", and takes px or %'],
  ["a selector that is not read", ruled("a,\n\n  b:hover{color:red}", "<p>x</p>"), "selector_unknown", "line 1, column 8, b:hover: This selector is not read."],
  ["a selector over two lines", ruled("a\n\n  b:hover{color:red}", "<p>x</p>"), "selector_unknown", "line 1, column 8, a b:hover: This selector is not read."],
  ["a selector that is too long", ruled(`${"a ".repeat(13)}{color:red}`, "<p>x</p>"), "selector_unknown", "This selector goes through 13 elements, and 12 are the most. Put a class on the element"],
  ["a rule in a rule", ruled("p{& b, &.c{color:red}}", "<p>x</p>"), "selector_unknown", "line 1, column 10, & b, &.c: A rule in a rule is not read. Write it on its own, as p b, p.c { }"],
  ["a style for some sizes", ruled("\n @media print{p{color:red}}", "<p>x</p>"), "at_rule", "line 2, column 2, @media: A slide has one size and no motion in CSS. Write plain rules"],
  ["a style for some containers", ruled("@container (width > 1px){p{color:red}}", "<p>x</p>"), "at_rule", "line 1, column 8, @container: A slide has one size and no motion in CSS. Write plain rules"],
  ["motion", ruled("@keyframes a{to{color:red}}", "<p>x</p>"), "at_rule", "line 1, column 8, @keyframes: A slide has one size and no motion in CSS. Write plain rules"],
  ["a rule with an @ that is like no other", ruled("@constructor a{p{color:red}}", "<p>x</p>"), "at_rule", "line 1, column 8, @constructor: A slide has no @constructor. Write plain rules, without it"],
  ["too many brackets in a stylesheet", `\n${ruled(`p{width:${deepIn(24)}}`, "<p>x</p>")}`, "limit", "line 2, column 8, the HTML: The CSS has too many brackets in each other. Close each one"],
  ["too many brackets in a style", `<section><p style="width:${deepIn(25)}">x</p></section>`, "limit", "line 1, column 20, the HTML: The CSS has too many brackets in each other. Close each one"],
];

test.for(FAULTS)("[DECK-3] %s comes back with where it is, what kind of fault it is and what to write", ([, html, code, message]) => {
  expect(refused(html)).toEqual([expect.stringContaining(message)]);
  expect(codesOf(html)).toEqual([code]);
});

test("[DECK-3] what is not CSS is shown with at most 10 letters before it and 30 after it", () => {
  const css = "p{left:1px;top:2px;?color:red;right:3px;bottom:4px;width:5px;height:6px}";
  expect(refused(ruled(css, "<p>x</p>"))).toEqual([expect.stringContaining('This is not CSS near "x;top:2px;?color:red;right:3px;bottom:')]);
});

test("[DECK-3] brackets 24 deep are read", () => {
  expect(keptBy("a", `<section><p id="a" style="width:${deepIn(24)}">x</p></section>`)).toEqual({ width: "1px" });
});

const READ: readonly [what: string, css: string, stored: object][] = [
  ["a comment that tools keep", "/*! of somebody */p{color:red}", { color: "#ff0000" }],
  ["comments in a rule", "p/* a */{/* b */color:/* c */red/* d */}", { color: "#ff0000" }],
  ["names in capitals", "P{COLOR:RED;Font-Weight:BOLD}", { color: "#ff0000", "font-weight": "700" }],
  ["space around a value", "p{font-weight: 600 ;color:\n red\n}", { color: "#ff0000", "font-weight": "600" }],
  ["a variable whose name has capitals", "p{--Ink:red;--ink:blue;color:var(--Ink)}", { color: "#ff0000" }],
  ["a rule without anything in it", "p{}p{color:red}", { color: "#ff0000" }],
  ["a list of selectors", "h1,p,.x{color:red}", { color: "#ff0000" }],
];

test.for(READ)("[DECK-3] %s is read as in CSS", ([, css, stored]) => {
  expect(keptBy("a", ruled(css, '<p id="a">x</p>'))).toEqual(stored);
});

const THEME: Theme = { ...NO_THEME, kinds: { p: { color: "#111111" } }, styles: [{ id: "s", name: "card", style: { color: "#222222" } }] };

/** The colour that an element has on a slide of a deck whose theme has one for `p` and one for `.card`. */
const colourIn = (css: string, inner: string): string | undefined => {
  const { slides, added } = accepted(ruled(css, inner), { theme: THEME, hasSlides: true });
  return slides.flatMap(({ slide }) => slide.elements).map((element) => lookOfElement({ ...THEME, styles: [...THEME.styles, ...added.styles] }, element).color)[0];
};

test.for([
  ["p{opacity:.5}", "<p>x</p>", "#000000"],
  [".card{opacity:.5}", '<h1 class="card">x</h1>', undefined],
] as const)("[DECK-4] %s takes the place of all that the theme says of the same", ([css, inner, colour]) => {
  expect(colourIn(css, inner)).toBe(colour);
});

test.for([
  ["section .card{opacity:.5}", '<h1 class="card">x</h1>', "#222222"],
  ["h1.card{opacity:.5}", '<h1 class="card">x</h1>', "#222222"],
  [".card.b{opacity:.5}", '<h1 class="card b">x</h1>', "#222222"],
  ['.card::before{content:"a"}', '<h1 class="card">x</h1>', "#222222"],
  ["h1{opacity:.5}", '<h1 class="card">x</h1>', "#222222"],
  ["section p{opacity:.5}", "<p>x</p>", "#111111"],
] as const)("[DECK-4] %s leaves what the theme says of a tag or a class alone", ([css, inner, colour]) => {
  expect(colourIn(css, inner)).toBe(colour);
});

test.for([
  [".card{opacity:.5}", []],
  [".card.b{opacity:.5}", ["s"]],
  ["h1.card{opacity:.5}", ["s"]],
  ["section .card{opacity:.5}", ["s"]],
  ['.card::before{content:"a"}', ["s"]],
] as const)("[DECK-4] with %s a class of the theme is that of an element only when it is not set anew", ([css, classes]) => {
  const { slides } = accepted(ruled(css, '<h1 class="card b">x</h1>'), { theme: THEME, hasSlides: true });
  expect(slides[0]?.slide.elements[0]?.classes).toEqual(classes);
});

const many = (count: number, each: (at: number) => string): string => Array.from({ length: count }, (_, at) => each(at)).join("");

const FOR_OTHERS: readonly [what: string, selector: (at: number) => string][] = [
  ["ids", (at) => `#i${String(at)}`],
  ["classes", (at) => `.c${String(at)}`],
  ["tags", (at) => `t${String(at)}`],
  ["a tag and a class", (at) => `t${String(at)}.c`],
];

test.for(FOR_OTHERS)("[DECK-3] a thousand rules for %s that others have do not count against the words of a slide", ([, selector]) => {
  const css = many(1000, (at) => `${selector(at)}{left:0}`);
  expect(refused(ruled(css, '<p class="y">x</p>'.repeat(1000)))).toEqual([]);
});

const comment = (count: number): string => `/*${"x".repeat(count)}*/`;

test("[DECK-3] the letters of a style count as those of a stylesheet, once for each element", () => {
  const styled = (letters: number): string[] => refused(ruled("p::before,p::after{content:'a'}", `<p style="${comment(letters)}color:red">x</p>`));
  expect(styled(60_000)).toEqual([]);
  expect(styled(110_000)).toEqual([expect.stringContaining("most of it for its CSS")]);
  expect(refused(ruled(comment(110_000), "<p>x</p>"))).toEqual([expect.stringContaining("most of it for its CSS")]);
});

const added = (selector: string): unknown => accepted(ruled(`${selector}{--ink:#112233}p{color:var(--ink)}`, "<p>x</p>"), OLD_DECK).added.colors;

test("[DECK-4] a colour that the whole page sets is one of the theme, and one that an element sets is not", () => {
  expect([added("html"), added(":root"), added("body"), added("section")]).toEqual([{ ink: "#112233" }, { ink: "#112233" }, { ink: "#112233" }, {}]);
});
