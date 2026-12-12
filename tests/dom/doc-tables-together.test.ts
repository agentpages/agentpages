import { expect, test } from "vitest";
import { readByAgent } from "../support/doc-company.ts";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, redo } from "../support/play-people.ts";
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
  expect(await allFaultsOf(await played({ seed, people: 2, turn: inTable, alphabet: HAN, start: TABLE }))).toStrictEqual(NONE);
});

const anywhere = turnOf({
  agent: [changeTable, changeTable, actAsAgent, shapeAsAgent, deleteDoc, restoreDoc],
  people: [...TABLE_ACTS, ...TABLE_ACTS, ...ACTS, ...RICH_ACTS, removeBlocks, redo],
  often: 0.1,
});

test.each(SEEDS)("[DOC-33] [PROSE-19] [PROSE-25] three people who change tables and all around them, with every act there is, lose and double no letter (play %i)", async (seed) => {
  expect(await allFaultsOf(await played({ seed, people: 3, turn: anywhere, alphabet: HAN, start: TABLE }))).toStrictEqual(NONE);
});
