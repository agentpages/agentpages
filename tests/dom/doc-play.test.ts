import { type Cut, faultsFrom } from "../support/first-fault.ts";
import { expect, test } from "vitest";
import { faultsOf, NO_FAULTS, pageOf, played, type Play } from "../support/play.ts";

const thrown = new Error("Nobody catches this.");

const UNCAUGHT: [string, (play: Play) => void][] = [
  ["is thrown in a listener of a page", ({ doc }) => {
    const element = doc.people[0]?.opened.element;
    element?.addEventListener("ping", () => { throw thrown; }, { once: true });
    element?.dispatchEvent(new Event("ping"));
  }],
  ["is thrown in a callback", () => { setImmediate(() => { throw thrown; }); }],
  ["is a rejection", () => { void Promise.reject(thrown); }],
];

test.each(UNCAUGHT)("[DOC-56] a play fails on an error that nobody catches, when it %s", async (...[, act]) => {
  const play = await played({ seed: 1, viewers: [0], turns: 1, turn: async (under) => { act(under); await under.doc.pass(0); } });

  expect(await faultsOf(play)).toStrictEqual({ ...NO_FAULTS, reported: [thrown] });
});

/** A play that types the number of each turn, and is at fault once there is a 4. */
const counting = async (cut: Cut): Promise<{ long: string[] }> => {
  const play = await played({ seed: 1, viewers: [0], turn: async ({ doc }, at) => {
    doc.people.forEach(({ opened: { view } }) => { view.dispatch(view.state.tr.insertText(`${String(at + 1)} `, 1)); });
    await doc.pass(0);
  }, ...cut });
  return { long: play.doc.people.flatMap(pageOf).filter((line) => line.includes("4")) };
};

test("[DOC-56] a play that fails names the first turn after which its rule does not hold, and what that turn did", async () => {
  const { first } = await faultsFrom({ turns: 6, none: { long: [] }, run: counting });

  expect(first).toMatch(/^Turn 4 broke it/u);
  expect(first).toMatch(/In the end the Store had [^"]*\n4 3 2 1$/u);
  expect(first).toMatch(/Person 0 had [^"]*\n3 2 1\n {2}and then [^"]*\n4 3 2 1/u);
});
