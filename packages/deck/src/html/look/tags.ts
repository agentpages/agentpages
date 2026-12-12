import type { Weight } from "../css/selector.js";
import type { Declaration } from "../css/sheet.js";
import { type TagNode, tagText } from "../source/nodes.js";
import type { Reaching } from "./winners.js";

const INLINE = new Set([
  "span", "b", "strong", "i", "em", "cite", "dfn", "small", "u", "ins", "s", "del", "a", "code", "kbd", "samp", "var", "br", "mark", "sup", "sub", "label", "time", "abbr", "svg", "img",
]);

/** The display that HTML gives a tag. */
export const displayOfTag = (tag: string): string => {
  if (INLINE.has(tag)) return "inline";
  return tag === "li" ? "list-item" : "block";
};

const SIZED = new Set(["svg", "img", "video", "frame", "table", "th", "td"]);

/** Any rule has more. */
export const LIGHTEST: Weight = [-1, 0, 0];

/** The size that `width` and `height` of a tag give it, under every rule. */
export const sizeOf = (node: TagNode): Reaching[] =>
  ["width", "height"].flatMap((name) => {
    const attribute = SIZED.has(node.tag) ? node.attributes.get(name) : undefined;
    if (attribute === undefined) return [];
    const text = /^[\d.]+$/u.test(attribute.value) ? `${attribute.value}px` : attribute.value;
    const declaration: Declaration = { name, text, isImportant: false, place: attribute.place, element: tagText(node) };
    return [{ declaration, weight: LIGHTEST, isOwn: false }];
  });
