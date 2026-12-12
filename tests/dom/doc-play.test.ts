import { expect, test } from "vitest";
import { faultsOf, NO_FAULTS, played, type Play } from "../support/play.ts";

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
