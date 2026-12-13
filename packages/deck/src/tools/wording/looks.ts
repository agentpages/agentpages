import type { DeckWorded } from "@agentpages/protocol";
import type { SlideWords } from "../../html/content.js";
import type { Style } from "../../properties/styles.js";
import { inField, refusedFor } from "../refused.js";
import type { Bench } from "../targets.js";
import { lookAround } from "./around.js";
import { chosenBy } from "./chosen.js";
import { partsOf, withParts } from "./parts.js";
import { plainText, runsOf, spliced } from "./runs.js";
import { rewriteWords } from "./written.js";

/** Gives the words that a target names another look. */
export const restyleWords = (bench: Bench, { target, restyle }: { target: DeckWorded; restyle: (run: SlideWords, around: Style) => SlideWords }): void => {
  const { draft } = bench;
  const chosen = inField("target", () => chosenBy(bench, target)).map((one) => ({ one, parts: partsOf(draft.slide(one.slide).words, one) }));
  const worded = chosen.filter(({ one, parts }) => parts.some((words, at) => one.in(at) !== undefined && plainText(words).trim() !== ""));
  if (worded.length === 0) throw refusedFor("op_form", "target: it holds no words.");
  for (const { one } of worded) {
    const change = (words: SlideWords[], at: number): SlideWords[] => {
      const [range, around] = [one.in(at), lookAround(draft, { ...one, at })];
      return range === undefined ? words : spliced(words, { ...range, instead: runsOf(words, range).map((run) => restyle(run, around)) });
    };
    rewriteWords(draft, { slide: one.slide, element: one.element, held: withParts(draft.slide(one.slide).words, { element: one.element, change }) });
  }
};

/** Words without some marks and some properties of their look. */
export const without = ({ look = {}, ...run }: SlideWords, names: readonly string[]): SlideWords => {
  const kept = Object.fromEntries(Object.entries(look).filter(([name]) => !names.includes(name)));
  const marks = Object.fromEntries(Object.entries(run).filter(([name]) => !names.includes(name)));
  return { ...marks, text: run.text, look: kept };
};
