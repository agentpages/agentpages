import type { HtmlFault } from "./faults/faults.js";
import { emptiedBy, onlyIn, type LoneTag, type NamedSlot, slotsIn } from "./source/slots.js";

/** What goes into a layout: HTML for its elements by their names, and notes. */
export interface Filling {
  words: ReadonlyMap<string, string>;
  notes?: string | undefined;
}

/** Some of a text that was sent, from a letter of it on. */
interface Part {
  field: string;
  sent: string;
  from: number;
  to: number;
  /** What stands in the layout in its place, when that is something else. */
  instead?: string;
}

/** A layout with what went in it, and where in the whole each part of that begins. */
export interface Filled {
  html: string;
  parts: (Part & { start: number })[];
  /** The elements that got nothing, and are left out. */
  left: string[];
}

/** What takes the place of some of a layout. */
interface Put {
  start: number;
  end: number;
  pieces: (string | Part)[];
}

const BOXES = new Set(["img", "video", "chart", "svg", "shape", "frame"]);

const isBlank = (text = ""): boolean => text.trim() === "";

const quoted = (value: string): string => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/** What a box says first, so that it has the look of the element whose place it takes under its own. */
const attributesFor = ({ name, classes, style }: NamedSlot, { tag, attributes }: LoneTag): string => {
  const fit = tag === "img" || tag === "video" ? "object-fit:cover;" : "";
  return ` id="${name}" class="${quoted([classes, attributes["class"]].join(" "))}" style="${quoted(fit + [style, attributes["style"]].join(";"))}"`;
};

const putIn = (slot: NamedSlot, sent: string): Put => {
  const { name, start, end, innerStart, innerEnd } = slot;
  const [field, only] = [`words.${name}`, onlyIn(sent)];
  if (only === undefined || !BOXES.has(only.tag)) return { start: innerStart, end: innerEnd, pieces: [{ field, sent, from: 0, to: sent.length }] };
  const named = sent.indexOf("<") + 1 + only.tag.length;
  return { start, end, pieces: [{ field, sent, from: 0, to: named }, { field, sent, from: 0, to: 0, instead: attributesFor(slot, only) }, { field, sent, from: named, to: sent.length }] };
};

const notesAt = (at: number, sent: string): Put => ({ start: at, end: at, pieces: ["<aside>", { field: "notes", sent, from: 0, to: sent.length }, "</aside>"] });

const textOf = (piece: string | Part): string => (typeof piece === "string" ? piece : (piece.instead ?? piece.sent.slice(piece.from, piece.to)));

const written = (layout: string, puts: readonly Put[]): Pick<Filled, "html" | "parts"> => {
  const kept = puts.map(({ start, pieces }, at) => [layout.slice(puts[at - 1]?.end ?? 0, start), ...pieces]);
  const parts: Filled["parts"] = [];
  let html = "";
  for (const piece of [...kept.flat(), layout.slice(puts.at(-1)?.end ?? 0)]) {
    if (typeof piece !== "string") parts.push({ ...piece, start: html.length });
    html += textOf(piece);
  }
  return { html, parts };
};

/** Puts what there is into a layout, and takes out the elements that got nothing, with the boxes that held only those. */
export const fill = (layout: string, { words, notes }: Filling): Filled => {
  const slots = slotsIn(layout);
  const left = slots.map(({ name }) => name).filter((name) => isBlank(words.get(name)));
  const filled = slots.flatMap((slot) => (left.includes(slot.name) ? [] : [putIn(slot, words.get(slot.name) ?? "")]));
  const puts = [...filled, ...emptiedBy(layout, new Set(left)).map(({ start, end }): Put => ({ start, end, pieces: [] }))].toSorted((one, other) => one.start - other.start);
  const aside = notes === undefined ? [] : [notesAt(layout.lastIndexOf("</section>"), notes)];
  return { ...written(layout, [...puts, ...aside]), left };
};

/** Puts something that was sent in the place of a mark, which is there once at most. */
export const putAt = (html: string, { mark, field, sent }: { mark: string; field: string; sent: string }): Pick<Filled, "html" | "parts"> => {
  const start = html.indexOf(mark);
  return written(html, start === -1 ? [] : [{ start, end: start + mark.length, pieces: [{ field, sent, from: 0, to: sent.length }] }]);
};

/** Where a place of some HTML is, counted in letters. */
const offsetOf = (html: string, { line, column }: HtmlFault): number => html.split("\n").slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0) + column - 1;

/** A fault of a filled layout in words, with its place in what was sent. */
export const faultIn = ({ html, parts }: Pick<Filled, "html" | "parts">, fault: HtmlFault): string => {
  const at = offsetOf(html, fault);
  const part = parts.find((one) => at >= one.start && at < one.start + textOf(one).length);
  const reason = fault.message.slice(`line ${String(fault.line)}, column ${String(fault.column)}, `.length);
  if (part === undefined) return reason;
  const before = part.sent.slice(0, part.instead === undefined ? part.from + at - part.start : part.from).split("\n");
  return `${part.field}: line ${String(before.length)}, column ${String((before.at(-1) ?? "").length + 1)}, ${reason}`;
};
