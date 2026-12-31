import { expect, test } from "vitest";
import { casesOf, unfolded, writtenOf } from "./support/deck-cases.js";
import { accepted, refusedWithCodes } from "./support/deck-html.js";

test.for(casesOf("html-written"))("[DECK-3] [DECK-4] what is stored of %s is written in its one form", ([html, written]) => {
  expect(writtenOf(accepted(unfolded(html)))).toBe(written);
});

test.for(casesOf("html-refused"))("[DECK-3] [DECK-8] %s is refused with its code, where it stands, with what to write", ([html, faults]) => {
  expect(refusedWithCodes(unfolded(html)).join("\n")).toBe(faults);
});
