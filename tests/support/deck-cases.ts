import { readFileSync } from "node:fs";
import { type HtmlResult, writeSlide, writeTheme } from "@agentpages/deck";
import { NO_THEME } from "./deck-html.js";

const folder = new URL("../deck-cases/", import.meta.url);

const BREAKS = { "\\n": "\n", "\\r": "\r", "\\t": "\t" };

/** The HTML on one line, as it is in a file of cases, with its real breaks. */
export const unfolded = (line: string): string => Object.entries(BREAKS).reduce((text, [folded, real]) => text.replaceAll(folded, real), line);

/** The cases of a file, between lines of `---`: some HTML on its first line, and what comes of it on the others. */
export const casesOf = (name: string): readonly (readonly [html: string, result: string])[] =>
  readFileSync(new URL(`${name}.txt`, folder), "utf8")
    .trimEnd()
    .split("\n---\n")
    .map((one) => [one.slice(0, one.indexOf("\n")), one.slice(one.indexOf("\n") + 1)]);

/** All that a result holds, as HTML without the ids that were made up, and its notices. */
export const writtenOf = ({ slides, contents, added, notices }: HtmlResult): string => {
  const theme = { ...NO_THEME, ...added };
  const html = [writeTheme(theme).replace("<style>\n\n</style>", ""), ...slides.map((slide) => writeSlide(slide, { theme, contents }))];
  return [...html, ...notices.map((notice) => `NOTICE ${notice}`)].join("\n").trim().replaceAll(/ id="n\d+"/gu, "");
};
