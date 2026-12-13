import { type BoardShape, type BoardSticky, type BoardText, TEXT_SIZES, wordRoom } from "@agentpages/board";
import { make } from "@agentpages/parts";
import type { RoomyWords } from "./fit.js";

/** The words of an element, in the middle of the room that they have in it. */
export const wordsOf = (element: BoardSticky | BoardShape | BoardText): RoomyWords => {
  const [size, room] = [TEXT_SIZES[element["text-size"]], wordRoom(element)];
  const words = make("p", { attributes: { class: "words", "data-align": element["text-align"] }, children: [element.text] });
  Object.assign(words.style, { width: `${String(room[0])}px`, fontSize: `${String(size)}px` });
  return { words, room, size };
};
