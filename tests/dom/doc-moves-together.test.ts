import { faultsOf, HAN, NO_FAULTS, type Play, played, seedsOf, turnOf } from "../support/play.ts";
import { expect, test } from "vitest";
import { counting, LARGE, MOVE_ACTS } from "../support/move-acts.ts";
import { actAsAgent } from "../support/play-agent.ts";
import { ACTS } from "../support/play-people.ts";
import { inTurn } from "../support/store.ts";

const moving = turnOf({ agent: [actAsAgent], people: [...MOVE_ACTS, ...ACTS], often: 0.05 });

/** Knows from the first turn on what the document began with. */
const turn = async (play: Play, at: number): Promise<void> => {
  if (at === 0) counting(play);
  await moving(play);
};

/** Large changes wait in line as many saves, and each takes a while. */
const allSaved = async ({ doc }: Play): Promise<void> => {
  await inTurn(Array.from({ length: 8 }), doc.rest);
};

/** Plays that once lost or doubled letters, or had a save refused. */
const ONCE_WRONG = [15, 18, 22, 30, 46, 73, 76, 78, 97, 121, 146, 185, 190, 253, 256, 275, 287, 963].map((seed) => 3_000_000 + seed);

const SEEDS = seedsOf([...ONCE_WRONG, ...Array.from({ length: 12 }, (_each, seed) => seed * 104_729 + 11)]);

test.each(SEEDS)("[LIVE-18] [PROSE-19] [PROSE-46] people who move more than the Store takes at once, undo it and do it again while others type lose and double no letter (play %i)", async (seed) => {
  const play = await played({ seed, viewers: [0, 1], turn, start: LARGE, alphabet: HAN, maxUpdateBytes: 5000 });
  await allSaved(play);
  expect(await faultsOf(play)).toStrictEqual(NO_FAULTS);
}, 60_000);
