import type { StyleName } from "../../properties/styles.js";
import { pxOf } from "../look/environment.js";
import type { LookEntries } from "../look/look.js";
import { numberText } from "../values/amount.js";
import { reportAttributes } from "./attributes.js";
import { type Box, isBox, isFlex } from "./boxes.js";
import { declarationOf, entriesOf, valueOf } from "./draft.js";
import { type Making, refuse, refuseLook, reportLook } from "./making.js";
import { WORD_LOOK } from "./marks.js";

type Gap = "margin-top" | "margin-bottom";

const spaceOf = ({ look }: Box, name: Gap): number => pxOf((valueOf(look, name) ?? "auto").replace("auto", "0"));

/** Two items, one under the other. */
interface Pair {
  above: Box;
  below: Box;
}

/** The space between two items. In a flex group both have theirs, and in a block the larger one stands for both. */
const spaceBetween = ({ above, below }: Pair, isLaidOut: boolean): number => {
  const spaces = [spaceOf(above, "margin-bottom"), spaceOf(below, "margin-top")] as const;
  return isLaidOut ? spaces[0] + spaces[1] : Math.max(0, ...spaces) + Math.min(0, ...spaces);
};

const pairsOf = (items: readonly Box[]): Pair[] =>
  items.flatMap((below, at) => {
    const above = items[at - 1];
    return above === undefined ? [] : [{ above, below }];
  });

/** The look of a list, where the space between its items is its own: what they have comes on top of what it has. */
export const spacedLook = (making: Making, list: Box): LookEntries => {
  const gap = valueOf(list.look, "row-gap");
  const own = pxOf(gap ?? "0");
  const isLaidOut = isFlex(list) || gap !== undefined;
  const pairs = pairsOf(list.children.filter(isBox)).map((pair) => ({ pair, space: own + spaceBetween(pair, isLaidOut) }));
  const space = pairs[0]?.space ?? own;
  const odd = pairs.find((one) => one.space !== space || one.space < 0);
  if (odd !== undefined) refuseGap(making, odd.pair);
  return space === own ? list.look.entries : new Map([...list.look.entries, ...entriesOf({ "row-gap": `${numberText(space)}px` })]);
};

const refuseGap = (making: Making, { above, below }: Pair): void => {
  const at = declarationOf(below.look, "margin-top") ?? declarationOf(above.look, "margin-bottom");
  refuse(making, { node: below.node, code: "style_value", property: "margin", at, reason: "The items of a list have one space between all of them. Set row-gap on the list" });
};

const isOfItem = (name: StyleName): boolean => WORD_LOOK.includes(name) || ["margin-top", "margin-bottom", "position"].includes(name);

const MARKS: Readonly<Record<string, RegExp>> = { ul: /^(?:disc|circle)$/u, ol: /^decimal$/u };

/** Says which mark of a list is none that a slide has. */
export const reportMark = ({ notices }: Making, { node: { tag }, look: { environment: { mark } } }: Box): void => {
  if (MARKS[tag]?.test(mark) === false) notices.add(`list-style-type: ${mark} is left out: a <ul> has dots and an <ol> has numbers.`);
};

/** Refuses what an item of a list, or a list in one, cannot have. */
export const reportItem = (making: Making, box: Box): void => {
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
