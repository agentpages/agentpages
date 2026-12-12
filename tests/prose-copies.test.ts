import { expect, test } from "vitest";
import { wrongInCases } from "./support/copies.ts";

test("[PROSE-19] [PROSE-26] whatever two people delete, move and undo at once, no letter is lost or there twice, in every small case", () => {
  expect(wrongInCases()).toStrictEqual([]);
}, 3_600_000);
