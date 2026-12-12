import { expect, test } from "vitest";
import { faultsOf, HAN, NO_FAULTS, type Play, played, seedsOf, turnOf } from "../support/play.ts";
import { drawAsAgent, shownIn, STORED, VISUAL_ACTS } from "../support/visual-acts.ts";
import { removeBlocks, RICH_ACTS, shapeAsAgent } from "../support/rich-acts.ts";
import { actAsAgent, deleteDoc, restoreDoc } from "../support/play-agent.ts";
import { ACTS, redo } from "../support/play-people.ts";
import { inTurn } from "../support/store.ts";

const turn = turnOf({
  agent: [actAsAgent, shapeAsAgent, shapeAsAgent, drawAsAgent, drawAsAgent, drawAsAgent, deleteDoc, restoreDoc],
  people: [...ACTS, redo, ...RICH_ACTS, removeBlocks, ...VISUAL_ACTS, ...VISUAL_ACTS],
  often: 0.15,
});

/** How many documents the people of a play have: one when all see the same, its attributes too. */
const documentsIn = ({ doc: { people } }: Play): number => new Set(people.map(({ opened: { view } }) => JSON.stringify(view.state.doc.toJSON()))).size;

/** The pictures that people placed, each of a file of its own, as one of them sees them. */
const placedIn = ({ doc: { people } }: Play): unknown[] => people.slice(0, 1).flatMap((person) => shownIn(person, "picture")).filter((file) => file !== STORED);

test("[PROSE-50] [PROSE-55] these plays end with pictures that people placed, and with pages in frames", async () => {
  const plays = await inTurn([11, 12, 13], (seed) => played({ seed, people: 3, turn, alphabet: HAN }));
  const embeds = plays.flatMap(({ doc: { people } }) => people.flatMap((person) => shownIn(person, "embed")));

  expect(plays.flatMap(placedIn)).not.toStrictEqual([]);
  expect(embeds).not.toStrictEqual([]);
});

test.each(seedsOf(Array.from({ length: 20 }, (_each, seed) => seed * 32_452_843 + 11)))("[PROSE-33] [PROSE-50] [PROSE-55] three people who place, set, move and remove pictures, pages and visuals while an agent writes and sets them, lose and double no letter and see the same (play %i)", async (seed) => {
  const play = await played({ seed, people: 3, turn, alphabet: HAN });

  expect(await faultsOf(play)).toStrictEqual(NO_FAULTS);
  expect(placedIn(play)).toHaveLength(new Set(placedIn(play)).size);
  expect(documentsIn(play)).toBe(1);
  expect(play.doc.reported).toStrictEqual([]);
});
