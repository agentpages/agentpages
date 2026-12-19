import { type HtmlResult, writeSlide, writeTheme } from "@agentpages/deck";
import { expect, test } from "vitest";
import { casesOf, unfolded } from "./support/deck-cases.js";
import { accepted, NO_THEME, refused } from "./support/deck-html.js";

/** All that a result holds, as HTML without the ids that were made up, and its notices. */
const writtenOf = ({ slides, contents, added, notices }: HtmlResult): string => {
  const theme = { ...NO_THEME, ...added };
  const html = [writeTheme(theme).replace("<style>\n\n</style>", ""), ...slides.map((slide) => writeSlide(slide, { theme, contents }))];
  return [...html, ...notices.map((notice) => `NOTICE ${notice}`)].join("\n").trim().replaceAll(/ id="n\d+"/gu, "");
};

test.for(casesOf("written"))("[DECK-3] what is stored of %s is written in its one form", ([html, written]) => {
  expect(writtenOf(accepted(unfolded(html)))).toBe(written);
});

test.for(casesOf("refused"))("[DECK-3] %s is refused where it stands, with what to write", ([html, messages]) => {
  expect(refused(unfolded(html)).join("\n")).toBe(messages);
});
