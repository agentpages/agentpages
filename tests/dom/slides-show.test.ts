import { expect, test } from "vitest";
import { buttonIn, FOUR, placeIn, press, sectionIn, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const slide = (id: string, skipped = false): { id: string; kind: string; set?: Record<string, unknown> } => ({ id, kind: "slide", ...(skipped && { set: { skipped: true } }) });

const SKIPPING = [slide("s1", true), slide("s2"), slide("s3", true), slide("s4")];

const goes = (deck: ViewedDeck, keys: readonly string[]): string[] =>
  keys.map((key) => {
    press(key.replace("Shift+", ""), { shiftKey: key.startsWith("Shift+") });
    return placeIn(deck);
  });

test("[SLIDE-28] the keys go through the slides, and stop at both ends", async () => {
  const deck = await viewDeck({ html: FOUR });

  expect(goes(deck, ["ArrowRight", "ArrowDown", "PageDown", "ArrowRight", "ArrowLeft", "ArrowUp", "PageUp", "ArrowLeft", "End", "Home"])).toStrictEqual(
    ["2", "3", "4", "4", "3", "2", "1", "1", "4", "1"].map((number) => `${number} / 4 browse`),
  );
  expect([press("Escape"), press(" "), press("x"), placeIn(deck)]).toStrictEqual([false, false, false, "1 / 4 browse"]);
});

test("[SLIDE-28] [DECK-30] a show passes over the skipped slides, ends, and is left from its end", async () => {
  const deck = await viewDeck({ html: FOUR, outline: SKIPPING });
  press("ArrowRight");
  const path = goes(deck, ["f", " ", "Backspace", "Enter", "End", "Home", "Shift+ ", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowRight", "End", "Shift+ ", "Shift+ArrowRight", "ArrowRight", "ArrowRight"]);

  expect(path).toStrictEqual(["2 show", "4 show", "2 show", "4 show", "4 show", "2 show", "2 show", "4 show", "4 show", "4 show", "4 show", "4 show", "2 show", "4 show", "4 show", "4 browse"].map((place) => place.replace(" ", " / 4 ")));
});

test("[DECK-30] past the last slide a show says that it ended", async () => {
  const deck = await viewDeck({ html: FOUR });
  const note = deck.element.querySelector<HTMLElement>(".note");
  const box = deck.element.querySelector<HTMLElement>(".box");
  goes(deck, ["f", "End"]);
  const before = [note?.hidden, box?.hidden];
  press("ArrowRight");

  expect(before).toStrictEqual([true, false]);
  expect([note?.hidden, box?.hidden, note?.textContent, deck.element.querySelector(".said")?.textContent]).toStrictEqual([false, true, "End of the show. Go on to leave it.", "End of the show"]);
  expect([buttonIn(deck, "Next").disabled, buttonIn(deck, "Previous").disabled]).toStrictEqual([false, false]);
  expect(goes(deck, ["Escape"])).toStrictEqual(["4 / 4 browse"]);
});

test("[DECK-30] a show of one slide can go back from its end", async () => {
  const deck = await viewDeck({ html: "<section></section>" });
  goes(deck, ["f", "ArrowRight"]);
  buttonIn(deck, "Previous").click();

  expect([placeIn(deck), deck.element.querySelector<HTMLElement>(".note")?.hidden, buttonIn(deck, "Previous").disabled]).toStrictEqual(["1 / 1 show", true, true]);
});

test("[DECK-28] [DECK-30] a show goes on when the deck changes, and stays at its end", async () => {
  const deck = await viewDeck({ html: FOUR });
  goes(deck, ["f", "ArrowRight"]);
  await deck.edit({ op: "delete", root: "outline", ids: ["s1"], force: true });
  const during = placeIn(deck);
  goes(deck, ["End", "ArrowRight"]);
  await deck.edit({ op: "delete", root: "outline", ids: ["s3"], force: true });

  expect(during).toBe("1 / 3 show");
  expect([placeIn(deck), deck.element.querySelector<HTMLElement>(".note")?.hidden]).toStrictEqual(["2 / 2 show", false]);
});

test.each([
  ["f", "Escape"],
  ["f", "f"],
])("[SLIDE-28] %s starts a show and %s leaves it at its slide", async (start, leave) => {
  const deck = await viewDeck({ html: FOUR });

  expect(goes(deck, ["ArrowRight", start, "ArrowRight", leave])).toStrictEqual(["2 / 4 browse", "2 / 4 show", "3 / 4 show", "3 / 4 browse"]);
});

test.each([{ ctrlKey: true }, { metaKey: true }])("[SLIDE-28] Enter with %j starts a show, and other keys with it are the browser's", async (held) => {
  const deck = await viewDeck({ html: FOUR });

  expect([press("ArrowRight", held), press("f", held), press("f", { altKey: true }), placeIn(deck)]).toStrictEqual([false, false, false, "1 / 4 browse"]);
  expect([press("Enter", held), placeIn(deck)]).toStrictEqual([true, "1 / 4 show"]);
  expect([press("Enter", held), placeIn(deck)]).toStrictEqual([false, "1 / 4 show"]);
});

test("[SLIDE-28] the buttons do what the keys do, and Enter and Space press the one they are on", async () => {
  const deck = await viewDeck({ html: FOUR });
  const places = ["Next", "Next", "Previous", "Present", "Next", "Leave"].map((name) => {
    buttonIn(deck, name).click();
    return placeIn(deck);
  });
  buttonIn(deck, "Present").click();
  buttonIn(deck, "Next").focus();

  expect(places).toStrictEqual(["2 / 4 browse", "3 / 4 browse", "2 / 4 browse", "2 / 4 show", "3 / 4 show", "3 / 4 browse"]);
  expect([press("Enter"), press(" "), placeIn(deck)]).toStrictEqual([false, false, "3 / 4 show"]);
  expect([press("ArrowRight"), placeIn(deck)]).toStrictEqual([true, "4 / 4 show"]);
});

test("[SLIDE-28] a button that leads nowhere is off", async () => {
  const deck = await viewDeck({ html: FOUR });
  const offAt = (key: string): boolean[] => {
    press(key);
    return ["Previous", "Next", "Present"].map((name) => buttonIn(deck, name).disabled);
  };

  expect([offAt("Home"), offAt("ArrowRight"), offAt("End"), offAt("f")]).toStrictEqual([
    [true, false, false],
    [false, false, false],
    [false, true, false],
    [false, false, false],
  ]);
});

const clickOn = (element: Element): boolean => !element.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, cancelable: true }));

test("[SLIDE-28] a click on the slide goes on in a show, and nowhere else", async () => {
  const deck = await viewDeck({ html: FOUR });
  clickOn(sectionIn(deck));
  const before = placeIn(deck);
  press("f");
  clickOn(sectionIn(deck));

  expect([before, placeIn(deck)]).toStrictEqual(["1 / 4 browse", "2 / 4 show"]);
});

test("[DECK-26] a link of a slide is opened by the host, and a video with buttons has its own clicks", async () => {
  const deck = await viewDeck({ html: '<section><p><a href="https://example.test/">go</a></p><video src="file:dusk"></video><video src="file:dusk" start="auto"></video></section><section></section>' });
  press("f");
  const clicked = [...sectionIn(deck).querySelectorAll("a, video")].map((one) => [clickOn(one), placeIn(deck)]);
  await deck.pass();

  expect(clicked).toStrictEqual([[true, "1 / 2 show"], [false, "1 / 2 show"], [false, "2 / 2 show"]]);
  expect(deck.links).toStrictEqual(["https://example.test/"]);
});

test("[SLIDE-28] a pointer that rests in a show is hidden, and one that moves is not", async () => {
  const deck = await viewDeck({ html: FOUR });
  const screen = deck.element.querySelector<HTMLElement>(".screen");
  const idleAfter = (ms: number): string | undefined => {
    deck.timers.advance(ms);
    return screen?.dataset.idle;
  };
  const move = (): boolean | undefined => screen?.dispatchEvent(new Event("pointermove"));
  const atRest = idleAfter(5000);
  press("f");
  const [early, late] = [idleAfter(1999), idleAfter(1)];
  move();
  const moved = [screen?.dataset.idle, idleAfter(1999)];
  move();
  const again = [idleAfter(1999), idleAfter(1)];
  press("Escape");
  press("f");
  deck.timers.advance(1000);
  press("Escape");

  expect([atRest, early, late, moved, again]).toStrictEqual([undefined, undefined, "true", [undefined, undefined], [undefined, "true"]]);
  expect([screen?.dataset.idle, move(), idleAfter(5000)]).toStrictEqual([undefined, true, undefined]);
});

const fill = (element: Element | null): void => {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
  document.dispatchEvent(new Event("fullscreenchange"));
};

/** A browser with a screen to fill, and what it was asked for it. */
const fullScreen = (): unknown[] => {
  const asked: unknown[] = [];
  fill(null);
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
  Object.assign(document.documentElement, { requestFullscreen: (options: unknown) => { asked.push(options); fill(document.documentElement); return Promise.resolve(); } });
  Object.assign(document, { exitFullscreen: () => { asked.push("exit"); fill(null); return Promise.resolve(); } });
  return asked;
};

test("[SLIDE-28] [PAGES-23] a show fills the screen until it is left, also by the browser's own means", async () => {
  const asked = fullScreen();
  const deck = await viewDeck({ html: FOUR });
  const places = goes(deck, ["f", "ArrowRight", "Escape", "f"]);
  fill(null);

  expect(places).toStrictEqual(["1 / 4 show", "2 / 4 show", "2 / 4 browse", "2 / 4 show"]);
  expect(placeIn(deck)).toBe("2 / 4 browse");
  expect(asked).toStrictEqual([{ navigationUI: "hide" }, "exit", { navigationUI: "hide" }]);
});

test("[PAGES-23] without a screen to fill, a show fills the view", async () => {
  const asked = fullScreen();
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: false });
  const deck = await viewDeck({ html: FOUR });

  expect(goes(deck, ["f"])).toStrictEqual(["1 / 4 show"]);
  expect(asked).toStrictEqual([]);
});

test("[SLIDE-28] the stage has the keys from the start, and again when a show starts", async () => {
  const deck = await viewDeck({ html: FOUR });
  const box = deck.element.querySelector(".box");
  const first = document.activeElement;
  buttonIn(deck, "Slide 3").click();
  buttonIn(deck, "Slide 3").focus();
  press("f");

  expect([first, document.activeElement]).toStrictEqual([box, box]);
  expect(deck.element.querySelector<HTMLElement>(".strip")?.inert).toBe(true);
  press("Escape");
  expect(deck.element.querySelector<HTMLElement>(".strip")?.inert).toBe(false);
});
