import { expect, test } from "vitest";
import { click, clip, drag, editDeck, elementIn, handleIn, lookOf, placeOf, saidIn, savedBy, shownOver, toolIn, wordsIn } from "../support/slides-edit.ts";
import { laid } from "../support/layout.ts";
import { slideEdit } from "../support/slides.ts";
import { partsIn, press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const boxed = (words: string, look: string): string => `<div style="${BOX};${look}"><p>${words}</p></div>`;

const THREE = `<section>${boxed("A", "left:200px;top:200px")}${boxed("B", "left:800px;top:240px")}${boxed("C", "left:500px;top:640px")}</section>`;

const order = (deck: ViewedDeck): string => wordsIn(sectionIn(deck)).join(" ");

/** Selects some elements of the slide by their words. */
const selecting = (deck: ViewedDeck, words: string): void => {
  words.split(" ").forEach((one, at) => {
    click(deck, { on: elementIn(deck, one), shiftKey: at > 0 });
  });
};

const ORDERS: [selected: string, key: KeyboardEventInit & { key: string }, order: string, said: string][] = [
  ["A", { key: "]", code: "BracketRight" }, "B A C", "Moved forward"],
  ["C", { key: "]", code: "BracketRight" }, "A B C", "Group of 1, 3 of 3"],
  ["C", { key: "[", code: "BracketLeft" }, "A C B", "Moved back"],
  ["A", { key: "[", code: "BracketLeft" }, "A B C", "Group of 1, 1 of 3"],
  ["A", { key: "}", code: "BracketRight", shiftKey: true }, "B C A", "Moved to the front"],
  ["C", { key: "{", code: "BracketLeft", shiftKey: true }, "C A B", "Moved to the back"],
  ["A C", { key: "]", code: "BracketRight" }, "B A C", "Moved forward"],
  ["C A", { key: "[", code: "BracketLeft" }, "A C B", "Moved back"],
];

test.each(ORDERS)("[DECK-32] of A, B and C, %s selected and %j pressed, the order is %s", async (selected, { key, ...held }, after, said) => {
  const deck = await editDeck(THREE);
  selecting(deck, selected);
  press(key, { metaKey: true, ...held });

  expect([order(deck), saidIn(deck)]).toStrictEqual([after, said]);
});

test("[DECK-32] the buttons do what the keys do, and only what can be done", async () => {
  const deck = await editDeck(THREE);
  const allowed = (): string[] => ["Undo", "Redo", "Group", "Ungroup", "Bring forward", "Send back", "Duplicate", "Delete"].filter((name) => !toolIn(deck, name).disabled);
  const none = allowed();
  selecting(deck, "A");
  const one = allowed();
  toolIn(deck, "Bring forward").click();
  const forward = [order(deck), document.activeElement === deck.element.querySelector(".box")];
  toolIn(deck, "Send back").click();
  selecting(deck, "A B");
  const two = allowed();
  toolIn(deck, "Group").click();

  expect([none, one]).toStrictEqual([[], ["Ungroup", "Bring forward", "Send back", "Duplicate", "Delete"]]);
  expect(forward).toStrictEqual(["B A C", true]);
  expect(two).toStrictEqual(["Undo", "Group", "Ungroup", "Bring forward", "Send back", "Duplicate", "Delete"]);
  expect([order(deck), allowed()]).toStrictEqual(["AB C", ["Undo", "Ungroup", "Bring forward", "Send back", "Duplicate", "Delete"]]);
});

test("[DECK-36] pinned elements are grouped in a box around them, and ungrouped where they are", async () => {
  const deck = await editDeck(THREE);
  selecting(deck, "B A");
  press("g", { ctrlKey: true });
  const group = [placeOf(deck, "AB"), placeOf(deck, "A"), placeOf(deck, "B"), saidIn(deck), shownOver(deck, "outline")];
  press("g", { ctrlKey: true, shiftKey: true });
  await deck.pass();

  expect(group).toStrictEqual(["200 200 900 240", "0 0 300 200", "600 40 300 200", "Grouped", ["100 100 450 120 0"]]);
  expect([order(deck), placeOf(deck, "A"), placeOf(deck, "B"), saidIn(deck), savedBy(deck)]).toStrictEqual(["A B C", "200 200 300 200", "800 240 300 200", "Ungrouped", 2]);
  expect(shownOver(deck, "outline")).toHaveLength(2);
});

test("[DECK-36] what was grouped stays where it shows when the group was turned or is under a look of its own", async () => {
  const deck = await editDeck(`<section><div style="${BOX};left:200px;top:200px;transform:rotate(90deg);color:#112233;font-size:30px">${boxed("A", "left:20px;top:40px;font-size:50px")}<p>B</p></div></section>`);
  click(deck, { on: elementIn(deck, "B") });
  press("g", { metaKey: true, shiftKey: true });

  expect(lookOf(deck, "A")).toMatchObject({ transform: "rotate(90deg)", color: "rgb(17, 34, 51)", "font-size": "50px" });
  expect(order(deck)).toBe("B A");
});

test("[DECK-36] elements that flow are grouped in a group that flows as they do", async () => {
  const deck = await editDeck('<section><div style="display:flex;gap:20px;align-items:center"><div style="flex:1 1 0"><p>A</p></div><div style="flex:2 1 0"><p>B</p></div><div style="flex:1 1 0"><p>C</p></div></div></section>');
  ["A", "B", "C"].forEach((words, at) => { laid.set(elementIn(deck, words).dataset.element ?? "", { left: 100 + at * 200, top: 100, width: 180, height: 100 }); });
  click(deck, { on: elementIn(deck, "A") });
  selecting(deck, "A B");
  press("g", { metaKey: true });
  const row = sectionIn(deck).firstElementChild ?? sectionIn(deck);

  expect(wordsIn(row)).toStrictEqual(["AB", "C"]);
  expect(lookOf(deck, "AB")).toStrictEqual({ display: "flex", "row-gap": "20px", "column-gap": "20px", "align-items": "center", "flex-grow": "3", "flex-basis": "0px" });
  press("g", { metaKey: true, shiftKey: true });
  expect([wordsIn(row.isConnected ? row : (sectionIn(deck).firstElementChild ?? row)), lookOf(deck, "A").position]).toStrictEqual([["A", "B", "C"], undefined]);
});

test("[DECK-36] elements of a grid are grouped over as many columns", async () => {
  const deck = await editDeck('<section><div style="display:grid;grid-template-columns:1fr 1fr 1fr"><div><p>A</p></div><div><p>B</p></div><div><p>C</p></div></div></section>');
  click(deck, { on: elementIn(deck, "A") });
  selecting(deck, "A B");
  press("g", { metaKey: true });

  expect(lookOf(deck, "AB")).toMatchObject({ display: "grid", "grid-column-start": "span 2", "grid-template-columns": "repeat(2, 1fr)" });
});

test("[DECK-36] what does not stand together is not grouped", async () => {
  const deck = await editDeck(`<section><div><h1>One</h1><p>Two</p></div>${boxed("A", "left:200px;top:200px")}</section>`);
  click(deck, { on: elementIn(deck, "One") });
  click(deck, { on: elementIn(deck, "One") });
  click(deck, { on: elementIn(deck, "A"), shiftKey: true });
  press("g", { metaKey: true });
  await deck.pass();

  expect([saidIn(deck), toolIn(deck, "Group").disabled, savedBy(deck)]).toStrictEqual(["2 selected", true, 0]);
});

const BOUND = `<section><shape id="a" kind="rect" style="${BOX};left:100px;top:100px">A</shape><shape id="b" kind="rect" style="${BOX};left:800px;top:100px">B</shape><line from="a.right" to="b.left" head="none" style="border:4px solid #000000"></line></section>`;

const linesOf = (deck: ViewedDeck): string[] => partsIn(deck).filter((part) => part.includes("stroke")).map((part) => (/d=(?<d>M[\d. L]+)/u.exec(part)?.groups?.d ?? part).trim());

test("[DECK-40] a copy stands a little aside with new ids, and a line between copies is bound to them", async () => {
  const deck = await editDeck(BOUND);
  press("a", { metaKey: true });
  press("d", { metaKey: true });
  const ids = [...sectionIn(deck).querySelectorAll<HTMLElement>("[data-element]")].map(({ dataset }) => dataset.element);

  expect([order(deck), saidIn(deck)]).toStrictEqual([" A B  A B", "Duplicated"]);
  expect(new Set(ids).size).toBe(ids.length);
  expect(linesOf(deck)).toStrictEqual(["M400 200L800 200", "M424 224L824 224"]);
  expect(shownOver(deck, "outline")).toHaveLength(3);
});

test("[DECK-40] a copy of what flows comes after it, with its words, and looks the same", async () => {
  const deck = await editDeck('<section><div><h1 style="color:#112233">One</h1><p>Two</p></div></section>');
  click(deck, { on: elementIn(deck, "One") });
  click(deck, { on: elementIn(deck, "One") });
  press("d", { metaKey: true });
  await deck.pass();
  const [group] = [...sectionIn(deck).children];

  expect(group?.innerHTML.replaceAll(/ data-element="[^"]*"/gu, "")).toBe('<h1 style="color: rgb(17, 34, 51);">One</h1><h1 style="color: rgb(17, 34, 51);">One</h1><p>Two</p>');
});

test("[DECK-34] lines that are bound to what is deleted go with it", async () => {
  const deck = await editDeck(BOUND);
  selecting(deck, "A");
  press("Backspace");
  await deck.pass();

  expect([order(deck), linesOf(deck), saidIn(deck), shownOver(deck, "outline"), savedBy(deck)]).toStrictEqual(["B", [], "Deleted", [], 1]);
});

test("[DECK-37] what is locked is neither deleted nor copied with the others", async () => {
  const deck = await editDeck(THREE.replace("<div style", "<div locked style"));
  selecting(deck, "A B");
  press("Delete");
  const left = order(deck);
  selecting(deck, "A");
  press("Delete");
  press("d", { metaKey: true });

  expect([left, order(deck)]).toStrictEqual(["A C", "A C"]);
});

test("[DECK-40] elements go over the clipboard with their words, pinned where they showed", async () => {
  const clipboard = new Map<string, string>();
  const deck = await editDeck(`${THREE}<section><h1>Two</h1></section>`);
  const nothing = clip(deck, { type: "copy", clipboard });
  selecting(deck, "B A");
  const copied = [clip(deck, { type: "copy", clipboard }), clipboard.get("text/plain"), order(deck)];
  const here = [clip(deck, { type: "paste", clipboard }), order(deck), placeOf(deck, "A"), saidIn(deck), shownOver(deck, "outline")];
  const cut = [clip(deck, { type: "cut", clipboard }), order(deck)];
  press("Escape");
  press("ArrowRight");
  clip(deck, { type: "paste", clipboard });
  await deck.pass();

  expect([nothing, copied]).toStrictEqual([false, [true, "", "A B C"]]);
  expect(here).toStrictEqual([true, "A B C A B", "200 200 300 200", "Pasted", ["112 112 150 100 0", "412 132 150 100 0"]]);
  expect(cut).toStrictEqual([true, "A B C"]);
  expect([order(deck), placeOf(deck, "A"), savedBy(deck)]).toStrictEqual(["Two A B", "224 224 300 200", 3]);
});

test("[DECK-40] the words of a text are on the clipboard for other programs too", async () => {
  const clipboard = new Map<string, string>();
  const deck = await editDeck("<section><h1>One</h1><p>Two</p></section>");
  press("a", { metaKey: true });
  clip(deck, { type: "copy", clipboard });

  expect(clipboard.get("text/plain")).toBe("One\nTwo");
});

const clipped = (things: unknown, contents: unknown = {}): string => JSON.stringify({ things, contents });

const REFUSED: Record<string, string> = {
  "nothing": "",
  "no JSON": "{",
  "another form": JSON.stringify({ things: [{ id: "a", kind: "text" }] }),
  "what is no thing": clipped([{ id: "a" }]),
  "a kind that there is not": clipped([{ id: "a", kind: "script" }]),
  "a look that no element may have": clipped([{ id: "a", kind: "text", set: { background: "url(https://a.test/)" } }]),
};

test.each(Object.entries(REFUSED))("[DECK-40] %s on the clipboard is not pasted", async (_what, text) => {
  const deck = await editDeck(THREE);
  const taken = clip(deck, { type: "paste", clipboard: new Map([["application/x-agentpages-elements", text]]) });
  await deck.pass();

  expect([taken, order(deck), savedBy(deck)]).toStrictEqual([false, "A B C", 0]);
});

test("[DECK-40] words on the clipboard that no element may hold are left out", async () => {
  const deck = await editDeck("<section></section>");
  clip(deck, { type: "paste", clipboard: new Map([["application/x-agentpages-elements", clipped([{ id: "a", kind: "text", set: { tag: "p" } }], { a: { words: [{ text: "x", href: "javascript:alert(1)" }] } })]]) });

  expect(order(deck)).toBe("");
  expect(sectionIn(deck).querySelectorAll("p")).toHaveLength(1);
});

test("[DECK-32] arrows that are held move what is pinned in one step", async () => {
  const deck = await editDeck(THREE);
  selecting(deck, "A B");
  press("ArrowRight");
  press("ArrowRight");
  press("ArrowDown", { shiftKey: true });
  const held = [placeOf(deck, "A"), placeOf(deck, "B"), shownOver(deck, "guide")];
  document.activeElement?.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift", bubbles: true }));
  await deck.pass();
  const still = savedBy(deck);
  document.activeElement?.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true }));
  await deck.pass();

  expect([held, still]).toStrictEqual([["202 210 300 200", "802 250 300 200", []], 0]);
  expect([placeOf(deck, "A"), savedBy(deck), saidIn(deck)]).toStrictEqual(["202 210 300 200", 1, "At 202, 210, 300 by 200"]);
});

const ARROWS: [string, place: string][] = [["ArrowLeft", "199 200"], ["ArrowRight", "201 200"], ["ArrowUp", "200 199"], ["ArrowDown", "200 201"]];

test.each(ARROWS)("[DECK-32] %s moves by 1 px, and is over once the focus goes", async (key, place) => {
  const deck = await editDeck(THREE);
  selecting(deck, "A");
  press(key);
  (document.activeElement ?? document.body).dispatchEvent(new FocusEvent("blur"));
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck)]).toStrictEqual([`${place} 300 200`, 1]);
});

test("[DECK-34] arrows move what flows a step in its flow, and with nothing selected go through the slides", async () => {
  const deck = await editDeck("<section><h1>One</h1><p>Two</p></section><section></section>");
  press("Tab");
  press("ArrowDown");
  const down = order(deck);
  press("ArrowUp");
  const up = order(deck);
  press("Escape");
  press("ArrowRight");

  expect([down, up, order(deck)]).toStrictEqual(["Two One", "One Two", ""]);
});

test("[DECK-36] a group that someone else filled meanwhile is ungrouped with all that it holds", async () => {
  const deck = await editDeck(THREE);
  selecting(deck, "A B");
  press("g", { metaKey: true });
  await deck.pass();
  const group = elementIn(deck, "AB").dataset.element ?? "";
  await deck.commit(slideEdit("s1", { ops: [{ op: "insert", root: "elements", things: [{ id: "z", kind: "shape" }], at: { side: "end" } }] }));
  await deck.pass();
  press("g", { metaKey: true, shiftKey: true });

  expect([group === "", order(deck), handleIn(deck, "se").hidden]).toStrictEqual([false, " A B C", false]);
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 310, y: 300 }], altKey: true });
  expect(placeOf(deck, "B")).toBe("810 240 300 200");
});
