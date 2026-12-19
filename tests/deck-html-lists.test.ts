import { expect, test } from "vitest";
import { accepted, refused } from "./support/deck-html.js";

const listOf = (style: string, items: string): string => `<section><ul id="a" style="${style}">${items}</ul></section>`;

const spaceIn = (html: string): string | undefined => accepted(html).slides[0]?.slide.elements[0]?.style["row-gap"];

const SPACES: readonly [what: string, style: string, above: string, below: string, space: string | undefined][] = [
  ["the larger margin in a block", "", "8px", "6px", "8px"],
  ["the sum of both in a flex group", "display:flex;flex-direction:column", "8px", "6px", "14px"],
  ["the sum of the gap and both margins in a list with a gap", "row-gap:4px", "8px", "6px", "18px"],
  ["none for a margin that is auto", "", "auto", "0", undefined],
  ["the gap alone without margins", "row-gap:4px", "0", "0", "4px"],
];

test.for(SPACES)("[DECK-3] the space between the items of a list is %s", ([, style, above, below, space]) => {
  expect(spaceIn(listOf(style, `<li style="margin-bottom:${above}">a</li><li style="margin-top:${below}">b</li>`))).toBe(space);
});

test("[DECK-4] a gap that a class gives its lists is that of the style, and no list says it again", () => {
  const lists = '<ul class="l"><li>a</li><li>b</li></ul>'.repeat(2);
  const read = accepted(`<style>.l{row-gap:8px}</style><section>${lists}</section>`);
  expect(read.added.styles.map(({ name, style }) => [name, style])).toEqual([["l", { "row-gap": "8px" }]]);
  expect(read.slides.flatMap(({ slide }) => slide.elements.map(({ style }) => style))).toEqual([{}, {}]);
});

const noticesOf = (tag: string, mark: string): string[] => accepted(`<section><${tag} style="list-style-type:${mark}"><li>a</li></${tag}></section>`).notices;

test.for([["ul", "disc"], ["ul", "circle"], ["ol", "decimal"]] as const)("[DECK-3] <%s> with the mark %s is as a slide has it", ([tag, mark]) => {
  expect(noticesOf(tag, mark)).toEqual([]);
});

test.for([["ul", "decimal"], ["ul", "disclosure-open"], ["ol", "disc"], ["ol", "decimal-leading-zero"], ["ol", "cjk-decimal"]] as const)("[DECK-3] <%s> with the mark %s loses it, and a notice says so", ([tag, mark]) => {
  expect(noticesOf(tag, mark)).toEqual([`list-style-type: ${mark} is left out: a <ul> has dots and an <ol> has numbers.`]);
});

test.for([
  ["an attribute that it has not", '<li foo="1">a</li>', 'line 1, column 34, <li>: There is no foo here. It takes id, class, style'],
  ["a property that no slide has", '<li style="float:left">a</li>', "line 1, column 41, <li>: float is not kept. Use a flex or grid group with a gap"],
] as const)("[DECK-3] an item of a list with %s is refused", ([, item, message]) => {
  expect(refused(listOf("", item))).toEqual([message]);
});

const orderOf = (inner: string): unknown[] => accepted(`<section>${inner}</section>`).slides.flatMap(({ slide }) => slide.elements.map(({ id, style }) => [id, style["z-index"]]));

const pinned = (id: string, level: string): string => `<p id="${id}" style="position:absolute;left:0;top:0;${level}">x</p>`;

const ORDERS: readonly [what: string, inner: string, order: [id: string, level: string | undefined][]][] = [
  ["a level under 0 is painted under the flow", `<p id="a">x</p>${pinned("b", "z-index:-1")}`, [["b", undefined], ["a", undefined]]],
  ["auto and 0 are one level, in the order of the HTML", pinned("a", "z-index:0") + pinned("b", "") + pinned("c", "z-index:auto"), [["a", undefined], ["b", undefined], ["c", undefined]]],
  ["1 is painted over auto", pinned("a", "z-index:1") + pinned("b", ""), [["b", undefined], ["a", undefined]]],
  ["what is pinned is painted over the flow", `${pinned("b", "")}<p id="a">x</p>`, [["a", undefined], ["b", undefined]]],
];

test.for(ORDERS)("[DECK-3] elements stand in the order in which CSS paints them: %s", ([, inner, order]) => {
  expect(orderOf(inner)).toEqual(order);
});
