import { expect, test } from "vitest";
import { accepted, counter, NO_THEME, refused } from "./support/deck-html.js";
import { deckOf, keptDecks } from "./support/trial-decks.js";

const slide = (style: string, inner: string): string => `<style>${style}</style><section>${inner}</section>`;

test.for(keptDecks)("[DECK-3] the deck %s is read whole", ([, html]) => {
  expect(refused(html)).toEqual([]);
});

test("[DECK-3] one answer names all that the deck p2f has and a slide cannot keep", () => {
  expect(refused(deckOf("p2f")).map((message) => message.split(": ")[0])).toEqual([
    "line 32, column 70, .leg i",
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

test("[DECK-3] the drawing of the deck p6f that is in no slide is refused", () => {
  expect(refused(deckOf("p6f"))).toEqual([
    "line 52, column 1, <svg>: <svg> is in no slide. Put it in the <section> that shows it. Symbols and gradients go in the <defs> of each <svg> that uses them",
  ]);
});

const LOOKS: readonly [written: string, kept: Record<string, string>][] = [
  ["min-height:140px", { "min-height": "140px" }],
  ["min-height:50%", { "min-height": "50%" }],
  ["min-height:auto", { "min-height": "0px" }],
  ["text-shadow:0 0 60px rgba(255,150,50,.5)", { "text-shadow": "0px 0px 60px #ff963280" }],
  ["text-shadow:red 1px -2px", { "text-shadow": "1px -2px 0px #ff0000" }],
  ["text-shadow:none", { "text-shadow": "none" }],
];

test.for(LOOKS)("[DECK-3] %s is kept as the store has it", ([written, kept]) => {
  expect(accepted(slide("", `<p style="${written}">x</p>`)).slides[0]?.slide.elements[0]?.style).toEqual(kept);
});

test("[DECK-3] words in a line may be without the shadow of those around them", () => {
  const { contents } = accepted(slide("p{text-shadow:0 0 4px red}", '<p>a <span style="text-shadow:none">b</span></p>'));
  expect(JSON.stringify([...contents.values()])).toContain('"look":{"text-shadow":"none"}');
});

test("[DECK-3] how high a page makes its slides at least says nothing of them", () => {
  expect(accepted('<section style="min-height:100vh"></section>').slides[0]?.slide.style).toEqual({});
});

const REFUSALS: readonly [what: string, html: string, message: string][] = [
  ["a property no slide has", slide("p{float:left}", "<p>x</p>"), "line 1, column 10, p: float is not kept. Use a flex or grid group with a gap"],
  ["a value no slide has", slide("p{font-weight:650}", "<p>x</p>"), 'line 1, column 10, p: font-weight is "650", and takes 100, 200, 300, 400, 500, 600, 700, 800, 900'],
  ["a picture moved up in its line", slide("i{vertical-align:-4px}", "<p>a <i>b</i></p>"), 'line 1, column 10, i: vertical-align is "-4px", and takes baseline, top, middle, bottom. It is for the cells of a table. To line up a box and words, put them in a group with display: flex and align-items: center'],
  ["more than one shadow of words", slide("p{text-shadow:0 0 2px red, 0 0 4px red}", "<p>x</p>"), 'line 1, column 10, p: text-shadow is "0 0 2px red, 0 0 4px red", and takes one shadow: right, down, blur and a colour, such as 0px 2px 4px #00000040, or none. For more than one, keep the strongest'],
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

const ground = (color: string, count: number): string => `<style>section{background:${color}}</style>${"<section></section>".repeat(count)}`;

const OF_SENT = 'The rule for section is only for the slides sent with it. For the whole deck, set it in the theme: {"op":"set","target":{"theme":true},"attrs":{"kinds":{"slide":{…}}}}.';

const GROUNDED = { theme: { ...NO_THEME, kinds: { slide: { background: "#ff0000" } } }, hasSlides: true, newId: counter() };

const GROUNDS: [string, { html: string; deck?: typeof GROUNDED; says: string[] }][] = [
  ["one slide in a deck with slides", { html: ground("green", 1), deck: GROUNDED, says: [OF_SENT] }],
  ["two slides in a deck with slides", { html: ground("green", 2), deck: GROUNDED, says: [OF_SENT] }],
  ["one slide in a deck without any", { html: ground("green", 1), says: [OF_SENT] }],
  ["two slides in a deck without any, whose theme it becomes", { html: ground("green", 2), says: [] }],
  ["one slide with the look that the deck has", { html: ground("red", 1), deck: GROUNDED, says: [] }],
  ["one slide, with no rule for it", { html: "<section></section>", deck: GROUNDED, says: [] }],
];

test.each(GROUNDS)("[DECK-5] a notice says whom a rule for section is for: %s", (_title, { html, deck, says }) => {
  expect(accepted(html, deck).notices).toEqual(says);
});

test("[DECK-5] the looks of two kinds that a deck with slides does not have become styles, and no kinds", () => {
  const { slides, added } = accepted(slide("h1{color:red}", "<h1>a</h1><h1>b</h1>"), { hasSlides: true });
  expect(added).toEqual({ ...NO_THEME, styles: [{ id: "n1", name: "h1", style: { color: "#ff0000" } }] });
  expect(slides[0]?.slide.elements.map(({ classes }) => classes)).toEqual([["n1"], ["n1"]]);
});

test("[DECK-5] a kind that the theme has stays as it is, in a deck without slides too", () => {
  const { added } = accepted(slide("h1{color:red}", "<h1>a</h1><h1>b</h1>"), { theme: { ...NO_THEME, kinds: { h1: { color: "#0000ff" } } } });
  expect(added).toEqual({ ...NO_THEME, styles: [{ id: "n1", name: "h1", style: { color: "#ff0000" } }] });
});

test("[DECK-5] one element with a class that the deck has and another look keeps it itself, and a notice says so", () => {
  const { slides, added, notices } = accepted(slide(".card{color:green}", '<p class="card">a</p>'), deckWith("#ff0000"));
  expect({ added, notices }).toEqual({ added: NO_THEME, notices: ["The deck has another .card, which stays as it is. Here one element has that class, and it keeps its look itself."] });
  expect(slides[0]?.slide.elements.map(({ classes, style }) => ({ classes, style }))).toEqual([{ classes: [], style: { color: "#008000" } }]);
});

test("[DECK-5] a class that the deck does not have says nothing of its others", () => {
  expect(accepted(slide(".a{color:green}", '<p class="a">a</p>'), deckWith("#ff0000")).notices).toEqual([]);
  expect(accepted(slide(".a{color:green}", '<p class="a">a</p><p class="a">b</p>'), deckWith("#ff0000")).notices).toEqual([]);
});

test("[DECK-4] styles are added in the order of the first rule for each", () => {
  const { added } = accepted(slide(".b{color:red}.a{width:4px}", '<p class="a b">a</p><p class="a b">b</p>'));
  expect(added.styles.map(({ name }) => name)).toEqual(["b", "a"]);
});

test("[DECK-5] a rule for a tag that no element has says nothing of a style of the deck with that name", () => {
  const look = { color: "#ff0000" };
  const theme = { ...NO_THEME, kinds: { h1: look }, styles: [{ id: "s1", name: "h1", style: look }] };
  const { added, notices } = accepted(slide("h1{color:green}", "<p>a</p>"), { theme, hasSlides: true });
  expect({ added, notices }).toEqual({ added: NO_THEME, notices: [] });
});
