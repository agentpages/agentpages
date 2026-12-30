import { expect, test } from "vitest";
import { click, editDeck, elementIn, layAt, shownOver } from "../support/slides-edit.ts";

test("[DECK-25] what is selected is outlined where it is laid out once something on the slide has loaded", async () => {
  const deck = await editDeck("<section><div><p>A</p></div><div><p>B</p></div></section>");
  layAt(deck, ["A", { left: 100, top: 100, width: 200, height: 100 }]);
  click(deck, { on: elementIn(deck, "A") });
  const before = shownOver(deck, "outline");
  layAt(deck, ["A", { left: 300, top: 100, width: 200, height: 100 }]);
  elementIn(deck, "B").dispatchEvent(new Event("load"));

  expect([before, shownOver(deck, "outline")]).toStrictEqual([["50 50 100 50 0"], ["150 50 100 50 0"]]);
});
