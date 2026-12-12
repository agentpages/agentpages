import { expect, test } from "vitest";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, moveBlock, redo } from "../support/play-people.ts";
import { faultsOf, HAN, NO_FAULTS, played, seedsOf, turnOf } from "../support/play.ts";
import { removeBlocks, RICH_ACTS, shapeAsAgent } from "../support/rich-acts.ts";

const turn = turnOf({
  agent: [actAsAgent, shapeAsAgent, shapeAsAgent, shapeAsAgent, deleteDoc, restoreDoc],
  people: [...ACTS.filter((act) => act !== moveBlock), redo, ...RICH_ACTS, removeBlocks],
  often: 0.15,
});

const PLAYS = seedsOf(Array.from({ length: 20 }, (_each, seed) => seed * 15_485_863 + 7));

test.each(PLAYS)("[PROSE-33] [PROSE-19] [DOC-76] three people who style, move, remove and insert blocks while an agent moves, splits, joins and sets them, lose and double no letter (play %i)", async (seed) => {
  expect(await faultsOf(await played({ seed, people: 3, turn }))).toStrictEqual(NO_FAULTS);
});

test.each(PLAYS)("[PROSE-33] [PROSE-19] [DOC-76] the same three people, when every letter they type is one place of the text, lose and double none (play %i)", async (seed) => {
  expect(await faultsOf(await played({ seed, people: 3, turn, alphabet: HAN }))).toStrictEqual(NO_FAULTS);
});
