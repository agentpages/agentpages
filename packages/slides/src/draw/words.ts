import type { SlideWords } from "@agentpages/deck";
import { make } from "../dom/make.js";
import { dress } from "./style.js";

/** The tags of the marks of words, the inner one first. */
const TAGS = [
  ["code", "code"],
  ["strike", "s"],
  ["underline", "u"],
  ["italic", "i"],
  ["bold", "b"],
] as const satisfies [keyof SlideWords, keyof HTMLElementTagNameMap][];

const SCRIPTS = { super: "sup", sub: "sub" } as const;

const tagsOf = (words: SlideWords): (keyof HTMLElementTagNameMap)[] => [
  ...(words.script === undefined ? [] : [SCRIPTS[words.script]]),
  ...TAGS.flatMap(([mark, tag]) => (words[mark] === undefined ? [] : [tag])),
];

/** The lines of a text, with a break between two of them. */
const linesOf = (text: string): Node[] => text.split("\n").flatMap((line, at) => (at === 0 ? [document.createTextNode(line)] : [make("br"), document.createTextNode(line)]));

/** Some words in the tags of their marks. Their look is that of the innermost, which underlines a link unless the look says otherwise. */
const runOf = (words: SlideWords): Node[] => {
  const look = { ...(words.href !== undefined && { "text-decoration": "underline" }), ...words.look };
  const [inner, ...outer] = tagsOf(words);
  const lines = linesOf(words.text);
  if (inner === undefined && Object.keys(look).length === 0) return lines;
  const styled: HTMLElement = dress(make(inner ?? "span", { children: lines }), look);
  return [outer.reduce((held, tag) => make(tag, { children: [held] }), styled)];
};

/** Runs that stand together and lead to the same place, or to none. */
const linksIn = (runs: readonly SlideWords[]): SlideWords[][] => {
  const links: SlideWords[][] = [];
  for (const run of runs) {
    const last = links.at(-1);
    if (last?.[0]?.href === run.href && last !== undefined) last.push(run);
    else links.push([run]);
  }
  return links;
};

const linkOf = (runs: readonly SlideWords[]): Node[] => {
  const [href, words] = [runs[0]?.href, runs.flatMap(runOf)];
  return href === undefined ? words : [make("a", { attributes: { href, rel: "noopener" }, children: words })];
};

/** Words as they are shown. HTML shows no break that nothing follows, so the last one gets another. */
export const wordsOf = (runs: readonly SlideWords[]): Node[] => [...linksIn(runs).flatMap(linkOf), ...(runs.at(-1)?.text.endsWith("\n") === true ? [make("br")] : [])];
