import type { ThingTarget } from "@agentpages/deck";
import type { SlideRun } from "../../place/order.js";

/** A line of the strip: the title of a section, or a slide, and the section that it is in. */
export interface StripLine {
  id: string;
  kind: "section" | "slide";
  section: string | undefined;
}

/** What the strip has, from the top down. */
export const linesOf = (runs: readonly SlideRun[]): StripLine[] =>
  runs.flatMap(({ id, title, slides }): StripLine[] => {
    const section = title === undefined ? undefined : id;
    return [...(section === undefined ? [] : [{ id, kind: "section" as const, section: undefined }]), ...slides.map((slide) => ({ id: slide.id, kind: "slide" as const, section }))];
  });

/** A place beside a line of the strip. */
export interface StripPlace {
  beside: StripLine;
  side: "before" | "after";
}

const sectionAt = ({ beside, side }: StripPlace): string | undefined => (beside.kind === "section" && side === "after" ? beside.id : beside.section);

/** Where a slide goes that is put beside a line. Undefined when it is there. */
export const targetAt = (lines: readonly StripLine[], { slide, place }: { slide: string; place: StripPlace }): ThingTarget | undefined => {
  const { beside, side } = place;
  const others = lines.filter(({ id }) => id !== slide);
  const [from, to] = [lines.findIndex(({ id }) => id === slide), others.findIndex(({ id }) => id === beside.id) + (side === "after" ? 1 : 0)];
  if (from === to && lines[from]?.section === sectionAt(place)) return undefined;
  return beside.kind === "section" && side === "after" ? { side: "start", in: beside.id } : { side, of: beside.id };
};

/** The place of a slide one step further up or down: past the slide that is there, or into the section that begins there. */
export const placeBeyond = (lines: readonly StripLine[], { slide, by }: { slide: string; by: 1 | -1 }): StripPlace | undefined => {
  const at = lines.findIndex(({ id }) => id === slide);
  const beside = lines[at + by];
  return beside && { beside, side: by === 1 ? "after" : "before" };
};
