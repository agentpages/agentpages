import type { DeckOp } from "@agentpages/protocol";
import { rewriteLetters } from "./edits.js";
import { plainText } from "./runs.js";
import { mustBeRead } from "../guard.js";
import { inField, refusedFor } from "../refused.js";
import { elementsIn } from "../snapshot.js";
import { type Bench, foundIn } from "../targets.js";

type Replacing = Extract<DeckOp, { op: "replace" }>;

/** Rewords an element that holds one text, whole. */
export const rewordWhole = (bench: Bench, { target, text, guard }: { target: { slide: string } | { element: string }; text: string; guard: Pick<Replacing, "ifHash" | "force"> }): void => {
  if ("slide" in target) throw refusedFor("op_form", "content: a slide is replaced by html, one <section>.");
  const { element } = target;
  const { slide } = inField("target", () => foundIn(elementsIn(bench.draft.now), element));
  mustBeRead(bench, { named: { kind: "elements", ids: [element] }, guard });
  const content = bench.draft.slide(slide).words.contents.get(element);
  if (content === undefined || !("words" in content)) throw refusedFor("op_form", "content: the element does not hold one text. Quote the words of an item or a cell with find, or send html for all of it.");
  rewriteLetters(bench, { part: { slide, element, at: 0 }, range: { from: 0, to: plainText(content.words).length }, content: { text } });
};
