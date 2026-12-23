import { wordOf } from "../css/nodes.js";
import type { Weight } from "../css/selector.js";
import { type Declaration, inlineIn } from "../css/sheet.js";
import type { Faults } from "../faults/faults.js";
import { type TagNode, tagText } from "../source/nodes.js";
import type { HtmlLook } from "./look.js";
import type { Reaching } from "./winners.js";

const INLINE = new Set([
  "span", "b", "strong", "i", "em", "cite", "dfn", "small", "u", "ins", "s", "del", "a", "code", "kbd", "samp", "var", "br", "mark", "sup", "sub", "label", "time", "abbr", "svg", "img",
]);

/** The display that HTML gives a tag. */
export const displayOfTag = (tag: string): string => {
  if (INLINE.has(tag)) return "inline";
  return tag === "li" ? "list-item" : "block";
};

const MARKS: Readonly<Record<string, string>> = { ul: "disc", ol: "decimal" };

/** What stands before an item in an element: what its CSS says, or its tag, or what is around it. */
export const markOf = (tag: string, { strays, around }: HtmlLook): string => {
  const said = wordOf(strays.get("list-style-type")?.parts[0]);
  return said === "inherit" ? around.mark : (said ?? MARKS[tag] ?? around.mark);
};

const SIZED = new Set(["svg", "img", "video", "frame", "table", "th", "td"]);

/** Any rule has more. */
const LIGHTEST: Weight = [-1, 0, 0];

/** The size that `width` and `height` of a tag give it, under every rule. */
export const sizeOf = (node: TagNode): Reaching[] =>
  ["width", "height"].flatMap((name) => {
    const attribute = SIZED.has(node.tag) ? node.attributes.get(name) : undefined;
    if (attribute === undefined) return [];
    const text = /^[\d.]+$/u.test(attribute.value) ? `${attribute.value}px` : attribute.value;
    const declaration: Declaration = { name, text, isImportant: false, place: attribute.place, element: tagText(node) };
    return [{ declaration, weight: LIGHTEST, isOwn: false }];
  });

/** What an element says in its own `style`. */
export const ownOf = (node: TagNode, faults: Faults): Reaching[] => {
  const style = node.attributes.get("style");
  if (style === undefined) return [];
  return inlineIn({ css: style.value, place: style.valuePlace, faults }, tagText(node)).map((declaration) => ({ declaration, weight: LIGHTEST, isOwn: true }));
};
