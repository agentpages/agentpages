import { expect, test } from "vitest";
import { click, drag, drawFrame, editDeck, elementIn, letGo, lookOf, placeOf, point, pull, saidIn, savedBy, shownOver, toolIn, wordsIn } from "../support/slides-edit.ts";
import { type Area, laid } from "../support/layout.ts";
import { inside, partsIn, press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";

const BOX = "position:absolute;width:300px;height:200px";

const boxed = (words: string, look: string): string => `<div style="${BOX};${look}"><p>${words}</p></div>`;

const BOXES = `<section>${boxed("A", "left:200px;top:200px")}${boxed("B", "left:800px;top:240px")}</section>`;

/** Drags the box A by so much. */
const dragA = (deck: ViewedDeck, [x, y]: [number, number], held: Partial<Parameters<typeof pull>[1]> = {}): void => {
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 300 + x, y: 300 + y }], altKey: true, ...held });
};

test("[DECK-52] a dragged element follows the pointer, and is written once, when it is dropped", async () => {
  const deck = await editDeck(BOXES);
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 410, y: 410 }, { x: 440, y: 420 }], altKey: true });
  const held = [placeOf(deck, "A"), shownOver(deck, "outline"), shownOver(deck, "grip"), savedBy(deck)];
  letGo(deck);
  const dropped = [shownOver(deck, "outline"), shownOver(deck, "grip")];
  await deck.pass();

  expect(held).toStrictEqual(["340 320 300 200", ["170 160 150 100 0"], [], 0]);
  expect(dropped).toStrictEqual([["170 160 150 100 0"], ["170 160 150 100 0"]]);
  expect([placeOf(deck, "A"), savedBy(deck), saidIn(deck)]).toStrictEqual(["340 320 300 200", 1, "At 340, 320, 300 by 200"]);
});

test("[DECK-52] a drag is shown once for each picture that is drawn, and its last place counts", async () => {
  const deck = await editDeck(BOXES);
  const box = inside(deck.element, ".box");
  point("pointerdown", { on: elementIn(deck, "A"), at: { x: 300, y: 300 }, altKey: true });
  point("pointermove", { on: box, at: { x: 400, y: 300 }, altKey: true });
  point("pointermove", { on: box, at: { x: 500, y: 300 }, altKey: true });
  const before = placeOf(deck, "A");
  drawFrame();
  const drawn = placeOf(deck, "A");
  point("pointermove", { on: box, at: { x: 600, y: 300 }, altKey: true });
  letGo(deck);

  expect([before, drawn, placeOf(deck, "A")]).toStrictEqual(["200 200 300 200", "400 200 300 200", "500 200 300 200"]);
});

test("[DECK-52] a press that hardly moves is no drag, and for a finger that is further", async () => {
  const deck = await editDeck(BOXES);
  dragA(deck, [4, 0]);
  dragA(deck, [14, 0], { pointerType: "touch" });
  const still = placeOf(deck, "A");
  dragA(deck, [6, 0]);
  dragA(deck, [16, 0], { pointerType: "touch" });
  await deck.pass();

  expect([still, placeOf(deck, "A"), savedBy(deck)]).toStrictEqual(["200 200 300 200", "222 200 300 200", 2]);
});

test("[DECK-52] a drag that ends where it began writes nothing", async () => {
  const deck = await editDeck(BOXES);
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 300 }, { x: 300, y: 300 }], altKey: true });
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck), toolIn(deck, "Undo").disabled]).toStrictEqual(["200 200 300 200", 0, true]);
});

const GIVEN_UP: Record<string, (deck: ViewedDeck) => void> = {
  "by Escape": () => { press("Escape"); },
  "when the browser takes the pointer": (deck) => { point("lostpointercapture", { on: inside(deck.element, ".box"), at: { x: 0, y: 0 } }); },
};

test.each(Object.entries(GIVEN_UP))("[DECK-52] a drag that is given up %s leaves all as it was", async (_way, giveUp) => {
  const deck = await editDeck(BOXES);
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 400 }] });
  giveUp(deck);
  letGo(deck);
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck), shownOver(deck, "grip")]).toStrictEqual(["200 200 300 200", 0, ["100 100 150 100 0"]]);
});

test("[DECK-52] no key does anything else during a drag", async () => {
  const deck = await editDeck(BOXES);
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 400 }], altKey: true });
  const taken = [press("Delete"), press("ArrowRight")];
  letGo(deck);

  expect([taken, wordsIn(sectionIn(deck)), placeOf(deck, "A")]).toStrictEqual([[true, true], ["A", "B"], "300 300 300 200"]);
});

test("[SLIDE-10] an element goes to what it is nearly level with and shows the line, unless Alt is held", async () => {
  const deck = await editDeck(BOXES);
  pull(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 310, y: 330 }] });
  const snapped = [placeOf(deck, "A"), shownOver(deck, "guide")];
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Alt", altKey: true, bubbles: true }));
  drawFrame();
  const loose = [placeOf(deck, "A"), shownOver(deck, "guide")];
  document.dispatchEvent(new KeyboardEvent("keyup", { key: "Alt", bubbles: true }));
  drawFrame();

  expect(snapped).toStrictEqual(["210 240 300 200", ["105 120 445 0 0", "105 170 445 0 0", "105 220 445 0 0"]]);
  expect(loose).toStrictEqual(["210 230 300 200", []]);
  expect([placeOf(deck, "A"), shownOver(deck, "guide")]).toStrictEqual(snapped);
});

const SNAPS: Record<string, [by: [number, number], place: string]> = {
  "the middle of the slide": [[605, 0], "810 200 300 200"],
  "the left of the slide": [[-195, 100], "0 300 300 200"],
  "the bottom of the slide": [[100, 685], "300 880 300 200"],
  "its padding": [[-110, 100], "100 300 300 200"],
  "nothing that is further than 6 px of the window": [[100, 27], "300 227 300 200"],
};

test.each(Object.entries(SNAPS))("[SLIDE-10] an element snaps to %s", async (_what, [by, place]) => {
  const deck = await editDeck(BOXES.replace("<section>", '<section style="padding:80px 60px 40px 100px">').replace("left:800px;top:240px", "left:1400px;top:640px"));
  dragA(deck, by, { altKey: false });

  expect(placeOf(deck, "A")).toBe(place);
});

test("[DECK-54] with Shift an element goes along one axis, the one that it went further on", async () => {
  const deck = await editDeck(BOXES);
  dragA(deck, [100, 60], { shiftKey: true });
  const across = placeOf(deck, "A");
  dragA(deck, [60, -100], { shiftKey: true });

  expect([across, placeOf(deck, "A")]).toStrictEqual(["300 200 300 200", "300 100 300 200"]);
});

test("[DECK-54] a drag of one of those that are selected takes all of them along", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "B") });
  click(deck, { on: elementIn(deck, "A"), shiftKey: true });
  dragA(deck, [10, 20]);
  await deck.pass();

  expect([placeOf(deck, "A"), placeOf(deck, "B"), savedBy(deck)]).toStrictEqual(["210 220 300 200", "810 260 300 200", 1]);
});

test("[DECK-54] an element that is not selected is taken alone, and with Shift beside those that are", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "B") });
  dragA(deck, [10, 0]);
  const alone = [placeOf(deck, "B"), shownOver(deck, "outline").length];
  click(deck, { on: elementIn(deck, "B") });
  dragA(deck, [10, 0], { shiftKey: true });

  expect([alone, placeOf(deck, "A"), placeOf(deck, "B")]).toStrictEqual([["800 240 300 200", 1], "220 200 300 200", "810 240 300 200"]);
});

const HELD: Record<string, [look: string, after: Record<string, string>]> = {
  "from the right and the bottom": ["position:absolute;right:100px;bottom:100px;width:300px;height:200px", { left: "110px", top: "20px", right: "auto", bottom: "auto", width: "300px", height: "200px" }],
  "at both sides": ["position:absolute;left:100px;right:100px;top:50px;height:200px", { left: "110px", top: "70px", right: "auto", width: "0px", height: "200px" }],
  "with a margin": ["position:absolute;left:100px;top:50px;width:300px;height:200px;margin-left:30px;margin-top:40px", { left: "80px", top: "30px", width: "300px", height: "200px", "margin-left": "30px", "margin-top": "40px" }],
};

test.each(Object.entries(HELD))("[DECK-54] an element that is held %s goes as far as it is dragged", async (_how, [look, after]) => {
  const deck = await editDeck(`<section><div style="${look}"><p>A</p></div></section>`);
  if (after.right === "auto" && after.bottom === "auto") laid.set(elementIn(deck, "A").dataset.element ?? "", { left: 100, top: 0, width: 300, height: 200 });
  dragA(deck, [10, 20]);

  expect(lookOf(deck, "A")).toMatchObject({ position: "absolute", ...after });
});

const LINES = `<section><shape id="a" kind="rect" style="${BOX};left:100px;top:100px">A</shape><line from="a" to="900,200" style="border:4px solid #000000"></line><line from="300,600" to="900,700" style="border:4px solid #000000"></line></section>`;

test("[DECK-54] a line is dragged by its points, and one that is bound goes where its element goes", async () => {
  const deck = await editDeck(LINES);
  const [bound, loose] = [...sectionIn(deck).querySelectorAll("line[data-element]")];
  if (bound === undefined || loose === undefined) throw new Error("There are no lines.");
  const before = partsIn(deck);
  drag(deck, { on: bound, path: [{ x: 500, y: 200 }, { x: 600, y: 300 }], altKey: true });
  const still = [partsIn(deck), savedBy(deck)];
  drag(deck, { on: loose, path: [{ x: 600, y: 650 }, { x: 700, y: 660 }], altKey: true });
  await deck.pass();

  expect(still).toStrictEqual([before, 0]);
  expect(partsIn(deck).join("\n")).toContain("M400 610L");
  expect(savedBy(deck)).toBe(1);
});

const ROW = (look: string): string => `<section style="padding:10px"><div style="${look};color:#112233;font-size:40px"><div style="padding:8px"><p>A</p></div><div style="margin-top:4px"><p>B</p></div><div><p>C</p></div></div></section>`;

const across: [string, Area][] = [["A", { left: 100, top: 100, width: 200, height: 100 }], ["B", { left: 340, top: 100, width: 200, height: 100 }], ["C", { left: 580, top: 100, width: 200, height: 100 }]];

const down: [string, Area][] = [["A", { left: 100, top: 100, width: 400, height: 50 }], ["B", { left: 100, top: 170, width: 400, height: 50 }], ["C", { left: 100, top: 240, width: 400, height: 50 }]];

/** Opens a deck with three in a flow, and goes into that. */
const flowing = async (look: string, areas: [string, Area][]): Promise<ViewedDeck> => {
  const deck = await editDeck(ROW(look));
  const lay = (): void => { for (const [words, area] of areas) laid.set(elementIn(deck, words).dataset.element ?? "", area); };
  lay();
  click(deck, { on: elementIn(deck, "B") });
  click(deck, { on: elementIn(deck, "B") });
  return deck;
};

const flowIn = (deck: ViewedDeck): string[] => wordsIn(sectionIn(deck).firstElementChild ?? sectionIn(deck));

const FLOWS: Record<string, [look: string, areas: [string, Area][], to: [number, number], slot: string, order: string]> = {
  "a row, to its start": ["display:flex", across, [120, 140], "46 50 0 50 0", "B A C"],
  "a row, to its end": ["display:flex", across, [700, 140], "394 50 0 50 0", "A C B"],
  "a grid": ["display:grid;grid-template-columns:1fr 1fr 1fr", across, [700, 140], "394 50 0 50 0", "A C B"],
  "a column": ["display:flex;flex-direction:column", down, [120, 270], "50 149 200 0 0", "A C B"],
  "a block": ["display:block", down, [120, 110], "50 46 200 0 0", "B A C"],
  "a row that runs back": ["display:flex;flex-direction:row-reverse", across, [120, 140], "46 50 0 50 0", "A B C"],
};

test.each(Object.entries(FLOWS))("[DECK-54] what stands in %s is dragged to another place in it", async (_flow, [look, areas, [x, y], slot, order]) => {
  const deck = await flowing(look, areas);
  const at = areas[1]?.[1] ?? { left: 0, top: 0 };
  pull(deck, { on: elementIn(deck, "B"), path: [{ x: at.left + 10, y: at.top + 10 }, { x, y }] });
  const held = [elementIn(deck, "B").style.getPropertyValue("translate"), shownOver(deck, "slot")];
  letGo(deck);

  expect(held).toStrictEqual([`${String(x - at.left - 10)}px ${String(y - at.top - 10)}px`, [slot]]);
  expect(flowIn(deck)).toStrictEqual(order.split(" "));
  expect(elementIn(deck, "B").style.position).toBe("");
});

test("[DECK-54] what is put back to its place in a flow is not written", async () => {
  const deck = await flowing("display:flex", across);
  drag(deck, { on: elementIn(deck, "B"), path: [{ x: 400, y: 150 }, { x: 320, y: 150 }, { x: 280, y: 150 }] });
  await deck.pass();

  expect([flowIn(deck), savedBy(deck)]).toStrictEqual([["A", "B", "C"], 0]);
});

test("[DECK-54] what is dragged out of a flow is pinned on the slide, and has the look that it had from there", async () => {
  const deck = await flowing("display:flex", across);
  pull(deck, { on: elementIn(deck, "B"), path: [{ x: 400, y: 150 }, { x: 1000, y: 800 }], altKey: true });
  const slots = shownOver(deck, "slot");
  letGo(deck);
  await deck.pass();

  expect([slots, flowIn(deck), wordsIn(sectionIn(deck)).at(-1)]).toStrictEqual([[], ["A", "C"], "B"]);
  expect(lookOf(deck, "B")).toStrictEqual({ position: "absolute", left: "940px", top: "750px", width: "200px", height: "100px", "margin-top": "0px", color: "rgb(17, 34, 51)", "font-size": "40px" });
  expect(savedBy(deck)).toBe(1);
});

test("[DECK-57] what is locked can be selected, and neither dragged nor resized", async () => {
  const deck = await editDeck(BOXES.replace('<div style="position', '<div locked style="position'));
  dragA(deck, [100, 100]);
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck), saidIn(deck), shownOver(deck, "grip"), toolIn(deck, "Delete").disabled]).toStrictEqual(["200 200 300 200", 0, "Group of 1, locked, 1 of 2", [], true]);
});
