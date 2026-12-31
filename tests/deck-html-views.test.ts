import { expect, test } from "vitest";
import { newDeck } from "./support/deck-tools.ts";

test("[DECK-42] finds words over the items of a list", async () => {
  const deck = await newDeck('<section id="s1"><ul id="l"><li>alpha</li><li>beta</li></ul></section>');

  await expect(deck.read({ kind: "search", text: "alpha beta" })).resolves.toBe('@s1 @l ul "alpha beta"');
});
