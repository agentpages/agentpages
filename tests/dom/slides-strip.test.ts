import { expect, test } from "vitest";
import { resized, room, scrolledTo, watchedElements } from "../support/layout.ts";
import { inside } from "../support/opened-view.ts";
import { buttonIn, FOUR, placeIn, press, sectionIn, stripOf, viewDeck } from "../support/slides-view.ts";

const slide = (id: string, set: Record<string, unknown> = {}): { id: string; kind: string; set: Record<string, unknown> } => ({ id, kind: "slide", set });

const OUTLINE = [
  slide("s1"),
  slide("s2"),
  { id: "a", kind: "section", set: { title: "Why" }, holds: [slide("s3", { skipped: true })] },
  slide("s4"),
  { id: "b", kind: "section", set: {}, holds: [] },
];

test("[SLIDE-28] the strip has the slides in their order, under their sections, with a name for who does not see them", async () => {
  const deck = await viewDeck({ html: FOUR, outline: OUTLINE });

  expect(stripOf(deck)).toStrictEqual(["Slide 1 of 4: One", "Slide 2 of 4: Two b", "# Why", "Slide 3 of 4, skipped: Three lines", "Slide 4 of 4", "# Untitled section"]);
  expect([...deck.element.querySelectorAll(".strip li")].map(({ className }) => className)).toStrictEqual(["", "", "section", "skipped", "", "section"]);
  expect([...deck.element.querySelectorAll(".number")].map(({ textContent }) => textContent)).toStrictEqual(["1", "2", "3", "4"]);
});

test("[SLIDE-28] a picked slide is on the stage, marked and in sight", async () => {
  const deck = await viewDeck({ html: FOUR });
  buttonIn(deck, "Slide 2").click();
  const buttons = [...deck.element.querySelectorAll(".strip button")];

  expect(placeIn(deck)).toBe("2 / 4 browse");
  expect(sectionIn(deck).textContent).toBe("smallTwo b");
  expect(deck.element.querySelector(".box")?.getAttribute("aria-label")).toBe("Slide 2 of 4: Two b");
  expect(deck.element.querySelector(".said")?.textContent).toBe("Slide 2 of 4: Two b");
  expect(buttons.map((button) => [button.getAttribute("aria-current"), button.getAttribute("tabindex")])).toStrictEqual([[null, "-1"], ["true", "0"], [null, "-1"], [null, "-1"]]);
  expect(scrolledTo.at(-1)).toStrictEqual([buttons[1]?.parentElement, { block: "nearest", inline: "nearest" }]);
});

test("[SLIDE-28] the focus goes along in the strip, and stays where it is elsewhere", async () => {
  const deck = await viewDeck({ html: FOUR });
  buttonIn(deck, "Slide 1").focus();
  press("ArrowRight");
  const along = document.activeElement;
  buttonIn(deck, "Present").focus();
  press("ArrowRight");

  expect(along).toBe(buttonIn(deck, "Slide 2"));
  expect(document.activeElement).toBe(buttonIn(deck, "Present"));
});

test("[DECK-28] a person stays at their slide when the order changes, and in the strip", async () => {
  const deck = await viewDeck({ html: FOUR, outline: OUTLINE });
  buttonIn(deck, "Slide 2").click();
  buttonIn(deck, "Slide 2").focus();
  const [focused, headings] = [document.activeElement, [...deck.element.querySelectorAll("h2")]];
  await deck.edit({ op: "move", root: "outline", ids: ["s2"], at: { side: "end" } });

  expect(stripOf(deck)).toStrictEqual(["Slide 1 of 4: One", "# Why", "Slide 2 of 4, skipped: Three lines", "Slide 3 of 4", "# Untitled section", "Slide 4 of 4: Two b"]);
  expect(placeIn(deck)).toBe("4 / 4 browse");
  expect(document.activeElement).toBe(focused);
  expect(headings).toHaveLength(2);
});

test("[DECK-28] the slide that takes the place of a deleted one is shown, and the last one for the last", async () => {
  const deck = await viewDeck({ html: FOUR, outline: OUTLINE });
  const watched = watchedElements().length;
  buttonIn(deck, "Slide 2").click();
  await deck.edit({ op: "delete", root: "outline", ids: ["s2"], force: true });
  const [first, second] = [placeIn(deck), sectionIn(deck).textContent];
  press("End");
  await deck.edit({ op: "delete", root: "outline", ids: ["s4"], force: true });

  const marks = [...deck.element.querySelectorAll(".strip button")].map((button) => button.getAttribute("aria-current"));

  expect([first, second]).toStrictEqual(["2 / 3 browse", "Three lines"]);
  expect(marks).toStrictEqual([null, "true"]);
  expect(placeIn(deck)).toBe("2 / 2 browse");
  expect(watchedElements()).toHaveLength(watched - 2);
});

test("[DECK-28] a slide that comes back is kept as large as its box", async () => {
  const deck = await viewDeck({ html: FOUR });
  const watched = watchedElements().length;
  await deck.edit({ op: "delete", root: "outline", ids: ["s2"], force: true });
  const without = watchedElements().length;
  await deck.commit({ op: "restore", collection: "deck", id: "main", revision: 1, ifRevision: 2 });
  await deck.pass();

  expect(without).toBe(watched - 1);
  expect(stripOf(deck)[1]).toBe("Slide 2 of 4: Two b");
  expect(watchedElements()).toHaveLength(watched);
});

test("[DECK-28] a change of a slide leaves the strip as it is, and where a person scrolled it", async () => {
  const deck = await viewDeck({ html: FOUR, outline: OUTLINE });
  const changes: unknown[] = [];
  new MutationObserver((records) => { changes.push(...records); }).observe(inside(deck.element, ".strip ol"), { childList: true });
  const scrolled = scrolledTo.length;
  await deck.edit({ op: "set", root: "kinds", set: { "h1/color": "#ff0000" } });
  await deck.edit({ op: "set", root: "outline", id: "s1", set: { skipped: true } });

  expect(stripOf(deck)[0]).toBe("Slide 1 of 4, skipped: One");
  expect([changes, scrolledTo.slice(scrolled)]).toStrictEqual([[], []]);
});

test("[DECK-28] a show of a deck that loses all its slides is over", async () => {
  const deck = await viewDeck({ html: FOUR });
  press("f");
  await deck.edit({ op: "delete", root: "outline", ids: ["s1", "s2", "s3", "s4"], force: true });

  expect(placeIn(deck)).toBe("0 / 0 browse");
  expect(stripOf(deck)).toStrictEqual([]);
});

test("[DECK-28] another title of a section is shown, and what stayed is not touched", async () => {
  const deck = await viewDeck({ html: FOUR, outline: OUTLINE });
  const before = [...deck.element.querySelectorAll(".strip button")];
  await deck.edit({ op: "set", root: "outline", id: "a", set: { title: "How" } });

  expect(stripOf(deck)[2]).toBe("# How");
  expect([...deck.element.querySelectorAll(".strip button")]).toStrictEqual(before);
});

test("[DECK-25] a slide is as large as its box lets it be, in either direction", async () => {
  const deck = await viewDeck({ html: FOUR, set: { size: "4:3" } });
  const scales = [...deck.element.querySelectorAll<HTMLElement>(".box .slide, .thumb .slide")].map((one) => one.style.getPropertyValue("--scale"));
  const screen = deck.element.querySelector<HTMLElement>(".screen");

  expect([screen?.style.getPropertyValue("--slide-width"), screen?.style.getPropertyValue("--slide-height")]).toStrictEqual(["1440", "1080"]);
  const { stage } = room;
  room.stage = { width: 360, height: 540 };
  resized();
  room.stage = stage;

  expect(new Set(scales)).toStrictEqual(new Set([String(room.stage.height / 1080), String(room.thumb.height / 1080)]));
  expect(deck.element.querySelector<HTMLElement>(".box .slide")?.style.getPropertyValue("--scale")).toBe("0.25");
});
