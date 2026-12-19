import type { ElementAttributes } from "../../properties/attributes.js";
import { DECORATION } from "../decoration.js";
import { type HtmlBox, type HtmlInside, isBlank, isBox, isFlex, isShown, isWords } from "./boxes.js";
import type { ElementDraft } from "./draft.js";
import { isList, isListTag, isLoneItem, type Lists } from "./lists.js";
import { draftOf } from "./parts.js";
import type { Wording } from "./words.js";

const TEXT_TAGS: Readonly<Record<string, NonNullable<ElementAttributes["tag"]>>> = { h1: "h1", h2: "h2", h3: "h3", h4: "h3", h5: "h3", h6: "h3", p: "p", pre: "pre" };

const isPlainSpan = (inside: HtmlInside): inside is HtmlBox => isBox(inside) && inside.node.tag === "span" && inside.node.attributes.size === 0 && inside.look.entries.size === 0;

/** The words of a flex group that is nothing but one line of words: bare ones, or those of one `<span>` that says nothing. */
const lineIn = (box: HtmlBox): readonly HtmlInside[] => {
  const [only, ...more] = box.children.filter((child) => !isBlank(child));
  return more.length === 0 && only !== undefined && isPlainSpan(only) ? only.children : box.children;
};

/** What is in an element, when that is nothing but words. */
const wordsIn = (box: HtmlBox): readonly HtmlInside[] | undefined => {
  const line = isFlex(box) ? lineIn(box) : box.children;
  return line.every(isWords) && line.some((inside) => isShown(inside, box.look.environment)) ? line : undefined;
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
  of(box: HtmlBox): ElementDraft | undefined {
    const { node, look } = box;
    if (isList(box)) return this.#list(box);
    if (isLoneItem(box)) return draftOf(box, { kind: "text", attributes: { tag: "ul" }, content: { items: this.#lists.ofLone(box) } });
    const line = look.behind.length > 0 || isListTag(box) ? undefined : wordsIn(box);
    if (line === undefined) return undefined;
    const tag = TEXT_TAGS[node.tag];
    const marks = this.#wording.linkOf(box);
    const words = this.#wording.of(line, { around: look.environment, marks });
    const entries = new Map([...look.entries].filter(([name]) => marks.href === undefined || !DECORATION.includes(name)));
    return draftOf(box, { kind: "text", entries, attributes: tag === undefined ? {} : { tag }, content: { words } });
  }

  #list(box: HtmlBox): ElementDraft {
    const content = { items: this.#lists.itemsOf(box) };
    return draftOf(box, { kind: "text", entries: this.#lists.spacedLook(box), attributes: { tag: box.node.tag === "ol" ? "ol" : "ul" }, content });
  }
}
