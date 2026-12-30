import { TOOL_SCHEMAS } from "@agentpages/protocol";
import { expect, test } from "vitest";
import { editDeck, saidIn, toolIn } from "../support/slides-edit.ts";
import type { ViewedDeck } from "../support/slides-view.ts";
import { call, PAGE, resultOf } from "../support/store.ts";

/** What an agent reads of a deck in the Store. */
const readOf = async (deck: ViewedDeck, view: object): Promise<string> => resultOf(TOOL_SCHEMAS.deck_read.result, await call(deck.target, ["deck_read", { pageId: PAGE, view }])).text;

/** Each slide in the Store as HTML, without ids. */
const storedSlides = async (deck: ViewedDeck): Promise<string[]> => {
  await deck.pass();
  const ids = [...(await readOf(deck, { kind: "outline" })).matchAll(/^@(?<id>\S+) [0-9a-f]{8} /gmu)].map(({ groups }) => groups?.id ?? "");
  const slides = await Promise.all(ids.map((id) => readOf(deck, { kind: "slide", id })));
  return slides.map((text) => text.slice(text.indexOf("<")).replaceAll(/ id="[^"]*"/gu, "").replaceAll(/\s*\n\s*/gu, ""));
};

test("[DECK-71] slides added to an empty deck are saved at its end, without a look of their own", async () => {
  const deck = await editDeck("");
  toolIn(deck, "Add a slide").click();
  toolIn(deck, "Add a slide").click();

  expect(await storedSlides(deck)).toStrictEqual(["<section></section>", "<section></section>"]);
});

test("[DECK-71] a copy of a slide is saved with its look, its elements and its notes, and a copy of one without them has none", async () => {
  const deck = await editDeck('<section style="background:#fef3c7"><h1>One</h1><aside>Say it.</aside></section><section></section>');
  toolIn(deck, "Duplicate the slide").click();
  toolIn(deck, "Delete the slide").click();
  toolIn(deck, "Duplicate the slide").click();

  expect([await storedSlides(deck), saidIn(deck)]).toStrictEqual([
    ['<section style="background:#fef3c7"><h1>One</h1><aside><p>Say it.</p></aside></section>', "<section></section>", "<section></section>"],
    "Slide duplicated. Slide 3 of 3",
  ]);
});
