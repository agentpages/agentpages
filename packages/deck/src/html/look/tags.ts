import { wordOf } from "../css/nodes.js";
import { NONE } from "../css/selector.js";
import { type Declaration, inlineIn } from "../css/sheet.js";
import type { Faults } from "../faults/faults.js";
import { type TagNode, tagText } from "../source/nodes.js";
import type { HtmlLook } from "./look.js";
import type { Reaching } from "./winners.js";

const INLINE = new Set([
  "span", "b", "strong", "i", "em", "cite", "dfn", "small", "u", "ins", "s", "del", "a", "code", "kbd", "samp", "var", "br", "mark", "sup", "sub", "label", "time", "abbr", "svg", "img",
]);

/** The tag that a browser shows an element as: an `<a>` that leads nowhere is only words. */
export const shownTagOf = ({ tag, attributes }: TagNode): string => (tag === "a" && !attributes.has("href") ? "span" : tag);

/** The display that HTML gives a tag. */
export const displayOfTag = (tag: string): string => {
  if (INLINE.has(tag)) return "inline";
  return tag === "li" ? "list-item" : "block";
};

const MARKS: Readonly<Record<string, string>> = { ul: "disc", ol: "decimal" };

/** What stands before an item in an element: what its CSS says, or its tag, or what is around it. */
export const markOf = (tag: string, { strays, around }: HtmlLook): string => {
  const said = wordOf(strays.get("list-style-type")?.parts[0]);
  if (said === "inherit" || said === "unset") return around.mark;
  if (said === "initial") return "disc";
  return said === undefined || said === "revert" ? (MARKS[tag] ?? around.mark) : said;
};

const SIZED = new Set(["svg", "img", "video", "frame", "table", "th", "td"]);

/** The size that `width` and `height` of a tag give it, under every rule that comes after it. */
export const sizeOf = (node: TagNode): Reaching[] =>
  ["width", "height"].flatMap((name) => {
    const attribute = SIZED.has(node.tag) ? node.attributes.get(name) : undefined;
    if (attribute === undefined) return [];
    const text = /^[\d.]+$/u.test(attribute.value) ? `${attribute.value}px` : attribute.value;
    const declaration: Declaration = { name, text, isImportant: false, place: attribute.place, element: tagText(node) };
    return [{ declaration, weight: NONE, isOwn: false }];
  });

/** What an element says in its own `style`, whose letters are counted. */
export const ownOf = (node: TagNode, { faults, spendCss }: { faults: Faults; spendCss: (css: string) => void }): Reaching[] => {
  const style = node.attributes.get("style");
  if (style === undefined) return [];
  spendCss(style.value);
  return inlineIn({ css: style.value, place: style.valuePlace, faults }, tagText(node)).map((declaration) => ({ declaration, weight: NONE, isOwn: true }));
};
