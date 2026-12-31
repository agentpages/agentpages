import { expect, test } from "vitest";
import { drag, editDeck, elementIn, lookOf } from "../support/slides-edit.ts";

test("[DECK-62] an element whose right side is auto keeps its width when it is dragged: only its left is written", async () => {
  const deck = await editDeck('<section><h1 style="position:absolute;left:200px;top:200px;right:auto">A</h1></section>');
  drag(deck, { on: elementIn(deck, "A"), path: [{ x: 300, y: 300 }, { x: 400, y: 300 }], altKey: true });

  expect(lookOf(deck, "A")).toStrictEqual({ position: "absolute", left: "300px", top: "200px", right: "auto" });
});
