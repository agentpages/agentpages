import { expect, test } from "vitest";
import { boxed, click, editDeck, elementIn, lookOf, wordsIn } from "../support/slides-edit.ts";
import { press, sectionIn, type ViewedDeck } from "../support/slides-view.ts";

const FIVE = ["A", "B", "X", "C", "D"].map((words, at) => boxed(words, `left:${String(100 + at * 300)}px;top:200px`)).join("");

/** Groups elements by their words, and says the order of what is on the slide then. */
const grouped = async (words: string[]): Promise<string[]> => {
  const deck = await editDeck(`<section>${FIVE}</section>`);
  words.forEach((one, at) => { click(deck, { on: elementIn(deck, one), shiftKey: at > 0 }); });
  press("g", { ctrlKey: true });
  return wordsIn(sectionIn(deck));
};

test("[DECK-66] a group of pinned elements is painted where the last of them was", async () => {
  expect([await grouped(["A", "B"]), await grouped(["A", "B", "C"])]).toStrictEqual([["AB", "X", "C", "D"], ["X", "ABC", "D"]]);
});

const groupInFlow = (deck: ViewedDeck): void => {
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "B"), shiftKey: true });
  press("g", { metaKey: true });
};

test("[DECK-66] elements that flow and take no share of the row are grouped in a group that takes none", async () => {
  const deck = await editDeck('<section><div style="display:flex"><div><p>A</p></div><div><p>B</p></div></div></section>');
  groupInFlow(deck);

  expect(lookOf(deck, "AB")).toStrictEqual({ display: "flex" });
});
