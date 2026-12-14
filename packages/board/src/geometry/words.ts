import { type BoardProperties, MOST_SIDE, type NewBoardElement } from "@agentpages/protocol";
import { UNWRITTEN } from "../elements/elements.js";
import type { BoardShape, BoardSticky, BoardText } from "../elements/types.js";

const MIN_FONT = 12;

/** How wide an element grows with its words. */
const MOST_WIDE = 400;

/** How large words are, in board units. */
export const TEXT_SIZES: Readonly<Record<NonNullable<BoardProperties["text-size"]>, number>> = { s: 14, m: 20, l: 28, xl: 40 };

type Size = [number, number];

type Words = BoardSticky | BoardShape | BoardText;

const lengths = (text: string): number[] => text.split("\n").map((line) => Array.from(line).length);

const advanceOf = (font: number): number => font * 55 / 100;

/** The part of a box that is for words: so much of each hundred of a side, less what is left free at its ends. */
interface Room {
  share: Size;
  padding: number;
}

const ROOMS = {
  text: { share: [100, 100], padding: 0 },
  rect: { share: [100, 100], padding: 24 },
  ellipse: { share: [76, 64], padding: 0 },
  diamond: { share: [60, 40], padding: 0 },
} satisfies Record<string, Room>;

const roomOf = ({ kind, shape = "rect" }: Pick<NewBoardElement, "kind" | "shape">): Room => ROOMS[kind === "text" ? "text" : shape];

const within = (side: number, [share, padding]: Size): number => (side * share) / 100 - padding;

const around = (side: number, [share, padding]: Size): number => Math.ceil(((side + padding) * 100) / share);

/** The width and the height that words have in an element. Where a corner is cut off it is less than its box. */
export const wordRoom = (element: Words): Size => {
  const { share: [across, down], padding } = roomOf(element);
  return [within(element.size[0], [across, padding]), within(element.size[1], [down, padding])];
};

interface Sought {
  room: Room;
  width: number;
  font: number;
}

/** The size that holds some lines of words: as wide as sought where one character fits, and as high as it takes. */
const needed = (lines: number[], { room, width, font }: Sought): Size => {
  const { share: [across, down], padding } = room;
  const advance = advanceOf(font);
  const columns = Math.max(1, Math.floor(within(width, [across, padding]) / advance));
  const rows = lines.reduce((sum, length) => sum + Math.max(1, Math.ceil(length / columns)), 0);
  const height = around(Math.ceil(rows * font * 1.3), [down, padding]);
  if (height > MOST_SIDE && rows > lines.length) return needed(lines, { room, font, width: around(Math.ceil(columns * 2 * advance), [across, padding]) });
  return [Math.max(width, around(Math.ceil(advance), [across, padding])), Math.min(MOST_SIDE, height)];
};

/** The size to grow to from another, unless that is enough. */
const more = ([w, h]: Size, [width, height]: Size): Size | undefined => (width > w || height > h ? [width, Math.max(h, height)] : undefined);

const grows = (kind: NewBoardElement["kind"]): kind is "shape" | "text" => kind === "shape" || kind === "text";

/** The size of an element that is made without one, where its words need more than it has anyway. */
export const growth = (element: NewBoardElement): BoardProperties => {
  const { kind, text, size, "text-size": scale = "m" } = element;
  if (size !== undefined || text === undefined || text === "" || !grows(kind)) return {};
  const [first, room, lines] = [UNWRITTEN[kind].size, roomOf(element), lengths(text)];
  const longest = around(Math.ceil(Math.max(...lines) * advanceOf(TEXT_SIZES[scale])), [room.share[0], room.padding]);
  const grown = more(first, needed(lines, { room, width: Math.min(MOST_WIDE, Math.max(first[0], longest)), font: TEXT_SIZES[scale] }));
  return grown === undefined ? {} : { size: grown };
};

/** The size that would hold the words of an element, when its own does not. */
export const overflow = (element: Words): Size | undefined => {
  const { text, size } = element;
  return text === "" ? undefined : more(size, needed(lengths(text), { room: roomOf(element), width: size[0], font: MIN_FONT }));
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

/** What is seen of a line on either side of its words: a piece of it, its head, and what it leaves free before an element. */
const SEEN = 30;

/** How far apart two elements stand, across and down, so that a line between them shows on both sides of its words. */
export const lineRoom = (text: string): Size => {
  const [width, height] = labelSize(text);
  return text === "" ? [0, 0] : [width + 2 * SEEN, height + 2 * SEEN];
};
