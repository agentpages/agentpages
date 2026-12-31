import { ATOM_LETTER, likestIn, quoteIn } from "@agentpages/prose";
import { expect, test } from "vitest";

test("[PROSE-6] a quote that is in no text is found nowhere", () => {
  expect(quoteIn(["We ship on Friday."], "Monday")).toStrictEqual([]);
});

test("[PROSE-6] a quote that would begin or end inside a letter is no place", () => {
  expect(quoteIn(["Cafe\u0301 au lait"], "Cafe")).toStrictEqual([]);
});

test("[PROSE-6] a quote of a letter that folds to nothing is found as it is", () => {
  expect(quoteIn([`On ${ATOM_LETTER} we ship`], ATOM_LETTER)).toStrictEqual([{ at: 0, from: 3, to: 4 }]);
});

test("[PROSE-6] no text is like a quote that shares none of its words", () => {
  expect(likestIn(["We ship on Friday."], "Monday morning")).toStrictEqual([]);
});
