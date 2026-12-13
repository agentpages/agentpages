import type { DeckWorded } from "@agentpages/protocol";
import { elementsIn } from "../snapshot.js";
import { type Bench, foundIn } from "../targets.js";
import { areCells, cellsIn } from "./cells.js";
import type { Holder } from "./parts.js";
import { quotedIn } from "./quotes.js";
import type { WordRange } from "./runs.js";

/** Some of the words of an element or of some notes. */
export interface Chosen extends Holder {
  /** The letters of each text that are chosen, if any are. */
  in: (at: number) => WordRange | undefined;
}

const ALL: WordRange = { from: 0, to: Infinity };

const inElement = ({ draft }: Bench, element: string): Chosen => ({ slide: foundIn(elementsIn(draft.now), element).slide, element, in: () => ALL });

/** The words that a target names. */
export const chosenBy = (bench: Bench, target: DeckWorded): Chosen[] => {
  if ("elements" in target) return target.elements.map((element) => inElement(bench, element));
  if ("find" in target) {
    const { at: part, from, to, ...holder } = quotedIn(bench, target);
    return [{ ...holder, in: (at) => (at === part ? { from, to } : undefined) }];
  }
  if (!areCells(target)) return [inElement(bench, target.element)];
  const { slide, cells } = cellsIn(bench, target);
  return [{ slide, element: target.element, in: (at) => (cells.has(at) ? ALL : undefined) }];
};
