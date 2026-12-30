import { expect, test } from "vitest";
import { inside } from "../support/opened-view.ts";
import { BOXES, click, clip, editDeck, elementIn, savedBy } from "../support/slides-edit.ts";
import { press, sectionIn } from "../support/slides-view.ts";

test("[DECK-70] a cut that carries no clipboard is left to the browser, and deletes nothing", async () => {
  const deck = await editDeck(BOXES);
  click(deck, { on: elementIn(deck, "A") });
  const left = inside(deck.element, ".box").dispatchEvent(Object.assign(new Event("cut", { bubbles: true, cancelable: true }), { clipboardData: null }));
  await deck.pass();

  expect([left, sectionIn(deck).textContent, savedBy(deck)]).toStrictEqual([true, "AB", 0]);
});

test("[DECK-70] what is pasted while the slide is only shown is not pasted", async () => {
  const [deck, clipboard] = [await editDeck(BOXES), new Map<string, string>()];
  click(deck, { on: elementIn(deck, "A") });
  clip(deck, { type: "copy", clipboard });
  press("f");
  const taken = clip(deck, { type: "paste", clipboard });
  await deck.pass();

  expect([taken, sectionIn(deck).textContent, savedBy(deck)]).toStrictEqual([false, "AB", 0]);
});
