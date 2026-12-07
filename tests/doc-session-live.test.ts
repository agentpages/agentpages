import { expect, test } from "vitest";
import type { Step } from "./support/doc-acts.ts";
import { type Play, stepsFrom, wrongIn } from "./support/doc-scene.ts";
import { inTurn } from "./support/store.ts";

const SEEDS = Array.from({ length: 40 }, (_, at) => at + 1);

test.each([1, 2])("whatever people and an agent do to a page, all end up with the same one, and with all that the others did not change (%i people)", { timeout: 120_000 }, async (people) => {
  const wrong = await inTurn(SEEDS, async (seed) => [seed, await wrongIn({ seed, people, steps: stepsFrom(seed, 30) })] as const);

  expect(wrong.filter(([, found]) => found.length > 0)).toStrictEqual([]);
});

/** Plays in which a session once went wrong. */
const FOUND: Record<string, { seed: number; people: number; steps: Step[] }> = {
  "a second undo after a wipe": {
    seed: 11_610,
    people: 2,
    steps: [
      ["pastemany", 893, 219, 103, 195], ["agent", 228, 322, 985, 597], ["delrange", 395, 854, 28, 165], ["wait", 634, 921, 445, 673],
      ["agent", 614, 331, 377, 859], ["split", 604, 466, 224, 81], ["outdent", 452, 618, 72, 641], ["selall", 515, 408, 331, 49],
      ["arrive", 198, 386, 335, 212], ["undo", 394, 417, 11, 227], ["undo", 288, 784, 40, 165], ["arrive", 1, 1, 1, 1],
    ],
  },
  "an undo after a lapse": {
    seed: 21_241,
    people: 1,
    steps: [
      ["split", 37, 593, 230, 815], ["type", 802, 667, 626, 672], ["resync", 376, 959, 686, 526], ["delblock", 336, 98, 252, 209],
      ["delblock", 432, 810, 716, 789], ["move", 704, 49, 610, 393], ["agent", 977, 457, 367, 474], ["resync", 748, 960, 551, 786],
      ["resync", 532, 376, 934, 382], ["long", 985, 575, 372, 584], ["undo", 58, 533, 20, 773], ["arrive", 1, 1, 1, 0],
    ],
  },
  "an undo of a copy": {
    seed: 29,
    people: 1,
    steps: [
      ["delblock", 150, 313, 249, 387], ["dup", 358, 322, 247, 35], ["agent", 4, 611, 739, 964], ["wait", 274, 572, 99, 284],
      ["join", 313, 625, 312, 881], ["type", 747, 430, 205, 164], ["agent", 224, 250, 638, 588], ["split", 736, 551, 472, 454],
      ["arrive", 283, 788, 860, 385], ["undo", 444, 893, 261, 449], ["undo", 237, 539, 651, 169], ["arrive", 1, 1, 1, 0],
    ],
  },
  "an undo of another's text": {
    seed: 10_333,
    people: 2,
    steps: [
      ["agent", 435, 223, 609, 69], ["agent", 710, 608, 553, 92], ["type", 43, 800, 307, 514], ["join", 221, 209, 312, 856],
      ["agent", 320, 530, 128, 312], ["type", 503, 533, 314, 432], ["selall", 346, 404, 937, 996], ["wait", 44, 896, 99, 407],
      ["arrive", 61, 59, 627, 380], ["agent", 25, 757, 632, 293], ["undo", 587, 784, 432, 748], ["undo", 973, 763, 248, 422], ["arrive", 1, 1, 1, 0],
    ],
  },
};

test.each(Object.entries<Play>(FOUND))("nothing goes wrong in %s", async (_what, play) => {
  expect(await wrongIn(play)).toStrictEqual([]);
});
