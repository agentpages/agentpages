import { expect, test } from "vitest";
import { type Play, playOf, wrongIn } from "./support/deck-play.ts";
import { DECK_STAGE, SLIDE_STAGE } from "./support/deck-stages.ts";

const NOTHING = { different: [], doubled: [], hidden: [], lost: [], rings: [], refused: [] };

/** In the first two, people put things into each other. */
const SEEDS = [942_578, 1_256_765, 7919, 15_838];

const enough = <T>({ log, count }: Play<T>): boolean => log.length > 20 && count > 60;

test.each(SEEDS)("[DECK-10] [DECK-11] [DECK-12] [DECK-13] [DECK-14] [DECK-16] three people and an agent who move, restyle, regroup, delete, undo and restore on a bad network lose, double and see nothing differently on a slide (play %i)", async (seed) => {
  const play = await playOf(SLIDE_STAGE, [seed, 150]);

  expect([await wrongIn(play), enough(play)]).toStrictEqual([NOTHING, true]);
});

test.each(SEEDS)("[DECK-10] [DECK-11] [DECK-12] [DECK-13] [DECK-16] [DECK-23] the same people lose, double and see nothing differently in the order and the theme of a deck (play %i)", async (seed) => {
  const play = await playOf(DECK_STAGE, [seed, 150]);

  expect([await wrongIn(play), enough(play)]).toStrictEqual([NOTHING, true]);
});
