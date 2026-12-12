import { expect, test } from "vitest";
import { decks, refused } from "./support/deck-html.js";

test.for([...decks])("[DECK-3] the deck %s is read", ([, html]) => {
  expect(refused(html)).toEqual([]);
});
