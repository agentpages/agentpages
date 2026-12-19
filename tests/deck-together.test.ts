import { expect, test } from "vitest";
import { NOTHING, type Play, playOf, type Stage, wrongIn } from "./support/things-play.ts";
import { DECK_STAGE, SLIDE_STAGE } from "./support/deck-stages.ts";

/** In the first two, people put things into each other. */
const SEEDS = [942_578, 1_256_765, 7919, 15_838];

const enough = <T>({ log, count }: Play<T>): boolean => log.length > 20 && count > 60;

const played = async <T>(stage: Stage<T>, seed: number): Promise<unknown> => {
  const play = await playOf(stage, [seed, 150]);
  return { wrong: await wrongIn(play), isEnough: enough(play) };
};

test.each(SEEDS)("[THING-2] [THING-3] [THING-4] [THING-6] [THING-7] [THING-9] three people and an agent who move, restyle, regroup, delete, undo and restore on a bad network lose, double and see nothing differently on a slide (play %i)", async (seed) => {
  expect(await played(SLIDE_STAGE, seed)).toStrictEqual({ wrong: NOTHING, isEnough: true });
});

test.each(SEEDS)("[THING-2] [THING-3] [THING-4] [THING-6] [THING-9] [DECK-23] the same people lose, double and see nothing differently in the order and the theme of a deck (play %i)", async (seed) => {
  expect(await played(DECK_STAGE, seed)).toStrictEqual({ wrong: NOTHING, isEnough: true });
});
