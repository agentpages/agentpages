import { expect, test } from "vitest";
import { asAgent, seeded, together } from "../support/doc-company.ts";
import { press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import { actAsAgent, deleteDoc, restoreDoc, revisionsOf } from "../support/play-agent.ts";
import { ACTS, moveBlock, redo } from "../support/play-people.ts";
import { EMOJI, faultsOf, lettersIn, lostIn, NO_FAULTS, pageOf, type Play, played, seedsOf, storedIn, turnOf, typedIn } from "../support/play.ts";

const turnOfTwo = turnOf({ agent: [actAsAgent], people: ACTS, often: 0.1 });

const SEEDS = seedsOf(Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3));

test.each(SEEDS)("[DOC-56] [LIVE-3] two people and an agent write one document over a bad network, and everyone has all of it (play %i)", async (seed) => {
  const play = await played({ seed, viewers: [0, 1], turn: turnOfTwo });
  const { people, reported } = play.doc;
  const [pages, stored] = [people.map(pageOf), [...new Set(typedIn(await storedIn(play)))].toSorted()];

  expect(pages[0]).toStrictEqual(pages[1]);
  expect(people.map((person) => [...lettersIn(person)].toSorted())).toStrictEqual([stored, stored]);
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(reported).toStrictEqual([]);
});

const turnOfThree = turnOf({ agent: [actAsAgent, actAsAgent, deleteDoc, restoreDoc], people: [...ACTS.filter((act) => act !== moveBlock), redo], often: 0.08 });

const THREE = { viewers: [0, 1, 2], turn: turnOfThree };

const PLAYS_OF_THREE = seedsOf([19_728_989_469, ...Array.from({ length: 20 }, (_each, seed) => seed * 104_729 + 11)]);

test.each(PLAYS_OF_THREE)("[PROSE-19] [LIVE-9] three people who type, split, join, undo and redo while an agent edits, deletes and restores, lose and double no letter (play %i)", async (seed) => {
  expect(await faultsOf(await played({ ...THREE, seed }))).toStrictEqual(NO_FAULTS);
});

const FEW = seedsOf(Array.from({ length: 8 }, (_each, seed) => seed * 15_485_863 + 7));

test.each(FEW)("[LIVE-16] [PROSE-19] a person who writes in two tabs beside another person loses and doubles no letter (play %i)", async (seed) => {
  expect(await faultsOf(await played({ ...THREE, seed, viewers: [0, 0, 1] }))).toStrictEqual(NO_FAULTS);
});

/** One person is cut off from the start. When they are back the Store no longer has the commits they missed. */
const turnCutOff = async (play: Play, at: number): Promise<void> => {
  const [person] = play.doc.people;
  if (person !== undefined) person.way = at < 200 ? "down" : "behind";
  await turnOfThree(play);
  if (at % 20 === 0) await play.doc.pass(60_000);
};

test.each(FEW)("[REL-16] [REL-18] a person who writes offline for long, while others go on, loses and doubles no letter (play %i)", async (seed) => {
  expect(await faultsOf(await played({ ...THREE, seed, turns: 220, turn: turnCutOff }))).toStrictEqual(NO_FAULTS);
});

/** The document saves more often than in other plays, so that it passes checkpoints. */
const turnOfMany = async (play: Play): Promise<void> => {
  await turnOfThree(play);
  play.doc.people.forEach(({ opened }) => { opened.flush(); });
};

test.each(FEW.slice(0, 2))("[LIVE-3] [LIVE-10] people who write through hundreds of revisions lose and double no letter (play %i)", async (seed) => {
  const play = await played({ ...THREE, seed, turns: 900, turn: turnOfMany });

  expect(await faultsOf(play)).toStrictEqual(NO_FAULTS);
  expect((await revisionsOf(play))[0]?.revision).toBeGreaterThan(256);
}, 60_000);

test.each(FEW)("[PROSE-19] three people who write emoji lose, double and break none (play %i)", async (seed) => {
  expect(await faultsOf(await played({ ...THREE, seed, alphabet: EMOJI }))).toStrictEqual(NO_FAULTS);
});

test("[PROSE-19] [LIVE-3] two people who remove one word at once and both undo see it once", async () => {
  const doc = await together({ viewers: [0, 1], random: seeded(7) });
  await asAgent(doc, docEdit(700, { op: "insert", at: { root: true }, side: "end", content: { text: "one two" } }));
  await doc.rest();
  doc.people.forEach(({ opened: { view } }) => { view.dispatch(view.state.tr.delete(5, 8)); });
  await doc.rest();
  const removed = doc.people.map(pageOf);
  doc.people.forEach(({ opened }) => { press(opened, "Ctrl-z"); });
  await doc.rest();

  expect([removed, doc.people.map(pageOf)]).toStrictEqual([[["one "], ["one "]], [["one two"], ["one two"]]]);
});
