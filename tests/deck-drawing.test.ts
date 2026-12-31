import { isDrawingAttribute, isDrawingTag, itemTree, type ListItem, themeCss } from "@agentpages/deck";
import { expect, test } from "vitest";
import { NO_THEME } from "./support/deck-html.js";

const KEPT: readonly [name: string, value: string][] = [
  ["d", "M0 0L1 1"],
  ["href", " #a"],
  ["xlink:href", "#a"],
  ["fill", "url(#a)"],
  ["fill", "url( '#a' ) red"],
  ["mask", 'URL("#a")'],
  ["font-family", "'Two Words', serif"],
];

test.for(KEPT)("[DECK-3] a drawing may have %s of %s", ([name, value]) => {
  expect(isDrawingAttribute(name, value)).toBe(true);
});

const LEFT_OUT: readonly [name: string, value: string][] = [
  ["onclick", "x()"],
  ["style", "fill:red"],
  ["href", "x.svg#a"],
  ["xlink:href", "https://a.example/#a"],
  ["fill", "url(x.svg#a)"],
  ["fill", "url(#a) url('https://a.example')"],
  ["fill", "url(' https://a.example')"],
  ["fill", "url('#a"],
  ["mask", String.raw`u\72l(https://a.example)`],
  ["mask", "image-set('https://a.example' 1x)"],
  ["mask", "image('https://a.example')"],
];

test.for(LEFT_OUT)("[DECK-3] a drawing has no %s of %s", ([name, value]) => {
  expect(isDrawingAttribute(name, value)).toBe(false);
});

test("[DECK-3] a drawing holds shapes and no HTML or script", () => {
  expect(["svg", "path", "linearGradient", "script", "foreignObject", "image", "a", "animate"].filter((tag) => isDrawingTag(tag))).toEqual(["svg", "path", "linearGradient"]);
});

const item = (text: string, { depth, ordered = false }: { depth: number; ordered?: boolean }): ListItem => ({ depth, ordered, words: [{ text }] });

test("[DECK-6] the items of a list are in the one before them that is less deep, and change lists where dots become numbers", () => {
  const [a, b, c, d, e] = [item("a", { depth: 0 }), item("b", { depth: 1 }), item("c", { depth: 2 }), item("d", { depth: 1, ordered: true }), item("e", { depth: 0 })];
  expect(itemTree([a, b, c, d, e])).toEqual([
    {
      item: a,
      lists: [
        { ordered: false, items: [{ item: b, lists: [{ ordered: false, items: [{ item: c, lists: [] }] }] }] },
        { ordered: true, items: [{ item: d, lists: [] }] },
      ],
    },
    { item: e, lists: [] },
  ]);
});

test("[DECK-6] a deep item with nothing before it is kept", () => {
  const [deep, next] = [item("a", { depth: 2 }), item("b", { depth: 0 })];
  expect(itemTree([deep, next])).toEqual([
    { item: deep, lists: [] },
    { item: next, lists: [] },
  ]);
});

test("[DECK-4] the colours and fonts of a theme are set where the caller says", () => {
  expect(themeCss({ ...NO_THEME, colors: { ink: "#102030" }, fonts: { body: "serif" } }, ":host")).toBe(":host{--ink:#102030; --body:serif}");
});

test("[DECK-4] the looks of kinds are written as the rules of their tags, and those of kinds that nobody knows are left out", () => {
  const kinds = { slide: { color: "#102030" }, drawing: { opacity: "0.5" }, poster: { color: "#ffffff" } };
  expect(themeCss({ ...NO_THEME, kinds }, ":root")).toBe("section{color:#102030}\nsvg{opacity:0.5}");
});
