import { readByAgent, type Typist } from "./doc-company.ts";
import { isDeepStrictEqual } from "node:util";
import { read, schema } from "@agentpages/prose";
import { NAMES } from "./prose.ts";
import type { Play, Setting } from "./play.ts";

/** A play cut short: how many turns it has, and what goes around the last of them. */
export type Cut = Pick<Setting, "turns" | "around">;

/** A document as a person has it, with its ids, threads and suggestions as an agent reads them. */
const textOf = ({ way, opened: { view } }: Typist): string => {
  const shown = read(schema.nodeFromJSON(view.state.doc.toJSON()), { view: { kind: "document" }, names: NAMES });
  return `(${way}) ${"text" in shown ? shown.text : shown.refusal.message}`;
};

/** The document of the Store, and then that of each person. */
const pagesOf = async ({ doc }: Play): Promise<[string, string][]> => [["The Store", await readByAgent(doc)], ...doc.people.map((person, at): [string, string] => [`Person ${String(at)}`, textOf(person)])];

/** Takes a turn, and says what it did to the Store and to each person. */
const toldOf = async (play: Play, turn: () => Promise<void>): Promise<string[]> => {
  const before = await pagesOf(play);
  await turn();
  const after = new Map(await pagesOf(play));
  return before.map(([who, page]) => (after.get(who) === page ? `${who} still had ${page}` : `${who} had ${page}\n  and then ${String(after.get(who))}`));
};

/** The first of some turns after which a play is at fault, when it is not after one of them and is after another. */
const firstIn = async ([holds, breaks]: [number, number], isAtFault: (turns: number) => Promise<boolean>): Promise<number> => {
  if (breaks - holds <= 1) return breaks;
  const middle = Math.floor((holds + breaks) / 2);
  return firstIn((await isAtFault(middle)) ? [holds, middle] : [middle, breaks], isAtFault);
};

/**
 * What is wrong after a play, and when something is, a turn that broke the rule and what it did: a play that ends before
 * that turn has no fault, and one that ends with it has.
 */
export const faultsFrom = async <F extends object>({ turns = 120, none, run }: { turns?: number; none: F; run: (cut: Cut) => Promise<F> }): Promise<F & { first?: string }> => {
  const faults = await run({ turns });
  if (isDeepStrictEqual(faults, none)) return faults;
  const first = await firstIn([0, turns], async (some) => !isDeepStrictEqual(await run({ turns: some }), none));
  const told: string[] = [];
  const plays: Play[] = [];
  const then = await run({ turns: first, around: async (play, turn) => {
    plays.push(play);
    told.push(...(await toldOf(play, turn)));
  } });
  const [[, end] = []] = (await Promise.all(plays.map(pagesOf))).flat();
  return { ...faults, first: [`Turn ${String(first)} broke it: ${JSON.stringify(then)}`, ...told, `In the end the Store had ${String(end)}`].join("\n") };
};
