import type { Style } from "../../properties/styles.js";
import type { ListItem } from "../content.js";
import { INHERITED, INITIAL, STYLE_NAMES } from "../look/base.js";
import type { LookEntry, Environment } from "../look/look.js";
import { wordOf } from "../css/nodes.js";
import { type Box, type Inside, isBlank, isBox, isWords } from "./boxes.js";
import { rebased } from "./draft.js";
import { type Making, reportLook } from "./making.js";
import { reportAttributes } from "./attributes.js";
import { lookBeside, WORD_LOOK, type Wording } from "./words.js";

const isListTag = ({ node: { tag } }: Box): boolean => tag === "ul" || tag === "ol";

const marksOf = (box: Box): string | undefined => wordOf(box.look.strays.get("list-style-type")?.parts[0]);

const isItem = (inside: Inside): boolean =>
  isBox(inside) &&
  inside.node.tag === "li" &&
  /^(?:list-item|block)$/u.test(inside.display) &&
  marksOf(inside) !== "none" &&
  inside.children.every((child) => isWords(child) || (isBox(child) && isList(child)));

/** Whether an element is a list of words with marks, and not boxes one under the other. */
export const isList = (box: Box): boolean => {
  const items = box.children.filter((child) => !isBlank(child));
  return isListTag(box) && marksOf(box) !== "none" && !box.display.endsWith("grid") && items.length > 0 && items.every(isItem);
};

/** Space that is set between items, which is the list's own. */
const GAPS = ["margin-top", "margin-bottom"] as const;

interface Reading {
  list: Box;
  depth: number;
  /** What the words of the whole list are read against. */
  around: Environment;
}

/** Reads the items of a list, and how much space is between them. */
export class Lists {
  readonly #making: Making;
  readonly #wording: Wording;

  constructor(making: Making, wording: Wording) {
    this.#making = making;
    this.#wording = wording;
  }

  itemsOf(list: Box): ListItem[] {
    return this.#items({ list, depth: 0, around: list.look.environment });
  }

  /** The space between the items, if a rule sets it for them. */
  gapOf(list: Box): LookEntry | undefined {
    const items = boxesIn(list);
    const gaps = items.flatMap(({ look: { entries } }, at) =>
      GAPS.flatMap((name) => {
        const entry = entries.get(name);
        const isOutside = name === "margin-top" ? at === 0 : at === items.length - 1;
        return entry === undefined || isOutside || entry.value === "auto" ? [] : [entry];
      }),
    );
    const [first] = gaps;
    const other = gaps.find(({ value }) => value !== first?.value);
    if (other?.declaration !== undefined) this.#refuseGap(other.declaration);
    return first === undefined || first.value === INITIAL["row-gap"] ? undefined : { ...first, isOwn: false };
  }

  #refuseGap({ place, element, name }: NonNullable<LookEntry["declaration"]>): void {
    this.#making.faults.add({ code: "style_value", place, element, property: name, reason: "The items of a list have one space between all of them. Set row-gap on the list" });
  }

  #items({ list, depth, around }: Reading): ListItem[] {
    return boxesIn(list).flatMap((item) => {
      this.#report(item);
      const nested = item.children.filter(isBox).filter(isListTag);
      const look = this.#lookOf(item, around);
      const words = this.#wording.of(item.children.filter((child) => !isBox(child) || !isListTag(child)), { around: item.look.environment });
      const inner = nested.flatMap((one) => {
        this.#report(one);
        return this.#items({ list: one, depth: depth + 1, around });
      });
      return [{ depth, ordered: list.node.tag === "ol", words, ...(Object.keys(look).length > 0 && { look }) }, ...inner];
    });
  }

  #lookOf(item: Box, around: Environment): Style {
    const { entries } = rebased({ node: undefined, themed: undefined, tagLook: {}, entries: item.look.entries, around: item.look.around }, around);
    return lookBeside({ look: { entries, around } }, { names: WORD_LOOK, implied: {} });
  }

  #report({ node, look }: Box): void {
    reportAttributes(this.#making, { node, known: [] });
    reportLook(this.#making, { look });
    for (const name of STYLE_NAMES) {
      const entry = look.entries.get(name);
      if (entry?.declaration === undefined || isOfItem(name) || entry.value === INITIAL[name]) continue;
      const { place, element, name: property } = entry.declaration;
      const reason = `${property} on <${node.tag}> is not kept: an item of a list holds words and their look. Set row-gap for the space between items, or use list-style: none on the list for items that are boxes`;
      this.#making.faults.add({ code: "style_value", place, element, property, reason });
    }
  }
}

const isOfItem = (name: string): boolean => [...WORD_LOOK, ...INHERITED, ...GAPS, "position"].some((one) => one === name);

const boxesIn = ({ children }: Box): Box[] => children.filter(isBox);
