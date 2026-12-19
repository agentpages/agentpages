import { readFileSync } from "node:fs";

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
