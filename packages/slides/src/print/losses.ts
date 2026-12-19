import type { SlideElement } from "@agentpages/deck";
import { MAX_LOSS_LENGTH } from "@agentpages/protocol";
import type { StillSlide } from "../still/held.js";

/** The most slides that a loss names. */
const NAMED = 20;

const allIn = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...allIn(one.children)]);

const some = (is: (one: SlideElement) => boolean) => ({ slide }: StillSlide): boolean => allIn(slide.elements).some(is);

/** What no file shows, and which slides have it. */
const ALWAYS: readonly [says: string, isOn: (slide: StillSlide) => boolean][] = [
  ["Videos are still pictures without sound", some(({ kind }) => kind === "video")],
  ["Another page in a slide is only named", some(({ kind }) => kind === "frame")],
  ["What comes step by step is there at once", some(({ attributes: { step, enter } }) => step !== undefined || enter !== undefined)],
  ["Transitions are left out", ({ slide: { attributes: { transition = "none" } } }) => transition !== "none"],
];

const phrased = (says: string, { slides, shown }: { slides: readonly StillSlide[]; shown: number }): string => {
  const named = slides.slice(0, shown).map(({ id, number }) => `${String(number)} (${id})`).join(", ");
  const others = slides.length > shown ? ` and ${String(slides.length - shown)} more` : "";
  return `${says}: slide${slides.length === 1 ? "" : "s"} ${named}${others}.`;
};

const lossOf = (says: string, slides: readonly StillSlide[]): string[] => {
  if (slides.length === 0) return [];
  for (let shown = Math.min(NAMED, slides.length); shown > 1; shown -= 1) {
    const line = phrased(says, { slides, shown });
    if (line.length <= MAX_LOSS_LENGTH) return [line];
  }
  return [phrased(says, { slides, shown: 1 })];
};

/** What a file does not show of the slides on its sheets, and of those that it leaves out. */
export const lossesOf = ({ sheets, left }: { sheets: readonly StillSlide[]; left: readonly StillSlide[] }): string[] => [
  ...lossOf("Left out, as in a show", left),
  ...lossOf("Notes are left out", sheets.filter(({ notes }) => notes.length > 0)),
  ...ALWAYS.flatMap(([says, isOn]) => lossOf(says, sheets.filter(isOn))),
];
