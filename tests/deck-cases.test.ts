import { expect, test } from "vitest";
import { casesOf, unfolded, writtenOf } from "./support/deck-cases.js";
import { accepted, refused } from "./support/deck-html.js";

test.for(casesOf("written"))("[DECK-3] what is stored of %s is written in its one form", ([html, written]) => {
  expect(writtenOf(accepted(unfolded(html)))).toBe(written);
});

test.for(casesOf("refused"))("[DECK-3] %s is refused where it stands, with what to write", ([html, messages]) => {
  expect(refused(unfolded(html)).join("\n")).toBe(messages);
});
