import { type BoardProperties, MOST_SIDE, type NewBoardElement } from "@agentpages/protocol";
import { UNWRITTEN } from "../elements/elements.js";

const PADDING = 24;
const MIN_FONT = 12;
const FONT = { s: 14, m: 20, l: 28, xl: 40 };

type Size = [number, number];

const lengths = (text: string): number[] => text.split("\n").map((line) => Array.from(line).length);

const advanceOf = (font: number): number => font * 55 / 100;

const needed = (lines: number[], [width, font]: Size): Size => {
  const advance = advanceOf(font);
  const columns = Math.max(1, Math.floor((width - PADDING) / advance));
  const rows = lines.reduce((sum, length) => sum + Math.max(1, Math.ceil(length / columns)), 0);
  const height = PADDING + Math.ceil(rows * font * 1.3);
  if (font === MIN_FONT && height > MOST_SIDE && rows > lines.length) return needed(lines, [PADDING + Math.ceil(columns * 2 * advance), font]);
  return [Math.max(width, PADDING + Math.ceil(advance)), Math.min(MOST_SIDE, height)];
};

const grows = (kind: NewBoardElement["kind"]): kind is "shape" | "text" => kind === "shape" || kind === "text";

const larger = ([w, h]: Size, size: Size): BoardProperties => size[0] === w && size[1] === h ? {} : { size };

export const growth = ({ kind, text, size, "text-size": scale = "m" }: NewBoardElement): BoardProperties => {
  if (size !== undefined || text === undefined || text === "" || !grows(kind)) return {};
  const [w, h] = UNWRITTEN[kind].size;
  const lines = lengths(text);
  const width = Math.min(400, Math.max(w, PADDING + Math.ceil(Math.max(...lines) * advanceOf(FONT[scale]))));
  const [, height] = needed(lines, [width, FONT[scale]]);
  return larger([w, h], [width, Math.max(h, height)]);
};

export const overflow = (text: string, [w, h]: Size): Size | undefined => {
  if (text === "") return undefined;
  const [width, height] = needed(lengths(text), [w, MIN_FONT]);
  return width > w || height > h ? [width, height] : undefined;
};

/** How a view draws the words of a line, in its middle. */
const LABEL = { font: 14, most: 220, padding: 12 };

/** How much room the words of a line take. */
export const labelSize = (text: string): Size => {
  const { font, most, padding } = LABEL;
  const widths = lengths(text).map((length) => Math.ceil(length * advanceOf(font)));
  const rows = widths.reduce((sum, width) => sum + Math.max(1, Math.ceil(width / most)), 0);
  return [Math.min(most, Math.max(...widths)) + padding, Math.ceil(rows * font * 1.3)];
};
