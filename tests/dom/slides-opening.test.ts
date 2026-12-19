import { expect, test } from "vitest";
import { slideEdit } from "../support/slides.ts";
import { toolIn } from "../support/slides-edit.ts";
import { drawnIn, FOUR, placeIn, stripOf, type ViewedDeck, viewDeck } from "../support/slides-view.ts";

const GET = "agentpages/state/get";
const LIST = "agentpages/state/list";

const timesAsked = ({ asked }: ViewedDeck, method: string): number => asked.filter((one) => one === method).length;

test("[DECK-106] the first slide shows with all that it holds before the rest of the deck is there, and cannot be changed yet", async () => {
  const deck = await viewDeck({ html: `<section><h1>One</h1><ul><li>Two</li></ul><svg viewBox="0 0 1 1"><path d="M0 0"></path></svg></section>${FOUR}`, leaves: [LIST], access: "write" });
  const early = [drawnIn(deck), placeIn(deck), stripOf(deck)];
  toolIn(deck, "Duplicate the slide").click();
  await deck.pass();
  const changed = placeIn(deck);
  deck.answer();
  await deck.pass();

  expect(early).toStrictEqual(['<h1>One</h1><ul><li>Two</li></ul><svg viewBox="0 0 1 1"><path d="M0 0"></path></svg>', "1 / 5 browse", ["Slide 1 of 5: One", "Slide 2 of 5", "Slide 3 of 5", "Slide 4 of 5", "Slide 5 of 5"]]);
  expect([changed, placeIn(deck), stripOf(deck)]).toStrictEqual(["1 / 5 browse", "1 / 5 browse", ["Slide 1 of 5: One", "Slide 2 of 5: One", "Slide 3 of 5: Two b", "Slide 4 of 5: Three lines", "Slide 5 of 5"]]);
});

test("[DECK-106] a first slide that cannot be read shows with the rest of the deck", async () => {
  const deck = await viewDeck({ html: FOUR, refuses: [GET] });

  expect([placeIn(deck), drawnIn(deck)]).toStrictEqual(["1 / 4 browse", "<h1>One</h1>"]);
});

test("[LIVE-14] [DECK-28] a deck is read without a request for each document, and what is added to it without any", async () => {
  const deck = await viewDeck({ html: FOUR });
  const opened = [GET, LIST].map((method) => timesAsked(deck, method));
  await deck.commit(slideEdit("s9", { ops: [{ op: "insert", root: "elements", things: [{ id: "a", kind: "group" }], at: { side: "end" } }] }));
  await deck.pass();
  await deck.edit({ op: "insert", root: "outline", things: [{ id: "s9", kind: "slide" }], at: { side: "end" } });

  expect(opened).toStrictEqual([3, 4]);
  expect([timesAsked(deck, GET), placeIn(deck)]).toStrictEqual([3, "1 / 5 browse"]);
});
