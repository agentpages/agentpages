import { expect, test } from "vitest";
import { click, drag, editDeck, elementIn, handleIn, layAt, letGo, lookOf, placeOf, pull, savedBy, shownOver } from "../support/slides-edit.ts";
import { onSlideIn, press, type ViewedDeck } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const BOXES = `<section><div style="${BOX};left:200px;top:200px"><p>A</p></div><div style="${BOX};left:800px;top:300px"><p>B</p></div></section>`;

type Way = [x: number, y: number];

/** Selects the box A and drags one of its handles. */
const gripA = (deck: ViewedDeck, { name, by: [x, y], ...held }: { name: string; by: Way } & Partial<Parameters<typeof pull>[1]>): void => {
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: handleIn(deck, name), path: [{ x: 500, y: 500 }, { x: 500 + x, y: 500 + y }], altKey: true, ...held });
};

const HANDLES: [string, place: string, cursor: string][] = [
  ["nw", "220 230 280 170", "nwse-resize"],
  ["n", "200 230 300 170", "ns-resize"],
  ["ne", "200 230 320 170", "nesw-resize"],
  ["e", "200 200 320 200", "ew-resize"],
  ["se", "200 200 320 230", "nwse-resize"],
  ["s", "200 200 300 230", "ns-resize"],
  ["sw", "220 200 280 230", "nesw-resize"],
  ["w", "220 200 280 200", "ew-resize"],
];

test.each(HANDLES)("[DECK-55] the handle %s moves its own sides and leaves those opposite", async (...[name, place, cursor]) => {
  const deck = await editDeck(BOXES);
  gripA(deck, { name, by: [20, 30] });
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck), handleIn(deck, name).style.cursor]).toStrictEqual([place, 1, cursor]);
});

const RATIOS: [string, Way, place: string][] = [
  ["se", [150, 10], "200 200 450 300"],
  ["se", [10, 100], "200 200 450 300"],
  ["nw", [-150, 0], "50 100 450 300"],
  ["e", [150, 0], "200 150 450 300"],
  ["s", [0, -100], "275 200 150 100"],
  ["se", [-2000, -2000], "200 200 12 8"],
];

test.each(RATIOS)("[DECK-55] with Shift the handle %s dragged by %j keeps the ratio", async (...[name, by, place]) => {
  const deck = await editDeck(BOXES);
  gripA(deck, { name, by, shiftKey: true });

  expect(placeOf(deck, "A")).toBe(place);
});

test("[DECK-55] no side becomes less than 8 px", async () => {
  const deck = await editDeck(BOXES);
  gripA(deck, { name: "se", by: [-400, -400] });

  expect(placeOf(deck, "A")).toBe("200 200 8 8");
});

test("[SLIDE-10] the side that a handle moves snaps, and no other does", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  pull(deck, { on: handleIn(deck, "se"), path: [{ x: 500, y: 400 }, { x: 795, y: 492 }] });
  const held = [placeOf(deck, "A"), shownOver(deck, "guide"), shownOver(deck, "grip")];
  letGo(deck);

  expect(held).toStrictEqual(["200 200 600 300", ["400 100 0 150 0", "100 250 450 0 0"], []]);
});

const turnsTo = async ([x, y]: Way, held: { shiftKey?: boolean } = {}): Promise<string> => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: handleIn(deck, "turn"), path: [{ x: 350, y: 500 }, { x: 350 + x, y: 300 + y }], ...held });
  return placeOf(deck, "A");
};

test.each<[Way, string]>([
  [[-200, 0], "rotate(90deg)"],
  [[200, 0], "rotate(-90deg)"],
  [[0, -200], "rotate(180deg)"],
  [[-100, 100], "rotate(45deg)"],
  [[-100, 97], "rotate(45deg)"],
  [[-100, 173], "rotate(30deg)"],
  [[-100, 157], "rotate(32deg)"],
  [[-3, 200], ""],
])("[DECK-55] the handle under an element that is dragged to %j turns it: %s", async (to, angle) => {
  expect(await turnsTo(to)).toBe(`200 200 300 200 ${angle}`.trim());
});

test("[DECK-55] with Shift an element turns in steps of 15°", async () => {
  expect(await turnsTo([-100, 157], { shiftKey: true })).toBe("200 200 300 200 rotate(30deg)");
});

test("[DECK-55] a turned element shows its outline while it turns, and is resized along its own sides", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  pull(deck, { on: handleIn(deck, "turn"), path: [{ x: 350, y: 500 }, { x: 150, y: 300 }] });
  const held = shownOver(deck, "outline");
  letGo(deck);
  const cursor = handleIn(deck, "e").style.cursor;
  drag(deck, { on: handleIn(deck, "e"), path: [{ x: 350, y: 450 }, { x: 350, y: 550 }] });

  expect([held, cursor]).toStrictEqual([["100 100 150 100 90"], "ns-resize"]);
  expect(placeOf(deck, "A")).toBe("150 250 400 200 rotate(90deg)");
});

test("[DECK-55] several elements are resized in one box, and cannot be turned", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  press("a", { metaKey: true });
  const [grip, turn] = [shownOver(deck, "grip"), handleIn(deck, "turn").hidden];
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 1100, y: 500 }, { x: 2000, y: 800 }], altKey: true });

  expect([grip, turn]).toStrictEqual([["100 100 450 150 0"], true]);
  expect([placeOf(deck, "A"), placeOf(deck, "B")]).toStrictEqual(["200 200 600 400", "1400 400 600 400"]);
});

test("[DECK-55] what is pinned in a group grows with it, at every depth, and what is in % is left", async () => {
  const deck = await editDeck(
    `<section><div style="${BOX};left:200px;top:200px"><div style="position:absolute;left:10px;top:20px;width:100px;height:50px"><h1 style="position:absolute;right:10px;bottom:4px;width:50%;height:20px">A</h1></div><h2>B</h2></div></section>`,
  );
  click(deck, { on: elementIn(deck, "B") });
  drag(deck, { on: handleIn(deck, "se"), path: [{ x: 500, y: 400 }, { x: 800, y: 700 }], altKey: true });
  const inner = elementIn(deck, "A");
  const heading = onSlideIn(deck, "h1");

  expect([inner.style.left, inner.style.top, inner.style.width, inner.style.height]).toStrictEqual(["20px", "50px", "200px", "125px"]);
  expect([heading.style.right, heading.style.bottom, heading.style.width, heading.style.height]).toStrictEqual(["20px", "10px", "50%", "50px"]);
  expect(elementIn(deck, "B").style.width).toBe("");
});

const FLOWS: [title: string, parent: string, child: string, name: string, after: Record<string, string>][] = [
  ["a row", "display:flex", "flex:1 1 0", "e", { width: "250px", "flex-grow": "0", "flex-shrink": "0", "flex-basis": "auto" }],
  ["a row, by its height", "display:flex", "flex:1 1 0", "s", { height: "150px", "flex-grow": "1", "flex-shrink": "1", "flex-basis": "0px" }],
  ["a column", "display:flex;flex-direction:column", "flex:1 1 0", "s", { height: "150px", "flex-grow": "0", "flex-shrink": "0", "flex-basis": "auto" }],
  ["a block", "display:block", "max-width:220px", "e", { width: "250px", "max-width": "none" }],
  ["a block, by its height", "display:block", "min-height:90px;max-width:220px", "s", { height: "150px", "min-height": "0px", "max-width": "220px" }],
];

test.each(FLOWS)("[DECK-55] an element that flows in %s gets the size that it is dragged to", async (...[_title, parent, child, name, after]) => {
  const deck = await editDeck(`<section><div style="${parent}"><div style="${child}"><p>A</p></div><div><p>B</p></div></div></section>`);
  layAt(deck, ["A", { left: 100, top: 100, width: 200, height: 100 }]);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: handleIn(deck, name), path: [{ x: 300, y: 200 }, { x: 350, y: 250 }], altKey: true });

  expect(lookOf(deck, "A")).toStrictEqual(after);
});

test("[DECK-55] a handle in the middle of a short side is not there, as it would cover the corners", async () => {
  const deck = await editDeck(BOXES.replace("width:300px", "width:80px"));
  click(deck, { on: elementIn(deck, "A") });

  expect(["n", "s", "e", "w", "nw", "turn"].map((name) => handleIn(deck, name).hidden)).toStrictEqual([true, true, false, false, false, false]);
});
