import { expect, test } from "vitest";
import { type Cut, faultsFrom } from "../support/first-fault.ts";
import { deleteDoc, editsOf, restoreDoc } from "../support/play-agent.ts";
import { ACTS, redo } from "../support/play-people.ts";
import { faultsOf, HAN, NO_FAULTS, played, seedsOf, turnOf } from "../support/play.ts";
import { deskOf, reviewingPeople } from "../support/review-acts.ts";
import { afterComments, reviewFaultsOf, reviewingAgent } from "../support/review-agent.ts";
import { removeBlocks, RICH_ACTS, shapesOf } from "../support/rich-acts.ts";
import { TABLE, TABLE_ACTS, tableOpsOf } from "../support/table-acts.ts";

const NONE: Awaited<ReturnType<typeof faultsOf>> & Awaited<ReturnType<typeof reviewFaultsOf>> = { ...NO_FAULTS, wrong: [], unlisted: [] };

const PLAYS = seedsOf(Array.from({ length: 20 }, (_each, seed) => seed * 611_953 + 3));

test.each(PLAYS)("[DOC-64] [PROSE-35] [PROSE-36] [PROSE-38] three people and an agent comment, suggest and decide while they do all else there is: no letter is lost or doubled, and every thread and suggestion is on its words (play %i)", async (seed) => {
  const run = async (cut: Cut): Promise<typeof NONE> => {
    const desk = deskOf();
    const turn = turnOf({
      people: reviewingPeople(desk, [...ACTS, ...TABLE_ACTS, ...RICH_ACTS, removeBlocks, redo]),
      agent: reviewingAgent(desk, { edits: [editsOf, tableOpsOf, shapesOf], commits: [deleteDoc, restoreDoc] }),
      often: 0.2,
    });
    const play = await played({ seed, viewers: [0, 1, 2], turn: afterComments(desk, turn), alphabet: HAN, start: TABLE, sources: desk.sources, ...cut });
    return { ...(await faultsOf(play)), ...(await reviewFaultsOf(play, desk)) };
  };

  expect(await faultsFrom({ none: NONE, run })).toStrictEqual(NONE);
}, 60_000);
