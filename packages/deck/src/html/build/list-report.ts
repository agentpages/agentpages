import { INHERITED, INITIAL, STYLE_NAMES } from "../look/base.js";
import { pxOf } from "../look/environment.js";
import type { LookEntries, LookEntry } from "../look/look.js";
import { numberText } from "../values/amount.js";
import { reportAttributes } from "./attributes.js";
import type { Box } from "./boxes.js";
import { type Making, reportLook } from "./making.js";
import { WORD_LOOK } from "./marks.js";

/** Space that is set between items, which is the list's own. */
const GAPS = ["margin-top", "margin-bottom"] as const;

/** The space between the items, if a rule sets it for them. */
const gapOf = (making: Making, items: readonly Box[]): LookEntry | undefined => {
  const gaps = items.flatMap(({ look: { entries } }, at) =>
    GAPS.flatMap((name) => {
      const entry = entries.get(name);
      const isOutside = name === "margin-top" ? at === 0 : at === items.length - 1;
      return entry === undefined || isOutside || entry.value === "auto" ? [] : [entry];
    }),
  );
  const [first] = gaps;
  const other = gaps.find(({ value }) => value !== first?.value);
  if (other?.declaration !== undefined) refuseGap(making, other.declaration);
  return first === undefined || first.value === INITIAL["row-gap"] ? undefined : { ...first, isOwn: false };
};

const refuseGap = ({ faults }: Making, { place, element, name }: NonNullable<LookEntry["declaration"]>): void => {
  faults.add({ code: "style_value", place, element, property: name, reason: "The items of a list have one space between all of them. Set row-gap on the list" });
};

/** The look of a list, where the space between its items is its own: what they have comes on top of what it has. */
export const spacedLook = (making: Making, { list, items }: { list: Box; items: readonly Box[] }): LookEntries => {
  const entries: LookEntries = new Map(list.look.entries);
  const gap = gapOf(making, items);
  const own = entries.get("row-gap")?.value ?? INITIAL["row-gap"];
  if (gap !== undefined) entries.set("row-gap", { ...gap, value: `${numberText(pxOf(gap.value) + pxOf(own))}px` });
  return entries;
};

const isOfItem = (name: string): boolean => [...WORD_LOOK, ...INHERITED, ...GAPS, "position"].some((one) => one === name);

const MARKS: Readonly<Record<string, RegExp>> = { ul: /^(?:disc|circle)$/u, ol: /^decimal$/u };

/** Says which mark of a list is none that a slide has. */
export const reportMark = ({ notices }: Making, { node: { tag }, look: { environment: { mark } } }: Box): void => {
  if (MARKS[tag]?.test(mark) === false) notices.add(`list-style-type: ${mark} is left out: a <ul> has dots and an <ol> has numbers.`);
};

/** Refuses what an item of a list, or a list in one, cannot have. */
export const reportItem = (making: Making, { node, look }: Box): void => {
  reportAttributes(making, { node, known: [] });
  reportLook(making, { look });
  for (const name of STYLE_NAMES) {
    const entry = look.entries.get(name);
    if (entry?.declaration === undefined || isOfItem(name) || entry.value === INITIAL[name]) continue;
    const { place, element, name: property } = entry.declaration;
    const reason = `${property} on <${node.tag}> is not kept: an item of a list holds words and their look. Set row-gap for the space between items, or use list-style: none on the list for items that are boxes`;
    making.faults.add({ code: "style_value", place, element, property, reason });
  }
};
