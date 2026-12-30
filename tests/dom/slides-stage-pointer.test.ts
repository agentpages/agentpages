import { expect, test } from "vitest";
import { inside } from "../support/opened-view.ts";
import { BOXES, click, drag, editDeck, elementIn, handleIn, letGo, placeOf, point, pull, saidIn, savedBy, shownOver } from "../support/slides-edit.ts";
import { sectionIn, type ViewedDeck } from "../support/slides-view.ts";

const cursorIn = ({ element }: ViewedDeck): string => inside(element, ".box").style.cursor;

test("[DECK-64] [DECK-65] while a person drags, the pointer shows what the drag does, and after it nothing", async () => {
  const deck = await editDeck(BOXES);
  const during = (on: () => Element): string => {
    pull(deck, { on: on(), path: [{ x: 300, y: 300 }, { x: 330, y: 330 }] });
    const cursor = cursorIn(deck);
    letGo(deck);
    return cursor;
  };
  const framing = during(() => sectionIn(deck));
  const moving = during(() => elementIn(deck, "A"));
  const turning = during(() => handleIn(deck, "turn"));
  const resizing = during(() => handleIn(deck, "e"));

  expect([framing, moving, turning, resizing, cursorIn(deck)]).toStrictEqual(["default", "move", "grabbing", "ew-resize", ""]);
});

test("[DECK-65] a handle does nothing for another button than the first", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  drag(deck, { on: handleIn(deck, "turn"), path: [{ x: 350, y: 500 }, { x: 150, y: 300 }], button: 2 });
  drag(deck, { on: handleIn(deck, "e"), path: [{ x: 500, y: 500 }, { x: 600, y: 500 }], button: 2 });
  await deck.pass();

  expect([placeOf(deck, "A"), savedBy(deck)]).toStrictEqual(["200 200 300 200", 0]);
});

test("[DECK-61] ⌘ or Ctrl on what is no link selects it, and opens nothing", async () => {
  const deck = await editDeck(BOXES);
  const words = inside(elementIn(deck, "B"), "[data-element]");
  click(deck, { on: words });
  click(deck, { on: words, ctrlKey: true });
  await deck.pass();

  expect([saidIn(deck), deck.links]).toStrictEqual(["Text: B, 1 of 1", []]);
});

test("[DECK-64] what is dragged by the first of several selected is still first, and its place is said", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "B"), shiftKey: true });
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 0, y: 0 }, { x: 40, y: 20 }], altKey: true });

  expect(saidIn(deck)).toBe("At 240, 220, 300 by 200");
});

test("[DECK-67] what is selected stays so while the pointer is pressed on nothing, as that may draw a frame", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  point("pointerdown", { on: sectionIn(deck), at: { x: 1000, y: 900 } });
  const held = shownOver(deck, "outline");
  letGo(deck);

  expect([held, shownOver(deck, "outline")]).toStrictEqual([["100 100 150 100 0"], []]);
});
