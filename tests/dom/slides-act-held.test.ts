import { expect, test } from "vitest";
import { editDeck, elementIn } from "../support/slides-edit.ts";

test("[DECK-62] the words of a slide that a person edits are not selected as they drag", async () => {
  const deck = await editDeck("<section><h1>A</h1></section>");

  expect(getComputedStyle(elementIn(deck, "A")).userSelect).toBe("none");
});
