import { expect, test } from "vitest";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, moveBlock, redo } from "../support/play-people.ts";
import { faultsOf, lettersIn, lostIn, NO_FAULTS, pageOf, played, seedsOf, storedIn, turnOf, typedIn } from "../support/play.ts";

const turnOfTwo = turnOf({ agent: [actAsAgent], people: ACTS, often: 0.1 });

const SEEDS = seedsOf(Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3));

test.each(SEEDS)("[DOC-56] [LIVE-3] two people and an agent write one document over a bad network, and everyone has all of it (play %i)", async (seed) => {
  const play = await played({ seed, people: 2, turn: turnOfTwo });
  const { people, reported } = play.doc;
  const [pages, stored] = [people.map(pageOf), [...new Set(typedIn(await storedIn(play)))].toSorted()];

  expect(pages[0]).toStrictEqual(pages[1]);
  expect(people.map((person) => [...lettersIn(person)].toSorted())).toStrictEqual([stored, stored]);
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(reported).toStrictEqual([]);
});

const turnOfThree = turnOf({ agent: [actAsAgent, actAsAgent, deleteDoc, restoreDoc], people: [...ACTS.filter((act) => act !== moveBlock), redo], often: 0.08 });

const PLAYS_OF_THREE = seedsOf([19_728_989_469, ...Array.from({ length: 20 }, (_each, seed) => seed * 104_729 + 11)]);

test.each(PLAYS_OF_THREE)("[PROSE-19] [LIVE-9] three people who type, split, join, undo and redo while an agent edits, deletes and restores, lose and double no letter (play %i)", async (seed) => {
  expect(await faultsOf(await played({ seed, people: 3, turn: turnOfThree }))).toStrictEqual(NO_FAULTS);
});
