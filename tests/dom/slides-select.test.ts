import type { NewThing } from "@agentpages/deck";
import { expect, test } from "vitest";
import { slideEdit } from "../support/slides.ts";
import { click, drag, editDeck, elementIn, letGo, placeOf, point, pull, saidIn, savedBy, shownOver } from "../support/slides-edit.ts";
import { inside, press, sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const BOXES = `<section><div style="${BOX};left:200px;top:200px"><p>A</p></div><div style="${BOX};left:800px;top:240px"><p>B</p></div><div style="${BOX};left:500px;top:640px"><p>C</p></div></section>`;

const DEEP = '<section><div><div><h1>One</h1><p>Two</p></div><p>Three</p></div><h2>Four</h2></section>';

/** What is said after each of some keys. */
const saidAfter = (deck: ViewedDeck, keys: readonly (string | [string, KeyboardEventInit])[]): string[] =>
  keys.map((key) => {
    const [name, held] = typeof key === "string" ? [key, {}] : key;
    press(name, held);
    return saidIn(deck);
  });

const wordsOf = (deck: ViewedDeck, words: string): Element => [...sectionIn(deck).querySelectorAll("[data-element]")].findLast((element) => element.textContent === words) ?? sectionIn(deck);

test("[DECK-57] each click on an element goes one step further in, and then stays beside that", async () => {
  const deck = await editDeck(DEEP);
  const clicked = ["One", "One", "One", "One", "Two", "Three", "Four"].map((words) => {
    click(deck, { on: wordsOf(deck, words) });
    return saidIn(deck);
  });

  expect(clicked).toStrictEqual(["Group of 2, 1 of 2", "Group of 2, 1 of 2", "Heading: One, 1 of 2", "Heading: One, 1 of 2", "Text: Two, 2 of 2", "Text: Three, 2 of 2", "Heading: Four, 2 of 2"]);
});

test("[DECK-57] a click on nothing selects nothing, and with Shift leaves what is selected", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "B"), shiftKey: true });
  click(deck, { on: sectionIn(deck), shiftKey: true });
  const kept = saidIn(deck);
  click(deck, { on: elementIn(deck, "B"), shiftKey: true });
  const one = [saidIn(deck), shownOver(deck, "outline")];
  click(deck, { on: sectionIn(deck) });

  expect([kept, one]).toStrictEqual(["2 selected", ["Group of 1, 1 of 3", ["100 100 150 100 0"]]]);
  expect([saidIn(deck), shownOver(deck, "outline"), shownOver(deck, "grip")]).toStrictEqual(["Nothing selected", [], []]);
});

test("[DECK-57] a click on one of several selects that one", async () => {
  const deck = await editDeck(BOXES);
  press("a", { ctrlKey: true });
  const all = saidIn(deck);
  click(deck, { on: elementIn(deck, "B") });

  expect([all, saidIn(deck)]).toStrictEqual(["3 selected", "Group of 1, 2 of 3"]);
});

test("[DECK-57] what is in something that is selected takes the place of that", async () => {
  const deck = await editDeck(DEEP);
  click(deck, { on: wordsOf(deck, "Four") });
  click(deck, { on: wordsOf(deck, "Three"), shiftKey: true });
  const two = saidIn(deck);
  press("Enter");
  press("Enter");

  expect([two, saidIn(deck)]).toStrictEqual(["2 selected", "2 selected"]);
});

test("[DECK-57] Tab walks through what stands together, Enter goes in and Escape out", async () => {
  const deck = await editDeck(DEEP);

  expect(saidAfter(deck, ["Tab", "Enter", "Tab", ["Tab", { shiftKey: true }], "Enter", "Enter", "Escape", "Escape", "Escape"])).toStrictEqual([
    "Group of 2, 1 of 2",
    "Group of 2, 1 of 2",
    "Text: Three, 2 of 2",
    "Group of 2, 1 of 2",
    "Heading: One, 1 of 2",
    "Heading: One, 1 of 2",
    "Group of 2, 1 of 2",
    "Group of 2, 1 of 2",
    "Nothing selected",
  ]);
});

test("[DECK-57] Tab leaves the slide after the last element, and before the first", async () => {
  const deck = await editDeck(DEEP);
  const taken = [press("Tab", { shiftKey: true }), press("Tab"), press("Tab", { shiftKey: true }), press("Tab", { shiftKey: true })];

  expect([taken, saidIn(deck)]).toStrictEqual([[true, false, true, false], "Group of 2, 1 of 2"]);
  expect([press("Escape"), press("Escape")]).toStrictEqual([true, false]);
});

test("[DECK-57] a frame selects what it touches, and not what it begins on or what is locked", async () => {
  const deck = await editDeck(BOXES.replace('<div style="position:absolute;width:300px;height:200px;left:500px', '<div locked style="position:absolute;width:300px;height:200px;left:500px'));
  pull(deck, { on: sectionIn(deck), path: [{ x: 100, y: 100 }, { x: 240, y: 240 }, { x: 900, y: 700 }, { x: 900, y: 300 }] });
  const held = [shownOver(deck, "marquee"), shownOver(deck, "outline").length, shownOver(deck, "grip")];
  letGo(deck);
  await deck.pass();

  expect(held).toStrictEqual([["50 50 400 100 0"], 2, []]);
  expect([saidIn(deck), shownOver(deck, "marquee"), savedBy(deck)]).toStrictEqual(["2 selected", [], 0]);
});

test("[DECK-57] a frame with Shift adds to what is selected, and one that touches nothing selects nothing", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "C") });
  drag(deck, { on: sectionIn(deck), path: [{ x: 100, y: 100 }, { x: 240, y: 240 }], shiftKey: true });
  const added = saidIn(deck);
  drag(deck, { on: sectionIn(deck), path: [{ x: 1500, y: 800 }, { x: 1700, y: 900 }] });

  expect([added, saidIn(deck)]).toStrictEqual(["2 selected", "Nothing selected"]);
});

test("[DECK-57] a group that fills the slide is gone through, and a frame in it selects what it holds", async () => {
  const deck = await editDeck(`<section><div style="position:absolute;left:0px;top:0px;width:1920px;height:1080px"><div style="${BOX};left:200px;top:200px"><p>A</p></div></div></section>`);
  const [all] = [...sectionIn(deck).children];
  const inner = all?.firstElementChild;
  if (all === undefined || inner === null || inner === undefined) throw new Error("There is no group.");
  click(deck, { on: inner });
  const clicked = [saidIn(deck), shownOver(deck, "outline")];
  click(deck, { on: sectionIn(deck) });
  drag(deck, { on: all, path: [{ x: 50, y: 50 }, { x: 250, y: 250 }] });
  const framed = shownOver(deck, "outline");
  click(deck, { on: sectionIn(deck) });
  click(deck, { on: all });

  expect([clicked, framed]).toStrictEqual([["Group of 1, 1 of 1", ["100 100 150 100 0"]], ["100 100 150 100 0"]]);
  expect(shownOver(deck, "outline")).toStrictEqual(["0 0 960 540"]);
});

test("[DECK-57] a picture that fills the slide is what the others are on, and is dragged only once it is selected", async () => {
  const deck = await editDeck('<section><shape kind="rect" style="position:absolute;left:0px;top:0px;width:1920px;height:1080px"></shape></section>');
  const picture = sectionIn(deck).firstElementChild ?? sectionIn(deck);
  const path = [{ x: 50, y: 50 }, { x: 250, y: 250 }];
  drag(deck, { on: picture, path, altKey: true });
  const framed = [placeOf(deck, ""), shownOver(deck, "outline")];
  click(deck, { on: picture });
  drag(deck, { on: sectionIn(deck).firstElementChild ?? picture, path, altKey: true });

  expect([framed, placeOf(deck, "")]).toStrictEqual([["0 0 1920 1080", []], "200 200 1920 1080"]);
});

test("[DECK-57] a mouse over an element shows what a click would select, and not what is selected", async () => {
  const deck = await editDeck(BOXES);
  const over = (on: Element, held = {}): unknown => {
    point("pointermove", { on, at: { x: 0, y: 0 }, ...held });
    return [shownOver(deck, "hover"), inside(deck.element, ".stage").style.cursor];
  };
  const seen = [over(elementIn(deck, "A")), over(sectionIn(deck)), over(elementIn(deck, "B"))];
  point("pointerleave", { on: inside(deck.element, ".stage"), at: { x: 0, y: 0 } });
  const left = shownOver(deck, "hover");
  click(deck, { on: elementIn(deck, "A") });

  expect([seen, left]).toStrictEqual([[[["100 100 150 100 0"], "move"], [[], ""], [["400 120 150 100 0"], "move"]], []]);
  expect([over(elementIn(deck, "A")), over(elementIn(deck, "B"), { pointerType: "touch" }), over(elementIn(deck, "B"), { buttons: 1 })]).toStrictEqual([[[], "move"], [[], "move"], [[], "move"]]);
});

test("[DECK-57] only the first button of the first pointer does something", async () => {
  const deck = await editDeck(BOXES);
  const taken = [{ button: 2 }, { isPrimary: false }, {}].map((held) => !point("pointerdown", { on: elementIn(deck, "A"), at: { x: 0, y: 0 }, ...held }));

  expect([taken, saidIn(deck)]).toStrictEqual([[false, false, true], "Group of 1, 1 of 3"]);
});

test("[DECK-57] another finger does not move what the first holds", async () => {
  const deck = await editDeck(BOXES);
  const box = inside(deck.element, ".box");
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 300 }], altKey: true });
  point("pointermove", { on: box, at: { x: 900, y: 300 }, pointerId: 2 });
  point("pointerup", { on: box, at: { x: 900, y: 300 }, pointerId: 2 });
  const held = shownOver(deck, "grip");
  letGo(deck);

  expect([held, placeOf(deck, "A")]).toStrictEqual([[], "300 200 300 200"]);
});

test("[DECK-57] a line is hit also a little beside it", async () => {
  const deck = await editDeck('<section><line from="100,100" to="900,100" style="border:2px solid #000000"></line></section>');
  const line = sectionIn(deck).querySelector("line[data-element]");
  ShadowRoot.prototype.elementFromPoint = (x, y) => (x === 50 && y === 75 ? line : null);
  click(deck, { on: sectionIn(deck) });

  expect([saidIn(deck), shownOver(deck, "grip")]).toStrictEqual(["Line, 1 of 1", []]);
});

const NAMES: [html: string, said: string][] = [
  ["<h3>Title  of\nit</h3>", "Heading: Title of it"],
  ["<ul><li>x</li></ul>", "List"],
  ["<ol><li>x</li></ol>", "List"],
  ["<table><tr><td>x</td></tr></table>", "Table"],
  ["<pre>x = 1</pre>", "Code: x = 1"],
  [`<p>${"long ".repeat(40)}</p>`, `Text: ${"long ".repeat(16)}`],
  ['<img src="file:dusk" alt="Dusk">', "Picture: Dusk"],
  ['<svg viewBox="0 0 1 1" aria-label="A wave"><path d="M0 0"/></svg>', "Drawing: A wave"],
  ['<shape kind="star"></shape>', "Shape"],
  ['<frame page="3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f" alt="Prices"></frame>', "Page: Prices"],
  ['<chart>{"mark":"bar","x":"a","y":["b"],"title":"Orders"}\n\na,b\n1,2</chart>', "Chart: Orders"],
];

test.each(NAMES)("[DECK-57] %s is said as what it is", async (html, said) => {
  const deck = await editDeck(`<section>${html}</section>`);
  press("Tab");

  expect(saidIn(deck)).toBe(`${said}, 1 of 1`);
});

const pinned = (id: string, left: number): NewThing => ({ id, kind: "shape", set: { position: "absolute", left: `${String(left)}px`, top: "200px", width: "300px", height: "200px" } });

test("[DECK-57] a group without a size has the outline of what it holds, and is dragged by that", async () => {
  const deck = await editDeck("<section></section>");
  await deck.commit(slideEdit("s1", { ops: [{ op: "insert", root: "elements", things: [{ id: "g", kind: "group", set: { position: "absolute", left: "0px", top: "0px" }, holds: [pinned("a", 200), pinned("b", 800)] }], at: { side: "end" } }] }));
  await deck.pass();
  const shape = (): HTMLElement => inside(deck.element, ".box .slide").shadowRoot?.querySelector<HTMLElement>("shape") ?? document.body;
  click(deck, { on: shape() });
  const outline = [saidIn(deck), shownOver(deck, "outline")];
  drag(deck, { on: shape(), path: [{ x: 300, y: 300 }, { x: 400, y: 320 }], altKey: true });
  const { left, top, width } = shape().parentElement?.style ?? {};

  expect(outline).toStrictEqual(["Group of 2, 1 of 1", ["100 100 450 100 0"]]);
  expect([left, top, width, shape().style.left]).toStrictEqual(["100px", "20px", "", "200px"]);
});

test("[DECK-51] who may only read has nothing to change the deck by", async () => {
  const deck = await viewDeck({ html: BOXES });
  const taken = point("pointerdown", { on: elementIn(deck, "A"), at: { x: 300, y: 300 } });
  press("Tab");

  expect([taken, deck.element.querySelectorAll(".overlay, .tools").length, inside(deck.element, ".box").getAttribute("role"), saidIn(deck)]).toStrictEqual([true, 0, "group", ""]);
});

test("[DECK-51] nothing is changed in a show, and all can be again after it", async () => {
  const deck = await editDeck(BOXES);
  const box = inside(deck.element, ".box");
  const stateOf = (): unknown[] => [box.getAttribute("role"), box.tabIndex, inside(deck.element, ".bar .tools").hidden, inside(deck.element, ".strip .tools").hidden, shownOver(deck, "outline").length];
  click(deck, { on: elementIn(deck, "A") });
  const before = stateOf();
  press("f");
  const show = [stateOf(), point("pointerdown", { on: elementIn(deck, "A"), at: { x: 300, y: 300 } }), press("z", { metaKey: true })];
  press("Escape");

  expect([before, show, stateOf()]).toStrictEqual([["application", 0, false, false, 1], [["group", -1, true, true, 0], true, false], ["application", 0, false, false, 0]]);
});

test("[DECK-51] a link is opened with ⌘ or Ctrl, and else only selected", async () => {
  const deck = await editDeck('<section><p><a href="https://a.test/">A</a></p></section>');
  const link = (): Element => sectionIn(deck).querySelector("a") ?? sectionIn(deck);
  click(deck, { on: link() });
  const followed = link().dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, cancelable: true }));
  const before = [...deck.links, followed];
  click(deck, { on: link(), metaKey: true });
  click(deck, { on: link(), ctrlKey: true });
  await deck.pass();

  expect([before, deck.links]).toStrictEqual([[false], ["https://a.test/", "https://a.test/"]]);
});
