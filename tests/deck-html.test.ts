import { expect, test } from "vitest";
import { accepted, counter, deckOf, decks, NO_THEME, refused } from "./support/deck-html.js";

const REFUSED = new Set(["p2f", "p3f", "p6f"]);

const passing = decks.filter(([name]) => !REFUSED.has(name));

const slide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

test.for(passing)("[DECK-3] the deck %s is read whole", ([, html]) => {
  expect(refused(html)).toEqual([]);
});

test("[DECK-3] one answer names all that the deck p2f has and a slide cannot keep", () => {
  expect(refused(deckOf("p2f")).map((message) => message.split(": ")[0])).toEqual([
    "line 32, column 70, .leg i",
    "line 51, column 102, .risk-c h3",
    "line 75, column 24, <i>",
    "line 75, column 77, <i>",
    'line 106, column 29, <span class="tag">',
    'line 108, column 35, <span class="tag">',
  ]);
});

test("[DECK-3] each picture of the deck p3f without alt is named with what to write", () => {
  const reason = '<img> has no alt. Write alt="what it shows", or alt="" when it only decorates';
  expect(refused(deckOf("p3f"))).toEqual([`line 38, column 1, <img class="abs bg">: ${reason}`, `line 58, column 1, <img class="abs photo">: ${reason}`]);
});

test("[DECK-3] the shadows of words and the loose drawing of the deck p6f are refused", () => {
  expect(refused(deckOf("p6f")).map((message) => message.slice(0, message.indexOf(". ")))).toEqual([
    "line 13, column 92, #s1 h1: text-shadow is not kept",
    "line 35, column 109, #s3 .big: text-shadow is not kept",
    "line 52, column 1, <svg>: <svg> is in no slide",
  ]);
});

const REFUSALS: readonly [what: string, html: string, message: string][] = [
  ["a property no slide has", slide("p{float:left}", "<p>x</p>"), "line 1, column 10, p: float is not kept. Use a flex or grid group with a gap"],
  ["a value no slide has", slide("p{font-weight:650}", "<p>x</p>"), 'line 1, column 10, p: font-weight is "650", and takes 100, 200, 300, 400, 500, 600, 700, 800, 900'],
  ["a variable that is not set", slide("p{color:var(--ink)}", "<p>x</p>"), "line 1, column 10, p: color: var(--ink) is not set: none is set"],
  ["an at-rule", slide("@media print{p{color:red}}", "<p>x</p>"), 'line 1, column 8, @media: A slide has one size and no motion in CSS. Write plain rules; for a reveal, put step="1" and enter="fade" on the element'],
  ["a tag no slide has", slide("", "<canvas></canvas>"), "line 1, column 25, <canvas>: A slide has no <canvas>. Draw it in an <svg>"],
  ["words outside a slide", "Hello <section></section>", 'line 1, column 1, words: "Hello" is in no slide. Put each slide in a <section>'],
  ["a script on an element", slide("", '<p onclick="x()">x</p>'), "line 1, column 28, <p>: A slide runs no script, so onclick is not kept. Leave it out"],
  ["an unknown file", slide("", '<img src="file:moon" alt="">'), 'line 1, column 30, <img>: src is "file:moon", which is no file of the page. There are: file:dusk, file:arches'],
  ["a link that runs", slide("", '<p>a <a href="javascript:x">b</a></p>'), 'line 1, column 33, <a>: href is "javascript:x", and takes an address that starts with https://, http://, mailto: or #'],
  ["a line to nothing", slide("", '<p id="api">x</p><line from="api.right" to="db">'), 'line 1, column 65, <line>: No element has the id "db". There are: api'],
  ["an id used twice", slide("", '<p id="a">x</p><p id="a">y</p>'), 'line 1, column 43, <p id="a">: Another element has the id "a". Give this one another, or none'],
  ["a drawing that is cut at its box", slide("", '<svg viewBox="0 0 1 1" style="overflow:hidden"><path d="M0 0"/></svg>'), "line 1, column 55, <svg>: overflow of <svg> is not kept in a drawing. A drawing is not cut at its box. To cut it, use a <clipPath>"],
  ["a drawing that loads", slide("", '<svg viewBox="0 0 1 1"><use href="x.svg#a"/></svg>'), "line 1, column 53, <use>: href leads out of the drawing. It takes only #id, of something in the same <svg>"],
];

test.for(REFUSALS)("[DECK-3] %s is refused where it stands", ([, html, message]) => {
  expect(refused(html)).toEqual([message]);
});

test("[DECK-4] a class of two elements is a style of the theme, and each keeps only what differs", () => {
  const { slides, added } = accepted(slide(".card{width:480px;color:red}", '<div class="card">a</div><div class="card" style="color:blue">b</div>'));
  expect(added.styles).toEqual([{ id: "n1", name: "card", style: { width: "480px", color: "#ff0000" } }]);
  expect(slides[0]?.slide.elements.map(({ classes, style }) => ({ classes, style }))).toEqual([
    { classes: ["n1"], style: {} },
    { classes: ["n1"], style: { color: "#0000ff" } },
  ]);
});

const CARDS = '<div class="card">a</div><div class="card">b</div>';

const deckWith = (color: string): { theme: typeof NO_THEME; hasSlides: true; newId: () => string } => ({
  theme: { ...NO_THEME, styles: [{ id: "s1", name: "card", style: { color } }] },
  hasSlides: true,
  newId: counter(),
});

test("[DECK-5] a style of the same name and look is the one that the deck has", () => {
  const { slides, added, notices } = accepted(slide(".card{color:red}", CARDS), deckWith("#ff0000"));
  expect({ added, notices, classes: slides[0]?.slide.elements.map(({ classes }) => classes) }).toEqual({ added: NO_THEME, notices: [], classes: [["s1"], ["s1"]] });
});

test("[DECK-5] a style of the same name and another look gets a free name, and a notice says which", () => {
  const { added, notices } = accepted(slide(".card{color:green}", CARDS), deckWith("#ff0000"));
  expect(added.styles).toEqual([{ id: "n1", name: "card-2", style: { color: "#008000" } }]);
  expect(notices).toEqual(["The deck has another .card, which stays as it is. The one of this HTML is .card-2."]);
});
