import { expect, test } from "vitest";
import { unfoldedCases, writtenHtml } from "./support/deck-cases.js";
import { refused, refusedWithCodes } from "./support/deck-html.js";

test.for(unfoldedCases("written"))("[DECK-3] what is stored of %s is written in its one form", ([html, written]) => {
  expect(writtenHtml(html)).toBe(written);
});
test.for(unfoldedCases("html-written").map(([html, expected]) => ({ html, expected })))("[DECK-3] [DECK-4] HTML case $html is stored in its one form", ({ html, expected }) => {
  expect(writtenHtml(html)).toBe(expected);
});
test.for(unfoldedCases("refused"))("[DECK-3] %s is refused where it stands, with what to write", ([html, messages]) => {
  expect(refused(html).join("\n")).toBe(messages);
});
test.for(unfoldedCases("html-refused"))("[DECK-3] [DECK-8] HTML case %s is refused with its code", ([html, faults]) => {
  expect(refusedWithCodes(html).join("\n")).toBe(faults);
});
