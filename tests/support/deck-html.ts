import { readdirSync, readFileSync } from "node:fs";
import { type HtmlInput, type HtmlResult, readHtml, type Theme } from "@agentpages/deck";

const folder = new URL("../decks/", import.meta.url);

/** The decks that models made without knowing of this reader, by name. */
export const decks: readonly (readonly [name: string, html: string])[] = readdirSync(folder).map((file) => [file.replace(".html", ""), readFileSync(new URL(file, folder), "utf8")]);

/** The HTML of one of them. */
export const deckOf = (name: string): string => readFileSync(new URL(`${name}.html`, folder), "utf8");

export const NO_THEME: Theme = { colors: {}, fonts: {}, kinds: {}, styles: [] };

/** New ids, the same on every run. */
export const counter = (): (() => string) => {
  let last = 0;
  return () => {
    last += 1;
    return `n${String(last)}`;
  };
};

/** HTML for a deck that is empty unless the test says what it has. */
export const inputOf = (html: string, deck: Partial<HtmlInput> = {}): HtmlInput => ({
  html,
  as: "slides",
  canvas: { width: 1920, height: 1080 },
  theme: NO_THEME,
  hasSlides: false,
  taken: new Set(),
  files: new Set(["dusk", "arches"]),
  newId: counter(),
  ...deck,
});

/** What the reader refuses, one line for each. */
export const refused = (html: string, deck?: Partial<HtmlInput>): string[] => {
  const read = readHtml(inputOf(html, deck));
  return "faults" in read ? read.faults.map(({ message }) => message) : [];
};

/** What the reader makes of some HTML that it takes. */
export const accepted = (html: string, deck?: Partial<HtmlInput>): HtmlResult => {
  const read = readHtml(inputOf(html, deck));
  if ("faults" in read) throw new Error(read.faults.map(({ message }) => message).join("\n"));
  return read.ok;
};
