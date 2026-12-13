import type { ElementContent, SlideElement, SlideWords } from "@agentpages/deck";
import type { ViewPrintParams } from "@agentpages/protocol";
import type { StillSlide } from "../still/held.js";

/** The most slides that a loss names. */
const NAMED = 20;

const allIn = (elements: readonly SlideElement[]): SlideElement[] => elements.flatMap((one) => [one, ...allIn(one.children)]);

const some = (is: (one: SlideElement) => boolean) => ({ slide }: StillSlide): boolean => allIn(slide.elements).some(is);

const wordsIn = (content: ElementContent): readonly SlideWords[] => {
  if ("words" in content) return content.words;
  if ("items" in content) return content.items.flatMap(({ words }) => words);
  return "rows" in content ? content.rows.flat().flatMap(({ words }) => words) : [];
};

const hasLink = ({ contents }: StillSlide): boolean => [...contents.values()].some((content) => wordsIn(content).some(({ href }) => href !== undefined));

/** What no file shows, and which slides have it. */
const ALWAYS: readonly [says: string, isOn: (slide: StillSlide) => boolean][] = [
  ["Videos are still pictures without sound", some(({ kind }) => kind === "video")],
  ["Another page in a slide is only named", some(({ kind }) => kind === "frame")],
  ["What comes step by step is there at once", some(({ attributes: { step, enter } }) => step !== undefined || enter !== undefined)],
  ["Transitions are left out", ({ slide: { attributes: { transition = "none" } } }) => transition !== "none"],
];

const lossOf = (says: string, slides: readonly StillSlide[]): string[] => {
  const named = slides.slice(0, NAMED).map(({ id, number }) => `${String(number)} (${id})`).join(", ");
  const others = slides.length > NAMED ? ` and ${String(slides.length - NAMED)} more` : "";
  return slides.length === 0 ? [] : [`${says}: slide${slides.length === 1 ? "" : "s"} ${named}${others}.`];
};

/** What a file does not show of the slides on its sheets, and of those that it leaves out. */
export const lossesOf = (print: ViewPrintParams, { sheets, left }: { sheets: readonly StillSlide[]; left: readonly StillSlide[] }): string[] => {
  const hasNotes = print.as === "pdf" && print.notes === true;
  return [
    ...lossOf("Left out, as in a show", left),
    ...lossOf("Notes are left out", hasNotes ? [] : sheets.filter(({ notes }) => notes.length > 0)),
    ...ALWAYS.flatMap(([says, isOn]) => lossOf(says, sheets.filter(isOn))),
    ...lossOf("Links do not open in a picture", print.as === "png" ? sheets.filter(hasLink) : []),
  ];
};
