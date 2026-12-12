import { expect, test } from "vitest";
import { faultsOf, HAN, NO_FAULTS, played, seedsOf, turnOf } from "../support/play.ts";
import { changeTab, changeTabAsAgent, CHIP_ACTS, chipAsAgent, onceOpen } from "../support/chip-acts.ts";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, redo } from "../support/play-people.ts";
import { removeBlocks, RICH_ACTS, shapeAsAgent } from "../support/rich-acts.ts";

const turn = turnOf({
  agent: [chipAsAgent, chipAsAgent, actAsAgent, shapeAsAgent, shapeAsAgent, deleteDoc, restoreDoc, changeTabAsAgent, changeTabAsAgent],
  people: [...[...CHIP_ACTS, ...CHIP_ACTS, ...ACTS.slice(0, -1), ...RICH_ACTS, removeBlocks, redo].map(onceOpen), ...ACTS.slice(-1), changeTab, changeTab],
  often: 0.15,
});

const PLAYS = seedsOf(Array.from({ length: 30 }, (_each, seed) => seed * 7_368_787 + 5));

test.each(PLAYS)("[PROSE-19] [PROSE-43] [PROSE-44] three people and an agent who write, change and remove chips in two tabs, with every act there is, lose and double nothing (play %i)", async (seed) => {
  expect(await faultsOf(await played({ seed, people: 3, turn, alphabet: HAN, hasTabs: true }))).toStrictEqual(NO_FAULTS);
});
