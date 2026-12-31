import type { DeckReading } from "@agentpages/deck";

/** A slide in the order of the deck. */
export interface PlacedSlide {
  id: string;
  /** Its number, from 1. A skipped slide has one too. */
  number: number;
  isSkipped: boolean;
}

/** A section with its slides, or one slide that is in none. */
export interface SlideRun {
  id: string;
  /** What stands over a section. */
  title: string | undefined;
  slides: PlacedSlide[];
}

/** The slides of a deck by section, in order. */
export const runsOf = (outline: DeckReading["outline"]): SlideRun[] => {
  let number = 0;
  const placed = ({ id, skipped }: { id: string; skipped?: boolean }): PlacedSlide => {
    number += 1;
    return { id, number, isSkipped: skipped === true };
  };
  return outline.map((one) =>
    one.kind === "section" ? { id: one.id, title: one.title ?? "Untitled section", slides: one.slides.map(placed) } : { id: one.id, title: undefined, slides: [placed(one)] },
  );
};
