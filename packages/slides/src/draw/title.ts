import type { Slide, SlideElement } from "@agentpages/deck";
import type { Contents } from "../words/words.js";

const within = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...within(one.children)]);

/** The words of a text in one line. Empty for what holds none. */
export const wordsOfText = (one: SlideElement, contents: Contents): string => {
  const content = contents.get(one.id);
  if (content === undefined || !("words" in content)) return "";
  return content.words.map(({ text }) => text).join("").replaceAll(/\s+/gu, " ").trim();
};

/** What a slide is called: its largest heading, or else its first words. */
export const titleOf = (slide: Slide, contents: Contents): string => {
  const texts = within(slide.elements).filter((one) => wordsOfText(one, contents) !== "");
  const heading = ["h1", "h2", "h3"].map((tag) => texts.find(({ attributes }) => attributes.tag === tag)).find((one) => one !== undefined);
  const named = heading ?? texts[0];
  return named === undefined ? "" : wordsOfText(named, contents);
};
