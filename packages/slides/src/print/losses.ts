import type { ElementContent, SlideElement, SlideWords } from "@agentpages/deck";
import { MAX_LOSS_LENGTH, type ViewPrintParams } from "@agentpages/protocol";
import type { StillSlide } from "../still/held.js";

/** The most slides that a loss names. */
const NAMED = 20;

const allIn = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...allIn(one.children)]);

const some = (is: (one: SlideElement) => boolean) => ({ slide }: StillSlide): boolean => allIn(slide.elements).some(is);

const isLinked = ({ words }: { words: readonly SlideWords[] }): boolean => words.some(({ href }) => href !== undefined);

const leadsOn = (content: ElementContent): boolean => {
  if ("words" in content) return isLinked(content);
  if ("items" in content) return content.items.some(isLinked);
  return "rows" in content && content.rows.flat().some(isLinked);
};

const hasLink = ({ contents }: StillSlide): boolean => [...contents.values()].some(leadsOn);

/** What no file shows, and which slides have it. */
const ALWAYS: readonly [says: string, isOn: (slide: StillSlide) => boolean][] = [
  ["Videos are still pictures without sound", some(({ kind }) => kind === "video")],
  ["Another page in a slide is only named", some(({ kind }) => kind === "frame")],
  ["What comes step by step is there at once", some(({ attributes: { step, enter } }) => step !== undefined || enter !== undefined)],
  ["Transitions are left out", ({ slide: { attributes: { transition = "none" } } }) => transition !== "none"],
];

const phrased = (says: string, { slides, shown }: { slides: readonly Pick<StillSlide, "id" | "number">[]; shown: number }): string => {
  const named = slides.slice(0, shown).map(({ id, number }) => `${String(number)} (${id})`).join(", ");
  const others = slides.length > shown ? ` and ${String(slides.length - shown)} more` : "";
  return `${says}: slide${slides.length === 1 ? "" : "s"} ${named}${others}.`;
};

/** A loss, with the first slides that have it, in as few words as a loss may have. */
export const lossOf = (says: string, slides: readonly Pick<StillSlide, "id" | "number">[]): string[] => {
  if (slides.length === 0) return [];
  for (let shown = Math.min(NAMED, slides.length); shown > 1; shown -= 1) {
    const line = phrased(says, { slides, shown });
    if (line.length <= MAX_LOSS_LENGTH) return [line];
  }
  return [phrased(says, { slides, shown: 1 })];
};

/** What a file does not show of the slides on its sheets, and of those that it leaves out. */
export const lossesOf = (print: ViewPrintParams, { sheets, left }: { sheets: readonly StillSlide[]; left: readonly StillSlide[] }): string[] => {
  const { notes: hasNotes } = { notes: false, ...print };
  return [
    ...lossOf("Left out, as in a show", left),
    ...lossOf("Notes are left out", hasNotes ? [] : sheets.filter(({ notes }) => notes.length > 0)),
    ...ALWAYS.flatMap(([says, isOn]) => lossOf(says, sheets.filter(isOn))),
    ...lossOf("Links do not open in a picture", print.as === "png" ? sheets.filter(hasLink) : []),
  ];
};
