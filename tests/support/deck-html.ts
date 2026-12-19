import { type HtmlFault, type HtmlInput, type HtmlResult, readHtml, type SlideElement, type Theme } from "@agentpages/deck";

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
const inputOf = (html: string, deck: Partial<HtmlInput> = {}): HtmlInput => ({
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

/** What the reader finds wrong with some HTML. */
export const faultsOf = (html: string, deck?: Partial<HtmlInput>): HtmlFault[] => {
  const read = readHtml(inputOf(html, deck));
  return "faults" in read ? read.faults : [];
};

/** Which rules some HTML breaks. */
export const codesOf = (html: string): string[] => faultsOf(html).map(({ code }) => code);

/** What the reader refuses, one line for each. */
export const refused = (html: string, deck?: Partial<HtmlInput>): string[] => faultsOf(html, deck).map(({ message }) => message);

/** The same, each with its code first. */
export const refusedWithCodes = (html: string, deck?: Partial<HtmlInput>): string[] => faultsOf(html, deck).map(({ code, message }) => `${code} ${message}`);

/** What the reader makes of some HTML that it takes. */
export const accepted = (html: string, deck?: Partial<HtmlInput>): HtmlResult => {
  const read = readHtml(inputOf(html, deck));
  if ("faults" in read) throw new Error(read.faults.map(({ message }) => message).join("\n"));
  return read.ok;
};

/** The ids of some elements and of all that is in them. */
export const idsIn = (elements: readonly SlideElement[]): string[] => elements.flatMap(({ id, children }) => [id, ...idsIn(children)]);
