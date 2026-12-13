import { expect, test } from "vitest";
import { setsAsked, wrongInCases } from "./support/copies.ts";

test.each(setsAsked())("[PROSE-19] [PROSE-26] whatever two people delete, move and undo at once, and an agent takes away, no letter or footnote is lost or there twice, in every small case (%s)", (name) => {
  expect(wrongInCases(name)).toStrictEqual([]);
}, 3_600_000);
