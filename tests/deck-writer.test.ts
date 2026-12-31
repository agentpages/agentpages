import { type HtmlResult, type SlideElement, type Theme, writeElements, writeSlide, writeTheme } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, NO_THEME } from "./support/deck-html.js";

const CARDS = `<style>:root{--ink:#112233}.card{display:flex;gap:8px;padding:10px 20px;color:var(--ink)}</style>
<section id="s1"><h1 id="t">Plan <b>now</b></h1>
<div id="a" class="card"><p id="a1">One</p></div><div id="b" class="card" style="padding:0"><p id="b1">Two</p></div>
<img id="i" src="file:dusk" alt="Dusk"><aside>Say hello.</aside></section>`;

const themeOf = ({ added }: HtmlResult): Theme => ({ ...NO_THEME, ...added });

const written = (read: HtmlResult): string[] => read.slides.map((slide) => writeSlide(slide, { theme: themeOf(read), contents: read.contents }));

test("[DECK-6] a slide is written with its ids, the names of its styles and only what differs from them", () => {
  expect(written(accepted(CARDS))).toEqual([
    `<section id="s1">
  <h1 id="t">Plan <b>now</b></h1>
  <div id="a" class="card">
    <p id="a1">One</p>
  </div>
  <div id="b" class="card" style="padding:0">
    <p id="b1">Two</p>
  </div>
  <img id="i" src="file:dusk" alt="Dusk">
  <aside><p>Say hello.</p></aside>
</section>`,
  ]);
});

test("[DECK-6] the looks that a deck shares are written as a <style>", () => {
  expect(writeTheme(themeOf(accepted(CARDS)))).toBe(`<style>
:root{--ink:#112233}
.card{padding:10px 20px; display:flex; gap:8px; color:var(--ink)}
</style>`);
});

test("[DECK-6] elements are written alone as they are in their slide", () => {
  const read = accepted(CARDS);
  const elements = read.slides.flatMap(({ slide }) => slide.elements).filter(({ id }) => id === "a");
  expect(writeElements(elements, { theme: themeOf(read), contents: read.contents })).toBe(`<div id="a" class="card">
  <p id="a1">One</p>
</div>`);
});

const allIn = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [{ ...one, children: [] }, ...allIn(one.children)]);

const elementsOf = (read: HtmlResult): SlideElement[] => allIn(read.slides.flatMap(({ slide }) => slide.elements));

test("[DECK-6] a small change of what was written changes only the element it is in", () => {
  const first = accepted(CARDS);
  const edited = written(first).join("").replace('id="a1">One', 'id="a1" style="opacity:0.5">Uno');
  const second = accepted(edited, { theme: themeOf(first), hasSlides: true });
  const before = elementsOf(first);
  expect(elementsOf(second).filter((one, at) => JSON.stringify(one) !== JSON.stringify(before[at]))).toEqual([{ id: "a1", kind: "text", classes: [], style: { opacity: "0.5" }, attributes: { tag: "p" }, children: [] }]);
  expect(second.contents).toEqual(new Map([...first.contents, ["a1", { words: [{ text: "Uno" }] }]]));
  expect(second.added).toEqual(NO_THEME);
});

test("[DECK-6] a raised word in a link keeps the size that it says", () => {
  const link = '<a href="https://a.example" style="font-size:40px">a<sup style="font-size:40px">2</sup></a>';
  const [slide = ""] = written(accepted(`<section><p>${link}</p></section>`));
  expect(slide).toContain('<sup style="font-size:40px">2</sup>');
});
