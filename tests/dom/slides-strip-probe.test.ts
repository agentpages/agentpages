import { expect, test } from "vitest";
import { boxed, click, editDeck, elementIn, wordsIn } from "../support/slides-edit.ts";
import { press, sectionIn } from "../support/slides-view.ts";

test("probe", async () => {
  const deck = await editDeck(`<section>${boxed("A", "left:200px;top:200px")}${boxed("B", "left:800px;top:240px")}${boxed("X", "left:500px;top:640px")}${boxed("C", "left:100px;top:640px")}${boxed("D", "left:900px;top:640px")}</section>`);
  click(deck, { on: elementIn(deck, "A") });
  click(deck, { on: elementIn(deck, "B"), shiftKey: true });
  press("g", { ctrlKey: true });
  await deck.pass();
  console.log("ORDER", wordsIn(sectionIn(deck)));
  expect(1).toBe(1);
});
