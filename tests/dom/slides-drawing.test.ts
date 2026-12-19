import { expect, test } from "vitest";
import { drawnFrom, sectionIn, stripOf, viewDeck } from "../support/slides-view.ts";

const SIZE = "height: 50px; width: 100px;";
const NO_BOX = "isolation: isolate; background: none; border-width: medium; border-style: none; border-color: currentcolor;";

const filled = (corners: string, background = "none"): string => `<div class="behind" style="background: ${background}; clip-path: polygon(${corners});"></div>`;

const outlined = (corners: string, dashes: string): string =>
  `<svg class="behind" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${corners}" vector-effect="non-scaling-stroke" stroke="#ff0000" stroke-width="4" fill="none" ${dashes}></polygon></svg>`;

const DRAWN: [title: string, html: string, drawn: string][] = [
  ["a group is a box of what it holds", '<div style="display:flex;row-gap:10px"><p>a</p><div><p>b</p><p>c</p></div></div>', '<div style="display: flex; row-gap: 10px;"><p>a</p><div><p>b</p><p>c</p></div></div>'],
  ["a rect has no more than its look", '<shape kind="rect" style="width:100px;height:50px">r</shape>', `<shape style="${SIZE}"><div>r</div></shape>`],
  ["an ellipse is round", '<shape kind="ellipse" style="width:100px;height:50px"></shape>', `<shape style="${SIZE} border-radius: 50%;"></shape>`],
  ["a rounded box keeps a corner that its look has", '<shape kind="rounded" style="width:100px;height:50px;border-top-left-radius:4px"></shape>', `<shape style="border-radius: 4px 24px 24px; ${SIZE}"></shape>`],
  [
    "a dashed diamond has its fill and its outline behind what it holds",
    '<shape kind="diamond" alt="Choice" style="width:100px;height:50px;background:#eeeeee;border:4px dashed #ff0000"></shape>',
    `<shape style="background: none; border-width: medium; border-style: none; border-color: currentcolor; ${SIZE} isolation: isolate;" role="img" aria-label="Choice">${filled("50% 0%, 100% 50%, 50% 100%, 0% 50%", "rgb(238, 238, 238)")}${outlined("50 0,100 50,50 100,0 50", 'stroke-dasharray="16 12"')}</shape>`,
  ],
  [
    "a dotted triangle",
    '<shape kind="triangle" style="width:100px;height:50px;border:4px dotted #ff0000"></shape>',
    `<shape style="border-width: medium; border-style: none; border-color: currentcolor; ${SIZE} isolation: isolate; background: none;">${filled("50% 0%, 100% 100%, 0% 100%")}${outlined("50 0,100 100,0 100", 'stroke-dasharray="0 10" stroke-linecap="round"')}</shape>`,
  ],
  ["an arrow", '<shape kind="arrow" style="width:100px;height:50px"></shape>', `<shape style="${SIZE} ${NO_BOX}">${filled("0% 25%, 65% 25%, 65% 0%, 100% 50%, 65% 100%, 65% 75%, 0% 75%")}</shape>`],
  ["a star", '<shape kind="star" style="width:100px;height:50px"></shape>', `<shape style="${SIZE} ${NO_BOX}">${filled("50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%")}</shape>`],
  ["a callout", '<shape kind="callout" style="width:100px;height:50px"></shape>', `<shape style="${SIZE} ${NO_BOX}">${filled("0% 0%, 100% 0%, 100% 78%, 40% 78%, 22% 100%, 22% 78%, 0% 78%")}</shape>`],
  ["a shape that holds others is a group to who does not see it", '<shape kind="rect" alt="Both" style="width:100px;height:50px"><p>a</p><p>b</p></shape>', `<shape style="${SIZE}" role="group" aria-label="Both"><p>a</p><p>b</p></shape>`],
  [
    "a drawing is made anew of its parts",
    '<svg viewBox="0 0 10 10" aria-label="Dot" style="width:100px"><g id="g"><circle cx="5" cy="5" r="4" fill="#ff0000"/></g><use href="#g"/><text x="1">hi</text></svg>',
    '<svg viewBox="0 0 10 10" style="width: 100px;" role="img" aria-label="Dot"><g id="g"><circle cx="5" cy="5" r="4" fill="#ff0000"></circle></g><use href="#g"></use><text x="1">hi</text></svg>',
  ],
  ["what follows a line is over it", '<p>a</p><line from="1,1" to="9,9" style="border:none"></line><p>b</p>', '<p>a</p><line style="border-width: medium; border-style: none; border-color: currentcolor;"><svg width="1" height="1"></svg></line><p style="position: relative;">b</p>'],
  ["another page is its name", '<frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f" alt="Live" style="width:100px"></frame>', '<div class="missing" style="width: 100px;"><span>Live</span></div>'],
  ["another page without a name", '<frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f"></frame>', '<div class="missing"><span>Another page</span></div>'],
];

test.each(DRAWN.map(([title, html, drawn]) => ({ title, html, drawn })))("[DECK-25] $title", async ({ html, drawn }) => {
  expect(await drawnFrom(html)).toBe(drawn);
});

const STYLED = `<style>:root{--sea:#2e86ab}h1{font-size:90px}frame{opacity:0.5}.big{font-size:80px}.red{color:#ff0000}</style>
<section class="big" lang="de" dir="rtl" style="background:#000000"><h1>t</h1><p class="red big">a</p><p class="red big" style="top:1px">b</p><p class="big">c</p><frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f"></frame></section><section><p class="red big">d</p><p class="red">e</p></section>`;

test("[DECK-25] [DECK-22] a slide has the look of the theme, of its styles in their order, and of its own", async () => {
  const section = sectionIn(await viewDeck({ html: STYLED }));

  expect(section.cloneNode(false)).toMatchInlineSnapshot(`
    <section
      class="big"
      dir="rtl"
      lang="de"
      style="background: rgb(0, 0, 0);"
    />
  `);
  expect([...section.children].map(({ className }) => className)).toMatchInlineSnapshot(`
    [
      "",
      "big red",
      "big red",
      "big",
      "missing",
    ]
  `);
  expect(section.lastElementChild?.getAttribute("style")).toBe("opacity: 0.5;");
  expect(section.previousElementSibling?.textContent.split("\n").filter((line) => /sea|80px|90px|ff0000|^section|^:host/u.test(line))).toMatchInlineSnapshot(`
    [
      ":host { all: initial; display: block; color-scheme: light; user-select: text; }",
      "section { position: relative; width: 100%; height: 100%; overflow: hidden; background: #ffffff; color: #000000; font: 16px serif; isolation: isolate; }",
      ":host{--sea:#2e86ab}",
      ".big{font-size:80px}",
      ".red{color:#ff0000}",
    ]
  `);
});

test("[DECK-25] another page has the look that the theme has for it", async () => {
  const deck = await viewDeck({ html: '<section><frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f"></frame></section>' });
  await deck.edit({ op: "set", root: "kinds", set: { "frame/opacity": "0.5" } });

  expect(sectionIn(deck).querySelector(".missing")?.getAttribute("style")).toBe("opacity: 0.5;");
});

test.each([
  ["<ul><li>x</li></ul><p>words</p>", ": words"],
  ["<p></p><p>b</p>", ": b"],
  ["<p>x</p><h3>three</h3>", ": three"],
  ["<h2>two</h2><h1>one</h1>", ": one"],
  ["<h3>three</h3><div><h2>two</h2></div>", ": two"],
  ["<pre> a\n\n  b </pre>", ": a b"],
  ["<ul><li>x</li></ul>", ""],
])("[SLIDE-28] the slide %s is called by its heading or its first words", async (html, name) => {
  expect(stripOf(await viewDeck({ html: `<section>${html}</section>` }))).toStrictEqual([`Slide 1 of 1${name}`]);
});
