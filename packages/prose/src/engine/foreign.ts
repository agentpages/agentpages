import { Mark, type Node } from "prosemirror-model";
import type { StrayIn } from "./unread.js";

const MARKS = new Set(["script", "look"]);

/** What a document has of neither: they are of the words of a slide. */
const ATTRIBUTES = ["look", "header", "classes"];

const isOfSlides = (node: Node, name: string): boolean => node.type.name !== "table" && node.attrs[name] !== undefined && node.attrs[name] !== null;

/** What a document has not. */
export const strayInDocument: StrayIn = (read) => {
  if (read instanceof Mark) return MARKS.has(read.type.name) ? `mark ${read.type.name}` : undefined;
  const stray = ATTRIBUTES.find((name) => isOfSlides(read, name));
  return stray === undefined ? undefined : `attribute ${stray} on a ${read.type.name}`;
};
