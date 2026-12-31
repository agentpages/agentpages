import { expect, onTestFinished, test } from "vitest";
import { inside } from "../support/opened-view.ts";
import { editDeck, editTogether, pointInWindow, saidIn, savedBy, toolIn } from "../support/slides-edit.ts";
import { buttonIn, placeIn, press, stripOf, type ViewedDeck } from "../support/slides-view.ts";
import { drawFrame } from "../support/worked-in.ts";

const THREE = "<section><h1>One</h1></section><section><h1>Two</h1></section><section><h1>Three</h1></section>";

const COMMIT = "agentpages/state/commit";

/** What goes wrong in the window until the test ends. */
const faultsSeen = (): unknown[] => {
  const faults: unknown[] = [];
  const seen = ({ error }: ErrorEvent): void => { faults.push(error); };
  window.addEventListener("error", seen);
  onTestFinished(() => { window.removeEventListener("error", seen); });
  return faults;
};

const slideButton = ({ element }: ViewedDeck, at: number): HTMLButtonElement => {
  const button = element.querySelectorAll<HTMLButtonElement>(".strip li button")[at];
  if (button === undefined) throw new Error("There is no such slide.");
  return button;
};

const focusSlide = (deck: ViewedDeck, at: number): void => {
  slideButton(deck, at).focus();
  slideButton(deck, at).click();
};

/** Presses keys, and says of each whether the view took it. */
const pressed = (keys: [string, KeyboardEventInit?][]): boolean[] => keys.map(([key, held]) => press(key, held));

const STRIP_KEYS: [string, KeyboardEventInit?][] = [["Delete"], ["d", { metaKey: true }], ["ArrowDown", { altKey: true }]];

test("[DECK-71] the keys of the strip are taken on a slide, and no other key is", async () => {
  const deck = await editDeck(THREE);
  focusSlide(deck, 0);
  const taken = pressed([["x"], ["ArrowDown", { altKey: true }]]);
  const moved = saidIn(deck);
  taken.push(...pressed([["d", { ctrlKey: true }], ["Backspace"]]));

  expect([taken, moved, stripOf(deck)]).toStrictEqual([[false, true, true, true], "Slide moved. Slide 2 of 3: One", ["Slide 1 of 3: Two", "Slide 2 of 3: One", "Slide 3 of 3: Three"]]);
});

test("[DECK-71] the keys of the strip do nothing on its buttons", async () => {
  const deck = await editDeck(THREE);
  toolIn(deck, "Add a slide").focus();

  expect([pressed(STRIP_KEYS), stripOf(deck).length, inside(deck.element, ".strip .tools").getAttribute("aria-label")]).toStrictEqual([[false, false, false], 3, "Slide"]);
});

test("[DECK-71] a slide that is deleted from elsewhere leaves the focus where it is", async () => {
  const deck = await editDeck(THREE);
  const box = inside(deck.element, ".box");
  box.focus();
  toolIn(deck, "Delete the slide").click();

  expect([document.activeElement === box, saidIn(deck)]).toStrictEqual([true, "Slide deleted. Slide 1 of 2: Two"]);
});

test("[DECK-71] a slide that is shown again says so, and the last one that is deleted leaves nothing to name", async () => {
  const deck = await editDeck("<section><h1>One</h1></section>");
  const before = toolIn(deck, "Skip the slide in a show").getAttribute("aria-pressed");
  toolIn(deck, "Skip the slide in a show").click();
  toolIn(deck, "Skip the slide in a show").click();
  const shown = saidIn(deck);
  toolIn(deck, "Delete the slide").click();

  expect([before, shown, saidIn(deck)]).toStrictEqual(["false", "Shown again. Slide 1 of 1: One", "Slide deleted. "]);
});

test("[DECK-71] a deck that is shown to its end has no slide to change in the strip", async () => {
  const deck = await editDeck("<section><h1>One</h1></section>");
  buttonIn(deck, "Present").click();
  press("ArrowRight");

  expect([placeIn(deck), ["Duplicate the slide", "Delete the slide"].map((name) => toolIn(deck, name).disabled)]).toStrictEqual(["1 / 1 show", [true, true]]);
});

test("[DECK-69] a deck that can no longer be changed keeps its slides in the strip, whatever the keys and the pointer do", async () => {
  const deck = await editDeck(THREE);
  deck.denied.set(COMMIT, "Forbidden");
  toolIn(deck, "Skip the slide in a show").click();
  await deck.pass();
  const saved = savedBy(deck);
  focusSlide(deck, 0);
  const taken = pressed(STRIP_KEYS);
  pointInWindow("pointerdown", { on: slideButton(deck, 0), at: { x: 100, y: 45 } });
  pointInWindow("pointermove", { on: inside(deck.element, ".strip"), at: { x: 100, y: 280 } });
  pointInWindow("pointerup", { on: inside(deck.element, ".strip"), at: { x: 0, y: 0 } });

  expect([taken, stripOf(deck), inside(deck.element, ".strip .tools").hidden, savedBy(deck) - saved]).toStrictEqual([
    [false, false, false],
    ["Slide 1 of 3: One", "Slide 2 of 3: Two", "Slide 3 of 3: Three"],
    true,
    0,
  ]);
});

test("[DECK-68] a slide that is let go beside one that another deleted meanwhile stays where it is", async () => {
  const { ann, ben, meet } = await editTogether(THREE);
  const faults = faultsSeen();
  inside(ann.element, ".strip ol").style.flexDirection = "column";
  pointInWindow("pointerdown", { on: slideButton(ann, 0), at: { x: 100, y: 45 } });
  pointInWindow("pointermove", { on: inside(ann.element, ".strip"), at: { x: 100, y: 280 } });
  drawFrame();
  slideButton(ben, 2).click();
  toolIn(ben, "Delete the slide").click();
  await meet();
  pointInWindow("pointerup", { on: inside(ann.element, ".strip"), at: { x: 0, y: 0 } });

  expect([stripOf(ann), faults]).toStrictEqual([["Slide 1 of 2: One", "Slide 2 of 2: Two"], []]);
});
