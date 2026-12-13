import type { BoardShape, BoardSticky, BoardText } from "@agentpages/board";
import { make } from "@agentpages/parts";
import type { RoomyWords } from "./fit.js";
import { TEXT_SIZES } from "./units.js";

/** What is left free on each side of words. */
const PADDING = 12;

/** The share of the width and of the height of a shape that words have in it. Where a corner is cut off it is less. */
const SHARES = { ellipse: [0.76, 0.64], diamond: [0.6, 0.4] } as const;

const roomIn = (element: BoardSticky | BoardShape | BoardText): RoomyWords["room"] => {
  const [width, height] = element.size;
  if (element.kind === "text") return [width, height];
  if (element.kind === "sticky" || element.shape === "rect") return [width - 2 * PADDING, height - 2 * PADDING];
  const [across, down] = SHARES[element.shape];
  return [width * across, height * down];
};

/** The words of an element, in the middle of the room that they have in it. */
export const wordsOf = (element: BoardSticky | BoardShape | BoardText): RoomyWords => {
  const [size, room] = [TEXT_SIZES[element["text-size"]], roomIn(element)];
  const words = make("p", { attributes: { class: "words", "data-align": element["text-align"] }, children: [element.text] });
  Object.assign(words.style, { width: `${String(room[0])}px`, fontSize: `${String(size)}px` });
  return { words, room, size };
};
