import { expect, test } from "vitest";
import { below, type Random, seeded } from "../support/random.ts";
import { slideEdit, wordsOf } from "../support/slides.ts";
import { FOUR, openStored, placeIn, press, stripOf, type ViewedDeck, viewDeck } from "../support/slides-view.ts";
import { inTurn } from "../support/store.ts";

const SEEDS = Array.from({ length: 12 }, (_each, seed) => seed * 7919 + 3);

const IDS = ["s1", "s2", "s3", "s4", "s5"];

const KEYS = ["ArrowRight", "ArrowLeft", "Home", "End", "f", "Escape", " "];

const colour = (random: Random): string => `#${String(100_000 + below(random, 900_000))}`;

const one = <T>(random: Random, items: readonly T[]): T => items[below(random, items.length)] ?? one(random, items);

const FAILING = ["agentpages/state/get", "agentpages/state/commits"];

/** What an agent, a reader and a bad connection do. An edit of a slide that is not there any more is refused, and changes nothing. */
const ACTS: ((deck: ViewedDeck, random: Random) => unknown)[] = [
  (deck, random) => deck.edit({ op: "set", root: "kinds", set: { "h1/color": colour(random) } }),
  (deck, random) => deck.commit(slideEdit(one(random, IDS), { ops: [{ op: "set", root: "slide", set: { background: colour(random) } }] })),
  (deck, random) => deck.commit(wordsOf(one(random, IDS), { contents: new Map([["n1", { words: [{ text: colour(random) }] }]]) }), slideEdit(one(random, IDS), { ops: [{ op: "set", root: "slide", set: { color: colour(random) } }] })),
  (deck, random) => deck.edit({ op: "move", root: "outline", ids: [one(random, IDS.slice(0, 2))], at: { side: random() < 0.5 ? "start" : "end" } }),
  (deck, random) => deck.edit({ op: "set", root: "outline", id: one(random, IDS.slice(0, 2)), set: { skipped: random() < 0.5 ? true : null } }),
  (deck, random) => deck.edit({ op: "insert", root: "outline", things: [{ kind: "section", set: { title: colour(random) } }], at: { side: "after", of: "s1" } }),
  (_deck, random) => press(one(random, KEYS)),
  (_deck, random) => press(one(random, KEYS)),
  (deck, random) => deck.refused.add(one(random, FAILING)),
  (deck) => { deck.refused.clear(); },
  (deck, random) => deck.pass(below(random, 3000)),
];

const drawnAs = (slide: Element | null): string => slide?.shadowRoot?.innerHTML ?? "none";

const shownIn = (deck: ViewedDeck): unknown => [stripOf(deck), [...deck.element.querySelectorAll(".slide")].map(drawnAs)];

const play = async (seed: number, turns = 40): Promise<ViewedDeck> => {
  const random = seeded(seed);
  const deck = await viewDeck({ html: FOUR });
  await inTurn(Array.from({ length: turns }), async () => { await one(random, ACTS)(deck, random); });
  deck.refused.clear();
  await deck.pass(5000);
  await deck.pass(5000);
  press("Escape");
  return deck;
};

test.each(SEEDS)("[DECK-28] [DECK-29] a view that lived through everything shows what one that is opened now shows (play %i)", async (seed) => {
  const deck = await play(seed);
  const number = Number(placeIn(deck).split(" ")[0]);
  const fresh = await openStored(deck);
  fresh.element.querySelectorAll<HTMLElement>(".strip button")[number - 1]?.click();

  expect(shownIn(deck)).toStrictEqual(shownIn(fresh));
});
