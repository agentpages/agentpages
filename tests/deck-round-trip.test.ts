import { type HtmlSlide, type HtmlResult, type Theme, writeSlide, writeTheme } from "@agentpages/deck";
import { expect, test } from "vitest";
import { accepted, decks, NO_THEME, refused } from "./support/deck-html.js";

const merged = ({ added }: HtmlResult): Theme => ({ ...NO_THEME, ...added });

const taken = [...decks].filter(([, html]) => refused(html).length === 0);

test.for(taken)("[DECK-6] the deck %s reads the same after it was written", ([, html]) => {
  const first = accepted(html);
  const theme = merged(first);
  const written = first.slides.map((slide: HtmlSlide) => writeSlide(slide, { theme, contents: first.contents })).join("\n");
  const again = accepted(written, { theme, hasSlides: true });
  expect(again.slides).toEqual(first.slides);
  expect(again.contents).toEqual(first.contents);
  expect(again.added).toEqual(NO_THEME);
  const whole = accepted(`${writeTheme(theme)}\n${written}`, { theme, hasSlides: true });
  expect(whole).toEqual({ ...again, notices: [] });
});
