import type { StyleName } from "../../properties/styles.js";
import { pxOf } from "../look/environment.js";
import type { LookEntries } from "../look/look.js";
import { numberText } from "../values/amount.js";
import { reportAttributes } from "./attributes.js";
import { type HtmlBox, isBox, isFlex } from "./boxes.js";
import { declarationOf, entriesOf, valueOf } from "./draft.js";
import { type HtmlMaking, refuse, refuseLook, reportLook } from "./making.js";
import { WORD_LOOK } from "./marks.js";

type Gap = "margin-top" | "margin-bottom";

const spaceOf = ({ look }: HtmlBox, name: Gap): number => {
  const value = valueOf(look, name);
  return value === undefined || value === "auto" ? 0 : pxOf(value);
};

/** Two items, one under the other. */
interface Pair {
  above: HtmlBox;
  below: HtmlBox;
}

/** The space between two items. In a flex group both have theirs, and in a block the larger one stands for both. */
const spaceBetween = ({ above, below }: Pair, isLaidOut: boolean): number => {
  const spaces = [spaceOf(above, "margin-bottom"), spaceOf(below, "margin-top")] as const;
  return isLaidOut ? spaces[0] + spaces[1] : Math.max(0, ...spaces) + Math.min(0, ...spaces);
};

const pairsOf = (items: readonly HtmlBox[]): Pair[] =>
  items.flatMap((below, at) => {
    const above = items[at - 1];
    return above === undefined ? [] : [{ above, below }];
  });

/** The look of a list, where the space between its items is its own: what they have comes on top of what it has. */
export const spacedLook = (making: HtmlMaking, list: HtmlBox): LookEntries => {
  const gap = valueOf(list.look, "row-gap");
  const own = gap === undefined ? 0 : pxOf(gap);
  const isLaidOut = isFlex(list) || gap !== undefined;
  const pairs = pairsOf(list.children.filter(isBox)).map((pair) => ({ pair, space: own + spaceBetween(pair, isLaidOut) }));
  const space = pairs[0]?.space ?? own;
  const odd = pairs.find((one) => one.space !== space || one.space < 0);
  if (odd !== undefined) refuseGap(making, odd.pair);
  return space === own ? list.look.entries : new Map([...list.look.entries, ...entriesOf({ "row-gap": `${numberText(space)}px` })]);
};

const refuseGap = (making: HtmlMaking, { above, below }: Pair): void => {
  const at = declarationOf(below.look, "margin-top") ?? declarationOf(above.look, "margin-bottom");
  refuse(making, { node: below.node, code: "style_value", property: "margin", at, reason: "The items of a list have one space between all of them. Set row-gap on the list" });
};

const isOfItem = (name: StyleName): boolean => WORD_LOOK.includes(name) || ["margin-top", "margin-bottom", "position"].includes(name);

const isOfTag = (mark: string, tag: string): boolean => (tag === "ol" ? mark === "decimal" : ["disc", "circle"].includes(mark));

/** Says which mark of a list, a `<ul>` or an `<ol>`, is none that a slide has. */
export const reportMark = ({ notices }: HtmlMaking, { node: { tag }, look: { environment: { mark } } }: HtmlBox): void => {
  if (!isOfTag(mark, tag)) notices.add(`list-style-type: ${mark} is left out: a <ul> has dots and an <ol> has numbers.`);
};

/** Refuses what an item of a list, or a list in one, cannot have. */
export const reportItem = (making: HtmlMaking, box: HtmlBox): void => {
  const { node, look } = box;
  reportAttributes(making, { node, known: [] });
  reportLook(making, look);
  refuseLook(making, {
    box,
    code: "style_value",
    isKept: isOfItem,
    reasonOf: ({ name }) => `${name} on <${node.tag}> is not kept: an item of a list holds words and their look. Set row-gap and text-align on the list, or use list-style: none on it for items that are boxes`,
  });
};
