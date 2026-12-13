import { expect, test } from "vitest";
import { asAgent, seeded, together, type Typist } from "../support/doc-company.ts";
import { page, press } from "../support/doc-editor.ts";
import { docEdit } from "../support/documents.ts";
import { actAsAgent, ACTS, type Cast, deleteDoc, lettersIn, lostIn, moveBlock, type Play, playOf, redo, restoreDoc, revisionsOf, turnOf, typedIn, wrongIn } from "../support/doc-play.ts";

const pageOf = ({ opened }: Typist): string[] => page(opened).map((line) => line.replaceAll("|", ""));

const storedIn = async ({ doc }: Play): Promise<string[]> => [...new Set(typedIn((await doc.stored())?.toJSON() ?? ""))].toSorted();

const TWO: Cast = { viewers: [0, 1], turns: 120, turn: turnOf({ agent: [actAsAgent], people: ACTS, often: 0.1 }) };

const SEEDS = Array.from({ length: 20 }, (_each, seed) => seed * 7919 + 3);

test.each(SEEDS)("[DOC-56] [LIVE-3] two people and an agent write one document over a bad network, and everyone has all of it (play %i)", async (seed) => {
  const play = await playOf(seed, TWO);
  const { people, reported } = play.doc;
  const [pages, stored] = [people.map(pageOf), await storedIn(play)];

  expect(pages[0]).toStrictEqual(pages[1]);
  expect(people.map((person) => [...lettersIn(person)].toSorted())).toStrictEqual([stored, stored]);
  expect(people.flatMap((person) => lostIn(play, person))).toStrictEqual([]);
  expect(reported).toStrictEqual([]);
});

const turnOfThree = turnOf({ agent: [actAsAgent, actAsAgent, deleteDoc, restoreDoc], people: [...ACTS.filter((act) => act !== moveBlock), redo], often: 0.08 });

const THREE: Cast = { viewers: [0, 1, 2], turns: 120, turn: turnOfThree };

const NOTHING = { lost: [], doubled: [], readOnly: 0, reported: [] };

const PLAYS_OF_THREE = [19_728_989_469, ...Array.from({ length: 20 }, (_each, seed) => seed * 104_729 + 11)];

test.each(PLAYS_OF_THREE)("[PROSE-19] [LIVE-9] three people who type, split, join, undo and redo while an agent edits, deletes and restores, lose and double no letter (play %i)", async (seed) => {
  expect(await wrongIn(await playOf(seed, THREE))).toStrictEqual(NOTHING);
});

const FEW = Array.from({ length: 8 }, (_each, seed) => seed * 15_485_863 + 7);

test.each(FEW)("[LIVE-16] [PROSE-19] a person who writes in two tabs beside another person loses and doubles no letter (play %i)", async (seed) => {
  expect(await wrongIn(await playOf(seed, { ...THREE, viewers: [0, 0, 1] }))).toStrictEqual(NOTHING);
});

/** One person is cut off from the start. When they are back the Store no longer has the commits they missed. */
const turnCutOff = async (play: Play, at: number): Promise<void> => {
  const [person] = play.doc.people;
  if (person !== undefined) person.way = at < 200 ? "down" : "behind";
  await turnOfThree(play);
  if (at % 20 === 0) await play.doc.pass(60_000);
};

test.each(FEW)("[REL-16] [REL-18] a person who writes offline for long, while others go on, loses and doubles no letter (play %i)", async (seed) => {
  expect(await wrongIn(await playOf(seed, { ...THREE, turns: 220, turn: turnCutOff }))).toStrictEqual(NOTHING);
});

/** The document saves more often than in other plays, so that it passes checkpoints. */
const turnOfMany = async (play: Play): Promise<void> => {
  await turnOfThree(play);
  play.doc.people.forEach(({ opened }) => { opened.flush(); });
};

test.each(FEW.slice(0, 2))("[LIVE-3] [LIVE-10] people who write through hundreds of revisions lose and double no letter (play %i)", async (seed) => {
  const play = await playOf(seed, { ...THREE, turns: 900, turn: turnOfMany });

  expect(await wrongIn(play)).toStrictEqual(NOTHING);
  expect((await revisionsOf(play))[0]?.revision).toBeGreaterThan(256);
}, 60_000);

/** Emoji that share the first of their two halves, as those that a person picks from one palette do. */
const EMOJI = 0x1_F3_00;

test.each(FEW)("[PROSE-19] three people who write emoji lose, double and break none (play %i)", async (seed) => {
  expect(await wrongIn(await playOf(seed, { ...THREE, first: EMOJI }))).toStrictEqual(NOTHING);
});

test("[PROSE-19] [LIVE-3] two people who remove one word at once and both undo see it once", async () => {
  const doc = await together([0, 1], seeded(7));
  await asAgent(doc, docEdit(700, { op: "insert", at: { root: true }, side: "end", content: { text: "one two" } }));
  await doc.rest();
  doc.people.forEach(({ opened: { view } }) => { view.dispatch(view.state.tr.delete(5, 8)); });
  await doc.rest();
  const removed = doc.people.map(pageOf);
  doc.people.forEach(({ opened }) => { press(opened, "Ctrl-z"); });
  await doc.rest();

  expect([removed, doc.people.map(pageOf)]).toStrictEqual([[["one "], ["one "]], [["one two"], ["one two"]]]);
});
