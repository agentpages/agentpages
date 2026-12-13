import type { NewThing } from "@agentpages/deck";
import { expect, test } from "vitest";
import { inside } from "../support/opened-view.ts";
import { editDeck as openEditor, pointInWindow, saidIn, savedBy, toolIn } from "../support/slides-edit.ts";
import { buttonIn, drawnIn, placeIn, press, sectionIn, type ViewedDeck, type Viewing } from "../support/slides-view.ts";
import { drawFrame } from "../support/worked-in.ts";

const THREE = ["One", "Two", "Three"].map((title) => `<section style="background:#fef3c7" lang="de"><h1 style="color:#112233">${title}</h1></section>`).join("");

/** A deck whose strip runs down, as its CSS says. */
const editDeck = async (html: string, said: Viewing = {}): Promise<ViewedDeck> => {
  const deck = await openEditor(html, said);
  inside(deck.element, ".strip ol").style.flexDirection = "column";
  return deck;
};

const lines = ({ element }: ViewedDeck): HTMLElement[] => [...element.querySelectorAll<HTMLElement>(".strip li")];

/** The titles in the strip, with the sections in brackets. */
const titles = (deck: ViewedDeck): string[] =>
  lines(deck).map((line) => {
    const label = line.querySelector("button")?.getAttribute("aria-label");
    return label === null || label === undefined ? `[${line.textContent}]` : label.replace(/^Slide \d+ of \d+(?<rest>.*)$/u, "$<rest>").replace(/^: /u, "");
  });

const lineOf = (deck: ViewedDeck, at: number): HTMLElement => {
  const line = lines(deck)[at];
  if (line === undefined) throw new Error("There is no such line.");
  return line;
};

const go = (deck: ViewedDeck, at: number): void => {
  const button = lineOf(deck, at).querySelector("button");
  button?.focus();
  button?.click();
};

const strip = ({ element }: ViewedDeck): HTMLElement => inside(element, ".strip");

type Held = { pointerType?: string };

/** Presses a line and takes it to a height of the window. */
const pullLine = (deck: ViewedDeck, { line, to, ...held }: Held & { line: number; to: number }): void => {
  pointInWindow("pointerdown", { on: lineOf(deck, line), at: { x: 100, y: line * 100 + 45 }, ...held });
  pointInWindow("pointermove", { on: strip(deck), at: { x: 100, y: to }, ...held });
  drawFrame();
};

const letGo = (deck: ViewedDeck): void => { pointInWindow("pointerup", { on: strip(deck), at: { x: 0, y: 0 } }); };

const slotIn = (deck: ViewedDeck): string | undefined => {
  const slot = inside(deck.element, ".strip > .slot");
  return slot.hidden === false ? slot.style.transform : undefined;
};

test("[DECK-61] a slide is added after the one that a person is at, empty and with the look of that", async () => {
  const deck = await editDeck(THREE);
  toolIn(deck, "Add a slide").click();
  await deck.pass();

  expect([titles(deck), placeIn(deck), saidIn(deck), savedBy(deck)]).toStrictEqual([["One", "", "Two", "Three"], "2 / 4 browse", "Slide added. Slide 2 of 4", 1]);
  expect([drawnIn(deck), sectionIn(deck).getAttribute("style"), sectionIn(deck).getAttribute("lang")]).toStrictEqual(["", "background: rgb(254, 243, 199);", "de"]);
});

test("[DECK-61] the first slide of a deck is added by a person too", async () => {
  const deck = await editDeck("");
  const before = ["Duplicate the slide", "Skip the slide in a show", "Delete the slide"].map((name) => toolIn(deck, name).disabled);
  toolIn(deck, "Add a slide").click();
  toolIn(deck, "Add a slide").click();
  await deck.pass();

  expect([before, titles(deck), placeIn(deck), savedBy(deck)]).toStrictEqual([[true, true, true], ["", ""], "2 / 2 browse", 2]);
});

test("[DECK-61] a copy of a slide has all that is on it, and is skipped if that is", async () => {
  const deck = await editDeck(THREE);
  go(deck, 1);
  toolIn(deck, "Skip the slide in a show").click();
  const skipped = [titles(deck)[1], saidIn(deck), toolIn(deck, "Skip the slide in a show").getAttribute("aria-pressed")];
  press("d", { metaKey: true });
  const copied = [titles(deck), drawnIn(deck), saidIn(deck), document.activeElement === lineOf(deck, 2).querySelector("button")];
  toolIn(deck, "Skip the slide in a show").click();
  await deck.pass();

  expect(skipped).toStrictEqual([", skipped: Two", "Skipped in a show. Slide 2 of 3, skipped: Two", "true"]);
  expect(copied).toStrictEqual([["One", ", skipped: Two", ", skipped: Two", "Three"], '<h1 style="color: rgb(17, 34, 51);">Two</h1>', "Slide duplicated. Slide 3 of 4, skipped: Two", true]);
  expect([titles(deck), savedBy(deck)]).toStrictEqual([["One", ", skipped: Two", "Two", "Three"], 3]);
});

test.each(["Delete", "Backspace"])("[DECK-61] %s deletes the slide that has the focus, and goes to the next", async (key) => {
  const deck = await editDeck(THREE);
  go(deck, 1);
  press(key);
  const next = [titles(deck), placeIn(deck), saidIn(deck)];
  press(key);
  toolIn(deck, "Delete the slide").click();

  expect(next).toStrictEqual([["One", "Three"], "2 / 2 browse", "Slide deleted. Slide 2 of 2: Three"]);
  expect([titles(deck), placeIn(deck)]).toStrictEqual([[], "0 / 0 browse"]);
});

test("[DECK-61] a key that is for a slide of the strip does nothing to one when the focus is elsewhere", async () => {
  const deck = await editDeck(THREE);
  inside(deck.element, ".box").focus();
  press("Delete");
  press("ArrowDown", { altKey: true });
  buttonIn(deck, "Present").focus();
  press("Delete");

  expect(titles(deck)).toStrictEqual(["One", "Two", "Three"]);
});

const SECTIONS: NewThing[] = [
  { id: "s1", kind: "slide" },
  { id: "a", kind: "section", set: { title: "A" }, holds: [{ id: "s2", kind: "slide" }] },
  { id: "b", kind: "section", set: { title: "B" }, holds: [{ id: "s3", kind: "slide" }] },
];

const DROPS: [line: number, to: number, slot: string | undefined, after: string][] = [
  [0, 280, "translate(0px, 293px)", "[A] Two One [B] Three"],
  [0, 110, "translate(0px, 97px)", "One [A] Two [B] Three"],
  [4, 10, "translate(0px, -3px)", "Three One [A] Two [B]"],
  [4, 180, "translate(0px, 193px)", "One [A] Three Two [B]"],
  [2, 480, "translate(0px, 493px)", "One [A] [B] Three Two"],
];

test.each(DROPS)("[DECK-61] the line %d that is dragged to %d px goes to where the line shows", async (...[line, to, slot, after]) => {
  const deck = await editDeck(THREE, { outline: SECTIONS });
  pullLine(deck, { line, to });
  const held = [slotIn(deck), lineOf(deck, line).classList.contains("held")];
  letGo(deck);

  expect(held).toStrictEqual([slot, true]);
  expect([slotIn(deck), deck.element.querySelector(".strip .held"), titles(deck).join(" ")]).toStrictEqual([undefined, null, after]);
});

test("[DECK-61] a drag that is given up leaves the slides in order, and a press that does not move goes to the slide", async () => {
  const deck = await editDeck(THREE);
  pullLine(deck, { line: 0, to: 280 });
  const held = slotIn(deck);
  press("Escape");
  letGo(deck);
  const after = [slotIn(deck), titles(deck), placeIn(deck)];
  pointInWindow("pointerdown", { on: lineOf(deck, 2), at: { x: 100, y: 245 } });
  letGo(deck);
  await deck.pass();

  expect([held, after]).toStrictEqual(["translate(0px, 293px)", [undefined, ["One", "Two", "Three"], "1 / 3 browse"]]);
  expect([placeIn(deck), saidIn(deck), savedBy(deck)]).toStrictEqual(["3 / 3 browse", "Slide 3 of 3: Three", 0]);
});

test("[DECK-61] a finger scrolls the strip, unless it holds a slide for a while first", async () => {
  const deck = await editDeck(THREE);
  const touch = { pointerType: "touch" };
  pullLine(deck, { line: 0, to: 280, ...touch });
  letGo(deck);
  const scrolled = titles(deck);
  pointInWindow("pointerdown", { on: lineOf(deck, 0), at: { x: 100, y: 45 }, ...touch });
  deck.timers.advance(2000);
  const isHeld = lineOf(deck, 0).classList.contains("held");
  const isStill = strip(deck).dispatchEvent(new Event("touchmove", { cancelable: true }));
  pointInWindow("pointermove", { on: strip(deck), at: { x: 100, y: 280 }, ...touch });
  drawFrame();
  letGo(deck);

  expect([scrolled, isHeld, isStill, titles(deck)]).toStrictEqual([["One", "Two", "Three"], true, false, ["Two", "Three", "One"]]);
  expect(strip(deck).dispatchEvent(new Event("touchmove", { cancelable: true }))).toBe(true);
  pointInWindow("pointerdown", { on: lineOf(deck, 1), at: { x: 100, y: 145 }, ...touch });
  letGo(deck);
  expect(placeIn(deck)).toBe("2 / 3 browse");
});

test("[DECK-61] a slide that is dragged to an edge of the strip scrolls that", async () => {
  const deck = await editDeck(THREE);
  pullLine(deck, { line: 0, to: 390 });
  drawFrame();
  const down = strip(deck).scrollTop;
  pointInWindow("pointermove", { on: strip(deck), at: { x: 100, y: 200 } });
  drawFrame();
  drawFrame();
  const still = strip(deck).scrollTop;
  pointInWindow("pointermove", { on: strip(deck), at: { x: 100, y: 10 } });
  drawFrame();
  drawFrame();
  const up = strip(deck).scrollTop;
  letGo(deck);
  drawFrame();

  expect([down > 0, still >= down, up < still, strip(deck).scrollTop]).toStrictEqual([true, true, true, up]);
});

const SHIFTS: [line: number, keys: string[], after: string][] = [
  [0, ["ArrowDown"], "[A] One Two [B] Three"],
  [0, ["ArrowRight", "ArrowRight", "ArrowRight"], "[A] Two [B] One Three"],
  [4, ["ArrowUp"], "One [A] Two Three [B]"],
  [4, ["ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowLeft"], "Three One [A] Two [B]"],
];

test.each(SHIFTS)("[DECK-61] the line %d goes with Alt and %j a step at a time, and keeps the focus", async (...[line, keys, after]) => {
  const deck = await editDeck(THREE, { outline: SECTIONS });
  go(deck, line);
  const button = document.activeElement;
  for (const key of keys) press(key, { altKey: true });

  expect([titles(deck).join(" "), document.activeElement === button]).toStrictEqual([after, true]);
});
