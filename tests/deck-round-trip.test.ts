import { type HtmlSlide, type HtmlResult, type Theme, writeSlide, writeTheme } from "@agentpages/deck";
import { expect, test } from "vitest";
import { randomDeck } from "./support/random-slides.js";
import { accepted, NO_THEME } from "./support/deck-html.js";
import { keptDecks } from "./support/trial-decks.js";

const merged = ({ added }: HtmlResult): Theme => ({ ...NO_THEME, ...added });

/** What was read of some HTML, and what is read of that when it was written. */
const readTwice = (html: string): { first: HtmlResult; again: HtmlResult; withStyles: HtmlResult } => {
  const first = accepted(html);
  const theme = merged(first);
  const written = first.slides.map((slide: HtmlSlide) => writeSlide(slide, { theme, contents: first.contents })).join("\n");
  return { first, again: accepted(written, { theme, hasSlides: true }), withStyles: accepted(`${writeTheme(theme)}\n${written}`, { theme, hasSlides: true }) };
};

const KEPT: readonly (readonly [string, string])[] = [
  ...keptDecks,
  ["a preserved newline beside a margin", '<section><p style="white-space:pre">a<span style="margin-left:4px"><b>\n</b>c</span>b</p></section>'],
];

test.for(KEPT)("[DECK-6] the deck %s reads the same after it was written", ([, html]) => {
  const { first, again, withStyles } = readTwice(html);
  expect(again).toEqual({ ...first, added: NO_THEME, notices: [] });
  expect(withStyles).toEqual(again);
});

const BLOCKS = Array.from({ length: 20 }, (_, at) => at);

test.for(BLOCKS)("[DECK-6] fifty slides made at random read the same after they were written, block %i", (block) => {
  for (let at = 0; at < 25; at += 1) {
    const seed = block * 25 + at;
    const html = randomDeck(seed);
    const { first, again, withStyles } = readTwice(html);
    expect(again, `seed ${String(seed)}: ${html}`).toEqual({ ...first, added: NO_THEME, notices: [] });
    expect(withStyles, `seed ${String(seed)}, with its <style>`).toEqual(again);
  }
});
