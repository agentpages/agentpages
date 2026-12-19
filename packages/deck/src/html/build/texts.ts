import type { ElementAttributes } from "../../properties/attributes.js";
import type { LookEntries } from "../look/look.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isFlex, isPre, isShown, isWords } from "./boxes.js";
import type { ElementDraft } from "./draft.js";
import { isList, isLoneItem, type Lists } from "./lists.js";
import { draftOf } from "./parts.js";
import type { Wording } from "./words.js";

const TEXT_TAGS: Readonly<Record<string, NonNullable<ElementAttributes["tag"]>>> = { h1: "h1", h2: "h2", h3: "h3", h4: "h3", h5: "h3", h6: "h3", p: "p", pre: "pre" };

/** The words of a flex group that is nothing but one line of words: bare ones, or those of one `<span>` that says nothing. */
const lineIn = (kids: readonly HtmlInside[]): readonly HtmlInside[] | undefined => {
  const [only, ...more] = kids;
  if (more.length > 0) return undefined;
  if (only === undefined || !isBox(only) || only.node.tag === "br") return kids;
  return only.node.tag === "span" && only.node.attributes.size === 0 ? only.children : undefined;
};

/** What is in an element, when that is nothing but words. */
const wordsIn = (box: HtmlBox): readonly HtmlInside[] | undefined => {
  const kids = box.children.filter((child) => isPre(box.look.environment) || !isBlank(child));
  const line = isFlex(box) || kids.length === 0 ? lineIn(kids) : box.children;
  return line?.every(isWords) === true ? line : undefined;
};

/** Reads the elements that hold only words. */
export class Texts {
  readonly #wording: Wording;
  readonly #lists: Lists;

  constructor(wording: Wording, lists: Lists) {
    this.#wording = wording;
    this.#lists = lists;
  }

  /** Such an element, or nothing when it holds something else. */
  of(box: HtmlBox, attributes: ElementAttributes): ElementDraft | undefined {
    const { node, look } = box;
    if (isList(box)) return this.#list(box, attributes);
    if (isLoneItem(box)) return draftOf(box, { kind: "text", attributes: { tag: "ul", ...attributes }, content: { items: this.#lists.ofLone(box) } });
    const tag = TEXT_TAGS[node.tag];
    const line = look.behind.length > 0 || /^[uo]l$/u.test(node.tag) ? undefined : wordsIn(box);
    if (line?.some((inside) => isShown(inside, look.environment)) !== true) return undefined;
    const words = this.#wording.of(line, { around: look.environment, marks: this.#wording.linkOf(box) });
    return draftOf(box, { kind: "text", attributes: { ...(tag !== undefined && { tag }), ...attributes }, content: { words } });
  }

  #list(box: HtmlBox, attributes: ElementAttributes): ElementDraft {
    const { entries } = box.look;
    const gap = entries.has("row-gap") ? undefined : this.#lists.gapOf(box);
    const spaced: LookEntries = new Map(entries);
    if (gap !== undefined) spaced.set("row-gap", gap);
    const tag = box.node.tag === "ol" ? "ol" : "ul";
    return draftOf(box, { kind: "text", entries: spaced, attributes: { tag, ...attributes }, content: { items: this.#lists.itemsOf(box) } });
  }
}
