import { expect, test } from "vitest";
import { readByAgent } from "../support/doc-company.ts";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, redo, taking } from "../support/play-people.ts";
import { faultsOf, HAN, NO_FAULTS, type Play, played, seedsOf, turnOf } from "../support/play.ts";
import { removeBlocks, RICH_ACTS, shapeAsAgent } from "../support/rich-acts.ts";
import { changeTable, TABLE, TABLE_ACTS } from "../support/table-acts.ts";

/** How many widths the lines of each table that an agent reads have. */
const widthsIn = (text: string): number[] =>
  text.split(/\n(?!\|)/u).map((block) => new Set(block.split("\n").filter((line) => line.startsWith("|")).map((line) => line.replaceAll(String.raw`\|`, "").split("|").length)).size);

/** What went wrong in a play, and whether people see different tables, a table is uneven, or someone heard of a fault. */
const allFaultsOf = async (play: Play): Promise<unknown> => {
  const { people, reported } = play.doc;
  const pages = new Set(people.map(({ opened }) => JSON.stringify(opened.view.state.doc)));
  return { ...(await faultsOf(play)), apart: pages.size > 1, isUneven: widthsIn(await readByAgent(play.doc)).some((count) => count > 1), reported };
};

const NONE = { ...NO_FAULTS, isUneven: false, reported: [] };

const inTable = turnOf({ agent: [changeTable, changeTable, changeTable, deleteDoc, restoreDoc], people: [...TABLE_ACTS, ...ACTS.slice(-1)], often: 0.15 });

const SEEDS = seedsOf(Array.from({ length: 30 }, (_each, seed) => seed * 104_729 + 11));

test.each(SEEDS)("[DOC-56] [DOC-33] [PROSE-25] two people change one table while an agent changes it, deletes it and restores it: nobody loses a word or has one twice, and every table is whole (play %i)", async (seed) => {
  expect(await allFaultsOf(await played({ seed, viewers: [0, 1], turn: inTable, start: TABLE }))).toStrictEqual(NONE);
});

const anywhere = turnOf({
  agent: [changeTable, changeTable, actAsAgent, shapeAsAgent, deleteDoc, restoreDoc],
  people: [...TABLE_ACTS, ...TABLE_ACTS, ...ACTS, ...RICH_ACTS, removeBlocks, redo],
  often: 0.1,
});

test.each(SEEDS)("[DOC-33] [PROSE-19] [PROSE-25] three people who change tables and all around them, with every act there is, lose and double no letter (play %i)", async (seed) => {
  expect(await allFaultsOf(await played({ seed, viewers: [0, 1, 2], turn: anywhere, start: TABLE }))).toStrictEqual(NONE);
});

const SMALL = { start: TABLE, maxUpdateBytes: 5000 };

test.each(seedsOf([991_316, 1_500_751, 1_700_132, 1_700_487, 1_700_610, 1_700_746, 1_800_145, 1_800_149, 1_900_803, 94_000_074, 94_000_141, ...SEEDS.slice(0, 10)]))("[LIVE-18] [PROSE-46] [PROSE-25] tables of more than the Store takes at once are moved, removed and brought back, and nobody is stopped (play %i)", async (seed) => {
  expect(await allFaultsOf(await played({ ...SMALL, seed, viewers: [0, 1], turn: inTable, alphabet: HAN }))).toStrictEqual(NONE);
  expect(await allFaultsOf(await played({ ...SMALL, seed, viewers: [0, 1, 2], turn: anywhere, alphabet: HAN }))).toStrictEqual(NONE);
});

/** A person writes as much as the Store takes at once, and the Store hears of none of it yet. */
const writeOffline = taking((play, person) => {
  const { view } = person.opened;
  const letters = Array.from({ length: 1500 }, (_each, at) => play.alphabet(play.typed.size + at));
  letters.forEach((letter) => { play.typed.add(letter); });
  person.way = "down";
  view.dispatch(view.state.tr.insertText(letters.join(""), 1));
});

const firstOffline = async (play: Play): Promise<void> => {
  play.doc.people.slice(0, 1).forEach((person) => { writeOffline(play, person); });
  await play.doc.pass(0);
};

test("[LIVE-12] [REL-16] what a person wrote offline reaches everyone, however many saves it takes", async () => {
  expect(await allFaultsOf(await played({ seed: 1, viewers: [0, 1], turns: 14, turn: firstOffline, start: "a", alphabet: HAN, maxUpdateBytes: 5000 }))).toStrictEqual(NONE);
});
