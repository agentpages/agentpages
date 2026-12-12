import type { DeckReading } from "@agentpages/deck";

/** A slide in the order of the deck. */
export interface Placed {
  id: string;
  /** Its number, from 1. A skipped slide has one too. */
  number: number;
  isSkipped: boolean;
}

/** Some slides that stand together, under the title of their section when they have one. */
export interface Run {
  id: string;
  title: string | undefined;
  slides: Placed[];
}

/** The slides of a deck by section. Those that stand together and are in none are a run as well. */
export const runsOf = (outline: DeckReading["outline"]): Run[] => {
  let number = 0;
  const placed = ({ id, skipped }: { id: string; skipped?: boolean }): Placed => {
    number += 1;
    return { id, number, isSkipped: skipped === true };
  };
  const runs: Run[] = [];
  for (const one of outline) {
    const last = runs.at(-1);
    if (one.kind === "section") runs.push({ id: one.id, title: one.title ?? "Untitled section", slides: one.slides.map(placed) });
    else if (last === undefined || last.title !== undefined) runs.push({ id: one.id, title: undefined, slides: [placed(one)] });
    else last.slides.push(placed(one));
  }
  return runs;
};
